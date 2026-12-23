import { shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { vi } from 'vitest'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import { localeCode } from '@/lib/lang'
import { DEFAULT_WORKING_DAYS, setWorkingDays } from '@/lib/time'

import PeopleTimesheetList from '@/components/lists/PeopleTimesheetList.vue'

// @/lib/lang builds the app i18n with the real createI18n
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

vi.mock('vue-router', async importOriginal => ({
  ...(await importOriginal()),
  useRoute: () => ({ params: {}, query: {}, fullPath: '/' })
}))

const months = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec'
]

const mountList = (props, dayOffMap = {}) =>
  shallowMount(PeopleTimesheetList, {
    global: {
      plugins: [
        createStore({
          getters: {
            dateFormat: () => 'YYYY-MM-DD',
            dayOffMap: () => dayOffMap,
            firstTimesheetYear: () => 2020,
            organisation: () => ({ hours_by_day: 8 }),
            use12HourClock: () => false
          }
        })
      ],
      stubs: { EmptySection: false, RouterLink: true }
    },
    props: {
      people: [{ id: 'person-1', name: 'John Doe' }],
      timesheet: { 3: { 'person-1': 120 } },
      ...props
    }
  })

const range = (first, last) =>
  Array.from({ length: last - first + 1 }, (_, index) => String(first + index))

