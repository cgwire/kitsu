// @vitest-environment node

import { execFile } from 'node:child_process'
import process from 'node:process'
import { promisify } from 'node:util'

import moment from 'moment-timezone'
import { describe, it, expect } from 'vitest'

import { COUNTRY_CODES } from '@/lib/countries'
import {
  FRIDAY_REGIONS,
  SATURDAY_REGIONS,
  SUNDAY_REGIONS,
  getFirstDayOfWeek,
  getStartOfWeek,
  isDayInWeek
} from '@/lib/week'

const execFileAsync = promisify(execFile)

// Vitest runs the specs in worker threads, where assigning process.env.TZ
// leaves the time zone unchanged: run in a process started in the zone.
const runIn = async (timeZone, script) => {
  const { stdout } = await execFileAsync(
    process.execPath,
    ['--input-type=module', '--eval', script],
    { encoding: 'utf8', env: { ...process.env, TZ: timeZone } }
  )
  return JSON.parse(stdout)
}

const week = JSON.stringify(
  new URL('../../../src/lib/week.js', import.meta.url).href
)

describe('lib/week', () => {
  describe('isDayInWeek', () => {
    // Sunday 29 November 2026
    const start = moment('2026-11-29T00:00')

    it('keeps the days of the week, its first and last ones included', () => {
      expect(isDayInWeek('2026-11-29T00:00:00', start)).toBe(true)
      expect(isDayInWeek('2026-12-02T00:00:00', start)).toBe(true)
      expect(isDayInWeek('2026-12-05T00:00:00', start)).toBe(true)
      expect(isDayInWeek('2026-12-05', start)).toBe(true)
    })

    it('leaves out the days around the week', () => {
      expect(isDayInWeek('2026-11-28T00:00:00', start)).toBe(false)
      expect(isDayInWeek('2026-12-06T00:00:00', start)).toBe(false)
    })

    it('leaves out the same days of another year', () => {
      expect(isDayInWeek('2025-11-30T00:00:00', start)).toBe(false)
      expect(isDayInWeek('2027-12-02T00:00:00', start)).toBe(false)
    })

    it('leaves out a task without a due date', () => {
      expect(isDayInWeek(null, start)).toBe(false)
      expect(isDayInWeek(undefined, start)).toBe(false)
      expect(isDayInWeek('', start)).toBe(false)
    })

    // Zou sends a due date at midnight UTC, the evening before in Los
    // Angeles: the day counts, not the instant.
    it.each(['America/Los_Angeles', 'Pacific/Auckland'])(
      'keeps a due date on the first day of the week in %s',
      async timeZone => {
        const result = await runIn(
          timeZone,
          `
          import moment from 'moment-timezone'
          import { getStartOfWeek, isDayInWeek } from ${week}
          const start = getStartOfWeek(moment('2026-12-09T10:00'), 0)
          console.log(JSON.stringify({
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            start: start.format('YYYY-MM-DD'),
            first: isDayInWeek('2026-12-06T00:00:00', start),
            last: isDayInWeek('2026-12-12T00:00:00', start),
            after: isDayInWeek('2026-12-13T00:00:00', start)
          }))
          `
        )
        expect(result).toEqual({
          timeZone,
          start: '2026-12-06',
          first: true,
          last: true,
          after: false
        })
      }
    )
  })

  describe('getStartOfWeek', () => {
    const startOf = (date, firstDay) =>
      getStartOfWeek(moment(date), firstDay).format('YYYY-MM-DD HH:mm')

    it('goes back to the first day of the week, at midnight', () => {
      // Wednesday 2 December 2026
      expect(startOf('2026-12-02T15:30', 1)).toBe('2026-11-30 00:00')
      expect(startOf('2026-12-02T15:30', 0)).toBe('2026-11-29 00:00')
      expect(startOf('2026-12-02T15:30', 6)).toBe('2026-11-28 00:00')
    })

    it('stays on a day that starts the week', () => {
      expect(startOf('2026-11-30T08:00', 1)).toBe('2026-11-30 00:00')
      expect(startOf('2026-11-29T08:00', 0)).toBe('2026-11-29 00:00')
    })

    it('goes back a whole week less a day for the last day', () => {
      expect(startOf('2026-11-29T08:00', 1)).toBe('2026-11-23 00:00')
      expect(startOf('2026-11-28T08:00', 0)).toBe('2026-11-22 00:00')
    })

    it('leaves the given date untouched', () => {
      const date = moment('2026-12-02T15:30')
      getStartOfWeek(date, 1)
      expect(date.format('YYYY-MM-DD HH:mm')).toBe('2026-12-02 15:30')
    })
  })

  describe('getFirstDayOfWeek', () => {
    it('keeps the day the person picked', () => {
      expect(
        getFirstDayOfWeek({
          first_day_of_week: 6,
          country: 'US',
          locale: 'fr_FR'
        })
      ).toBe(6)
      expect(
        getFirstDayOfWeek({ first_day_of_week: 0, country: 'FR' })
      ).toBe(0)
      expect(
        getFirstDayOfWeek({ first_day_of_week: 1, country: 'US' })
      ).toBe(1)
    })

    it('reads the day of the country without a picked day', () => {
      expect(getFirstDayOfWeek({ country: 'US', locale: 'fr_FR' })).toBe(0)
      expect(getFirstDayOfWeek({ country: 'GB', locale: 'en_US' })).toBe(1)
      expect(getFirstDayOfWeek({ country: 'FR', locale: 'en_US' })).toBe(1)
      expect(getFirstDayOfWeek({ country: 'IR', locale: 'en_US' })).toBe(6)
      expect(getFirstDayOfWeek({ country: 'MV', locale: 'en_US' })).toBe(5)
    })

    it('reads the region of the language without a country', () => {
      expect(getFirstDayOfWeek({ locale: 'en_US' })).toBe(0)
      expect(getFirstDayOfWeek({ country: null, locale: 'fr_FR' })).toBe(1)
      expect(getFirstDayOfWeek({ locale: 'ja_JP' })).toBe(0)
      expect(getFirstDayOfWeek({ locale: 'pt_BR' })).toBe(0)
      expect(getFirstDayOfWeek({ locale: 'fa_IR' })).toBe(6)
      expect(getFirstDayOfWeek({ locale: 'zh_Hans_CN' })).toBe(1)
      expect(getFirstDayOfWeek({ locale: 'zh_Hant_TW' })).toBe(0)
    })

    it('guesses the region of a language given without one', () => {
      expect(getFirstDayOfWeek({ locale: 'en' })).toBe(0)
      expect(getFirstDayOfWeek({ locale: 'fr' })).toBe(1)
    })

    it('ignores a picked value that is no weekday', () => {
      ;[7, -1, 1.5, '1', true, null].forEach(value => {
        expect(
          getFirstDayOfWeek({ first_day_of_week: value, country: 'US' })
        ).toBe(0)
      })
    })

    it('starts on Monday when nothing tells the day', () => {
      expect(getFirstDayOfWeek({})).toBe(1)
      expect(getFirstDayOfWeek(null)).toBe(1)
      expect(getFirstDayOfWeek(undefined)).toBe(1)
      expect(getFirstDayOfWeek({ locale: 'not a locale' })).toBe(1)
    })
  })

  it('lists only countries a person can pick, each one once', () => {
    const regions = [...SUNDAY_REGIONS, ...SATURDAY_REGIONS, ...FRIDAY_REGIONS]
    expect(new Set(regions).size).toBe(regions.length)
    regions.forEach(region => expect(COUNTRY_CODES).toContain(region))
  })
})
