import * as Sentry from '@sentry/vue'

// The failures of the requests sent through the API client, which reports
// them on its own, and the refusals Zou answers with a 200, such as a task
// left out of the answer to an assignment.
const requestFailures = new WeakSet()

export const markRequestFailure = err => {
  if (Object(err) === err) requestFailures.add(err)
}

export const isRequestFailure = err => requestFailures.has(err)

// Ends a promise chain nobody else waits on: a failed request is already
// reported (or left out when the client can tell a sleep cut it), a refusal
// Zou answered with a 200 is no bug, and anything else is one, which must
// stay unhandled for Sentry.
export const logRequestFailure = err => {
  if (!isRequestFailure(err)) throw err
  console.error(err)
}

// For a catch that ends a load its callers count on to end: a failed
// request is already reported, and anything else is a bug Sentry must get.
export const captureBug = err => {
  if (!isRequestFailure(err)) Sentry.captureException(err)
}

// Zou answers 404 to a change on an entity deleted in the meantime, from
// another session for instance.
export const isNotFound = err => err?.status === 404

// Zou or the proxy refused the request (4xx, 500), or never got its whole
// file: nothing of it goes on. After a timeout, a proxy error (502 and up), or
// a connection lost once the request left, Zou may still process it.
export const hasFailedForGood = err =>
  err?.status ? err.status <= 500 : err?.isBodySent === false

// An entity deleted (404), out of the user's reach (403), or named by a
// malformed id from a broken link (400).
export const isMissingEntity = err => [400, 403, 404].includes(err?.status)

// A file named as a picture that Zou cannot read, such as an empty export or
// another format under a .png or .jpg name.
export const isUnreadablePicture = err =>
  err?.status === 400 &&
  (err.body?.message?.includes('not a readable picture') ?? false)

const errors = {
  backToLogin() {
    if (window.location.pathname !== '/login') {
      window.location.replace('/login')
    }
  },

  markRequestFailure,
  isRequestFailure,
  logRequestFailure
}
export default errors
