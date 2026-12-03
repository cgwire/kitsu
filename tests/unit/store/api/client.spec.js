// @vitest-environment node

import process from 'node:process'
import { vi } from 'vitest'

// Fake superagent: every call returns a thenable request that resolves with
// h.response or rejects with h.error, while recording what was requested.
// With h.clock set, sending the request gives it an XHR, as superagent does,
// and moves the clock to the time its headers come, then its whole answer.
const h = vi.hoisted(() => ({
  response: null,
  error: null,
  calls: [],
  sent: null,
  responseType: null,
  timeout: null,
  clock: null
}))

vi.mock('superagent', () => {
  const makeRequest = () => {
    const request = {}
    request.timeout = vi.fn(value => {
      h.timeout = value
      return request
    })
    request.send = vi.fn(data => {
      h.sent = data
      return request
    })
    request.responseType = vi.fn(type => {
      h.responseType = type
      return request
    })
    request.on = vi.fn(() => request)
    request.then = (onFulfilled, onRejected) => {
      if (h.clock) {
        const { clock } = h
        const sentAt = clock.now
        const xhr = new EventTarget()
        xhr.readyState = 1
        request.xhr = xhr
        return Promise.resolve()
          .then(() => {
            clock.now = sentAt + clock.headersAfter
            xhr.readyState = 2
            xhr.dispatchEvent(new Event('readystatechange'))
            clock.now = sentAt + clock.answerAfter
            if (h.error) throw h.error
            return h.response
          })
          .then(onFulfilled, onRejected)
      }
      const settled = h.error
        ? Promise.reject(h.error)
        : Promise.resolve(h.response)
      return settled.then(onFulfilled, onRejected)
    }
    request.catch = onRejected => request.then(undefined, onRejected)
    return request
  }
  const superagent = vi.fn((method, path) => {
    h.calls.push({ method, path })
    return makeRequest()
  })
  superagent.post = vi.fn(path => {
    h.calls.push({ method: 'POST', path })
    return makeRequest()
  })
  return { default: superagent }
})

vi.mock('@/lib/errors', () => ({
  default: { backToLogin: vi.fn(), markRequestFailure: vi.fn() }
}))

import client, {
  buildQuery,
  setErrorReporter,
  setSlowReporter
} from '@/store/api/client'
import errors from '@/lib/errors'

