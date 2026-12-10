import { flushPromises, shallowMount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { ref } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@/composables/tours/intro', () => ({ useIntroTour: vi.fn() }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
// @/lib/lang, through the people list, builds the app i18n with the real
// createI18n
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))
// The browser download is where an export leaves the app.
vi.mock('@/lib/download', () => ({ downloadBlob: vi.fn() }))

import { downloadBlob } from '@/lib/download'

import Timesheets from '@/components/pages/Timesheets.vue'
import PeopleTimesheetInfo from '@/components/sides/PeopleTimesheetInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import PeriodStepper from '@/components/widgets/PeriodStepper.vue'

const alice = { id: 'person-1', full_name: 'Alice', active: true }
const bob = { id: 'person-2', full_name: 'Bob', active: true }

const savedSearch = {
  id: 'search-1',
  name: 'Studio one, in days',
  search_query: 'studioId=studio-1&unit=day'
}

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/timesheets/year/:year',
      name: 'timesheets-year',
      component: Timesheets
    },
    {
      path: '/timesheets/month/:year',
      name: 'timesheets-month',
      component: Timesheets
    },
    {
      path: '/timesheets/day/:year/:month',
      name: 'timesheets-day',
      component: Timesheets
    },
    {
      path: '/timesheets/week/:year',
      name: 'timesheets-week',
      component: Timesheets
    },
    {
      path: '/timesheets/month/:year/:month/persons/:person_id',
      name: 'timesheets-month-person',
      component: Timesheets
    }
  ]
})

let wrapper

const mountPage = async (path, { actions = {}, getters = {} } = {}) => {
  const store = createStore({
    getters: {
      canReadDaysOff: () => () => true,
      firstTimesheetYear: () => 2024,
      isCurrentUserAdmin: () => false,
      organisation: () => ({ hours_by_day: 8 }),
      people: () => [alice],
      personMap: () => new Map([[alice.id, alice]]),
      productions: () => [],
      timesheet: () => ({ 1: { [alice.id]: 120 } }),
      timesheetsSearchFilterGroups: () => [],
      timesheetsSearchQueries: () => [savedSearch],
      ...getters
    }
  })
  store.dispatch = vi.fn((name, payload) =>
    Promise.resolve(actions[name]?.(payload))
  )
  await router.push(path)
  await router.isReady()
  wrapper = shallowMount(Timesheets, {
    global: { plugins: [store, router], stubs: { PanelLayout: false } }
  })
  await flushPromises()
}

// The lines of the file the export hands to the browser.
const exportLines = async () => {
  wrapper
    .findAllComponents(ButtonSimple)
    .find(button => button.props('icon') === 'export')
    .vm.$emit('click')
  const [blob] = downloadBlob.mock.calls[0]
  return (await blob.text()).split('\n')
}

