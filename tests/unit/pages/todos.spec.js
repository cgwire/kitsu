import moment from 'moment-timezone'
import { nextTick } from 'vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

const taskInfo = vi.hoisted(() => {
  const state = { loaded: false }
  state.mockModule = async () => {
    const { defineComponent, h } = await import('vue')
    state.loaded = true
    return {
      default: defineComponent({
        name: 'TaskInfo',
        props: {
          task: { type: Object, default: null },
          withActions: { type: Boolean, default: false }
        },
        setup: () => () => h('div')
      })
    }
  }
  return state
})

vi.mock('@/components/sides/TaskInfo.vue', () => taskInfo.mockModule())

// Pre-load the real store to avoid circular-import race from child components.
import '@/lib/auth'

import { markRequestFailure } from '@/lib/errors'
import { getToday } from '@/lib/timesheet'

import TimesheetList from '@/components/lists/TimesheetList.vue'
import PeopleQuotaInfo from '@/components/sides/PeopleQuotaInfo.vue'
import PeopleTimesheetInfo from '@/components/sides/PeopleTimesheetInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import ProductivityChart from '@/components/widgets/ProductivityChart.vue'
import UserCalendar from '@/components/widgets/UserCalendar.vue'
import Todos from '@/components/pages/Todos.vue'

import { buildSearchQueryListStub } from '../fixtures/search-query-list'

const feedbackStatus = { id: 'status-1', is_feedback_request: true }
const wipStatus = { id: 'status-2', is_feedback_request: false }

// Distinct due dates keep the priority sort deterministic.
const pendingTask = {
  id: 'task-1',
  task_status_id: feedbackStatus.id,
  priority: 0,
  due_date: '2026-01-01'
}
const wipTask = {
  id: 'task-2',
  task_status_id: wipStatus.id,
  priority: 0,
  due_date: '2026-01-02'
}
// A status created after the context load is missing from the map.
const unknownStatusTask = {
  id: 'task-3',
  task_status_id: 'status-3',
  priority: 0,
  due_date: '2026-01-03'
}

const taskStatusMap = new Map([
  [feedbackStatus.id, feedbackStatus],
  [wipStatus.id, wipStatus]
])

const SearchFieldStub = {
  props: ['focusOptions'],
  template: '<div />',
  methods: {
    getValue: () => '',
    setValue: () => {}
  }
}

const TodosListStub = {
  template: '<div />',
  methods: {
    resizeHeaders: () => {},
    setScrollPosition: () => {}
  }
}

const DayOffListStub = {
  props: ['daysOff', 'dayOffError', 'isDayOffSaving', 'isError'],
  template: '<div />',
  methods: {
    closeSetDayOffModal: () => {},
    closeUnsetDayOffModal: () => {}
  }
}

const mountPage = async (
  todos,
  {
    actions = {},
    component = Todos,
    errorHandler,
    getters = {},
    onRouter = () => {},
    props = {},
    query = {},
    socket = { on: vi.fn(), off: vi.fn() },
    stubs = {},
    timeSpentDate = moment().format('YYYY-MM-DD')
  } = {}
) => {
  const store = createStore({
    state: () => ({ timeSpentDate }),
    getters: {
      displayedDoneTasks: () => [],
      displayedTodos: () => todos,
      doneSelectionGrid: () => ({}),
      firstDayOfWeek: () => 1,
      getProductionTaskStatuses: () => () => [],
      isTodosLoading: () => false,
      isTodosLoadingError: () => false,
      nbSelectedTasks: () => 0,
      openProductions: () => [],
      productionMap: () => new Map(),
      selectedTasks: () => new Map(),
      taskStatuses: () => [],
      taskStatusMap: () => taskStatusMap,
      taskTypeMap: () => new Map(),
      timeSpentDate: state => state.timeSpentDate,
      timeSpentMap: () => new Map(),
      timeSpentTotal: () => 0,
      todoListScrollPosition: () => 0,
      todoSearchQueries: () => [],
      todoSelectionGrid: () => ({}),
      user: () => ({ id: 'user-1' }),
      ...getters
    },
    mutations: {
      USER_LOAD_TIME_SPENTS_END: (state, { date }) => {
        state.timeSpentDate = date
      }
    },
    actions: {
      clearSelectedTasks: vi.fn(),
      loadAggregatedPersonDaysOff: vi.fn(() => []),
      loadDoneTasks: vi.fn(),
      loadTodos: vi.fn(),
      loadUserTimeSpentsByPeriod: vi.fn(() => []),
      setTodosSearch: vi.fn(),
      ...actions
    }
  })
  const router = createRouter({
    history: createWebHashHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }]
  })
  await router.push({ path: '/', query })
  onRouter(router)
  // Attached: isVisible() reads the computed style, which a detached tree
  // lacks.
  const wrapper = shallowMount(component, {
    attachTo: document.body,
    props,
    global: {
      config: { errorHandler },
      plugins: [
        store,
        router,
        {
          install: app => {
            app.config.globalProperties.$socket = socket
          }
        }
      ],
      stubs: {
        DayOffList: DayOffListStub,
        SearchField: SearchFieldStub,
        TodosList: TodosListStub,
        ...stubs
      }
    }
  })
  await nextTick()
  return wrapper
}

// The task panel stays loaded once a page loads it: a test of its loading
// mounts a copy of the page that has not loaded it yet. A page of an earlier
// test can still be loading it, and vi.resetModules() keeps the mocked
// module of an earlier import: let them settle, then mock it again.
const loadUnloadedPage = async () => {
  await flushPromises()
  await vi.dynamicImportSettled()
  vi.resetModules()
  taskInfo.loaded = false
  vi.doMock('@/components/sides/TaskInfo.vue', () => taskInfo.mockModule())
  return (await import('@/components/pages/Todos.vue')).default
}