describe('store/api/client', () => {
  beforeEach(() => {
    h.response = null
    h.error = null
    h.calls = []
    h.sent = null
    h.responseType = null
    h.timeout = null
    h.clock = null
    vi.clearAllMocks()
  })

  test('pget resolves with the response body', async () => {
    h.response = { body: { id: 'model-1' } }
    await expect(client.pget('/api/data/foo')).resolves.toEqual({
      id: 'model-1'
    })
    expect(h.calls).toEqual([{ method: 'GET', path: '/api/data/foo' }])
  })

  test('ppost sends the payload', async () => {
    h.response = { body: { ok: true } }
    await client.ppost('/api/data/foo', { name: 'foo' })
    expect(h.calls).toEqual([{ method: 'POST', path: '/api/data/foo' }])
    expect(h.sent).toEqual({ name: 'foo' })
  })

  test('a 401 redirects to login and never settles the promise', async () => {
    h.error = { response: { status: 401 } }
    const outcome = await Promise.race([
      client.pget('/api/data/foo').then(
        () => 'resolved',
        () => 'rejected'
      ),
      new Promise(resolve => setTimeout(() => resolve('pending'), 20))
    ])
    expect(outcome).toBe('pending')
    expect(errors.backToLogin).toHaveBeenCalled()
  })

  test('other HTTP errors reject with the response body attached', async () => {
    h.error = { response: { status: 500, body: { message: 'boom' } } }
    await expect(client.pget('/api/data/foo')).rejects.toMatchObject({
      body: { message: 'boom' }
    })
    expect(errors.backToLogin).not.toHaveBeenCalled()
  })

  test('network errors without a response reject with an empty body', async () => {
    h.error = new Error('socket hang up')
    await expect(client.pget('/api/data/foo')).rejects.toMatchObject({
      body: ''
    })
  })

  test('reads stop waiting for an answer after 60s', async () => {
    h.response = { body: {} }
    await client.pget('/api/data/foo')
    expect(h.timeout).toEqual({ response: 60000, deadline: 300000 })
  })

  // Zou carries a write through even once Kitsu stops waiting: a comment
  // posted with a preview and cut at 60s read as a failure while Zou kept
  // it, and publishing again posted it twice.
  test.each([
    ['ppost', 'POST'],
    ['pput', 'PUT'],
    ['pdel', 'DELETE']
  ])('%s waits up to 10 minutes for the write to finish', async (name, method) => {
    h.response = { body: {} }
    await client[name]('/api/data/foo', { name: 'foo' })
    expect(h.calls).toEqual([{ method, path: '/api/data/foo' }])
    expect(h.timeout).toEqual({ deadline: 600000 })
  })

  test('a request that timed out rejects as a timeout', async () => {
    h.error = Object.assign(new Error('Timeout of 600000ms exceeded'), {
      code: 'ECONNABORTED',
      timeout: 600000
    })
    await expect(client.ppost('/api/data/foo')).rejects.toMatchObject({
      isTimeout: true
    })
  })

  test('a gateway timeout rejects as a timeout', async () => {
    h.error = { status: 504, response: { status: 504, body: '' } }
    await expect(client.ppost('/api/data/foo')).rejects.toMatchObject({
      isTimeout: true
    })
  })

  test('other failures are not timeouts', async () => {
    h.error = { status: 500, response: { status: 500, body: {} } }
    await expect(client.ppost('/api/data/foo')).rejects.toMatchObject({
      isTimeout: false
    })
  })

  // Chrome hands an empty text, and no error, for an answer longer than its
  // largest string: the temporary playlist of a whole episode read as null,
  // and the modal crashed on it.
  describe('a JSON answer with an empty text', () => {
    const emptyAnswer = {
      status: 200,
      type: 'application/json',
      text: '',
      body: null
    }

    test('rejects as a request failure', async () => {
      h.response = emptyAnswer
      const failure = await client
        .ppost('/api/data/projects/p1/playlists/temp', { task_ids: [] })
        .catch(err => err)
      expect(failure).toBeInstanceOf(Error)
      expect(failure).toMatchObject({
        isEmptyAnswer: true,
        isTimeout: false,
        body: ''
      })
      expect(errors.markRequestFailure).toHaveBeenCalledWith(failure)
    })

    test('rejects a read and an upload too', async () => {
      h.response = emptyAnswer
      await expect(client.pget('/api/data/foo')).rejects.toMatchObject({
        isEmptyAnswer: true
      })
      await expect(
        client.ppostFile('/api/pictures/p1', {}).promise
      ).rejects.toMatchObject({ isEmptyAnswer: true })
    })

    test.each([
      ['a JSON null', { text: 'null', body: null }, null],
      ['an answer without content', { status: 204, body: null }, null],
      ['a text answer', { type: 'text/html', body: null }, null],
      ['an empty JSON list', { text: '[]', body: [] }, []]
    ])('leaves %s as it was', async (_, answer, expected) => {
      h.response = { ...emptyAnswer, ...answer }
      await expect(client.pdel('/api/data/foo')).resolves.toEqual(expected)
    })
  })

  // Without an answer, only a file the server got whole may still be
  // processed there.
  test.each([
    ['before its file left', [['upload', 40]], false],
    ['once its file left', [['upload', 40], ['upload', 100]], true],
    ['after a download progress', [['download', 100]], false]
  ])(
    'an upload cut %s tells whether the file left',
    async (_, events, isBodySent) => {
      h.error = new Error('Request has been terminated')
      const { request, promise } = client.ppostFile('/api/pictures/p1', {})
      const [, onProgress] = request.on.mock.calls.find(
        ([event]) => event === 'progress'
      )
      events.forEach(([direction, percent]) =>
        onProgress({ direction, percent })
      )
      await expect(promise).rejects.toMatchObject({ isBodySent })
    }
  )

  test('getText resolves with the response text', async () => {
    h.response = { text: 'plain content' }
    await expect(client.getText('/api/foo.txt')).resolves.toEqual(
      'plain content'
    )
  })

  test('getBlob requests a blob response type', async () => {
    const blob = new Blob(['binary'])
    h.response = { body: blob }
    await expect(client.getBlob('/api/foo.png')).resolves.toBe(blob)
    expect(h.responseType).toBe('blob')
  })

  test('getModel builds the path, with and without relations', async () => {
    h.response = { body: {} }
    await client.getModel('persons', 'person-1')
    await client.getModel('persons', 'person-1', true)
    expect(h.calls.map(call => call.path)).toEqual([
      '/api/data/persons/person-1',
      '/api/data/persons/person-1?relations=true'
    ])
  })

  test('getEvents appends the cursor only when provided', async () => {
    h.response = { body: [] }
    const filters = { after: '2023-01-01', before: '2023-01-02', limit: 100 }
    await client.getEvents(filters)
    await client.getEvents({ ...filters, lastEventId: 'event-1' })
    expect(h.calls[0].path).toEqual(
      '/api/data/events/last?after=2023-01-01&before=2023-01-02&limit=100'
    )
    expect(h.calls[1].path).toEqual(
      '/api/data/events/last?after=2023-01-01&before=2023-01-02&limit=100' +
        '&cursor_event_id=event-1'
    )
  })

  test('searchData omits the production filter for "all"', async () => {
    h.response = { body: [] }
    await client.searchData('rabbit', 10, 0, ['assets'], 'all')
    expect(h.sent.project_id).toBeUndefined()
    await client.searchData('rabbit', 10, 0, ['assets'], 'production-1')
    expect(h.sent.project_id).toEqual('production-1')
  })

  // A search is a read, though sent as POST.
  test('searchData keeps the budget of a read', async () => {
    h.response = { body: {} }
    await client.searchData('rabbit', 10, 0, ['assets'], 'all')
    expect(h.calls).toEqual([{ method: 'POST', path: '/api/data/search' }])
    expect(h.timeout).toEqual({ response: 60000, deadline: 300000 })
  })

  describe('pgetNdjson', () => {
    // NDJSON body split in two chunks, cutting a line in half, to
    // exercise the buffering.
    const ndjsonResponse = lines => {
      const text = lines.map(line => JSON.stringify(line)).join('\n') + '\n'
      const encoder = new TextEncoder()
      const middle = Math.floor(text.length / 2)
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/x-ndjson' },
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(text.slice(0, middle)))
            controller.enqueue(encoder.encode(text.slice(middle)))
            controller.close()
          }
        })
      }
    }

    afterEach(() => {
      setSlowReporter(null)
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
    })

    test('requests stream+compact and maps rows by field name', async () => {
      const fetchMock = vi.fn(async () =>
        ndjsonResponse([
          {
            compact: true,
            asset_fields: ['id', 'name', 'tasks'],
            task_fields: ['id', 'task_status_id']
          },
          ['asset-1', 'Chair', [['task-1', 'status-open']]],
          ['asset-2', 'Table', []]
        ])
      )
      vi.stubGlobal('fetch', fetchMock)
      const entities = await client.pgetNdjson(
        '/api/data/assets/with-tasks?project_id=production-1'
      )
      expect(fetchMock.mock.calls[0][0]).toEqual(
        '/api/data/assets/with-tasks?project_id=production-1' +
          '&stream=true&compact=true'
      )
      expect(entities).toEqual([
        {
          id: 'asset-1',
          name: 'Chair',
          tasks: [
            { id: 'task-1', task_status_id: 'status-open', assignees: [] }
          ]
        },
        { id: 'asset-2', name: 'Table', tasks: [] }
      ])
    })

    test('falls back to the legacy request when the answer is not NDJSON', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({
          ok: false,
          status: 400,
          headers: { get: () => 'application/json' }
        }))
      )
      h.response = { body: [{ id: 'asset-1' }] }
      await expect(
        client.pgetNdjson('/api/data/shots/with-tasks')
      ).resolves.toEqual([{ id: 'asset-1' }])
      expect(h.calls).toEqual([
        { method: 'GET', path: '/api/data/shots/with-tasks' }
      ])
    })

    // The heaviest reads: past 2 minutes, their answer is worth knowing of.
    test('tells the slow reporter of a list that took over 2 minutes', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          ndjsonResponse([
            { compact: true, asset_fields: ['id'], task_fields: [] },
            ['asset-1']
          ])
        )
      )
      let now = 0
      vi.spyOn(Date, 'now').mockImplementation(() => (now += 200000))
      await expect(
        client.pgetNdjson('/api/data/assets/with-tasks')
      ).resolves.toEqual([{ id: 'asset-1' }])
      await new Promise(resolve => setTimeout(resolve))
      expect(reporter).toHaveBeenCalledWith({
        method: 'GET',
        path: '/api/data/assets/with-tasks?stream=true&compact=true',
        duration: 200000
      })
    })

    test('says nothing of a list read past the deadline of the stream', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          ndjsonResponse([
            { compact: true, asset_fields: ['id'], task_fields: [] },
            ['asset-1']
          ])
        )
      )
      let now = 0
      vi.spyOn(Date, 'now').mockImplementation(() => (now += 300001))
      await expect(
        client.pgetNdjson('/api/data/assets/with-tasks')
      ).resolves.toEqual([{ id: 'asset-1' }])
      await new Promise(resolve => setTimeout(resolve))
      expect(reporter).not.toHaveBeenCalled()
    })

    test('a 401 redirects to login and never settles the promise', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ status: 401 })))
      const outcome = await Promise.race([
        client.pgetNdjson('/api/data/shots/with-tasks').then(
          () => 'resolved',
          () => 'rejected'
        ),
        new Promise(resolve => setTimeout(() => resolve('pending'), 20))
      ])
      expect(outcome).toBe('pending')
      expect(errors.backToLogin).toHaveBeenCalled()
    })

    describe('once the answer streams', () => {
      const PATH = '/api/data/shots/with-tasks'
      const STREAM_PATH = `${PATH}?stream=true&compact=true`
      const header = '{"compact":true,"shot_fields":["id"],"task_fields":[]}\n'

      // A first chunk, then what the second read meets.
      const streaming = second => ({
        ok: true,
        status: 200,
        headers: { get: () => 'application/x-ndjson' },
        body: new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(header))
          },
          pull: second
        })
      })

      let reporter

      beforeEach(() => {
        reporter = vi.fn()
        setErrorReporter(reporter)
      })

      afterEach(() => {
        setErrorReporter(null)
        vi.useRealTimers()
      })

      test('reports a body cut on the way as a failed request', async () => {
        const cut = new TypeError('network error')
        vi.stubGlobal(
          'fetch',
          vi.fn(async () => streaming(controller => controller.error(cut)))
        )
        await expect(client.pgetNdjson(PATH)).rejects.toBe(cut)
        await new Promise(resolve => setTimeout(resolve))
        expect(errors.markRequestFailure).toHaveBeenCalledWith(cut)
        expect(reporter).toHaveBeenCalledWith(cut, {
          method: 'GET',
          path: STREAM_PATH,
          duration: expect.any(Number)
        })
      })

      test('reports a body stopped by the deadline as a timeout', async () => {
        vi.useFakeTimers()
        vi.stubGlobal(
          'fetch',
          vi.fn(async (url, { signal }) =>
            streaming(controller => {
              signal.addEventListener('abort', () =>
                controller.error(new DOMException('Aborted', 'AbortError'))
              )
            })
          )
        )
        const failure = client.pgetNdjson(PATH).catch(err => err)
        await vi.advanceTimersByTimeAsync(300000)
        expect(await failure).toMatchObject({ timeout: 300000, isTimeout: true })
        expect(errors.markRequestFailure).toHaveBeenCalled()
      })

      // A line that does not decode is a bug, not a failed request.
      test('leaves a line that does not decode as a bug', async () => {
        vi.stubGlobal(
          'fetch',
          vi.fn(async () =>
            streaming(controller => {
              controller.enqueue(new TextEncoder().encode('{not json\n'))
              controller.close()
            })
          )
        )
        await expect(client.pgetNdjson(PATH)).rejects.toThrow(SyntaxError)
        await new Promise(resolve => setTimeout(resolve))
        expect(errors.markRequestFailure).not.toHaveBeenCalled()
        expect(reporter).not.toHaveBeenCalled()
      })
    })
  })

  // The reporter hears of a failure even when the caller catches it, so a
  // page that keeps working after a refusal does not hide it.
  describe('error reporter', () => {
    const refusal = { status: 403, response: { status: 403, body: {} } }
    const settle = () => new Promise(resolve => setTimeout(resolve))

    afterEach(() => {
      setErrorReporter(null)
    })

    test('hears of every failed request with its method and path', async () => {
      const reporter = vi.fn()
      setErrorReporter(reporter)
      h.error = refusal
      await client.pget('/api/data/a').catch(() => {})
      await client.pput('/api/data/b', {}).catch(() => {})
      await client.ppostFile('/api/data/c', {}).promise.catch(() => {})
      await client.getText('/api/d.txt').catch(() => {})
      await client.getBlob('/api/e.png').catch(() => {})
      await settle()
      const duration = expect.any(Number)
      expect(reporter.mock.calls).toEqual([
        [refusal, { method: 'GET', path: '/api/data/a', duration }],
        [refusal, { method: 'PUT', path: '/api/data/b', duration }],
        [refusal, { method: 'POST', path: '/api/data/c', duration }],
        [refusal, { method: 'GET', path: '/api/d.txt', duration }],
        [refusal, { method: 'GET', path: '/api/e.png', duration }]
      ])
    })

    test('tells how long the failed request ran', async () => {
      const reporter = vi.fn()
      setErrorReporter(reporter)
      h.error = refusal
      const now = vi
        .spyOn(Date, 'now')
        .mockReturnValueOnce(1000)
        .mockReturnValueOnce(61000)
      await client.pget('/api/data/a').catch(() => {})
      await settle()
      now.mockRestore()
      expect(reporter).toHaveBeenCalledWith(refusal, {
        method: 'GET',
        path: '/api/data/a',
        duration: 60000
      })
    })

    // Sentry leaves out the raw error of a failure the reporter heard of.
    test('marks every failure the reporter hears of', async () => {
      h.error = refusal
      await client.pget('/api/data/a').catch(() => {})
      await client.ppostFile('/api/data/c', {}).promise.catch(() => {})
      await client.getText('/api/d.txt').catch(() => {})
      await client.getBlob('/api/e.png').catch(() => {})
      expect(errors.markRequestFailure.mock.calls).toEqual([
        [refusal],
        [refusal],
        [refusal],
        [refusal]
      ])
    })

    test('hears of a JSON answer whose text came empty', async () => {
      const reporter = vi.fn()
      setErrorReporter(reporter)
      h.response = {
        status: 200,
        type: 'application/json',
        text: '',
        body: null
      }
      await client.ppost('/api/data/a', {}).catch(() => {})
      await settle()
      expect(reporter).toHaveBeenCalledWith(
        expect.objectContaining({ isEmptyAnswer: true }),
        { method: 'POST', path: '/api/data/a', duration: expect.any(Number) }
      )
    })

    test('never hears of a 401, which sends back to login', async () => {
      const reporter = vi.fn()
      setErrorReporter(reporter)
      h.error = { response: { status: 401 } }
      client.pget('/api/data/foo')
      await settle()
      expect(reporter).not.toHaveBeenCalled()
      expect(errors.markRequestFailure).not.toHaveBeenCalled()
    })

    test('a failing reporter leaves the request failure as it was', async () => {
      const rejections = []
      const onRejection = reason => rejections.push(reason)
      process.on('unhandledRejection', onRejection)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      h.error = refusal

      setErrorReporter(() => {
        throw new Error('reporter bug')
      })
      await expect(client.pget('/api/data/foo')).rejects.toBe(refusal)
      setErrorReporter(async () => {
        throw new Error('reporter bug')
      })
      await expect(client.pget('/api/data/foo')).rejects.toBe(refusal)
      await settle()
      process.off('unhandledRejection', onRejection)

      expect(rejections).toEqual([])
      expect(consoleError).toHaveBeenCalledTimes(2)
      consoleError.mockRestore()
    })
  })

  // A write may run for 10 minutes and still go through: past 2 minutes, an
  // answer is worth knowing of too.
  describe('slow answer reporter', () => {
    const settle = () => new Promise(resolve => setTimeout(resolve))
    // Every request seems to run for the given time.
    const runFor = duration => {
      let now = 0
      return vi.spyOn(Date, 'now').mockImplementation(() => (now += duration))
    }
    // Every request gets its headers, then its whole answer, after the given
    // times.
    const respondAfter = (headersAfter, answerAfter) => {
      h.clock = { now: 0, headersAfter, answerAfter }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
    }

    afterEach(() => {
      setSlowReporter(null)
      vi.restoreAllMocks()
    })

    test('hears of an answer that came after 2 minutes', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {} }
      runFor(120001)
      await client.pput('/api/data/a', {})
      await settle()
      expect(reporter).toHaveBeenCalledWith({
        method: 'PUT',
        path: '/api/data/a',
        duration: 120001
      })
    })

    test('says nothing of an answer within 2 minutes', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {} }
      runFor(120000)
      await client.ppost('/api/data/a', {})
      await settle()
      expect(reporter).not.toHaveBeenCalled()
    })

    test('hears of an answer that came by the deadline of its request', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {} }
      runFor(300000)
      await client.pget('/api/data/a')
      runFor(600000)
      await client.pput('/api/data/b', {})
      await settle()
      expect(reporter.mock.calls).toEqual([
        [{ method: 'GET', path: '/api/data/a', duration: 300000 }],
        [{ method: 'PUT', path: '/api/data/b', duration: 600000 }]
      ])
    })

    // The computer went into sleep mode: the timers that would have cut the
    // request stopped, and the clock went on.
    test('says nothing of an answer read past the deadline of its request', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {} }
      runFor(300001)
      await client.pget('/api/data/a')
      runFor(600001)
      await client.pput('/api/data/b', {})
      await settle()
      expect(reporter).not.toHaveBeenCalled()
    })

    // Awake, superagent cuts a read whose headers take over a minute: they
    // came on waking from sleep mode, along with the rest of the answer.
    test('says nothing of a read whose headers came past the response timeout', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {} }
      respondAfter(224532, 224533)
      await client.pget('/api/data/a')
      await client.searchData('a', 10, 0, ['assets'])
      await settle()
      expect(reporter).not.toHaveBeenCalled()
    })

    // A long list may take far longer to come than its headers, on a slow
    // network for one.
    test('hears of a read whose headers came by the response timeout', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {} }
      respondAfter(60000, 200000)
      await client.pget('/api/data/a')
      await settle()
      expect(reporter).toHaveBeenCalledWith({
        method: 'GET',
        path: '/api/data/a',
        duration: 200000
      })
    })

    test('hears of a write whatever the time of its headers', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {} }
      respondAfter(224532, 224533)
      await client.pput('/api/data/b', {})
      await settle()
      expect(reporter).toHaveBeenCalledWith({
        method: 'PUT',
        path: '/api/data/b',
        duration: 224533
      })
    })

    test('leaves a failure to the error reporter', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.error = { status: 500, response: { status: 500, body: {} } }
      runFor(200000)
      await client.pget('/api/data/a').catch(() => {})
      await settle()
      expect(reporter).not.toHaveBeenCalled()
    })

    test('leaves a JSON answer with an empty text to the error reporter', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = {
        status: 200,
        type: 'application/json',
        text: '',
        body: null
      }
      runFor(200000)
      await client.ppost('/api/data/a', {}).catch(() => {})
      await settle()
      expect(reporter).not.toHaveBeenCalled()
    })

    // Their time follows the size of the files: the attachments of a
    // comment, for one, go through ppost.
    test('leaves the uploads and downloads of files out', async () => {
      const reporter = vi.fn()
      setSlowReporter(reporter)
      h.response = { body: {}, text: '' }
      runFor(200000)
      await client.ppostFile('/api/pictures/p1', {}).promise
      await client.ppost('/api/actions/tasks/t1/comment', new FormData())
      await client.getText('/api/d.txt')
      await client.getBlob('/api/e.png')
      await client.pget('/api/data/f')
      await settle()
      expect(reporter.mock.calls).toEqual([
        [{ method: 'GET', path: '/api/data/f', duration: 200000 }]
      ])
    })

    test('a failing reporter leaves the answer as it was', async () => {
      const rejections = []
      const onRejection = reason => rejections.push(reason)
      process.on('unhandledRejection', onRejection)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      h.response = { body: { id: 'a' } }
      runFor(200000)

      setSlowReporter(() => {
        throw new Error('reporter bug')
      })
      await expect(client.pget('/api/data/a')).resolves.toEqual({ id: 'a' })
      setSlowReporter(async () => {
        throw new Error('reporter bug')
      })
      await expect(client.pget('/api/data/a')).resolves.toEqual({ id: 'a' })
      await settle()
      process.off('unhandledRejection', onRejection)

      expect(rejections).toEqual([])
      expect(consoleError).toHaveBeenCalledTimes(2)
    })
  })

  describe('buildQuery', () => {
    test('drops empty values so an unset filter never reaches the API', () => {
      expect(
        buildQuery({
          limit: 100,
          after: null,
          before: undefined,
          project_id: '',
          person_ids: []
        })
      ).toBe('limit=100')
    })

    test('repeats the key once per array entry', () => {
      expect(buildQuery({ person_ids: ['a', 'b'] })).toBe(
        'person_ids=a&person_ids=b'
      )
    })

    test('escapes values', () => {
      expect(buildQuery({ name_prefixes: ['%'] })).toBe('name_prefixes=%25')
    })
  })

  describe('log endpoints', () => {
    test('getEvents maps the filters to query parameters', async () => {
      h.response = { body: [] }
      await client.getEvents({
        limit: 1000,
        after: '2026-07-01T00:00:00',
        personIds: ['person-1', 'person-2'],
        namePrefixes: ['task'],
        nameSuffixes: ['update', 'new'],
        onlyFiles: true,
        projectId: 'project-1'
      })
      expect(h.calls[0].path).toBe(
        '/api/data/events/last?after=2026-07-01T00%3A00%3A00&limit=1000' +
          '&project_id=project-1&only_files=true' +
          '&person_ids=person-1&person_ids=person-2' +
          '&name_prefixes=task&name_suffixes=update&name_suffixes=new'
      )
    })

    test('getLoginLogs passes the cursor and the person filter', async () => {
      h.response = { body: [] }
      await client.getLoginLogs({
        limit: 100,
        lastLoginLogId: 'log-1',
        personIds: ['person-1']
      })
      expect(h.calls[0].path).toBe(
        '/api/data/events/login-logs/last?limit=100' +
          '&cursor_login_log_id=log-1&person_ids=person-1'
      )
    })
  })
})