describe('Timesheets', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 10, 3, 12))
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
    vi.clearAllMocks()
  })

  test('names a closed production through its message', async () => {
    await mountPage('/timesheets/day/2026/11', {
      getters: {
        productions: () => [
          { id: 'production-1', name: 'Old', project_status_name: 'Closed' }
        ]
      }
    })

    const [, closed] = wrapper
      .findComponent(ComboboxProduction)
      .props('productionList')
    expect(closed.name).toBe('productions.closed_name')
  })

  describe('export', () => {
    test('exports the days of a past month', async () => {
      await mountPage('/timesheets/day/2026/10')

      const [headers, aliceLine] = await exportLines()

      const days = headers.split(';')
      expect(days).toHaveLength(32)
      expect(days[1]).toBe('"2026-10-01"')
      expect(days[31]).toBe('"2026-10-31"')
      // The export guards the cells a spreadsheet could read as a formula.
      expect(aliceLine.split(';').slice(0, 3)).toEqual([
        '"Alice"',
        '"2"',
        `"'-"`
      ])
    })

    test('exports the days of the current month up to today', async () => {
      await mountPage('/timesheets/day/2026/11')

      const [headers] = await exportLines()

      expect(headers).toBe(
        '"Person";"2026-11-01";"2026-11-02";"2026-11-03"'
      )
    })

    test('exports every week of a past year', async () => {
      await mountPage('/timesheets/week/2025')

      const [headers] = await exportLines()

      // 2025 has 52 ISO weeks, 2026 has 53.
      expect(headers.split(';')).toHaveLength(53)
    })
  })

  describe('filters', () => {
    const toggleOf = () => wrapper.findComponent({ name: 'FiltersToggle' })

    test('keeps its second filter row folded and counts its filters', async () => {
      await mountPage(
        `/timesheets/day/2026/10?productionId=production-1&personId=${alice.id}`
      )

      expect(wrapper.find('.timesheets').classes()).toContain('collapsed')
      expect(toggleOf().props('count')).toBe(2)
    })

    test('unfolds its second filter row from its toggle', async () => {
      await mountPage('/timesheets/day/2026/10')

      await toggleOf().vm.$emit('update:modelValue', true)

      expect(wrapper.find('.timesheets').classes()).not.toContain(
        'collapsed'
      )
    })

    // the phone header: the detail level and the unit share the first line
    // with the funnel, the period takes the next one, in both states of the
    // toggle
    test('keeps its period, its unit and its toggle out of the fold on phones', async () => {
      await mountPage('/timesheets/day/2026/10')
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.findAll('.phone-lead')).toHaveLength(3)
      expect(panel.classes()).not.toContain('phone-unfolded')

      await toggleOf().vm.$emit('update:modelValue', true)

      expect(panel.classes()).toContain('phone-unfolded')
    })

    // a phone folds the choice of people with the second row
    test('counts the people filter on the toggle of a phone', async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      await mountPage('/timesheets/day/2026/10?people=all')

      expect(toggleOf().props('count')).toBe(1)
      vi.unstubAllGlobals()
    })

    // the unit and the chart are how the page shows the time, not filters
    test('counts no filter and offers no reset on a bare view', async () => {
      await mountPage('/timesheets/day/2026/10?unit=day&view=chart')

      expect(toggleOf().props('count')).toBe(0)
      expect(toggleOf().props('resettable')).toBe(false)
    })

    test('clears its filters and keeps its period and its view', async () => {
      await mountPage(
        '/timesheets/day/2026/10?productionId=production-1&studioId=studio-1' +
          `&departmentId=department-1&personId=${alice.id}&people=all` +
          '&unit=day&view=chart'
      )

      toggleOf().vm.$emit('reset')
      await flushPromises()

      expect(router.currentRoute.value.path).toBe('/timesheets/day/2026/10')
      expect(router.currentRoute.value.query).toEqual({
        unit: 'day',
        view: 'chart'
      })
      expect(toggleOf().props('resettable')).toBe(false)
    })

    test('lists its saved searches, which hold its whole URL query', async () => {
      await mountPage('/timesheets/day/2026/10')

      expect(
        wrapper.findComponent({ name: 'SearchQueryList' }).props()
      ).toMatchObject({
        groups: [],
        isGroupEnabled: true,
        queries: [savedSearch],
        type: 'timesheets',
        withRouteQuery: true
      })
    })
  })

  // The period goes by month on the days of a month, by year on the months
  // or weeks of a year, from the first year of the timesheets.
  describe('period', () => {
    const stepperOf = () => wrapper.findComponent(PeriodStepper)
    const path = () => router.currentRoute.value.fullPath

    test('shows the month of the days', async () => {
      await mountPage('/timesheets/day/2026/10')

      expect(stepperOf().props()).toMatchObject({
        firstYear: 2024,
        id: 'timesheets-period',
        label: 'timesheets.month',
        month: 10,
        picker: 'month',
        year: 2026
      })
      expect(stepperOf().classes()).toContain('phone-lead')
    })

    test.each(['month', 'week'])('shows the year of the %ss', async level => {
      await mountPage(`/timesheets/${level}/2025`)

      expect(stepperOf().props()).toMatchObject({
        label: 'timesheets.year',
        picker: 'year',
        year: 2025
      })
    })

    test('has no period on the years', async () => {
      await mountPage('/timesheets/year/2026')

      expect(stepperOf().exists()).toBe(false)
    })

    test('shows the month chosen and keeps its query', async () => {
      await mountPage('/timesheets/day/2026/10?unit=day')

      stepperOf().vm.$emit('change', { year: 2025, month: 12 })
      await flushPromises()

      expect(path()).toBe('/timesheets/day/2025/12?unit=day')
    })

    test('shows the year chosen', async () => {
      await mountPage('/timesheets/week/2025')

      stepperOf().vm.$emit('change', { year: 2024, month: 11 })
      await flushPromises()

      expect(path()).toBe('/timesheets/week/2024')
    })

    // the arrows step faster than Zou answers: the grid waits for the period
    // shown, and the failure of a period left since is not its own
    describe('read of a period left since', () => {
      const listOf = () => wrapper.findComponent({ name: 'PeopleTimesheetList' })
      let answers

      const mountStepping = async () => {
        answers = []
        await mountPage('/timesheets/day/2026/10', {
          actions: {
            loadTimesheets: () =>
              answers.length
                ? new Promise((resolve, reject) =>
                    answers.push({ resolve, reject })
                  )
                : answers.push(null)
          }
        })
        stepperOf().vm.$emit('change', { year: 2026, month: 9 })
        await flushPromises()
        stepperOf().vm.$emit('change', { year: 2026, month: 8 })
        await flushPromises()
      }

      test('keeps the grid loading until the period shown is read', async () => {
        await mountStepping()
        const [, september, august] = answers

        september.resolve()
        await flushPromises()

        expect(listOf().props('isLoading')).toBe(true)

        august.resolve()
        await flushPromises()

        expect(listOf().props('isLoading')).toBe(false)
      })

      test('shows no error for the failure of a period left since', async () => {
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        await mountStepping()
        const [, september, august] = answers
        const error = new Error('502')

        september.reject(error)
        await flushPromises()
        august.resolve()
        await flushPromises()

        expect(listOf().props('isError')).toBe(false)
        expect(consoleError).toHaveBeenCalledWith(error)
        consoleError.mockRestore()
      })
    })
  })

  describe('person panel', () => {
    const path = `/timesheets/month/2026/10/persons/${alice.id}`
    const tasks = [{ task_id: 'task-1', duration: 60 }]

    test('shows the time and days off of the period', async () => {
      const loadAggregatedPersonDaysOff = vi.fn(() => [{ date: '2026-10-05' }])
      await mountPage(path, {
        actions: {
          loadAggregatedPersonDaysOff,
          loadAggregatedPersonTimeSpents: () => tasks
        }
      })

      expect(loadAggregatedPersonDaysOff).toHaveBeenCalledWith(
        expect.objectContaining({ personId: alice.id, detailLevel: 'month' })
      )
      expect(wrapper.findComponent(PeopleTimesheetInfo).props()).toMatchObject(
        {
          dayOffs: [{ date: '2026-10-05' }],
          isLoadingError: false,
          tasks,
          withDaysOff: true
        }
      )
    })

    // the rule can change under an open panel, as when the viewer gets a
    // new role, even during a load: the panel shows the days off count of
    // its own load
    test('shows the days off count once a load reads them', async () => {
      const isAllowed = ref(false)
      let answerTime
      const loadAggregatedPersonDaysOff = vi.fn(() => [{ date: '2026-09-07' }])
      await mountPage(path, {
        actions: {
          loadAggregatedPersonDaysOff,
          loadAggregatedPersonTimeSpents: vi
            .fn(() => tasks)
            .mockReturnValueOnce(new Promise(resolve => (answerTime = resolve)))
        },
        getters: { canReadDaysOff: () => () => isAllowed.value }
      })
      const panel = wrapper.findComponent(PeopleTimesheetInfo)

      isAllowed.value = true
      answerTime(tasks)
      await flushPromises()

      expect(panel.props('withDaysOff')).toBe(false)
      expect(loadAggregatedPersonDaysOff).not.toHaveBeenCalled()

      await router.push(`/timesheets/month/2026/9/persons/${alice.id}`)
      await flushPromises()

      expect(panel.props()).toMatchObject({
        dayOffs: [{ date: '2026-09-07' }],
        withDaysOff: true
      })
    })

    // Zou refuses the days off of a person to some viewers
    test('shows the time of the period to a viewer refused the days off', async () => {
      const canReadDaysOff = vi.fn(() => false)
      const loadAggregatedPersonDaysOff = vi.fn(() =>
        Promise.reject(new Error('Forbidden'))
      )
      await mountPage(path, {
        actions: {
          loadAggregatedPersonDaysOff,
          loadAggregatedPersonTimeSpents: () => tasks
        },
        getters: { canReadDaysOff: () => canReadDaysOff }
      })

      expect(canReadDaysOff).toHaveBeenCalledWith(alice.id)
      expect(loadAggregatedPersonDaysOff).not.toHaveBeenCalled()
      expect(wrapper.findComponent(PeopleTimesheetInfo).props()).toMatchObject(
        {
          dayOffs: [],
          isLoadingError: false,
          tasks,
          withDaysOff: false
        }
      )
    })

    const twoPeople = {
      people: () => [alice, bob],
      personMap: () => new Map([alice, bob].map(person => [person.id, person]))
    }

    // a failed read would leave the days off of the person shown before
    test('drops the days off of the person shown before', async () => {
      const error = new Error('Server error')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      try {
        await mountPage(path, {
          actions: {
            loadAggregatedPersonDaysOff: ({ personId }) =>
              personId === alice.id
                ? [{ date: '2026-10-05' }]
                : Promise.reject(error),
            loadAggregatedPersonTimeSpents: () => tasks
          },
          getters: twoPeople
        })
        const panel = wrapper.findComponent(PeopleTimesheetInfo)
        expect(panel.props('dayOffs')).toEqual([{ date: '2026-10-05' }])

        await router.push(`/timesheets/month/2026/10/persons/${bob.id}`)
        await flushPromises()

        expect(panel.props()).toMatchObject({
          dayOffs: [],
          isLoadingError: true
        })
        expect(consoleError).toHaveBeenCalledWith(error)
      } finally {
        consoleError.mockRestore()
      }
    })

    // Alice's time answers after the whole load of Bob, picked meanwhile
    test('keeps the panel on the person picked last', async () => {
      let answerAlice
      const aliceTime = new Promise(resolve => (answerAlice = resolve))
      const bobTasks = [{ task_id: 'task-bob', duration: 30 }]
      const loadAggregatedPersonDaysOff = vi.fn(() => [])
      await mountPage(path, {
        actions: {
          loadAggregatedPersonDaysOff,
          loadAggregatedPersonTimeSpents: ({ personId }) =>
            personId === alice.id ? aliceTime : bobTasks
        },
        getters: twoPeople
      })

      await router.push(`/timesheets/month/2026/10/persons/${bob.id}`)
      await flushPromises()
      answerAlice([{ task_id: 'task-alice', duration: 60 }])
      await flushPromises()

      expect(wrapper.findComponent(PeopleTimesheetInfo).props()).toMatchObject(
        { isLoading: false, tasks: bobTasks }
      )
      expect(
        loadAggregatedPersonDaysOff.mock.calls.map(([{ personId }]) => personId)
      ).toEqual([bob.id])
    })

    // Alice's days off answer after the whole load of Bob, picked meanwhile
    test('keeps the days off of the person picked last', async () => {
      let answerAlice
      const aliceDayOffs = new Promise(resolve => (answerAlice = resolve))
      await mountPage(path, {
        actions: {
          loadAggregatedPersonDaysOff: ({ personId }) =>
            personId === alice.id ? aliceDayOffs : [{ date: '2026-10-06' }],
          loadAggregatedPersonTimeSpents: () => tasks
        },
        getters: twoPeople
      })

      await router.push(`/timesheets/month/2026/10/persons/${bob.id}`)
      await flushPromises()
      answerAlice([{ date: '2026-10-05' }])
      await flushPromises()

      expect(wrapper.findComponent(PeopleTimesheetInfo).props()).toMatchObject(
        { dayOffs: [{ date: '2026-10-06' }], isLoading: false }
      )
    })

    // Alice's time read fails after the whole load of Bob, picked meanwhile
    test('drops the error of the person shown before', async () => {
      const error = new Error('Server error')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      try {
        let failAlice
        const aliceTime = new Promise((resolve, reject) => (failAlice = reject))
        const bobTasks = [{ task_id: 'task-bob', duration: 30 }]
        await mountPage(path, {
          actions: {
            loadAggregatedPersonDaysOff: () => [],
            loadAggregatedPersonTimeSpents: ({ personId }) =>
              personId === alice.id ? aliceTime : bobTasks
          },
          getters: twoPeople
        })

        await router.push(`/timesheets/month/2026/10/persons/${bob.id}`)
        await flushPromises()
        failAlice(error)
        await flushPromises()

        expect(
          wrapper.findComponent(PeopleTimesheetInfo).props()
        ).toMatchObject({
          isLoading: false,
          isLoadingError: false,
          tasks: bobTasks
        })
        expect(consoleError).toHaveBeenCalledWith(error)
      } finally {
        consoleError.mockRestore()
      }
    })

    // the unfiltered time answers after the time of the filter picked
    // meanwhile
    test.each(['productionId', 'studioId'])(
      'keeps the panel on the %s picked last',
      async filter => {
        let answerFirst
        const firstTime = new Promise(resolve => (answerFirst = resolve))
        const filteredTasks = [{ task_id: 'task-filtered', duration: 30 }]
        await mountPage(path, {
          actions: {
            loadAggregatedPersonDaysOff: () => [],
            loadAggregatedPersonTimeSpents: payload =>
              payload[filter] ? filteredTasks : firstTime
          }
        })

        await router.push({ path, query: { [filter]: 'filter-1' } })
        await flushPromises()
        answerFirst([{ task_id: 'task-all', duration: 60 }])
        await flushPromises()

        expect(
          wrapper.findComponent(PeopleTimesheetInfo).props()
        ).toMatchObject({ isLoading: false, tasks: filteredTasks })
      }
    )
  })
})
