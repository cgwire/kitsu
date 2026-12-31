// @vitest-environment node
import process from 'node:process'

describe('clock of the suite', () => {
  // Up to the tens of minutes: the clock runs on
  const start = (process.env.TEST_NOW || '2029-11-14T23:30:00Z').slice(0, 15)

  test('starts at TEST_NOW, or on November 14, 2029', () => {
    expect(new Date().toISOString()).toMatch(start)
    expect(new Date(Date.now()).toISOString()).toMatch(start)
  })

  test('comes back after fake timers', () => {
    vi.useFakeTimers({ now: 0 })
    const fakeDate = new Date()
    vi.useRealTimers()

    expect(new Date().toISOString()).toMatch(start)
    expect(fakeDate).toStrictEqual(new Date(0))
  })
})
