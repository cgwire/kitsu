import { flushPromises, shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { createStore } from 'vuex'

import LoginLogs from '@/components/pages/logs/LoginLogs.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'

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

const person = { id: 'person-1', email: 'jane@studio.com', full_name: 'Jane' }

const logs = [
  {
    id: 'log-1',
    created_at: '2026-10-16T10:00:00',
    ip_address: '10.0.0.1',
    origin: 'web',
    person_id: person.id
  },
  {
    id: 'log-2',
    created_at: '2026-10-16T09:00:00',
    ip_address: null,
    origin: null,
    person_id: 'unknown'
  }
]

let store = null

const mountPage = async (result = logs, query = {}, timezone = 'UTC') => {
  routing.query = query
  routing.push.mockClear()
  moment.tz.setDefault(timezone)
  store = createStore({
    getters: {
      dateFormat: () => 'YYYY-MM-DD',
      loginLogsSearchFilterGroups: () => [],
      loginLogsSearchQueries: () => [],
      people: () => [person],
      personMap: () => new Map([[person.id, person]]),
      use12HourClock: () => false,
      user: () => ({ timezone })
    }
  })
  store.dispatch = vi.fn(() => Promise.resolve(result))
  const wrapper = shallowMount(LoginLogs, {
    global: { plugins: [store], stubs: { PanelLayout: false } },
    slots: { default: '<nav class="my-tabs" />' }
  })
  await flushPromises()
  return wrapper
}

describe('pages/logs/LoginLogs', () => {
  afterEach(() => {
    moment.tz.setDefault()
  })

  describe('panel layout', () => {
    const resetButton = wrapper =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.props('icon') === 'remove')

    test('shows the tabs of the page above its panels', async () => {
      const wrapper = await mountPage()
      const filters = wrapper.find('.filters-panel')

      expect(wrapper.find('.page-tabs .my-tabs').exists()).toBe(true)
      expect(filters.find('.my-tabs').exists()).toBe(false)
      expect(filters.findComponent({ name: 'DateField' }).exists()).toBe(true)
      expect(wrapper.find('.list-panel table').exists()).toBe(true)
    })

    test('saves the filters of the URL, whatever the tab', async () => {
      const wrapper = await mountPage()

      expect(
        wrapper
          .find('.list-panel')
          .findComponent({ name: 'SearchQueryList' })
          .props()
      ).toMatchObject({
        keptQueryKeys: ['tab'],
        type: 'loginLogs',
        withRouteQuery: true
      })
    })

    test('offers no reset without a filter', async () => {
      const wrapper = await mountPage(logs, { tab: 'logins' })

      expect(resetButton(wrapper)).toBeUndefined()
    })

    test('clears the filters and keeps the tab', async () => {
      const wrapper = await mountPage(logs, {
        tab: 'logins',
        person_ids: [person.id]
      })

      await resetButton(wrapper).vm.$emit('click')

      expect(routing.push).toHaveBeenCalledWith({ query: { tab: 'logins' } })
    })
  })

  // The URL holds the days of the range. The field holds each one at UTC
  // midnight, and the logs start at midnight on the first day and end at
  // midnight after the last one, in the time zone of the user profile: the
  // default zone of moment in the app.
  describe('date range', () => {
    const range = { after: '2026-12-02', before: '2026-12-05' }
    const dateField = wrapper => wrapper.findComponent({ name: 'DateField' })
    const utcDay = day => new Date(`${day}T00:00:00Z`)

    afterEach(() => {
      vi.useRealTimers()
    })

    test('shows the days of the URL', async () => {
      const wrapper = await mountPage(logs, range, 'America/Los_Angeles')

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
    ])(
      'asks for the logs of $days',
      async ({ timezone, query, after, before }) => {
        await mountPage(logs, query, timezone)

        expect(store.dispatch).toHaveBeenCalledWith(
          'loadLoginLogs',
          expect.objectContaining({ after, before })
        )
      }
    )

    test('shows the logs of today in the zone of the profile by default', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      // 9 pm on 14 December in Los Angeles
      vi.setSystemTime(new Date('2026-12-15T05:00:00Z'))
      const wrapper = await mountPage(logs, {}, 'America/Los_Angeles')

      expect(dateField(wrapper).props()).toMatchObject({
        maxDate: utcDay('2026-12-14'),
        modelValue: [utcDay('2026-12-14'), utcDay('2026-12-14')]
      })
      expect(store.dispatch).toHaveBeenCalledWith(
        'loadLoginLogs',
        expect.objectContaining({
          after: '2026-12-14T08:00:00',
          before: '2026-12-15T08:00:00'
        })
      )
    })

    test('ends today, in the zone of the profile, a range of the URL with no last day', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      // 9 pm on 14 December in Los Angeles
      vi.setSystemTime(new Date('2026-12-15T05:00:00Z'))
      const wrapper = await mountPage(
        logs,
        { after: '2026-12-10' },
        'America/Los_Angeles'
      )

      expect(dateField(wrapper).props('modelValue')).toEqual([
        utcDay('2026-12-10'),
        utcDay('2026-12-14')
      ])
      expect(store.dispatch).toHaveBeenCalledWith(
        'loadLoginLogs',
        expect.objectContaining({
          after: '2026-12-10T08:00:00',
          before: '2026-12-15T08:00:00'
        })
      )
    })

    test('leaves out a range of the URL it cannot read', async () => {
      const wrapper = await mountPage(logs, { after: 'soon', before: 'later' })

      expect(dateField(wrapper).props('modelValue')).toBeNull()
      expect(store.dispatch.mock.calls[0][1]).not.toHaveProperty('after')
    })

    test('writes the picked days in the URL', async () => {
      const wrapper = await mountPage(logs, { tab: 'logins' }, 'America/Los_Angeles')

      await dateField(wrapper).vm.$emit('change', [
        utcDay('2026-12-02'),
        utcDay('2026-12-05')
      ])

      expect(routing.push).toHaveBeenCalledWith({
        query: { tab: 'logins', ...range }
      })
    })
  })

  describe('card layout', () => {
    test('lists the logins in a card table', async () => {
      const wrapper = await mountPage()
      expect(wrapper.find('table').classes()).toEqual(
        expect.arrayContaining(['datatable', 'datatable--cards'])
      )
      expect(wrapper.findAll('tbody tr.datatable-row')).toHaveLength(2)
    })

    test('heads the card with the person', async () => {
      const wrapper = await mountPage()
      expect(wrapper.find('tbody td.person').classes()).toContain('card-head')
    })

    test('renders no avatar or name for an unknown person', async () => {
      const wrapper = await mountPage()
      const personOf = component => component.props('person')
      expect(wrapper.findAll('tbody tr.datatable-row')).toHaveLength(2)
      expect(wrapper.findAllComponents(PeopleAvatar).map(personOf)).toEqual([
        person
      ])
      expect(wrapper.findAllComponents(PeopleName).map(personOf)).toEqual([
        person
      ])
    })

    test('labels the cells that carry a value', async () => {
      const wrapper = await mountPage()
      const [row, emptyRow] = wrapper.findAll('tbody tr')
      const label = (tr, selector) =>
        tr.find(`td.${selector}`).attributes('data-label')
      expect(label(row, 'date')).toBe('main.date')
      expect(label(row, 'email')).toBe('people.fields.email')
      expect(label(row, 'ip-address')).toBe('logs.logins.ip_address')
      expect(label(row, 'origin')).toBe('logs.logins.origin')
      expect(label(emptyRow, 'email')).toBeUndefined()
      expect(label(emptyRow, 'ip-address')).toBeUndefined()
      expect(label(emptyRow, 'origin')).toBeUndefined()
    })

    test('keeps the load more button out of the table', async () => {
      const page = Array.from({ length: 100 }, (_, i) => ({
        ...logs[0],
        id: `log-${i}`
      }))
      const wrapper = await mountPage(page)
      expect(wrapper.find('.load-more').exists()).toBe(true)
      expect(wrapper.find('table .load-more').exists()).toBe(false)
    })
  })
})
