// @vitest-environment node

import { execFileSync } from 'node:child_process'
import process from 'node:process'

import moment from 'moment-timezone'
import { computed, effectScope } from 'vue'
import {
  DEFAULT_WORKING_DAYS,
  addBusinessDays,
  countWeekWorkingDays,
  daysToMinutes,
  durationToMinutes,
  formatCalendarDate,
  formatDate,
  formatDayMonth,
  formatDisplayDate,
  formatDayOffLabel,
  formatDuration,
  formatFullDate,
  formatFullDateWithRevertedTimezone,
  formatFullDateWithTimezone,
  formatShortDate,
  formatSimpleDate,
  formatTimeOfDay,
  formatVerboseDate,
  formatWeekRange,
  getBusinessDays,
  getClosure,
  getClosures,
  getClosuresOfDay,
  getDatesFromEndDate,
  getDatesFromStartDate,
  getDayOffRange,
  getDayRange,
  getEndDateFromString,
  getFirstStartDate,
  getLastEndDate,
  getMonthRange,
  getMonthsBetween,
  getNextWorkingDay,
  getStartDateFromString,
  getTaskDueDateEdit,
  getTaskEstimationEdit,
  getTaskStartDateEdit,
  getWeekDaysOff,
  getWeekRange,
  getWorkingDays,
  hoursToDays,
  hoursToMinutes,
  isWeekWorkingDay,
  isWorkingDay,
  minutesToDays,
  monthToString,
  parseDate,
  parseSimpleDate,
  range,
  removeBusinessDays,
  setClosures,
  setWorkingDays
} from '@/lib/time'

