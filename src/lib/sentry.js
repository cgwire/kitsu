import * as Sentry from '@sentry/vue'
import superagent from 'superagent'

import { name, version } from '@/../package.json'
import { isChunkError } from '@/lib/chunk-error'
import errors from '@/lib/errors'
import { getNavigationFailureKind } from '@/lib/navigation-failure'
import {
  getRequestStats,
  setErrorReporter,
  setSlowReporter
} from '@/store/api/client'

// The guest share URL carries its access token in the path, and so do the
// API paths behind it and the routes that revoke the link or invite people
// to it: strip it from everything Sentry reports.
const SHARED_TOKEN_RGX =
  /(\/(?:playlists\/(?:shared|[^/]+\/share)|shared\/playlists)\/)[^/?#\s]+/g
export const scrubSharedToken = value =>
  typeof value === 'string'
    ? value.replace(SHARED_TOKEN_RGX, '$1[token]')
    : value

// The query values that identify someone or grant access: the email of the
// two-factor login, the email and token of the password reset page, the
// state of the app login, the search texts, which can name a person, and
// the redirect path that carries them. Zou also reads the password of a
// shared playlist from the query.
const SENSITIVE_KEYS = [
  'email',
  'password',
  'redirect',
  'search',
  'state',
  'token'
]
const QUERY_PARAM_RGX = /(^|[?&])([^=&#?\s]+)=[^&#\s]*/g
const FILTERED = '[Filtered]'

// The router integration also sets each parameter of the route alone on
// the transaction, as query.email or params.token.
const isSensitiveKey = key =>
  SENSITIVE_KEYS.includes(key.split('.').pop().toLowerCase())

const scrubUrl = value =>
  scrubSharedToken(value).replace(QUERY_PARAM_RGX, (param, separator, key) =>
    isSensitiveKey(key) ? `${separator}${key}=${FILTERED}` : param
  )

// The event also holds SDK objects, like its scopes, which are never sent.
const isPlainData = value =>
  Array.isArray(value) ||
  (value instanceof Object && Object.getPrototypeOf(value) === Object.prototype)

// The SDK copies the URLs as they are wherever it puts them: page, referrer,
// breadcrumbs, attributes of the transactions and spans.
const scrubData = (data, isSensitive = false) => {
  Object.entries(data).forEach(([key, value]) => {
    const isFiltered = isSensitive || isSensitiveKey(key)
    if (typeof value === 'string') {
      data[key] = isFiltered ? FILTERED : scrubUrl(value)
    } else if (isPlainData(value)) {
      scrubData(value, isFiltered)
    }
  })
}

const scrubEvent = event => {
  scrubData(event)
  return event
}

// Code that Kitsu did not ship, like the DevTools console, an extension or
// an in-app browser, fails with no frame from its bundles. The Sentry chunk
// does not count: its fetch wrapper sits in the stack of every fetch call.
const isKitsuFrame = ({ filename }) =>
  filename?.startsWith(`${location.origin}/assets/`) &&
  !filename.startsWith(`${location.origin}/assets/sentry-`)

// Firefox can reject a fetch with an empty stack, which the SDK does not
// refill, so the failed request of a widget like Crisp comes without a
// frame. The SDK ends the message with the host of an absolute URL, and
// Kitsu fetches relative paths only.
const FETCH_FAILURE_RGX =
  /^(?:Failed to fetch|Load failed|NetworkError when attempting to fetch resource\.) \((.+)\)$/

const isForeignFetchFailure = ({ value }) => {
  const host = value?.match(FETCH_FAILURE_RGX)?.[1]
  return Boolean(host) && host !== location.host
}

const isForeignError = event => {
  const values = event.exception?.values || []
  const frames = values.flatMap(value => value.stacktrace?.frames || [])
  if (frames.length > 0) return !frames.some(isKitsuFrame)
  return values.length > 0 && values.every(isForeignFetchFailure)
}

const ID_RGX = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi
const DATE_RGX = /\d{4}-\d{2}-\d{2}/g
const NUMBER_RGX = /\/\d+(?=\/|$)/g
// The names people give to their files and to the metadata columns of all
// the productions.
const NAME_RGX =
  /(\/(?:attachment-files\/[^/]+\/file|metadata-descriptors\/all-projects)\/)[^/]+/g
const SESSION_CHECK_TIMEOUT = 20000

let userId = null
let isPreviewAccount = false
let isPageHidden = false
const reportedRoutes = new Set()

const isOwnData = path =>
  path.startsWith('/api/data/user/') || Boolean(userId && path.includes(userId))

// The status of the answer, or why there was none.
const getFailureKind = err => {
  if (err?.isEmptyAnswer) return 'empty answer'
  if (err?.status) return err.status
  return err?.timeout ? 'timeout' : 'no response'
}

// The API client reported the failure as a warning named after its route
// (or left it out when it could tell a sleep cut the request), and the raw
// error, grouped by the superagent stack, would only repeat it.
// A refusal Zou answered with a 200, which a store action marks, is no bug
// either. A deliberate capture brings its own context: it stays.
const isReportedRequestFailure = (event, hint) =>
  errors.isRequestFailure(hint.originalException) &&
  (event.exception?.values || []).some(
    ({ mechanism }) =>
      mechanism?.handled === false || mechanism?.type?.startsWith('auto.')
  )

const getPathPattern = path =>
  path
    .replace(ID_RGX, ':id')
    .replace(DATE_RGX, ':date')
    .replace(NUMBER_RGX, '/:n')
    .replace(NAME_RGX, '$1:name')

const getRouteLabel = route => {
  if (route?.name) return String(route.name)
  const path = typeof route === 'string' ? route : route?.path || ''
  return getPathPattern(path.split(/[?#]/)[0])
}

const nameNavigationFailure = (event, failure, kind) => {
  const source = getRouteLabel(failure.from)
  const target = getRouteLabel(failure.to)
  const cause = failure instanceof Error ? '' : ' (window.Error replaced)'
  const values = event.exception?.values || []
  const exception = values[values.length - 1]
  if (exception) {
    exception.type = 'NavigationFailure'
    exception.value = `${kind} from ${source} to ${target}${cause}`
  }
  event.tags = {
    ...event.tags,
    'kitsu.navigation_failure': kind,
    'kitsu.error_constructor': Error.name || '(anonymous)'
  }
  // A guard redirects to a few routes, but aborts and cancels can target any.
  event.fingerprint =
    kind === 'redirect'
      ? ['navigation-failure', kind, target]
      : ['navigation-failure', kind]
}

// The navigation failures taken for errors come to the router capture with
// no message, all in one issue. Naming them before the event processors run
// lets Dedupe tell a repeat of the same failure from a different one.
const navigationFailureIntegration = {
  name: 'NavigationFailure',
  preprocessEvent(event, hint) {
    const kind = getNavigationFailureKind(hint.originalException)
    if (kind) nameNavigationFailure(event, hint.originalException, kind)
  },
  // Kitsu follows the redirects, and aborts and cancels are plain outcomes of
  // the router: none crashes the session. The SDK only applies the handled
  // false of the router capture after preprocessEvent.
  processEvent(event, hint) {
    if (getNavigationFailureKind(hint.originalException)) {
      event.level = 'warning'
      event.exception?.values?.forEach(({ mechanism }) => {
        if (mechanism) mechanism.handled = true
      })
    }
    return event
  }
}

// Refused on their own data, the user either lost the session cookie to
// another login, or Zou refused the right session. Not through the API
// client, where a 401 sends back to the login page.
const getSessionOwner = async () => {
  try {
    const res = await superagent
      .get('/api/auth/authenticated')
      .timeout(SESSION_CHECK_TIMEOUT)
    const id = res.body?.user?.id
    if (!id) return { result: 'logged_out' }
    return id === userId
      ? { result: 'same' }
      : { result: 'changed', user_id: id }
  } catch (err) {
    return {
      result: [401, 422].includes(err.status) ? 'logged_out' : 'unknown'
    }
  }
}

// The failures a slow or lost connection may explain: their warnings tell of
// the network, like those of the slow answers.
const NETWORK_FAILURES = ['timeout', 'no response']

// Where most of the time of a request cut short or answered late went:
// waiting for the headers of the answer (the server, or the way to it), or
// downloading the rest of it. The page reads both times as it runs their
// events: a busy main thread, or a request waiting for a free connection,
// adds to them.
const getPhase = (duration, headersMs) => {
  if (headersMs === null) return 'waiting'
  return headersMs >= duration - headersMs ? 'waiting' : 'downloading'
}

// The last answers may still hold the reported request, once its headers
// came: headers_ms already tells it. The same time of another request would
// read the same.
const withoutOwnTime = (times, headersMs) => {
  const index = times.lastIndexOf(headersMs)
  return index === -1 ? times : times.filter((_, i) => i !== index)
}

// A few slow answers among fast ones tell of heavy routes or of a slow spell
// of the server that ended, many of a slow server: sorted, the times keep
// neither their order nor their route. Sentry turns a list in a nested object
// into "[Array]": the slowest times go next to it.
const NB_SLOWEST_HEADERS_TIMES = 5

const getMedian = sortedTimes => {
  const middle = Math.floor(sortedTimes.length / 2)
  return sortedTimes.length % 2 === 1
    ? sortedTimes[middle]
    : Math.round((sortedTimes[middle - 1] + sortedTimes[middle]) / 2)
}

// What came of the timed requests sent while the reported one waited or
// downloaded its answer: answered, ended without headers, or still waiting for
// them. Those answered or ended are counted over the last 10 minutes only. A
// request whose headers came past their timeout, or that the API client can
// tell a sleep cut before they came (see isCutPastTimeout), is in none of the
// three, but the longest wait, like duration_ms, counts a sleep of the
// computer.
const getWaitReport = ({ headersMs, nbWithoutHeaders, waitsMs }) => {
  const sortedTimes = [...headersMs].sort((a, b) => b - a)
  return {
    requests: {
      answered: sortedTimes.length,
      ...(sortedTimes.length > 0 && {
        median_headers_ms: getMedian(sortedTimes)
      }),
      without_headers: nbWithoutHeaders,
      still_waiting: waitsMs.length,
      ...(waitsMs.length > 0 && { longest_wait_ms: Math.max(...waitsMs) })
    },
    slowestHeadersMs: sortedTimes.slice(0, NB_SLOWEST_HEADERS_TIMES)
  }
}

// What the page knew of its network. The requests in flight are the other ones
// of the API client: media and the few calls made around it are not counted.
// The recent headers times are those of the last 10 answers it timed in the
// past 10 minutes. They may all have come once a slow spell was over, hence
// the report on the requests sent while the reported one waited.
const getNetworkReport = ({ order, duration, headersMs }) => {
  const { inFlight, recentHeadersMs, later } = getRequestStats(order)
  const wait = later && getWaitReport(later)
  const connection = navigator.connection
  const isTimed = headersMs !== undefined
  return {
    tags: {
      ...(isTimed && { 'api.phase': getPhase(duration, headersMs) }),
      ...(connection?.effectiveType && {
        'network.effective_type': connection.effectiveType
      })
    },
    timing: isTimed ? { headers_ms: headersMs } : {},
    context: {
      api_requests_in_flight: inFlight,
      recent_api_headers_ms: withoutOwnTime(recentHeadersMs, headersMs),
      ...(wait && {
        api_requests_while_waiting: wait.requests,
        slowest_api_headers_ms_while_waiting: wait.slowestHeadersMs
      }),
      // Chromium browsers alone make this estimate, from the recent traffic of
      // all their tabs. Chrome rounds the round-trip time and the downlink,
      // adds up to 10% of noise, and caps them at 3 s and 10 Mbps. With no
      // estimate, or offline, it reads 4g, 0 ms, and 9 to 10 Mbps, as for a
      // fast connection. It gives the kind of connection on Android and
      // ChromeOS only.
      ...(connection && {
        // Sentry reads the type key of a context as the kind of context.
        ...(connection.type && { connection_type: connection.type }),
        effective_type: connection.effectiveType,
        rtt_ms: connection.rtt,
        downlink_mbps: connection.downlink,
        save_data: connection.saveData
      })
    }
  }
}

// One warning per kind of failure, route and session, whatever the ids,
// dates and numbers in the path. The 2FA setup gate and the read-only preview
// accounts refuse requests on purpose.
export const reportApiError = async (
  err,
  { method, path, order, duration, headersMs }
) => {
  if (err?.body?.two_factor_authentication_required) return
  if (isPreviewAccount) return
  const kind = getFailureKind(err)
  const cleanPath = scrubSharedToken(path.split('?')[0])
  const route = getPathPattern(cleanPath)
  const key = `${kind} ${method} ${route}`
  if (reportedRoutes.has(key)) return
  reportedRoutes.add(key)
  // Read at the failure, before other requests start or end.
  const network = NETWORK_FAILURES.includes(kind)
    ? getNetworkReport({ order, duration, headersMs })
    : null
  // Sentry records the breadcrumb of the request once the microtasks of its
  // response have run: capture in a later task to keep it.
  await new Promise(resolve => setTimeout(resolve))
  // Leaving the page cuts the requests still running. The route stays free
  // for a failure once the page is back from the back-forward cache.
  if (kind === 'no response' && isPageHidden) {
    reportedRoutes.delete(key)
    return
  }
  const identity =
    err.status === 403 && isOwnData(path) ? await getSessionOwner() : null
  Sentry.captureMessage(`API ${kind} on ${method} ${route}`, {
    level: 'warning',
    fingerprint: ['api-error', key],
    tags: {
      'api.status': kind,
      'api.method': method,
      'api.route': route,
      // A browser that knows it is offline tells a lost connection apart
      // from a server that stopped answering.
      ...(kind === 'no response' && {
        'api.online': String(navigator.onLine)
      }),
      ...(identity && { 'api.identity': identity.result }),
      ...network?.tags
    },
    contexts: {
      api: {
        path: cleanPath,
        // A proxy answers with an HTML page, which becomes the message.
        message: (err.body?.message || err.message)?.slice(0, 300),
        duration_ms: duration,
        ...network?.timing
      },
      ...(network && { network: network.context }),
      ...(identity && { identity })
    }
  })
}

// An answer that came after 2 minutes: one warning per route and session,
// like a failure.
export const reportApiSlowAnswer = async ({
  method,
  path,
  order,
  duration,
  headersMs
}) => {
  const cleanPath = scrubSharedToken(path.split('?')[0])
  const route = getPathPattern(cleanPath)
  const key = `slow ${method} ${route}`
  if (reportedRoutes.has(key)) return
  reportedRoutes.add(key)
  const network = getNetworkReport({ order, duration, headersMs })
  // Same wait as a failure, for the breadcrumb of the request.
  await new Promise(resolve => setTimeout(resolve))
  Sentry.captureMessage(`API slow on ${method} ${route}`, {
    level: 'warning',
    fingerprint: ['api-error', key],
    tags: {
      'api.status': 'slow',
      'api.method': method,
      'api.route': route,
      ...network.tags
    },
    contexts: {
      api: { path: cleanPath, duration_ms: duration, ...network.timing },
      network: network.context
    }
  })
}

export default {
  init(app, router, { dsn, sampleRate = 0.1 }) {
    Sentry.init({
      Vue: app,
      dsn,
      enabled: import.meta.env.PROD,
      release: `${name}@${version}`,
      integrations: [
        Sentry.browserTracingIntegration({
          router
        }),
        navigationFailureIntegration
      ],
      tracesSampleRate: sampleRate, // capture Trace for % of transactions for performance monitoring
      beforeSend(event, hint) {
        if (hint.originalException && isChunkError(hint.originalException)) {
          return null
        }
        if (isReportedRequestFailure(event, hint)) return null
        if (isForeignError(event)) return null
        return scrubEvent(event)
      },
      beforeSendTransaction(event) {
        return scrubEvent(event)
      },
      // The INP span of an interaction goes out alone, through neither hook
      // above, named after the path the page loaded with.
      beforeSendSpan(span) {
        scrubData(span)
        return span
      }
    })
    setErrorReporter(reportApiError)
    setSlowReporter(reportApiSlowAnswer)
    window.addEventListener('pagehide', () => {
      isPageHidden = true
    })
    window.addEventListener('pageshow', () => {
      isPageHidden = false
    })
  },

  setContext(organisation, user) {
    userId = user.id
    isPreviewAccount = Boolean(user.preview_project_id)
    Sentry.setTag('kitsu.org', organisation.name)
    Sentry.setTag('kitsu.role', user.role)
    Sentry.setUser({
      id: user.id,
      locale: user.locale,
      timezone: user.timezone
    })
  }
}
