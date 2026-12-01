import superagent from 'superagent'
import errors from '@/lib/errors'

// Hears of every failed request, whether the caller catches it or not.
let errorReporter = null

// Hears of the API answers that took over 2 minutes: a write may take up to
// 10 minutes and still go through, and no failure would tell of it. File
// uploads and downloads stay out: their time follows the size of the files.
// The answers a timer should have cut stay out too (see reportSlowAnswer).
let slowReporter = null
const SLOW_ANSWER_MS = 120000

export function setErrorReporter(reporter) {
  errorReporter = reporter
}

export function setSlowReporter(reporter) {
  slowReporter = reporter
}

function reportError(err, request) {
  // Reporting must never change how a request fails.
  Promise.resolve()
    .then(() => errorReporter?.(err, request))
    .catch(console.error)
}

// An answer that one of its request's timers should have cut is left out: it
// almost always comes from a computer in sleep mode or a frozen tab, where
// the timers stopped while the clock went on. A request is cut at its
// deadline, and a superagent read also once its response timeout passes with
// no headers (writes set no response timeout). On an awake computer, the
// browser can run a timer late (busy main thread, hidden tab): a real answer
// handled between its due time and its run is left out too. Any other answer
// over 2 minutes is still reported, with any sleep counted in its duration.
function reportSlowAnswer(method, path, startedAt, timeout, headersAt = null) {
  const duration = Date.now() - startedAt
  if (duration <= SLOW_ANSWER_MS || duration > timeout.deadline) return
  const isHeadersPastTimeout =
    headersAt !== null &&
    timeout.response !== undefined &&
    headersAt - startedAt > timeout.response
  if (isHeadersPastTimeout) return
  Promise.resolve()
    .then(() => slowReporter?.({ method, path, duration }))
    .catch(console.error)
}

// Chrome hands an empty text, and no error, for an answer longer than its
// largest string (536,870,888 characters): its JSON would read as null.
const isEmptyJsonAnswer = res =>
  res?.status !== 204 && /[/+]json$/i.test(res?.type || '') && res.text === ''

function handleResponse(res) {
  if (isEmptyJsonAnswer(res)) {
    const err = new Error('Empty text in a JSON answer')
    err.isEmptyAnswer = true
    throw err
  }
  return res?.body
}

function handleError(err, method, path, startedAt) {
  if (err?.response?.status === 401) {
    errors.backToLogin()
    // Return a pending promise to freeze the chain until the redirect happens.
    return new Promise(() => {})
  }
  err.body = err?.response?.body || ''
  // No answer in time: the server may still be processing the request.
  err.isTimeout = Boolean(err.timeout) || err.status === 504
  errors.markRequestFailure(err)
  reportError(err, { method, path, duration: Date.now() - startedAt })
  throw err
}

// Bound reads so a hung request cannot leave a spinner alive forever:
// 60s for the server to start answering, 5 min total.
// File uploads (ppostFile) stay unbounded — multi-GB movies are legit.
const REQUEST_TIMEOUT = { response: 60000, deadline: 300000 }

// Zou carries a write through even once Kitsu stops waiting, and answers
// an import only once every row is processed: a write cut early reads as a
// failure although it went through, and sending it again runs it twice.
// Writes wait 10 min, the proxy_read_timeout of the documented nginx setup.
const WRITE_TIMEOUT = { deadline: 600000 }

// Build a query string from a plain object. Empty values are dropped so an
// unset filter never reaches the API, and array values become one repeated
// key per entry, the form the backend reads with action="append".
export function buildQuery(params) {
  const query = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value === null || value === undefined || value === '') return
    if (Array.isArray(value)) {
      value.forEach(entry => query.append(key, entry))
    } else {
      query.append(key, value)
    }
  })
  return query.toString()
}

// Compact rows are positional arrays described by the field lists sent
// in the NDJSON header: always map by name, never by position.
function decodeCompactRow(row, fields, taskFields) {
  const entity = {}
  fields.forEach((field, index) => {
    entity[field] =
      field === 'tasks'
        ? row[index].map(task => decodeCompactTask(task, taskFields))
        : row[index]
  })
  return entity
}

// Compact rows may omit the assignees relation; downstream code treats
// task.assignees as an array, so default it here.
function decodeCompactTask(row, taskFields) {
  const task = decodeCompactRow(row, taskFields)
  task.assignees ||= []
  return task
}

async function handleNdjsonResponse(response, onReadFailure) {
  let header = null
  let entityFields = null
  const entities = []
  const handleLine = line => {
    if (!line) return
    if (!header) {
      header = JSON.parse(line)
      const fieldsKey = Object.keys(header).find(
        key => key.endsWith('_fields') && key !== 'task_fields'
      )
      entityFields = header[fieldsKey]
      return
    }
    const row = JSON.parse(line)
    entities.push(
      header.compact
        ? decodeCompactRow(row, entityFields, header.task_fields)
        : row
    )
  }
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read().catch(onReadFailure)
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop()
    lines.forEach(handleLine)
  }
  handleLine((buffer + decoder.decode()).trim())
  return entities
}

