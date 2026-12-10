// @vitest-environment node

import { vi } from 'vitest'

const h = vi.hoisted(() => ({
  init: null,
  captureMessage: null,
  setErrorReporter: null,
  setSlowReporter: null,
  authenticated: null,
  getRequestStats: null,
  requestStats: null
}))

vi.mock('@sentry/vue', () => {
  h.init = vi.fn()
  h.captureMessage = vi.fn()
  return {
    init: h.init,
    browserTracingIntegration: vi.fn(),
    captureMessage: h.captureMessage,
    setTag: vi.fn(),
    setUser: vi.fn()
  }
})

vi.mock('superagent', () => ({
  default: {
    get: vi.fn(() => ({ timeout: () => h.authenticated() }))
  }
}))

vi.mock('@/lib/chunk-error', () => ({ isChunkError: () => false }))

vi.mock('@/store/api/client', () => {
  h.setErrorReporter = vi.fn()
  h.setSlowReporter = vi.fn()
  h.getRequestStats = vi.fn(() => h.requestStats)
  return {
    getRequestStats: h.getRequestStats,
    setErrorReporter: h.setErrorReporter,
    setSlowReporter: h.setSlowReporter
  }
})

import errors from '@/lib/errors'
import sentry, {
  reportApiError,
  reportApiSlowAnswer,
  scrubSharedToken
} from '@/lib/sentry'

const OWN_ID = '11111111-1111-4111-8111-111111111111'
const OTHER_ID = '22222222-2222-4222-8222-222222222222'
const THIRD_ID = '33333333-3333-4333-8333-333333333333'

