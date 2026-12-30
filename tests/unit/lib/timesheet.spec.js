// @vitest-environment node

import moment from 'moment-timezone'

import { range } from '@/lib/time'
import {
  getProductivityRange,
  getQuotaColumnTotals,
  getTimeSpentColumnTotals,
  getTimesheetColumns,
  getTimesheetPeriod
} from '@/lib/timesheet'

describe('lib/timesheet', () => {
  // The app sets the zone of the profile after this module loads, and a tab
  // can stay open past midnight
  describe('current column', () => {
    const at = (time, zone) => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(time))
      moment.tz.setDefault(zone)
    }

    const columns = (level, period) =>
      getTimesheetColumns(level, period).columns
    const currentColumn = (level, period) =>
      getTimesheetColumns(level, period).currentColumn

    afterEach(() => {
      vi.useRealTimers()
      moment.tz.setDefault()
    })

    // 20:00 UTC on 14 March 2025 is already the 15th at Kiritimati, still the
    // 14th at Pago Pago: the CI zones, Paris, and UTC each disagree with one
    test.each([
      ['Pacific/Kiritimati', 15],
      ['Pacific/Pago_Pago', 14]
    ])('reads today in the zone of the profile, %s', (zone, day) => {
      at('2025-03-14T20:00:00Z', zone)
      const march = { year: 2025, month: 3, firstYear: 2024 }
      expect(columns('day', march)).toEqual(range(1, day))
      expect(currentColumn('day', march)).toBe(day)
    })

    // Sunday 16 March 2025 ends ISO week 11, and opens week 12 in English
    test('marks the ISO week of today', () => {
      at('2025-03-16T12:00:00Z', 'Europe/Paris')
      const period = { year: 2025, month: 3, firstYear: 2024 }
      expect(columns('week', period)).toEqual(range(1, 11))
      expect(currentColumn('week', period)).toBe(11)
      expect(currentColumn('week', { ...period, year: 2024 })).toBeNull()
    })

    // Zou files 30 December 2025, in ISO week 1 of 2026, under week 1 of 2025
    test('marks week 1 in the last days of December that belong to it', () => {
      at('2025-12-30T12:00:00Z', 'Europe/Paris')
      const period = { year: 2025, month: 12, firstYear: 2024 }
      expect(columns('week', period)).toEqual(range(1, 52))
      expect(currentColumn('week', period)).toBe(1)
    })

    test('moves to the next day, month, and year past midnight', () => {
      at('2025-12-31T23:50:00+01:00', 'Europe/Paris')
      const december = { year: 2025, month: 12, firstYear: 2024 }
      expect(currentColumn('day', december)).toBe(31)

      vi.setSystemTime(new Date('2026-01-01T00:10:00+01:00'))
      const january = { year: 2026, month: 1, firstYear: 2024 }
      expect(columns('day', january)).toEqual([1])
      expect(columns('month', january)).toEqual([1])
      expect(columns('year', january)).toEqual([2024, 2025, 2026])
      expect(currentColumn('day', december)).toBeNull()
      expect(currentColumn('day', january)).toBe(1)
      expect(currentColumn('month', january)).toBe(1)
      expect(currentColumn('month', december)).toBeNull()
      expect(currentColumn('year', january)).toBe(2026)
    })
  })

  describe('getTimesheetPeriod', () => {
    // 2026 has 53 ISO weeks and 2027 has 52, but Zou files the first three
    // days of January 2027 in week 53 of 2027
    test.each([
      [2026, 53, '2026-12-28', '2027-01-03'],
      [2027, 53, '2026-12-28', '2027-01-03'],
      [2027, 1, '2027-01-04', '2027-01-10'],
      [2027, 52, '2027-12-27', '2028-01-02']
    ])('in %i, covers week %i', (year, week, first, last) => {
      const { start, end } = getTimesheetPeriod('week', { year, week })
      expect(start.format('YYYY-MM-DD')).toBe(first)
      expect(end.format('YYYY-MM-DD')).toBe(last)
    })
  })

  describe('getProductivityRange', () => {
    test('covers the month in the day view', () => {
      expect(getProductivityRange('day', { year: 2026, month: 2 })).toEqual({
        startDate: '2026-02-01',
        endDate: '2026-02-28'
      })
    })

    test('covers the ISO weeks of the year in the week view', () => {
      // ISO week 1 of 2026 starts on Monday 2025-12-29, week 53 ends on
      // Sunday 2027-01-03
      expect(getProductivityRange('week', { year: 2026 })).toEqual({
        startDate: '2025-12-29',
        endDate: '2027-01-03'
      })
    })

    test('covers the year in the month view', () => {
      expect(getProductivityRange('month', { year: 2026 })).toEqual({
        startDate: '2026-01-01',
        endDate: '2026-12-31'
      })
    })
  })

  describe('getTimeSpentColumnTotals', () => {
    const rows = [
      { date: '2026-10-05', duration: 60, project_id: 'p1', task_type_id: 't1' },
      { date: '2026-10-05', duration: 30, project_id: 'p2', task_type_id: 't1' },
      { date: '2026-10-07', duration: 120, project_id: 'p1', task_type_id: 't2' },
      { date: '2026-11-02', duration: 240, project_id: 'p1', task_type_id: 't1' }
    ]

    test('sums the minutes of each day column', () => {
      expect(getTimeSpentColumnTotals(rows, 'day', [5, 6, 7])).toEqual([
        90, 0, 120
      ])
    })

    test('sums the minutes of each ISO week and month column', () => {
      expect(getTimeSpentColumnTotals(rows, 'week', [41, 45])).toEqual([
        210, 240
      ])
      expect(getTimeSpentColumnTotals(rows, 'month', [10, 11])).toEqual([
        210, 240
      ])
    })

    test('keeps the rows of the production and the task type', () => {
      expect(
        getTimeSpentColumnTotals(rows, 'month', [10, 11], {
          productionId: 'p1',
          taskTypeId: 't1'
        })
      ).toEqual([60, 240])
    })

    test('reads dates carrying a time part', () => {
      const longRows = [
        { date: '2026-10-05T00:00:00', duration: 15 },
        { date: '2026-10-05', duration: 45 }
      ]
      expect(getTimeSpentColumnTotals(longRows, 'day', [5])).toEqual([60])
    })
  })

  describe('getQuotaColumnTotals', () => {
    const opts = { year: 2026, month: 10, countMode: 'weighted' }
    const quota = (level, key, values) => ({
      [key]: { [level]: { weighted: values } }
    })

    test('reads zero padded days of the month', () => {
      const quotas = [quota('day', 'total', { '2026-10-02': 5, '2026-10-12': 3 })]
      expect(getQuotaColumnTotals(quotas, 'day', [1, 2, 12], opts)).toEqual([
        0, 5, 3
      ])
    })

    test('reads weeks without padding', () => {
      const quotas = [quota('week', 'total', { '2026-5': 7, '2026-41': 2 })]
      expect(getQuotaColumnTotals(quotas, 'week', [5, 41], opts)).toEqual([
        7, 2
      ])
    })

    test('reads zero padded months', () => {
      const quotas = [quota('month', 'total', { '2026-03': 4, '2026-10': 6 })]
      expect(getQuotaColumnTotals(quotas, 'month', [3, 10], opts)).toEqual([
        4, 6
      ])
    })

    test('sums the responses of several productions', () => {
      const quotas = [
        quota('month', 'total', { '2026-10': 6 }),
        quota('month', 'total', { '2026-10': 1 })
      ]
      expect(getQuotaColumnTotals(quotas, 'month', [10], opts)).toEqual([7])
    })

    test('picks the task type key over the total', () => {
      const quotas = [
        {
          total: { month: { weighted: { '2026-10': 9 } } },
          tt1: { month: { weighted: { '2026-10': 4 } } }
        }
      ]
      expect(
        getQuotaColumnTotals(quotas, 'month', [10], { ...opts, taskTypeId: 'tt1' })
      ).toEqual([4])
      expect(getQuotaColumnTotals(quotas, 'month', [10], opts)).toEqual([9])
    })

    test('gives 0 for missing keys', () => {
      const quotas = [{}, { total: {} }, { total: { month: {} } }]
      expect(getQuotaColumnTotals(quotas, 'month', [10], opts)).toEqual([0])
      expect(
        getQuotaColumnTotals(quotas, 'month', [10], { ...opts, taskTypeId: 'x' })
      ).toEqual([0])
    })
  })
})