const client = {
  request(method, path, data, timeout = REQUEST_TIMEOUT) {
    const startedAt = Date.now()
    let headersAt = null
    const request = superagent(method, path).timeout(timeout).send(data)
    const answer = request.then(res => {
      const body = handleResponse(res)
      if (!(data instanceof FormData)) {
        reportSlowAnswer(method, path, startedAt, timeout, headersAt)
      }
      return body
    })
    // request.then() sent the request and created its XHR: the listener can
    // only be added after it. Superagent stops its response timer once the
    // headers are received (readyState 2).
    request.xhr?.addEventListener('readystatechange', () => {
      if (headersAt === null && request.xhr.readyState >= 2) {
        headersAt = Date.now()
      }
    })
    return answer.catch(err => handleError(err, method, path, startedAt))
  },

  pget(path) {
    return client.request('GET', path)
  },

  // Kitsu-only mode of the with-tasks routes: the server streams NDJSON
  // (a header line, then one entity per line as compact positional
  // arrays), which halves the payload and keeps the full response out
  // of the server memory. Any answer that is not NDJSON — older Zou
  // rejecting the parameters, proxy in between — falls back to the
  // legacy plain JSON request.
  pgetNdjson(path) {
    const startedAt = Date.now()
    const separator = path.includes('?') ? '&' : '?'
    const streamPath = `${path}${separator}stream=true&compact=true`
    // Not AbortSignal.timeout(): it needs Safari 15.4+ (above the browser
    // floor) and would throw synchronously, skipping the fallbacks below.
    const controller = new AbortController()
    const deadlineTimer = setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT.deadline
    )
    // A body cut on the way is a failed request; a line that does not
    // decode stays a bug.
    const onReadFailure = err => {
      if (controller.signal.aborted) err.timeout = REQUEST_TIMEOUT.deadline
      return handleError(err, 'GET', streamPath, startedAt)
    }
    return fetch(streamPath, {
      headers: { Accept: 'application/x-ndjson' },
      signal: controller.signal
    })
      .then(
        response => {
          if (response.status === 401) {
            errors.backToLogin()
            // Freeze the chain until the redirect happens.
            return new Promise(() => {})
          }
          const contentType = response.headers.get('Content-Type') || ''
          if (!response.ok || !contentType.includes('ndjson')) {
            // Real HTTP errors (403…) are re-raised by the legacy request
            // with the error shape the stores already handle.
            return client.pget(path)
          }
          return handleNdjsonResponse(response, onReadFailure).then(
            entities => {
              reportSlowAnswer('GET', streamPath, startedAt, {
                deadline: REQUEST_TIMEOUT.deadline
              })
              return entities
            }
          )
        },
        () => client.pget(path)
      )
      .finally(() => clearTimeout(deadlineTimer))
  },

  ppost(path, data) {
    return client.request('POST', path, data, WRITE_TIMEOUT)
  },

  ppostFile(path, data) {
    const startedAt = Date.now()
    let isBodySent = false
    const request = superagent
      .post(path)
      .send(data)
      .on('progress', e => {
        if (e.direction === 'upload' && e.percent === 100) isBodySent = true
      })
    const promise = request.then(handleResponse).catch(err => {
      // Without an answer, only a file the server got whole may still be
      // processed there.
      err.isBodySent = isBodySent
      return handleError(err, 'POST', path, startedAt)
    })
    return { request, promise }
  },

  pput(path, data) {
    return client.request('PUT', path, data, WRITE_TIMEOUT)
  },

  pdel(path, data) {
    return client.request('DELETE', path, data, WRITE_TIMEOUT)
  },

  getText(path) {
    const startedAt = Date.now()
    return superagent('GET', path)
      .timeout(REQUEST_TIMEOUT)
      .then(res => res.text)
      .catch(err => handleError(err, 'GET', path, startedAt))
  },

  getBlob(path) {
    const startedAt = Date.now()
    return superagent('GET', path)
      .responseType('blob')
      .then(res => res.body)
      .catch(err => handleError(err, 'GET', path, startedAt))
  },

  getConfig() {
    const path = '/api/config'
    return client.pget(path)
  },

  getModel(modelName, modelId, relations = false) {
    let path = `/api/data/${modelName}/${modelId}`
    if (relations) path += '?relations=true'
    return client.pget(path)
  },

  getEvents(params = {}) {
    const query = buildQuery({
      after: params.after,
      before: params.before,
      limit: params.limit,
      cursor_event_id: params.lastEventId,
      project_id: params.projectId,
      only_files: params.onlyFiles ? 'true' : null,
      person_ids: params.personIds,
      name_prefixes: params.namePrefixes,
      name_suffixes: params.nameSuffixes
    })
    return client.pget(`/api/data/events/last?${query}`)
  },

  getEventNames() {
    return client.pget('/api/data/events/names')
  },

  getLoginLogs(params = {}) {
    const query = buildQuery({
      after: params.after,
      before: params.before,
      limit: params.limit,
      cursor_login_log_id: params.lastLoginLogId,
      person_ids: params.personIds
    })
    return client.pget(`/api/data/events/login-logs/last?${query}`)
  },

  // A search is a read sent as POST: it keeps the budget of a read.
  searchData(query, limit, offset, index_names, productionId) {
    const path = '/api/data/search'
    const data = { query, limit, offset, index_names }
    if (productionId && productionId !== 'all') data.project_id = productionId
    return client.request('POST', path, data)
  }
}

export default client