describe('time', () => {
  // Several helpers read the real clock (moment().isoWeek(), moment().date());
  // freeze it so expectations are literals instead of clock-dependent.
  beforeAll(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2019-09-10T12:00:00Z'))
  })

  afterEach(() => {
    vi.setSystemTime(new Date('2019-09-10T12:00:00Z'))
  })

  afterAll(() => {
    vi.useRealTimers()
  })

  test('range', () => {
    expect(range(1, 10)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    expect(range(1, -1)).toEqual([])
  })

  test('parseDate', () => {
    let date = parseDate('2019-09-01T08:23:12Z')
    expect(date.toString()).toEqual(
      moment.tz('2019-09-01T08:23:12Z', 'UTC').toString()
    )
    date = parseSimpleDate('2019-09-01')
    expect(date.toString()).toEqual(moment.tz('2019-09-01', 'UTC').toString())
    date = parseSimpleDate(null)
    expect(formatSimpleDate(date)).toEqual('2019-09-10')
  })

  test('formatSimpleDate', () => {
    const dateString = formatSimpleDate(new Date('2019-09-01T08:23:12Z'))
    expect(dateString).toEqual('2019-09-01')
  })

  test('formatDate', () => {
    const dateString = formatDate(new Date('2019-09-01T08:23:12Z'))
    expect(dateString).toEqual('2019-09-01 08:23')
  })

  test('formatDisplayDate', () => {
    expect(formatDisplayDate('2019-09-01')).toEqual('2019-09-01')
    expect(formatDisplayDate('2019-09-01', 'YYYY-MM-DD')).toEqual('2019-09-01')
    expect(formatDisplayDate('2019-09-01', 'DD/MM/YYYY')).toEqual('01/09/2019')
    expect(formatDisplayDate('2019-09-01', 'MM/DD/YYYY')).toEqual('09/01/2019')
    // Unknown preference values fall back to the ISO default.
    expect(formatDisplayDate('2019-09-01', 'bogus')).toEqual('2019-09-01')
    expect(formatDisplayDate(null)).toEqual('')
    expect(formatDisplayDate('')).toEqual('')
  })

  test('formatShortDate', () => {
    expect(formatShortDate('2019-09-01')).toEqual('09-01')
    expect(formatShortDate('2019-09-01', 'YYYY-MM-DD')).toEqual('09-01')
    expect(formatShortDate('2019-09-01', 'MM/DD/YYYY')).toEqual('09/01')
    expect(formatShortDate('2019-09-01', 'DD/MM/YYYY')).toEqual('01/09')
    expect(formatShortDate(null)).toEqual('')
  })

  describe('formatDayMonth', () => {
    it.each([
      ['en', 'Dec 3', 'Dec 3, 2026'],
      ['fr', '3 déc.', '3 déc. 2026'],
      ['hu', 'dec. 3.', '2026. dec. 3.'],
      ['ja', '12月3日', '2026年12月3日'],
      ['zh-tw', '12月3日', '2026年12月3日'],
      // the Gregorian calendar and Latin digits, as in the rest of the app
      ['fa', '3 دسامبر', '3 دسامبر 2026']
    ])('writes the day and the short month in the %s order', (locale, day, full) => {
      const date = moment('2026-12-03')
      expect(formatDayMonth(date, locale)).toBe(day)
      expect(formatDayMonth(date, locale, { withYear: true })).toBe(full)
    })

    it('keeps the day of a moment in its own time zone', () => {
      const lateEvening = moment.tz('2026-12-03 23:30', 'Pacific/Pago_Pago')
      const earlyMorning = moment.tz('2026-12-03 00:30', 'Pacific/Kiritimati')
      expect(formatDayMonth(lateEvening, 'en')).toBe('Dec 3')
      expect(formatDayMonth(earlyMorning, 'en')).toBe('Dec 3')
    })

    // A worker keeps the zone it started in (see getDayOffRange across DST
    // changes): read the first and the last hour of 3 December, or the dates
    // given, in a process started in the zone of the browser, the profile zone
    // set or not
    const dayMonthIn = (timeZone, profileZone, dates) => {
      const time = new URL('../../../src/lib/time.js', import.meta.url)
      const script = `
        import moment from 'moment-timezone'
        import { formatDayMonth } from ${JSON.stringify(time.href)}
        moment.tz.setDefault(${JSON.stringify(profileZone)})
        const midnight = new Date(2026, 11, 3).getTime()
        const dates =
          ${JSON.stringify(dates)} ??
          [0, 23].map(hours => midnight + hours * 3600 * 1000)
        console.log(JSON.stringify({
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          days: dates.map(date => formatDayMonth(date, 'en'))
        }))
      `
      const output = execFileSync(
        process.execPath,
        ['--input-type=module', '--eval', script],
        { encoding: 'utf8', env: { ...process.env, TZ: timeZone } }
      )
      return JSON.parse(output)
    }

    it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago'])(
      'keeps the day of a timestamp in the zone of the browser, %s',
      timeZone => {
        expect(dayMonthIn(timeZone)).toEqual({
          timeZone,
          days: ['Dec 3', 'Dec 3']
        })
      }
    )

    it.each(['Pacific/Kiritimati', 'Pacific/Pago_Pago'])(
      'keeps the day of a timestamp whatever the zone of the profile, %s',
      profileZone => {
        // the chart draws its days at midnight in the zone of the browser
        expect(dayMonthIn('Europe/Paris', profileZone)).toEqual({
          timeZone: 'Europe/Paris',
          days: ['Dec 3', 'Dec 3']
        })
      }
    )

    // new Date reads a day alone as midnight UTC, the day before west of UTC
    it.each([
      ['Pacific/Pago_Pago', 'Pacific/Kiritimati'],
      ['Pacific/Kiritimati', 'Pacific/Pago_Pago']
    ])(
      'keeps the day of a YYYY-MM-DD string in %s, profile in %s',
      (timeZone, profileZone) => {
        expect(dayMonthIn(timeZone, profileZone, ['2026-12-03'])).toEqual({
          timeZone,
          days: ['Dec 3']
        })
      }
    )

    it('builds its formatter once per language', () => {
      formatDayMonth(moment('2026-12-03'), 'de')
      const build = vi.spyOn(Intl, 'DateTimeFormat')
      try {
        formatDayMonth(moment('2026-12-04'), 'de')
        formatDayMonth(moment('2026-12-05'), 'de')
        expect(build).not.toHaveBeenCalled()
      } finally {
        build.mockRestore()
      }
    })
  })

  describe('formatCalendarDate', () => {
    it.each([
      ['en', 'Mar 2026', '2026'],
      ['fr', 'mars 2026', '2026'],
      ['ja', '2026年3月', '2026年']
    ])('writes the fields asked in the %s order', (locale, month, year) => {
      const date = moment('2026-03-01')
      expect(
        formatCalendarDate(date, locale, { month: 'short', year: 'numeric' })
      ).toBe(month)
      expect(formatCalendarDate(date, locale, { year: 'numeric' })).toBe(year)
    })
  })

  test.each([
    ['2026-10-05', '5 - 11 Oct 2026'],
    ['2026-09-28', '28 Sep - 4 Oct 2026'],
    ['2025-12-29', '29 Dec 2025 - 4 Jan 2026']
  ])('formatWeekRange of %s', (monday, range) => {
    expect(formatWeekRange(moment(monday))).toEqual(range)
  })

  test('formatVerboseDate', () => {
    expect(formatVerboseDate('2019-09-01')).toEqual('September 1, 2019')
    expect(formatVerboseDate('2019-09-01', 'MM/DD/YYYY')).toEqual(
      'September 1, 2019'
    )
    expect(formatVerboseDate('2019-09-01', 'DD/MM/YYYY')).toEqual(
      '1 September 2019'
    )
    expect(formatVerboseDate(null)).toEqual('')
  })

  test('formatFullDate', () => {
    const dateString = formatFullDate(new Date('2019-09-01T08:23:12Z'))
    expect(dateString).toEqual('2019-09-01 08:23:12')
  })

  test('formatTimeOfDay', () => {
    const afternoon = moment.tz('2019-09-01T14:05:00', 'UTC')
    expect(formatTimeOfDay(afternoon)).toEqual('14:05')
    expect(formatTimeOfDay(afternoon, false)).toEqual('14:05')
    expect(formatTimeOfDay(afternoon, true)).toEqual('2:05 PM')

    const midnight = moment.tz('2019-09-01T00:30:00', 'UTC')
    expect(formatTimeOfDay(midnight)).toEqual('00:30')
    expect(formatTimeOfDay(midnight, true)).toEqual('12:30 AM')

    const noon = moment.tz('2019-09-01T12:00:00', 'UTC')
    expect(formatTimeOfDay(noon)).toEqual('12:00')
    expect(formatTimeOfDay(noon, true)).toEqual('12:00 PM')

    // Keeps the timezone of an already tz-converted moment.
    const paris = moment.tz('2019-09-01T14:05:00Z', 'UTC').tz('Europe/Paris')
    expect(formatTimeOfDay(paris)).toEqual('16:05')
    expect(formatTimeOfDay(paris, true)).toEqual('4:05 PM')
  })

  test('formatFullDateWithTimezone', () => {
    const dateString = formatFullDateWithTimezone(
      new Date('2019-09-01T23:23:12Z'),
      'Europe/Paris'
    )
    expect(dateString).toEqual('2019-09-02 01:23:12')
  })

  // A day as text or at local midnight: a Date at UTC midnight is the day
  // before west of UTC
  test.each([
    ['as text', '2019-09-02'],
    ['at local midnight', new Date(2019, 8, 2)]
  ])('formatFullDateWithRevertedTimezone with a day %s', (_, day) => {
    expect(formatFullDateWithRevertedTimezone(day, 'Europe/Paris')).toEqual(
      '2019-09-01T22:00:00'
    )
  })

  test('monthToString', () => {
    const locale = moment.locale()

    expect(monthToString(1)).toEqual('Jan')
    expect(monthToString(8)).toEqual('Aug')
    expect(monthToString(12)).toEqual('Dec')

    moment.locale('fr')
    expect(monthToString(1)).toEqual('janv.')
    expect(monthToString(8)).toEqual('août')
    expect(monthToString(12)).toEqual('déc.')

    moment.locale(locale) // restore locale after test
  })

  test('getMonthRange', () => {
    expect(getMonthRange(2019, 2019, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
    expect(getMonthRange(2018, 2019)).toEqual([
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
    ])
  })

  test('getWeekRange', () => {
    expect(getWeekRange(2018, 2019)).toEqual(range(1, 52))
    // 2019-09-10 (frozen clock) falls in week 37.
    expect(getWeekRange(2019, 2019)).toEqual(range(1, 37))
    // 2020 has 53 ISO weeks.
    expect(getWeekRange(2020, 2026)).toEqual(range(1, 53))
    // Regression #1928: 2025-12-30 belongs to ISO week 1 of 2026, all the
    // weeks of 2025 must stay visible.
    vi.setSystemTime(new Date('2025-12-30T12:00:00Z'))
    expect(getWeekRange(2025, 2025)).toEqual(range(1, 52))
    // 2027-01-01 belongs to ISO week 53 of 2026, where the backend files
    // its hours in the 2027 table.
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'))
    expect(getWeekRange(2027, 2027)).toEqual(range(1, 53))
  })

  test('getDayRange', () => {
    // The app reads today in the zone of the profile. At the frozen clock,
    // Kiritimati is already on the 11th, while UTC and the CI zone are on the
    // 10th
    moment.tz.setDefault('Pacific/Kiritimati')
    try {
      expect(getDayRange(2018, 8, 2019, 9)).toEqual(range(1, 31))
      expect(getDayRange(2019, 7, 2019, 9)).toEqual(range(1, 31))
      expect(getDayRange(2019, 9, 2019, 9)).toEqual(range(1, 11))
    } finally {
      moment.tz.setDefault()
    }
  })

  test('getFirstStartDate', () => {
    const items = [
      { startDate: moment('2019-09-01T08:23:12Z') },
      { startDate: moment('2019-08-01T08:23:12Z') },
      { startDate: moment('2019-09-08T08:23:12Z') }
    ]
    expect(getFirstStartDate(items)).toEqual(items[1].startDate)
  })

  test('getLastEndDate', () => {
    const items = [
      { endDate: moment('2019-09-01T08:23:12Z') },
      { endDate: moment('2025-08-01T08:23:12Z') },
      { endDate: moment('2019-09-08T08:23:12Z') }
    ]
    expect(getLastEndDate(items)).toEqual(items[1].endDate)
  })

  test('getStartDateFromString', () => {
    expect(getStartDateFromString('2019-10-01')).toEqual(
      parseSimpleDate('2019-10-01')
    )
    expect(getStartDateFromString()).toEqual(
      parseSimpleDate(formatSimpleDate(moment()))
    )
  })

  test('getEndDateFromString', () => {
    const startDate = parseSimpleDate('2019-10-01')
    expect(getEndDateFromString(startDate, '2019-11-01')).toEqual(
      parseSimpleDate('2019-11-01')
    )
    expect(
      formatSimpleDate(getEndDateFromString(startDate, '2019-01-01'))
    ).toEqual('2019-10-01')
    expect(formatSimpleDate(getEndDateFromString(startDate))).toEqual(
      '2019-10-01'
    )
  })

  test('getDatesFromStartDate', () => {
    const startDate = parseSimpleDate('2019-10-01')
    const farStartDate = parseSimpleDate('2020-10-01')
    const dueDate = parseSimpleDate('2020-01-31')
    expect(getDatesFromStartDate({}, startDate, dueDate, 0)).toEqual({
      start_date: '2019-10-01',
      due_date: '2020-01-31'
    })
    expect(getDatesFromStartDate({}, farStartDate, dueDate, 0)).toEqual({
      start_date: '2020-10-01',
      due_date: '2020-10-01'
    })
    expect(getDatesFromStartDate({}, null, dueDate, 0)).toEqual({
      start_date: null,
      due_date: '2020-01-31'
    })
    expect(getDatesFromStartDate({}, startDate, null, 0)).toEqual({
      start_date: '2019-10-01',
      due_date: null
    })
    expect(getDatesFromStartDate({}, startDate, null, 1)).toEqual({
      start_date: '2019-10-01',
      due_date: '2019-10-01'
    })
    expect(getDatesFromStartDate({}, startDate, null, 7)).toEqual({
      start_date: '2019-10-01', // tuesday
      due_date: '2019-10-09' // a week later + 2 days (weekend)
    })
    const daysOff = [{ date: '2019-10-09' }]
    expect(getDatesFromStartDate({}, startDate, null, 7, daysOff)).toEqual({
      start_date: '2019-10-01', // tuesday
      due_date: '2019-10-10' // a week later + 2 days (weekend) + 1 day off
    })
    // The estimation is in days regardless of the display preference: an
    // hours-displaying organisation must not end up with a null due date
    // (it was serialized as "Invalid date" by callers — issue #1977).
    expect(
      getDatesFromStartDate(
        { format_duration_in_hours: true },
        startDate,
        null,
        7
      )
    ).toEqual({
      start_date: '2019-10-01',
      due_date: '2019-10-09'
    })
    // three days of 7.6 hours
    const threeDays = minutesToDays({ hours_by_day: 7.6 }, 1368)
    expect(getDatesFromStartDate({}, startDate, null, threeDays)).toEqual({
      start_date: '2019-10-01',
      due_date: '2019-10-03'
    })
  })
  test('getDatesFromEndDate', () => {
    const startDate = parseSimpleDate('2019-10-01')
    const farStartDate = parseSimpleDate('2020-10-01')
    const dueDate = parseSimpleDate('2020-01-31')
    expect(getDatesFromEndDate({}, startDate, dueDate, 0)).toEqual({
      start_date: '2019-10-01',
      due_date: '2020-01-31'
    })
    expect(getDatesFromEndDate({}, farStartDate, dueDate, 0)).toEqual({
      start_date: '2020-01-31',
      due_date: '2020-01-31'
    })
    expect(getDatesFromEndDate({}, null, dueDate, 0)).toEqual({
      start_date: null,
      due_date: '2020-01-31'
    })
    expect(getDatesFromEndDate({}, startDate, null, 0)).toEqual({
      start_date: '2019-10-01',
      due_date: null
    })
    expect(getDatesFromEndDate({}, null, dueDate, 1)).toEqual({
      start_date: '2020-01-31',
      due_date: '2020-01-31'
    })
    expect(getDatesFromEndDate({}, null, dueDate, 7)).toEqual({
      start_date: '2020-01-23',
      due_date: '2020-01-31'
    })
    const daysOff = [{ date: '2020-01-23' }]
    expect(getDatesFromEndDate({}, null, dueDate, 7, daysOff)).toEqual({
      start_date: '2020-01-22',
      due_date: '2020-01-31'
    })
  })
  test('getBusinessDays', () => {
    let startDate = parseSimpleDate('2024-06-03') // monday
    expect(getBusinessDays(startDate, startDate)).toEqual(1) // monday
    expect(
      getBusinessDays(startDate, startDate.clone().add(1, 'days'))
    ).toEqual(2) // tuesday
    let daysOff = [{ date: '2024-06-04' }] // monday
    expect(
      getBusinessDays(startDate, startDate.clone().add(2, 'days'), daysOff)
    ).toEqual(2) // wednesday + day off
    startDate = parseSimpleDate('2024-06-01') // saturday
    expect(getBusinessDays(startDate, startDate)).toEqual(0) // saturday
    expect(
      getBusinessDays(startDate, startDate.clone().add(1, 'days'))
    ).toEqual(0) // saturday
    expect(
      getBusinessDays(startDate, startDate.clone().add(2, 'days'))
    ).toEqual(1) // monday
    expect(
      getBusinessDays(startDate, startDate.clone().add(7, 'days'))
    ).toEqual(5) // next saturday + week-end
    daysOff = [{ date: '2024-06-03' }] // monday
    expect(
      getBusinessDays(startDate, startDate.clone().add(7, 'days'), daysOff)
    ).toEqual(4) // next saturday + week-end + day off
  })
  test('addBusinessDays', () => {
    let startDate
    expect(addBusinessDays(startDate, 0)).toBeUndefined() // no start date
    startDate = parseSimpleDate('2019-10-01') // tuesday
    expect(formatSimpleDate(addBusinessDays(startDate, 0))).toEqual(
      '2019-10-01'
    ) // tuesday
    expect(formatSimpleDate(addBusinessDays(startDate, 1))).toEqual(
      '2019-10-02'
    ) // wednesday
    expect(formatSimpleDate(addBusinessDays(startDate, 2))).toEqual(
      '2019-10-03'
    ) // thursday
    expect(formatSimpleDate(addBusinessDays(startDate, 3))).toEqual(
      '2019-10-04'
    ) // friday
    expect(formatSimpleDate(addBusinessDays(startDate, 4))).toEqual(
      '2019-10-07'
    ) // next monday
    let daysOff = [{ date: '2019-10-07' }]
    expect(formatSimpleDate(addBusinessDays(startDate, 4, daysOff))).toEqual(
      '2019-10-08'
    ) // next thuesday
    daysOff = [{ date: '2019-10-07', end_date: '2019-10-08' }]
    expect(formatSimpleDate(addBusinessDays(startDate, 4, daysOff))).toEqual(
      '2019-10-09'
    ) // next friday
    startDate = parseSimpleDate('2019-09-29') // sunday
    expect(formatSimpleDate(addBusinessDays(startDate, 0))).toEqual(
      '2019-09-30'
    ) // monday
    expect(formatSimpleDate(addBusinessDays(startDate, 1))).toEqual(
      '2019-10-01'
    ) // tuesday
    startDate = parseSimpleDate('2019-10-04') // friday
    expect(formatSimpleDate(addBusinessDays(startDate, 1))).toEqual(
      '2019-10-07'
    ) // monday
  })
  test('removeBusinessDays', () => {
    const startDate = parseSimpleDate('2019-10-07')
    expect(formatSimpleDate(removeBusinessDays(startDate, 0))).toEqual(
      '2019-10-07'
    )
    expect(formatSimpleDate(removeBusinessDays(startDate, 1))).toEqual(
      '2019-10-04'
    )
    expect(formatSimpleDate(removeBusinessDays(startDate, 2))).toEqual(
      '2019-10-03'
    )
    expect(formatSimpleDate(removeBusinessDays(startDate, 3))).toEqual(
      '2019-10-02'
    )
    expect(formatSimpleDate(removeBusinessDays(startDate, 4))).toEqual(
      '2019-10-01'
    )
    const daysOff = [{ date: '2019-10-01' }]
    expect(formatSimpleDate(removeBusinessDays(startDate, 4, daysOff))).toEqual(
      '2019-09-30'
    )
  })
  test('daysToMinutes', () => {
    expect(daysToMinutes({ hours_by_day: 8 }, 8)).toEqual(8 * 8 * 60)
    expect(daysToMinutes({ hours_by_day: 7 }, 8)).toEqual(8 * 7 * 60)
    expect(daysToMinutes({ hours_by_day: 7 }, undefined)).toEqual(0)
    expect(daysToMinutes({ hours_by_day: 8 }, 1.5)).toEqual(720)
    expect(daysToMinutes({ hours_by_day: 8 }, 1.01)).toEqual(484)
    // Float products fall just under the whole minute: 3 days of 7.6 hours
    // make 1367.9999999999998 minutes, and 1 / quota gives 3 days as
    // 2.9999999999999996.
    expect(daysToMinutes({ hours_by_day: 7.6 }, 3)).toEqual(1368)
    expect(daysToMinutes({ hours_by_day: 8 }, 2.9999999999999996)).toEqual(
      1440
    )
  })
  test('minutesToDays', () => {
    expect(minutesToDays({ hours_by_day: 8 }, 8 * 8 * 60)).toEqual(8)
    expect(minutesToDays({ hours_by_day: 7 }, 8 * 7 * 60)).toEqual(8)
    expect(minutesToDays({ hours_by_day: 7 }, undefined)).toEqual(0)
    expect(minutesToDays({ hours_by_day: 8 }, 720)).toEqual(1.5)
    expect(minutesToDays({ hours_by_day: 8 }, 500)).toEqual(500 / 60 / 8)
    // Whole days divide with float noise above them, 3.0000000000000004 for
    // 1368 minutes of 7.6 hours, which a day count rounds up a day too far.
    expect(minutesToDays({ hours_by_day: 7.6 }, 1368)).toEqual(3)
    expect(minutesToDays({ hours_by_day: 7.8 }, 6084)).toEqual(13)
  })
  test('hoursToDays', () => {
    expect(hoursToDays({ hours_by_day: 8 }, 16)).toEqual(2)
    expect(hoursToDays({ hours_by_day: 7 }, 21)).toEqual(3)
    expect(hoursToDays({ hours_by_day: 7 }, undefined)).toEqual(0)
  })
  test('hoursToMinutes', () => {
    expect(hoursToMinutes(1.5)).toEqual(90)
    expect(hoursToMinutes(undefined)).toEqual(0)
    // 8.2 hours make 491.99999999999994 minutes in floats, 8.3 hours
    // 498.00000000000006
    expect(hoursToMinutes(8.2)).toEqual(492)
    expect(hoursToMinutes(8.3)).toEqual(498)
    // A fraction of a minute is no float noise
    expect(hoursToMinutes(7.33)).toEqual(7.33 * 60)
  })
  test('durationToMinutes', () => {
    const hoursOrganisation = {
      format_duration_in_hours: true,
      hours_by_day: 7
    }
    expect(durationToMinutes({ hours_by_day: 7 }, 8)).toEqual(8 * 7 * 60)
    expect(durationToMinutes(hoursOrganisation, 8)).toEqual(8 * 60)
    expect(durationToMinutes(hoursOrganisation, 1.5)).toEqual(90)
    expect(durationToMinutes(hoursOrganisation, undefined)).toEqual(0)
    expect(durationToMinutes(hoursOrganisation, 0.34)).toEqual(0.34 * 60)
    // 2.05 hours make 122.99999999999999 minutes in floats
    expect(durationToMinutes(hoursOrganisation, 2.05)).toEqual(123)
  })

  test('formatDuration', () => {
    const organisation = { hours_by_day: 8 }
    const hoursOrganisation = {
      format_duration_in_hours: true,
      hours_by_day: 8
    }

    expect(formatDuration(organisation, 0)).toEqual(0)
    expect(formatDuration(organisation, null)).toEqual(0)

    // toLocale=false returns plain numbers, rounded to 2 decimals.
    expect(formatDuration(organisation, 480, false)).toEqual(1)
    expect(formatDuration(organisation, 100, false)).toEqual(0.21)
    expect(formatDuration(hoursOrganisation, 90, false)).toEqual(1.5)

    // toLocale=true formats through toLocaleString; the decimal separator
    // depends on the environment locale, so only integers are asserted.
    expect(formatDuration(organisation, 480)).toEqual('1')
    expect(formatDuration(organisation, 960)).toEqual('2')
    expect(formatDuration(hoursOrganisation, 120)).toEqual('2')
  })

  test('getDayOffRange', () => {
    expect(getDayOffRange()).toEqual([])
    expect(getDayOffRange([])).toEqual([])

    const singleDay = { id: 'off-1', date: '2023-05-01' }
    expect(getDayOffRange([singleDay])).toEqual([
      { id: 'off-1', date: '2023-05-01' }
    ])

    const multiDay = { id: 'off-2', date: '2023-05-01', end_date: '2023-05-03' }
    expect(getDayOffRange([multiDay])).toEqual([
      { id: 'off-2', date: '2023-05-01', end_date: '2023-05-03' },
      { id: 'off-2', date: '2023-05-02', end_date: '2023-05-03' },
      { id: 'off-2', date: '2023-05-03', end_date: '2023-05-03' }
    ])
  })
})

describe('getDayOffRange across DST changes', () => {
  // Vitest runs the specs in worker threads, where assigning process.env.TZ
  // leaves the timezone unchanged: expand the ranges in a process started in
  // the timezone instead.
  const expandIn = (timeZone, daysOff) => {
    const time = new URL('../../../src/lib/time.js', import.meta.url)
    const script = `
      import { getDayOffRange } from ${JSON.stringify(time.href)}
      console.log(JSON.stringify({
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        dates: getDayOffRange(${JSON.stringify(daysOff)}).map(({ date }) => date)
      }))
    `
    const output = execFileSync(
      process.execPath,
      ['--input-type=module', '--eval', script],
      { encoding: 'utf8', env: { ...process.env, TZ: timeZone } }
    )
    return JSON.parse(output)
  }

  test('keeps every day off in Europe/Budapest', () => {
    // DST starts on 2026-03-29 and ends on 2026-10-25
    const daysOff = [
      { date: '2026-03-27', end_date: '2026-04-02' },
      { date: '2026-10-23', end_date: '2026-10-27' }
    ]
    expect(expandIn('Europe/Budapest', daysOff)).toEqual({
      timeZone: 'Europe/Budapest',
      dates: [
        '2026-03-27',
        '2026-03-28',
        '2026-03-29',
        '2026-03-30',
        '2026-03-31',
        '2026-04-01',
        '2026-04-02',
        '2026-10-23',
        '2026-10-24',
        '2026-10-25',
        '2026-10-26',
        '2026-10-27'
      ]
    })
  })

  test('keeps every day off in America/New_York', () => {
    // DST starts on 2026-03-08 and ends on 2026-11-01
    const daysOff = [
      { date: '2026-03-06', end_date: '2026-03-10' },
      { date: '2026-10-30', end_date: '2026-11-03' }
    ]
    expect(expandIn('America/New_York', daysOff)).toEqual({
      timeZone: 'America/New_York',
      dates: [
        '2026-03-06',
        '2026-03-07',
        '2026-03-08',
        '2026-03-09',
        '2026-03-10',
        '2026-10-30',
        '2026-10-31',
        '2026-11-01',
        '2026-11-02',
        '2026-11-03'
      ]
    })
  })
})

describe('getMonthsBetween', () => {
  it('lists every month the range touches', () => {
    expect(getMonthsBetween('2026-08-20', '2026-10-03')).toEqual([
      { year: 2026, month: 8 },
      { year: 2026, month: 9 },
      { year: 2026, month: 10 }
    ])
  })

  it('crosses the year and accepts moments', () => {
    expect(
      getMonthsBetween(moment('2026-12-31'), moment('2027-01-01'))
    ).toEqual([
      { year: 2026, month: 12 },
      { year: 2027, month: 1 }
    ])
  })

  it('keeps a single month when both dates share it', () => {
    expect(getMonthsBetween('2026-09-01', '2026-09-30')).toEqual([
      { year: 2026, month: 9 }
    ])
  })

  it('returns nothing when the end precedes the start', () => {
    expect(getMonthsBetween('2026-10-01', '2026-09-30')).toEqual([])
  })

  // The team schedule mixes UTC person dates with local moments: a diff in
  // months truncates the offset away and used to drop the last month.
  it('reads each date in its own calendar', () => {
    expect(
      getMonthsBetween(
        moment.utc('2026-09-01'),
        moment.tz('2026-12-09 10:00', 'Europe/Paris')
      ).map(({ month }) => month)
    ).toEqual([9, 10, 11, 12])
    expect(
      getMonthsBetween(
        moment.tz('2026-09-01', 'America/Los_Angeles'),
        moment.utc('2026-12-09')
      ).map(({ month }) => month)
    ).toEqual([9, 10, 11, 12])
  })
})

describe('formatDayOffLabel', () => {
  it('labels a day off with its description and period', () => {
    expect(
      formatDayOffLabel(
        { description: 'Holidays', date: '2026-10-09', end_date: '2026-10-13' },
        'Day off'
      )
    ).toBe('Holidays (2026-10-09 - 2026-10-13)')
  })

  it('falls back to the default text and a single date', () => {
    expect(
      formatDayOffLabel(
        { date: '2026-10-09', end_date: '2026-10-09' },
        'Day off'
      )
    ).toBe('Day off (2026-10-09)')
    expect(formatDayOffLabel({ date: '2026-10-09' }, 'Day off')).toBe(
      'Day off (2026-10-09)'
    )
  })

  it('writes the period in the date format of the user', () => {
    expect(
      formatDayOffLabel(
        { description: 'Holidays', date: '2026-10-09', end_date: '2026-10-13' },
        'Day off',
        'DD/MM/YYYY'
      )
    ).toBe('Holidays (09/10/2026 - 13/10/2026)')
    expect(
      formatDayOffLabel({ date: '2026-10-09' }, 'Day off', 'MM/DD/YYYY')
    ).toBe('Day off (10/09/2026)')
  })
})

describe('edits of the planning of a task', () => {
  const organisation = { hours_by_day: 8 }
  // three days of work, from a Monday to the Wednesday
  const task = {
    estimation: 3 * 8 * 60,
    start_date: '2026-01-12T00:00:00',
    due_date: '2026-01-14T00:00:00'
  }

  test('a new start date moves the due date after the estimation', () => {
    expect(
      getTaskStartDateEdit(organisation, task, new Date(2026, 0, 15))
    ).toEqual({ start_date: '2026-01-15', due_date: '2026-01-19' })
  })

  test('a new due date moves the start date before the estimation', () => {
    expect(
      getTaskDueDateEdit(organisation, task, new Date(2026, 0, 16))
    ).toEqual({ start_date: '2026-01-14', due_date: '2026-01-16' })
  })

  test('a task without estimation keeps its other date', () => {
    const open = { ...task, estimation: 0 }
    expect(
      getTaskStartDateEdit(organisation, open, new Date(2026, 0, 13))
    ).toEqual({ start_date: '2026-01-13', due_date: '2026-01-14' })
    expect(
      getTaskDueDateEdit(organisation, open, new Date(2026, 0, 20))
    ).toEqual({ start_date: '2026-01-12', due_date: '2026-01-20' })
  })

  test('a date the task already has changes nothing', () => {
    expect(
      getTaskStartDateEdit(organisation, task, new Date(2026, 0, 12))
    ).toBeNull()
    expect(
      getTaskDueDateEdit(organisation, task, new Date(2026, 0, 14))
    ).toBeNull()
  })

  test('a date emptied leaves the other one', () => {
    expect(getTaskStartDateEdit(organisation, task, null)).toEqual({
      start_date: null,
      due_date: task.due_date
    })
    expect(getTaskDueDateEdit(organisation, task, null)).toEqual({
      start_date: task.start_date,
      due_date: null
    })
  })

  test('a new estimation moves the due date of a started task', () => {
    expect(getTaskEstimationEdit(organisation, task, 5 * 8 * 60)).toEqual({
      estimation: 5 * 8 * 60,
      start_date: '2026-01-12',
      due_date: '2026-01-16'
    })
  })

  test('a new estimation alone on a task without start date', () => {
    expect(
      getTaskEstimationEdit(organisation, { ...task, start_date: null }, 480)
    ).toEqual({ estimation: 480 })
  })
})

describe('working days of the studio', () => {
  // A studio that works from Sunday to Thursday
  const sundayToThursday = [1, 1, 1, 1, 0, 0, 1]
  const day = date => parseSimpleDate(date)
  const format = date => formatSimpleDate(date)

  afterEach(() => {
    setWorkingDays(DEFAULT_WORKING_DAYS)
  })

  it('works from Monday to Friday by default', () => {
    expect(getWorkingDays()).toEqual([1, 1, 1, 1, 1, 0, 0])
    expect(isWorkingDay(day('2024-01-12'))).toBe(true) // friday
    expect(isWorkingDay(day('2024-01-13'))).toBe(false) // saturday
    expect(isWorkingDay(day('2024-01-14'))).toBe(false) // sunday
  })

  it('counts the business days over the week of the studio', () => {
    setWorkingDays(sundayToThursday)
    expect(isWorkingDay(day('2024-01-12'))).toBe(false) // friday
    expect(isWorkingDay(day('2024-01-14'))).toBe(true) // sunday
    expect(getBusinessDays(day('2024-01-08'), day('2024-01-14'))).toEqual(5)
    expect(format(addBusinessDays(day('2024-01-11'), 1))).toEqual(
      '2024-01-14'
    ) // thursday + 1 = sunday
    expect(format(removeBusinessDays(day('2024-01-14'), 1))).toEqual(
      '2024-01-11'
    ) // sunday - 1 = thursday
    expect(getDatesFromStartDate({}, day('2024-01-11'), null, 2)).toEqual({
      start_date: '2024-01-11',
      due_date: '2024-01-14'
    })
    expect(getDatesFromEndDate({}, null, day('2024-01-14'), 2)).toEqual({
      start_date: '2024-01-11',
      due_date: '2024-01-14'
    })
  })

  it('gives the first working day after a date', () => {
    expect(format(getNextWorkingDay(day('2024-01-11')))).toEqual('2024-01-12')
    expect(format(getNextWorkingDay(day('2024-01-12')))).toEqual('2024-01-15')
    expect(format(getNextWorkingDay(day('2024-01-13')))).toEqual('2024-01-15')
    setWorkingDays(sundayToThursday)
    expect(format(getNextWorkingDay(day('2024-01-11')))).toEqual('2024-01-14')
  })

  it('returns an invalid date for an invalid date', () => {
    const invalid = parseDate(null)
    expect(addBusinessDays(invalid, 1).isValid()).toBe(false)
    expect(removeBusinessDays(invalid, 1).isValid()).toBe(false)
    expect(getNextWorkingDay(invalid).isValid()).toBe(false)
  })

  it('numbers the days off from Sunday, as Date.getDay() does', () => {
    expect(getWeekDaysOff()).toEqual([6, 0])
    setWorkingDays(sundayToThursday)
    expect(getWeekDaysOff()).toEqual([5, 6])
    setWorkingDays([1, 1, 1, 1, 1, 0.5, 0])
    expect(getWeekDaysOff()).toEqual([0])
    setWorkingDays([1, 1, 1, 1, 1, 1, 1])
    expect(getWeekDaysOff()).toEqual([])
  })

  it('keeps a copy of the week it is given', () => {
    const week = [...sundayToThursday]
    setWorkingDays(week)
    week[0] = 0
    expect(getWorkingDays()).toEqual(sundayToThursday)
  })

  it('falls back on Monday to Friday for a week that is not valid', () => {
    ;[
      undefined,
      null,
      [1, 1, 1, 1, 1, 0],
      [0, 0, 0, 0, 0, 0, 0],
      [1, 1, 1, 1, 1, 2, 0],
      ['1', '1', '1', '1', '1', '0', '0']
    ].forEach(week => {
      setWorkingDays(sundayToThursday)
      setWorkingDays(week)
      expect(getWorkingDays()).toEqual([1, 1, 1, 1, 1, 0, 0])
    })
  })

  it('refreshes the computed values that count business days', () => {
    const scope = effectScope()
    scope.run(() => {
      const nbDays = computed(() =>
        getBusinessDays(day('2024-01-08'), day('2024-01-14'))
      )
      expect(nbDays.value).toEqual(5)
      setWorkingDays([1, 1, 1, 1, 1, 1, 0])
      expect(nbDays.value).toEqual(6)
    })
    scope.stop()
  })

  // The organisation updates for other fields too, a logo upload for one
  it('leaves the computed values alone when the week stays the same', () => {
    const scope = effectScope()
    scope.run(() => {
      let nbRuns = 0
      const week = computed(() => {
        nbRuns++
        return getWorkingDays()
      })
      expect(week.value).toEqual(DEFAULT_WORKING_DAYS)
      setWorkingDays([1, 1, 1, 1, 1, 0, 0])
      setWorkingDays(null)
      expect(week.value).toEqual(DEFAULT_WORKING_DAYS)
      expect(nbRuns).toEqual(1)
      setWorkingDays(sundayToThursday)
      expect(week.value).toEqual(sundayToThursday)
      expect(nbRuns).toEqual(2)
    })
    scope.stop()
  })
})

describe('closures', () => {
  const day = date => parseSimpleDate(date)
  const format = date => formatSimpleDate(date)
  const christmas = {
    id: 'closure-1',
    date: '2024-12-25',
    end_date: '2024-12-25',
    description: 'Christmas'
  }
  // From Monday 2024-08-05 to Friday 2024-08-23
  const summer = {
    id: 'closure-2',
    date: '2024-08-05',
    end_date: '2024-08-23',
    description: 'Summer closure'
  }
  const assumption = {
    id: 'closure-3',
    date: '2024-08-15',
    end_date: '2024-08-15',
    description: 'Assumption'
  }

  afterEach(() => {
    setClosures([])
    setWorkingDays(DEFAULT_WORKING_DAYS)
  })

  it('makes a closure day a day off', () => {
    expect(isWorkingDay(day('2024-12-25'))).toBe(true)
    setClosures([christmas])
    expect(isWorkingDay(day('2024-12-24'))).toBe(true)
    expect(isWorkingDay(day('2024-12-25'))).toBe(false)
    expect(isWorkingDay(day('2024-12-26'))).toBe(true)
    setClosures([])
    expect(isWorkingDay(day('2024-12-25'))).toBe(true)
  })

  it('skips the closures in the business day helpers', () => {
    setClosures([christmas])
    expect(getBusinessDays(day('2024-12-23'), day('2024-12-27'))).toEqual(4)
    expect(format(addBusinessDays(day('2024-12-24'), 1))).toEqual(
      '2024-12-26'
    )
    expect(format(removeBusinessDays(day('2024-12-26'), 1))).toEqual(
      '2024-12-24'
    )
    expect(format(getNextWorkingDay(day('2024-12-24')))).toEqual(
      '2024-12-26'
    )
    expect(getDatesFromStartDate({}, day('2024-12-24'), null, 2)).toEqual({
      start_date: '2024-12-24',
      due_date: '2024-12-26'
    })
  })

  it('counts a closure day once in a leave that covers it', () => {
    setClosures([christmas])
    const leave = { date: '2024-12-23', end_date: '2024-12-27' }
    expect(
      getBusinessDays(day('2024-12-23'), day('2024-12-27'), [leave])
    ).toEqual(0)
    expect(getBusinessDays(day('2024-12-23'), day('2024-12-27'))).toEqual(4)
  })

  it('closes every day of a range', () => {
    setClosures([summer])
    // 22 working days in August 2024, 15 of them closed
    expect(getBusinessDays(day('2024-08-01'), day('2024-08-31'))).toEqual(7)
    expect(format(addBusinessDays(day('2024-08-02'), 1))).toEqual(
      '2024-08-26'
    )
  })

  it('gives the closure of a day, the first one when they overlap', () => {
    setClosures([assumption, summer])
    expect(getClosure(day('2024-08-04'))).toBeUndefined()
    expect(getClosure(day('2024-08-05'))).toEqual(summer)
    expect(getClosure(day('2024-08-15'))).toEqual(summer)
    expect(getClosure(day('2024-08-24'))).toBeUndefined()
    expect(getClosures()).toEqual([summer, assumption])
  })

  // A public holiday in a longer closure keeps its own name
  it('gives every closure of a day, in the order of the list', () => {
    setClosures([assumption, summer])
    expect(getClosuresOfDay(day('2024-08-15'))).toEqual([summer, assumption])
    expect(getClosuresOfDay(day('2024-08-14'))).toEqual([summer])
    expect(getClosuresOfDay(day('2024-08-24'))).toEqual([])
    setClosures([])
    expect(getClosuresOfDay(day('2024-08-15'))).toEqual([])
  })

  it('finds the closure of a day written as YYYY-MM-DD', () => {
    setClosures([christmas, assumption])
    expect(getClosure('2024-12-25')).toEqual(christmas)
    expect(getClosure('2024-12-24')).toBeUndefined()
    expect(getClosuresOfDay('2024-08-15')).toEqual([assumption])
    expect(getClosuresOfDay('2024-08-16')).toEqual([])
  })

  it('keeps the closure of a day off of the week', () => {
    const saturday = { ...christmas, date: '2024-12-28', end_date: '2024-12-28' }
    setClosures([saturday])
    expect(getClosure(day('2024-12-28'))).toEqual(saturday)
    expect(isWorkingDay(day('2024-12-28'))).toBe(false)
  })

  it('tells the working days of the week apart from the closures', () => {
    setClosures([christmas])
    expect(isWeekWorkingDay(day('2024-12-25'))).toBe(true)
    expect(isWeekWorkingDay(day('2024-12-28'))).toBe(false)
    setWorkingDays([1, 1, 1, 1, 1, 1, 0])
    expect(isWeekWorkingDay(day('2024-12-28'))).toBe(true)
  })

  // What a closure of these days takes off the studio week
  it('counts the working days of the week, closures included', () => {
    setClosures([summer])
    expect(countWeekWorkingDays(day('2024-08-05'), day('2024-08-23'))).toBe(15)
    expect(countWeekWorkingDays(day('2024-08-03'), day('2024-08-04'))).toBe(0)
    setWorkingDays([1, 1, 1, 1, 1, 1, 0])
    expect(countWeekWorkingDays(day('2024-08-03'), day('2024-08-04'))).toBe(1)
  })

  it('has no closure for a list that is not valid', () => {
    ;[undefined, null, {}, 'christmas', [null, { description: 'No date' }]].forEach(
      closures => {
        setClosures([christmas])
        setClosures(closures)
        expect(getClosures()).toEqual([])
        expect(isWorkingDay(day('2024-12-25'))).toBe(true)
      }
    )
  })

  // A closure deleted, then created again with the same dates
  it('keeps the closures of the last list given', () => {
    setClosures([christmas])
    setClosures([{ ...christmas, id: 'closure-4' }])
    expect(getClosures()[0].id).toEqual('closure-4')
    expect(getClosure(day('2024-12-25')).id).toEqual('closure-4')
  })

  it('refreshes the computed values that count business days', () => {
    const scope = effectScope()
    scope.run(() => {
      const nbDays = computed(() =>
        getBusinessDays(day('2024-12-23'), day('2024-12-27'))
      )
      expect(nbDays.value).toEqual(5)
      setClosures([christmas])
      expect(nbDays.value).toEqual(4)
      setClosures([])
      expect(nbDays.value).toEqual(5)
    })
    scope.stop()
  })

  // The order of the context of Zou: a list read from another route keeps
  // the closure of each day
  it('orders the closures of a day by end date, then by id', () => {
    const long = { id: 'closure-5', date: '2024-08-05', end_date: '2024-08-23' }
    const short = { id: 'closure-6', date: '2024-08-05', end_date: '2024-08-05' }
    const twin = { ...short, id: 'closure-4' }
    setClosures([long, short, twin])
    expect(getClosures().map(({ id }) => id)).toEqual([
      'closure-4',
      'closure-6',
      'closure-5'
    ])
    expect(getClosure(day('2024-08-05')).id).toBe('closure-4')
  })

  // Every user reloads the list when an admin changes it, the admin too
  it('leaves the computed values alone when the closures stay the same', () => {
    const scope = effectScope()
    scope.run(() => {
      let nbRuns = 0
      const closures = computed(() => {
        nbRuns++
        return getClosures()
      })
      setClosures([summer, christmas])
      expect(closures.value).toEqual([summer, christmas])
      expect(nbRuns).toEqual(1)
      setClosures([{ ...christmas }, { ...summer }])
      expect(closures.value).toEqual([summer, christmas])
      expect(nbRuns).toEqual(1)
      setClosures([summer, { ...christmas, description: 'Noël' }])
      expect(closures.value[1].description).toEqual('Noël')
      expect(nbRuns).toEqual(2)
    })
    scope.stop()
  })
})
