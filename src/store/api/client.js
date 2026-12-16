import superagent from 'superagent'
import errors from '@/lib/errors'

// Hears of every failed request, whether the caller catches it or not, but
// those the client can tell a sleep of the computer cut (see isCutPastTimeout).
let errorReporter = null

// Hears of the API answers that took over 2 minutes: a write may take up to
// 10 minutes and still go through, and no failure would tell of it. File
// uploads and downloads stay out: their time follows the size of the files.
// The answers a timer should have cut stay out too (see reportSlowAnswer).
let slowReporter = null
const SLOW_ANSWER_MS = 120000

// Told along with a timeout, a request left without an answer, or a slow
// answer: the number of requests still running, the time the last answers
// took to send their headers, oldest first, and what came of the requests
// sent while the reported one waited. An answer from before a sleep or a
// long pause tells nothing of the network now: those older than 10 minutes,
// the longest wait of a request except for a file sent by ppostFile or read
// by getBlob, are left out.
let nbRequestsInFlight = 0
// A page often sends its reads together, in the same millisecond: the
// requests are numbered in the order they are sent.
let nbRequestsSent = 0
// The requests whose headers are watched: neither the uploads nor the text
// and files read by getText and getBlob. They wait for their headers, then
// end up in timedRequests, with a null time if none came. Headers past their
// timeout leave them out, and so does a cut the client can tell a sleep
// caused (see isPastTimeout and isCutPastTimeout).
const waitingRequests = new Set()
const timedRequests = []
const NB_RECENT_HEADERS_TIMES = 10
const RECENT_HEADERS_MAX_AGE = 600000

export function setErrorReporter(reporter) {
  errorReporter = reporter
}

export function setSlowReporter(reporter) {
  slowReporter = reporter
}

const isAnswer = ({ time }) => time !== null

// What came of the requests sent after the one of the given order: the
// reported request, and those sent before it, stay out.
const getLaterStats = (order, isRecent, now) => {
  const isLater = request => request.order > order
  const ended = timedRequests.filter(
    request => isRecent(request) && isLater(request)
  )
  return {
    headersMs: ended.filter(isAnswer).map(({ time }) => time),
    nbWithoutHeaders: ended.filter(request => !isAnswer(request)).length,
    waitsMs: [...waitingRequests]
      .filter(isLater)
      .map(request => now - request.startedAt)
  }
}

// Given the order of a reported request, also tells what came of the
// requests sent after it.
export function getRequestStats(order = null) {
  const now = Date.now()
  const since = now - RECENT_HEADERS_MAX_AGE
  const isRecent = ({ at }) => at >= since
  return {
    inFlight: nbRequestsInFlight,
    recentHeadersMs: timedRequests
      .filter(isAnswer)
      .slice(-NB_RECENT_HEADERS_TIMES)
      .filter(isRecent)
      .map(({ time }) => time),
    ...(order !== null && {
      later: getLaterStats(order, isRecent, now)
    })
  }
}

// Counts a request in and gives its order. finish counts it out, once
// whatever the number of calls.
function startRequest() {
  nbRequestsInFlight += 1
  nbRequestsSent += 1
  let isRunning = true
  const finish = () => {
    if (isRunning) {
      isRunning = false
      nbRequestsInFlight -= 1
    }
  }
  return { order: nbRequestsSent, finish }
}

// The function returned ends the wait for the headers, once whatever the
// number of calls.
function startWaiting(order, startedAt) {
  const request = { order, startedAt }
  waitingRequests.add(request)
  return () => {
    waitingRequests.delete(request)
  }
}

// time is that of the headers, null when none came; at is when they came,
// or when the request ended without them.
function recordTimedRequest(order, time, at) {
  timedRequests.push({ order, time, at })
  // Recorded as they come, the oldest come first.
  const since = at - RECENT_HEADERS_MAX_AGE
  const nbOutdated = timedRequests.findIndex(request => request.at >= since)
  timedRequests.splice(0, nbOutdated)
}

function recordHeadersTime(order, startedAt, headersAt) {
  recordTimedRequest(order, headersAt - startedAt, headersAt)
}

// Awake, a timer cuts a request at its deadline, and a superagent read also
// once its response timeout passes with no headers (writes set none): headers
// that came later almost always came across a sleep or a frozen tab, whose
// timers stopped while the clock went on. A sleep shorter than these timeouts
// goes unseen: it counts in the time of the headers.
const isPastTimeout = ({ response, deadline }, startedAt, headersAt) => {
  const time = headersAt - startedAt
  return time > deadline || (response !== undefined && time > response)
}