describe('Todos page', () => {
  it('leaves the task panel to the first task click when offline', async () => {
    const component = await loadUnloadedPage()
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    try {
      const wrapper = await mountPage([], { component })
      await flushPromises()
      await vi.dynamicImportSettled()

      expect(taskInfo.loaded).toBe(false)
      wrapper.unmount()
    } finally {
      onLine.mockRestore()
    }
  })

  it('loads the task panel once the list is loaded, not with the page', async () => {
    let answerTodos = null
    const wrapper = await mountPage([], {
      component: await loadUnloadedPage(),
      actions: {
        loadTodos: () =>
          new Promise(resolve => {
            answerTodos = resolve
          })
      }
    })
    await flushPromises()
    expect(taskInfo.loaded).toBe(false)

    answerTodos()
    await flushPromises()
    await vi.dynamicImportSettled()

    expect(taskInfo.loaded).toBe(true)
    wrapper.unmount()
  })

  it('closes the task panel with the cross of the side panels', async () => {
    const clearSelectedTasks = vi.fn()
    const wrapper = await mountPage([wipTask], {
      actions: { clearSelectedTasks },
      getters: {
        nbSelectedTasks: () => 1,
        selectedTasks: () => new Map([[wipTask.id, wipTask]])
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()
    clearSelectedTasks.mockClear()

    await wrapper
      .find('.side-column')
      .findComponent({ name: 'SidePanelClose' })
      .trigger('click')

    expect(clearSelectedTasks).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('shows the selected task in the panel', async () => {
    const wrapper = await mountPage([wipTask], {
      getters: {
        nbSelectedTasks: () => 1,
        selectedTasks: () => new Map([[wipTask.id, wipTask]])
      },
      stubs: {
        TaskInfo: {
          name: 'TaskInfo',
          props: { task: { type: Object, default: null } },
          template: '<div />'
        }
      }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(wrapper.findComponent({ name: 'TaskInfo' }).props('task')).toEqual(
      wipTask
    )
    wrapper.unmount()
  })

  // The filters and the header of the tab below form one panel
  it.each(['timesheets', 'calendar', 'productivity'])(
    'attaches the filters to the header of the %s tab',
    async section => {
      const wrapper = await mountPage([], {
        props: { withProductivity: true },
        query: { section }
      })
      expect(wrapper.find('.todos-filters').classes()).toContain('is-attached')
      wrapper.unmount()
    }
  )

  // the autofocus would scroll a phone page down to the search
  it('focuses the search without scrolling the page', async () => {
    const wrapper = await mountPage([])
    expect(wrapper.findComponent(SearchFieldStub).props('focusOptions')).toEqual(
      { preventScroll: true }
    )
    wrapper.unmount()
  })

  describe('on a phone', () => {
    const mockPhone = matches =>
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches,
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )

    afterEach(() => vi.unstubAllGlobals())

    it('hides the pending and validated tabs', async () => {
      mockPhone(true)
      const wrapper = await mountPage([])
      const names = wrapper
        .findComponent(RouteSectionTabs)
        .props('tabs')
        .map(tab => tab.name)
      expect(names).not.toContain('pending')
      expect(names).not.toContain('done')
      expect(names).toContain('timesheets')
      wrapper.unmount()
    })

    it('leaves the validated tab when the screen shrinks', async () => {
      const phone = {
        matches: false,
        addEventListener: (_, listener) => (phone.onChange = listener),
        removeEventListener: () => {}
      }
      vi.stubGlobal(
        'matchMedia',
        vi.fn(query =>
          query === '(max-width: 768px)'
            ? phone
            : { matches: false, addEventListener: () => {} }
        )
      )
      const wrapper = await mountPage([], { query: { section: 'done' } })
      expect(wrapper.vm.currentSection).toBe('done')
      phone.matches = true
      phone.onChange()
      await nextTick()
      expect(wrapper.vm.currentSection).toBe('todos')
      wrapper.unmount()
    })

    it('keeps every tab on a large screen', async () => {
      mockPhone(false)
      const wrapper = await mountPage([])
      const names = wrapper
        .findComponent(RouteSectionTabs)
        .props('tabs')
        .map(tab => tab.name)
      expect(names).toContain('pending')
      expect(names).toContain('done')
      wrapper.unmount()
    })

    // the funnel toggle of the other pages, next to the search
    it('folds the filters until the funnel opens them', async () => {
      mockPhone(true)
      const wrapper = await mountPage([])
      const filters = wrapper.find('.todos-filters')
      const toggle = wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.classes('filters-toggle'))
      expect(filters.classes()).toContain('collapsed')
      expect(toggle.props('icon')).toBe('funnel')
      await toggle.vm.$emit('click')
      expect(filters.classes()).not.toContain('collapsed')
      wrapper.unmount()
    })

    // a tablet takes the header of a phone, and keeps every tab
    it('folds the filters on a tablet too', async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(query => ({
          matches: query === '(max-width: 1024px)',
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const wrapper = await mountPage([])
      const names = wrapper
        .findComponent(RouteSectionTabs)
        .props('tabs')
        .map(tab => tab.name)

      expect(wrapper.find('.todos-filters').classes()).toContain('collapsed')
      expect(names).toContain('pending')
      wrapper.unmount()
    })

    // Folded, they hide the list that holds the search filter modal.
    it('unfolds the filters on Save', async () => {
      mockPhone(true)
      const wrapper = await mountPage([], {
        stubs: { SearchQueryList: buildSearchQueryListStub() }
      })

      await wrapper.findComponent(SearchFieldStub).vm.$emit('save', 'late')

      expect(wrapper.find('.todos-filters').classes()).not.toContain(
        'collapsed'
      )
      wrapper.unmount()
    })
  })

  // The page keeps the picked filters in the local storage
  afterEach(() => {
    localStorage.removeItem('todos:filters')
    localStorage.removeItem('todos:section')
  })

  describe('filters in the URL', () => {
    const combo = (wrapper, label) =>
      wrapper
        .findAllComponents(ComboboxStyled)
        .find(c => c.props('label') === label)

    it('reads the filters from the URL', async () => {
      const wrapper = await mountPage([], {
        query: { taskTypeId: 'type-2', due: 'due_previous_week', sort: 'due_date' }
      })
      expect(wrapper.findComponent(ComboboxTaskType).props('modelValue')).toBe(
        'type-2'
      )
      expect(combo(wrapper, 'tasks.fields.due_date').props('modelValue')).toBe(
        'due_previous_week'
      )
      expect(combo(wrapper, 'main.sorted_by').props('modelValue')).toBe(
        'due_date'
      )
      wrapper.unmount()
    })

    it('falls back on the filters picked last time', async () => {
      localStorage.setItem(
        'todos:filters',
        JSON.stringify({ taskTypeId: 'type-3', due: 'due_this_week' })
      )
      const wrapper = await mountPage([], { query: { due: 'all_tasks' } })
      expect(wrapper.findComponent(ComboboxTaskType).props('modelValue')).toBe(
        'type-3'
      )
      expect(combo(wrapper, 'tasks.fields.due_date').props('modelValue')).toBe(
        'all_tasks'
      )
      wrapper.unmount()
    })

    it('writes the picked filters in the URL', async () => {
      const wrapper = await mountPage([])
      // the page ends its setup with a search navigation
      await flushPromises()
      await wrapper
        .findComponent(ComboboxTaskType)
        .vm.$emit('update:modelValue', 'type-1')
      await combo(wrapper, 'tasks.fields.due_date').vm.$emit(
        'update:modelValue',
        'due_this_week'
      )
      await combo(wrapper, 'main.sorted_by').vm.$emit(
        'update:modelValue',
        'entity_name'
      )
      await flushPromises()
      expect(wrapper.vm.$route.query).toMatchObject({
        taskTypeId: 'type-1',
        due: 'due_this_week',
        sort: 'entity_name'
      })
      expect(JSON.parse(localStorage.getItem('todos:filters'))).toMatchObject({
        taskTypeId: 'type-1',
        due: 'due_this_week',
        sort: 'entity_name'
      })
      wrapper.unmount()
    })
  })

  describe('due date filter', () => {
    // Thursday 3 December, in weeks from Monday: the Sunday before is last
    // week. A week from Sunday would leave it out, one from today would add
    // the Tuesday.
    const thisWeekTask = { ...wipTask, id: 'task-6', due_date: '2026-12-01' }
    const lastWeekTask = { ...wipTask, id: 'task-7', due_date: '2026-11-29' }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 11, 3, 12))
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('keeps the tasks due last week', async () => {
      const wrapper = await mountPage([thisWeekTask, lastWeekTask])
      const combo = wrapper
        .findAllComponents(ComboboxStyled)
        .find(c => c.props('label') === 'tasks.fields.due_date')
      expect(combo.props('options').map(option => option.value)).toContain(
        'due_previous_week'
      )
      await combo.vm.$emit('update:modelValue', 'due_previous_week')
      expect(wrapper.vm.notPendingTasks).toEqual([lastWeekTask])
      wrapper.unmount()
    })
  })

  describe('task type filter', () => {
    const modeling = { id: 'type-1', name: 'Modeling' }
    const rigging = { id: 'type-2', name: 'Rigging' }
    const layout = { id: 'type-3', name: 'Layout' }
    const modelingTask = { ...wipTask, id: 'task-4', task_type_id: 'type-1' }
    const riggingTask = { ...wipTask, id: 'task-5', task_type_id: 'type-2' }
    const taskTypeMap = new Map(
      [modeling, rigging, layout].map(taskType => [taskType.id, taskType])
    )

    it('offers the task types of the tasks only', async () => {
      const wrapper = await mountPage([modelingTask, riggingTask], {
        getters: { taskTypeMap: () => taskTypeMap }
      })
      const ids = wrapper
        .findComponent(ComboboxTaskType)
        .props('taskTypeList')
        .map(taskType => taskType.id)
      expect(ids).toEqual(['', 'type-1', 'type-2'])
      wrapper.unmount()
    })

    it('keeps the tasks of the picked task type', async () => {
      const wrapper = await mountPage([modelingTask, riggingTask], {
        getters: { taskTypeMap: () => taskTypeMap }
      })
      await wrapper
        .findComponent(ComboboxTaskType)
        .vm.$emit('update:modelValue', 'type-2')
      expect(wrapper.vm.notPendingTasks).toEqual([riggingTask])
      wrapper.unmount()
    })
  })

  describe('pendingTasks', () => {
    it('keeps the tasks waiting for a feedback', async () => {
      const wrapper = await mountPage([pendingTask, wipTask])
      expect(wrapper.vm.pendingTasks).toEqual([pendingTask])
      wrapper.unmount()
    })

    it('ignores a task whose status is missing from the map', async () => {
      const wrapper = await mountPage([pendingTask, unknownStatusTask])
      expect(wrapper.vm.pendingTasks).toEqual([pendingTask])
      wrapper.unmount()
    })
  })

  describe('notPendingTasks', () => {
    it('keeps the tasks not waiting for a feedback', async () => {
      const wrapper = await mountPage([pendingTask, wipTask])
      expect(wrapper.vm.notPendingTasks).toEqual([wipTask])
      wrapper.unmount()
    })

    it('keeps a task whose status is missing from the map', async () => {
      const wrapper = await mountPage([wipTask, unknownStatusTask])
      expect(wrapper.vm.notPendingTasks).toEqual([wipTask, unknownStatusTask])
      wrapper.unmount()
    })
  })

  describe('days off', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    // The Vue error handler reports to Sentry, and the search setup of the
    // page runs after the days off load.
    it('finishes its setup when the days off are refused', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = new Error('403 Forbidden')
      const errorHandler = vi.fn()
      const setTodosSearch = vi.fn()
      const wrapper = await mountPage([], {
        actions: {
          loadAggregatedPersonDaysOff: () => Promise.reject(error),
          setTodosSearch
        },
        errorHandler
      })
      await flushPromises()

      expect(errorHandler).not.toHaveBeenCalled()
      expect(consoleError).toHaveBeenCalledWith(error)
      expect(setTodosSearch).toHaveBeenCalled()
      expect(wrapper.vm.daysOff).toEqual([])
      wrapper.unmount()
    })

    it('shows the load error in the day off tab', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const wrapper = await mountPage([], {
        actions: {
          loadAggregatedPersonDaysOff: () =>
            Promise.reject(new Error('403 Forbidden'))
        },
        query: { section: 'daysoff' }
      })
      await flushPromises()

      expect(wrapper.findComponent(DayOffListStub).props('isError')).toBe(true)
      wrapper.unmount()
    })

    it('clears the load error once the days off load again', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const dayOff = {
        id: 'day-off-1',
        date: '2026-10-01',
        end_date: '2026-10-01'
      }
      const loadAggregatedPersonDaysOff = vi
        .fn()
        .mockRejectedValueOnce(new Error('403 Forbidden'))
        .mockResolvedValue([dayOff])
      const wrapper = await mountPage([], {
        actions: { loadAggregatedPersonDaysOff, setDayOff: vi.fn() },
        query: { section: 'daysoff' }
      })
      await flushPromises()
      const dayOffList = wrapper.findComponent(DayOffListStub)

      dayOffList.vm.$emit('set-day-off', dayOff)
      await flushPromises()

      expect(dayOffList.props('isError')).toBe(false)
      expect(dayOffList.props('daysOff')).toEqual([dayOff])
      wrapper.unmount()
    })

    // The lists clear the error of a refused confirm each time they open a
    // day-off form
    it.each([
      ['daysoff', DayOffListStub],
      ['timesheets', TimesheetList]
    ])(
      'lets the %s list clear a refused day off error',
      async (section, list) => {
        const message = 'Day off already exists for this period'
        const wrapper = await mountPage([], {
          actions: { setDayOff: () => Promise.reject({ body: { message } }) },
          query: { section }
        })
        await flushPromises()
        const dayOffList = wrapper.findComponent(list)

        dayOffList.vm.$emit('set-day-off', { date: '2026-10-01' })
        await flushPromises()
        expect(dayOffList.props('dayOffError')).toBe(message)
        dayOffList.vm.$emit('update:day-off-error', false)
        await nextTick()

        expect(dayOffList.props('dayOffError')).toBe(false)
        wrapper.unmount()
      }
    )

    // They also leave a form still being saved, to open another one
    it.each([
      ['daysoff', DayOffListStub],
      ['timesheets', TimesheetList]
    ])('tells the %s list when a day off is saving', async (section, list) => {
      let refuse
      const setDayOff = () =>
        new Promise((resolve, reject) => {
          refuse = reject
        })
      const wrapper = await mountPage([], {
        actions: { setDayOff },
        query: { section }
      })
      await flushPromises()
      const dayOffList = wrapper.findComponent(list)
      const save = async () => {
        dayOffList.vm.$emit('set-day-off', { date: '2026-10-01' })
        await nextTick()
      }

      await save()
      expect(dayOffList.props('isDayOffSaving')).toBe(true)
      dayOffList.vm.$emit('update:is-day-off-saving', false)
      await nextTick()
      expect(dayOffList.props('isDayOffSaving')).toBe(false)

      await save()
      expect(dayOffList.props('isDayOffSaving')).toBe(true)
      refuse(new Error('Down'))
      await flushPromises()
      expect(dayOffList.props('isDayOffSaving')).toBe(false)
    })
  })

  // Zou sends one event per task assigned to the user.
  describe('assignations', () => {
    const emitAssignations = (socket, count) => {
      const [, onAssignation] = socket.on.mock.calls.find(
        ([event]) => event === 'task:assign'
      )
      Array.from({ length: count }, (_, index) =>
        onAssignation({ person_id: 'user-1', task_id: `task-${index}` })
      )
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    it('drops the reload once the page is left', async () => {
      const socket = { on: vi.fn(), off: vi.fn() }
      const loadTodos = vi.fn()
      const wrapper = await mountPage([], { actions: { loadTodos }, socket })
      await flushPromises()
      loadTodos.mockClear()
      vi.useFakeTimers()

      emitAssignations(socket, 1)
      wrapper.unmount()
      await vi.advanceTimersByTimeAsync(500)

      expect(loadTodos).not.toHaveBeenCalled()
    })

    it('reloads the tasks once after a burst of assignations', async () => {
      const socket = { on: vi.fn(), off: vi.fn() }
      const loadTodos = vi.fn()
      const wrapper = await mountPage([], { actions: { loadTodos }, socket })
      await flushPromises()
      loadTodos.mockClear()
      vi.useFakeTimers()

      emitAssignations(socket, 10)
      await vi.advanceTimersByTimeAsync(499)
      expect(loadTodos).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)

      expect(loadTodos).toHaveBeenCalledTimes(1)
      expect(loadTodos).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ forced: true })
      )
      wrapper.unmount()
    })
  })

  describe('time spent', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('logs a time spent that fails to save', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = new Error('404 Not Found')
      const wrapper = await mountPage([], {
        actions: { setTimeSpent: () => Promise.reject(error) },
        query: { section: 'timesheets' }
      })
      await flushPromises()

      wrapper
        .findComponent(TimesheetList)
        .vm.$emit('time-spent-change', { taskId: 'task-1', duration: 2 })
      await flushPromises()

      expect(consoleError).toHaveBeenCalledWith(error)
      wrapper.unmount()
    })

    // Each read answers on demand, and commits its day as the store does
    const deferReads = () => {
      const reads = []
      const loadUserTimeSpents = vi.fn(
        ({ commit }, { date }) =>
          new Promise((resolve, reject) => {
            reads.push({
              date,
              answer: () => {
                commit('USER_LOAD_TIME_SPENTS_END', { date, timeSpents: [] })
                resolve()
              },
              fail: reject
            })
          })
      )
      return { loadUserTimeSpents, reads }
    }

    const mountTimesheet = async (options = {}) => {
      const { loadUserTimeSpents, reads } = deferReads()
      const wrapper = await mountPage([], {
        ...options,
        actions: { loadUserTimeSpents, ...options.actions },
        query: { section: 'timesheets', ...options.query }
      })
      await flushPromises()
      return { list: wrapper.findComponent(TimesheetList), reads, wrapper }
    }

    const readDays = reads => reads.map(({ date }) => date)

    it('keeps the timesheet loading until the day picked last is read', async () => {
      const { list, reads, wrapper } = await mountTimesheet()

      list.vm.$emit('date-changed', new Date(2026, 7, 4))
      list.vm.$emit('date-changed', new Date(2026, 7, 3))
      await flushPromises()
      reads[0].answer()
      await flushPromises()

      expect(list.props('isLoading')).toBe(true)

      reads[1].answer()
      await flushPromises()

      expect(list.props('isLoading')).toBe(false)
      wrapper.unmount()
    })

    // A day read from the URL, after a calendar click or Back, ends the
    // loading as a step does.
    it('ends the timesheet loading once the day of the URL is read', async () => {
      const { list, reads, wrapper } = await mountTimesheet()

      list.vm.$emit('date-changed', new Date(2026, 7, 4))
      await flushPromises()
      await wrapper.vm.$router.push({
        query: { ...wrapper.vm.$route.query, day: '2026-08-02' }
      })
      await flushPromises()
      reads.forEach(read => read.answer())
      await flushPromises()

      expect(readDays(reads)).toEqual(['2026-08-04', '2026-08-02'])
      expect(list.props('isLoading')).toBe(false)
      wrapper.unmount()
    })

    // The tasks kept from an earlier visit come without a read of the day:
    // the store can still hold the time spents of the day shown then.
    it('reads the day shown when the store holds another day', async () => {
      const { list, reads, wrapper } = await mountTimesheet({
        timeSpentDate: '2026-08-04'
      })

      expect(readDays(reads)).toEqual([moment().format('YYYY-MM-DD')])
      expect(list.props('isLoading')).toBe(true)

      reads[0].answer()
      await flushPromises()

      expect(list.props('isLoading')).toBe(false)
      wrapper.unmount()
    })

    it('does not read again the day the tasks load read', async () => {
      const { reads, wrapper } = await mountTimesheet()

      expect(reads).toEqual([])
      wrapper.unmount()
    })

    it('says that the time spents of the day could not be read', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const failure = new Error('timeout')
      markRequestFailure(failure)
      const { list, reads, wrapper } = await mountTimesheet()

      list.vm.$emit('date-changed', new Date(2026, 7, 4))
      await flushPromises()
      reads[0].fail(failure)
      await flushPromises()

      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(list.props('isLoading')).toBe(true)
      expect(list.props('isError')).toBe(true)

      list.vm.$emit('date-changed', new Date(2026, 7, 3))
      await flushPromises()

      expect(list.props('isError')).toBe(false)

      reads[1].answer()
      await flushPromises()

      expect(list.props('isLoading')).toBe(false)

      // a new read of the day that failed
      list.vm.$emit('date-changed', new Date(2026, 7, 4))
      await flushPromises()

      expect(list.props('isLoading')).toBe(true)
      expect(list.props('isError')).toBe(false)
      wrapper.unmount()
    })

    // Two steps whose reads both fail, the one of the day shown first
    it('keeps saying that the day shown could not be read', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const failure = new Error('timeout')
      markRequestFailure(failure)
      const { list, reads, wrapper } = await mountTimesheet()

      list.vm.$emit('date-changed', new Date(2026, 7, 4))
      list.vm.$emit('date-changed', new Date(2026, 7, 3))
      await flushPromises()
      reads[1].fail(failure)
      await flushPromises()
      reads[0].fail(failure)
      await flushPromises()

      expect(readDays(reads)).toEqual(['2026-08-04', '2026-08-03'])
      expect(consoleError).toHaveBeenCalledTimes(2)
      expect(list.props('isLoading')).toBe(true)
      expect(list.props('isError')).toBe(true)
      wrapper.unmount()
    })

    // The day of the URL is read twice on a reload: by the page and with the
    // tasks.
    it('shows the day read with the tasks when its other read fails', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const failure = new Error('timeout')
      markRequestFailure(failure)
      const loadTodos = vi.fn(({ commit }, { date }) =>
        commit('USER_LOAD_TIME_SPENTS_END', { date, timeSpents: [] })
      )
      const { list, reads, wrapper } = await mountTimesheet({
        actions: { loadTodos },
        query: { day: '2026-08-02' }
      })

      reads[0].fail(failure)
      await flushPromises()

      expect(readDays(reads)).toEqual(['2026-08-02'])
      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(list.props('isLoading')).toBe(false)
      expect(list.props('isError')).toBe(false)
      wrapper.unmount()
    })
  })

  it('loads the calendar time spents from the user route', async () => {
    const loadUserTimeSpentsByPeriod = vi.fn(() => [])
    const wrapper = await mountPage([], {
      actions: { loadUserTimeSpentsByPeriod },
      query: { section: 'calendar' }
    })
    wrapper
      .findComponent(UserCalendar)
      .vm.$emit('dates-changed', { start: '2026-10-01', end: '2026-10-31' })
    await flushPromises()
    expect(loadUserTimeSpentsByPeriod.mock.calls[0][1]).toEqual({
      startDate: '2026-10-01',
      endDate: '2026-10-31'
    })
    wrapper.unmount()
  })

  describe('productivity tab', () => {
    const mountProductivity = (query = {}, options = {}) =>
      mountPage([], {
        ...options,
        props: { withProductivity: true },
        actions: {
          loadAggregatedPersonTimeSpents: vi.fn(() => []),
          loadUserTimeSpentsByPeriod: vi.fn(() => []),
          ...options.actions
        },
        query: { section: 'productivity', ...query }
      })

    it('is a tab of the page', async () => {
      const wrapper = await mountProductivity()
      const names = wrapper
        .findComponent(RouteSectionTabs)
        .props('tabs')
        .map(tab => tab.name)
      expect(names).toContain('productivity')
      expect(wrapper.vm.currentSection).toBe('productivity')
      expect(wrapper.findComponent(ProductivityChart).exists()).toBe(true)
      wrapper.unmount()
    })

    it('loads the time spents of the period of the URL', async () => {
      const loadUserTimeSpentsByPeriod = vi.fn(() => [{ duration: 60 }])
      const wrapper = await mountProductivity(
        { view: 'day', year: '2026', month: '2' },
        { actions: { loadUserTimeSpentsByPeriod } }
      )
      await flushPromises()
      expect(loadUserTimeSpentsByPeriod.mock.calls[0][1]).toEqual({
        startDate: '2026-02-01',
        endDate: '2026-02-28'
      })
      const chart = wrapper.findComponent(ProductivityChart)
      expect(chart.props()).toMatchObject({
        level: 'day',
        year: 2026,
        month: 2,
        timeSpents: [{ duration: 60 }]
      })
      wrapper.unmount()
    })

    it('hides the filters that do not apply', async () => {
      const wrapper = await mountProductivity()
      expect(wrapper.find('.search-field-column').isVisible()).toBe(false)
      expect(wrapper.find('.query-list').isVisible()).toBe(false)
      const combos = wrapper.findAllComponents(ComboboxStyled)
      expect(combos.every(combo => !combo.isVisible())).toBe(true)
      expect(wrapper.findComponent(ComboboxTaskType).isVisible()).toBe(true)
      wrapper.unmount()
    })

    it('drops the selected period when the view changes', async () => {
      const wrapper = await mountProductivity({ view: 'day', period: '5' })
      await flushPromises()
      wrapper.findComponent(ProductivityChart).vm.$emit('level-changed', 'week')
      await flushPromises()
      expect(wrapper.vm.$route.query.view).toBe('week')
      expect(wrapper.vm.$route.query.period).toBeUndefined()
      wrapper.unmount()
    })

    it('keeps the month up to today in the current year', async () => {
      const today = getToday()
      const wrapper = await mountProductivity({
        year: String(today.year - 1),
        month: '12',
        period: '3'
      })
      await flushPromises()
      wrapper
        .findComponent(ProductivityChart)
        .vm.$emit('period-changed', { year: today.year, month: 12 })
      await flushPromises()
      expect(wrapper.vm.$route.query).toMatchObject({
        year: String(today.year),
        month: String(today.month)
      })
      expect(wrapper.vm.$route.query.period).toBeUndefined()
      wrapper.unmount()
    })

    it('opens the person panel on the clicked column', async () => {
      const loadAggregatedPersonTimeSpents = vi.fn(() => [
        { id: 'task-1', duration: 60, task_type_id: 'type-1' },
        { id: 'task-2', duration: 0, task_type_id: 'type-1' },
        { id: 'task-3', duration: 30, task_type_id: 'type-2' }
      ])
      const wrapper = await mountProductivity(
        { view: 'day', year: '2026', month: '2', taskTypeId: 'type-1' },
        { actions: { loadAggregatedPersonTimeSpents } }
      )
      await flushPromises()
      expect(wrapper.findComponent(PeopleTimesheetInfo).exists()).toBe(false)

      wrapper.findComponent(ProductivityChart).vm.$emit('column-selected', 5)
      await flushPromises()

      expect(wrapper.vm.$route.query.period).toBe('5')
      expect(loadAggregatedPersonTimeSpents.mock.calls[0][1]).toMatchObject({
        personId: 'user-1',
        detailLevel: 'day',
        year: 2026,
        month: 2,
        day: 5
      })
      const panel = wrapper.findComponent(PeopleTimesheetInfo)
      expect(panel.props()).toMatchObject({
        level: 'day',
        year: 2026,
        month: 2,
        day: 5,
        tasks: [{ id: 'task-1', duration: 60, task_type_id: 'type-1' }]
      })
      expect(wrapper.findComponent(ProductivityChart).props('selectedIndex')).toBe(
        5
      )
      wrapper.unmount()
    })

    it('passes the week of a week column to the panel', async () => {
      const loadAggregatedPersonDaysOff = vi.fn(() => [])
      const wrapper = await mountProductivity(
        { view: 'week', year: '2026', period: '12' },
        { actions: { loadAggregatedPersonDaysOff } }
      )
      await flushPromises()
      expect(wrapper.findComponent(PeopleTimesheetInfo).props()).toMatchObject(
        { level: 'week', year: 2026, week: 12 }
      )
      expect(loadAggregatedPersonDaysOff).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ detailLevel: 'week', year: 2026, week: 12 })
      )
      wrapper.unmount()
    })

    // the phone stacking of the side column applies to this tab only
    it.each([
      ['productivity', true],
      ['todos', false],
      ['calendar', false]
    ])('marks the page of the %s tab: %s', async (section, expected) => {
      const wrapper = await mountProductivity({ section })
      expect(wrapper.find('.columns').classes('is-productivity')).toBe(
        expected
      )
      wrapper.unmount()
    })

    it('keeps the rows of the latest load', async () => {
      let resolveFirst
      const loadUserTimeSpentsByPeriod = vi
        .fn()
        .mockImplementationOnce(
          () => new Promise(resolve => (resolveFirst = resolve))
        )
        .mockResolvedValue([{ duration: 120 }])
      const wrapper = await mountProductivity(
        { view: 'day', year: '2026', month: '2' },
        { actions: { loadUserTimeSpentsByPeriod } }
      )
      await flushPromises()
      wrapper.findComponent(ProductivityChart).vm.$emit('level-changed', 'week')
      await flushPromises()
      resolveFirst([{ duration: 60 }])
      await flushPromises()
      const chart = wrapper.findComponent(ProductivityChart)
      expect(chart.props('timeSpents')).toEqual([{ duration: 120 }])
      expect(chart.props('isLoading')).toBe(false)
      wrapper.unmount()
    })

    it('keeps the panel tasks of the latest period', async () => {
      let resolveFirst
      const loadAggregatedPersonTimeSpents = vi
        .fn()
        .mockImplementationOnce(
          () => new Promise(resolve => (resolveFirst = resolve))
        )
        .mockResolvedValue([{ id: 'task-2', duration: 30 }])
      const wrapper = await mountProductivity(
        { view: 'day', year: '2026', month: '2', period: '3' },
        { actions: { loadAggregatedPersonTimeSpents } }
      )
      await flushPromises()
      wrapper.findComponent(ProductivityChart).vm.$emit('column-selected', 4)
      await flushPromises()
      resolveFirst([{ id: 'task-1', duration: 60 }])
      await flushPromises()
      const panel = wrapper.findComponent(PeopleTimesheetInfo)
      expect(panel.props('tasks')).toEqual([{ id: 'task-2', duration: 30 }])
      expect(panel.props('isLoading')).toBe(false)
      wrapper.unmount()
    })

    it('closes the panel by dropping the period', async () => {
      const wrapper = await mountProductivity({
        view: 'month',
        year: '2026',
        period: '4'
      })
      await flushPromises()
      const panel = wrapper.findComponent(PeopleTimesheetInfo)
      expect(panel.props('month')).toBe(4)
      const closeRoute = panel.props('closeRoute')
      expect(closeRoute.query.period).toBeUndefined()
      expect(closeRoute.query).toMatchObject({
        section: 'productivity',
        view: 'month',
        year: '2026'
      })
      wrapper.unmount()
    })

    describe('quotas', () => {
      const shotsProduction = { id: 'prod-1', production_type: 'short' }
      const assetsProduction = { id: 'prod-2', production_type: 'assets' }
      const paperProduction = {
        id: 'prod-3',
        production_type: 'tvshow',
        production_style: '2dpaper'
      }
      const productions = [shotsProduction, assetsProduction, paperProduction]
      const productionGetters = {
        openProductions: () => productions,
        productionMap: () => new Map(productions.map(p => [p.id, p]))
      }
      const mountQuotas = (query = {}, actions = {}) =>
        mountProductivity(
          { metric: 'quotas', ...query },
          {
            actions: {
              getPersonQuotaShots: vi.fn(() => []),
              loadPersonQuotas: vi.fn((_, { productionId }) => ({
                productionId
              })),
              ...actions
            },
            getters: productionGetters
          }
        )

      it('loads the quotas of every open production with shots', async () => {
        const loadPersonQuotas = vi.fn((_, { productionId }) => ({
          productionId
        }))
        const wrapper = await mountQuotas(
          { quotaMode: 'done' },
          { loadPersonQuotas }
        )
        await flushPromises()
        expect(loadPersonQuotas.mock.calls.map(call => call[1])).toEqual([
          { productionId: 'prod-1', personId: 'user-1', computeMode: 'done' },
          { productionId: 'prod-3', personId: 'user-1', computeMode: 'done' }
        ])
        const chart = wrapper.findComponent(ProductivityChart)
        expect(chart.props()).toMatchObject({
          metric: 'quotas',
          quotaMode: 'done',
          countMode: 'frames',
          isPaper: false,
          isLoading: false,
          quotas: [{ productionId: 'prod-1' }, { productionId: 'prod-3' }]
        })
        wrapper.unmount()
      })

      it('loads the quotas of the filtered production only', async () => {
        const loadPersonQuotas = vi.fn(() => ({}))
        const wrapper = await mountQuotas(
          { productionId: 'prod-3' },
          { loadPersonQuotas }
        )
        await flushPromises()
        expect(loadPersonQuotas.mock.calls.map(call => call[1])).toEqual([
          {
            productionId: 'prod-3',
            personId: 'user-1',
            computeMode: 'weighted'
          }
        ])
        // a paper production counts drawings
        expect(wrapper.findComponent(ProductivityChart).props()).toMatchObject(
          { isPaper: true, countMode: 'drawings', quotas: [{}] }
        )
        wrapper.unmount()
      })

      it('does not load the quotas in the time metric', async () => {
        const loadPersonQuotas = vi.fn(() => ({}))
        const wrapper = await mountQuotas({ metric: 'time' }, { loadPersonQuotas })
        await flushPromises()
        expect(loadPersonQuotas).not.toHaveBeenCalled()
        wrapper.unmount()
      })

      it('keeps the quotas of the latest load', async () => {
        let resolveFirst
        const loadPersonQuotas = vi
          .fn()
          .mockImplementationOnce(
            () => new Promise(resolve => (resolveFirst = resolve))
          )
          .mockResolvedValue({ mode: 'done' })
        const wrapper = await mountQuotas(
          { productionId: 'prod-1' },
          { loadPersonQuotas }
        )
        await flushPromises()
        wrapper
          .findComponent(ProductivityChart)
          .vm.$emit('quota-mode-changed', 'done')
        await flushPromises()
        resolveFirst({ mode: 'weighted' })
        await flushPromises()
        const chart = wrapper.findComponent(ProductivityChart)
        expect(chart.props('quotas')).toEqual([{ mode: 'done' }])
        expect(chart.props('isLoading')).toBe(false)
        wrapper.unmount()
      })

      it('keeps the loaded quotas when the period changes', async () => {
        const loadPersonQuotas = vi.fn(() => ({}))
        const wrapper = await mountQuotas(
          { view: 'day', year: '2026', month: '2' },
          { loadPersonQuotas }
        )
        await flushPromises()
        expect(loadPersonQuotas).toHaveBeenCalledTimes(2)
        const chart = wrapper.findComponent(ProductivityChart)
        chart.vm.$emit('period-changed', { year: 2025, month: 3 })
        await flushPromises()
        chart.vm.$emit('level-changed', 'week')
        await flushPromises()
        expect(wrapper.vm.$route.query).toMatchObject({
          year: '2025',
          view: 'week'
        })
        expect(loadPersonQuotas).toHaveBeenCalledTimes(2)
        expect(chart.props('quotas')).toEqual([{}, {}])
        wrapper.unmount()
      })

      it('drops the quotas answered after a switch to the time metric', async () => {
        let resolveQuotas
        const loadPersonQuotas = vi.fn(
          () => new Promise(resolve => (resolveQuotas = resolve))
        )
        const loadUserTimeSpentsByPeriod = vi.fn(() => [{ duration: 60 }])
        const wrapper = await mountQuotas(
          { productionId: 'prod-1' },
          { loadPersonQuotas, loadUserTimeSpentsByPeriod }
        )
        await flushPromises()
        const chart = wrapper.findComponent(ProductivityChart)
        chart.vm.$emit('metric-changed', 'time')
        await flushPromises()
        resolveQuotas({ mode: 'late' })
        await flushPromises()
        expect(chart.props()).toMatchObject({
          metric: 'time',
          isLoading: false,
          quotas: [],
          timeSpents: [{ duration: 60 }]
        })
        wrapper.unmount()
      })

      it('writes the metric and the modes in the URL', async () => {
        const wrapper = await mountProductivity({
          view: 'day',
          period: '5'
        })
        await flushPromises()
        const chart = () => wrapper.findComponent(ProductivityChart)
        expect(chart().props('metric')).toBe('time')
        chart().vm.$emit('metric-changed', 'quotas')
        await flushPromises()
        expect(wrapper.vm.$route.query.metric).toBe('quotas')
        expect(wrapper.vm.$route.query.period).toBeUndefined()
        chart().vm.$emit('quota-mode-changed', 'feedback')
        await flushPromises()
        chart().vm.$emit('count-mode-changed', 'seconds')
        await flushPromises()
        expect(wrapper.vm.$route.query).toMatchObject({
          metric: 'quotas',
          quotaMode: 'feedback',
          countMode: 'seconds'
        })
        expect(chart().props()).toMatchObject({
          metric: 'quotas',
          quotaMode: 'feedback',
          countMode: 'seconds'
        })
        wrapper.unmount()
      })

      it('opens the quota panel on the clicked column', async () => {
        const getPersonQuotaShots = vi.fn((_, { productionId }) => [
          { id: `shot-${productionId}`, weight: 1 }
        ])
        const wrapper = await mountQuotas(
          {
            view: 'day',
            year: '2026',
            month: '2',
            taskTypeId: 'type-1',
            countMode: 'seconds',
            quotaMode: 'feedback'
          },
          { getPersonQuotaShots }
        )
        await flushPromises()
        wrapper.findComponent(ProductivityChart).vm.$emit('column-selected', 5)
        await flushPromises()
        expect(wrapper.findComponent(PeopleTimesheetInfo).exists()).toBe(false)
        // one call per production the chart counts, assets only ones aside
        const params = {
          personId: 'user-1',
          taskTypeId: 'type-1',
          detailLevel: 'day',
          year: 2026,
          month: 2,
          day: 5,
          computeMode: 'feedback'
        }
        expect(getPersonQuotaShots.mock.calls.map(call => call[1])).toEqual([
          { productionId: 'prod-1', ...params },
          { productionId: 'prod-3', ...params }
        ])
        const panel = wrapper.findComponent(PeopleQuotaInfo)
        expect(panel.props()).toMatchObject({
          level: 'day',
          year: 2026,
          month: 2,
          day: 5,
          countMode: 'seconds',
          isLoading: false,
          shots: [
            { id: 'shot-prod-1', weight: 1 },
            { id: 'shot-prod-3', weight: 1 }
          ]
        })
        expect(panel.props('closeRoute').query.period).toBeUndefined()
        wrapper.unmount()
      })

      it('loads the panel shots of the filtered production', async () => {
        const getPersonQuotaShots = vi.fn(() => [])
        const wrapper = await mountQuotas(
          { view: 'week', year: '2026', period: '12', productionId: 'prod-1' },
          { getPersonQuotaShots }
        )
        await flushPromises()
        expect(getPersonQuotaShots.mock.calls[0][1]).toMatchObject({
          productionId: 'prod-1',
          detailLevel: 'week',
          year: 2026,
          week: 12
        })
        wrapper.unmount()
      })

      it('keeps the panel shots of the latest period', async () => {
        let resolveFirst
        const getPersonQuotaShots = vi
          .fn()
          .mockImplementationOnce(
            () => new Promise(resolve => (resolveFirst = resolve))
          )
          .mockResolvedValue([{ id: 'shot-2' }])
        const wrapper = await mountQuotas(
          {
            view: 'day',
            year: '2026',
            month: '2',
            period: '3',
            productionId: 'prod-1'
          },
          { getPersonQuotaShots }
        )
        await flushPromises()
        wrapper.findComponent(ProductivityChart).vm.$emit('column-selected', 4)
        await flushPromises()
        resolveFirst([{ id: 'shot-1' }])
        await flushPromises()
        const panel = wrapper.findComponent(PeopleQuotaInfo)
        expect(panel.props('shots')).toEqual([{ id: 'shot-2' }])
        expect(panel.props('isLoading')).toBe(false)
        wrapper.unmount()
      })
    })
  })

  // The productivity tab stays hidden until studios ask for it
  it('hides the productivity tab by default', async () => {
    const loadUserTimeSpentsByPeriod = vi.fn(() => [])
    const wrapper = await mountPage([], {
      actions: { loadUserTimeSpentsByPeriod },
      query: { section: 'productivity' }
    })
    await flushPromises()
    expect(loadUserTimeSpentsByPeriod).not.toHaveBeenCalled()
    expect(wrapper.findComponent(ProductivityChart).exists()).toBe(false)
    const names = wrapper
      .findComponent(RouteSectionTabs)
      .props('tabs')
      .map(tab => tab.name)
    expect(names).not.toContain('productivity')
    expect(wrapper.findComponent(RouteSectionTabs).props('activeTab')).toBe(
      'todos'
    )
    expect(wrapper.find('.columns').classes()).not.toContain('is-productivity')
    wrapper.unmount()
  })

  describe('last tab', () => {
    afterEach(() => vi.unstubAllGlobals())

    const activeTab = wrapper =>
      wrapper.findComponent(RouteSectionTabs).props('activeTab')

    it('opens the tab picked last time', async () => {
      localStorage.setItem('todos:section', 'calendar')
      const wrapper = await mountPage([])
      await flushPromises()
      expect(activeTab(wrapper)).toBe('calendar')
      expect(wrapper.vm.$route.query.section).toBe('calendar')
      wrapper.unmount()
    })

    it('restores the tab without a new history entry', async () => {
      localStorage.setItem('todos:section', 'calendar')
      let replace
      const wrapper = await mountPage([], {
        onRouter: router => {
          replace = vi.spyOn(router, 'replace')
        }
      })
      await flushPromises()
      expect(
        replace.mock.calls.some(([to]) => to.query?.section === 'calendar')
      ).toBe(true)
      wrapper.unmount()
    })

    it('keeps the restored tab next to the stored production', async () => {
      localStorage.setItem('todos:section', 'timesheets')
      localStorage.setItem(
        'todos:filters',
        JSON.stringify({ productionId: 'prod-1' })
      )
      const wrapper = await mountPage([], {
        getters: { openProductions: () => [{ id: 'prod-1' }] }
      })
      await flushPromises()
      expect(activeTab(wrapper)).toBe('timesheets')
      expect(wrapper.vm.$route.query).toMatchObject({
        productionId: 'prod-1',
        section: 'timesheets'
      })
      wrapper.unmount()
    })

    it('lets the URL beat the stored tab', async () => {
      localStorage.setItem('todos:section', 'calendar')
      const wrapper = await mountPage([], { query: { section: 'daysoff' } })
      await flushPromises()
      expect(activeTab(wrapper)).toBe('daysoff')
      expect(wrapper.vm.$route.query.section).toBe('daysoff')
      wrapper.unmount()
    })

    it.each(['productivity', 'unknown'])(
      'falls back on the tasks tab for a stored %s tab',
      async section => {
        localStorage.setItem('todos:section', section)
        const wrapper = await mountPage([])
        await flushPromises()
        expect(activeTab(wrapper)).toBe('todos')
        wrapper.unmount()
      }
    )

    it('falls back on the tasks tab for a stored tab hidden on phones', async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      localStorage.setItem('todos:section', 'done')
      const wrapper = await mountPage([])
      await flushPromises()
      expect(activeTab(wrapper)).toBe('todos')
      wrapper.unmount()
    })

    it('stores the tab opened from the URL', async () => {
      const wrapper = await mountPage([], { query: { section: 'calendar' } })
      await flushPromises()
      expect(localStorage.getItem('todos:section')).toBe('calendar')
      await wrapper.vm.$router.push({
        query: { ...wrapper.vm.$route.query, section: 'daysoff' }
      })
      await flushPromises()
      expect(localStorage.getItem('todos:section')).toBe('daysoff')
      wrapper.unmount()
    })
  })
})

describe('Todos page, saved searches', () => {
  it('opens the search filter modal on Save', async () => {
    const SearchQueryList = buildSearchQueryListStub()
    const wrapper = await mountPage([], { stubs: { SearchQueryList } })

    wrapper.findComponent(SearchFieldStub).vm.$emit('save', 'late')

    expect(SearchQueryList.methods.addSearch).toHaveBeenCalledWith('late')
    wrapper.unmount()
  })
})
