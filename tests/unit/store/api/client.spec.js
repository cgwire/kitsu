// @vitest-environment node

import process from 'node:process'
import { vi } from 'vitest'

// Fake superagent: every call returns a thenable request that resolves with
// h.response or rejects with h.error, while recording what was requested.
// With h.clock set, sending the request gives it an XHR, as superagent does,
// and moves the clock to the time its headers come (none come when
// headersAfter is null), then to its whole answer or its failure. h.onRequest
// runs as each request is made.
const h = vi.hoisted(() => ({
  response: null,
  error: null,
  calls: [],
  sent: null,
  responseType: null,
  timeout: null,
  clock: null,
  onRequest: null
}))

vi.mock('superagent', () => {
  const makeRequest = () => {
    h.onRequest?.()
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
        xhr.status = 0
        request.xhr = xhr
        const changeState = (readyState, after) => {
          clock.now = sentAt + after
          xhr.readyState = readyState
          xhr.dispatchEvent(new Event('readystatechange'))
        }
        return Promise.resolve()
          .then(() => {
            if (clock.headersAfter !== null) {
              xhr.status = h.error?.status ?? 200
              changeState(2, clock.headersAfter)
              // Each chunk of the body tells its listeners too.
              changeState(3, (clock.headersAfter + clock.answerAfter) / 2)
            }
            // A request cut on the way, or past its timeout, which superagent
            // aborts, turns done with no status.
            if (h.error && !h.error.status) xhr.status = 0
            changeState(4, clock.answerAfter)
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
  getRequestStats,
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
    h.onRequest = null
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

  // A large file on a slow connection takes longer than the ten minutes a
  // write may last.
  test('ppostFile waits for an upload without a time limit', async () => {
    h.response = { body: {} }
    await client.ppostFile('/api/pictures/p1', {}).promise
    expect(h.calls).toEqual([{ method: 'POST', path: '/api/pictures/p1' }])
    expect(h.timeout).toBeNull()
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
      // Sent, then its headers, then its last line.
      vi.spyOn(Date, 'now')
        .mockReturnValueOnce(0)
        .mockReturnValueOnce(1500)
        .mockReturnValueOnce(200000)
      await expect(
        client.pgetNdjson('/api/data/assets/with-tasks')
      ).resolves.toEqual([{ id: 'asset-1' }])
      await new Promise(resolve => setTimeout(resolve))
      expect(reporter).toHaveBeenCalledWith({
        method: 'GET',
        path: '/api/data/assets/with-tasks?stream=true&compact=true',
        order: expect.any(Number),
        duration: 200000,
        headersMs: 1500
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
        vi.spyOn(Date, 'now')
          .mockReturnValueOnce(1000)
          .mockReturnValueOnce(1400)
          .mockReturnValue(5000)
        await expect(client.pgetNdjson(PATH)).rejects.toBe(cut)
        await new Promise(resolve => setTimeout(resolve))
        expect(errors.markRequestFailure).toHaveBeenCalledWith(cut)
        expect(reporter).toHaveBeenCalledWith(cut, {
          method: 'GET',
          path: STREAM_PATH,
          order: expect.any(Number),
          duration: 4000,
          headersMs: 400
        })
      })

      // The deadline timer stopped while the computer was in sleep mode.
      test('says nothing of a body the network cut past the deadline', async () => {
        const cut = new TypeError('network error')
        vi.stubGlobal(
          'fetch',
          vi.fn(async () => streaming(controller => controller.error(cut)))
        )
        vi.spyOn(Date, 'now')
          .mockReturnValueOnce(1000)
          .mockReturnValueOnce(1400)
          .mockReturnValue(301001)
        await expect(client.pgetNdjson(PATH)).rejects.toBe(cut)
        await new Promise(resolve => setTimeout(resolve))
        expect(errors.markRequestFailure).toHaveBeenCalledWith(cut)
        expect(reporter).not.toHaveBeenCalled()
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
        const err = await failure
        expect(err).toMatchObject({ timeout: 300000, isTimeout: true })
        expect(errors.markRequestFailure).toHaveBeenCalled()
        expect(reporter).toHaveBeenCalledWith(err, {
          method: 'GET',
          path: STREAM_PATH,
          order: expect.any(Number),
          duration: 300000,
          headersMs: 0
        })
      })

      // The deadline comes at its time or later: however late, its timeout is
      // reported.
      test('reports a body stopped late by the deadline as a timeout', async () => {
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
        vi.spyOn(Date, 'now')
          .mockReturnValueOnce(1000)
          .mockReturnValueOnce(1400)
          .mockReturnValue(11818204)
        const failure = client.pgetNdjson(PATH).catch(err => err)
        await vi.advanceTimersByTimeAsync(300000)
        const err = await failure
        expect(err).toMatchObject({ timeout: 300000, isTimeout: true })
        expect(reporter).toHaveBeenCalledWith(err, {
          method: 'GET',
          path: STREAM_PATH,
          order: expect.any(Number),
          duration: 11817204,
          headersMs: 400
        })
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
      vi.restoreAllMocks()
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
      const times = {
        order: expect.any(Number),
        duration: expect.any(Number)
      }
      expect(reporter.mock.calls).toEqual([
        [refusal, { method: 'GET', path: '/api/data/a', ...times }],
        [refusal, { method: 'PUT', path: '/api/data/b', ...times }],
        [refusal, { method: 'POST', path: '/api/data/c', ...times }],
        [refusal, { method: 'GET', path: '/api/d.txt', ...times }],
        [refusal, { method: 'GET', path: '/api/e.png', ...times }]
      ])
    })

    // Kitsu gives up the upload of a file whose comment was deleted.
    test('does not hear of an upload Kitsu aborts', async () => {
      const reporter = vi.fn()
      setErrorReporter(reporter)
      h.error = Object.assign(new Error('Aborted'), { code: 'ABORTED' })

      await expect(client.ppostFile('/api/data/c', {}).promise).rejects.toBe(
        h.error
      )
      await settle()

      expect(reporter).not.toHaveBeenCalled()
      expect(errors.markRequestFailure).not.toHaveBeenCalled()
      expect(getRequestStats().inFlight).toBe(0)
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
        order: expect.any(Number),
        duration: 60000
      })
    })

    // Headers that came tell an answer cut on its way from a server that
    // never started to send it.
    test('tells when the headers of the failed request came', async () => {
      const reporter = vi.fn()
      setErrorReporter(reporter)
      h.clock = { now: 5000, headersAfter: 2000, answerAfter: 300000 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.error = { timeout: 300000 }
      await client.pget('/api/data/a').catch(() => {})
      h.clock.headersAfter = null
      h.clock.answerAfter = 60000
      h.error = { timeout: 60000 }
      await client.pget('/api/data/b').catch(() => {})
      await settle()
      expect(reporter.mock.calls.map(([, request]) => request)).toEqual([
        {
          method: 'GET',
          path: '/api/data/a',
          order: expect.any(Number),
          duration: 300000,
          headersMs: 2000
        },
        {
          method: 'GET',
          path: '/api/data/b',
          order: expect.any(Number),
          duration: 60000,
          headersMs: null
        }
      ])
    })

    // The headers of an upload come once its whole body is sent: their time
    // tells of the upload, not of the server.
    test('tells no headers time for a failed upload', async () => {
      const reporter = vi.fn()
      setErrorReporter(reporter)
      h.clock = { now: 0, headersAfter: 240000, answerAfter: 600000 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.error = { timeout: 600000 }
      await client.ppost('/api/data/a', new FormData()).catch(() => {})
      await settle()
      expect(reporter.mock.calls[0][1]).toStrictEqual({
        method: 'POST',
        path: '/api/data/a',
        order: expect.any(Number),
        duration: 600000
      })
    })

    // The computer went into sleep mode: the timers that would have cut the
    // request stopped, and the network cut it on waking up.
    describe('a request the network cut past one of its timers', () => {
      const cut = { crossDomain: true }
      // The request gets its headers, then is cut, after the given times.
      const cutAfter = (headersAfter, answerAfter) => {
        h.clock = { now: 0, headersAfter, answerAfter }
        vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      }
      const getReportedPaths = reporter =>
        reporter.mock.calls.map(([, { path }]) => path)

      // Awake, superagent cuts a read still without headers after a minute.
      test('is not heard of when a read had no headers past its response timeout', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = cut
        cutAfter(null, 60000)
        await client.pget('/api/data/a').catch(() => {})
        cutAfter(null, 60001)
        await expect(client.pget('/api/data/b')).rejects.toBe(cut)
        cutAfter(null, 224533)
        await client.searchData('b', 10, 0, ['assets']).catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual(['/api/data/a'])
        expect(errors.markRequestFailure).toHaveBeenCalledTimes(3)
      })

      // Headers past their timeout already came across a sleep, as for an
      // answer: whatever cut the request then tells nothing either.
      test('is not heard of once its headers came past their timeout', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = cut
        cutAfter(60000, 100000)
        await client.pget('/api/data/a').catch(() => {})
        cutAfter(60001, 100000)
        await client.pget('/api/data/b').catch(() => {})
        h.error = { timeout: 300000 }
        cutAfter(60001, 300000)
        await client.pget('/api/data/c').catch(() => {})
        h.error = { timeout: 600000 }
        cutAfter(600001, 600002)
        await client.pput('/api/data/d', {}).catch(() => {})
        h.error = cut
        cutAfter(240000, 300000)
        await client.pput('/api/data/e', {}).catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual([
          '/api/data/a',
          '/api/data/e'
        ])
      })

      test('is not heard of past its deadline, headers or not', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = cut
        cutAfter(2000, 300000)
        await client.pget('/api/data/a').catch(() => {})
        cutAfter(240000, 600000)
        await client.pput('/api/data/b', {}).catch(() => {})
        cutAfter(2000, 300001)
        await client.pget('/api/data/c').catch(() => {})
        cutAfter(null, 600001)
        await client.pput('/api/data/d', {}).catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual([
          '/api/data/a',
          '/api/data/b'
        ])
      })

      // A write sets no response timeout: Zou may take minutes to answer it.
      test('is heard of when a write had no headers for minutes', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = cut
        cutAfter(null, 224533)
        await client.pput('/api/data/a', {}).catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual(['/api/data/a'])
      })

      // Their headers are not watched: a read cut after a minute may have
      // been downloading.
      test('is heard of past the response timeout when its headers are not watched', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = cut
        cutAfter(null, 200000)
        await client.getText('/api/a.txt').catch(() => {})
        cutAfter(null, 300001)
        await client.getText('/api/b.txt').catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual(['/api/a.txt'])
      })

      // Unlike a file sent by ppostFile, an upload sent by ppost has the
      // deadline of a write.
      test('is not heard of when an upload ran past its deadline', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = cut
        cutAfter(null, 600000)
        await client.ppost('/api/data/a', new FormData()).catch(() => {})
        cutAfter(null, 600001)
        await client.ppost('/api/data/b', new FormData()).catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual(['/api/data/a'])
      })

      test('is heard of whatever its duration when it has no timer', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = cut
        cutAfter(null, 14400000)
        await client.ppostFile('/api/data/a', {}).promise.catch(() => {})
        await client.getBlob('/api/b.png').catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual([
          '/api/data/a',
          '/api/b.png'
        ])
      })

      // A deadline that cut it while its headers came in time, or an answer
      // of the server, however late, still tells of the network.
      test('is heard of when its deadline cut it or the server answered', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = { timeout: 300000 }
        cutAfter(2000, 458588)
        await client.pget('/api/data/a').catch(() => {})
        h.error = { status: 500, response: { status: 500 } }
        cutAfter(400000, 400001)
        await client.pget('/api/data/b').catch(() => {})
        h.error = null
        h.response = {
          status: 200,
          type: 'application/json',
          text: '',
          body: null
        }
        cutAfter(400000, 400001)
        await client.pget('/api/data/c').catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual([
          '/api/data/a',
          '/api/data/b',
          '/api/data/c'
        ])
      })
    })

    // Both timers of a read stopped while the computer was in sleep mode. On
    // waking up, the response timer, due first, cut the read: its deadline
    // had passed too.
    describe('a response timeout run past the deadline', () => {
      const responseTimeout = { timeout: 60000 }
      const timeOutAfter = answerAfter => {
        h.clock = { now: 0, headersAfter: null, answerAfter }
        vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      }
      const getReportedPaths = reporter =>
        reporter.mock.calls.map(([, { path }]) => path)

      test('is not heard of', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = responseTimeout
        timeOutAfter(60002)
        await client.pget('/api/data/a').catch(() => {})
        timeOutAfter(300000)
        await client.pget('/api/data/b').catch(() => {})
        timeOutAfter(300001)
        await expect(client.pget('/api/data/c')).rejects.toBe(responseTimeout)
        timeOutAfter(11817204)
        await client.searchData('d', 10, 0, ['assets']).catch(() => {})
        await client.getText('/api/e.txt').catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual([
          '/api/data/a',
          '/api/data/b'
        ])
        expect(errors.markRequestFailure).toHaveBeenCalledTimes(5)
      })

      // A write and a streamed list set no response timeout: only their
      // deadline cuts them, at its time or later, and telling a late one would
      // take an arbitrary margin.
      test('is a read only: a deadline that cut a request late is heard of', async () => {
        const reporter = vi.fn()
        setErrorReporter(reporter)
        h.error = { timeout: 600000 }
        timeOutAfter(11817204)
        await client.pput('/api/data/a', {}).catch(() => {})
        await settle()
        expect(getReportedPaths(reporter)).toEqual(['/api/data/a'])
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
        {
          method: 'POST',
          path: '/api/data/a',
          order: expect.any(Number),
          duration: expect.any(Number)
        }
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
        order: expect.any(Number),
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
        [
          {
            method: 'GET',
            path: '/api/data/a',
            order: expect.any(Number),
            duration: 300000
          }
        ],
        [
          {
            method: 'PUT',
            path: '/api/data/b',
            order: expect.any(Number),
            duration: 600000
          }
        ]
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
        order: expect.any(Number),
        duration: 200000,
        headersMs: 60000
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
        order: expect.any(Number),
        duration: 224533,
        headersMs: 224532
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
        [
          {
            method: 'GET',
            path: '/api/data/f',
            order: expect.any(Number),
            duration: 200000
          }
        ]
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

  // Sentry tells, along with a timeout, a request left without an answer, or
  // a slow answer, how many requests were running and how fast the last
  // answers of the past 10 minutes came.
  describe('request stats', () => {
    const PATH = '/api/data/shots/with-tasks'
    const listOf = body => ({
      ok: true,
      status: 200,
      headers: { get: () => 'application/x-ndjson' },
      body
    })
    const listReading = text =>
      listOf(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(text))
            controller.close()
          }
        })
      )
    const header = '{"compact":true,"shot_fields":["id"],"task_fields":[]}\n'

    afterEach(() => {
      setErrorReporter(null)
      setSlowReporter(null)
      vi.restoreAllMocks()
      vi.unstubAllGlobals()
      vi.useRealTimers()
    })

    // The other tests compare with a count taken before them: this one
    // starts from a module that has seen no request.
    test('counts from no request in flight', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      expect(freshStats()).toEqual({ inFlight: 0, recentHeadersMs: [] })
      h.response = { body: {} }
      const answer = freshClient.pget('/api/data/a')
      expect(freshStats().inFlight).toBe(1)
      await answer
      expect(freshStats()).toEqual({ inFlight: 0, recentHeadersMs: [] })
    })

    test('counts the requests in flight until they settle', async () => {
      h.response = { body: {}, text: '' }
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => listReading(header))
      )
      const before = getRequestStats().inFlight
      const answers = [
        client.pget('/api/data/a'),
        client.pgetNdjson(PATH),
        client.ppostFile('/api/pictures/p1', {}).promise,
        client.getText('/api/d.txt'),
        client.getBlob('/api/e.png')
      ]
      expect(getRequestStats().inFlight).toBe(before + 5)
      await Promise.all(answers)
      expect(getRequestStats().inFlight).toBe(before)
    })

    test('counts a request out once it failed or sent back to login', async () => {
      const before = getRequestStats().inFlight
      h.error = { status: 500, response: { status: 500, body: {} } }
      await client.pget('/api/data/a').catch(() => {})
      await client.ppostFile('/api/pictures/p1', {}).promise.catch(() => {})
      await client.getText('/api/d.txt').catch(() => {})
      await client.getBlob('/api/e.png').catch(() => {})
      const cut = new TypeError('network error')
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          listOf(
            new ReadableStream({ pull: controller => controller.error(cut) })
          )
        )
      )
      await client.pgetNdjson(PATH).catch(() => {})
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => listReading(`${header}{not json\n`))
      )
      await client.pgetNdjson(PATH).catch(() => {})
      h.error = { response: { status: 401 } }
      client.pget('/api/data/b')
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({ status: 401 }))
      )
      client.pgetNdjson(PATH)
      await new Promise(resolve => setTimeout(resolve))
      expect(getRequestStats().inFlight).toBe(before)
    })

    // The legacy request counts itself.
    test('counts a list read through the legacy request once', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({
          ok: false,
          status: 400,
          headers: { get: () => 'application/json' }
        }))
      )
      h.response = { body: [] }
      const before = getRequestStats().inFlight
      let inFlightOnFallback = null
      h.onRequest = () => {
        inFlightOnFallback = getRequestStats().inFlight
      }
      await client.pgetNdjson(PATH)
      expect(inFlightOnFallback).toBe(before + 1)
      expect(getRequestStats().inFlight).toBe(before)
    })

    test('counts a list read once when its stream request fails', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('Failed to fetch')
        })
      )
      h.response = { body: [] }
      const before = getRequestStats().inFlight
      let inFlightOnFallback = null
      h.onRequest = () => {
        inFlightOnFallback = getRequestStats().inFlight
      }
      await client.pgetNdjson(PATH)
      expect(inFlightOnFallback).toBe(before + 1)
      expect(getRequestStats().inFlight).toBe(before)
    })

    // The reporters tell of the other requests.
    test('counts a failed request out before the reporter hears of it', async () => {
      const seen = []
      setErrorReporter(() => seen.push(getRequestStats().inFlight))
      const before = getRequestStats().inFlight
      h.error = { status: 500, response: { status: 500, body: {} } }
      await client.pget('/api/data/a').catch(() => {})
      await client.ppostFile('/api/pictures/p1', {}).promise.catch(() => {})
      await client.getText('/api/d.txt').catch(() => {})
      await client.getBlob('/api/e.png').catch(() => {})
      const cut = new TypeError('network error')
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          listOf(
            new ReadableStream({ pull: controller => controller.error(cut) })
          )
        )
      )
      await client.pgetNdjson(PATH).catch(() => {})
      await new Promise(resolve => setTimeout(resolve))
      expect(seen).toEqual([before, before, before, before, before])
    })

    test('counts a slow answer out before the reporter hears of it', async () => {
      const seen = []
      setSlowReporter(() => seen.push(getRequestStats().inFlight))
      const before = getRequestStats().inFlight
      h.response = { body: {} }
      h.clock = { now: 0, headersAfter: 1000, answerAfter: 150000 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      await client.pget('/api/data/a')
      // The list gets its headers and its whole body 150 s after it starts.
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          h.clock.now += 150000
          return listReading(header)
        })
      )
      await client.pgetNdjson(PATH)
      await new Promise(resolve => setTimeout(resolve))
      expect(seen).toEqual([before, before])
    })

    test('keeps the time the headers of the last 10 answers took', async () => {
      h.response = { body: {} }
      h.clock = { now: 0, headersAfter: 0, answerAfter: 0 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const times = Array.from({ length: 12 }, (_, index) => (index + 1) * 100)
      // One answer after the other, each with its own clock.
      for (const time of times) {
        h.clock.headersAfter = time
        h.clock.answerAfter = time + 50
        await client.pget('/api/data/a')
      }
      expect(getRequestStats().recentHeadersMs).toEqual(times.slice(2))
    })

    // An error status is an answer too: its headers tell of the server.
    test('keeps the headers time of an answer with an error status', async () => {
      h.error = { status: 500, response: { status: 500, body: {} } }
      h.clock = { now: 0, headersAfter: 640, answerAfter: 700 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const before = getRequestStats().recentHeadersMs
      await client.pget('/api/data/a').catch(() => {})
      expect(getRequestStats().recentHeadersMs).toEqual(
        [...before, 640].slice(-10)
      )
    })

    // A connection lost before the headers, well within the timeouts.
    test('keeps no headers time for a request that got none', async () => {
      h.error = { crossDomain: true }
      h.clock = { now: 0, headersAfter: null, answerAfter: 5000 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const before = getRequestStats().recentHeadersMs
      await client.pget('/api/data/a').catch(() => {})
      expect(getRequestStats().recentHeadersMs).toEqual(before)
    })

    // The headers of an upload come once its whole body is sent.
    test('keeps no headers time for an upload', async () => {
      h.response = { body: {} }
      h.clock = { now: 0, headersAfter: 240000, answerAfter: 240050 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const before = getRequestStats().recentHeadersMs
      await client.ppost('/api/data/a', new FormData())
      expect(getRequestStats().recentHeadersMs).toEqual(before)
    })

    // Awake, superagent cuts a read whose headers take longer than its
    // response timeout: headers that came later almost always came across
    // a sleep.
    test('keeps no headers time of a read past its response timeout', async () => {
      h.response = { body: {} }
      h.clock = { now: 0 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const before = getRequestStats().recentHeadersMs
      // One answer after the other, each with its own clock.
      for (const time of [777, 60000, 60001]) {
        h.clock = { now: 0, headersAfter: time, answerAfter: time + 50 }
        await client.pget('/api/data/a')
      }
      expect(getRequestStats().recentHeadersMs).toEqual(
        [...before, 777, 60000].slice(-10)
      )
      expect(getRequestStats(0).later.waitsMs).toEqual([])
    })

    // Awake, a timer cuts a request at its deadline: headers that came later
    // almost always came across a sleep.
    test('keeps no headers time of a write past its deadline', async () => {
      h.response = { body: {} }
      h.clock = { now: 0 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const before = getRequestStats().recentHeadersMs
      // One answer after the other, each with its own clock.
      for (const time of [888, 600000, 600001]) {
        h.clock = { now: 0, headersAfter: time, answerAfter: time }
        await client.pput('/api/data/a', {})
      }
      expect(getRequestStats().recentHeadersMs).toEqual(
        [...before, 888, 600000].slice(-10)
      )
    })

    test('keeps no headers time of a list past its deadline', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => listReading(header))
      )
      let now = 0
      vi.spyOn(Date, 'now').mockImplementation(() => now)
      const before = getRequestStats().recentHeadersMs
      // One answer after the other: each list starts at 0 and gets its
      // headers at its time.
      for (const time of [999, 300000, 300001]) {
        now = 0
        const answer = client.pgetNdjson(PATH)
        now = time
        await answer
      }
      expect(getRequestStats().recentHeadersMs).toEqual(
        [...before, 999, 300000].slice(-10)
      )
      expect(getRequestStats(0).later.waitsMs).toEqual([])
    })

    // An answer from before a sleep or a long pause tells nothing of the
    // network now.
    test('leaves out the headers times older than 10 minutes', async () => {
      h.response = { body: {} }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.clock = { now: 0, headersAfter: 4321, answerAfter: 4400 }
      await client.pget('/api/data/a')
      h.clock = { now: 3088, headersAfter: 1234, answerAfter: 1300 }
      await client.pget('/api/data/b')
      h.clock.now = 4321 + 600000
      const timesOnTime = getRequestStats().recentHeadersMs
      h.clock.now += 1
      expect(timesOnTime.slice(-2)).toEqual([4321, 1234])
      expect(getRequestStats().recentHeadersMs).toEqual([
        ...timesOnTime.slice(0, -2),
        1234
      ])
    })

    // A list answered with an error, or by an older Zou, got its headers
    // before the legacy request takes over.
    test('keeps the headers time of a list answered with an error', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => ({
          ok: false,
          status: 403,
          headers: { get: () => 'application/json' }
        }))
      )
      h.response = { body: [] }
      const now = vi.spyOn(Date, 'now').mockReturnValue(2000)
      const before = getRequestStats().recentHeadersMs
      now.mockReturnValueOnce(1000).mockReturnValueOnce(1750)
      await client.pgetNdjson(PATH)
      expect(getRequestStats().recentHeadersMs).toEqual(
        [...before, 750].slice(-10)
      )
    })

    test('keeps the time the headers of a list took', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => listReading(header))
      )
      const now = vi.spyOn(Date, 'now').mockReturnValue(2000)
      const before = getRequestStats().recentHeadersMs
      now.mockReturnValueOnce(1000).mockReturnValueOnce(1750)
      await client.pgetNdjson(PATH)
      expect(getRequestStats().recentHeadersMs).toEqual(
        [...before, 750].slice(-10)
      )
    })

    test('hands a copy of the times', async () => {
      h.response = { body: {} }
      h.clock = { now: 0, headersAfter: 321, answerAfter: 400 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      await client.pget('/api/data/a')
      const times = getRequestStats().recentHeadersMs
      expect(times.slice(-1)).toEqual([321])
      times.push(123456)
      expect(getRequestStats().recentHeadersMs).toEqual(times.slice(0, -1))
    })

    // The answers that came while a request waited tell whether the server
    // was slow for every request, even once later answers fill the last 10.
    test('hands the headers times of the requests sent after a request', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      h.response = { body: {} }
      h.clock = { now: 1000 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const times = [11200, 20600, 2500, ...Array(10).fill(90)]
      // One answer after the other, each with its own clock.
      for (const time of times) {
        h.clock.headersAfter = time
        h.clock.answerAfter = time + 50
        await freshClient.pget('/api/data/a')
      }
      expect(freshStats(0)).toEqual({
        inFlight: 0,
        recentHeadersMs: times.slice(-10),
        later: { headersMs: times, nbWithoutHeaders: 0, waitsMs: [] }
      })
    })

    // The answer of the reported request, and those of the requests sent
    // before it, tell nothing of the time it waited. The order of sending
    // holds whatever the clock says.
    test('leaves out the reported request and those sent before it', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      h.response = { body: {} }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.clock = { now: 1000, headersAfter: 700, answerAfter: 800 }
      await freshClient.pget('/api/data/a')
      h.clock = { now: 1000, headersAfter: 5000, answerAfter: 5100 }
      await freshClient.pget('/api/data/b')
      h.clock = { now: 999, headersAfter: 300, answerAfter: 400 }
      await freshClient.pget('/api/data/c')
      h.clock = { now: 1000, headersAfter: 40, answerAfter: 50 }
      await freshClient.pget('/api/data/d')
      expect(freshStats(2).later.headersMs).toEqual([300, 40])
    })

    test('leaves out the later answers older than 10 minutes', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      h.response = { body: {} }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.clock = { now: 1001, headersAfter: 300, answerAfter: 400 }
      await freshClient.pget('/api/data/a')
      h.clock.now = 1301 + 600000
      expect(freshStats(0).later.headersMs).toEqual([300])
      h.clock.now += 1
      expect(freshStats(0).later.headersMs).toEqual([])
    })

    // Kept for 10 minutes, the times of a tab open for days stay few. A clock
    // set back shows those that were dropped.
    test('drops the times older than 10 minutes as new ones come', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      h.response = { body: {} }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.clock = { now: 900, headersAfter: 100, answerAfter: 150 }
      await freshClient.pget('/api/data/a')
      h.clock = { now: 699800, headersAfter: 200, answerAfter: 250 }
      await freshClient.pget('/api/data/b')
      h.clock.now = 1000
      const stats = freshStats(0)
      expect(stats.recentHeadersMs).toEqual([200])
      expect(stats.later.headersMs).toEqual([200])
    })

    // A write may wait up to 10 minutes: its time stays for 10 minutes once
    // its headers came, whenever it was sent.
    test('keeps the time of a long answer while its headers are recent', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      h.response = { body: {} }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.clock = { now: 1000, headersAfter: 500000, answerAfter: 500050 }
      await freshClient.pput('/api/data/a', {})
      h.clock = { now: 900000, headersAfter: 100, answerAfter: 150 }
      await freshClient.pget('/api/data/b')
      const stats = freshStats(0)
      expect(stats.recentHeadersMs).toEqual([500000, 100])
      expect(stats.later.headersMs).toEqual([500000, 100])
    })

    // A server that stopped answering for a while leaves the requests sent
    // meanwhile cut, or still waiting: their answers alone would read well.
    test('counts the requests sent after a request that ended without headers', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.error = { timeout: 60000 }
      h.clock = { now: 1000, headersAfter: null, answerAfter: 60000 }
      await freshClient.pget('/api/data/a').catch(() => {})
      h.clock = { now: 1001, headersAfter: null, answerAfter: 60000 }
      await freshClient.pget('/api/data/b').catch(() => {})
      h.error = { crossDomain: true }
      h.clock = { now: 70000, headersAfter: null, answerAfter: 3000 }
      await freshClient.pput('/api/data/c', {}).catch(() => {})
      // The headers of an upload are not watched: one that fails stays out.
      h.clock = { now: 74000, headersAfter: null, answerAfter: 500 }
      await freshClient.ppost('/api/data/f', new FormData()).catch(() => {})
      // An error status is an answer: its headers came.
      h.error = { status: 500, response: { status: 500, body: {} } }
      h.clock = { now: 75000, headersAfter: 640, answerAfter: 700 }
      await freshClient.pget('/api/data/d').catch(() => {})
      h.error = null
      h.response = { body: {} }
      h.clock = { now: 76000, headersAfter: 90, answerAfter: 100 }
      await freshClient.pget('/api/data/e')
      expect(freshStats(1)).toEqual({
        inFlight: 0,
        recentHeadersMs: [640, 90],
        later: { headersMs: [640, 90], nbWithoutHeaders: 2, waitsMs: [] }
      })
    })

    // The computer went into sleep mode: the network cut these requests on
    // waking up, which tells nothing of it.
    test('leaves out the requests the network cut past one of their timers', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.error = { crossDomain: true }
      h.clock = { now: 1000, headersAfter: null, answerAfter: 60001 }
      await freshClient.pget('/api/data/a').catch(() => {})
      h.clock = { now: 1000, headersAfter: null, answerAfter: 600001 }
      await freshClient.pput('/api/data/b', {}).catch(() => {})
      // Cut by the network within its timers, or by a timer. A write sets
      // no response timeout.
      h.clock = { now: 1000, headersAfter: null, answerAfter: 60000 }
      await freshClient.pget('/api/data/c').catch(() => {})
      h.clock = { now: 1000, headersAfter: null, answerAfter: 224533 }
      await freshClient.pput('/api/data/d', {}).catch(() => {})
      h.error = { timeout: 60000 }
      h.clock = { now: 1000, headersAfter: null, answerAfter: 60001 }
      await freshClient.pget('/api/data/e').catch(() => {})
      expect(freshStats(0).later.nbWithoutHeaders).toBe(3)
    })

    // The response timer, stopped by a sleep, ran on waking up.
    test('leaves out a read its response timeout cut past its deadline', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.error = { timeout: 60000 }
      h.clock = { now: 1000, headersAfter: null, answerAfter: 300001 }
      await freshClient.pget('/api/data/a').catch(() => {})
      h.clock = { now: 1000, headersAfter: null, answerAfter: 300000 }
      await freshClient.pget('/api/data/b').catch(() => {})
      expect(freshStats(0).later.nbWithoutHeaders).toBe(1)
    })

    test('leaves out a list whose stream request the network cut past its deadline', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      let now = 1001
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          now = 301002
          throw new TypeError('Failed to fetch')
        })
      )
      h.response = { body: [] }
      vi.spyOn(Date, 'now').mockImplementation(() => now)
      await freshClient.pgetNdjson(PATH)
      expect(freshStats(0).later.nbWithoutHeaders).toBe(0)
    })

    // A timer that ran late after a sleep still cut the request.
    test('counts a list whose stream request its deadline cut, however late', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      vi.useFakeTimers()
      vi.stubGlobal(
        'fetch',
        vi.fn(
          (url, { signal }) =>
            new Promise((_resolve, reject) => {
              signal.addEventListener('abort', () =>
                reject(new DOMException('Aborted', 'AbortError'))
              )
            })
        )
      )
      h.response = { body: [] }
      const list = freshClient.pgetNdjson(PATH)
      vi.setSystemTime(Date.now() + 400000)
      await vi.advanceTimersByTimeAsync(300000)
      await list
      expect(freshStats(0).later.nbWithoutHeaders).toBe(1)
    })

    // The network failed, or the deadline of the stream cut it. Its end, not
    // its start, counts for the 10 minutes.
    test('counts a list whose stream request failed as ended without headers', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      let now = 1001
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          now = 301001
          throw new TypeError('Failed to fetch')
        })
      )
      h.response = { body: [] }
      vi.spyOn(Date, 'now').mockImplementation(() => now)
      let laterOnFallback = null
      h.onRequest = () => {
        laterOnFallback = freshStats(0).later
      }
      await freshClient.pgetNdjson(PATH)
      expect(laterOnFallback).toEqual({
        headersMs: [],
        nbWithoutHeaders: 1,
        waitsMs: []
      })
      expect(freshStats(1).later.nbWithoutHeaders).toBe(0)
      now = 1001 + 600001
      expect(freshStats(0).later.nbWithoutHeaders).toBe(1)
    })

    test('leaves out the ends without headers older than 10 minutes', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.error = { timeout: 60000 }
      h.clock = { now: 1001, headersAfter: null, answerAfter: 60000 }
      await freshClient.pget('/api/data/a').catch(() => {})
      h.clock.now = 61001 + 600000
      expect(freshStats(0).later.nbWithoutHeaders).toBe(1)
      h.clock.now += 1
      expect(freshStats(0).later.nbWithoutHeaders).toBe(0)
    })

    // Uploads, and the text and files read by getText and getBlob, do not
    // watch their headers.
    test('tells how long the requests sent after a request have waited for their headers', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      h.response = { body: {}, text: '' }
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => listReading(header))
      )
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      const sendAt = (now, send) => {
        h.clock = { now, headersAfter: 100, answerAfter: 200 }
        return send()
      }
      const answers = [
        sendAt(1000, () => freshClient.pget('/api/data/a')),
        sendAt(1001, () => freshClient.pget('/api/data/b')),
        sendAt(31001, () => freshClient.pgetNdjson(PATH)),
        sendAt(
          40001,
          () => freshClient.ppostFile('/api/pictures/p1', {}).promise
        ),
        sendAt(40001, () =>
          freshClient.ppost('/api/actions/tasks/t1/comment', new FormData())
        ),
        sendAt(40001, () => freshClient.getText('/api/d.txt')),
        sendAt(40001, () => freshClient.getBlob('/api/e.png'))
      ]
      h.clock = { now: 41001 }
      const { inFlight, later } = freshStats(1)
      expect(inFlight).toBe(7)
      expect(later).toEqual({
        headersMs: [],
        nbWithoutHeaders: 0,
        waitsMs: [40000, 10000]
      })
      await Promise.all(answers)
      expect(freshStats(1).later.waitsMs).toEqual([])
    })

    // A page often sends its reads together: those sent after the reported
    // one, in the same millisecond, wait as it does.
    test('counts the requests sent after a request in the same millisecond', async () => {
      vi.resetModules()
      const {
        default: freshClient,
        getRequestStats: freshStats,
        setErrorReporter: setFreshErrorReporter
      } = await import('@/store/api/client')
      const fetchFailures = []
      vi.stubGlobal(
        'fetch',
        vi.fn(() => new Promise((_resolve, reject) => fetchFailures.push(reject)))
      )
      let later = null
      setFreshErrorReporter((err, { order }) => {
        later = freshStats(order).later
      })
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      h.error = { timeout: 60000 }
      h.clock = { now: 1000, headersAfter: null, answerAfter: 60000 }
      const cut = freshClient.pget('/api/data/a').catch(() => {})
      const lists = [freshClient.pgetNdjson(PATH), freshClient.pgetNdjson(PATH)]
      await cut
      await new Promise(resolve => setTimeout(resolve))
      expect(later).toEqual({
        headersMs: [],
        nbWithoutHeaders: 0,
        waitsMs: [60000, 60000]
      })
      expect(freshStats(3).later.waitsMs).toEqual([])
      h.error = null
      h.response = { body: [] }
      fetchFailures.forEach(reject => reject(new TypeError('Failed to fetch')))
      await Promise.all(lists)
    })

    test('tells the reporters the order their request was sent in', async () => {
      vi.resetModules()
      const {
        default: freshClient,
        setErrorReporter: setFreshErrorReporter,
        setSlowReporter: setFreshSlowReporter
      } = await import('@/store/api/client')
      const reporter = vi.fn()
      setFreshErrorReporter(reporter)
      const slowReporter = vi.fn()
      setFreshSlowReporter(slowReporter)
      h.error = { crossDomain: true }
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          listOf(
            new ReadableStream({
              pull: controller => controller.error(new TypeError('cut'))
            })
          )
        )
      )
      await freshClient.pget('/api/data/a').catch(() => {})
      await freshClient.ppostFile('/api/pictures/p1', {}).promise.catch(() => {})
      await freshClient.getText('/api/d.txt').catch(() => {})
      await freshClient.getBlob('/api/e.png').catch(() => {})
      await freshClient.pgetNdjson(PATH).catch(() => {})
      await new Promise(resolve => setTimeout(resolve))
      expect(reporter.mock.calls.map(([, { order }]) => order)).toEqual([
        1, 2, 3, 4, 5
      ])
      h.error = null
      h.response = { body: {} }
      h.clock = { now: 0, headersAfter: 130000, answerAfter: 130000 }
      vi.spyOn(Date, 'now').mockImplementation(() => h.clock.now)
      await freshClient.pput('/api/data/f', {})
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          h.clock.now = 130000
          return listReading(header)
        })
      )
      h.clock = { now: 0 }
      await freshClient.pgetNdjson(PATH)
      await new Promise(resolve => setTimeout(resolve))
      expect(slowReporter.mock.calls.map(([{ order }]) => order)).toEqual([
        6, 7
      ])
    })

    // A body cut on the way came after its headers.
    test('counts a list cut while downloading once, as answered', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          listOf(
            new ReadableStream({
              pull: controller => controller.error(new TypeError('cut'))
            })
          )
        )
      )
      vi.spyOn(Date, 'now').mockReturnValueOnce(1000).mockReturnValue(1080)
      await freshClient.pgetNdjson(PATH).catch(() => {})
      expect(freshStats(0).later).toEqual({
        headersMs: [80],
        nbWithoutHeaders: 0,
        waitsMs: []
      })
      expect(freshStats(1).later.headersMs).toEqual([])
    })

    // A long list may take far longer to come than its headers.
    test('counts a list still downloading as answered', async () => {
      vi.resetModules()
      const { default: freshClient, getRequestStats: freshStats } =
        await import('@/store/api/client')
      let body
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          listOf(
            new ReadableStream({
              start(controller) {
                body = controller
              }
            })
          )
        )
      )
      vi.spyOn(Date, 'now').mockReturnValueOnce(1001).mockReturnValue(1081)
      const answer = freshClient.pgetNdjson(PATH)
      await new Promise(resolve => setTimeout(resolve))
      expect(freshStats(0)).toEqual({
        inFlight: 1,
        recentHeadersMs: [80],
        later: { headersMs: [80], nbWithoutHeaders: 0, waitsMs: [] }
      })
      body.close()
      await answer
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
