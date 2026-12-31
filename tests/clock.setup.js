import process from 'node:process'

// Every spec file starts on November 14, 2029 at 23:30 UTC. In Paris and in
// Tokyo, it is already the 15th: a test that takes today in UTC, where the app
// takes it in the local zone, fails on every run, not only at some hours.
// The date is far ahead, so that the dates written in a new spec are in the
// past: a spec that needs a future date sets its own time. It is not the first
// day of a week, a month, or a year: on such a day, a test could not tell today
// from the start of the period.
// TEST_NOW sets another start: each test job of the CI has its own, in its own
// zone (.github/workflows/ci.yml).
// Not vi.setSystemTime() here: it stops the clock, and a spec that calls
// vi.useRealTimers() would go back to the real time instead of this one.
const start = process.env.TEST_NOW || '2029-11-14T23:30:00Z'
const realNow = Date.now
const offset = Date.parse(start) - realNow()
const now = () => realNow() + offset

Date.now = now
globalThis.Date = new Proxy(Date, {
  construct: (target, args, newTarget) =>
    Reflect.construct(target, args.length ? args : [now()], newTarget)
})
// Vitest sets this constructor on its fake dates: without it on the others,
// toStrictEqual() fails on two equal dates.
Date.prototype.constructor = Date