describe('lib/sentry', () => {
  let pageListeners

  beforeEach(() => {
    vi.clearAllMocks()
    pageListeners = {}
    vi.stubGlobal('window', {
      addEventListener: (name, listener) => {
        pageListeners[name] = listener
      }
    })
    h.authenticated = async () => ({ body: { user: { id: OWN_ID } } })
    h.requestStats = { inFlight: 0, recentHeadersMs: [] }
    sentry.setContext({ name: 'Studio' }, { id: OWN_ID, role: 'user' })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('init hands the API error reporter to the client', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    expect(h.setErrorReporter).toHaveBeenCalledWith(reportApiError)
  })

  test('init hands the slow answer reporter to the client', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    expect(h.setSlowReporter).toHaveBeenCalledWith(reportApiSlowAnswer)
  })

  test('init strips the share token from the API paths of the breadcrumbs', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    const { beforeSend } = h.init.mock.calls[0][0]
    const event = {
      breadcrumbs: [{ data: { url: '/api/shared/playlists/s3cr3t/context' } }]
    }
    expect(beforeSend(event, {}).breadcrumbs[0].data.url).toBe(
      '/api/shared/playlists/[token]/context'
    )
  })

  test('init strips the share token from the routes that manage the link', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    const { beforeSend } = h.init.mock.calls[0][0]
    const links = `/api/data/playlists/${OTHER_ID}/share`
    const event = {
      breadcrumbs: [
        { category: 'xhr', data: { method: 'DELETE', url: `${links}/s3cr3t` } },
        {
          category: 'xhr',
          data: { method: 'POST', url: `${links}/s3cr3t/invite` }
        },
        { category: 'xhr', data: { method: 'GET', url: links } }
      ]
    }
    const urls = beforeSend(event, {}).breadcrumbs.map(({ data }) => data.url)
    expect(urls).toEqual([
      `${links}/[token]`,
      `${links}/[token]/invite`,
      links
    ])
  })

  // Sentry copies the URL of the page, of its referrer, of the requests and
  // of the navigations as they are, query included.
  test('init filters the emails, secrets and search texts out of the URLs', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    const { beforeSend } = h.init.mock.calls[0][0]
    const origin = 'https://kitsu.example.com'
    const reset = `${origin}/reset-change-password`
    const shots = `/productions/${OTHER_ID}/shots`
    const event = {
      request: {
        url: `${reset}?email=jane@example.com&token=K1T5U&type=new`,
        headers: { Referer: `${origin}${shots}?search=jane&tab=casting` }
      },
      breadcrumbs: [
        {
          category: 'xhr',
          data: { url: '/api/auth/email-otp?email=jane@example.com' }
        },
        {
          category: 'fetch',
          data: { url: `/api/data/tasks?project_id=${OTHER_ID}&page=2` }
        },
        {
          category: 'navigation',
          data: {
            from: `${shots}?search=assignedto[Anim]=[Jane+Doe]`,
            to: `/login?redirect=${shots}?search=jane`
          }
        },
        {
          category: 'navigation',
          data: { from: '/login', to: '/app-login?port=8765&state=Xy3' }
        }
      ]
    }
    const { request, breadcrumbs } = beforeSend(event, {})
    expect(request).toEqual({
      url: `${reset}?email=[Filtered]&token=[Filtered]&type=new`,
      headers: { Referer: `${origin}${shots}?search=[Filtered]&tab=casting` }
    })
    expect(breadcrumbs.map(({ data }) => data)).toEqual([
      { url: '/api/auth/email-otp?email=[Filtered]' },
      { url: `/api/data/tasks?project_id=${OTHER_ID}&page=2` },
      { from: `${shots}?search=[Filtered]`, to: '/login?redirect=[Filtered]' },
      { from: '/login', to: '/app-login?port=8765&state=[Filtered]' }
    ])
  })

  // The router integration also sets each parameter of the route alone on
  // the transaction.
  test('init strips the share token from the transactions of the guest page', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    const { beforeSendTransaction } = h.init.mock.calls[0][0]
    const event = {
      transaction: 'shared-playlist',
      contexts: {
        trace: {
          data: {
            'url.path': '/playlists/shared/s3cr3t',
            'params.token': 's3cr3t',
            'url.path.parameter.token': 's3cr3t'
          }
        }
      },
      spans: [
        {
          description: 'GET /api/shared/playlists/s3cr3t/context',
          data: { url: '/api/shared/playlists/s3cr3t/context' }
        }
      ]
    }
    expect(beforeSendTransaction(event)).toEqual({
      transaction: 'shared-playlist',
      contexts: {
        trace: {
          data: {
            'url.path': '/playlists/shared/[token]',
            'params.token': '[Filtered]',
            'url.path.parameter.token': '[Filtered]'
          }
        }
      },
      spans: [
        {
          description: 'GET /api/shared/playlists/[token]/context',
          data: { url: '/api/shared/playlists/[token]/context' }
        }
      ]
    })
  })

  test('init filters the emails and secrets out of the transactions', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    const { beforeSendTransaction } = h.init.mock.calls[0][0]
    const reset = 'https://kitsu.example.com/reset-change-password'
    const event = {
      contexts: {
        trace: {
          data: {
            'url.full': `${reset}?email=jane@example.com&token=K1T5U&type=new`,
            'query.email': 'jane@example.com',
            'query.token': 'K1T5U',
            'query.search': ['jane', 'john'],
            'query.type': 'new'
          }
        }
      },
      spans: [
        {
          description: 'GET /api/auth/email-otp',
          data: {
            url: '/api/auth/email-otp?email=jane@example.com',
            'http.query': '?email=jane@example.com'
          }
        }
      ]
    }
    const { contexts, spans } = beforeSendTransaction(event)
    expect(contexts.trace.data).toEqual({
      'url.full': `${reset}?email=[Filtered]&token=[Filtered]&type=new`,
      'query.email': '[Filtered]',
      'query.token': '[Filtered]',
      'query.search': ['[Filtered]', '[Filtered]'],
      'query.type': 'new'
    })
    expect(spans[0].data).toEqual({
      url: '/api/auth/email-otp?email=[Filtered]',
      'http.query': '?email=[Filtered]'
    })
  })

  // The INP span of an interaction goes out alone, named after the path the
  // page loaded with.
  test('init strips the share token from the spans sent alone', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    const { beforeSendSpan } = h.init.mock.calls[0][0]
    const span = {
      op: 'ui.interaction.click',
      data: { transaction: '/playlists/shared/s3cr3t' }
    }
    expect(beforeSendSpan(span)).toEqual({
      op: 'ui.interaction.click',
      data: { transaction: '/playlists/shared/[token]' }
    })
  })

  // The event also holds SDK objects, like its scopes, which are never sent.
  test('init leaves the objects of the SDK out of the scrub', () => {
    sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
    const { beforeSend } = h.init.mock.calls[0][0]
    class Scope {}
    const scope = Object.assign(new Scope(), { url: '/playlists/shared/x' })
    scope.self = scope
    const event = { sdkProcessingMetadata: { capturedSpanScope: scope } }
    expect(beforeSend(event, {})).toBe(event)
    expect(scope.url).toBe('/playlists/shared/x')
  })

  test('scrubSharedToken strips the token of the page and of the API', () => {
    expect(scrubSharedToken('/playlists/shared/s3cr3t?x=1')).toBe(
      '/playlists/shared/[token]?x=1'
    )
    expect(scrubSharedToken('/api/shared/playlists/s3cr3t/guest')).toBe(
      '/api/shared/playlists/[token]/guest'
    )
  })

  // Sentry names each frame after the URL of its script.
  describe('beforeSend on code Kitsu did not ship', () => {
    const ORIGIN = 'https://kitsu.example.com'
    const SENTRY_CHUNK = `${ORIGIN}/assets/sentry--xX5E6yu.js`
    const errorEvent = (...filenames) => ({
      exception: {
        values: [
          {
            type: 'TypeError',
            value: 'Failed to fetch',
            stacktrace: { frames: filenames.map(filename => ({ filename })) }
          }
        ]
      }
    })
    let beforeSend

    beforeEach(() => {
      vi.stubGlobal('location', { origin: ORIGIN, host: 'kitsu.example.com' })
      sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
      beforeSend = h.init.mock.calls[0][0].beforeSend
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    // The Sentry wrapper of fetch shows in the stack of every fetch call.
    test('drops a fetch failure of code evaluated in the page', () => {
      expect(beforeSend(errorEvent('<anonymous>', SENTRY_CHUNK), {})).toBeNull()
    })

    test('drops the errors of scripts from outside the bundles', () => {
      // An in-app browser script, WebKit's media controls, an extension.
      const pageScript = errorEvent(`${ORIGIN}/productions/1/shots`)
      const browserScript = errorEvent('undefined')
      const extension = errorEvent('chrome-extension://abc/assets/index-1.js')
      expect(beforeSend(pageScript, {})).toBeNull()
      expect(beforeSend(browserScript, {})).toBeNull()
      expect(beforeSend(extension, {})).toBeNull()
    })

    test('keeps an error with a frame from the Kitsu bundles', () => {
      const event = errorEvent(`${ORIGIN}/assets/index-B1x2.js`, SENTRY_CHUNK)
      expect(beforeSend(event, {})).toBe(event)
    })

    test('keeps an error without a stack', () => {
      const event = { exception: { values: [{ type: 'Error', value: 'x' }] } }
      expect(beforeSend(event, {})).toBe(event)
    })

    describe('failed fetch', () => {
      const fetchFailure = value => ({
        exception: { values: [{ type: 'TypeError', value }] }
      })

      test.each([
        'NetworkError when attempting to fetch resource.',
        'Failed to fetch',
        'Load failed'
      ])('drops "%s" from another host', message => {
        const event = fetchFailure(`${message} (client.crisp.chat)`)
        expect(beforeSend(event, {})).toBeNull()
      })

      test('keeps a failure from the Kitsu host', () => {
        const event = fetchFailure(
          'NetworkError when attempting to fetch resource. (kitsu.example.com)'
        )
        expect(beforeSend(event, {})).toBe(event)
      })

      // Kitsu fetches relative paths, which the SDK leaves unnamed.
      test('keeps a failure without a host', () => {
        const event = fetchFailure(
          'NetworkError when attempting to fetch resource.'
        )
        expect(beforeSend(event, {})).toBe(event)
      })

      test('keeps a failure from another host with a Kitsu frame', () => {
        const event = errorEvent(`${ORIGIN}/assets/index-B1x2.js`)
        event.exception.values[0].value = 'Failed to fetch (client.crisp.chat)'
        expect(beforeSend(event, {})).toBe(event)
      })

      test('keeps a failure from another host linked to another error', () => {
        const event = fetchFailure('Failed to fetch (client.crisp.chat)')
        event.exception.values.push({ type: 'Error', value: 'x' })
        expect(beforeSend(event, {})).toBe(event)
      })
    })
  })

  // The reporter sent the failure as a warning named after its route: the
  // raw error, grouped by the superagent stack whatever the route, would
  // only repeat it.
  describe('beforeSend on a failed request', () => {
    const errorEvent = mechanism => ({
      exception: {
        values: [
          { type: 'Error', value: 'Request has been terminated', mechanism }
        ]
      }
    })
    const uncaught = {
      type: 'auto.browser.global_handlers.onunhandledrejection',
      handled: false
    }
    let beforeSend

    beforeEach(() => {
      sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
      beforeSend = h.init.mock.calls[0][0].beforeSend
    })

    test('drops the uncaught rejection of a failure the reporter heard of', () => {
      const failure = new Error('Request has been terminated')
      errors.markRequestFailure(failure)
      const event = errorEvent(uncaught)
      expect(beforeSend(event, { originalException: failure })).toBeNull()
    })

    test('drops the capture of the Vue error handler', () => {
      const failure = new Error('Request has been terminated')
      errors.markRequestFailure(failure)
      const event = errorEvent({
        type: 'auto.function.vue.error_handler',
        handled: true
      })
      expect(beforeSend(event, { originalException: failure })).toBeNull()
    })

    // The router capture of a failed navigation guard.
    test('drops a capture marked as unhandled', () => {
      const failure = new Error('Request has been terminated')
      errors.markRequestFailure(failure)
      const event = errorEvent({ type: 'generic', handled: false })
      expect(beforeSend(event, { originalException: failure })).toBeNull()
    })

    test('keeps an explicit capture, sent with its own context', () => {
      const failure = new Error('Request has been terminated')
      errors.markRequestFailure(failure)
      const event = errorEvent({ type: 'generic', handled: true })
      expect(beforeSend(event, { originalException: failure })).toBe(event)
    })

    test('keeps an uncaught bug', () => {
      const event = errorEvent(uncaught)
      const bug = new TypeError('Cannot read properties of undefined')
      expect(beforeSend(event, { originalException: bug })).toBe(event)
    })
  })

  // The navigation failures taken for errors come to the router capture
  // with no message.
  describe('navigation failures', () => {
    const NativeError = Error
    // vue-router builds a failure as an error with a type and two routes.
    const navigationFailure = (type, from, to) =>
      Object.assign(new NativeError(), { type, from, to })
    const routerEvent = () => ({
      tags: { 'kitsu.org': 'Studio' },
      exception: {
        values: [
          {
            type: 'Error',
            value: 'No error message',
            mechanism: { type: 'generic', handled: false }
          }
        ]
      }
    })
    let handleEvent

    beforeEach(() => {
      sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
      const { integrations } = h.init.mock.calls[0][0]
      const integration = integrations.find(
        integration => integration?.name === 'NavigationFailure'
      )
      // Both hooks, in the order of the SDK.
      handleEvent = error => {
        const hint = { originalException: error }
        const event = routerEvent()
        integration.preprocessEvent(event, hint)
        return integration.processEvent(event, hint)
      }
    })

    test('names a redirect after its routes and the script', () => {
      const failure = navigationFailure(
        2,
        { name: 'episode-playlist', path: `/productions/${OTHER_ID}` },
        { name: 'login', query: { redirect: `/productions/${OTHER_ID}` } }
      )
      vi.stubGlobal('Error', function new_constructor(message) {
        return new NativeError(message)
      })
      const event = handleEvent(failure)
      vi.unstubAllGlobals()
      expect(event.exception.values).toEqual([
        {
          type: 'NavigationFailure',
          value: 'redirect from episode-playlist to login (window.Error replaced)',
          mechanism: { type: 'generic', handled: true }
        }
      ])
      expect(event.tags).toEqual({
        'kitsu.org': 'Studio',
        'kitsu.navigation_failure': 'redirect',
        'kitsu.error_constructor': 'new_constructor'
      })
      expect(event.fingerprint).toEqual([
        'navigation-failure',
        'redirect',
        'login'
      ])
    })

    // Kitsu follows the redirects, and aborts and cancels are plain outcomes
    // of the router: none is a crash.
    test('reports a navigation failure as a handled warning', () => {
      const failure = navigationFailure(4, { path: '/' }, { name: 'todos' })
      const event = handleEvent(failure)
      expect(event.level).toBe('warning')
      expect(event.exception.values[0].mechanism.handled).toBe(true)
    })

    test('tags a replacement without a name', () => {
      const failure = navigationFailure(2, { name: 'home' }, { name: 'login' })
      vi.stubGlobal('Error', function (message) {
        return new NativeError(message)
      })
      const event = handleEvent(failure)
      vi.unstubAllGlobals()
      expect(event.tags['kitsu.error_constructor']).toBe('(anonymous)')
    })

    // Aborts and cancels can target any route: one issue for each kind.
    test('groups the aborts whatever their target', () => {
      const failure = navigationFailure(4, { path: '/' }, { name: 'todos' })
      const event = handleEvent(failure)
      expect(event.exception.values[0].value).toBe('abort from / to todos')
      expect(event.fingerprint).toEqual(['navigation-failure', 'abort'])
    })

    // Should one reach Sentry another way, window.Error is not to blame.
    test('names a failure that came with window.Error intact', () => {
      const failure = navigationFailure(8, { name: 'shots' }, { name: 'assets' })
      const event = handleEvent(failure)
      expect(event.exception.values[0].value).toBe('cancel from shots to assets')
      expect(event.tags['kitsu.error_constructor']).toBe('Error')
      expect(event.fingerprint).toEqual(['navigation-failure', 'cancel'])
    })

    // A guard can also redirect to a path, like the page saved before an
    // SSO login.
    test('names a route without a name by the pattern of its path', () => {
      const failure = navigationFailure(
        2,
        { path: `/productions/${OTHER_ID}/shots` },
        '/timesheets/month/2026/10?search=jane'
      )
      const event = handleEvent(failure)
      expect(event.exception.values[0].value).toBe(
        'redirect from /productions/:id/shots to /timesheets/month/:n/:n'
      )
      expect(event.fingerprint).toEqual([
        'navigation-failure',
        'redirect',
        '/timesheets/month/:n/:n'
      ])
    })

    test('leaves the other errors as they are', () => {
      const errors = [
        Object.assign(new NativeError('x'), { type: 2 }),
        navigationFailure(2, undefined, { name: 'login' }),
        navigationFailure(2, { name: 'home' }, undefined)
      ]
      expect(errors.map(handleEvent)).toEqual(errors.map(routerEvent))
    })
  })

  // Each test takes a fresh route: the reporter reports a route once per
  // session, whatever the ids in its path.
  describe('reportApiError', () => {
    let routeCount = 0
    const nextRoute = () => `/api/data/check-${routeCount++}`
    const report = (status, method, path, body = { message: 'Nope' }) =>
      reportApiError({ status, body }, { method, path, duration: 120 })
    const noAnswer = {
      crossDomain: true,
      body: '',
      message:
        'Request has been terminated\nPossible causes: the network is offline'
    }

    // A browser with no estimate of the connection, as Safari and Firefox:
    // the tests that need one stub their own.
    beforeEach(() => {
      vi.stubGlobal('navigator', { onLine: true })
    })

    // Sentry records the breadcrumb of a request once the microtasks of its
    // response have run: a capture among them would leave it out.
    test('captures in a later task, after the breadcrumb of the request', async () => {
      const reported = report(400, 'POST', nextRoute())
      for (let tick = 0; tick < 10; tick++) await Promise.resolve()
      expect(h.captureMessage).not.toHaveBeenCalled()
      await reported
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
    })

    test('reports a refused write as a warning, one issue per route', async () => {
      const route = nextRoute()
      await report(403, 'PUT', `${route}/${OTHER_ID}/team?relations=true`)
      const message = `API 403 on PUT ${route}/:id/team`
      expect(h.captureMessage).toHaveBeenCalledWith(message, {
        level: 'warning',
        fingerprint: ['api-error', `403 PUT ${route}/:id/team`],
        tags: {
          'api.status': 403,
          'api.method': 'PUT',
          'api.route': `${route}/:id/team`
        },
        contexts: {
          api: {
            path: `${route}/${OTHER_ID}/team`,
            message: 'Nope',
            duration_ms: 120
          }
        }
      })
    })

    test('reports a refused read of the data of somebody else, no session check', async () => {
      const route = nextRoute()
      await report(403, 'GET', `${route}/${OTHER_ID}/day-offs/`)
      const [message, context] = h.captureMessage.mock.calls[0]
      expect(message).toBe(`API 403 on GET ${route}/:id/day-offs/`)
      expect(context.tags['api.identity']).toBeUndefined()
    })

    test("reports a refused read of the user's own data, with the session owner", async () => {
      const route = nextRoute()
      await report(403, 'GET', `${route}/${OWN_ID}/day-offs/`)
      expect(h.captureMessage).toHaveBeenCalledWith(
        `API 403 on GET ${route}/:id/day-offs/`,
        expect.objectContaining({
          tags: expect.objectContaining({ 'api.identity': 'same' }),
          contexts: expect.objectContaining({ identity: { result: 'same' } })
        })
      )
    })

    test('does not report the refusals of a preview account', async () => {
      sentry.setContext(
        { name: 'Studio' },
        { id: OWN_ID, role: 'client', preview_project_id: 'p1' }
      )
      await report(403, 'GET', nextRoute())
      sentry.setContext({ name: 'Studio' }, { id: OWN_ID, role: 'user' })
      expect(h.captureMessage).not.toHaveBeenCalled()
    })

    test('names the person who now holds the session', async () => {
      h.authenticated = async () => ({ body: { user: { id: OTHER_ID } } })
      await report(403, 'GET', `${nextRoute()}/${OWN_ID}`)
      const [, context] = h.captureMessage.mock.calls[0]
      expect(context.tags['api.identity']).toBe('changed')
      expect(context.contexts.identity).toEqual({
        result: 'changed',
        user_id: OTHER_ID
      })
    })

    test('tells when the session is over', async () => {
      h.authenticated = async () => {
        throw Object.assign(new Error('Unauthorized'), { status: 401 })
      }
      await report(403, 'GET', `${nextRoute()}/${OWN_ID}`)
      expect(h.captureMessage.mock.calls[0][1].contexts.identity).toEqual({
        result: 'logged_out'
      })
    })

    test('tells when the session owner is unknown', async () => {
      h.authenticated = async () => {
        throw new Error('Request has been terminated')
      }
      await report(403, 'GET', `${nextRoute()}/${OWN_ID}`)
      expect(h.captureMessage.mock.calls[0][1].contexts.identity).toEqual({
        result: 'unknown'
      })
    })

    test('counts the user routes as own data', async () => {
      await report(403, 'GET', '/api/data/user/context')
      expect(h.captureMessage).toHaveBeenCalledWith(
        'API 403 on GET /api/data/user/context',
        expect.objectContaining({
          tags: expect.objectContaining({ 'api.identity': 'same' })
        })
      )
    })

    test('reports a rejected payload', async () => {
      await report(400, 'POST', nextRoute())
      await report(422, 'GET', nextRoute())
      expect(h.captureMessage).toHaveBeenCalledTimes(2)
    })

    test('reports the missing records and the server errors', async () => {
      const routes = [nextRoute(), nextRoute(), nextRoute()]
      await report(404, 'GET', routes[0])
      await report(500, 'PUT', routes[1])
      await report(502, 'GET', routes[2], '')
      expect(h.captureMessage.mock.calls.map(([message]) => message)).toEqual([
        `API 404 on GET ${routes[0]}`,
        `API 500 on PUT ${routes[1]}`,
        `API 502 on GET ${routes[2]}`
      ])
    })

    // A proxy answers with an HTML page, which superagent makes the message.
    test('keeps the message of the failure short', async () => {
      const failure = { status: 502, body: {}, message: 'x'.repeat(1000) }
      await reportApiError(failure, { method: 'GET', path: nextRoute() })
      const [, context] = h.captureMessage.mock.calls[0]
      expect(context.contexts.api.message).toHaveLength(300)
    })

    // Chrome empties the text of an answer longer than its largest string.
    test('reports a JSON answer that came with an empty text', async () => {
      const route = nextRoute()
      const failure = {
        isEmptyAnswer: true,
        body: '',
        message: 'Empty text in a JSON answer'
      }
      await reportApiError(failure, {
        method: 'POST',
        path: `${route}/${OTHER_ID}/playlists/temp?sort=true`,
        duration: 194023
      })
      expect(h.captureMessage).toHaveBeenCalledWith(
        `API empty answer on POST ${route}/:id/playlists/temp`,
        {
          level: 'warning',
          fingerprint: [
            'api-error',
            `empty answer POST ${route}/:id/playlists/temp`
          ],
          tags: {
            'api.status': 'empty answer',
            'api.method': 'POST',
            'api.route': `${route}/:id/playlists/temp`
          },
          contexts: {
            api: {
              path: `${route}/${OTHER_ID}/playlists/temp`,
              message: 'Empty text in a JSON answer',
              duration_ms: 194023
            }
          }
        }
      )
    })

    test('reports a request that timed out', async () => {
      const route = nextRoute()
      const failure = {
        timeout: 60000,
        body: '',
        message: 'Response timeout of 60000ms exceeded'
      }
      await reportApiError(failure, {
        method: 'GET',
        path: route,
        duration: 60004
      })
      expect(h.captureMessage).toHaveBeenCalledWith(
        `API timeout on GET ${route}`,
        {
          level: 'warning',
          fingerprint: ['api-error', `timeout GET ${route}`],
          tags: {
            'api.status': 'timeout',
            'api.method': 'GET',
            'api.route': route
          },
          contexts: {
            api: {
              path: route,
              message: 'Response timeout of 60000ms exceeded',
              duration_ms: 60004
            },
            network: { api_requests_in_flight: 0, recent_api_headers_ms: [] }
          }
        }
      )
    })

    // The longer part decides, as for a slow answer: the wait for headers,
    // which points at the server or the way to it, or the download.
    test('tells where the time of a request cut short went', async () => {
      const routes = [nextRoute(), nextRoute(), nextRoute(), nextRoute()]
      const timeout = { timeout: 300000, body: '', message: 'Timeout' }
      await reportApiError(timeout, {
        method: 'GET',
        path: routes[0],
        duration: 300000,
        headersMs: 2000
      })
      await reportApiError(
        { timeout: 60000, body: '', message: 'Timeout' },
        { method: 'GET', path: routes[1], duration: 60001, headersMs: null }
      )
      await reportApiError(noAnswer, {
        method: 'GET',
        path: routes[2],
        duration: 15000,
        headersMs: 900
      })
      await reportApiError(timeout, {
        method: 'GET',
        path: routes[3],
        duration: 300000,
        headersMs: 280000
      })
      const contexts = h.captureMessage.mock.calls.map(([, context]) => context)
      expect(contexts.map(({ tags }) => tags['api.phase'])).toEqual([
        'downloading',
        'waiting',
        'downloading',
        'waiting'
      ])
      expect(contexts.map(({ contexts }) => contexts.api.headers_ms)).toEqual([
        2000,
        null,
        900,
        280000
      ])
    })

    // Other requests start and end while the capture waits for the
    // breadcrumb of the failed one.
    test('tells the requests as they were at the failure', async () => {
      h.requestStats = { inFlight: 2, recentHeadersMs: [300] }
      const reported = reportApiError(
        { timeout: 60000, body: '', message: 'Timeout' },
        { method: 'GET', path: nextRoute(), duration: 60001, headersMs: null }
      )
      h.requestStats = { inFlight: 0, recentHeadersMs: [300, 40] }
      await reported
      expect(h.captureMessage.mock.calls[0][1].contexts.network).toEqual({
        api_requests_in_flight: 2,
        recent_api_headers_ms: [300]
      })
    })

    test('tells how many requests ran and how fast the last answers came', async () => {
      h.requestStats = { inFlight: 14, recentHeadersMs: [320, 410, 58000] }
      await reportApiError(
        { timeout: 60000, body: '', message: 'Timeout' },
        { method: 'GET', path: nextRoute(), duration: 60001, headersMs: null }
      )
      expect(h.captureMessage.mock.calls[0][1].contexts.network).toEqual({
        api_requests_in_flight: 14,
        recent_api_headers_ms: [320, 410, 58000]
      })
    })

    // The last answers may still hold the failed request, once its headers
    // came, and headers_ms already tells it. The same time of another request
    // would read the same.
    test('leaves the failed request out of the last answers', async () => {
      h.requestStats = { inFlight: 0, recentHeadersMs: [180, 900, 240, 900] }
      await reportApiError(noAnswer, {
        method: 'GET',
        path: nextRoute(),
        duration: 15000,
        headersMs: 900
      })
      expect(
        h.captureMessage.mock.calls[0][1].contexts.network.recent_api_headers_ms
      ).toEqual([180, 900, 240])
    })

    // The last answers may all have come once a slow spell was over.
    test('tells what came of the requests sent meanwhile', async () => {
      h.requestStats = {
        inFlight: 1,
        recentHeadersMs: [95, 88],
        later: {
          headersMs: [12500, 95, 88],
          nbWithoutHeaders: 2,
          waitsMs: [14900]
        }
      }
      await reportApiError(noAnswer, {
        method: 'GET',
        path: nextRoute(),
        order: 4,
        duration: 15000,
        headersMs: null
      })
      expect(h.getRequestStats).toHaveBeenCalledWith(4)
      expect(h.captureMessage.mock.calls[0][1].contexts.network).toEqual({
        api_requests_in_flight: 1,
        recent_api_headers_ms: [95, 88],
        api_requests_while_waiting: {
          answered: 3,
          median_headers_ms: 95,
          without_headers: 2,
          still_waiting: 1,
          longest_wait_ms: 14900
        },
        slowest_api_headers_ms_while_waiting: [12500, 95, 88]
      })
    })

    // Chromium browsers alone estimate the connection.
    test('tells what the browser estimates of the connection', async () => {
      vi.stubGlobal('navigator', {
        onLine: true,
        connection: {
          effectiveType: '3g',
          rtt: 450,
          downlink: 0.7,
          saveData: false
        }
      })
      await reportApiError(
        { timeout: 60000, body: '', message: 'Timeout' },
        { method: 'GET', path: nextRoute(), duration: 60001, headersMs: null }
      )
      const [, context] = h.captureMessage.mock.calls[0]
      expect(context.tags['network.effective_type']).toBe('3g')
      expect(context.contexts.network).toStrictEqual({
        api_requests_in_flight: 0,
        recent_api_headers_ms: [],
        effective_type: '3g',
        rtt_ms: 450,
        downlink_mbps: 0.7,
        save_data: false
      })
    })

    // Chrome gives the kind of connection on Android and ChromeOS only. Sentry
    // reads the type key of a context as the kind of that context.
    test('tells the kind of connection when the browser gives it', async () => {
      vi.stubGlobal('navigator', {
        onLine: true,
        connection: {
          type: 'cellular',
          effectiveType: '4g',
          rtt: 100,
          downlink: 10,
          saveData: true
        }
      })
      await reportApiError(noAnswer, {
        method: 'GET',
        path: nextRoute(),
        duration: 35
      })
      const { network } = h.captureMessage.mock.calls[0][1].contexts
      expect(network).toMatchObject({
        connection_type: 'cellular',
        effective_type: '4g'
      })
      expect(network).not.toHaveProperty('type')
    })

    // The server answered a refusal or an error: the network did its part.
    test('leaves the network out of a failure the server answered', async () => {
      vi.stubGlobal('navigator', {
        onLine: true,
        connection: { effectiveType: '2g', rtt: 1800, downlink: 0.05 }
      })
      const route = nextRoute()
      await reportApiError(
        { status: 500, body: { message: 'Nope' } },
        { method: 'GET', path: route, duration: 120, headersMs: 110 }
      )
      expect(h.captureMessage).toHaveBeenCalledWith(`API 500 on GET ${route}`, {
        level: 'warning',
        fingerprint: ['api-error', `500 GET ${route}`],
        tags: {
          'api.status': 500,
          'api.method': 'GET',
          'api.route': route
        },
        contexts: {
          api: { path: route, message: 'Nope', duration_ms: 120 }
        }
      })
    })

    // A browser that knows it is offline tells a lost connection apart from
    // a server that stopped answering.
    test('reports a request left without an answer, with the network state', async () => {
      vi.stubGlobal('navigator', { onLine: false })
      const route = nextRoute()
      await reportApiError(noAnswer, {
        method: 'GET',
        path: route,
        duration: 35
      })
      expect(h.captureMessage).toHaveBeenCalledWith(
        `API no response on GET ${route}`,
        expect.objectContaining({
          fingerprint: ['api-error', `no response GET ${route}`],
          tags: expect.objectContaining({
            'api.status': 'no response',
            'api.online': 'false'
          })
        })
      )
    })

    // Leaving the page cuts the requests still running.
    test('leaves out a request cut by the page going away', async () => {
      sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
      pageListeners.pagehide()
      await reportApiError(noAnswer, { method: 'GET', path: nextRoute() })
      // Back from the back-forward cache.
      pageListeners.pageshow()
      await reportApiError(noAnswer, { method: 'GET', path: nextRoute() })
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
    })

    test('reports a route cut by the page going away once the page is back', async () => {
      sentry.init({}, {}, { dsn: 'https://key@sentry.example.com/1' })
      const route = nextRoute()
      pageListeners.pagehide()
      await reportApiError(noAnswer, { method: 'GET', path: route })
      pageListeners.pageshow()
      await reportApiError(noAnswer, { method: 'GET', path: route })
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
    })

    test('leaves out the refusals of the 2FA setup gate', async () => {
      await report(403, 'POST', nextRoute(), {
        error: true,
        two_factor_authentication_required: true
      })
      expect(h.captureMessage).not.toHaveBeenCalled()
    })

    test('reports a route once per session', async () => {
      const route = nextRoute()
      await report(403, 'DELETE', `${route}/${OTHER_ID}`)
      await report(403, 'DELETE', `${route}/${THIRD_ID}`)
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
    })

    // The route is marked before the wait: checked before it and marked
    // after it, both failures would be reported.
    test('reports the concurrent failures of a route once', async () => {
      const route = nextRoute()
      await Promise.all([
        report(500, 'GET', `${route}/${OTHER_ID}`),
        report(500, 'GET', `${route}/${THIRD_ID}`)
      ])
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
    })

    // Zou makes the token like an id: the route hid it, not the path.
    test('strips the share token from the routes that manage the link', async () => {
      const link = `/api/data/playlists/${OTHER_ID}/share/${THIRD_ID}`
      await report(403, 'DELETE', link)
      await report(400, 'POST', `${link}/invite`)
      const route = '/api/data/playlists/:id/share/[token]'
      const path = `/api/data/playlists/${OTHER_ID}/share/[token]`
      expect(h.captureMessage.mock.calls.map(([message]) => message)).toEqual([
        `API 403 on DELETE ${route}`,
        `API 400 on POST ${route}/invite`
      ])
      expect(
        h.captureMessage.mock.calls.map(([, context]) => context.contexts.api)
      ).toMatchObject([{ path }, { path: `${path}/invite` }])
    })

    test('strips the share token and the dates from the route', async () => {
      await report(400, 'POST', '/api/shared/playlists/s3cr3t/guest')
      await report(400, 'GET', `${nextRoute()}/2026-10-07`)
      expect(h.captureMessage.mock.calls[0][0]).toBe(
        'API 400 on POST /api/shared/playlists/[token]/guest'
      )
      expect(h.captureMessage.mock.calls[0][1].contexts.api.path).toBe(
        '/api/shared/playlists/[token]/guest'
      )
      expect(h.captureMessage.mock.calls[1][0]).toMatch(/\/:date$/)
    })

    // The period routes of the timesheets and quotas: one issue, whatever
    // the day browsed.
    test('strips the numbers from the route', async () => {
      const route = nextRoute()
      await report(500, 'GET', `${route}/${OTHER_ID}/day/2026/10/9`)
      await report(500, 'GET', `${route}/${OTHER_ID}/day/2026/10/10`)
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
      expect(h.captureMessage.mock.calls[0][0]).toBe(
        `API 500 on GET ${route}/:id/day/:n/:n/:n`
      )
    })

    // The names people give to their files and to the metadata columns of
    // all the productions: one issue, whatever the name.
    test('strips the names from the route', async () => {
      const files = `/api/data/attachment-files/${OTHER_ID}/file`
      const columns = '/api/data/metadata-descriptors/all-projects'
      await report(404, 'GET', `${files}/Notes for Jane.pdf`)
      await report(404, 'GET', `${files}/2026-10-09 retakes.mov`)
      await report(500, 'PUT', `${columns}/difficulty`)
      await report(500, 'DELETE', `${columns}/lens?entity_type=Project`)
      const fileRoute = '/api/data/attachment-files/:id/file/:name'
      expect(h.captureMessage.mock.calls.map(([message]) => message)).toEqual([
        `API 404 on GET ${fileRoute}`,
        `API 500 on PUT ${columns}/:name`,
        `API 500 on DELETE ${columns}/:name`
      ])
      expect(h.captureMessage.mock.calls[0][1]).toMatchObject({
        fingerprint: ['api-error', `404 GET ${fileRoute}`],
        tags: { 'api.route': fileRoute }
      })
    })
  })

  // A write may run for 10 minutes and still go through: Sentry hears of
  // an answer that came after 2 minutes too.
  describe('reportApiSlowAnswer', () => {
    let routeCount = 0
    const nextRoute = () => `/api/data/slow-${routeCount++}`
    const report = (method, path, duration = 150000) =>
      reportApiSlowAnswer({ method, path, duration })

    // A browser with no estimate of the connection, as Safari and Firefox:
    // the tests that need one stub their own.
    beforeEach(() => {
      vi.stubGlobal('navigator', { onLine: true })
    })

    test('captures in a later task, after the breadcrumb of the request', async () => {
      const reported = report('PUT', nextRoute())
      for (let tick = 0; tick < 10; tick++) await Promise.resolve()
      expect(h.captureMessage).not.toHaveBeenCalled()
      await reported
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
    })

    test('reports a slow answer as a warning, one issue per route', async () => {
      const route = nextRoute()
      await report('POST', `${route}/${OTHER_ID}/comment?relations=true`)
      expect(h.captureMessage).toHaveBeenCalledWith(
        `API slow on POST ${route}/:id/comment`,
        {
          level: 'warning',
          fingerprint: ['api-error', `slow POST ${route}/:id/comment`],
          tags: {
            'api.status': 'slow',
            'api.method': 'POST',
            'api.route': `${route}/:id/comment`
          },
          contexts: {
            api: {
              path: `${route}/${OTHER_ID}/comment`,
              duration_ms: 150000
            },
            network: { api_requests_in_flight: 0, recent_api_headers_ms: [] }
          }
        }
      )
    })

    // The longer part decides: the wait for the headers, or the download. A
    // tie goes to the wait.
    test('tells where the time of a slow answer went', async () => {
      const routes = [nextRoute(), nextRoute(), nextRoute()]
      await reportApiSlowAnswer({
        method: 'GET',
        path: routes[0],
        duration: 150000,
        headersMs: 140000
      })
      await reportApiSlowAnswer({
        method: 'GET',
        path: routes[1],
        duration: 150000,
        headersMs: 1000
      })
      await reportApiSlowAnswer({
        method: 'GET',
        path: routes[2],
        duration: 150000,
        headersMs: 75000
      })
      const contexts = h.captureMessage.mock.calls.map(([, context]) => context)
      expect(contexts.map(({ tags }) => tags['api.phase'])).toEqual([
        'waiting',
        'downloading',
        'waiting'
      ])
      expect(contexts.map(({ contexts }) => contexts.api.headers_ms)).toEqual([
        140000, 1000, 75000
      ])
    })

    test('tells the requests as they were at the answer', async () => {
      h.requestStats = { inFlight: 1, recentHeadersMs: [500] }
      const reported = report('GET', nextRoute())
      h.requestStats = { inFlight: 6, recentHeadersMs: [500, 20] }
      await reported
      expect(h.captureMessage.mock.calls[0][1].contexts.network).toEqual({
        api_requests_in_flight: 1,
        recent_api_headers_ms: [500]
      })
    })

    test('leaves the slow answer out of the last answers', async () => {
      h.requestStats = { inFlight: 0, recentHeadersMs: [180, 224532, 240] }
      await reportApiSlowAnswer({
        method: 'PUT',
        path: nextRoute(),
        duration: 224600,
        headersMs: 224532
      })
      expect(
        h.captureMessage.mock.calls[0][1].contexts.network.recent_api_headers_ms
      ).toEqual([180, 240])
    })

    // The last answers may all have come once a slow spell of the server was
    // over: what came of the requests sent during the wait tells of it.
    test('tells what came of the requests sent meanwhile', async () => {
      h.requestStats = {
        inFlight: 0,
        recentHeadersMs: [104, 96, 101, 93],
        later: {
          headersMs: [11214, 20613, 2480, 104, 96, 101, 93],
          nbWithoutHeaders: 0,
          waitsMs: []
        }
      }
      await reportApiSlowAnswer({
        method: 'PUT',
        path: nextRoute(),
        order: 7,
        duration: 147390,
        headersMs: 147390
      })
      expect(h.getRequestStats).toHaveBeenCalledWith(7)
      const { network } = h.captureMessage.mock.calls[0][1].contexts
      expect(network.api_requests_while_waiting).toStrictEqual({
        answered: 7,
        median_headers_ms: 104,
        without_headers: 0,
        still_waiting: 0
      })
      expect(network.slowest_api_headers_ms_while_waiting).toEqual([
        20613, 11214, 2480, 104, 101
      ])
    })

    test('takes the mean of the two middle times of an even count', async () => {
      h.requestStats = {
        inFlight: 0,
        recentHeadersMs: [],
        later: {
          headersMs: [400, 100, 301, 200],
          nbWithoutHeaders: 0,
          waitsMs: []
        }
      }
      await reportApiSlowAnswer({
        method: 'PUT',
        path: nextRoute(),
        order: 7,
        duration: 150000
      })
      const { network } = h.captureMessage.mock.calls[0][1].contexts
      expect(network.api_requests_while_waiting.median_headers_ms).toBe(251)
      expect(network.slowest_api_headers_ms_while_waiting).toEqual([
        400, 301, 200, 100
      ])
    })

    // A server that stopped answering leaves the requests sent meanwhile cut,
    // or still waiting.
    test('tells when no request sent meanwhile was answered', async () => {
      h.requestStats = {
        inFlight: 3,
        recentHeadersMs: [],
        later: {
          headersMs: [],
          nbWithoutHeaders: 3,
          waitsMs: [9000, 52000, 30000]
        }
      }
      await reportApiSlowAnswer({
        method: 'PUT',
        path: nextRoute(),
        order: 7,
        duration: 150000
      })
      const { network } = h.captureMessage.mock.calls[0][1].contexts
      expect(network.api_requests_while_waiting).toStrictEqual({
        answered: 0,
        without_headers: 3,
        still_waiting: 3,
        longest_wait_ms: 52000
      })
      expect(network.slowest_api_headers_ms_while_waiting).toEqual([])
    })

    test('tells how the network was doing', async () => {
      h.requestStats = { inFlight: 3, recentHeadersMs: [250, 260] }
      vi.stubGlobal('navigator', {
        onLine: true,
        connection: {
          effectiveType: 'slow-2g',
          rtt: 2100,
          downlink: 0.05,
          saveData: false
        }
      })
      await report('GET', nextRoute())
      const [, context] = h.captureMessage.mock.calls[0]
      expect(context.tags['network.effective_type']).toBe('slow-2g')
      expect(context.contexts.network).toStrictEqual({
        api_requests_in_flight: 3,
        recent_api_headers_ms: [250, 260],
        effective_type: 'slow-2g',
        rtt_ms: 2100,
        downlink_mbps: 0.05,
        save_data: false
      })
    })

    test('reports a route once per session', async () => {
      const route = nextRoute()
      await Promise.all([
        report('PUT', `${route}/${OTHER_ID}`),
        report('PUT', `${route}/${THIRD_ID}`)
      ])
      await report('PUT', `${route}/${OWN_ID}`)
      expect(h.captureMessage).toHaveBeenCalledTimes(1)
    })

    test('keeps a slow answer apart from a failure of the route', async () => {
      const route = nextRoute()
      await reportApiError({ status: 500, body: {} }, { method: 'GET', path: route })
      await report('GET', route)
      expect(h.captureMessage.mock.calls.map(([message]) => message)).toEqual([
        `API 500 on GET ${route}`,
        `API slow on GET ${route}`
      ])
    })

    test('strips the share token from the route', async () => {
      await report('POST', '/api/shared/playlists/s3cr3t/comments')
      const [message, context] = h.captureMessage.mock.calls[0]
      expect(message).toBe(
        'API slow on POST /api/shared/playlists/[token]/comments'
      )
      expect(context.contexts.api.path).toBe(
        '/api/shared/playlists/[token]/comments'
      )
    })
  })
})
