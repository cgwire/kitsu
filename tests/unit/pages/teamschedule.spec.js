import moment from 'moment-timezone'
import { nextTick } from 'vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
// the parameters of a message show in its text
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({
    t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key)
  })
}))

// Pre-load the real store to avoid circular-import race from child components.
import '@/lib/auth'

import TeamSchedule from '@/components/pages/TeamSchedule.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'

import { buildRefusal } from '../fixtures/refusal'

const ScheduleStub = {
  template: '<div />',
  props: ['assignRule', 'isLoading'],
  // true from the press on a bar to its drop
  data: () => ({ isEditingDates: false }),
  methods: {
    getShownDate: () => null,
    refreshItemPositions: () => {},
    scrollToDate: () => {},
    scrollToToday: () => {}
  }
}

const animationType = {
  id: 'tt-1',
  name: 'Animation',
  color: '#111',
  department_id: 'dep-1',
  for_entity: 'Shot'
}
const lightingType = {
  id: 'tt-2',
  name: 'Lighting',
  color: '#222',
  department_id: 'dep-2',
  for_entity: 'Shot'
}
const taskTypes = [animationType, lightingType]

const savedSearch = {
  id: 'search-1',
  name: 'Studio one',
  search_query: 'studio=studio-1'
}

const emptyPage = { data: [], is_more: false, stats: { total: 0 } }

const mountPage = async ({
  getters = {},
  actions = {},
  mutations = {},
  state = {},
  query = null,
  renderStubDefaultSlot = false,
  stubs = {}
} = {}) => {
  const socket = { on: vi.fn(), off: vi.fn() }
  const store = createStore({
    state,
    mutations,
    getters: {
      currentUserRoleForProduction: () => () => 'manager',
      daysOff: () => [],
      departmentMap: () => new Map(),
      displayedPeople: () => [],
      getProductionTaskTypes: () => () => [],
      isCurrentUserAdmin: () => false,
      isCurrentUserManager: () => true,
      openProductions: () => [],
      organisation: () => ({}),
      productionMap: () => new Map(),
      taskTypeMap: () => new Map(),
      teamScheduleSearchFilterGroups: () => [],
      teamScheduleSearchQueries: () => [savedSearch],
      user: () => ({ id: 'user-1', departments: [] }),
      ...getters
    },
    actions: {
      getPersonsTasksDates: vi.fn(() => []),
      loadDaysOff: vi.fn(),
      loadOpenTasks: vi.fn(() => emptyPage),
      loadPeople: vi.fn(),
      ...actions
    }
  })
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/other', component: { template: '<div />' } }
    ]
  })
  // the hash history keeps the URL of the previous test
  await router.push({ path: '/', query: query ?? {} })
  const wrapper = shallowMount(TeamSchedule, {
    global: {
      plugins: [
        store,
        router,
        {
          install: app => {
            app.config.globalProperties.$socket = socket
          }
        }
      ],
      renderStubDefaultSlot,
      stubs: {
        EmptySection: false,
        PanelLayout: false,
        Schedule: ScheduleStub,
        ...stubs
      }
    }
  })
  await nextTick()
  const handler = socket.on.mock.calls.find(
    ([event]) => event === 'preview-file:set-main'
  )[1]
  return { wrapper, socket, handler }
}

const supervisorGetters = {
  currentUserRoleForProduction: () => () => 'supervisor',
  isCurrentUserManager: () => false,
  user: () => ({ id: 'user-1', departments: ['dep-1'] })
}

const supervisorWithoutDepartmentGetters = {
  ...supervisorGetters,
  user: () => ({ id: 'user-1', departments: [] })
}

// the page keeps the production of a link only while it is open
const openProductionGetters = (...ids) => {
  const productions = ids.map(id => ({ id, name: id, team: [] }))
  return {
    openProductions: () => productions,
    productionMap: () => new Map(productions.map(p => [p.id, p]))
  }
}