// A request the network cut, before or while its answer came, once one of its
// timers should already have cut it, came across a sleep or a frozen tab, like
// headers past their timeout: the failure tells nothing of the network. A late
// timer of an awake computer leaves a real cut out too, as for the slow
// answers. Once its headers came, superagent stops the response timer of a
// read; when they are not watched, only the deadline tells, since a read cut
// after a minute may have been downloading. Headers that came past their
// timeout already tell of a sleep, whatever cut the request then. On waking
// up, the timers of a read run in the order they were due: a response timeout
// that comes past the deadline ran late, like the deadline. A deadline that
// cut a request always comes at its time or later, and telling a late one
// would take an arbitrary margin: that timeout is still reported, unless its
// headers came past their timeout.
const isCutPastTimeout = (err, timeout, startedAt, headersAt, endedAt) => {
  if (!timeout || err.status || err.isEmptyAnswer) return false
  if (headersAt != null && isPastTimeout(timeout, startedAt, headersAt)) {
    return true
  }
  if (err.timeout) {
    const isResponseTimeout = err.timeout === timeout.response
    return isResponseTimeout && endedAt - startedAt > timeout.deadline
  }
  const timers = headersAt === null ? timeout : { deadline: timeout.deadline }
  return isPastTimeout(timers, startedAt, endedAt)
}

function reportError(err, request) {
  // Reporting must never change how a request fails.
  Promise.resolve()
    .then(() => errorReporter?.(err, request))
    .catch(console.error)
}