describe('lists/PeopleTimesheetList', () => {
  // every level is mounted: a helper dropped from a branch of the template
  // by a refactor throws at render in that branch only. A past year spans
  // all its columns whatever today is, the year level alone runs up to
  // today; the page always passes a month, which the day range needs
  test.each([
    ['year', range(2020, new Date().getFullYear())],
    ['month', months],
    ['week', range(1, 52)],
    ['day', range(1, 31)]
  ])(
    'the %s level names its columns and mobile card chips',
    (detailLevel, labels) => {
      const wrapper = mountList({ detailLevel, year: 2025, month: 1 })

      const headers = wrapper.findAll('thead th.time, thead th.daytime')
      expect(headers).toHaveLength(labels.length)
      headers.forEach((th, index) => expect(th.text()).toContain(labels[index]))
      expect(
        wrapper
          .findAll('td.time, td.daytime')
          .map(td => td.attributes('data-label'))
      ).toEqual(labels)
    }
  )

  // The app sets the zone of the profile after it loads the timesheet
  // helpers: 20:00 UTC on 14 March 2025 is already the 15th at Kiritimati
  test('marks today in the zone of the profile, in its month only', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2025-03-14T20:00:00Z'))
    moment.tz.setDefault('Pacific/Kiritimati')
    try {
      const wrapper = mountList({ detailLevel: 'day', year: 2025, month: 3 })

      expect(wrapper.findAll('thead th.daytime')).toHaveLength(15)
      expect(wrapper.findAll('thead th.today').map(th => th.text())).toEqual([
        '15'
      ])
      expect(
        wrapper.findAll('td.today').map(td => td.attributes('data-label'))
      ).toEqual(['15'])

      await wrapper.setProps({ month: 2 })
      expect(wrapper.findAll('thead th.daytime')).toHaveLength(28)
      expect(wrapper.find('.today').exists()).toBe(false)
    } finally {
      vi.useRealTimers()
      moment.tz.setDefault()
    }
  })

  test('keeps the mark of today on its last column past midnight', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2025, 2, 14, 23, 50))
    try {
      const wrapper = mountList({ detailLevel: 'day', year: 2025, month: 3 })

      vi.setSystemTime(new Date(2025, 2, 15, 0, 10))
      await wrapper.setProps({ timesheet: { 3: { 'person-1': 240 } } })
      expect(wrapper.find('td[data-label="3"]').text()).toBe('4')
      expect(wrapper.findAll('thead th.daytime')).toHaveLength(14)
      expect(
        wrapper.findAll('.today').map(cell => cell.text())
      ).toEqual(['14', '-'])
    } finally {
      vi.useRealTimers()
    }
  })

  // the shared card of chips: the name heads it, the total closes it
  test('marks the head and the foot of each card of chips', () => {
    const wrapper = mountList({ detailLevel: 'month', year: 2025, month: 1 })

    expect(wrapper.find('table').classes()).toContain('datatable--chips')
    const rows = wrapper.findAll('tbody tr.datatable-row')
    expect(rows.length).toBeGreaterThan(1)
    rows.forEach(row => {
      expect(row.find('th').classes()).toContain('card-head')
      expect(row.find('td.total').classes()).toContain('card-foot')
    })
  })

  // the sheet fills the panel: its empty message shows on it, not under it
  test('tells an empty list on its sheet', () => {
    const period = { detailLevel: 'month', year: 2025, month: 1 }
    const wrapper = mountList({ ...period, people: [], timesheet: {} })

    expect(wrapper.find('.datatable-wrapper .empty').text()).toBe(
      'timesheets.empty'
    )
    expect(mountList(period).find('.empty').exists()).toBe(false)
  })

  // the totals open the grid, next to the names, so that they stay in view
  // while the periods scroll
  // The sheet takes the height of its panel: a skeleton next to it showed
  // under an empty frame.
  test('loads on its sheet', () => {
    const wrapper = mountList({
      detailLevel: 'month',
      year: 2025,
      month: 1,
      isLoading: true
    })

    expect(wrapper.find('.datatable-wrapper table-info-stub').exists()).toBe(
      true
    )
  })

  test('the totals lead the rows and the columns', () => {
    const wrapper = mountList({ detailLevel: 'month', year: 2025, month: 1 })

    const headers = wrapper.findAll('thead th').map(th => th.classes())
    expect(headers[0]).toContain('name')
    expect(headers[1]).toContain('total')

    const rows = wrapper.findAll('tbody tr')
    expect(rows[0].classes()).toContain('total-row')
    expect(rows[0].findAll('th, td')[1].classes()).toContain('total')
    expect(rows[0].findAll('th, td')[1].text()).toBe('2')

    const personCells = rows[1].findAll('th, td')
    expect(personCells[1].classes()).toContain('total')
    expect(personCells[1].text()).toBe('2')
  })

  describe('first day of a week', () => {
    afterEach(() => {
      localeCode.value = 'en'
    })

    it.each([
      ['en', ['Dec 30', 'Jan 6']],
      ['fr', ['30 déc.', '6 janv.']],
      ['ja', ['12月30日', '1月6日']]
    ])('writes the day and the month in the %s order', (locale, days) => {
      localeCode.value = locale
      const wrapper = mountList({ detailLevel: 'week', year: 2025, month: 1 })

      const starts = wrapper.findAll('thead .week-start').map(day => day.text())
      expect(starts.slice(0, 2)).toEqual(days)
    })

    it('follows a change of language on a mounted list', async () => {
      const wrapper = mountList({ detailLevel: 'week', year: 2025, month: 1 })
      localeCode.value = 'fr'
      await nextTick()

      const starts = wrapper.findAll('thead .week-start').map(day => day.text())
      expect(starts.slice(0, 2)).toEqual(['30 déc.', '6 janv.'])
    })
  })

  // Zou files Friday 1 January 2027 in week 53 of 2027, a year of 52 weeks: it
  // belongs to the last week of 2026
  test('shows the week of 1 January when it opened the year before', () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-01-01T12:00:00Z'))
    try {
      const wrapper = mountList({
        detailLevel: 'week',
        timesheet: { 53: { 'person-1': 120 } },
        year: 2027,
        month: 1
      })

      const headers = wrapper.findAll('thead th.daytime')
      expect(headers).toHaveLength(53)
      expect(headers[0].find('.week-start').text()).toBe('Jan 4')
      expect(headers[52].find('.week-start').text()).toBe('Dec 28')
      expect(headers[52].attributes('title')).toBe('2026-12-28 - 2027-01-03')
      expect(headers[52].classes()).toContain('today')
    } finally {
      vi.useRealTimers()
    }
  })

  // The studio works from Sunday to Thursday: Friday 3 January 2025 is a day
  // off of its week, where no hour is expected
  describe('days off of the studio week', () => {
    afterEach(() => {
      setWorkingDays(DEFAULT_WORKING_DAYS)
    })

    test('gray their columns and expect no hours on them', () => {
      setWorkingDays([1, 1, 1, 1, 0, 0, 1])
      const wrapper = mountList({ detailLevel: 'day', year: 2025, month: 1 })

      const cells = wrapper.findAll('tbody tr')[1].findAll('td.daytime')
      expect(
        cells
          .filter(cell => cell.classes('weekend'))
          .map(cell => cell.attributes('data-label'))
      ).toEqual(['3', '4', '10', '11', '17', '18', '24', '25', '31'])
      const friday = cells.find(cell => cell.attributes('data-label') === '3')
      expect(friday.find('.duration').classes()).toContain('warning')
    })

    // A person day off on a day off of the studio frees no expected hour:
    // in March 2025, the 7th is a Friday and the 9th a Sunday
    test('lower the expected hours for a person day off on a working day only', () => {
      setWorkingDays([1, 1, 1, 1, 0, 0, 1])
      const getTitle = daysOff =>
        mountList(
          { detailLevel: 'month', year: 2025, month: 1 },
          { 'person-1': daysOff }
        )
          .findAll('tbody tr')[1]
          .find('.duration')
          .attributes('title')

      const title = getTitle({})
      expect(getTitle({ '2025-03-07': true })).toEqual(title)
      expect(getTitle({ '2025-03-09': true })).not.toEqual(title)
    })
  })
})