describe('TeamSchedule page', () => {
  describe('initial load', () => {
    const people = [
      {
        id: 'person-1',
        name: 'Ann',
        active: true,
        departments: ['dep-1'],
        is_bot: false
      }
    ]
    const personDates = [
      {
        person_id: 'person-1',
        min_date: '2026-09-01',
        max_date: '2026-09-30',
        busy_periods: []
      }
    ]
    const scheduleStarts = wrapper =>
      wrapper.vm.scheduleItems.map(item => item.startDate.format('YYYY-MM-DD'))

    // The window ends at today plus three months: freeze the clock so the
    // expectations stay literal, and silence the errors the failure paths log.
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 8, 9, 12))
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      vi.useRealTimers()
      vi.restoreAllMocks()
    })

    // Zou serves GET /data/day-offs to admins only: the refusal used to
    // abort init() before the person dates reached the schedule, which then
    // stayed blank until a filter change rebuilt it.
    it('fills the schedule of a supervisor when the days off are refused', async () => {
      const { wrapper } = await mountPage({
        getters: { ...supervisorGetters, displayedPeople: () => people },
        actions: {
          getPersonsTasksDates: vi.fn(() => personDates),
          loadDaysOff: vi.fn(() => Promise.reject(new Error('403')))
        }
      })
      await flushPromises()

      expect(wrapper.vm.errors.schedule).toBe(false)
      expect(wrapper.vm.loading.schedule).toBe(false)
      expect(scheduleStarts(wrapper)).toEqual(['2026-09-01'])
      wrapper.unmount()
    })

    it('fills the schedule of a manager when the days off are refused', async () => {
      const { wrapper } = await mountPage({
        getters: { displayedPeople: () => people },
        actions: {
          getPersonsTasksDates: vi.fn(() => personDates),
          loadDaysOff: vi.fn(() => Promise.reject(new Error('403')))
        }
      })
      await flushPromises()

      expect(scheduleStarts(wrapper)).toEqual(['2026-09-01'])
      wrapper.unmount()
    })

    // The mount-time filter watchers fire before the person dates exist:
    // on a warm store the timeline flashed one-day bars at today.
    it('waits for the person dates before building the schedule', async () => {
      let resolveDates
      const { wrapper } = await mountPage({
        getters: { ...supervisorGetters, displayedPeople: () => people },
        actions: {
          getPersonsTasksDates: vi.fn(
            () =>
              new Promise(resolve => {
                resolveDates = resolve
              })
          )
        }
      })
      await flushPromises()

      expect(wrapper.vm.scheduleItems).toEqual([])

      resolveDates(personDates)
      await flushPromises()

      expect(scheduleStarts(wrapper)).toEqual(['2026-09-01'])
      wrapper.unmount()
    })

    // Zou scopes the studio-wide month route to the persons the caller may
    // read: the page asks for the months of its window rather than the
    // admin-only listing.
    it('loads the days off of the displayed window', async () => {
      const loadDaysOff = vi.fn()
      const { wrapper } = await mountPage({
        getters: { displayedPeople: () => people },
        actions: {
          getPersonsTasksDates: vi.fn(() => personDates),
          loadDaysOff
        }
      })
      await flushPromises()

      const [, { startDate, endDate }] = loadDaysOff.mock.calls[0]
      expect(startDate.format('YYYY-MM-DD')).toBe('2026-09-01')
      expect(endDate.format('YYYY-MM-DD')).toBe('2026-12-09')
      wrapper.unmount()
    })

    // Zou sends the dates of inactive people and bots too: the window
    // follows the people the page shows.
    describe('with an inactive person', () => {
      const inactivePerson = {
        id: 'person-2',
        name: 'Bob',
        active: false,
        departments: ['dep-1'],
        is_bot: false
      }
      const bot = {
        id: 'bot-1',
        name: 'Bot',
        active: true,
        departments: ['dep-1'],
        is_bot: true
      }
      const inactiveBot = {
        id: 'bot-2',
        name: 'Old bot',
        active: false,
        departments: ['dep-1'],
        is_bot: true
      }
      const otherDates = [
        {
          person_id: 'person-2',
          min_date: '2026-01-05',
          max_date: '2027-06-30',
          busy_periods: []
        },
        {
          person_id: 'bot-1',
          min_date: '2025-03-02',
          max_date: '2028-01-31',
          busy_periods: []
        },
        {
          person_id: 'bot-2',
          min_date: '2024-01-01',
          max_date: '2029-12-31',
          busy_periods: []
        }
      ]
      const mountWithWindow = async (
        query,
        { dates = otherDates, loadDaysOff = vi.fn() } = {}
      ) => {
        const scrollToDate = vi.fn()
        const scrollToToday = vi.fn()
        const { wrapper } = await mountPage({
          query,
          getters: {
            displayedPeople: () => [...people, inactivePerson, bot, inactiveBot]
          },
          actions: {
            getPersonsTasksDates: vi.fn(() => [...personDates, ...dates]),
            loadDaysOff
          },
          stubs: {
            Schedule: {
              ...ScheduleStub,
              props: [...ScheduleStub.props, 'startDate'],
              methods: {
                ...ScheduleStub.methods,
                // a month after the start of the window the schedule has
                getShownDate() {
                  return this.startDate.clone().add(30, 'days')
                },
                scrollToDate,
                scrollToToday
              }
            }
          }
        })
        await flushPromises()
        return { loadDaysOff, scrollToDate, scrollToToday, wrapper }
      }
      const scrollsOf = scrollToDate =>
        scrollToDate.mock.calls.map(([date]) => date.format('YYYY-MM-DD'))
      const windowsOf = loadDaysOff =>
        loadDaysOff.mock.calls.map(([, { startDate, endDate }]) =>
          [startDate, endDate].map(date => date.format('YYYY-MM-DD'))
        )
      const switchOf = wrapper =>
        wrapper.findComponent({ name: 'ToggleButton' })

      // the spy of the load silences failure paths that none of these runs
      afterEach(() => {
        expect(console.error).not.toHaveBeenCalled()
      })

      it('leaves the window alone while inactive people are hidden', async () => {
        const { loadDaysOff, wrapper } = await mountWithWindow({})

        expect(windowsOf(loadDaysOff)).toEqual([['2026-09-01', '2026-12-09']])
        wrapper.unmount()
      })

      // Zou sends the dates of everyone it may, of people missing from the
      // people list too
      it('leaves the window alone for people it does not list', async () => {
        const { loadDaysOff, wrapper } = await mountWithWindow(
          { inactive: 'true' },
          {
            dates: [
              {
                person_id: 'person-9',
                min_date: '2024-01-01',
                max_date: '2029-12-31',
                busy_periods: []
              }
            ]
          }
        )

        expect(windowsOf(loadDaysOff)).toEqual([['2026-09-01', '2026-12-09']])
        wrapper.unmount()
      })

      // the filters only pick the rows: the window does not move with them
      it('stretches the window to the people its filters leave out', async () => {
        const { loadDaysOff, wrapper } = await mountWithWindow({
          studio: 'studio-2'
        })

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(wrapper.vm.scheduleItems).toEqual([])
        expect(windowsOf(loadDaysOff)).toEqual([
          ['2026-09-01', '2026-12-09'],
          ['2026-01-05', '2027-06-30']
        ])
        wrapper.unmount()
      })

      it('stretches the window to the inactive people a link shows', async () => {
        const { loadDaysOff, wrapper } = await mountWithWindow({
          inactive: 'true'
        })

        expect(windowsOf(loadDaysOff)).toEqual([['2026-01-05', '2027-06-30']])
        wrapper.unmount()
      })

      it('stretches the window to the inactive people its switch shows', async () => {
        const { loadDaysOff, scrollToDate, wrapper } = await mountWithWindow(
          {}
        )

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(windowsOf(loadDaysOff)).toEqual([
          ['2026-09-01', '2026-12-09'],
          ['2026-01-05', '2027-06-30']
        ])
        expect(
          moment.utc(wrapper.vm.selectedStartDate).format('YYYY-MM-DD')
        ).toBe('2026-01-05')
        expect(
          moment.utc(wrapper.vm.selectedEndDate).format('YYYY-MM-DD')
        ).toBe('2027-06-30')
        // the window grew to the left, the view stays on its date
        expect(scrollsOf(scrollToDate)).toEqual(['2026-10-01'])
        wrapper.unmount()
      })

      // the tasks of someone who left often all lie in the past
      it('stretches the window to the past of the inactive people its switch shows', async () => {
        const { loadDaysOff, scrollToDate, wrapper } = await mountWithWindow(
          {},
          {
            dates: [
              {
                person_id: 'person-2',
                min_date: '2026-03-02',
                max_date: '2026-06-30',
                busy_periods: []
              }
            ]
          }
        )

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(windowsOf(loadDaysOff)).toEqual([
          ['2026-09-01', '2026-12-09'],
          ['2026-03-02', '2026-12-09']
        ])
        expect(
          moment.utc(wrapper.vm.selectedStartDate).format('YYYY-MM-DD')
        ).toBe('2026-03-02')
        expect(scrollsOf(scrollToDate)).toEqual(['2026-10-01'])
        wrapper.unmount()
      })

      it('grows a window set by hand only to the inactive people its switch shows', async () => {
        const { loadDaysOff, wrapper } = await mountWithWindow(
          {},
          {
            dates: [
              {
                person_id: 'person-2',
                min_date: '2026-11-01',
                max_date: '2027-01-10',
                busy_periods: []
              }
            ]
          }
        )
        await wrapper.vm.onUpdateSelectedStartDate('2026-10-15')
        await wrapper.vm.onUpdateSelectedEndDate('2026-11-15')

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(windowsOf(loadDaysOff).at(-1)).toEqual([
          '2026-10-15',
          '2027-01-10'
        ])
        wrapper.unmount()
      })

      it('keeps a window set by hand around the inactive people its switch shows', async () => {
        const { loadDaysOff, wrapper } = await mountWithWindow(
          {},
          {
            dates: [
              {
                person_id: 'person-2',
                min_date: '2026-11-01',
                max_date: '2026-11-10',
                busy_periods: []
              }
            ]
          }
        )
        await wrapper.vm.onUpdateSelectedStartDate('2026-10-15')
        await wrapper.vm.onUpdateSelectedEndDate('2026-11-15')

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(windowsOf(loadDaysOff)).toEqual([
          ['2026-09-01', '2026-12-09'],
          ['2026-10-15', '2026-12-09'],
          ['2026-10-15', '2026-11-15']
        ])
        wrapper.unmount()
      })

      // Zou sends no dates for a person without tasks
      it('shows the inactive people without task dates its switch shows', async () => {
        const { loadDaysOff, scrollToDate, wrapper } = await mountWithWindow(
          {},
          { dates: [] }
        )

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(wrapper.vm.scheduleItems.map(({ id }) => id)).toContain(
          'person-2'
        )
        expect(windowsOf(loadDaysOff)).toEqual([['2026-09-01', '2026-12-09']])
        expect(scrollToDate).not.toHaveBeenCalled()
        wrapper.unmount()
      })

      it('stretches the window to the inactive people its switch shows before their dates come', async () => {
        let releaseDates
        const loadDaysOff = vi.fn()
        const { wrapper } = await mountPage({
          query: {},
          getters: {
            displayedPeople: () => [...people, inactivePerson, bot, inactiveBot]
          },
          actions: {
            getPersonsTasksDates: vi.fn(
              () =>
                new Promise(resolve => {
                  releaseDates = () => resolve([...personDates, ...otherDates])
                })
            ),
            loadDaysOff
          }
        })
        await flushPromises()

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()
        releaseDates()
        await flushPromises()

        expect(windowsOf(loadDaysOff)).toEqual([['2026-01-05', '2027-06-30']])
        wrapper.unmount()
      })

      it('stretches the window to the inactive people its switch shows during the load', async () => {
        let resolveDaysOff
        const loadDaysOff = vi.fn(
          () =>
            new Promise(resolve => {
              resolveDaysOff = resolveDaysOff || resolve
            })
        )
        const { scrollToDate, scrollToToday, wrapper } = await mountWithWindow(
          {},
          { loadDaysOff }
        )

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()
        resolveDaysOff()
        await flushPromises()

        // the load ends on today, after the view came back to its date
        expect(scrollsOf(scrollToDate)).toEqual(['2026-10-01'])
        expect(scrollToToday).toHaveBeenCalledTimes(1)
        expect(scrollToToday.mock.invocationCallOrder[0]).toBeGreaterThan(
          scrollToDate.mock.invocationCallOrder[0]
        )

        expect(windowsOf(loadDaysOff).at(-1)).toEqual([
          '2026-01-05',
          '2027-06-30'
        ])
        expect(
          moment.utc(wrapper.vm.selectedStartDate).format('YYYY-MM-DD')
        ).toBe('2026-01-05')
        wrapper.unmount()
      })

      it('gives the rows the days off of the window its switch grows', async () => {
        const dayOff = {
          id: 'off-1',
          person_id: 'person-1',
          date: '2027-01-04',
          end_date: '2027-01-05'
        }
        // the days off of the grown window come after the rows are rebuilt
        let releaseDaysOff
        const loadDaysOff = vi.fn(({ commit }, { endDate }) => {
          if (endDate.isBefore('2026-12-31')) {
            commit('PEOPLE_SET_DAYS_OFF', [])
            return undefined
          }
          return new Promise(resolve => {
            releaseDaysOff = () => {
              commit('PEOPLE_SET_DAYS_OFF', [dayOff])
              resolve()
            }
          })
        })
        const { wrapper } = await mountPage({
          query: {},
          state: { daysOff: [] },
          mutations: {
            PEOPLE_SET_DAYS_OFF: (state, daysOff) => {
              state.daysOff = daysOff
            }
          },
          getters: {
            daysOff: state => state.daysOff,
            displayedPeople: () => [...people, inactivePerson, bot, inactiveBot]
          },
          actions: {
            getPersonsTasksDates: vi.fn(() => [...personDates, ...otherDates]),
            loadDaysOff
          }
        })
        await flushPromises()

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()
        releaseDaysOff()
        await flushPromises()

        const row = wrapper.vm.scheduleItems.find(
          ({ id }) => id === 'person-1'
        )
        expect(row.daysOff).toEqual([dayOff])
        wrapper.unmount()
      })

      // the filters had left no row, so no timeline to keep the date of
      const mountWithNoRow = async dates => {
        const loadDaysOff = vi.fn()
        const scrollToToday = vi.fn()
        const { wrapper } = await mountPage({
          query: {},
          getters: { displayedPeople: () => [inactivePerson, bot] },
          actions: {
            getPersonsTasksDates: vi.fn(() => [...personDates, ...dates]),
            loadDaysOff
          },
          stubs: {
            Schedule: {
              ...ScheduleStub,
              methods: { ...ScheduleStub.methods, scrollToToday }
            }
          }
        })
        await flushPromises()
        return { loadDaysOff, scrollToToday, wrapper }
      }

      it('opens on today the timeline its switch fills', async () => {
        const { loadDaysOff, scrollToToday, wrapper } = await mountWithNoRow([
          {
            person_id: 'person-2',
            min_date: '2026-10-01',
            max_date: '2026-11-30',
            busy_periods: []
          }
        ])
        const loadScrolls = scrollToToday.mock.calls.length

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(scrollToToday).toHaveBeenCalledTimes(loadScrolls + 1)
        // inside the window: it does not grow
        expect(windowsOf(loadDaysOff)).toEqual([['2026-09-09', '2026-12-09']])
        wrapper.unmount()
      })

      it('opens on today the timeline its switch fills and grows', async () => {
        const { loadDaysOff, scrollToToday, wrapper } =
          await mountWithNoRow(otherDates)
        const loadScrolls = scrollToToday.mock.calls.length

        switchOf(wrapper).vm.$emit('update:modelValue', true)
        await flushPromises()

        expect(scrollToToday).toHaveBeenCalledTimes(loadScrolls + 1)
        expect(windowsOf(loadDaysOff).at(-1)).toEqual([
          '2026-01-05',
          '2027-06-30'
        ])
        wrapper.unmount()
      })

      it('keeps the window when its switch hides them again', async () => {
        const { loadDaysOff, scrollToDate, wrapper } = await mountWithWindow({
          inactive: 'true'
        })
        const [startField, endField] = wrapper.findAllComponents({
          name: 'DateField'
        })
        startField.vm.$emit('update:modelValue', '2026-10-15')
        await flushPromises()
        endField.vm.$emit('update:modelValue', '2026-11-15')
        await flushPromises()

        switchOf(wrapper).vm.$emit('update:modelValue', false)
        await flushPromises()

        expect(windowsOf(loadDaysOff)).toEqual([
          ['2026-01-05', '2027-06-30'],
          ['2026-10-15', '2027-06-30'],
          ['2026-10-15', '2026-11-15']
        ])
        expect(
          [wrapper.vm.selectedStartDate, wrapper.vm.selectedEndDate].map(date =>
            moment(date).format('YYYY-MM-DD')
          )
        ).toEqual(['2026-10-15', '2026-11-15'])
        expect(scrollToDate).not.toHaveBeenCalled()
        wrapper.unmount()
      })
    })

    // The root items carry the days off of their person and are patched in
    // place: a rebuild would collapse the expanded rows.
    it('reloads the days off when the window changes', async () => {
      const dayOff = {
        id: 'off-1',
        person_id: 'person-1',
        date: '2027-01-04',
        end_date: '2027-01-05'
      }
      // the initial window ends on 2026-12-09
      const loadDaysOff = vi.fn(({ commit }, { endDate }) => {
        commit('PEOPLE_SET_DAYS_OFF', endDate.isAfter('2026-12-31') ? [dayOff] : [])
      })
      const { wrapper } = await mountPage({
        state: { daysOff: [] },
        mutations: {
          PEOPLE_SET_DAYS_OFF: (state, daysOff) => {
            state.daysOff = daysOff
          }
        },
        getters: {
          daysOff: state => state.daysOff,
          displayedPeople: () => people
        },
        actions: {
          getPersonsTasksDates: vi.fn(() => personDates),
          loadDaysOff
        }
      })
      await flushPromises()
      const row = wrapper.vm.scheduleItems[0]
      expect(row.daysOff).toBeUndefined()
      row.expanded = true

      wrapper.vm.onUpdateSelectedEndDate('2027-01-15')
      await flushPromises()

      expect(loadDaysOff).toHaveBeenCalledTimes(2)
      expect(wrapper.vm.scheduleItems[0]).toBe(row)
      expect(row.expanded).toBe(true)
      expect(row.daysOff).toEqual([dayOff])

      wrapper.vm.onUpdateSelectedStartDate('2026-08-01')
      await flushPromises()

      const [, window] = loadDaysOff.mock.calls[2]
      expect(window.startDate.format('YYYY-MM-DD')).toBe('2026-08-01')
      expect(window.endDate.format('YYYY-MM-DD')).toBe('2027-01-15')
      wrapper.unmount()
    })

    // The schedule draws its skeleton until the first read is over: without
    // the flag, three chained reads leave an empty timeline.
    it('tells its schedule that the first read runs', async () => {
      let answer
      const getPersonsTasksDates = vi.fn(
        () => new Promise(resolve => (answer = resolve))
      )
      const { wrapper } = await mountPage({
        actions: { getPersonsTasksDates }
      })
      await flushPromises()
      const schedule = wrapper.findComponent(ScheduleStub)
      expect(schedule.props('isLoading')).toBe(true)

      answer([])
      await flushPromises()

      expect(wrapper.vm.loading.schedule).toBe(false)
      wrapper.unmount()
    })

    it('shows an error state with a reload when the person dates fail', async () => {
      const getPersonsTasksDates = vi
        .fn()
        .mockRejectedValueOnce(new Error('500'))
        .mockResolvedValue(personDates)
      const { wrapper } = await mountPage({
        getters: { displayedPeople: () => people },
        actions: { getPersonsTasksDates }
      })
      await flushPromises()

      expect(wrapper.vm.errors.schedule).toBe(true)
      expect(wrapper.vm.loading.schedule).toBe(false)
      expect(wrapper.findComponent(ScheduleStub).exists()).toBe(false)
      expect(wrapper.find('.schedule-error .empty-placeholder-text').text()).toBe(
        'main.loading_error'
      )

      await wrapper.find('.schedule-error button-simple-stub').trigger('click')
      await flushPromises()

      expect(wrapper.vm.errors.schedule).toBe(false)
      expect(scheduleStarts(wrapper)).toEqual(['2026-09-01'])
      expect(wrapper.find('.schedule-error').exists()).toBe(false)
      wrapper.unmount()
    })
  })

  // The date fields of the page are utc ones: they hold a day at UTC
  // midnight. At 00:30 local time, east of UTC, the UTC day is still the
  // day before.
  describe('default range', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 9, 6, 0, 30))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('runs from the local day when nobody has dates', async () => {
      const { wrapper } = await mountPage()
      await flushPromises()

      const fields = wrapper.findAllComponents({ name: 'DateField' })
      expect(fields.map(field => field.props('modelValue'))).toEqual([
        new Date('2026-10-06T00:00:00.000Z'),
        new Date('2027-01-06T00:00:00.000Z')
      ])
      wrapper.unmount()
    })
  })

  describe('department filter', () => {
    const departmentCombo = wrapper =>
      wrapper.findComponent({ name: 'ComboboxDepartment' })
    const productionCombo = wrapper =>
      wrapper.findComponent({ name: 'ComboboxProduction' })

    it('restricts the combobox to the supervisor departments', async () => {
      const { wrapper } = await mountPage({ getters: supervisorGetters })

      expect(departmentCombo(wrapper).props('myDepartmentsOnly')).toBe(true)
      expect(wrapper.vm.selectedDepartment).toBe('MY_DEPARTMENTS')
      wrapper.unmount()
    })

    it('keeps every department for a manager', async () => {
      const { wrapper } = await mountPage({ query: { department: 'dep-2' } })

      expect(departmentCombo(wrapper).props('myDepartmentsOnly')).toBe(false)
      expect(wrapper.vm.selectedDepartment).toBe('dep-2')
      wrapper.unmount()
    })

    it('keeps a bookmarked department of the supervisor', async () => {
      const { wrapper } = await mountPage({
        getters: supervisorGetters,
        query: { department: 'dep-1' }
      })

      expect(wrapper.vm.selectedDepartment).toBe('dep-1')
      wrapper.unmount()
    })

    it('ignores a bookmarked department outside the supervisor scope', async () => {
      const { wrapper } = await mountPage({
        getters: supervisorGetters,
        query: { department: 'dep-2' }
      })

      expect(wrapper.vm.selectedDepartment).toBe('MY_DEPARTMENTS')
      wrapper.unmount()
    })

    it('falls back to my departments from a bookmarked all entry', async () => {
      const { wrapper } = await mountPage({
        getters: supervisorGetters,
        query: { department: 'ALL' }
      })

      expect(wrapper.vm.selectedDepartment).toBe('MY_DEPARTMENTS')
      wrapper.unmount()
    })

    it('drops my departments for a supervisor without department', async () => {
      const { wrapper } = await mountPage({
        getters: supervisorWithoutDepartmentGetters,
        query: { department: 'MY_DEPARTMENTS' }
      })

      expect(departmentCombo(wrapper).props('modelValue')).toBe('ALL')
      wrapper.unmount()
    })

    it('keeps my departments on a production the supervisor manages', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...supervisorGetters,
          ...openProductionGetters('prod-managed'),
          currentUserRoleForProduction: () => productionId =>
            productionId === 'prod-managed' ? 'manager' : 'supervisor'
        },
        query: { department: 'MY_DEPARTMENTS', production: 'prod-managed' }
      })

      const combo = departmentCombo(wrapper)
      expect(combo.props('myDepartmentsOnly')).toBe(false)
      expect(combo.props('modelValue')).toBe('MY_DEPARTMENTS')
      wrapper.unmount()
    })

    // The scope follows the production filter: a supervisor promoted to
    // manager on a production browses every department there.
    it('follows the role held on the production filter', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...supervisorGetters,
          ...openProductionGetters('prod-managed', 'prod-1'),
          currentUserRoleForProduction: () => productionId =>
            productionId === 'prod-managed' ? 'manager' : 'supervisor'
        },
        query: { department: 'dep-2', production: 'prod-managed' }
      })

      expect(departmentCombo(wrapper).props('myDepartmentsOnly')).toBe(false)
      expect(wrapper.vm.selectedDepartment).toBe('dep-2')

      wrapper.vm.selectedProduction = 'prod-1'
      await nextTick()

      expect(departmentCombo(wrapper).props('myDepartmentsOnly')).toBe(true)
      expect(wrapper.vm.selectedDepartment).toBe('MY_DEPARTMENTS')
      wrapper.unmount()
    })

    it('scopes a manager supervising the production filter', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...openProductionGetters('prod-1'),
          currentUserRoleForProduction: () => productionId =>
            productionId === 'prod-1' ? 'supervisor' : 'manager',
          user: () => ({ id: 'user-1', departments: ['dep-1'] })
        },
        query: { production: 'prod-1' }
      })

      expect(departmentCombo(wrapper).props('myDepartmentsOnly')).toBe(true)
      expect(wrapper.vm.selectedDepartment).toBe('MY_DEPARTMENTS')

      // the unscoped list of a global manager has no "My departments" entry
      wrapper.vm.selectedProduction = undefined
      await nextTick()

      expect(departmentCombo(wrapper).props('myDepartmentsOnly')).toBe(false)
      expect(wrapper.vm.selectedDepartment).toBe('ALL')
      wrapper.unmount()
    })

    // the production and the department it resets change in one flush,
    // each with its own navigation: the URL takes both
    it('puts a supervised production in the URL with my departments', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...openProductionGetters('prod-1'),
          currentUserRoleForProduction: () => productionId =>
            productionId === 'prod-1' ? 'supervisor' : 'manager',
          user: () => ({ id: 'user-1', departments: ['dep-1'] })
        },
        query: {}
      })

      productionCombo(wrapper).vm.$emit('update:modelValue', 'prod-1')
      await flushPromises()

      expect(wrapper.vm.$route.query).toEqual({
        department: 'MY_DEPARTMENTS',
        production: 'prod-1'
      })
      wrapper.unmount()
    })

    it('puts my departments in the URL without the managed production', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...supervisorGetters,
          ...openProductionGetters('prod-managed'),
          currentUserRoleForProduction: () => productionId =>
            productionId === 'prod-managed' ? 'manager' : 'supervisor'
        },
        query: { department: 'dep-2', production: 'prod-managed' }
      })

      // '' is the id of the "All" entry
      productionCombo(wrapper).vm.$emit('update:modelValue', '')
      await flushPromises()

      expect(wrapper.vm.$route.query).toEqual({ department: 'MY_DEPARTMENTS' })
      wrapper.unmount()
    })
  })

  describe('filter row', () => {
    const isFilterRowShown = wrapper =>
      wrapper.findAll('.toolbar-row')[1].element.style.display !== 'none'

const toggleOf = wrapper =>
      wrapper.findComponent({ name: 'FiltersToggle' })
    const filterCountOf = wrapper => toggleOf(wrapper).props('count')

    // on a phone the dates and the funnel take the first line, the rest of the
    // toolbar unfolds with the filters
    it('folds its toolbar behind the same toggle on a phone', async () => {
      const { wrapper } = await mountPage()
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      // a tablet folds it too
      expect(panel.classes()).toContain('tablet-fold')
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.findAll('.toolbar-row.phone-row')).toHaveLength(2)
      expect(panel.findAll('.phone-lead')).toHaveLength(2)
      expect(panel.classes()).not.toContain('phone-unfolded')

      toggleOf(wrapper).vm.$emit('update:modelValue', true)
      await wrapper.vm.$nextTick()

      expect(panel.classes()).toContain('phone-unfolded')
      wrapper.unmount()
    })

    it('stays folded without a filter', async () => {
      const { wrapper } = await mountPage()

      expect(isFilterRowShown(wrapper)).toBe(false)
      expect(filterCountOf(wrapper)).toBe(0)
      expect(toggleOf(wrapper).props('resettable')).toBe(false)
      wrapper.unmount()
    })

    it.each([
      ['studio', { studio: 'studio-1' }, {}],
      ['department', { department: 'dep-2' }, {}],
      ['production', { production: 'prod-1' }, openProductionGetters('prod-1')]
    ])(
      'keeps the %s filter of a link folded and counts it on its toggle',
      async (_, query, getters) => {
        const { wrapper } = await mountPage({ getters, query })

        expect(isFilterRowShown(wrapper)).toBe(false)
        expect(filterCountOf(wrapper)).toBe(1)
        wrapper.unmount()
      }
    )

    it('unfolds from its toggle', async () => {
      const { wrapper } = await mountPage()

      toggleOf(wrapper).vm.$emit('update:modelValue', true)
      await nextTick()

      expect(isFilterRowShown(wrapper)).toBe(true)
      wrapper.unmount()
    })

    it('counts no filter on the own departments of a supervisor', async () => {
      const { wrapper } = await mountPage({ getters: supervisorGetters })

      expect(filterCountOf(wrapper)).toBe(0)
      wrapper.unmount()
    })

    it('counts a single department of a supervisor', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...supervisorGetters,
          user: () => ({ id: 'user-1', departments: ['dep-1', 'dep-2'] })
        },
        query: { department: 'dep-1' }
      })

      expect(filterCountOf(wrapper)).toBe(1)
      wrapper.unmount()
    })

    it('clears its filters and keeps its zoom', async () => {
      const { wrapper } = await mountPage({
        getters: openProductionGetters('prod-1'),
        query: {
          studio: 'studio-1',
          department: 'dep-2',
          production: 'prod-1',
          zoom: '3'
        }
      })
      expect(filterCountOf(wrapper)).toBe(3)

      toggleOf(wrapper).vm.$emit('reset')
      await flushPromises()

      expect(wrapper.vm.$route.query).toEqual({ department: 'ALL', zoom: '3' })
      expect(filterCountOf(wrapper)).toBe(0)
      expect(toggleOf(wrapper).props('resettable')).toBe(false)
      wrapper.unmount()
    })

    it('lists its saved searches, which hold its whole URL query', async () => {
      const { wrapper } = await mountPage()

      expect(
        wrapper.findComponent({ name: 'SearchQueryList' }).props()
      ).toMatchObject({
        groups: [],
        isGroupEnabled: true,
        queries: [savedSearch],
        type: 'teamSchedule',
        withRouteQuery: true
      })
      wrapper.unmount()
    })

    // A saved search, or the back button, changes the URL query of the page
    // shown. Writing a default back would unmark the search just run.
    it('shows the filters of a new URL query and leaves it as it is', async () => {
      const { wrapper } = await mountPage({
        query: { department: 'dep-2', zoom: '3' }
      })

      await wrapper.vm.$router.push({ path: '/', query: { studio: 'studio-1' } })
      await flushPromises()

      expect(
        wrapper.findComponent({ name: 'ComboboxStudio' }).props('modelValue')
      ).toBe('studio-1')
      expect(
        wrapper.findComponent({ name: 'ComboboxDepartment' }).props('modelValue')
      ).toBe('ALL')
      expect(
        wrapper.findComponent({ name: 'ComboboxNumber' }).props('modelValue')
      ).not.toBe(3)
      expect(wrapper.vm.$route.query).toEqual({ studio: 'studio-1' })
      wrapper.unmount()
    })

    it('writes to the URL again after a query it read', async () => {
      const { wrapper } = await mountPage()
      await wrapper.vm.$router.push({ path: '/', query: { studio: 'studio-1' } })
      await flushPromises()

      wrapper
        .findComponent({ name: 'ComboboxDepartment' })
        .vm.$emit('update:modelValue', 'dep-2')
      await flushPromises()

      expect(wrapper.vm.$route.query).toEqual({
        studio: 'studio-1',
        department: 'dep-2'
      })
      wrapper.unmount()
    })

    it('leaves the query of the next page alone', async () => {
      const { wrapper } = await mountPage({ query: { department: 'dep-2' } })

      await wrapper.vm.$router.push('/other')
      await flushPromises()

      expect(wrapper.vm.$route.fullPath).toBe('/other')
      wrapper.unmount()
    })

    const closedProductionGetters = {
      productionMap: () =>
        new Map([['prod-closed', { id: 'prod-closed', team: [] }]])
    }

    // values the page rewrites or drops on load, none of them a filter
    it.each([
      [
        'all departments for a supervisor',
        { department: 'ALL' },
        supervisorGetters
      ],
      [
        'a department out of the supervisor scope',
        { department: 'dep-2' },
        supervisorGetters
      ],
      ['my departments for a manager', { department: 'MY_DEPARTMENTS' }, {}],
      [
        'my departments for a supervisor without department',
        { department: 'MY_DEPARTMENTS' },
        supervisorWithoutDepartmentGetters
      ],
      ['a deleted production', { production: 'prod-gone' }, {}],
      [
        'a closed production',
        { production: 'prod-closed' },
        closedProductionGetters
      ]
    ])('counts no filter on a link with %s', async (_, query, getters) => {
      const { wrapper } = await mountPage({ getters, query })

      expect(filterCountOf(wrapper)).toBe(0)
      wrapper.unmount()
    })

    it('drops the production of a link once it is closed', async () => {
      const { wrapper } = await mountPage({
        getters: closedProductionGetters,
        query: { production: 'prod-closed' }
      })

      // '' is the id of the "All" entry
      expect(
        wrapper.findComponent({ name: 'ComboboxProduction' }).props('modelValue')
      ).toBe('')
      wrapper.unmount()
    })

    // no navigation on load just to clean the URL
    it.each([
      ['a manager', {}, { production: 'prod-closed' }],
      [
        'a supervisor',
        supervisorGetters,
        { production: 'prod-closed', department: 'MY_DEPARTMENTS' }
      ]
    ])(
      'keeps a closed production in the URL for %s',
      async (_, getters, query) => {
        const { wrapper } = await mountPage({
          getters: { ...getters, ...closedProductionGetters },
          query: { production: 'prod-closed' }
        })
        await flushPromises()

        expect(wrapper.vm.$route.query).toEqual(query)
        wrapper.unmount()
      }
    )
  })

  describe('inactive people', () => {
    const people = [
      { id: 'person-1', name: 'Ann', active: true, departments: [] },
      { id: 'person-2', name: 'Bob', active: false, departments: [] }
    ]
    // the person field drops the person it holds through its clear()
    const PeopleFieldStub = {
      name: 'PeopleField',
      template: '<div />',
      props: ['modelValue', 'people', 'placeholder'],
      emits: ['update:modelValue'],
      methods: {
        clear() {
          this.$emit('update:modelValue', null)
        }
      }
    }
    // an empty query clears the URL a previous test left in the hash
    const mountWithPeople = ({ query = {} } = {}) =>
      mountPage({
        query,
        getters: { displayedPeople: () => people },
        stubs: { PeopleField: PeopleFieldStub }
      })
    const rowsOf = wrapper =>
      wrapper.vm.scheduleItems.map(({ id, inactive }) => [id, inactive])
    const peopleFieldOf = wrapper =>
      wrapper.findComponent({ name: 'PeopleField' })
    const selectableIdsOf = wrapper =>
      peopleFieldOf(wrapper)
        .props('people')
        .map(({ id }) => id)
    const switchOf = wrapper => wrapper.findComponent({ name: 'ToggleButton' })
    const filtersToggleOf = wrapper =>
      wrapper.findComponent({ name: 'FiltersToggle' })

    it('leaves them out of the schedule and of the person field', async () => {
      const { wrapper } = await mountWithPeople()
      await flushPromises()

      expect(rowsOf(wrapper)).toEqual([['person-1', false]])
      expect(selectableIdsOf(wrapper)).toEqual(['person-1'])
      expect(switchOf(wrapper).props('modelValue')).toBe(false)
      expect(filtersToggleOf(wrapper).props('count')).toBe(0)
      wrapper.unmount()
    })

    it('shows them flagged from its switch, a filter of the URL', async () => {
      const { wrapper } = await mountWithPeople()
      await flushPromises()

      switchOf(wrapper).vm.$emit('update:modelValue', true)
      await flushPromises()

      expect(rowsOf(wrapper)).toEqual([
        ['person-1', false],
        ['person-2', true]
      ])
      expect(selectableIdsOf(wrapper)).toEqual(['person-1', 'person-2'])
      expect(wrapper.vm.$route.query).toEqual({ inactive: 'true' })
      expect(filtersToggleOf(wrapper).props('count')).toBe(1)
      wrapper.unmount()
    })

    it('shows them from a link', async () => {
      const { wrapper } = await mountWithPeople({ query: { inactive: 'true' } })
      await flushPromises()

      expect(rowsOf(wrapper)).toEqual([
        ['person-1', false],
        ['person-2', true]
      ])
      expect(switchOf(wrapper).props('modelValue')).toBe(true)
      expect(filtersToggleOf(wrapper).props('count')).toBe(1)
      wrapper.unmount()
    })

    it('hides them again when the URL drops its filter', async () => {
      const { wrapper } = await mountWithPeople({ query: { inactive: 'true' } })
      await flushPromises()

      await wrapper.vm.$router.push({ path: '/', query: {} })
      await flushPromises()

      expect(rowsOf(wrapper)).toEqual([['person-1', false]])
      expect(switchOf(wrapper).props('modelValue')).toBe(false)
      wrapper.unmount()
    })

    it('hides them again with the other filters', async () => {
      const { wrapper } = await mountWithPeople({ query: { inactive: 'true' } })
      await flushPromises()

      filtersToggleOf(wrapper).vm.$emit('reset')
      await flushPromises()

      expect(rowsOf(wrapper)).toEqual([['person-1', false]])
      expect(wrapper.vm.$route.query).toEqual({})
      expect(filtersToggleOf(wrapper).props('count')).toBe(0)
      wrapper.unmount()
    })

    it('drops a person picked among them once they are hidden', async () => {
      const { wrapper } = await mountWithPeople({ query: { inactive: 'true' } })
      await flushPromises()
      peopleFieldOf(wrapper).vm.$emit('update:modelValue', people[1])
      await flushPromises()
      expect(rowsOf(wrapper)).toEqual([['person-2', true]])

      switchOf(wrapper).vm.$emit('update:modelValue', false)
      await flushPromises()

      expect(peopleFieldOf(wrapper).props('modelValue')).toBe(null)
      expect(rowsOf(wrapper)).toEqual([['person-1', false]])
      wrapper.unmount()
    })
  })

  describe('supervisor department scope', () => {
    const scopedGetters = {
      ...supervisorGetters,
      getProductionTaskTypes: () => () => taskTypes,
      taskTypeMap: () => new Map(taskTypes.map(type => [type.id, type]))
    }

    it('lists only the task types of the supervisor departments', async () => {
      const { wrapper } = await mountPage({ getters: scopedGetters })

      expect(wrapper.vm.taskTypeList.map(({ id }) => id)).toEqual(['tt-1'])
      wrapper.unmount()
    })

    it('keeps every task type and the all entry for a manager', async () => {
      const { wrapper } = await mountPage({
        getters: { getProductionTaskTypes: () => () => taskTypes }
      })

      expect(wrapper.vm.taskTypeList.map(({ id }) => id)).toEqual([
        '',
        'tt-1',
        'tt-2'
      ])
      wrapper.unmount()
    })

    it('keeps every task type for a supervisor without department', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...scopedGetters,
          user: () => ({ id: 'user-1', departments: [] })
        }
      })

      expect(wrapper.vm.taskTypeList.map(({ id }) => id)).toEqual([
        '',
        'tt-1',
        'tt-2'
      ])
      wrapper.unmount()
    })

    // The role can differ per production: a supervisor promoted to manager
    // on a production gets the full list there.
    it('follows the role held on the filtered production', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...scopedGetters,
          currentUserRoleForProduction: () => productionId =>
            productionId === 'prod-managed' ? 'manager' : 'supervisor'
        }
      })
      wrapper.vm.filters.productionId = 'prod-managed'

      expect(wrapper.vm.taskTypeList.map(({ id }) => id)).toEqual([
        '',
        'tt-1',
        'tt-2'
      ])
      wrapper.unmount()
    })

    it('requests the unassigned tasks of a department task type', async () => {
      const loadOpenTasks = vi.fn(() => emptyPage)
      const { wrapper } = await mountPage({
        getters: scopedGetters,
        actions: { loadOpenTasks }
      })

      await wrapper.vm.loadUnassignedTasks()

      expect(wrapper.vm.filters.taskTypeId).toBe('tt-1')
      expect(loadOpenTasks).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ task_type_id: 'tt-1' })
      )
      wrapper.unmount()
    })

    it('drops a task type filter that left the department scope', async () => {
      const loadOpenTasks = vi.fn(() => emptyPage)
      const { wrapper } = await mountPage({
        getters: scopedGetters,
        actions: { loadOpenTasks }
      })
      wrapper.vm.filters.taskTypeId = 'tt-2'

      await wrapper.vm.loadUnassignedTasks()

      expect(wrapper.vm.filters.taskTypeId).toBe('tt-1')
      expect(loadOpenTasks).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ task_type_id: 'tt-1' })
      )
      wrapper.unmount()
    })

    it('restarts the pagination when the filter is re-pointed', async () => {
      const loadOpenTasks = vi.fn(() => emptyPage)
      const { wrapper } = await mountPage({
        getters: scopedGetters,
        actions: { loadOpenTasks }
      })
      wrapper.vm.filters.taskTypeId = 'tt-2'
      wrapper.vm.unassignedTasksPage = 3

      await wrapper.vm.loadUnassignedTasks(true)

      expect(loadOpenTasks).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ page: 1, task_type_id: 'tt-1' })
      )
      wrapper.unmount()
    })

    it('skips the request when no task type is in scope', async () => {
      const loadOpenTasks = vi.fn()
      const { wrapper } = await mountPage({
        getters: {
          ...scopedGetters,
          getProductionTaskTypes: () => () => [lightingType]
        },
        actions: { loadOpenTasks }
      })
      wrapper.vm.unassignedTasks = [{ id: 'task-1' }]
      wrapper.vm.totalUnassignedTasks = 1
      wrapper.vm.selectedTaskIds = new Set(['task-1'])
      wrapper.vm.loading.hasMoreUnassignedTasks = true

      await wrapper.vm.loadUnassignedTasks()

      expect(loadOpenTasks).not.toHaveBeenCalled()
      expect(wrapper.vm.unassignedTasks).toEqual([])
      expect(wrapper.vm.totalUnassignedTasks).toBe(0)
      expect(wrapper.vm.selectedTaskIds.size).toBe(0)
      expect(wrapper.vm.loading.unassignedTasks).toBe(false)
      expect(wrapper.vm.loading.hasMoreUnassignedTasks).toBe(false)
      wrapper.unmount()
    })

    it('explains an empty scope in the panel', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...scopedGetters,
          getProductionTaskTypes: () => () => [lightingType]
        },
        renderStubDefaultSlot: true
      })
      wrapper.vm.isTaskSidePanelOpen = true
      await flushPromises()

      expect(wrapper.text()).toContain(
        'team_schedule.no_department_task_type'
      )
      expect(wrapper.text()).not.toContain('main.no_results')
      expect(
        wrapper.findComponent({ name: 'ComboboxTaskType' }).props('disabled')
      ).toBe(true)
      wrapper.unmount()
    })

    it('explains the missing role in the panel', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...scopedGetters,
          currentUserRoleForProduction: () => () => 'user'
        },
        renderStubDefaultSlot: true
      })
      wrapper.vm.isTaskSidePanelOpen = true
      await flushPromises()

      expect(wrapper.text()).toContain('team_schedule.no_assignment_role')
      expect(wrapper.text()).not.toContain(
        'team_schedule.no_department_task_type'
      )
      wrapper.unmount()
    })

    it('keeps a manager request unscoped', async () => {
      const loadOpenTasks = vi.fn(() => emptyPage)
      const { wrapper } = await mountPage({
        getters: { getProductionTaskTypes: () => () => taskTypes },
        actions: { loadOpenTasks }
      })

      await wrapper.vm.loadUnassignedTasks()

      expect(wrapper.vm.filters.taskTypeId).toBe(null)
      expect(loadOpenTasks).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ task_type_id: null })
      )
      wrapper.unmount()
    })

    it('falls back to all task types when the manager filter left the production', async () => {
      const loadOpenTasks = vi.fn(() => emptyPage)
      const { wrapper } = await mountPage({
        getters: { getProductionTaskTypes: () => () => taskTypes },
        actions: { loadOpenTasks }
      })
      wrapper.vm.filters.taskTypeId = 'tt-9'

      await wrapper.vm.loadUnassignedTasks()

      expect(wrapper.vm.filters.taskTypeId).toBe('')
      expect(loadOpenTasks).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ task_type_id: '' })
      )
      wrapper.unmount()
    })

    const buildItems = async (getters, projectId = 'prod-1') => {
      const { wrapper } = await mountPage({ getters })
      const person = { id: 'person-1', children: [] }
      const items = taskTypes.map(type =>
        wrapper.vm.buildTaskScheduleItem(person, {
          id: `task-${type.id}`,
          project_id: projectId,
          task_type_id: type.id,
          full_entity_name: 'SH01',
          start_date: '2026-09-01',
          due_date: '2026-09-05'
        })
      )
      wrapper.unmount()
      return items
    }

    it('keeps the bars of the other departments inert for a supervisor', async () => {
      const items = await buildItems(scopedGetters)

      expect(items.map(item => item.editable)).toEqual([true, false])
    })

    it('keeps every bar editable for a manager', async () => {
      const items = await buildItems({
        taskTypeMap: () => new Map(taskTypes.map(type => [type.id, type]))
      })

      expect(items.map(item => item.editable)).toEqual([true, true])
    })

    it('keeps every bar editable on a production the supervisor manages', async () => {
      const items = await buildItems(
        {
          ...scopedGetters,
          currentUserRoleForProduction: () => productionId =>
            productionId === 'prod-managed' ? 'manager' : 'supervisor'
        },
        'prod-managed'
      )

      expect(items.map(item => item.editable)).toEqual([true, true])
    })

    // Zou refuses an artist every reschedule and every assignment but a
    // self-assignment in their own department: the page keeps such a
    // production inert.
    it('keeps everything inert on a production where the supervisor is an artist', async () => {
      const artistGetters = {
        ...scopedGetters,
        currentUserRoleForProduction: () => productionId =>
          productionId === 'prod-artist' ? 'user' : 'supervisor'
      }
      const items = await buildItems(artistGetters, 'prod-artist')
      const { wrapper } = await mountPage({ getters: artistGetters })
      wrapper.vm.filters.productionId = 'prod-artist'

      expect(items.map(item => item.editable)).toEqual([false, false])
      expect(wrapper.vm.taskTypeList).toEqual([])
      expect(
        wrapper.vm.assignRule(
          { id: 'task-1', project_id: 'prod-artist', task_type_id: 'tt-1' },
          { id: 'person-1', departments: ['dep-1'] }
        )
      ).toBe('role')
      wrapper.unmount()
    })

    // Zou ignores the production role of an admin.
    it('never scopes an admin', async () => {
      const adminGetters = {
        ...scopedGetters,
        isCurrentUserAdmin: () => true,
        isCurrentUserManager: () => true,
        user: () => ({ id: 'user-1', role: 'admin', departments: ['dep-1'] })
      }
      const items = await buildItems(adminGetters)
      const { wrapper } = await mountPage({ getters: adminGetters })

      expect(items.map(item => item.editable)).toEqual([true, true])
      expect(wrapper.vm.taskTypeList.map(({ id }) => id)).toEqual([
        '',
        'tt-1',
        'tt-2'
      ])
      expect(
        wrapper.vm.assignRule(
          { id: 'task-1', project_id: 'prod-1', task_type_id: 'tt-2' },
          { id: 'person-1', departments: ['dep-2'] }
        )
      ).toBe(null)
      wrapper.unmount()
    })

    // Zou also wants the assignee to share a department with the supervisor.
    it('refuses a drop on a person outside the supervisor departments', async () => {
      const { wrapper } = await mountPage({ getters: scopedGetters })
      const task = { id: 'task-1', project_id: 'prod-1', task_type_id: 'tt-1' }

      expect(
        [['dep-1'], ['dep-1', 'dep-2'], ['dep-2'], []].map(departments =>
          wrapper.vm.assignRule(task, { id: 'person-1', departments })
        )
      ).toEqual([null, null, 'person', 'person'])
      wrapper.unmount()
    })

    // The panel list is scoped by its own production filter, so a task
    // outside the departments can still be dragged from an "All" listing.
    it('refuses a drop of a task outside the supervisor departments', async () => {
      const { wrapper } = await mountPage({ getters: scopedGetters })
      const task = { id: 'task-1', project_id: 'prod-1', task_type_id: 'tt-2' }

      expect(
        wrapper.vm.assignRule(task, {
          id: 'person-1',
          departments: ['dep-1', 'dep-2']
        })
      ).toBe('task_type')
      wrapper.unmount()
    })

    it('lets a manager drop on anyone', async () => {
      const { wrapper } = await mountPage()
      const task = { id: 'task-1', project_id: 'prod-1', task_type_id: 'tt-1' }

      expect(
        [['dep-2'], []].map(departments =>
          wrapper.vm.assignRule(task, { id: 'person-1', departments })
        )
      ).toEqual([null, null])
      wrapper.unmount()
    })

    it('hands the schedule its assign rule', async () => {
      const { wrapper } = await mountPage({
        getters: {
          ...scopedGetters,
          displayedPeople: () => [
            {
              id: 'person-1',
              name: 'Ann',
              active: true,
              departments: ['dep-1'],
              is_bot: false
            }
          ]
        }
      })
      await flushPromises()

      const rule = wrapper.findComponent(ScheduleStub).props('assignRule')
      expect(typeof rule).toBe('function')
      expect(rule).toBe(wrapper.vm.assignRule)
      wrapper.unmount()
    })
  })

  describe('preview-file:set-main socket handler', () => {
    // The unassigned tasks are enriched copies kept in component state, so
    // no store mutation can refresh their thumbnail.
    it('refreshes the thumbnail of the tasks of the entity', async () => {
      const { wrapper, handler } = await mountPage()
      wrapper.vm.unassignedTasks = [
        { id: 'task-1', entity_id: 'entity-1', entity_preview_file_id: '' },
        { id: 'task-2', entity_id: 'entity-1', entity_preview_file_id: 'old' },
        { id: 'task-3', entity_id: 'entity-2', entity_preview_file_id: 'old' }
      ]

      handler({ entity_id: 'entity-1', preview_file_id: 'preview-1' })

      expect(
        wrapper.vm.unassignedTasks.map(task => task.entity_preview_file_id)
      ).toEqual(['preview-1', 'preview-1', 'old'])
      wrapper.unmount()
    })

    it('is unregistered on unmount', async () => {
      const { wrapper, socket, handler } = await mountPage()
      wrapper.unmount()
      expect(socket.off).toHaveBeenCalledWith('preview-file:set-main', handler)
    })
  })

  describe('unassigned tasks', () => {
    it('closes their panel with the cross of the side panels', async () => {
      const { wrapper } = await mountPage({ renderStubDefaultSlot: true })
      wrapper.vm.toggleTaskSidePanel()
      await flushPromises()
      expect(wrapper.find('.side-column').exists()).toBe(true)

      await wrapper
        .find('.side-column')
        .findComponent({ name: 'SidePanelClose' })
        .trigger('click')

      expect(wrapper.find('.side-column').exists()).toBe(false)
      wrapper.unmount()
    })

    it('rounds the person days of an estimation', async () => {
      const loadOpenTasks = vi.fn(() => ({
        data: [{ id: 'task-1', estimation: 160 }],
        is_more: false,
        stats: { total: 1 }
      }))
      const { wrapper } = await mountPage({
        getters: { organisation: () => ({ hours_by_day: 8 }) },
        actions: { loadOpenTasks },
        renderStubDefaultSlot: true
      })

      wrapper.vm.toggleTaskSidePanel()
      await flushPromises()

      // 160 minutes are a third of an 8 hour day
      expect(wrapper.find('.task-item em').text()).toBe('0.33 main.man_days')
      wrapper.unmount()
    })
  })

  // A bar whose change Zou refuses goes back, and a line under the toolbar
  // says so.
  describe('refused changes', () => {
    const refuse = () => vi.fn(() => Promise.reject(buildRefusal(403)))
    const day = date => moment.utc(date)
    const span = bar => [bar.startDate, bar.endDate].map(date => date.format('YYYY-MM-DD'))
    const findError = wrapper => wrapper.findComponent(ErrorText)
    const emit = (wrapper, ...args) =>
      wrapper.findComponent(ScheduleStub).vm.$emit(...args)
    // the schedule shows once it has rows: one person
    const taskGetters = {
      displayedPeople: () => [
        {
          id: 'person-1',
          name: 'Ann',
          active: true,
          departments: [],
          is_bot: false
        }
      ],
      organisation: () => ({ hours_by_day: 8 }),
      taskTypeMap: () => new Map([[animationType.id, animationType]])
    }
    const taskActions = {
      getPersonsTasksDates: vi.fn(() => [
        {
          person_id: 'person-1',
          min_date: '2026-10-01',
          max_date: '2026-10-30',
          busy_periods: []
        }
      ])
    }

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    const buildRow = (id = 'person-1') => ({
      id,
      daysOff: [],
      expanded: true,
      startDate: day('2026-10-05'),
      endDate: day('2026-10-09'),
      children: []
    })

    // Moved by the widget from Monday 5 to Monday 12 October.
    const buildMovedBar = row => {
      const bar = {
        type: 'Task',
        id: 'task-1',
        name: 'SQ01 / SH010 / Animation',
        estimation: 0,
        startDate: day('2026-10-12'),
        endDate: day('2026-10-16'),
        _dragOrigStartDate: day('2026-10-05'),
        _dragOrigEndDate: day('2026-10-09'),
        _dragOrigEstimation: 0,
        parentElement: row
      }
      row.children = [bar]
      return bar
    }

    it('puts back a bar whose move Zou refuses, and its row', async () => {
      const { wrapper } = await mountPage({
        actions: { ...taskActions, updateTask: refuse() },
        getters: taskGetters
      })
      await flushPromises()
      const row = buildRow()
      const bar = buildMovedBar(row)
      // the row spans the bar where the drag left it
      row.startDate = day('2026-10-12')
      row.endDate = day('2026-10-16')

      emit(wrapper, 'item-changed', bar)
      await flushPromises()

      expect(span(bar)).toEqual(['2026-10-05', '2026-10-09'])
      expect(span(row)).toEqual(['2026-10-05', '2026-10-09'])
      expect(findError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"SQ01 / SH010 / Animation"}'
      )
      expect(findError(wrapper).classes()).toContain('has-text-centered')
      wrapper.unmount()
    })

    // The widget gives the task from the backlog the dates of the drop.
    const buildBacklogTask = () => ({
      id: 'task-1',
      type: 'Task',
      task_type_id: animationType.id,
      project_id: 'production-1',
      full_entity_name: 'SQ01 / SH010',
      estimation: 8 * 60,
      start_date: '2026-10-05',
      due_date: '2026-10-09'
    })

    const mountBacklog = async (task, actions) => {
      const { wrapper } = await mountPage({
        actions: {
          ...taskActions,
          fetchPersonTasks: vi.fn(() => []),
          loadOpenTasks: vi.fn(() => ({
            data: [task],
            is_more: false,
            stats: { total: 1 }
          })),
          ...actions
        },
        getters: taskGetters,
        renderStubDefaultSlot: true
      })
      wrapper.vm.toggleTaskSidePanel()
      await flushPromises()
      return wrapper
    }

    const backlogIds = wrapper => wrapper.vm.unassignedTasks.map(({ id }) => id)

    it('keeps in the backlog a task whose assignment Zou refuses', async () => {
      const task = buildBacklogTask()
      const updateTask = vi.fn()
      const wrapper = await mountBacklog(task, {
        assignSelectedTasks: refuse(),
        updateTask
      })
      const row = buildRow()

      emit(wrapper, 'item-drop', task, row)
      await flushPromises()

      expect(row.children).toEqual([])
      expect(backlogIds(wrapper)).toEqual(['task-1'])
      expect(updateTask).not.toHaveBeenCalled()
      expect(findError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"SQ01 / SH010 / Animation"}'
      )
      wrapper.unmount()
    })

    // Assigned, the task left the backlog: its row comes back from Zou with
    // the dates it kept.
    it('reloads the row of a dropped task whose dates Zou refuses', async () => {
      const task = buildBacklogTask()
      const fetchPersonTasks = vi.fn(() => [])
      const wrapper = await mountBacklog(task, {
        assignSelectedTasks: vi.fn(() => Promise.resolve()),
        fetchPersonTasks,
        updateTask: refuse()
      })
      const row = buildRow()

      emit(wrapper, 'item-drop', task, row)
      await flushPromises()

      expect(backlogIds(wrapper)).toEqual([])
      expect(fetchPersonTasks).toHaveBeenCalled()
      expect(row.children).toEqual([])
      expect(findError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"SQ01 / SH010 / Animation"}'
      )
      wrapper.unmount()
    })

    // A drag reassigns as it crosses the rows of the people: the rows come
    // back from Zou once the drag is over.
    it('reloads after the drop the row of a reassignment Zou refuses', async () => {
      const fetchPersonTasks = vi.fn(() => [])
      const { wrapper } = await mountPage({
        actions: {
          ...taskActions,
          assignSelectedTasks: refuse(),
          fetchPersonTasks,
          unassignPersonFromTask: vi.fn(() => Promise.resolve())
        },
        getters: taskGetters
      })
      await flushPromises()
      const from = buildRow('person-1')
      const to = buildRow('person-2')
      const bar = buildMovedBar(to)
      wrapper.findComponent(ScheduleStub).vm.isEditingDates = true

      emit(wrapper, 'item-unassign', bar, from)
      emit(wrapper, 'item-assign', bar, to)
      await flushPromises()
      expect(fetchPersonTasks).not.toHaveBeenCalled()

      wrapper.findComponent(ScheduleStub).vm.isEditingDates = false
      await flushPromises()

      expect(fetchPersonTasks).toHaveBeenCalledTimes(1)
      expect(fetchPersonTasks.mock.calls[0][1]).toBe('person-2')
      expect(findError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"SQ01 / SH010 / Animation"}'
      )
      wrapper.unmount()
    })
  })
})
