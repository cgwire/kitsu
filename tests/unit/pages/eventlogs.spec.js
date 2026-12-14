import { shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { createStore } from 'vuex'

import EventLogs from '@/components/pages/logs/EventLogs.vue'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

const routing = vi.hoisted(() => ({ query: {}, push: vi.fn() }))
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: routing.query }),
  useRouter: () => ({ push: routing.push })
}))

let store = null

const mountPage = (query = {}, timezone = 'UTC') => {
  routing.query = query
  routing.push.mockClear()
  moment.tz.setDefault(timezone)
  store = createStore({
    getters: {
      dateFormat: () => 'YYYY-MM-DD',
      eventLogsSearchFilterGroups: () => [],
      eventLogsSearchQueries: () => [],
      people: () => [],
      personMap: () => new Map(),
      productionMap: () => new Map(),
      productions: () => [],
      use12HourClock: () => false,
      user: () => ({ timezone })
    }
  })
  store.dispatch = vi.fn(() => Promise.resolve([]))
  return shallowMount(EventLogs, {
    global: { plugins: [store], stubs: { PanelLayout: false } },
    slots: { default: '<nav class="my-tabs" />' }
  })
}

describe('pages/logs/EventLogs', () => {
  const findToggle = wrapper => wrapper.findComponent({ name: 'FiltersToggle' })

  afterEach(() => {
    moment.tz.setDefault()
  })

  test('marks the export button for the read-only phone layout', () => {
    const wrapper = mountPage()
    const exportButton = wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.props('icon') === 'download')
    expect(exportButton.classes()).toContain('export-button')
  })

  describe('panel layout', () => {
    test('shows the tabs of the page above its panels', () => {
      const wrapper = mountPage()
      const filters = wrapper.find('.filters-panel')

      expect(wrapper.find('.page-tabs .my-tabs').exists()).toBe(true)
      expect(filters.find('.my-tabs').exists()).toBe(false)
      expect(filters.findComponent({ name: 'DateField' }).exists()).toBe(true)
    })

    test('saves the filters of the URL, whatever the tab', () => {
      const wrapper = mountPage()

      expect(
        wrapper
          .find('.list-panel')
          .findComponent({ name: 'SearchQueryList' })
          .props()
      ).toMatchObject({
        keptQueryKeys: ['tab'],
        type: 'eventLogs',
        withRouteQuery: true
      })
    })

    test('folds the objects, the actions and the files in a second row', () => {
      const wrapper = mountPage()
      const secondRow = wrapper.find('.filters.collapsible')

      expect(
        secondRow.findAllComponents({ name: 'MultiselectField' })
      ).toHaveLength(2)
      expect(secondRow.findComponent({ name: 'Checkbox' }).exists()).toBe(true)
    })

    test('counts the folded filters that are set', () => {
      const wrapper = mountPage({ objects: ['task'], only_files: 'true' })

      expect(findToggle(wrapper).props()).toMatchObject({
        count: 2,
        resettable: true
      })
    })

    // a phone folds the users and the production too
    test('counts the filters a phone folds on its toggle', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const wrapper = mountPage({
        objects: ['task'],
        person_ids: ['person-1'],
        project_id: 'production-1'
      })

      expect(findToggle(wrapper).props('count')).toBe(3)
      vi.unstubAllGlobals()
    })

    // a tablet takes the header of a phone
    test('counts the filters a tablet folds on its toggle', () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(query => ({
          matches: query === '(max-width: 1024px)',
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const wrapper = mountPage({
        objects: ['task'],
        person_ids: ['person-1'],
        project_id: 'production-1'
      })

      expect(findToggle(wrapper).props('count')).toBe(3)
      vi.unstubAllGlobals()
    })

    test('offers no reset without a filter', () => {
      const wrapper = mountPage({ tab: 'events' })

      expect(findToggle(wrapper).props()).toMatchObject({
        count: 0,
        resettable: false
      })
    })

    test('clears the filters and keeps the tab', async () => {
      const wrapper = mountPage({ tab: 'events', project_id: 'production-1' })

      await findToggle(wrapper).vm.$emit('reset')

      expect(routing.push).toHaveBeenCalledWith({ query: { tab: 'events' } })
    })
  })

  // The URL holds the days of the range. The field holds each one at UTC
  // midnight, and the events start at midnight on the first day and end at
  // midnight after the last one, in the time zone of the user profile: the
  // default zone of moment in the app.
  describe('date range', () => {
    const range = { after: '2026-12-02', before: '2026-12-05' }
    const dateField = wrapper => wrapper.findComponent({ name: 'DateField' })
    const utcDay = day => new Date(`${day}T00:00:00Z`)
    const eventQuery = () =>
      store.dispatch.mock.calls.find(([action]) => action === 'loadEvents')[1]

    afterEach(() => {
      vi.useRealTimers()
    })

    test('shows the days of the URL', () => {
      const wrapper = mountPage(range, 'America/Los_Angeles')

      expect(dateField(wrapper).props()).toMatchObject({
        modelValue: [utcDay('2026-12-02'), utcDay('2026-12-05')],
        utc: true
      })
    })

    test.each([
      {
        days: 'these days in the zone of the profile',
        timezone: 'America/Los_Angeles',
        query: range,
        after: '2026-12-02T08:00:00',
        before: '2026-12-06T08:00:00'
      },
      {
        days: 'these days in a profile zone east of UTC',
        timezone: 'Asia/Kolkata',
        query: range,
        after: '2026-12-01T18:30:00',
        before: '2026-12-05T18:30:00'
      },
      {
        days: 'a single day',
        timezone: 'America/Los_Angeles',
        query: { after: '2026-12-03', before: '2026-12-03' },
        after: '2026-12-03T08:00:00',
        before: '2026-12-04T08:00:00'
      },
      {
        // daylight saving time ends on 1 November 2026 in Los Angeles: the
        // last day lasts 25 hours
        days: 'days across a change of clock time',
        timezone: 'America/Los_Angeles',
        query: { after: '2026-10-30', before: '2026-11-01' },
        after: '2026-10-30T07:00:00',
        before: '2026-11-02T08:00:00'
      }
    ])('asks for the events of $days', ({ timezone, query, after, before }) => {
      mountPage(query, timezone)

      expect(eventQuery()).toMatchObject({ after, before })
    })

    test('shows the events of today in the zone of the profile by default', () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      // 9 pm on 14 December in Los Angeles
      vi.setSystemTime(new Date('2026-12-15T05:00:00Z'))
      const wrapper = mountPage({}, 'America/Los_Angeles')

      expect(dateField(wrapper).props()).toMatchObject({
        maxDate: utcDay('2026-12-14'),
        modelValue: [utcDay('2026-12-14'), utcDay('2026-12-14')]
      })
      expect(eventQuery()).toMatchObject({
        after: '2026-12-14T08:00:00',
        before: '2026-12-15T08:00:00'
      })
    })

    test('ends today, in the zone of the profile, a range of the URL with no last day', () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      // 9 pm on 14 December in Los Angeles
      vi.setSystemTime(new Date('2026-12-15T05:00:00Z'))
      const wrapper = mountPage({ after: '2026-12-10' }, 'America/Los_Angeles')

      expect(dateField(wrapper).props('modelValue')).toEqual([
        utcDay('2026-12-10'),
        utcDay('2026-12-14')
      ])
      expect(eventQuery()).toMatchObject({
        after: '2026-12-10T08:00:00',
        before: '2026-12-15T08:00:00'
      })
    })

    test('leaves out a range of the URL it cannot read', () => {
      const wrapper = mountPage({ after: 'soon', before: 'later' })

      expect(dateField(wrapper).props('modelValue')).toBeNull()
      expect(eventQuery()).not.toHaveProperty('after')
    })

    test('writes the picked days in the URL', async () => {
      const wrapper = mountPage({ tab: 'events' }, 'America/Los_Angeles')

      await dateField(wrapper).vm.$emit('change', [
        utcDay('2026-12-02'),
        utcDay('2026-12-05')
      ])

      expect(routing.push).toHaveBeenCalledWith({
        query: { tab: 'events', ...range }
      })
    })
  })

  describe('phone header', () => {
    test('keeps the date range out of the fold', () => {
      const wrapper = mountPage()
      // the fold of the layout, on phones and tablets
      const panel = wrapper.find('.filters-panel')
      expect(panel.classes()).toContain('phone-fold')
      expect(panel.classes()).toContain('tablet-fold')
      expect(wrapper.findComponent({ name: 'DateField' }).classes()).toContain(
        'phone-lead'
      )
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      // with the reload and the export beside it
      expect(panel.findAll('.phone-keep')).toHaveLength(2)
    })

    test('folds the other filters behind the toggle', async () => {
      const wrapper = mountPage()
      const panel = wrapper.find('.filters-panel')
      expect(panel.classes()).not.toContain('phone-unfolded')
      // its own toggle, which also clears the filters: not the layout one
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      // a desktop folds the second row only
      expect(wrapper.classes()).toContain('collapsed')

      await findToggle(wrapper).vm.$emit('update:modelValue', true)
      expect(panel.classes()).toContain('phone-unfolded')
      expect(wrapper.classes()).not.toContain('collapsed')
    })
  })
})