// An answer that one of its request's timers should have cut is left out
// (see isPastTimeout). On an awake computer, the browser can run a timer late
// (busy main thread, hidden tab): a real answer handled between its due time
// and its run is left out too. Any other answer over 2 minutes is still
// reported, with any sleep counted in its duration.
function reportSlowAnswer(
  method,
  path,
  order,
  startedAt,
  timeout,
  headersAt = null
) {
  const duration = Date.now() - startedAt
  if (duration <= SLOW_ANSWER_MS || duration > timeout.deadline) return
  const isHeadersPastTimeout =
    headersAt !== null && isPastTimeout(timeout, startedAt, headersAt)
  if (isHeadersPastTimeout) return
  const answer = {
    method,
    path,
    order,
    duration,
    ...(headersAt !== null && { headersMs: headersAt - startedAt })
  }
  Promise.resolve()
    .then(() => slowReporter?.(answer))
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

// headersAt is when the headers of the answer came, null when none came, and
// undefined when the request does not time them. timeout holds the timers of
// the request, undefined when it has none.
function handleError(err, method, path, order, startedAt, headersAt, timeout) {
  if (err?.response?.status === 401) {
    errors.backToLogin()
    // Return a pending promise to freeze the chain until the redirect happens.
    return new Promise(() => {})
  }
  err.body = err?.response?.body || ''
  // No answer in time: the server may still be processing the request.
  err.isTimeout = Boolean(err.timeout) || err.status === 504
  errors.markRequestFailure(err)
  const endedAt = Date.now()
  if (!isCutPastTimeout(err, timeout, startedAt, headersAt, endedAt)) {
    reportError(err, {
      method,
      path,
      order,
      duration: endedAt - startedAt,
      ...(headersAt !== undefined && {
        headersMs: headersAt === null ? null : headersAt - startedAt
      })
    })
  }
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
    const { order, finish } = startRequest()
    // The headers of an upload come once its whole body is sent: their time
    // tells of the upload, not of the server.
    const isUpload = data instanceof FormData
    let headersAt = null
    const request = superagent(method, path).timeout(timeout).send(data)
    const answer = request.then(res => {
      finish()
      const body = handleResponse(res)
      if (!isUpload) {
        reportSlowAnswer(method, path, order, startedAt, timeout, headersAt)
      }
      return body
    })
    // request.then() sent the request and created its XHR: the listener can
    // only be added after it. Without an XHR, the time of the headers is
    // unknown.
    const isTimed = Boolean(request.xhr) && !isUpload
    const stopWaiting = isTimed ? startWaiting(order, startedAt) : () => {}
    if (isTimed) {
      // Superagent stops its response timer once the headers are received
      // (readyState 2). An aborted or cut request turns done with no status:
      // that change brings no headers.
      request.xhr.addEventListener('readystatechange', () => {
        const { readyState, status } = request.xhr
        if (headersAt === null && readyState >= 2 && status !== 0) {
          headersAt = Date.now()
          stopWaiting()
          if (!isPastTimeout(timeout, startedAt, headersAt)) {
            recordHeadersTime(order, startedAt, headersAt)
          }
        }
      })
    }
    return answer.catch(err => {
      finish()
      stopWaiting()
      if (isTimed && headersAt === null) {
        const endedAt = Date.now()
        if (!isCutPastTimeout(err, timeout, startedAt, null, endedAt)) {
          recordTimedRequest(order, null, endedAt)
        }
      }
      const headersTime = isTimed ? headersAt : undefined
      return handleError(
        err,
        method,
        path,
        order,
        startedAt,
        headersTime,
        timeout
      )
    })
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
    const { order, finish } = startRequest()
    const stopWaiting = startWaiting(order, startedAt)
    const timeout = { deadline: REQUEST_TIMEOUT.deadline }
    let headersAt = null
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
      finish()
      return handleError(
        err,
        'GET',
        streamPath,
        order,
        startedAt,
        headersAt,
        timeout
      )
    }
    // The legacy request counts itself.
    const readLegacy = () => {
      finish()
      return client.pget(path)
    }
    // The network failed, or the deadline cut the request. A failure past
    // the deadline that its timer did not cause came across a sleep (see
    // isCutPastTimeout).
    const onFetchFailure = () => {
      stopWaiting()
      const endedAt = Date.now()
      if (
        controller.signal.aborted ||
        !isPastTimeout(timeout, startedAt, endedAt)
      ) {
        recordTimedRequest(order, null, endedAt)
      }
      return readLegacy()
    }
    return fetch(streamPath, {
      headers: { Accept: 'application/x-ndjson' },
      signal: controller.signal
    })
      .then(response => {
        headersAt = Date.now()
        stopWaiting()
        if (!isPastTimeout(timeout, startedAt, headersAt)) {
          recordHeadersTime(order, startedAt, headersAt)
        }
        if (response.status === 401) {
          finish()
          errors.backToLogin()
          // Freeze the chain until the redirect happens.
          return new Promise(() => {})
        }
        const contentType = response.headers.get('Content-Type') || ''
        if (!response.ok || !contentType.includes('ndjson')) {
          // Real HTTP errors (403…) are re-raised by the legacy request
          // with the error shape the stores already handle.
          return readLegacy()
        }
        return handleNdjsonResponse(response, onReadFailure).then(entities => {
          finish()
          reportSlowAnswer(
            'GET',
            streamPath,
            order,
            startedAt,
            timeout,
            headersAt
          )
          return entities
        })
      }, onFetchFailure)
      .finally(() => {
        clearTimeout(deadlineTimer)
        // A line that does not decode ends the request too.
        finish()
      })
  },

  ppost(path, data) {
    return client.request('POST', path, data, WRITE_TIMEOUT)
  },

  ppostFile(path, data) {
    const startedAt = Date.now()
    const { order, finish } = startRequest()
    let isBodySent = false
    const request = superagent
      .post(path)
      .send(data)
      .on('progress', e => {
        if (e.direction === 'upload' && e.percent === 100) isBodySent = true
      })
    const promise = request
      .then(handleResponse)
      .finally(finish)
      .catch(err => {
        // The caller gave the upload up: nothing failed.
        if (err.code === 'ABORTED') throw err
        // Without an answer, only a file the server got whole may still be
        // processed there.
        err.isBodySent = isBodySent
        return handleError(err, 'POST', path, order, startedAt)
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
    const { order, finish } = startRequest()
    return superagent('GET', path)
      .timeout(REQUEST_TIMEOUT)
      .then(res => res.text)
      .finally(finish)
      .catch(err =>
        handleError(
          err,
          'GET',
          path,
          order,
          startedAt,
          undefined,
          REQUEST_TIMEOUT
        )
      )
  },

  getBlob(path) {
    const startedAt = Date.now()
    const { order, finish } = startRequest()
    return superagent('GET', path)
      .responseType('blob')
      .then(res => res.body)
      .finally(finish)
      .catch(err => handleError(err, 'GET', path, order, startedAt))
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
