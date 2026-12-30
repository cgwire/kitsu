import { flushPromises, shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('@/lib/download', () => ({ downloadBlob: vi.fn() }))
// the export drives the workbook API at length: a stand-in that accepts
// every call and hands back an empty file
vi.mock('exceljs', () => {
  const anything = () =>
    new Proxy(function () {}, {
      get: (_, key) =>
        key === 'writeBuffer'
          ? () => Promise.resolve(new ArrayBuffer(0))
          : key === 'then'
            ? undefined
            : anything(),
      apply: () => anything(),
      set: () => true
    })
  return { default: { Workbook: function () { return anything() } } }
})
// the parameters of a message show in its text
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({
    t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key)
  })
}))

// Pre-load the real store to avoid circular-import race from child components.
import '@/lib/auth'

import { downloadBlob } from '@/lib/download'
import errors from '@/lib/errors'
import { DEFAULT_WORKING_DAYS, setWorkingDays } from '@/lib/time'

import assetStore from '@/store/modules/assets'
import assetTypeStore from '@/store/modules/assettypes'
import taskTypeStore from '@/store/modules/tasktypes'

import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import CreateScheduleTaskModal from '@/components/modals/CreateScheduleTaskModal.vue'
import ProductionSchedule from '@/components/pages/ProductionSchedule.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checkbox from '@/components/widgets/Checkbox.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxNumber from '@/components/widgets/ComboboxNumber.vue'
import ComboboxOptions from '@/components/widgets/ComboboxOptions.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import DateField from '@/components/widgets/DateField.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import InfoQuestionMark from '@/components/widgets/InfoQuestionMark.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import ProgressBar from '@/components/widgets/ProgressBar.vue'
import TextField from '@/components/widgets/TextField.vue'

import { buildRefusal } from '../fixtures/refusal'
import { recordUnhandledRejections } from '../fixtures/unhandled-rejections'

// The page is driven through what it renders and what it calls: the
// schedule widget events, the comboboxes, the buttons and the modals, the
// route and the store actions. None of these tests reaches its internals.

const taskTypes = [
  {
    id: 'tt-modeling',
    name: 'Modeling',
    for_entity: 'Asset',
    color: '#111111',
    priority: 1
  },
  {
    id: 'tt-layout',
    name: 'Layout',
    for_entity: 'Shot',
    color: '#222222',
    priority: 1
  },
  {
    id: 'tt-animation',
    name: 'Animation',
    for_entity: 'Shot',
    color: '#333333',
    priority: 2
  }
]

const production = {
  id: 'production-1',
  name: 'Wing It',
  start_date: '2026-01-01',
  end_date: '2026-12-31',
  team: [],
  from_schedule_version_id: null
}

const unlockedVersion = {
  id: 'version-1',
  name: 'Plan B',
  created_at: '2026-09-01T10:00:00',
  locked: false,
  canceled: false
}

const buildTaskTypeBars = () => [
  {
    id: 'bar-modeling',
    task_type_id: 'tt-modeling',
    object_id: null,
    start_date: '2026-02-01',
    end_date: '2026-03-01'
  },
  {
    id: 'bar-layout',
    task_type_id: 'tt-layout',
    object_id: null,
    start_date: '2026-03-01',
    end_date: '2026-04-01'
  },
  {
    id: 'bar-animation',
    task_type_id: 'tt-animation',
    object_id: null,
    start_date: '2026-04-01',
    end_date: '2026-06-01'
  }
]

const buildAssetTypeBars = () => [
  {
    id: 'bar-props',
    task_type_id: 'tt-modeling',
    object_id: 'asset-type-props',
    name: 'Props',
    start_date: '2026-02-01',
    end_date: '2026-02-20'
  }
]

const people = [
  {
    id: 'person-1',
    active: true,
    departments: [],
    first_name: 'Alice',
    full_name: 'Alice Smith',
    role: 'user'
  },
  {
    id: 'person-2',
    active: true,
    departments: [],
    first_name: 'Bob',
    full_name: 'Bob Jones',
    role: 'user'
  }
]

// In the order of a list load, which sorts the assets by name.
const propAssets = [
  { id: 'asset-1', name: 'Chair', asset_type_id: 'asset-type-props' },
  { id: 'asset-2', name: 'Lamp', asset_type_id: 'asset-type-props' },
  { id: 'asset-3', name: 'Table', asset_type_id: 'asset-type-props' }
]

const day = date => moment.utc(date)
const format = date => date.format('YYYY-MM-DD')

// The page loads after a debounce of its own, run on the fake clock.
const waitForLoad = async () => {
  await vi.advanceTimersByTimeAsync(60)
  await flushPromises()
}

// Unmounted after each test, a failed one included
let mountedPage = null

const mountPage = async ({
  actions = {},
  attachTo,
  getters = {},
  query = {},
  stubs = {},
  versions = []
} = {}) => {
  const storeActions = {
    applyScheduleVersionToProduction: vi.fn(),
    assignSelectedTasks: vi.fn(),
    createScheduleVersionedTask: vi.fn(() => ({ id: 'versioned-task-1' })),
    editProduction: vi.fn(),
    loadAssetTypeScheduleItems: vi.fn(() => buildAssetTypeBars()),
    loadAssets: vi.fn(),
    loadEpisodeScheduleItems: vi.fn(() => []),
    loadProductionDaysOff: vi.fn(() => ({})),
    loadScheduleItems: vi.fn(() => buildTaskTypeBars()),
    loadScheduleVersions: vi.fn(({ state }) => state.scheduleVersions),
    loadSequenceScheduleItems: vi.fn(() => []),
    loadShots: vi.fn(),
    loadTasks: vi.fn(() => []),
    loadTasksFromScheduleVersion: vi.fn(() => []),
    saveScheduleItem: vi.fn(),
    unassignPersonFromTask: vi.fn(),
    unassignSelectedTasks: vi.fn(),
    updateScheduleVersionedTask: vi.fn(),
    updateTask: vi.fn(),
    ...actions
  }
  const store = createStore({
    state: { production, scheduleVersions: versions },
    mutations: {
      SET_PRODUCTION(state, newProduction) {
        state.production = newProduction
      },
      SET_VERSIONS(state, scheduleVersions) {
        state.scheduleVersions = scheduleVersions
      }
    },
    getters: {
      currentEpisode: () => null,
      currentProduction: state => state.production,
      getAssetTypeWorkflow: state => assetTypeId =>
        state.production?.asset_type_workflows?.[assetTypeId] ||
        assetTypeStore.cache.assetTypeMap.get(assetTypeId)?.task_types ||
        [],
      dateFormat: () => 'YYYY-MM-DD',
      isCurrentUserProductionManager: () => true,
      isCurrentUserProductionSupervisor: () => false,
      isTVShow: () => false,
      organisation: () => ({
        hours_by_day: 8,
        format_duration_in_hours: false
      }),
      personMap: () => new Map(),
      productionAssetTypes: () => [],
      productionScheduleSearchFilterGroups: () => [],
      productionScheduleSearchQueries: () => [],
      scheduleVersions: state => state.scheduleVersions,
      use12HourClock: () => false,
      user: () => ({ id: 'manager-1', departments: [] }),
      ...getters
    },
    actions: storeActions
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/schedule', component: { template: '<div />' } }]
  })
  await router.push({ path: '/schedule', query })
  await router.isReady()

  const scheduleWidget = {
    name: 'Schedule',
    props: {
      allExpanded: { type: Boolean, default: false },
      hierarchy: { type: Array, default: () => [] }
    },
    // true from the press on a bar to its drop
    data: () => ({ isEditingDates: false }),
    template: '<div />',
    methods: {
      applyMoveToLoadedRows: vi.fn(),
      exportData: vi.fn(),
      refreshItemPositions: vi.fn(),
      resetSelection: vi.fn(),
      scrollToToday: vi.fn()
    }
  }
  const wrapper = shallowMount(ProductionSchedule, {
    attachTo,
    global: {
      plugins: [store, router],
      // the values show, so a test can read the count of a plural message
      mocks: {
        $t: (key, values) => (values ? `${key} ${JSON.stringify(values)}` : key)
      },
      stubs: { PanelLayout: false, Schedule: scheduleWidget, ...stubs }
    }
  })
  mountedPage = wrapper
  await waitForLoad()
  return { router, scheduleWidget, store, storeActions, wrapper }
}

const findSchedule = wrapper => wrapper.findComponent({ name: 'Schedule' })
const findSaveError = wrapper => wrapper.findComponent(ErrorText)
const rowsOf = wrapper => findSchedule(wrapper).props('hierarchy')
const rowNames = wrapper => rowsOf(wrapper).map(row => row.name)
const payloadsOf = action => action.mock.calls.map(([, payload]) => payload)

const findButton = (wrapper, text) =>
  wrapper
    .findAllComponents(ButtonSimple)
    .find(button => button.props('text') === text)

const findIconButton = (wrapper, title) =>
  wrapper
    .findAllComponents(ButtonSimple)
    .find(button => button.props('title') === title)

const findCombobox = (wrapper, label) =>
  wrapper
    .findAllComponents(Combobox)
    .find(combobox => combobox.props('label') === label)

const findTextField = (wrapper, label) =>
  wrapper
    .findAllComponents(TextField)
    .find(field => field.props('label') === label)

const setTaskTypeVisible = async (wrapper, taskTypeId, value) => {
  wrapper
    .findComponent(ComboboxOptions)
    .vm.$emit('change', { key: taskTypeId, value })
  await flushPromises()
}

const toggleSidePanel = async wrapper => {
  findButton(wrapper, 'schedule.batch_schedule').vm.$emit('click')
  await flushPromises()
}

const closeSidePanel = async wrapper => {
  await wrapper.find('.side-column .close-button').trigger('click')
  await flushPromises()
}

const pickTaskType = async (wrapper, taskTypeId) => {
  wrapper
    .findComponent(ComboboxTaskType)
    .vm.$emit('update:model-value', taskTypeId)
  await flushPromises()
}

// the sequence / asset type combobox of the panel
const pickEntityGroup = async (wrapper, groupId = 'asset-type-props') => {
  wrapper
    .find('.side-column')
    .findComponent(Combobox)
    .vm.$emit('update:model-value', groupId)
  await flushPromises()
}

const changeItem = async (wrapper, item) => {
  findSchedule(wrapper).vm.$emit('item-changed', item)
  await flushPromises()
}

// A click on a task bar opens the side panel on it, in task edit mode.
const selectTask = async (wrapper, entityTypeRow, task) => {
  findSchedule(wrapper).vm.$emit(
    'task-selected',
    rowsOf(wrapper)[0],
    entityTypeRow,
    task,
    [task]
  )
  await flushPromises()
}

describe('ProductionSchedule page', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    taskTypes.forEach(taskType => {
      taskTypeStore.cache.taskTypeMap.set(taskType.id, taskType)
    })
    assetTypeStore.cache.assetTypeMap.set('asset-type-props', {
      id: 'asset-type-props',
      name: 'Props',
      task_types: []
    })
  })

  afterEach(() => {
    mountedPage?.unmount()
    mountedPage = null
    taskTypeStore.cache.taskTypeMap.clear()
    assetTypeStore.cache.assetTypeMap.clear()
    assetStore.cache.assets = []
    localStorage.clear()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  describe('task type filter', () => {
    it('hides a type and keeps the types hidden outside the entity filter', async () => {
      const { router, wrapper } = await mountPage({
        query: { type: 'Shot', hiddenTypes: 'tt-modeling' }
      })
      const push = vi.spyOn(router, 'push')
      const replace = vi.spyOn(router, 'replace')

      expect(rowNames(wrapper)).toEqual(['Shot / Layout', 'Shot / Animation'])

      await setTaskTypeVisible(wrapper, 'tt-animation', false)

      expect(rowNames(wrapper)).toEqual(['Shot / Layout'])
      expect(router.currentRoute.value.query.hiddenTypes).toBe(
        'tt-modeling,tt-animation'
      )
      // one history entry per ticked checkbox would take as many Back presses
      expect(replace).toHaveBeenCalledTimes(1)
      expect(push).not.toHaveBeenCalled()
    })

    it('clears the query param once every type is shown again', async () => {
      const { router, wrapper } = await mountPage({
        query: { hiddenTypes: 'tt-animation' }
      })

      expect(rowNames(wrapper)).toEqual(['Asset / Modeling', 'Shot / Layout'])

      await setTaskTypeVisible(wrapper, 'tt-animation', true)

      expect(rowNames(wrapper)).toHaveLength(3)
      expect(router.currentRoute.value.query.hiddenTypes).toBeUndefined()
    })

    // Hidden rows leave the schedule while their tasks stay selected: the
    // next drag would move them out of sight.
    it('drops the selection when a type is hidden', async () => {
      const { scheduleWidget, wrapper } = await mountPage()
      await toggleSidePanel(wrapper)
      await pickTaskType(wrapper, 'tt-layout')

      await setTaskTypeVisible(wrapper, 'tt-animation', false)

      expect(scheduleWidget.methods.resetSelection).toHaveBeenCalled()
      expect(wrapper.find('.side-column').exists()).toBe(true)

      await setTaskTypeVisible(wrapper, 'tt-layout', false)

      expect(wrapper.find('.side-column').exists()).toBe(false)
    })

    // Its title counts what it shows: "All" or "(2/3)".
    it('names the filter by its label', async () => {
      const { wrapper } = await mountPage()

      expect(wrapper.findComponent(ComboboxOptions).props('ariaLabel')).toBe(
        'task_types.title'
      )
    })

    it('ticks and counts the visible types of the current view', async () => {
      const { wrapper } = await mountPage({
        query: { hiddenTypes: 'tt-animation' }
      })
      const filter = wrapper.findComponent(ComboboxOptions)

      expect(filter.props('options')).toEqual([
        { label: 'Asset / Modeling', value: 'tt-modeling' },
        { label: 'Shot / Layout', value: 'tt-layout' },
        { label: 'Shot / Animation', value: 'tt-animation' }
      ])
      expect(filter.props('modelValue')).toEqual({
        'tt-modeling': true,
        'tt-layout': true,
        'tt-animation': false
      })
      expect(filter.props('title')).toBe('(2/3)')

      await setTaskTypeVisible(wrapper, 'tt-animation', true)

      expect(wrapper.findComponent(ComboboxOptions).props('title')).toBe(
        'main.all'
      )
    })

    // Without it the only type of an entity view, once hidden, would leave
    // no way to bring its row back.
    it('stays on screen while the only type of the view is hidden', async () => {
      const { wrapper } = await mountPage({
        query: { type: 'Asset', hiddenTypes: 'tt-modeling' }
      })

      expect(findSchedule(wrapper).exists()).toBe(false)
      expect(
        wrapper.findComponent({ name: 'EmptySection' }).props('text')
      ).toBe('main.no_results')
      expect(wrapper.findComponent(ComboboxOptions).exists()).toBe(true)
    })

    it('hides itself when a single type is left to choose from', async () => {
      const { wrapper } = await mountPage({ query: { type: 'Asset' } })

      expect(rowNames(wrapper)).toEqual(['Asset / Modeling'])
      expect(findCombobox(wrapper, 'schedule.mode')).toBeDefined()
      expect(wrapper.findComponent(ComboboxOptions).exists()).toBe(false)
    })
  })

  describe('panel layout', () => {
    it('lays its toolbar and its schedule out in the two panels', async () => {
      const { wrapper } = await mountPage()
      const filters = wrapper.find('.filters-panel')
      const list = wrapper.find('.list-panel')

      expect(filters.find('.schedule-toolbar').exists()).toBe(true)
      expect(list.findComponent({ name: 'SearchQueryList' }).exists()).toBe(
        true
      )
      expect(findSchedule(list).exists()).toBe(true)
    })
  })

  describe('saved searches', () => {
    const zoomField = wrapper => wrapper.findComponent(ComboboxNumber)

    it('saves the filters of the URL, by production', async () => {
      const { wrapper } = await mountPage()

      expect(
        wrapper.findComponent({ name: 'SearchQueryList' }).props()
      ).toMatchObject({
        productionId: 'production-1',
        type: 'productionSchedule',
        withRouteQuery: true
      })
    })

    // A search is saved from the URL: the filters of the last visit must
    // show there as they show on the page.
    it('writes the filters of the last visit in the URL', async () => {
      const first = await mountPage()
      findCombobox(first.wrapper, 'main.entities').vm.$emit(
        'update:model-value',
        'Shot'
      )
      await setTaskTypeVisible(first.wrapper, 'tt-animation', false)
      first.wrapper.unmount()

      const { router } = await mountPage()

      expect(router.currentRoute.value.query).toMatchObject({
        hiddenTypes: 'tt-animation',
        type: 'Shot'
      })
    })

    // A saved search, or the back button, sets a query the page did not
    // write.
    it('follows the filters of the URL', async () => {
      const { router, wrapper } = await mountPage()

      await router.push({
        query: { type: 'Shot', hiddenTypes: 'tt-animation', mode: 'real' }
      })
      await flushPromises()

      expect(rowNames(wrapper)).toEqual(['Shot / Layout'])
      expect(findCombobox(wrapper, 'schedule.mode').props('modelValue')).toBe(
        'real'
      )

      await router.push({ query: {} })
      await flushPromises()

      expect(rowNames(wrapper)).toHaveLength(3)
      expect(findCombobox(wrapper, 'schedule.mode').props('modelValue')).toBe(
        'prev'
      )
    })

    it('reads again a query it wrote, back then forward', async () => {
      const { router, wrapper } = await mountPage()
      findCombobox(wrapper, 'main.entities').vm.$emit(
        'update:model-value',
        'Shot'
      )
      await flushPromises()
      expect(rowNames(wrapper)).toHaveLength(2)

      router.back()
      await flushPromises()
      expect(rowNames(wrapper)).toHaveLength(3)

      router.forward()
      await flushPromises()
      expect(rowNames(wrapper)).toEqual(['Shot / Layout', 'Shot / Animation'])
    })

    it('keeps its zoom on a URL that names none', async () => {
      const { router, wrapper } = await mountPage({ query: { zoom: '2' } })

      await router.push({ query: { type: 'Shot' } })
      await flushPromises()

      expect(zoomField(wrapper).props('modelValue')).toBe(2)
    })

    // The panel would keep planning a task type the search took away.
    it('closes the side panel on a row the URL filters out', async () => {
      const { router, wrapper } = await mountPage()
      await toggleSidePanel(wrapper)
      await pickTaskType(wrapper, 'tt-layout')
      expect(wrapper.find('.side-column').exists()).toBe(true)

      await router.push({ query: { type: 'Asset' } })
      await flushPromises()

      expect(wrapper.find('.side-column').exists()).toBe(false)
    })
  })

  describe('filters reset', () => {
    const toggle = wrapper => wrapper.findComponent({ name: 'FiltersToggle' })

    // on a phone the view mode and the funnel take the first line, the rest
    // of the toolbar unfolds with the filters
    it('folds its toolbar behind the same toggle on a phone', async () => {
      const { wrapper } = await mountPage()
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      // a tablet folds it too, and keeps the version, the zoom and the
      // entities on its first line
      expect(panel.classes()).toContain('tablet-fold')
      expect(panel.findAll('.tablet-keep')).toHaveLength(3)
      expect(panel.find('.zoom-level').classes()).toContain('tablet-keep')
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.findAll('.toolbar-row.phone-row')).toHaveLength(2)
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      expect(panel.classes()).not.toContain('phone-unfolded')

      toggle(wrapper).vm.$emit('update:modelValue', true)
      await wrapper.vm.$nextTick()

      expect(panel.classes()).toContain('phone-unfolded')
    })

    // a phone folds the entities and the task types behind the toggle
    it('counts the filters a phone folds', async () => {
      const desktop = await mountPage({
        query: { type: 'Shot', hiddenTypes: 'tt-animation' }
      })
      expect(toggle(desktop.wrapper).props('count')).toBe(0)
      desktop.wrapper.unmount()

      vi.stubGlobal(
        'matchMedia',
        vi.fn(() => ({
          matches: true,
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const phone = await mountPage({
        query: { type: 'Shot', hiddenTypes: 'tt-animation' }
      })
      expect(toggle(phone.wrapper).props('count')).toBe(2)
      phone.wrapper.unmount()

      // a tablet folds the task types only
      vi.stubGlobal(
        'matchMedia',
        vi.fn(query => ({
          matches: query === '(max-width: 1024px)',
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const tablet = await mountPage({
        query: { type: 'Shot', hiddenTypes: 'tt-animation' }
      })
      expect(toggle(tablet.wrapper).props('count')).toBe(1)
      tablet.wrapper.unmount()
      vi.unstubAllGlobals()
    })

    // Under 1024px the names go over the timeline and the schedule hides its
    // totals, the expand-all button with them: the toolbar offers it.
    it('offers to expand all the rows from its toolbar on a tablet', async () => {
      const desktop = await mountPage()
      expect(desktop.wrapper.find('.filters-panel .expand-all').exists()).toBe(
        false
      )
      desktop.wrapper.unmount()

      vi.stubGlobal(
        'matchMedia',
        vi.fn(query => ({
          matches: query === '(max-width: 1024px)',
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const { wrapper } = await mountPage()
      const button = wrapper.find('.filters-panel .expand-all')
      expect(button.exists()).toBe(true)
      expect(button.classes()).not.toContain('tablet-keep')
      wrapper.unmount()
      vi.unstubAllGlobals()
    })

    it('shows only when a filter is set', async () => {
      const { wrapper } = await mountPage()
      expect(toggle(wrapper).props('resettable')).toBe(false)

      await setTaskTypeVisible(wrapper, 'tt-animation', false)

      expect(toggle(wrapper).props('resettable')).toBe(true)
    })

    it('shows every row again, on the next visit too', async () => {
      const first = await mountPage({
        query: { type: 'Shot', hiddenTypes: 'tt-animation', mode: 'real' }
      })

      await toggle(first.wrapper).vm.$emit('reset')
      await flushPromises()

      expect(rowNames(first.wrapper)).toHaveLength(3)
      // the mode is no filter
      expect(first.router.currentRoute.value.query).toEqual({ mode: 'real' })
      first.wrapper.unmount()

      const { wrapper } = await mountPage()
      expect(rowNames(wrapper)).toHaveLength(3)
    })
  })

  describe('side panel', () => {
    // The panel lists the task types the schedule shows: picking a hidden
    // one used to fill the panel while the schedule showed nothing.
    it('lists the task types left by the entity and task type filters', async () => {
      const { wrapper } = await mountPage({
        query: { type: 'Shot', hiddenTypes: 'tt-animation' }
      })
      await toggleSidePanel(wrapper)

      expect(
        wrapper
          .findComponent(ComboboxTaskType)
          .props('taskTypeList')
          .map(taskType => taskType.id)
      ).toEqual(['tt-layout'])
    })

    it('closes when the entity filter leaves its task type out', async () => {
      const { wrapper } = await mountPage()
      await toggleSidePanel(wrapper)
      await pickTaskType(wrapper, 'tt-animation')

      findCombobox(wrapper, 'main.entities').vm.$emit(
        'update:model-value',
        'Asset'
      )
      await flushPromises()

      expect(wrapper.find('.side-column').exists()).toBe(false)
    })

    // Expanding a row selects it, and Expand all or the export expand the
    // hidden rows too: the last one would open the panel on a row out of
    // sight.
    it('opens empty when the row of its task type is hidden', async () => {
      const { storeActions, wrapper } = await mountPage()
      await toggleSidePanel(wrapper)
      await pickTaskType(wrapper, 'tt-animation')
      await closeSidePanel(wrapper)
      await setTaskTypeVisible(wrapper, 'tt-animation', false)
      const taskLoads = storeActions.loadTasks.mock.calls.length

      await toggleSidePanel(wrapper)

      expect(wrapper.find('.side-column').exists()).toBe(true)
      expect(
        wrapper.findComponent(ComboboxTaskType).props('modelValue')
      ).toBeFalsy()
      expect(storeActions.loadTasks).toHaveBeenCalledTimes(taskLoads)
    })

    it('opens on the row of its task type when the row is shown', async () => {
      const { storeActions, wrapper } = await mountPage()
      await toggleSidePanel(wrapper)
      await pickTaskType(wrapper, 'tt-layout')
      await closeSidePanel(wrapper)
      const taskLoads = storeActions.loadTasks.mock.calls.length

      await toggleSidePanel(wrapper)

      expect(wrapper.findComponent(ComboboxTaskType).props('modelValue')).toBe(
        'tt-layout'
      )
      expect(storeActions.loadTasks).toHaveBeenCalledTimes(taskLoads + 1)
    })

    // The estimation of a task is shown and typed in the unit printed next
    // to it, the one the organisation displays durations in.
    it.each([
      ['hours', true, 'schedule.hours', 8, 16],
      ['days', false, 'schedule.md', 1, 2]
    ])(
      'edits the estimation of a task in %s',
      async (_, isDurationInHours, unit, shown, typed) => {
        const { storeActions, wrapper } = await mountPage({
          getters: {
            organisation: () => ({
              hours_by_day: 8,
              format_duration_in_hours: isDurationInHours
            })
          }
        })
        // Monday 9 February, one working day
        const task = {
          type: 'Task',
          id: 'task-1',
          entity: { id: 'asset-1', name: 'Cat' },
          estimation: 8 * 60,
          assignees: [],
          startDate: day('2026-02-09'),
          endDate: day('2026-02-09')
        }
        await selectTask(wrapper, buildAssetTypeBars()[0], task)
        const field = findTextField(wrapper, 'main.estimation')

        expect(field.props('unitLabel')).toBe(unit)
        expect(field.props('modelValue')).toBe(shown)

        field.vm.$emit('update:model-value', typed)
        await wrapper.find('.side-column form').trigger('submit')
        await flushPromises()

        expect(payloadsOf(storeActions.updateTask)[0]).toEqual({
          taskId: 'task-1',
          data: {
            estimation: 16 * 60,
            start_date: '2026-02-09',
            due_date: '2026-02-10'
          }
        })
      }
    )

    // The field takes 0.01 steps: an estimation shown with more decimals
    // failed the form validation, and Apply did nothing.
    it.each([
      ['days', false, 500, '1.04', '2026-02-10'],
      ['hours', true, 50, '0.83', '2026-02-09']
    ])(
      'applies a task whose estimation has more decimals in %s',
      async (_, isDurationInHours, minutes, shown, dueDate) => {
        const { storeActions, wrapper } = await mountPage({
          getters: {
            organisation: () => ({
              hours_by_day: 8,
              format_duration_in_hours: isDurationInHours
            })
          },
          stubs: { TextField: false },
          // requestSubmit() sends a form of the document only
          attachTo: document.body
        })
        const task = {
          type: 'Task',
          id: 'task-1',
          entity: { id: 'asset-1', name: 'Cat' },
          estimation: minutes,
          assignees: [],
          startDate: day('2026-02-09'),
          endDate: day('2026-02-09')
        }
        await selectTask(wrapper, buildAssetTypeBars()[0], task)

        // what a click on Apply does, validation included
        wrapper.find('.side-column form').element.requestSubmit()
        await flushPromises()

        // the estimation left as shown keeps its minutes
        expect(payloadsOf(storeActions.updateTask)[0]).toEqual({
          taskId: 'task-1',
          data: {
            estimation: minutes,
            start_date: '2026-02-09',
            due_date: dueDate
          }
        })
        const field = wrapper.find('.side-column .estimation input')
        expect(field.element.value).toBe(shown)
      }
    )

    // Rounded to 0.01, an estimation under 0.005 showed as 0, which left
    // Apply disabled: the dates and assignees of the task could not be saved.
    it.each([
      ['days', false, 2],
      ['hours', true, 0.1]
    ])(
      'applies a task whose estimation rounds to 0 in %s',
      async (_, isDurationInHours, minutes) => {
        const { storeActions, wrapper } = await mountPage({
          getters: {
            organisation: () => ({
              hours_by_day: 8,
              format_duration_in_hours: isDurationInHours
            })
          },
          stubs: { TextField: false },
          // requestSubmit() sends a form of the document only
          attachTo: document.body
        })
        const task = {
          type: 'Task',
          id: 'task-1',
          entity: { id: 'asset-1', name: 'Cat' },
          estimation: minutes,
          assignees: [],
          startDate: day('2026-02-09'),
          endDate: day('2026-02-09')
        }
        await selectTask(wrapper, buildAssetTypeBars()[0], task)

        expect(findButton(wrapper, 'main.apply').props('disabled')).toBe(false)
        wrapper.find('.side-column form').element.requestSubmit()
        await flushPromises()

        expect(payloadsOf(storeActions.updateTask)[0]).toEqual({
          taskId: 'task-1',
          data: {
            estimation: minutes,
            start_date: '2026-02-09',
            due_date: '2026-02-09'
          }
        })
        const field = wrapper.find('.side-column .estimation input')
        expect(field.element.value).toBe('0')
      }
    )

    // A 0 typed once the task is saved stands for no estimation, not for
    // the minutes the task had before that save.
    it('disables Apply for a cleared estimation and for a 0 typed after a save', async () => {
      const { storeActions, wrapper } = await mountPage()
      const task = {
        type: 'Task',
        id: 'task-1',
        entity: { id: 'asset-1', name: 'Cat' },
        estimation: 2,
        assignees: [],
        startDate: day('2026-02-09'),
        endDate: day('2026-02-09')
      }
      await selectTask(wrapper, buildAssetTypeBars()[0], task)
      const typeEstimation = async value => {
        findTextField(wrapper, 'main.estimation').vm.$emit(
          'update:model-value',
          value
        )
        await flushPromises()
      }
      const isApplyDisabled = () =>
        findButton(wrapper, 'main.apply').props('disabled')

      await typeEstimation(null)
      expect(isApplyDisabled()).toBe(true)

      await typeEstimation(1)
      await wrapper.find('.side-column form').trigger('submit')
      await flushPromises()
      expect(payloadsOf(storeActions.updateTask)[0].data.estimation).toBe(480)

      await typeEstimation(0)
      expect(isApplyDisabled()).toBe(true)
    })
  })

  describe('drill-down', () => {
    afterEach(() => {
      assetStore.cache.assetMap.clear()
    })

    it('loads the days off of the schedule range when a row expands', async () => {
      const { storeActions, wrapper } = await mountPage()

      findSchedule(wrapper).vm.$emit('root-element-expanded', rowsOf(wrapper)[0])
      await waitForLoad()

      expect(payloadsOf(storeActions.loadProductionDaysOff)).toEqual([
        { startDate: '2026-01-01', endDate: '2026-12-31' }
      ])
      expect(rowsOf(wrapper)[0].children.map(row => row.name)).toEqual([
        'Props'
      ])
    })

    // The list the Assets page loads under All, which the main pack may take
    // over, gives the episode of an asset as episode_id, not source_id, and
    // also holds the assets other productions share with this one.
    it.each([
      ['an asset of another production', { source_id: null, shared: true }],
      ['an episode asset of the list with tasks', { episode_id: 'episode-1' }]
    ])('keeps %s out of the main pack rows', async (_, fields) => {
      assetTypeStore.cache.assetTypeMap.set('asset-type-sets', {
        id: 'asset-type-sets',
        name: 'Sets',
        task_types: []
      })
      const assets = [
        { id: 'asset-1', asset_type_id: 'asset-type-props', source_id: null },
        { id: 'asset-9', asset_type_id: 'asset-type-sets', ...fields }
      ]
      assets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
      const { wrapper } = await mountPage({
        actions: {
          loadAssetTypeScheduleItems: vi.fn(() => [
            ...buildAssetTypeBars(),
            {
              id: 'bar-sets',
              task_type_id: 'tt-modeling',
              object_id: 'asset-type-sets',
              name: 'Sets',
              start_date: '2026-02-01',
              end_date: '2026-02-20'
            }
          ])
        },
        getters: {
          currentEpisode: () => ({ id: 'main', name: 'Main Pack' }),
          isTVShow: () => true
        }
      })

      findSchedule(wrapper).vm.$emit('root-element-expanded', rowsOf(wrapper)[0])
      await waitForLoad()

      expect(rowsOf(wrapper)[0].children.map(row => row.name)).toEqual([
        'Props'
      ])
    })
  })

  // An expansion outlives the production it started on: once the schedule
  // shows another one, it must load nothing more, or it fills the stores of
  // the new production for the rows of the one left.
  describe('production switch', () => {
    const otherProduction = {
      ...production,
      id: 'production-2',
      name: 'Sprite Fright'
    }

    const drillDownActions = [
      'loadAssets',
      'loadShots',
      'loadTasks',
      'loadProductionDaysOff'
    ]

    // The first call waits for the test to release it, the next ones answer
    // at once.
    const holdFirstCall = answer => {
      let release = () => {}
      const action = vi.fn(answer).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            release = () => resolve(answer())
          })
      )
      return { action, release: () => release() }
    }

    const switchProduction = async store => {
      store.commit('SET_PRODUCTION', otherProduction)
      await flushPromises()
    }

    it.each([
      ['its asset type rows', 'loadAssetTypeScheduleItems', buildAssetTypeBars],
      ['its assets', 'loadAssets', () => undefined],
      ['its tasks', 'loadTasks', () => []],
      ['the days off', 'loadProductionDaysOff', () => ({})]
    ])('stops an expand all waiting for %s', async (_, name, answer) => {
      const held = holdFirstCall(answer)
      const { scheduleWidget, store, storeActions, wrapper } = await mountPage({
        actions: { [name]: held.action }
      })
      findSchedule(wrapper).vm.$emit('expand-all')
      await flushPromises()
      drillDownActions.forEach(action => storeActions[action].mockClear())
      scheduleWidget.methods.refreshItemPositions.mockClear()

      await switchProduction(store)
      held.release()
      await waitForLoad()

      drillDownActions.forEach(action => {
        expect(storeActions[action]).not.toHaveBeenCalled()
      })
      expect(scheduleWidget.methods.refreshItemPositions).not.toHaveBeenCalled()
    })

    it('expands the new production after an expand all it interrupted', async () => {
      const held = holdFirstCall(buildAssetTypeBars)
      const { store, storeActions, wrapper } = await mountPage({
        actions: { loadAssetTypeScheduleItems: held.action }
      })
      findSchedule(wrapper).vm.$emit('expand-all')
      await flushPromises()
      await switchProduction(store)
      held.release()
      await waitForLoad()

      findSchedule(wrapper).vm.$emit('expand-all')
      await waitForLoad()

      expect(
        payloadsOf(storeActions.loadAssetTypeScheduleItems).map(
          payload => payload.production.id
        )
      ).toEqual(['production-1', 'production-2'])
    })

    it('expands the new production after an expand all that finished', async () => {
      const { store, storeActions, wrapper } = await mountPage()
      findSchedule(wrapper).vm.$emit('expand-all')
      await waitForLoad()
      await switchProduction(store)
      await waitForLoad()

      findSchedule(wrapper).vm.$emit('expand-all')
      await waitForLoad()

      expect(
        payloadsOf(storeActions.loadAssetTypeScheduleItems).map(
          payload => payload.production.id
        )
      ).toEqual(['production-1', 'production-2'])
    })

    it('stops an expand all when the page is left', async () => {
      const held = holdFirstCall(buildAssetTypeBars)
      const { storeActions, wrapper } = await mountPage({
        actions: { loadAssetTypeScheduleItems: held.action }
      })
      findSchedule(wrapper).vm.$emit('expand-all')
      await flushPromises()

      wrapper.unmount()
      mountedPage = null
      held.release()
      await flushPromises()

      expect(storeActions.loadAssets).not.toHaveBeenCalled()
      expect(storeActions.loadShots).not.toHaveBeenCalled()
    })

    it('exports nothing once the production changed', async () => {
      const held = holdFirstCall(buildAssetTypeBars)
      const { scheduleWidget, store, wrapper } = await mountPage({
        actions: { loadAssetTypeScheduleItems: held.action }
      })
      await waitForLoad()
      findIconButton(wrapper, 'schedule.export').vm.$emit('click')
      await flushPromises()
      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()

      await switchProduction(store)
      held.release()
      await waitForLoad()

      expect(scheduleWidget.methods.exportData).not.toHaveBeenCalled()
      // the modal left open would offer to export the new production
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
    })

    it('stops loading the side panel entities once the production changed', async () => {
      const held = holdFirstCall(() => [])
      const { store, storeActions, wrapper } = await mountPage({
        actions: { loadTasks: held.action }
      })
      findSchedule(wrapper).vm.$emit('item-selected', rowsOf(wrapper)[0])
      await flushPromises()

      await switchProduction(store)
      held.release()
      await waitForLoad()

      expect(storeActions.loadAssets).not.toHaveBeenCalled()
    })

    it('leaves the side panel of the new production empty', async () => {
      const held = holdFirstCall(() => undefined)
      const { store, wrapper } = await mountPage({
        actions: { loadAssets: held.action },
        getters: {
          productionAssetTypes: () => [
            { id: 'asset-type-props', name: 'Props', task_types: [] }
          ]
        }
      })
      findSchedule(wrapper).vm.$emit('item-selected', rowsOf(wrapper)[0])
      await flushPromises()

      // The new production loads, its side panel closed, before the assets
      // of the one left arrive.
      await switchProduction(store)
      await waitForLoad()
      held.release()
      await flushPromises()
      await toggleSidePanel(wrapper)

      expect(wrapper.findAll('.side-column .assignment-item')).toHaveLength(0)
    })
  })

  describe('filter preferences', () => {
    const zoomField = wrapper => wrapper.findComponent(ComboboxNumber)
    const entityField = wrapper => findCombobox(wrapper, 'main.entities')

    it('opens on the week zoom', async () => {
      const { wrapper } = await mountPage()

      expect(zoomField(wrapper).props('modelValue')).toBe(1)
    })

    it('offers the full project zoom before the week one', async () => {
      const { wrapper } = await mountPage()

      expect(
        zoomField(wrapper)
          .props('options')
          .map(option => option.value)
      ).toEqual([0, 1, 2, 3, 4])
    })

    it('restores the filters of the last visit', async () => {
      const first = await mountPage()
      zoomField(first.wrapper).vm.$emit('update:model-value', 2)
      entityField(first.wrapper).vm.$emit('update:model-value', 'Shot')
      await setTaskTypeVisible(first.wrapper, 'tt-animation', false)
      first.wrapper.unmount()

      const { wrapper } = await mountPage()

      expect(zoomField(wrapper).props('modelValue')).toBe(2)
      expect(entityField(wrapper).props('modelValue')).toBe('Shot')
      expect(
        wrapper.findComponent(ComboboxOptions).props('modelValue')
      ).toMatchObject({ 'tt-animation': false })
    })

    it('prefers the query to the stored filters', async () => {
      const first = await mountPage()
      zoomField(first.wrapper).vm.$emit('update:model-value', 2)
      entityField(first.wrapper).vm.$emit('update:model-value', 'Shot')
      await flushPromises()
      first.wrapper.unmount()

      const { wrapper } = await mountPage({ query: { zoom: '1', type: 'Asset' } })

      expect(zoomField(wrapper).props('modelValue')).toBe(1)
      expect(entityField(wrapper).props('modelValue')).toBe('Asset')
    })
  })

  describe('route', () => {
    it('pushes a history entry when the mode changes', async () => {
      const { router, wrapper } = await mountPage()
      const push = vi.spyOn(router, 'push')
      const replace = vi.spyOn(router, 'replace')

      findCombobox(wrapper, 'schedule.mode').vm.$emit(
        'update:model-value',
        'real'
      )
      await flushPromises()

      expect(router.currentRoute.value.query.mode).toBe('real')
      expect(push).toHaveBeenCalledTimes(1)
      expect(replace).not.toHaveBeenCalled()
    })
  })

  // The date fields of the page are utc ones: they hold a day at UTC
  // midnight. At 00:30 local time, east of UTC, the UTC day is still the
  // day before.
  describe('toolbar', () => {
    it('hides the date row until the more filters button is clicked', async () => {
      const { wrapper } = await mountPage()
      const rows = wrapper.findAll('.toolbar-row')
      expect(rows).toHaveLength(2)
      // the page is not attached to the document: read the v-show style
      expect(rows[1].attributes('style')).toContain('display: none')

      await wrapper
        .findComponent({ name: 'FiltersToggle' })
        .vm.$emit('update:modelValue', true)
      expect(rows[1].attributes('style') ?? '').not.toContain('display: none')
    })
  })

  describe('default dates', () => {
    const today = new Date('2026-10-06T00:00:00.000Z')
    const fieldDates = parent =>
      parent
        .findAllComponents({ name: 'DateField' })
        .map(field => field.props('modelValue'))

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] })
      vi.setSystemTime(new Date(2026, 9, 6, 0, 30))
    })

    afterEach(() => {
      vi.useRealTimers()
      assetStore.cache.assets = []
      assetStore.cache.assetMap.clear()
    })

    it('ranges a production without dates from the local day', async () => {
      const { wrapper } = await mountPage({
        getters: {
          currentProduction: () => ({
            ...production,
            start_date: null,
            end_date: null
          })
        }
      })

      expect(fieldDates(wrapper.find('.schedule-toolbar'))).toEqual([
        today,
        new Date('2027-04-06T23:59:59.999Z')
      ])
    })
  })

  // The start and end dates of the toolbar move the view and, once the
  // production has them, set its own dates: Zou lets an admin or a manager
  // of the production change them, and no one else.
  describe('production dates', () => {
    const toolbarDateFields = wrapper =>
      wrapper.find('.schedule-toolbar').findAllComponents(DateField)
    const findDatesHelp = wrapper =>
      wrapper.find('.schedule-toolbar').findComponent(InfoQuestionMark)

    it('sets the production date a manager picks', async () => {
      const { storeActions, wrapper } = await mountPage()
      const fields = toolbarDateFields(wrapper)
      expect(fields.map(field => field.props('disabled'))).toEqual([
        false,
        false
      ])
      expect(findDatesHelp(wrapper).exists()).toBe(false)

      fields[0].vm.$emit(
        'update:model-value',
        new Date('2026-01-15T00:00:00.000Z')
      )
      await flushPromises()

      expect(payloadsOf(storeActions.editProduction)).toEqual([
        { id: 'production-1', start_date: '2026-01-15' }
      ])
    })

    it.each([
      ['a supervisor', { isCurrentUserProductionSupervisor: () => true }],
      ['an artist', {}]
    ])('locks the production dates for %s and tells why', async (
      _label,
      getters
    ) => {
      const { wrapper } = await mountPage({
        getters: { isCurrentUserProductionManager: () => false, ...getters }
      })

      expect(
        toolbarDateFields(wrapper).map(field => field.props('disabled'))
      ).toEqual([true, true])
      expect(findDatesHelp(wrapper).props('text')).toBe(
        'schedule.production_dates_locked'
      )
    })

    // The field of the toolbar stays across a production switch, while the
    // saves and the refusals belong to one production.
    describe('across productions', () => {
      const secondProduction = {
        ...production,
        id: 'production-2',
        name: 'Second Production',
        start_date: '2025-06-02'
      }
      const startField = wrapper => toolbarDateFields(wrapper)[0]
      const shownStart = wrapper =>
        moment.utc(startField(wrapper).props('modelValue')).format('YYYY-MM-DD')
      const pick = async (wrapper, date) => {
        startField(wrapper).vm.$emit(
          'update:model-value',
          new Date(`${date}T00:00:00Z`)
        )
        await flushPromises()
      }
      const settle = async () => {
        for (let index = 0; index < 20; index++) await flushPromises()
      }
      const switchProduction = async store => {
        store.commit('SET_PRODUCTION', secondProduction)
        await waitForLoad()
      }

      beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
      })

      // refused twice, then taken: a loop must not hang the run
      const refuseTwice = () => {
        let nbCalls = 0
        return vi.fn(() => {
          nbCalls += 1
          return nbCalls <= 2
            ? Promise.reject(buildRefusal(500))
            : Promise.resolve()
        })
      }

      it('shows the date of the production switched to after a refusal', async () => {
        const editProduction = refuseTwice()
        const { store, wrapper } = await mountPage({
          actions: { editProduction }
        })
        await pick(wrapper, '2026-01-15')
        await settle()
        await switchProduction(store)

        await pick(wrapper, '2025-07-01')
        await settle()

        expect(shownStart(wrapper)).toBe('2025-06-02')
        expect(payloadsOf(editProduction)).toEqual([
          { id: 'production-1', start_date: '2026-01-15' },
          { id: 'production-2', start_date: '2025-07-01' }
        ])
      })

      it('sends no save again when a production keeps refusing', async () => {
        let nbCalls = 0
        // capped: a loop must not hang the run
        const editProduction = vi.fn(() => {
          nbCalls += 1
          return nbCalls <= 8
            ? Promise.reject(buildRefusal(403))
            : Promise.resolve()
        })
        const { store, wrapper } = await mountPage({
          actions: { editProduction }
        })
        await pick(wrapper, '2026-01-15')
        await settle()
        await switchProduction(store)

        await pick(wrapper, '2025-07-01')
        await settle()

        expect(editProduction).toHaveBeenCalledTimes(2)
      })

      it('keeps the save of a production left out of the next one', async () => {
        const held = []
        const editProduction = vi.fn(
          () => new Promise((resolve, reject) => held.push({ resolve, reject }))
        )
        const { store, wrapper } = await mountPage({
          actions: { editProduction }
        })
        await pick(wrapper, '2026-01-15')
        await switchProduction(store)
        await pick(wrapper, '2025-07-01')

        held[0].resolve()
        await settle()
        held[1].reject(buildRefusal(500))
        await settle()

        expect(shownStart(wrapper)).toBe('2025-06-02')
      })

      // The refusal on the second production comes before the answer on
      // the first.
      it('puts back the date of the production switched to, its refusal first', async () => {
        const held = []
        const editProduction = vi.fn(
          () => new Promise((resolve, reject) => held.push({ resolve, reject }))
        )
        const { store, wrapper } = await mountPage({
          actions: { editProduction }
        })
        await pick(wrapper, '2026-01-15')
        await switchProduction(store)
        await pick(wrapper, '2025-07-01')

        held[1].reject(buildRefusal(500))
        await settle()
        held[0].resolve()
        await settle()

        expect(shownStart(wrapper)).toBe('2025-06-02')
      })

      // Another session moved the date while the save was pending: the field
      // shows its date, which the watcher does not save again.
      it('puts back the date another session set during the save', async () => {
        let refuse
        const editProduction = vi.fn(
          () =>
            new Promise((resolve, reject) => {
              refuse = () => reject(buildRefusal(403))
            })
        )
        const { store, wrapper } = await mountPage({
          actions: { editProduction }
        })
        await pick(wrapper, '2026-01-15')
        // project:update reloads the production
        store.commit('SET_PRODUCTION', {
          ...production,
          start_date: '2026-02-02'
        })

        refuse()
        await settle()

        expect(shownStart(wrapper)).toBe('2026-02-02')
        expect(editProduction).toHaveBeenCalledTimes(1)
      })

      // project:update reloads the production in place
      it('puts back the date another session set meanwhile', async () => {
        const editProduction = refuseTwice()
        const { store, wrapper } = await mountPage({
          actions: { editProduction }
        })
        await pick(wrapper, '2026-01-15')
        await settle()
        store.commit('SET_PRODUCTION', {
          ...production,
          start_date: '2026-02-02'
        })
        await waitForLoad()

        await pick(wrapper, '2026-03-03')
        await settle()

        expect(shownStart(wrapper)).toBe('2026-02-02')
        expect(editProduction).toHaveBeenCalledTimes(2)
      })
    })

    // Two dates picked before the first answer: the field shows what Zou
    // took.
    it('keeps the production date Zou took after an overlapping refusal', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const settles = []
      const { wrapper } = await mountPage({
        actions: {
          editProduction: vi.fn(
            () =>
              new Promise((resolve, reject) => {
                settles.push({ resolve, reject })
              })
          )
        }
      })
      const endField = () => toolbarDateFields(wrapper)[1]

      endField().vm.$emit('update:model-value', new Date('2026-11-27T00:00:00Z'))
      await flushPromises()
      endField().vm.$emit('update:model-value', new Date('2026-11-30T00:00:00Z'))
      await flushPromises()
      settles[0].reject(buildRefusal(403))
      await flushPromises()
      settles[1].resolve()
      await flushPromises()

      expect(
        moment.utc(endField().props('modelValue')).format('YYYY-MM-DD')
      ).toBe('2026-11-30')
    })

    it('puts back a production date whose save fails, and says so', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const failure = Object.assign(new Error('Failed'), { status: 500 })
      errors.markRequestFailure(failure)
      const { wrapper } = await mountPage({
        actions: { editProduction: vi.fn(() => Promise.reject(failure)) }
      })

      const rejections = await recordUnhandledRejections(async () => {
        toolbarDateFields(wrapper)[1].vm.$emit(
          'update:model-value',
          new Date('2026-11-30T00:00:00.000Z')
        )
        await flushPromises()
      })

      expect(rejections).toEqual([])
      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(
        moment.utc(toolbarDateFields(wrapper)[1].props('modelValue'))
          .format('YYYY-MM-DD')
      ).toBe(production.end_date)
      expect(findSaveError(wrapper).props('text')).toBe(
        `main.cell_save_error {"name":"${production.name}"}`
      )
    })
  })

  // The view of an episode drew the task type bars of the production, so
  // the dates planned for the episode in the all-episodes view never
  // showed there, and a move from the episode view changed the production.
  // A collapsed bar holds no row yet: moved as it is, its episodes stayed
  // out of the new dates with nothing asked, unlike the same move unfolded.
  describe('moving a collapsed task type bar', () => {
    const episodeRow = {
      id: 'row-e01',
      object_id: 'episode-1',
      task_type_id: 'task-type-modeling',
      name: 'E01',
      start_date: '2026-02-02',
      end_date: '2026-02-06'
    }
    const mountAllEpisodes = () =>
      mountPage({
        getters: {
          currentEpisode: () => ({ id: 'all', name: 'All' }),
          isTVShow: () => true
        },
        actions: {
          loadEpisodeScheduleItems: vi.fn(() => [{ ...episodeRow }])
        }
      })

    it('applies the move to the rows it loads and asks first', async () => {
      const { scheduleWidget, storeActions, wrapper } = await mountAllEpisodes()
      const [bar] = rowsOf(wrapper)
      bar.task_type_id = episodeRow.task_type_id
      scheduleWidget.methods.applyMoveToLoadedRows.mockImplementationOnce(
        item => {
          const [row] = item.children
          row._dragOrigStartDate = row.startDate.clone()
          row._dragOrigEndDate = row.endDate.clone()
          row.startDate = row.startDate.clone().add(1, 'days')
        }
      )

      await changeItem(wrapper, bar)

      expect(scheduleWidget.methods.applyMoveToLoadedRows).toHaveBeenCalledWith(
        bar
      )
      expect(wrapper.findComponent(ConfirmModal).props('text')).toContain(
        '"count":1'
      )
      expect(storeActions.saveScheduleItem).not.toHaveBeenCalled()
    })

    it('saves right away when no row falls out of the new dates', async () => {
      const { scheduleWidget, storeActions, wrapper } = await mountAllEpisodes()
      const [bar] = rowsOf(wrapper)
      scheduleWidget.methods.applyMoveToLoadedRows.mockClear()

      await changeItem(wrapper, bar)

      expect(scheduleWidget.methods.applyMoveToLoadedRows).toHaveBeenCalledOnce()
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
      expect(payloadsOf(storeActions.saveScheduleItem)).toEqual([bar])
    })

    it('reloads nothing for an unfolded bar', async () => {
      const { storeActions, wrapper } = await mountAllEpisodes()
      const [bar] = rowsOf(wrapper)
      bar.expanded = true
      storeActions.loadEpisodeScheduleItems.mockClear()

      await changeItem(wrapper, bar)

      expect(storeActions.loadEpisodeScheduleItems).not.toHaveBeenCalled()
    })
  })

  describe('episode view', () => {
    const episode = { id: 'episode-3', name: 'E03' }
    const episodeRowOf = taskType => ({
      id: `${taskType.id}-e03`,
      object_id: episode.id,
      task_type_id: taskType.id,
      name: episode.name,
      start_date: '2026-02-10',
      end_date: '2026-02-20'
    })
    const mountEpisode = () =>
      mountPage({
        actions: {
          loadEpisodeScheduleItems: vi.fn((_, { taskType }) => [
            episodeRowOf(taskType)
          ])
        },
        getters: {
          currentEpisode: () => episode,
          isTVShow: () => true
        }
      })

    it('draws each task type bar on the row of the episode', async () => {
      const { storeActions, wrapper } = await mountEpisode()

      expect(
        storeActions.loadEpisodeScheduleItems.mock.calls.map(
          ([, { episodeId }]) => episodeId
        )
      ).toEqual(['episode-3', 'episode-3', 'episode-3'])
      expect(
        rowsOf(wrapper).map(row => [
          row.id,
          format(row.startDate),
          format(row.endDate)
        ])
      ).toEqual([
        ['tt-modeling-e03', '2026-02-10', '2026-02-20'],
        ['tt-layout-e03', '2026-02-10', '2026-02-20'],
        ['tt-animation-e03', '2026-02-10', '2026-02-20']
      ])
    })

    it('saves a moved task type bar on the row of the episode', async () => {
      const { storeActions, wrapper } = await mountEpisode()
      const bar = rowsOf(wrapper)[0]
      bar.startDate = day('2026-02-12')
      bar.endDate = day('2026-02-25')

      await changeItem(wrapper, bar)

      expect(payloadsOf(storeActions.saveScheduleItem)).toEqual([bar])
      expect(bar.id).toBe('tt-modeling-e03')
      expect(bar.start_date).toBe('2026-02-12')
    })
  })

  describe('bar and task changes', () => {
    const buildBar = (start, end) => ({
      start_date: '2026-03-01',
      end_date: '2026-03-02',
      startDate: day(start),
      endDate: day(end)
    })

    // Monday 9 February, one working day
    const buildVersionedTask = (assignees, parentElement) => ({
      type: 'Task',
      id: 'task-1',
      versionedTaskId: 'link-1',
      estimation: 8 * 60,
      assignees,
      startDate: day('2026-02-09'),
      endDate: day('2026-02-09'),
      parentElement
    })

    // The drill-down groups unassigned tasks under a local 'unassigned' row
    // that is not a person id known to the API.
    it('drops the unassigned placeholder when a task of a version moves', async () => {
      const { storeActions, wrapper } = await mountPage({
        query: { version: unlockedVersion.id },
        versions: [unlockedVersion]
      })
      const entityBar = buildBar('2026-02-02', '2026-02-27')
      entityBar.parentElement = rowsOf(wrapper)[0]

      await changeItem(wrapper, buildVersionedTask(['unassigned'], entityBar))
      await changeItem(wrapper, buildVersionedTask(['person-1'], entityBar))

      expect(payloadsOf(storeActions.updateScheduleVersionedTask)).toEqual([
        {
          id: 'link-1',
          estimation: 480,
          startDate: '2026-02-09',
          dueDate: '2026-02-09',
          assignees: []
        },
        {
          id: 'link-1',
          estimation: 480,
          startDate: '2026-02-09',
          dueDate: '2026-02-09',
          assignees: ['person-1']
        }
      ])
      expect(storeActions.updateTask).not.toHaveBeenCalled()
    })

    // The Excel export and the side panel date ranges read the raw
    // start_date / end_date strings, while a drag moves the moments.
    // The bar above grows to hold the one that moved and keeps the rest of
    // its own span: fitting it to the min and max of its children collapsed
    // a bar drafted wider than its work (here, a start a month ahead of any
    // of it) the moment any child was nudged, and pulled its end out to a
    // sibling that had not moved at all.
    it('saves a moved entity bar and the task type bar it grew, with their raw dates', async () => {
      const { storeActions, wrapper } = await mountPage()
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedBar = buildBar('2026-04-01', '2026-04-10')
      const otherBar = buildBar('2026-05-01', '2026-05-20')
      taskTypeBar.children = [movedBar, otherBar]
      movedBar.parentElement = taskTypeBar
      otherBar.parentElement = taskTypeBar

      await changeItem(wrapper, movedBar)

      const saved = payloadsOf(storeActions.saveScheduleItem)
      expect(saved.map(bar => [bar.start_date, bar.end_date])).toEqual([
        ['2026-02-01', '2026-04-10'],
        ['2026-04-01', '2026-04-10']
      ])
      expect(saved[0].id).toBe('bar-modeling')
    })

    // An episode view only holds the sequences and edits of that episode,
    // and the main pack view its asset types, while the task type bar spans
    // the whole production: their dates can widen it, never shrink it.
    it.each([
      ['an episode', { id: 'episode-3', name: 'E03' }],
      ['the main pack', { id: 'main', name: 'Main Pack' }]
    ])('never shrinks the task type bar from %s view', async (_, episode) => {
      const { storeActions, wrapper } = await mountPage({
        getters: {
          currentEpisode: () => episode,
          isTVShow: () => true
        }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedBar = buildBar('2026-02-10', '2026-02-20')
      taskTypeBar.children = [movedBar]
      movedBar.parentElement = taskTypeBar

      await changeItem(wrapper, movedBar)

      expect(format(taskTypeBar.startDate)).toBe('2026-02-01')
      expect(format(taskTypeBar.endDate)).toBe('2026-03-01')
      expect(payloadsOf(storeActions.saveScheduleItem)).toEqual([movedBar])

      movedBar.endDate = day('2026-03-15')
      await changeItem(wrapper, movedBar)

      expect(format(taskTypeBar.startDate)).toBe('2026-02-01')
      expect(taskTypeBar.end_date).toBe('2026-03-15')
      expect(payloadsOf(storeActions.saveScheduleItem)[1].id).toBe(
        'bar-modeling'
      )
    })

    // A drag moves the tasks under a bar: the widget stamps where
    // each one started from, the page asks before saving them all.
    it('asks before saving the tasks a dragged row carried along', async () => {
      const { storeActions, wrapper } = await mountPage()
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedBar = buildBar('2026-02-11', '2026-02-20')
      taskTypeBar.children = [movedBar]
      movedBar.parentElement = taskTypeBar
      // Monday 9 to Wednesday 11 February, moved by ten days
      const task = {
        type: 'Task',
        id: 'task-1',
        assignees: ['person-1'],
        estimation: 3 * 8 * 60,
        startDate: day('2026-02-19'),
        endDate: day('2026-02-21'),
        _dragOrigStartDate: day('2026-02-09'),
        _dragOrigEndDate: day('2026-02-11'),
        parentElement: movedBar
      }
      movedBar.children = new Map([['person-1', [task]]])

      await changeItem(wrapper, movedBar)

      expect(wrapper.findComponent(ConfirmModal).props('text')).toContain(
        '"count":1'
      )
      expect(storeActions.updateTask).not.toHaveBeenCalled()

      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()

      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
      expect(payloadsOf(storeActions.updateTask)).toHaveLength(1)
      // the drag stamps say the bar was moved, so it keeps the window it
      // was dragged to rather than being redated from its estimation
      expect(payloadsOf(storeActions.updateTask)[0].data).toMatchObject({
        start_date: '2026-02-19',
        due_date: '2026-02-21'
      })
      // the page hands the store its reactive proxy of the bar
      expect(
        payloadsOf(storeActions.saveScheduleItem).map(bar => bar.start_date)
      ).toContain('2026-02-11')
    })

    // A confirmed move can save a thousand tasks: the modal shows it is
    // working and how far it got, and ignores a cancel in the meantime.
    it('reports the progress of a long confirmation', async () => {
      const resolvers = []
      const { storeActions, wrapper } = await mountPage({
        actions: {
          updateTask: vi.fn(() => new Promise(resolve => resolvers.push(resolve)))
        }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedBar = buildBar('2026-02-11', '2026-02-20')
      taskTypeBar.children = [movedBar]
      movedBar.parentElement = taskTypeBar
      const tasks = Array.from({ length: 12 }, (_, index) => ({
        type: 'Task',
        id: `task-${index}`,
        assignees: ['person-1'],
        estimation: 8 * 60,
        startDate: day('2026-02-19'),
        endDate: day('2026-02-19'),
        _dragOrigStartDate: day('2026-02-09'),
        _dragOrigEndDate: day('2026-02-09'),
        parentElement: movedBar
      }))
      movedBar.children = new Map([['person-1', tasks]])
      await changeItem(wrapper, movedBar)

      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()

      // the bar and the first nine tasks are in flight
      expect(wrapper.findComponent(ConfirmModal).props('isLoading')).toBe(true)
      expect(wrapper.findComponent(ConfirmModal).props('progress')).toBe(0)
      expect(storeActions.updateTask).toHaveBeenCalledTimes(9)

      wrapper.findComponent(ConfirmModal).vm.$emit('cancel')
      await flushPromises()
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(true)

      resolvers.splice(0).forEach(resolve => resolve())
      await flushPromises()
      expect(wrapper.findComponent(ConfirmModal).props('progress')).toBe(77)
      expect(storeActions.updateTask).toHaveBeenCalledTimes(12)

      resolvers.splice(0).forEach(resolve => resolve())
      await flushPromises()
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
    })

    it('keeps the confirmation open until the widened bars are saved', async () => {
      const resolvers = []
      const { wrapper } = await mountPage({
        actions: {
          saveScheduleItem: vi.fn(
            () => new Promise(resolve => resolvers.push(resolve))
          )
        }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedBar = buildBar('2026-02-11', '2026-02-20')
      taskTypeBar.children = [movedBar]
      movedBar.parentElement = taskTypeBar
      // Monday 2 to Friday 27 February: the task widens its bar
      const task = {
        type: 'Task',
        id: 'task-1',
        assignees: ['person-1'],
        estimation: 20 * 8 * 60,
        startDate: day('2026-02-02'),
        endDate: day('2026-02-27'),
        _dragOrigStartDate: day('2026-01-26'),
        _dragOrigEndDate: day('2026-02-20'),
        parentElement: movedBar
      }
      movedBar.children = new Map([['person-1', [task]]])
      await changeItem(wrapper, movedBar)

      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()
      // the moved bar, then the bar the task widens
      expect(resolvers).toHaveLength(2)

      resolvers.shift()()
      await flushPromises()
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(true)

      resolvers.splice(0).forEach(resolve => resolve())
      await flushPromises()
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
    })

    // A task stretching past both ends of its bars must save each bar once
    // with its two new dates: two requests racing could keep a stale end.
    it('saves each bar a task widens once', async () => {
      const { storeActions, wrapper } = await mountPage()
      const taskTypeBar = buildBar('2026-01-06', '2026-01-15')
      const entityBar = buildBar('2026-01-07', '2026-01-14')
      entityBar.parentElement = taskTypeBar
      // Monday 5 to Friday 16: ten working days
      const task = {
        type: 'Task',
        id: 'task-1',
        assignees: [],
        estimation: 10 * 8 * 60,
        startDate: day('2026-01-05'),
        endDate: day('2026-01-16'),
        parentElement: entityBar
      }

      await changeItem(wrapper, task)

      expect(payloadsOf(storeActions.saveScheduleItem)).toEqual([
        entityBar,
        taskTypeBar
      ])
      expect(
        [entityBar, taskTypeBar].map(bar => [bar.start_date, bar.end_date])
      ).toEqual([
        ['2026-01-05', '2026-01-16'],
        ['2026-01-05', '2026-01-16']
      ])
      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-1',
          data: {
            estimation: 4800,
            start_date: '2026-01-05',
            due_date: '2026-01-16'
          }
        }
      ])
    })
  })

  // A bar whose change Zou refuses goes back where the drag found it, and a
  // line under the toolbar says so.
  describe('refused changes', () => {
    const refuse = () => vi.fn(() => Promise.reject(buildRefusal(403)))
    const datesOf = bar => [format(bar.startDate), format(bar.endDate)]

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    // Moved by the widget from Monday 9 to Monday 16 February.
    const buildMovedTask = (parentElement, id = 'task-1', name = 'Chair') => ({
      type: 'Task',
      id,
      entity: { name },
      assignees: ['person-1'],
      estimation: 8 * 60,
      startDate: day('2026-02-16'),
      endDate: day('2026-02-16'),
      _dragOrigStartDate: day('2026-02-09'),
      _dragOrigEndDate: day('2026-02-09'),
      _dragOrigEstimation: 8 * 60,
      parentElement
    })

    const buildEntityRow = taskTypeBar => ({
      id: 'bar-props',
      name: 'Props',
      start_date: '2026-02-02',
      end_date: '2026-02-27',
      startDate: day('2026-02-02'),
      endDate: day('2026-02-27'),
      parentElement: taskTypeBar
    })

    it('puts back a task whose move Zou refuses, and says so', async () => {
      const { scheduleWidget, wrapper } = await mountPage({
        actions: { updateTask: refuse() }
      })
      const entityRow = buildEntityRow(rowsOf(wrapper)[0])
      const task = buildMovedTask(entityRow)

      await changeItem(wrapper, task)

      expect(datesOf(task)).toEqual(['2026-02-09', '2026-02-09'])
      expect(findSaveError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"Chair"}'
      )
      expect(findSaveError(wrapper).classes()).toContain('has-text-centered')
      expect(scheduleWidget.methods.refreshItemPositions).toHaveBeenCalledWith(
        entityRow
      )
      expect(console.error).toHaveBeenCalled()
    })

    it('puts back a row whose move Zou refuses, and its task type bar', async () => {
      const { wrapper } = await mountPage({
        actions: { saveScheduleItem: refuse() }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const taskTypeDates = datesOf(taskTypeBar)
      const movedRow = {
        ...buildEntityRow(taskTypeBar),
        startDate: day('2026-04-01'),
        endDate: day('2026-04-10'),
        _dragOrigStartDate: day('2026-02-02'),
        _dragOrigEndDate: day('2026-02-11')
      }
      taskTypeBar.children = [movedRow]

      await changeItem(wrapper, movedRow)

      expect(datesOf(movedRow)).toEqual(['2026-02-02', '2026-02-11'])
      expect([movedRow.start_date, movedRow.end_date]).toEqual([
        '2026-02-02',
        '2026-02-11'
      ])
      expect(datesOf(taskTypeBar)).toEqual(taskTypeDates)
      expect(findSaveError(wrapper).props('text')).toBe('main.cells_save_error')
    })

    // A confirmed move saves a thousand tasks: one refused, the others still
    // move.
    it('saves the other tasks of a confirmed move when one is refused', async () => {
      const { storeActions, wrapper } = await mountPage({
        actions: {
          updateTask: vi.fn((_, { taskId }) =>
            taskId === 'task-2'
              ? Promise.reject(buildRefusal(403))
              : Promise.resolve()
          )
        }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedRow = {
        ...buildEntityRow(taskTypeBar),
        _dragOrigStartDate: day('2026-01-26'),
        _dragOrigEndDate: day('2026-02-20')
      }
      taskTypeBar.children = [movedRow]
      const tasks = [
        buildMovedTask(movedRow, 'task-1', 'Chair'),
        buildMovedTask(movedRow, 'task-2', 'Lamp'),
        buildMovedTask(movedRow, 'task-3', 'Table')
      ]
      movedRow.children = new Map([['person-1', tasks]])
      await changeItem(wrapper, movedRow)

      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()

      expect(storeActions.updateTask).toHaveBeenCalledTimes(3)
      expect(tasks.map(datesOf)).toEqual([
        ['2026-02-16', '2026-02-16'],
        ['2026-02-09', '2026-02-09'],
        ['2026-02-16', '2026-02-16']
      ])
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
      expect(findSaveError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"Lamp"}'
      )
    })

    // The row a confirmed move saves first, refused: the tasks it carried
    // still save.
    it('puts back the row of a confirmed move Zou refuses', async () => {
      const { storeActions, wrapper } = await mountPage({
        actions: { saveScheduleItem: refuse() }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedRow = {
        ...buildEntityRow(taskTypeBar),
        startDate: day('2026-02-09'),
        endDate: day('2026-03-06'),
        _dragOrigStartDate: day('2026-02-02'),
        _dragOrigEndDate: day('2026-02-27')
      }
      taskTypeBar.children = [movedRow]
      const task = buildMovedTask(movedRow)
      movedRow.children = new Map([['person-1', [task]]])
      await changeItem(wrapper, movedRow)

      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()

      expect(datesOf(movedRow)).toEqual(['2026-02-02', '2026-02-27'])
      expect(storeActions.updateTask).toHaveBeenCalledTimes(1)
      expect(datesOf(task)).toEqual(['2026-02-16', '2026-02-16'])
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
      // the row and the task type bar the fit grew to hold it again: two
      // refusals, so the message counts them rather than naming one
      expect(findSaveError(wrapper).props('text')).toBe('main.cells_save_error')
    })

    // A confirmed move saves its tasks in batches of ten: a refusal in the
    // first batch stays said after the second goes through.
    it('keeps saying a refusal of an early batch of a confirmed move', async () => {
      const { wrapper } = await mountPage({
        actions: {
          updateTask: vi.fn((_, { taskId }) =>
            taskId === 'task-2'
              ? Promise.reject(buildRefusal(403))
              : Promise.resolve()
          )
        }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedRow = {
        ...buildEntityRow(taskTypeBar),
        _dragOrigStartDate: day('2026-01-26'),
        _dragOrigEndDate: day('2026-02-20')
      }
      taskTypeBar.children = [movedRow]
      const tasks = Array.from({ length: 15 }, (_, index) =>
        buildMovedTask(movedRow, `task-${index + 1}`, `Asset ${index + 1}`)
      )
      movedRow.children = new Map([['person-1', tasks]])
      await changeItem(wrapper, movedRow)

      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()

      expect(datesOf(tasks[1])).toEqual(['2026-02-09', '2026-02-09'])
      expect(findSaveError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"Asset 2"}'
      )
    })

    // The tasks under a row may carry no estimation stamp: a refused one
    // keeps its estimation.
    it('keeps the estimation of a refused task of a confirmed move', async () => {
      const { wrapper } = await mountPage({
        actions: { updateTask: refuse() }
      })
      const taskTypeBar = rowsOf(wrapper)[0]
      const movedRow = {
        ...buildEntityRow(taskTypeBar),
        _dragOrigStartDate: day('2026-01-26'),
        _dragOrigEndDate: day('2026-02-20')
      }
      taskTypeBar.children = [movedRow]
      const task = buildMovedTask(movedRow)
      delete task._dragOrigEstimation
      movedRow.children = new Map([['person-1', [task]]])
      await changeItem(wrapper, movedRow)

      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()

      expect(datesOf(task)).toEqual(['2026-02-09', '2026-02-09'])
      expect(task.estimation).toBe(8 * 60)
    })

    // Two selected tasks moved together each widen their row: refused, the
    // row goes back to the dates it had before both.
    it('puts back a row two selected tasks widened', async () => {
      const { wrapper } = await mountPage({
        actions: { updateTask: refuse(), saveScheduleItem: refuse() }
      })
      const entityRow = buildEntityRow(rowsOf(wrapper)[0])
      const first = {
        ...buildMovedTask(entityRow, 'task-1', 'Chair'),
        startDate: day('2026-03-02'),
        endDate: day('2026-03-02')
      }
      const second = {
        ...buildMovedTask(entityRow, 'task-2', 'Lamp'),
        startDate: day('2026-03-09'),
        endDate: day('2026-03-09')
      }
      entityRow.children = new Map([['person-1', [first, second]]])

      findSchedule(wrapper).vm.$emit('item-changed', first)
      findSchedule(wrapper).vm.$emit('item-changed', second)
      await flushPromises()

      expect(datesOf(first)).toEqual(['2026-02-09', '2026-02-09'])
      expect(datesOf(second)).toEqual(['2026-02-09', '2026-02-09'])
      expect(datesOf(entityRow)).toEqual(['2026-02-02', '2026-02-27'])
    })

    // A drag reassigns as it crosses the rows of the people: the rows of the
    // task type come back from Zou once the drag is over.
    const reassign = async (wrapper, task, from, to) => {
      findSchedule(wrapper).vm.$emit('item-unassign', task, from)
      findSchedule(wrapper).vm.$emit('item-assign', task, to)
      await flushPromises()
    }

    const buildAssignedTask = wrapper => {
      const entityRow = buildEntityRow(rowsOf(wrapper)[0])
      const task = buildMovedTask(entityRow)
      entityRow.children = new Map([
        ['person-1', [task]],
        ['person-2', []]
      ])
      return task
    }

    it('reloads the rows of a reassignment Zou refuses, and says so', async () => {
      const { storeActions, wrapper } = await mountPage({
        actions: { assignSelectedTasks: refuse() }
      })
      const task = buildAssignedTask(wrapper)
      const nbLoads = storeActions.loadTasks.mock.calls.length

      await reassign(wrapper, task, 'person-1', 'person-2')

      expect(storeActions.loadTasks).toHaveBeenCalledTimes(nbLoads + 1)
      expect(findSaveError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"Chair"}'
      )
    })

    // The rows of a production left meanwhile are gone: a refusal that comes
    // after the switch reloads nothing.
    it('reloads no rows of a reassignment refused after a production switch', async () => {
      let refuseAssignment
      const { storeActions, store, wrapper } = await mountPage({
        actions: {
          assignSelectedTasks: vi.fn(
            () =>
              new Promise((resolve, reject) => {
                refuseAssignment = () => reject(buildRefusal(403))
              })
          )
        }
      })
      const task = buildAssignedTask(wrapper)
      await reassign(wrapper, task, 'person-1', 'person-2')
      store.commit('SET_PRODUCTION', { ...production, id: 'production-2' })
      await waitForLoad()
      const nbLoads = storeActions.loadTasks.mock.calls.length

      refuseAssignment()
      await flushPromises()

      expect(storeActions.loadTasks).toHaveBeenCalledTimes(nbLoads)
    })

    // The drop saves the dates of the bar: that save going through must not
    // clear the refusal of the reassignment.
    it('keeps the refusal of a reassignment past the dates of its drop', async () => {
      const { storeActions, wrapper } = await mountPage({
        actions: { assignSelectedTasks: refuse() }
      })
      const task = buildAssignedTask(wrapper)
      const nbLoads = storeActions.loadTasks.mock.calls.length
      findSchedule(wrapper).vm.isEditingDates = true

      await reassign(wrapper, task, 'person-1', 'person-2')
      expect(storeActions.loadTasks).toHaveBeenCalledTimes(nbLoads)

      findSchedule(wrapper).vm.isEditingDates = false
      await changeItem(wrapper, task)

      expect(storeActions.updateTask).toHaveBeenCalled()
      expect(storeActions.loadTasks).toHaveBeenCalledTimes(nbLoads + 1)
      expect(findSaveError(wrapper).props('text')).toBe(
        'main.cell_save_error {"name":"Chair"}'
      )
    })
  })

  // Zou lets an admin or a manager of the production create, edit, delete,
  // and apply a version, and no one else: artists and supervisors only
  // switch versions.
  describe('version actions', () => {
    const shownVersionActions = wrapper =>
      [
        findIconButton(wrapper, 'schedule.new_version'),
        findIconButton(wrapper, 'schedule.edit_version'),
        findIconButton(wrapper, 'schedule.delete_version'),
        findButton(wrapper, 'schedule.apply_to_prod')
      ].map(button => button !== undefined)

    const findVersionCombobox = wrapper =>
      wrapper
        .findAllComponents(Combobox)
        .find(combobox => combobox.props('modelValue') === unlockedVersion.id)

    it('offers the version actions to a manager', async () => {
      const { wrapper } = await mountPage({
        query: { version: unlockedVersion.id },
        versions: [unlockedVersion]
      })

      expect(shownVersionActions(wrapper)).toEqual([true, true, true, true])
    })

    it.each([
      ['a supervisor', { isCurrentUserProductionSupervisor: () => true }],
      ['an artist', {}]
    ])('hides the version actions from %s', async (_label, getters) => {
      const { wrapper } = await mountPage({
        getters: { isCurrentUserProductionManager: () => false, ...getters },
        query: { version: unlockedVersion.id },
        versions: [unlockedVersion]
      })

      expect(shownVersionActions(wrapper)).toEqual([
        false,
        false,
        false,
        false
      ])
      expect(findVersionCombobox(wrapper).props('options')).toContainEqual(
        expect.objectContaining({ value: unlockedVersion.id })
      )
    })
  })

  // Applying a version locks it: the rows built while it was open must be
  // rebuilt read-only, once the version list says it is locked.
  describe('apply to production', () => {
    const applyVersion = async wrapper => {
      findButton(wrapper, 'schedule.apply_to_prod').vm.$emit('click')
      await flushPromises()
      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await waitForLoad()
    }

    const expandFirstRow = async wrapper => {
      findSchedule(wrapper).vm.$emit('root-element-expanded', rowsOf(wrapper)[0])
      await waitForLoad()
    }

    // The apply locks the version on the server only: the page learns it
    // from the version list it reloads afterwards.
    it('rebuilds the rows read-only once the version is applied', async () => {
      let isLockedOnServer = false
      const { scheduleWidget, storeActions, wrapper } = await mountPage({
        actions: {
          applyScheduleVersionToProduction: vi.fn(() => {
            isLockedOnServer = true
          }),
          loadScheduleVersions: vi.fn(({ commit, state }) => {
            if (isLockedOnServer) {
              commit(
                'SET_VERSIONS',
                state.scheduleVersions.map(version => ({
                  ...version,
                  locked: true
                }))
              )
            }
            return state.scheduleVersions
          })
        },
        query: { version: unlockedVersion.id },
        versions: [unlockedVersion]
      })
      await expandFirstRow(wrapper)
      await toggleSidePanel(wrapper)
      await pickTaskType(wrapper, 'tt-layout')
      const selectionResets =
        scheduleWidget.methods.resetSelection.mock.calls.length
      expect(rowsOf(wrapper).every(row => row.editable)).toBe(true)
      expect(rowsOf(wrapper)[0].children[0].editable).toBe(true)

      await applyVersion(wrapper)

      expect(payloadsOf(storeActions.applyScheduleVersionToProduction)).toEqual(
        [unlockedVersion.id]
      )
      expect(rowsOf(wrapper).some(row => row.editable)).toBe(false)
      expect(storeActions.loadAssetTypeScheduleItems).toHaveBeenCalledTimes(2)
      expect(rowsOf(wrapper)[0].children[0].editable).toBe(false)
      // the side panel leaves with the selection it worked on
      expect(scheduleWidget.methods.resetSelection).toHaveBeenCalledTimes(
        selectionResets + 1
      )
    })

    it('leaves the rows editable when the apply fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { storeActions, wrapper } = await mountPage({
        actions: {
          applyScheduleVersionToProduction: vi.fn(() =>
            Promise.reject(new Error('refused'))
          )
        },
        query: { version: unlockedVersion.id },
        versions: [unlockedVersion]
      })
      await expandFirstRow(wrapper)

      await applyVersion(wrapper)

      expect(wrapper.findComponent(ConfirmModal).props('isError')).toBe(true)
      expect(rowsOf(wrapper).every(row => row.editable)).toBe(true)
      expect(storeActions.loadAssetTypeScheduleItems).toHaveBeenCalledTimes(1)
    })
  })

  // The side panel assigns the props of the Modeling row to a team of two.
  describe('task assignments', () => {
    const versionOptions = {
      query: { version: unlockedVersion.id },
      versions: [unlockedVersion]
    }

    const mountAssignments = ({
      actions = {},
      getters = {},
      nbAssets = 2,
      ...options
    } = {}) => {
      const assets = propAssets.slice(0, nbAssets)
      assetStore.cache.assets = assets
      return mountPage({
        ...options,
        actions: {
          loadTasks: vi.fn(() =>
            assets.map(asset => ({
              id: `task-${asset.id}`,
              entity_id: asset.id,
              assignees: []
            }))
          ),
          ...actions
        },
        getters: {
          currentProduction: () => ({
            ...production,
            team: people.map(person => person.id)
          }),
          personMap: () => new Map(people.map(person => [person.id, person])),
          productionAssetTypes: () => [
            { id: 'asset-type-props', name: 'Props', task_types: [] }
          ],
          ...getters
        }
      })
    }

    const selectProps = async wrapper => {
      await toggleSidePanel(wrapper)
      await pickTaskType(wrapper, 'tt-modeling')
      await pickEntityGroup(wrapper)
    }

    // The Assets page sorts the cached list in place, and a partial load
    // takes that list over: the panel keeps the order of the asset list.
    it('lists the assets of a group by name, whatever the Assets page sort', async () => {
      const { wrapper } = await mountAssignments({ nbAssets: 3 })
      const [chair, lamp, table] = propAssets
      assetStore.cache.assets = [table, chair, lamp]

      await selectProps(wrapper)

      const names = wrapper
        .findAll('.side-list.entities li .name')
        .map(item => item.text())
      expect(names).toEqual(['Chair', 'Lamp', 'Table'])
      expect(assetStore.cache.assets).toEqual([table, chair, lamp])
    })

    // Monday 6 to Wednesday 8 April: three working days. A null start keeps
    // the one the panel opened with.
    const setRange = async (
      wrapper,
      startDate = '2026-04-06',
      endDate = '2026-04-08'
    ) => {
      const [startField, endField] = wrapper
        .find('.side-column form')
        .findAllComponents(DateField)
      if (startDate) startField.vm.$emit('update:model-value', startDate)
      endField.vm.$emit('update:model-value', endDate)
      await flushPromises()
    }

    const forceQuota = async (wrapper, quota) => {
      wrapper
        .find('.side-column form')
        .findComponent(TextField)
        .vm.$emit('update:model-value', quota)
      await flushPromises()
    }

    const overrideAssignments = async wrapper => {
      wrapper
        .find('.side-column form')
        .findComponent(Checkbox)
        .vm.$emit('update:model-value', true)
      await flushPromises()
    }

    const apply = async wrapper => {
      await wrapper.find('.side-column form').trigger('submit')
      await flushPromises()
    }

    const panelText = wrapper => wrapper.find('.side-column').text()
    // TextField is stubbed: the estimate is its placeholder prop
    const estimatedQuota = wrapper =>
      wrapper.findComponent('.daily-quotas').props('placeholder')

    const writesOf = storeActions =>
      [
        'assignSelectedTasks',
        'createScheduleVersionedTask',
        'unassignSelectedTasks',
        'updateScheduleVersionedTask',
        'updateTask'
      ].filter(action => storeActions[action].mock.calls.length)

    // A refused request left the Apply button spinning for good, with no
    // word of the failure.
    it.each([
      ['the reference', {}, 'updateTask'],
      ['a version', versionOptions, 'createScheduleVersionedTask']
    ])(
      'stops the spinner and tells when a save of %s fails',
      async (_, options, saveAction) => {
        const error = new Error('Bad request')
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper } = await mountAssignments({
          ...options,
          actions: { [saveAction]: vi.fn(() => Promise.reject(error)) }
        })
        await selectProps(wrapper)
        await setRange(wrapper)

        await apply(wrapper)

        expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(
          false
        )
        expect(panelText(wrapper)).toContain('schedule.assign_error')
        expect(consoleError).toHaveBeenCalledWith(error)
      }
    )

    // A long run only showed the spinner of the Apply button.
    it('shows the progress of the run', async () => {
      // jsdom has no element scrollTo
      Element.prototype.scrollTo = vi.fn()
      const resolvers = []
      const { wrapper } = await mountAssignments({
        nbAssets: 3,
        actions: {
          updateTask: vi.fn(() => new Promise(resolve => resolvers.push(resolve)))
        }
      })
      await selectProps(wrapper)
      await setRange(wrapper)
      await apply(wrapper)

      const bar = () => wrapper.findComponent(ProgressBar)
      expect(bar().props('progress')).toBe(0)
      // the bar shows under the Apply button, at the bottom of a panel that
      // scrolls: the panel scrolls to its end
      expect(wrapper.find('.side').element.scrollTo).toHaveBeenCalledWith({
        top: wrapper.find('.side').element.scrollHeight,
        behavior: 'smooth'
      })
      expect(
        wrapper.find('.side-column form').element.lastElementChild
      ).toBe(bar().element)
      resolvers.splice(0).forEach(resolve => resolve())
      await flushPromises()

      expect(bar().exists()).toBe(false)
      expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(false)
    })

    it('clears the error when Apply runs again', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { storeActions, wrapper } = await mountAssignments({
        actions: {
          updateTask: vi.fn().mockRejectedValueOnce(new Error('Bad request'))
        }
      })
      await selectProps(wrapper)
      await setRange(wrapper)
      await apply(wrapper)
      expect(panelText(wrapper)).toContain('schedule.assign_error')

      await apply(wrapper)

      expect(panelText(wrapper)).not.toContain('schedule.assign_error')
      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1'] },
        { personId: 'person-2', taskIds: ['task-asset-2'] }
      ])
    })

    // The panel moved on to a task while the run waited on its requests:
    // the failure of the run showed under the task, and stopped the
    // spinner of the task save.
    it('keeps a failed run out of the task the panel moved on to', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const saves = []
      const { wrapper } = await mountAssignments({
        actions: {
          updateTask: vi.fn(
            () => new Promise((_resolve, reject) => saves.push(reject))
          )
        }
      })
      await selectProps(wrapper)
      await setRange(wrapper)
      await apply(wrapper)
      const runSaves = [...saves]
      const task = {
        id: 'task-asset-1',
        type: 'Task',
        assignees: ['person-1'],
        entity: propAssets[0],
        estimation: 480,
        startDate: day('2026-04-06'),
        endDate: day('2026-04-06')
      }
      findSchedule(wrapper).vm.$emit(
        'task-selected',
        rowsOf(wrapper)[0],
        { id: 'asset-type-props', name: 'Props' },
        task,
        [task]
      )
      await flushPromises()
      await apply(wrapper)

      runSaves.forEach(reject => reject(new Error('Bad request')))
      await flushPromises()

      expect(panelText(wrapper)).toContain('schedule.edit_task')
      expect(panelText(wrapper)).not.toContain('schedule.assign_error')
      expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(true)
    })

    const panelReuses = [
      ['a new selection', wrapper => pickEntityGroup(wrapper), true],
      // the group list changes with the task type: none selected yet
      ['another task type', wrapper => pickTaskType(wrapper, 'tt-layout'), false],
      [
        'a task edit',
        async wrapper => {
          const task = {
            id: 'task-asset-1',
            assignees: [],
            entity: propAssets[0],
            estimation: 480,
            startDate: day('2026-04-06'),
            endDate: day('2026-04-06')
          }
          findSchedule(wrapper).vm.$emit(
            'task-selected',
            rowsOf(wrapper)[0],
            { id: 'asset-type-props', name: 'Props' },
            task,
            [task]
          )
          await flushPromises()
        },
        true
      ]
    ]

    it.each(panelReuses)(
      'clears the error when the panel goes on with %s',
      async (_, reuse, formStays) => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const { wrapper } = await mountAssignments({
          actions: {
            updateTask: vi.fn(() => Promise.reject(new Error('Bad request')))
          }
        })
        await selectProps(wrapper)
        await setRange(wrapper)
        await apply(wrapper)
        expect(panelText(wrapper)).toContain('schedule.assign_error')

        await reuse(wrapper)

        expect(wrapper.find('.side-column form').exists()).toBe(formStays)
        expect(panelText(wrapper)).not.toContain('schedule.assign_error')
      }
    )

    const rangeOf = wrapper =>
      wrapper
        .find('.side-column form')
        .findAllComponents(DateField)
        .slice(0, 2)
        .map(field => field.props('modelValue'))

    it('defaults the range to the bar of the group', async () => {
      const { wrapper } = await mountAssignments()
      findSchedule(wrapper).vm.$emit('root-element-expanded', rowsOf(wrapper)[0])
      await waitForLoad()
      await selectProps(wrapper)

      expect(rangeOf(wrapper)).toEqual(['2026-02-01', '2026-02-20'])
    })

    it('counts the tasks without dates on the row', async () => {
      propAssets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
      const { wrapper } = await mountAssignments()
      const modelingRow = rowsOf(wrapper)[0]
      findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
      await waitForLoad()

      expect(modelingRow.children[0].nbUndatedTasks).toBe(2)
      assetStore.cache.assetMap.clear()
    })

    // A new version holds no planning yet, or copies tasks without dates:
    // the rows said "No task" where the reference offered to plan them.
    it.each([
      ['no versioned task', []],
      [
        'a versioned task without dates',
        [
          {
            id: 'link-1',
            task_id: 'task-asset-1',
            start_date: null,
            due_date: null,
            estimation: 0,
            assignees: []
          }
        ]
      ]
    ])(
      'counts the tasks of a version with %s as undated',
      async (_, versionedTasks) => {
        propAssets.forEach(asset =>
          assetStore.cache.assetMap.set(asset.id, asset)
        )
        const { wrapper } = await mountAssignments({
          ...versionOptions,
          actions: {
            loadTasksFromScheduleVersion: vi.fn(() => versionedTasks)
          }
        })
        const modelingRow = rowsOf(wrapper)[0]
        findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
        await waitForLoad()

        expect(modelingRow.children[0].nbUndatedTasks).toBe(2)
        assetStore.cache.assetMap.clear()
      }
    )

    // A task ending before the range is left out of the row, yet its start
    // pulled the row back, months before the production: the batch panel
    // then opened on that date.
    it('keeps the tasks before the range from widening the row', async () => {
      propAssets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
      const { wrapper } = await mountAssignments({
        actions: {
          loadTasks: vi.fn(() =>
            propAssets.slice(0, 2).map(asset => ({
              id: `task-${asset.id}`,
              entity_id: asset.id,
              assignees: [],
              start_date: '2025-11-03',
              due_date: '2025-11-14'
            }))
          )
        }
      })
      const modelingRow = rowsOf(wrapper)[0]
      findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
      await waitForLoad()

      const [propsRow] = modelingRow.children
      expect([format(propsRow.startDate), format(propsRow.endDate)]).toEqual([
        '2026-02-01',
        '2026-02-20'
      ])
      expect(propsRow.nbTasksOutOfRange).toBe(2)
      assetStore.cache.assetMap.clear()
    })

    // A bar without end date, due date, or estimation ends on the first
    // working day of the studio after its start.
    it('ends a bar without end date on the next working day of the studio', async () => {
      setWorkingDays([1, 1, 1, 1, 0, 0, 1])
      propAssets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
      try {
        const { wrapper } = await mountAssignments({
          actions: {
            loadTasks: vi.fn(() => [
              {
                id: 'task-thursday',
                entity_id: propAssets[0].id,
                assignees: [],
                // Thursday 5 February
                start_date: '2026-02-05'
              }
            ])
          }
        })
        const modelingRow = rowsOf(wrapper)[0]
        findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
        await waitForLoad()

        const [propsRow] = modelingRow.children
        const [bar] = propsRow.children.get('unassigned')
        expect(format(bar.endDate)).toBe('2026-02-08')
      } finally {
        setWorkingDays(DEFAULT_WORKING_DAYS)
        assetStore.cache.assetMap.clear()
      }
    })

    it('counts the tasks of the real mode without a real start as undated', async () => {
      propAssets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
      const { wrapper } = await mountAssignments({
        query: { mode: 'real' },
        actions: {
          loadTasks: vi.fn(() =>
            propAssets.slice(0, 2).map(asset => ({
              id: `task-${asset.id}`,
              entity_id: asset.id,
              assignees: [],
              start_date: '2026-04-06'
            }))
          )
        }
      })
      const modelingRow = rowsOf(wrapper)[0]
      findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
      await waitForLoad()

      expect(modelingRow.children[0].nbUndatedTasks).toBe(2)
      assetStore.cache.assetMap.clear()
    })

    it('counts the tasks outside the dates shown on the row', async () => {
      propAssets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
      const { wrapper } = await mountAssignments({
        actions: {
          loadTasks: vi.fn(() =>
            propAssets.slice(0, 2).map(asset => ({
              id: `task-${asset.id}`,
              entity_id: asset.id,
              assignees: [],
              start_date: '2040-04-06'
            }))
          )
        }
      })
      const modelingRow = rowsOf(wrapper)[0]
      findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
      await waitForLoad()

      expect(modelingRow.children[0].nbUndatedTasks).toBe(0)
      expect(modelingRow.children[0].nbTasksOutOfRange).toBe(2)
      assetStore.cache.assetMap.clear()
    })

    it('opens the panel on the group a row asks to plan', async () => {
      const { wrapper } = await mountAssignments()
      const modelingRow = rowsOf(wrapper)[0]
      findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
      await waitForLoad()

      findSchedule(wrapper).vm.$emit(
        'plan-entity',
        modelingRow,
        modelingRow.children[0]
      )
      await flushPromises()

      expect(wrapper.find('.side-column form').exists()).toBe(true)
      expect(
        wrapper.find('.side-column').findComponent(Combobox).props('modelValue')
      ).toBe('asset-type-props')
      expect(wrapper.findAll('.side-list.entities li').length).toBe(2)
    })

    it('marks the entities already assigned in the list', async () => {
      // the row groups dated tasks of mapped assets by assignee
      propAssets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
      const { wrapper } = await mountAssignments({
        actions: {
          loadTasks: vi.fn(() =>
            propAssets.slice(0, 2).map((asset, index) => ({
              id: `task-${asset.id}`,
              entity_id: asset.id,
              assignees: index === 0 ? ['person-1'] : [],
              start_date: '2026-04-06'
            }))
          )
        }
      })
      await selectProps(wrapper)
      wrapper
        .findAllComponents(ButtonSimple)
        .find(button => button.props('icon') === 'user-check')
        .vm.$emit('click')
      await flushPromises()

      const rows = wrapper.findAll('.side-list.entities li')
      expect(rows.map(row => row.classes('assigned'))).toEqual([true, false])
      // Lucide hides an icon from screen readers unless it gets a role
      expect(rows[0].find('.assigned-icon').attributes('role')).toBe('img')
      assetStore.cache.assetMap.clear()
    })

    it('tells how many tasks were planned', async () => {
      const { wrapper } = await mountAssignments()
      await selectProps(wrapper)
      await setRange(wrapper)
      await apply(wrapper)

      expect(panelText(wrapper)).toContain('schedule.assign_done {"count":2}')
    })

    it('stays open when the schedule is clicked outside a task', async () => {
      const { wrapper } = await mountAssignments()
      await selectProps(wrapper)

      findSchedule(wrapper).vm.$emit('task-unselected')
      await flushPromises()

      expect(wrapper.find('.side-column form').exists()).toBe(true)
    })

    // The bars of the tasks show once the Modeling row is expanded.
    const editTask = async (wrapper, task) => {
      const modelingRow = rowsOf(wrapper)[0]
      if (!modelingRow.expanded) {
        findSchedule(wrapper).vm.$emit('root-element-expanded', modelingRow)
        await waitForLoad()
      }
      await selectTask(wrapper, { id: 'asset-type-props', name: 'Props' }, task)
    }

    // One working day, assigned to Alice: Chair on Monday 6 April, Lamp on
    // Monday 13 April
    const buildTask = (asset, date) => ({
      id: `task-${asset.id}`,
      type: 'Task',
      assignees: ['person-1'],
      entity: asset,
      estimation: 480,
      startDate: day(date),
      endDate: day(date)
    })
    const buildChairTask = () => buildTask(propAssets[0], '2026-04-06')
    const buildLampTask = () => buildTask(propAssets[1], '2026-04-13')

    // A refused task save only reached the console: the panel kept the
    // typed values as if they were saved.
    it.each([
      ['the reference', {}, 'updateTask'],
      ['a version', versionOptions, 'updateScheduleVersionedTask']
    ])(
      'stops the spinner and tells when a task edit of %s fails',
      async (_, options, saveAction) => {
        const error = buildRefusal(400)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { wrapper } = await mountAssignments({
          ...options,
          actions: { [saveAction]: vi.fn(() => Promise.reject(error)) }
        })
        await editTask(wrapper, buildChairTask())

        await apply(wrapper)

        expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(false)
        expect(panelText(wrapper)).toContain('schedule.save_task_error')
        expect(panelText(wrapper)).not.toContain('schedule.assign_error')
        expect(consoleError).toHaveBeenCalledWith(error)
      }
    )

    it('clears the task error when Apply runs again', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { storeActions, wrapper } = await mountAssignments({
        actions: {
          updateTask: vi.fn().mockRejectedValueOnce(new Error('Bad request'))
        }
      })
      await editTask(wrapper, buildChairTask())
      await apply(wrapper)
      expect(panelText(wrapper)).toContain('schedule.save_task_error')

      await apply(wrapper)

      expect(panelText(wrapper)).not.toContain('schedule.save_task_error')
      expect(payloadsOf(storeActions.updateTask).slice(1)).toEqual([
        {
          taskId: 'task-asset-1',
          data: {
            estimation: 480,
            start_date: '2026-04-06',
            due_date: '2026-04-06'
          }
        },
        { taskId: 'task-asset-1', data: { assignees: ['person-1'] } }
      ])
    })

    // A row the task widens goes back on a refusal, with its own line: the
    // assignees still follow the task Zou took.
    it('saves the assignees of a task edit when only a widened row is refused', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { storeActions, wrapper } = await mountAssignments({
        actions: {
          saveScheduleItem: vi.fn(() => Promise.reject(buildRefusal(403)))
        }
      })
      // The row ends before the day the chair moves to.
      const row = {
        id: 'bar-props',
        name: 'Props',
        start_date: '2026-03-02',
        end_date: '2026-03-27',
        startDate: day('2026-03-02'),
        endDate: day('2026-03-27')
      }
      await editTask(wrapper, { ...buildChairTask(), parentElement: row })

      await apply(wrapper)

      expect(storeActions.saveScheduleItem).toHaveBeenCalledTimes(1)
      expect(payloadsOf(storeActions.updateTask)).toContainEqual({
        taskId: 'task-asset-1',
        data: { assignees: ['person-1'] }
      })
      expect(panelText(wrapper)).not.toContain('schedule.save_task_error')
    })

    it.each([
      ['another task', wrapper => editTask(wrapper, buildLampTask())],
      [
        'the assign mode',
        async wrapper => {
          await toggleSidePanel(wrapper)
          await pickEntityGroup(wrapper)
        }
      ]
    ])(
      'clears the task error when the panel goes on with %s',
      async (_, reuse) => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const { wrapper } = await mountAssignments({
          actions: {
            updateTask: vi.fn(() => Promise.reject(new Error('Bad request')))
          }
        })
        await editTask(wrapper, buildChairTask())
        await apply(wrapper)
        expect(panelText(wrapper)).toContain('schedule.save_task_error')

        await reuse(wrapper)

        expect(wrapper.find('.side-column form').exists()).toBe(true)
        expect(panelText(wrapper)).not.toContain('schedule.save_task_error')
        expect(panelText(wrapper)).not.toContain('schedule.assign_error')
      }
    )

    // The panel moved on to another task while the save waited on its
    // request: the end of the save stopped the spinner of the next one.
    it('keeps a failed task save out of the task the panel moved on to', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const saves = []
      const { wrapper } = await mountAssignments({
        actions: {
          updateTask: vi.fn(
            () => new Promise((_resolve, reject) => saves.push(reject))
          )
        }
      })
      await editTask(wrapper, buildChairTask())
      await apply(wrapper)
      const chairSaves = [...saves]
      await editTask(wrapper, buildLampTask())
      await apply(wrapper)

      chairSaves.forEach(reject => reject(new Error('Bad request')))
      await flushPromises()

      expect(panelText(wrapper)).not.toContain('schedule.save_task_error')
      expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(true)
    })

    // A task save that failed once Assign tasks had replaced the task form
    // showed as an assignment error.
    it('keeps a failed task save out of the assign mode the panel went on to', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const saves = []
      const { wrapper } = await mountAssignments({
        actions: {
          updateTask: vi
            .fn()
            .mockResolvedValueOnce()
            .mockResolvedValueOnce()
            .mockImplementation(
              () => new Promise((_resolve, reject) => saves.push(reject))
            )
        }
      })
      await editTask(wrapper, buildChairTask())
      await apply(wrapper)
      await apply(wrapper)
      await toggleSidePanel(wrapper)
      await pickEntityGroup(wrapper)

      saves.forEach(reject => reject(new Error('Bad request')))
      await flushPromises()

      expect(wrapper.find('.side-column h2').text()).toBe('schedule.batch_schedule')
      expect(wrapper.find('.side-column form').exists()).toBe(true)
      expect(panelText(wrapper)).not.toContain('schedule.assign_error')
      expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(false)
    })

    // After a saved task edit, Assign tasks kept the state of the task form:
    // only the assignees of that task listed, and Override on. The next run
    // then cleared the assignees of the tasks it gave them.
    it('hides the task type during a task edit', async () => {
      const { wrapper } = await mountAssignments()
      await editTask(wrapper, buildChairTask())

      expect(wrapper.findComponent(ComboboxTaskType).exists()).toBe(false)
      expect(wrapper.find('.side-column h2').text()).toBe('schedule.edit_task')
    })

    const pressEscape = async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      await flushPromises()
    }

    it('closes the task edit on Escape, with no Cancel button', async () => {
      const { scheduleWidget, wrapper } = await mountAssignments()
      await editTask(wrapper, buildChairTask())
      expect(wrapper.find('.side-column .is-link').exists()).toBe(false)
      const selectionResets =
        scheduleWidget.methods.resetSelection.mock.calls.length

      await pressEscape()

      expect(wrapper.find('.side-column').exists()).toBe(false)
      expect(scheduleWidget.methods.resetSelection).toHaveBeenCalledTimes(
        selectionResets + 1
      )
    })

    it('keeps the task edit on an Escape a layer took', async () => {
      const { wrapper } = await mountAssignments()
      await editTask(wrapper, buildChairTask())

      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        cancelable: true
      })
      event.preventDefault()
      window.dispatchEvent(event)
      await flushPromises()

      expect(wrapper.find('.side-column').exists()).toBe(true)
    })

    it('keeps the batch form on Escape', async () => {
      const { wrapper } = await mountAssignments()
      await selectProps(wrapper)

      await pressEscape()

      expect(wrapper.find('.side-column form').exists()).toBe(true)
    })

    it('starts Assign tasks from a clean panel after a task edit', async () => {
      const { storeActions, wrapper } = await mountAssignments()
      await editTask(wrapper, buildChairTask())
      await apply(wrapper)

      await toggleSidePanel(wrapper)
      await pickEntityGroup(wrapper)

      expect(
        wrapper.findComponent(ComboboxTaskType).props('modelValue')
      ).toBe('tt-modeling')
      expect(
        wrapper
          .find('.side-column .assignees')
          .findAllComponents(PeopleName)
          .map(name => name.props('person').id)
      ).toEqual(['person-1', 'person-2'])
      expect(
        wrapper.find('.side-column form').findComponent(Checkbox).props()
      ).toMatchObject({ disabled: false, modelValue: false })

      await setRange(wrapper)
      await apply(wrapper)

      expect(storeActions.unassignSelectedTasks).not.toHaveBeenCalled()
      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1'] },
        { personId: 'person-2', taskIds: ['task-asset-2'] }
      ])
    })

    // With the row of the edited task hidden, the panel dropped its task
    // type but kept listing its entity types: a click on one broke it.
    it('opens Assign tasks empty after a task edit once its row is hidden', async () => {
      const { wrapper } = await mountAssignments()
      await editTask(wrapper, buildChairTask())
      await apply(wrapper)
      findCombobox(wrapper, 'main.entities').vm.$emit(
        'update:model-value',
        'Shot'
      )
      await flushPromises()

      await toggleSidePanel(wrapper)

      expect(
        wrapper.findComponent(ComboboxTaskType).props('modelValue')
      ).toBeFalsy()
      expect(
        wrapper.find('.side-column').findComponent(Combobox).exists()
      ).toBe(false)
    })

    // The save of a task wrote its dates into the form of the task the
    // panel had moved on to.
    it('keeps the dates of a task save out of the task the panel moved on to', async () => {
      const saves = []
      const { wrapper } = await mountAssignments({
        actions: {
          updateTask: vi.fn(() => new Promise(resolve => saves.push(resolve)))
        }
      })
      await editTask(wrapper, buildChairTask())
      await apply(wrapper)
      await editTask(wrapper, buildLampTask())

      while (saves.length) {
        saves.shift()()
        await flushPromises()
      }

      const [taskStartField] = wrapper
        .find('.side-column form')
        .findAllComponents(DateField)
      expect(taskStartField.props('modelValue')).toBe('2026-04-13')
    })

    // Answers the held requests one by one, the requests they lead to
    // included.
    const releaseAll = async requests => {
      while (requests.length) {
        requests.shift()({ id: 'versioned-task-1' })
        await flushPromises()
      }
    }

    // The Apply button spins while the panel saves, but Enter in a field of
    // the form still submitted it: a second run sent its writes again,
    // interleaved with the first.
    it.each([
      ['the reference', {}, 'updateTask'],
      ['a version', versionOptions, 'createScheduleVersionedTask']
    ])(
      'ignores Apply while a run of %s is saving',
      async (_, options, writeAction) => {
        const writes = []
        const { storeActions, wrapper } = await mountAssignments({
          ...options,
          actions: {
            [writeAction]: vi.fn(
              () => new Promise(resolve => writes.push(resolve))
            )
          }
        })
        await selectProps(wrapper)
        await setRange(wrapper)
        await apply(wrapper)

        await apply(wrapper)
        expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(true)
        await releaseAll(writes)

        expect(
          payloadsOf(storeActions[writeAction]).map(payload => payload.taskId)
        ).toEqual(['task-asset-1', 'task-asset-2'])
        expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(false)
      }
    )

    it.each([
      ['the reference', {}, 'updateTask', 2],
      ['a version', versionOptions, 'updateScheduleVersionedTask', 1]
    ])(
      'ignores Apply while a task edit of %s is saving',
      async (_, options, saveAction, nbSaves) => {
        const saves = []
        const { storeActions, wrapper } = await mountAssignments({
          ...options,
          actions: {
            [saveAction]: vi.fn(
              () => new Promise(resolve => saves.push(resolve))
            )
          }
        })
        await editTask(wrapper, buildChairTask())
        await apply(wrapper)

        await apply(wrapper)
        expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(true)
        await releaseAll(saves)

        expect(storeActions[saveAction]).toHaveBeenCalledTimes(nbSaves)
        expect(findButton(wrapper, 'main.apply').props('isLoading')).toBe(false)
      }
    )

    // Each task goes to a single person, but the auto quota shared every
    // task among the whole team: with fewer entities than people, no task
    // fitted the range and Apply did nothing.
    it('fits the task of a single entity to one person', async () => {
      const { storeActions, wrapper } = await mountAssignments({ nbAssets: 1 })
      await selectProps(wrapper)
      await setRange(wrapper)

      expect(estimatedQuota(wrapper)).toBe('0.33')

      await apply(wrapper)

      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: {
            estimation: 3 * 8 * 60,
            start_date: '2026-04-06',
            due_date: '2026-04-08'
          }
        }
      ])
      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1'] }
      ])
      expect(panelText(wrapper)).not.toContain('schedule.assign_no_fit')
    })

    // The panel opens on the bar of the group: its first day counts once
    // the end date is picked.
    it('counts the first day of the range the panel opened with', async () => {
      const { storeActions, wrapper } = await mountAssignments({
        actions: {
          loadAssetTypeScheduleItems: vi.fn(() => [
            {
              ...buildAssetTypeBars()[0],
              start_date: '2026-04-06',
              end_date: '2026-04-07'
            }
          ])
        }
      })
      await selectProps(wrapper)
      await setRange(wrapper, null, '2026-04-07')

      expect(estimatedQuota(wrapper)).toBe('0.50')

      await apply(wrapper)

      const twoDays = {
        estimation: 2 * 8 * 60,
        start_date: '2026-04-06',
        due_date: '2026-04-07'
      }
      expect(payloadsOf(storeActions.updateTask)).toEqual([
        { taskId: 'task-asset-1', data: twoDays },
        { taskId: 'task-asset-2', data: twoDays }
      ])
    })

    // 1 / (1 / 49) is 49.00000000000001 days: rounded up, the task outlasted
    // the range by a day and fitted nobody.
    it('fits a task as long as the range', async () => {
      const { storeActions, wrapper } = await mountAssignments({ nbAssets: 1 })
      await selectProps(wrapper)
      // Monday 6 April to Thursday 11 June: 49 working days
      await setRange(wrapper, '2026-04-06', '2026-06-11')

      await apply(wrapper)

      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: {
            estimation: 49 * 8 * 60,
            start_date: '2026-04-06',
            due_date: '2026-06-11'
          }
        }
      ])
      expect(panelText(wrapper)).not.toContain('schedule.assign_no_fit')
    })

    // The same noise ended the first task of 49 days a day late and pushed
    // the second one out of the range.
    it('chains tasks of whole days for one person', async () => {
      const { storeActions, wrapper } = await mountAssignments()
      await selectProps(wrapper)
      // Monday 6 April to Wednesday 19 August: 98 working days
      await setRange(wrapper, '2026-04-06', '2026-08-19')
      const [, removeBob] = wrapper
        .find('.side-column .assignees')
        .findAllComponents(ButtonSimple)
      removeBob.vm.$emit('click')
      await flushPromises()

      await apply(wrapper)

      const estimation = 49 * 8 * 60
      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: { estimation, start_date: '2026-04-06', due_date: '2026-06-11' }
        },
        {
          taskId: 'task-asset-2',
          data: { estimation, start_date: '2026-06-12', due_date: '2026-08-19' }
        }
      ])
      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1', 'task-asset-2'] }
      ])
    })

    // 1 / (3 / 17) is 5.666666666666666 days, a minute short of 2720 once
    // rounded down.
    it('saves the estimation of the quota in whole minutes', async () => {
      const { storeActions, wrapper } = await mountAssignments({ nbAssets: 3 })
      await selectProps(wrapper)
      // Monday 6 to Tuesday 28 April: 17 working days
      await setRange(wrapper, '2026-04-06', '2026-04-28')
      const [, removeBob] = wrapper
        .find('.side-column .assignees')
        .findAllComponents(ButtonSimple)
      removeBob.vm.$emit('click')
      await flushPromises()

      await apply(wrapper)

      const estimation = 2720
      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: { estimation, start_date: '2026-04-06', due_date: '2026-04-13' }
        },
        {
          taskId: 'task-asset-2',
          data: { estimation, start_date: '2026-04-13', due_date: '2026-04-21' }
        },
        {
          taskId: 'task-asset-3',
          data: { estimation, start_date: '2026-04-21', due_date: '2026-04-28' }
        }
      ])
    })

    it.each([
      ['the reference', {}],
      ['a version', versionOptions]
    ])(
      'tells how many tasks do not fit the range in %s',
      async (_, options) => {
        const { storeActions, wrapper } = await mountAssignments(options)
        await selectProps(wrapper)
        await setRange(wrapper)
        await forceQuota(wrapper, '0.01')

        await apply(wrapper)

        expect(panelText(wrapper)).toContain(
          'schedule.assign_no_fit {"count":2}'
        )
        expect(writesOf(storeActions)).toEqual([])
      }
    )

    it.each([
      ['the reference', {}],
      ['a version', versionOptions]
    ])(
      'tells that no task fits a range without a working day in %s',
      async (_, options) => {
        const { storeActions, wrapper } = await mountAssignments(options)
        await selectProps(wrapper)
        // Saturday 11 and Sunday 12 April
        await setRange(wrapper, '2026-04-11', '2026-04-12')
        expect(estimatedQuota(wrapper)).toBe('0.00')

        await apply(wrapper)

        expect(panelText(wrapper)).toContain(
          'schedule.assign_no_fit {"count":2}'
        )
        expect(writesOf(storeActions)).toEqual([])
      }
    )

    // Every task got the share of the quota, estimated or not: a task of
    // two days was spread over the range and its estimation overwritten.
    const estimatedTasks = estimations => () =>
      propAssets.slice(0, estimations.length).map((asset, index) => ({
        id: `task-${asset.id}`,
        entity_id: asset.id,
        assignees: [],
        estimation: estimations[index]
      }))

    const removeBob = async wrapper => {
      const [, removeButton] = wrapper
        .find('.side-column .assignees')
        .findAllComponents(ButtonSimple)
      removeButton.vm.$emit('click')
      await flushPromises()
    }

    it('chains the tasks by their own estimations', async () => {
      const { storeActions, wrapper } = await mountAssignments({
        actions: { loadTasks: vi.fn(estimatedTasks([960, 960])) }
      })
      await selectProps(wrapper)
      // Monday 6 to Friday 10 April: five working days
      await setRange(wrapper, '2026-04-06', '2026-04-10')
      await removeBob(wrapper)

      // one task per two person-days
      expect(estimatedQuota(wrapper)).toBe('0.50')
      expect(panelText(wrapper)).toContain(
        'schedule.daily_quota_estimated {"quota":"0.50"}'
      )

      await apply(wrapper)

      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: {
            estimation: 960,
            start_date: '2026-04-06',
            due_date: '2026-04-07'
          }
        },
        {
          taskId: 'task-asset-2',
          data: {
            estimation: 960,
            start_date: '2026-04-08',
            due_date: '2026-04-09'
          }
        }
      ])
    })

    it('gives the time left by the estimated tasks to the others', async () => {
      const { storeActions, wrapper } = await mountAssignments({
        nbAssets: 3,
        actions: { loadTasks: vi.fn(estimatedTasks([960, undefined, 960])) }
      })
      await selectProps(wrapper)
      await setRange(wrapper, '2026-04-06', '2026-04-10')
      await removeBob(wrapper)

      // one day left out of five for the task without an estimation
      expect(estimatedQuota(wrapper)).toBe('1.00')
      expect(panelText(wrapper)).toContain(
        'schedule.daily_quota_help {"count":1,"quota":"1.00"}'
      )

      await apply(wrapper)

      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: {
            estimation: 960,
            start_date: '2026-04-06',
            due_date: '2026-04-07'
          }
        },
        {
          taskId: 'task-asset-2',
          data: {
            estimation: 480,
            start_date: '2026-04-08',
            due_date: '2026-04-08'
          }
        },
        {
          taskId: 'task-asset-3',
          data: {
            estimation: 960,
            start_date: '2026-04-09',
            due_date: '2026-04-10'
          }
        }
      ])
    })

    it('moves a task to the next person and counts the one that fits nobody', async () => {
      const { storeActions, wrapper } = await mountAssignments({
        nbAssets: 3,
        actions: { loadTasks: vi.fn(estimatedTasks([480, 1440, 1920])) }
      })
      await selectProps(wrapper)
      await setRange(wrapper)

      await apply(wrapper)

      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: {
            estimation: 480,
            start_date: '2026-04-06',
            due_date: '2026-04-06'
          }
        },
        {
          taskId: 'task-asset-2',
          data: {
            estimation: 1440,
            start_date: '2026-04-06',
            due_date: '2026-04-08'
          }
        }
      ])
      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1'] },
        { personId: 'person-2', taskIds: ['task-asset-2'] }
      ])
      expect(panelText(wrapper)).toContain('schedule.assign_no_fit {"count":1}')
    })

    it('keeps the estimation of a task in a version', async () => {
      const { storeActions, wrapper } = await mountAssignments({
        ...versionOptions,
        nbAssets: 1,
        actions: { loadTasks: vi.fn(estimatedTasks([960])) }
      })
      await selectProps(wrapper)
      await setRange(wrapper)

      await apply(wrapper)

      expect(
        payloadsOf(storeActions.createScheduleVersionedTask)
      ).toMatchObject([
        { estimation: 960, startDate: '2026-04-06', dueDate: '2026-04-07' }
      ])
    })

    // A task type without a department listed the managers only: every
    // other person belonged to some department it was not part of.
    it('lists the people of any department for a task type without one', async () => {
      const riggers = people.map(person => ({
        ...person,
        departments: ['dept-rigging']
      }))
      const { wrapper } = await mountAssignments({
        getters: {
          personMap: () => new Map(riggers.map(person => [person.id, person]))
        }
      })
      await selectProps(wrapper)

      const names = wrapper
        .find('.side-column .assignees')
        .findAllComponents(PeopleName)
        .map(name => name.props('person').full_name)
      expect(names).toEqual(['Alice Smith', 'Bob Jones'])
    })

    it('plans every task on a typed quota, estimations included', async () => {
      const { storeActions, wrapper } = await mountAssignments({
        actions: { loadTasks: vi.fn(estimatedTasks([960, 960])) }
      })
      await selectProps(wrapper)
      await setRange(wrapper, '2026-04-06', '2026-04-10')
      await removeBob(wrapper)
      await forceQuota(wrapper, '1')

      await apply(wrapper)

      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'task-asset-1',
          data: {
            estimation: 480,
            start_date: '2026-04-06',
            due_date: '2026-04-06'
          }
        },
        {
          taskId: 'task-asset-2',
          data: {
            estimation: 480,
            start_date: '2026-04-07',
            due_date: '2026-04-07'
          }
        }
      ])
    })

    // The first person took every task that fitted the range, the next
    // ones got the rest: on a wide range, most of the team got nothing.
    it('gives each task to the person free the earliest', async () => {
      const { storeActions, wrapper } = await mountAssignments({ nbAssets: 3 })
      await selectProps(wrapper)
      // Monday 6 to Friday 17 April: ten working days
      await setRange(wrapper, '2026-04-06', '2026-04-17')
      await forceQuota(wrapper, '1')

      await apply(wrapper)

      const oneDay = date => ({
        estimation: 480,
        start_date: date,
        due_date: date
      })
      expect(payloadsOf(storeActions.updateTask)).toEqual([
        { taskId: 'task-asset-1', data: oneDay('2026-04-06') },
        { taskId: 'task-asset-2', data: oneDay('2026-04-06') },
        { taskId: 'task-asset-3', data: oneDay('2026-04-07') }
      ])
      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1', 'task-asset-3'] },
        { personId: 'person-2', taskIds: ['task-asset-2'] }
      ])
    })

    // Two days per task: one task per person in three days
    it('assigns the tasks that fit and tells how many did not', async () => {
      const { storeActions, wrapper } = await mountAssignments({ nbAssets: 3 })
      await selectProps(wrapper)
      await setRange(wrapper)
      await forceQuota(wrapper, '0.5')

      await apply(wrapper)

      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1'] },
        { personId: 'person-2', taskIds: ['task-asset-2'] }
      ])
      expect(panelText(wrapper)).toContain('schedule.assign_no_fit {"count":1}')
    })

    // The override cleared the assignees of every selected task before the
    // distribution: a task that then fit nobody was left with no assignee.
    it.each([
      ['the reference', {}],
      ['a version', versionOptions]
    ])(
      'keeps the assignees of the tasks that do not fit in %s',
      async (_, options) => {
        const { storeActions, wrapper } = await mountAssignments(options)
        await selectProps(wrapper)
        await setRange(wrapper)
        await forceQuota(wrapper, '0.01')
        await overrideAssignments(wrapper)

        await apply(wrapper)

        expect(panelText(wrapper)).toContain(
          'schedule.assign_no_fit {"count":2}'
        )
        expect(writesOf(storeActions)).toEqual([])
      }
    )

    it('overrides the assignees of the tasks that fit only', async () => {
      const { storeActions, wrapper } = await mountAssignments({ nbAssets: 3 })
      await selectProps(wrapper)
      await setRange(wrapper)
      await forceQuota(wrapper, '0.5')
      await overrideAssignments(wrapper)

      await apply(wrapper)

      expect(payloadsOf(storeActions.unassignSelectedTasks)).toEqual([
        { taskIds: ['task-asset-1', 'task-asset-2'] }
      ])
      expect(payloadsOf(storeActions.assignSelectedTasks)).toEqual([
        { personId: 'person-1', taskIds: ['task-asset-1'] },
        { personId: 'person-2', taskIds: ['task-asset-2'] }
      ])
    })

    it('overrides the assignees of the tasks that fit only in a version', async () => {
      const { storeActions, wrapper } = await mountAssignments({
        ...versionOptions,
        nbAssets: 3,
        actions: {
          loadTasksFromScheduleVersion: vi.fn(() =>
            propAssets.map(asset => ({
              id: `link-${asset.id}`,
              task_id: `task-${asset.id}`,
              assignees: ['person-3']
            }))
          )
        }
      })
      await selectProps(wrapper)
      await setRange(wrapper)
      await forceQuota(wrapper, '0.5')
      await overrideAssignments(wrapper)

      await apply(wrapper)

      expect(
        payloadsOf(storeActions.updateScheduleVersionedTask).map(link => [
          link.id,
          link.assignees
        ])
      ).toEqual([
        ['link-asset-1', ['person-1']],
        ['link-asset-2', ['person-2']]
      ])
      expect(storeActions.createScheduleVersionedTask).not.toHaveBeenCalled()
    })

    it.each(panelReuses)(
      'clears the no-fit message when the panel goes on with %s',
      async (_, reuse, formStays) => {
        const { wrapper } = await mountAssignments()
        await selectProps(wrapper)
        await setRange(wrapper)
        await forceQuota(wrapper, '0.01')
        await apply(wrapper)
        expect(panelText(wrapper)).toContain('schedule.assign_no_fit')

        await reuse(wrapper)

        expect(wrapper.find('.side-column form').exists()).toBe(formStays)
        expect(panelText(wrapper)).not.toContain('schedule.assign_no_fit')
      }
    )

    const assigneesOf = wrapper =>
      wrapper
        .findAll('.side-column .assignees li')
        .filter(item => item.findComponent(PeopleName).exists())
        .map(
          item =>
            `${item.findComponent(PeopleName).props('person').full_name}${
              item.find('.inactive-flag').exists()
                ? ` [${item.find('.inactive-flag').attributes('aria-label')}]`
                : ''
            }`
        )

    describe('with a person who left the studio', () => {
      const mountWithBobGone = () =>
        mountAssignments({
          getters: {
            personMap: () =>
              new Map(
                people.map(person => [
                  person.id,
                  { ...person, active: person.id !== 'person-2' }
                ])
              )
          }
        })

      // The whole team shared the tasks, people gone included.
      it('leaves them out of the tasks to share', async () => {
        const { storeActions, wrapper } = await mountWithBobGone()
        await selectProps(wrapper)
        expect(assigneesOf(wrapper)).toEqual(['Alice Smith'])
        await setRange(wrapper)

        await apply(wrapper)

        expect(
          payloadsOf(storeActions.assignSelectedTasks).map(
            ({ personId }) => personId
          )
        ).toEqual(['person-1'])
      })

      // A task edit saves the whole assignee list: leaving them out of the
      // panel would unassign them without a word.
      it('keeps them on the task they hold, flagged', async () => {
        const { storeActions, wrapper } = await mountWithBobGone()
        await editTask(wrapper, {
          ...buildChairTask(),
          assignees: ['person-1', 'person-2']
        })
        expect(assigneesOf(wrapper)).toEqual([
          'Alice Smith',
          'Bob Jones [schedule.inactive]'
        ])
        expect(
          wrapper
            .findAll('.side-column .assignees .person')
            .map(item => item.classes('inactive'))
        ).toEqual([false, true])

        await apply(wrapper)

        expect(payloadsOf(storeActions.updateTask)).toContainEqual({
          taskId: 'task-asset-1',
          data: { assignees: ['person-1', 'person-2'] }
        })
      })

      it('leaves them out of the list a task edit resets', async () => {
        const { wrapper } = await mountWithBobGone()
        await editTask(wrapper, buildChairTask())

        await wrapper.find('.reset-assignees').trigger('click')

        expect(assigneesOf(wrapper)).toEqual(['Alice Smith'])
      })

      // The panel stays open after Apply: a reset brought the person just
      // removed back, and a second Apply assigned them again.
      it('leaves them out once removed from the task and saved', async () => {
        const { storeActions, wrapper } = await mountWithBobGone()
        await editTask(wrapper, {
          ...buildChairTask(),
          assignees: ['person-1', 'person-2']
        })
        await wrapper
          .findAll('.side-column .assignees li')[1]
          .findComponent(ButtonSimple)
          .vm.$emit('click')
        await apply(wrapper)
        expect(payloadsOf(storeActions.updateTask)).toContainEqual({
          taskId: 'task-asset-1',
          data: { assignees: ['person-1'] }
        })

        await wrapper.find('.reset-assignees').trigger('click')

        expect(assigneesOf(wrapper)).toEqual(['Alice Smith'])
      })

      it('counts a person with no active field as active', async () => {
        const { wrapper } = await mountAssignments({
          getters: {
            personMap: () =>
              new Map(
                people.map(person => {
                  const withoutActive = { ...person }
                  delete withoutActive.active
                  return [person.id, withoutActive]
                })
              )
          }
        })
        await selectProps(wrapper)

        expect(assigneesOf(wrapper)).toEqual(['Alice Smith', 'Bob Jones'])
      })
    })

    describe('with an assignee out of the production team', () => {
      const mountWithAliceOut = () =>
        mountAssignments({
          getters: {
            currentProduction: () => ({ ...production, team: ['person-2'] })
          }
        })

      // A task edit saves the whole assignee list: leaving them out of the
      // panel unassigned them without a word.
      it('keeps them on the task they hold, in name order', async () => {
        const { storeActions, wrapper } = await mountWithAliceOut()
        await editTask(wrapper, {
          ...buildChairTask(),
          assignees: ['person-1', 'person-2']
        })
        expect(assigneesOf(wrapper)).toEqual(['Alice Smith', 'Bob Jones'])

        await apply(wrapper)

        expect(payloadsOf(storeActions.updateTask)).toContainEqual({
          taskId: 'task-asset-1',
          data: { assignees: ['person-1', 'person-2'] }
        })
      })

      it('leaves them out of the tasks to share', async () => {
        const { wrapper } = await mountWithAliceOut()
        await selectProps(wrapper)

        expect(assigneesOf(wrapper)).toEqual(['Bob Jones'])
      })

      // the team leaves bots out
      it('keeps a bot on the task it holds', async () => {
        const { wrapper } = await mountAssignments({
          getters: {
            personMap: () =>
              new Map(
                people.map(person => [
                  person.id,
                  { ...person, is_bot: person.id === 'person-2' }
                ])
              )
          }
        })
        await editTask(wrapper, {
          ...buildChairTask(),
          assignees: ['person-1', 'person-2']
        })

        expect(assigneesOf(wrapper)).toEqual(['Alice Smith', 'Bob Jones'])
      })
    })
  })

  // The export used to expand every row on screen, hidden ones included,
  // with no word on how long it would take.
  describe('export', () => {
    const openExport = async wrapper => {
      findIconButton(wrapper, 'schedule.export').vm.$emit('click')
      await flushPromises()
    }
    const confirmExport = async wrapper => {
      wrapper.findComponent(ConfirmModal).vm.$emit('confirm')
      await flushPromises()
    }
    const pendingTaskLoads = () => {
      const resolvers = []
      const loadTasks = vi.fn(
        () => new Promise(resolve => resolvers.push(() => resolve([])))
      )
      return { loadTasks, resolvers }
    }

    beforeEach(() => {
      downloadBlob.mockClear()
    })

    it('explains the export before loading anything', async () => {
      const { storeActions, wrapper } = await mountPage()
      await openExport(wrapper)

      expect(wrapper.findComponent(ConfirmModal).props('text')).toBe(
        'schedule.export_explanation {"count":3}'
      )
      expect(storeActions.loadTasks).not.toHaveBeenCalled()
    })

    it('loads the rows behind the scenes and reports the progress', async () => {
      const { loadTasks, resolvers } = pendingTaskLoads()
      const { scheduleWidget, wrapper } = await mountPage({
        actions: { loadTasks }
      })
      scheduleWidget.methods.exportData.mockReturnValue({
        header: [],
        hierarchy: []
      })
      await openExport(wrapper)
      await confirmExport(wrapper)

      const modal = () => wrapper.findComponent(ConfirmModal)
      expect(modal().props('isLoading')).toBe(true)
      expect(modal().props('progress')).toBe(0)
      // one row loads at a time
      resolvers.shift()()
      await flushPromises()
      expect(modal().props('progress')).toBe(33)
      resolvers.shift()()
      await flushPromises()
      expect(modal().props('progress')).toBe(67)
      resolvers.shift()()
      await flushPromises()

      expect(loadTasks).toHaveBeenCalledTimes(3)
      expect(rowsOf(wrapper).map(row => row.expanded)).toEqual([
        false,
        false,
        false
      ])
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
      expect(downloadBlob).toHaveBeenCalledTimes(1)
    })

    it('leaves out the hidden task types and the rows already loaded', async () => {
      const { scheduleWidget, storeActions, wrapper } = await mountPage()
      scheduleWidget.methods.exportData.mockReturnValue({
        header: [],
        hierarchy: []
      })
      await setTaskTypeVisible(wrapper, 'tt-animation', false)
      findSchedule(wrapper).vm.$emit('root-element-expanded', rowsOf(wrapper)[0])
      await waitForLoad()
      const taskLoads = storeActions.loadTasks.mock.calls.length

      await openExport(wrapper)
      await confirmExport(wrapper)

      expect(storeActions.loadTasks).toHaveBeenCalledTimes(taskLoads + 1)
      expect(downloadBlob).toHaveBeenCalledTimes(1)
    })

    it('stops loading on cancel and keeps the file', async () => {
      const { loadTasks, resolvers } = pendingTaskLoads()
      const { wrapper } = await mountPage({ actions: { loadTasks } })
      await openExport(wrapper)
      await confirmExport(wrapper)

      wrapper.findComponent(ConfirmModal).vm.$emit('cancel')
      await flushPromises()
      expect(wrapper.findComponent(ConfirmModal).exists()).toBe(false)
      resolvers.shift()()
      await flushPromises()

      expect(loadTasks).toHaveBeenCalledTimes(1)
      expect(downloadBlob).not.toHaveBeenCalled()
    })
  })

  describe('expand all', () => {
    // Expand all drills every task type: the shot list (9.5 MB on a large
    // production) was reloaded once per shot task type.
    it('loads the entities of a kind once', async () => {
      const { storeActions, wrapper } = await mountPage()
      findSchedule(wrapper).vm.$emit('expand-all')
      await waitForLoad()

      expect(rowsOf(wrapper).every(row => row.expanded)).toBe(true)
      expect(storeActions.loadTasks).toHaveBeenCalledTimes(3)
      expect(storeActions.loadShots).toHaveBeenCalledTimes(1)
      expect(storeActions.loadAssets).toHaveBeenCalledTimes(1)
    })

    // Its button turns into a collapse all one, on a tablet too.
    it('tells the schedule and the toolbar that every row is expanded', async () => {
      vi.stubGlobal(
        'matchMedia',
        vi.fn(query => ({
          matches: query === '(max-width: 1024px)',
          addEventListener: () => {},
          removeEventListener: () => {}
        }))
      )
      const { wrapper } = await mountPage()
      const toolbarButton = () =>
        wrapper.find('.filters-panel .expand-all').findComponent(ButtonSimple)
      expect(findSchedule(wrapper).props('allExpanded')).toBe(false)
      expect(toolbarButton().props('icon')).toBe('expand')

      findSchedule(wrapper).vm.$emit('expand-all')
      await waitForLoad()

      expect(findSchedule(wrapper).props('allExpanded')).toBe(true)
      expect(toolbarButton().props('icon')).toBe('collapse')
      expect(toolbarButton().props('title')).toBe('main.collapse_all')
      wrapper.unmount()
      vi.unstubAllGlobals()
    })

    // Expanding every row takes a while: a second click stops it and folds
    // back what it opened.
    it('collapses the rows on a click while they expand', async () => {
      let release = () => {}
      const loadTasks = vi.fn(() => []).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            release = () => resolve([])
          })
      )
      const { scheduleWidget, wrapper } = await mountPage({
        actions: { loadTasks }
      })
      findSchedule(wrapper).vm.$emit('expand-all')
      await flushPromises()
      expect(findSchedule(wrapper).props('allExpanded')).toBe(true)

      findSchedule(wrapper).vm.$emit('expand-all')
      scheduleWidget.methods.refreshItemPositions.mockClear()
      release()
      await waitForLoad()

      expect(rowsOf(wrapper).some(row => row.expanded)).toBe(false)
      expect(findSchedule(wrapper).props('allExpanded')).toBe(false)
      expect(loadTasks).toHaveBeenCalledTimes(1)
      // the row the stop folded back is not drawn open
      expect(scheduleWidget.methods.refreshItemPositions).not.toHaveBeenCalled()
    })

    it('leaves the side panel loaded when a row folds back while it loads', async () => {
      let release = () => {}
      const loadTasks = vi.fn(() => []).mockImplementationOnce(
        () =>
          new Promise(resolve => {
            release = () => resolve([])
          })
      )
      const { wrapper } = await mountPage({ actions: { loadTasks } })
      await toggleSidePanel(wrapper)
      const row = rowsOf(wrapper)[0]
      const skeleton = () =>
        wrapper.find('.side-column').findComponent(LinesLoadingSkeleton)
      findSchedule(wrapper).vm.$emit('root-element-expanded', row)
      await flushPromises()
      expect(skeleton().exists()).toBe(true)

      findSchedule(wrapper).vm.$emit('root-element-expanded', row)
      release()
      await waitForLoad()

      expect(row.expanded).toBe(false)
      expect(skeleton().exists()).toBe(false)
    })

    it('loads the entities of a kind once for two rows expanding at once', async () => {
      const { storeActions, wrapper } = await mountPage()
      const [, layoutRow, animationRow] = rowsOf(wrapper)
      findSchedule(wrapper).vm.$emit('root-element-expanded', layoutRow)
      findSchedule(wrapper).vm.$emit('root-element-expanded', animationRow)
      await waitForLoad()

      expect(storeActions.loadShots).toHaveBeenCalledTimes(1)
    })
  })

  describe('create task', () => {
    const soundDesign = {
      id: 'tt-sound',
      name: 'Sound Design',
      for_entity: 'Untracked',
      color: '#444444',
      priority: 1
    }

    // The store holds the tasks the creation actions add.
    const mountWithCreation = async (options = {}) => {
      const taskMap = new Map()
      const addTasks = (entityId, taskTypeIds) =>
        taskTypeIds.forEach(taskTypeId =>
          taskMap.set(`${entityId}-${taskTypeId}`, {
            id: `${entityId}-${taskTypeId}`,
            entity_id: entityId,
            task_type_id: taskTypeId
          })
        )
      const mounted = await mountPage({
        ...options,
        actions: {
          // like the shot store, the shot lists the ids of its tasks
          newShot: vi.fn((context, data) => {
            addTasks('shot-new', data.taskTypeIds)
            return {
              id: 'shot-new',
              tasks: data.taskTypeIds.map(id => `shot-new-${id}`)
            }
          }),
          // the server creates the task, with the task type of the
          // department
          newUntracked: vi.fn(() => ({
            id: 'untracked-new',
            tasks: [
              {
                id: 'untracked-new-tt-sound',
                entity_id: 'untracked-new',
                task_type_id: 'tt-sound'
              }
            ]
          })),
          loadProduction: vi.fn(),
          loadTaskTypes: vi.fn(),
          ...options.actions
        },
        getters: { taskMap: () => taskMap, ...options.getters }
      })
      return { ...mounted, taskMap }
    }

    const createButton = wrapper =>
      findButton(wrapper, 'schedule.create_task.button')

    const openModal = async wrapper => {
      createButton(wrapper).vm.$emit('click')
      await flushPromises()
      return wrapper.findComponent(CreateScheduleTaskModal)
    }

    const shotForm = {
      kind: 'Shot',
      name: 'SH030',
      description: '',
      sequenceId: 'seq-1',
      parentId: null,
      taskTypeIds: ['tt-layout', 'tt-animation'],
      startDate: '2026-05-04',
      dueDate: '2026-05-04'
    }

    it('creates the new sequence of a shot first, without its tasks', async () => {
      const { storeActions, wrapper } = await mountWithCreation({
        actions: { newSequence: vi.fn(() => ({ id: 'seq-new' })) }
      })

      const modal = await openModal(wrapper)
      modal.vm.$emit('confirm', {
        ...shotForm,
        sequenceId: null,
        newSequenceName: 'SQ02'
      })
      await waitForLoad()

      expect(payloadsOf(storeActions.newSequence)).toEqual([
        {
          name: 'SQ02',
          episode_id: null,
          project_id: 'production-1',
          taskTypeIds: []
        }
      ])
      expect(payloadsOf(storeActions.newShot)).toEqual([
        expect.objectContaining({ name: 'SH030', sequence_id: 'seq-new' })
      ])
    })

    it('creates a shot with the chosen tasks and dates them', async () => {
      const { storeActions, wrapper } = await mountWithCreation()

      const modal = await openModal(wrapper)
      expect(modal.exists()).toBe(true)
      modal.vm.$emit('confirm', shotForm)
      await waitForLoad()

      expect(payloadsOf(storeActions.newShot)).toEqual([
        expect.objectContaining({
          name: 'SH030',
          sequence_id: 'seq-1',
          project_id: 'production-1',
          taskTypeIds: ['tt-layout', 'tt-animation']
        })
      ])
      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'shot-new-tt-layout',
          data: { start_date: '2026-05-04', due_date: '2026-05-04' }
        },
        {
          taskId: 'shot-new-tt-animation',
          data: { start_date: '2026-05-04', due_date: '2026-05-04' }
        }
      ])
      // the rows are rebuilt, the ones of the new tasks opened
      expect(storeActions.loadScheduleItems).toHaveBeenCalledTimes(2)
      expect(
        rowsOf(wrapper)
          .filter(row => row.expanded)
          .map(row => row.task_type_id)
      ).toEqual(['tt-layout', 'tt-animation'])
      expect(wrapper.findComponent(CreateScheduleTaskModal).exists()).toBe(
        false
      )
    })

    it('creates an untracked item with the task of its department', async () => {
      const { storeActions, wrapper } = await mountWithCreation()

      const modal = await openModal(wrapper)
      modal.vm.$emit('confirm', {
        ...shotForm,
        kind: 'Untracked',
        name: 'Foley',
        parentId: 'seq-1',
        departmentId: 'dep-sound',
        color: '#F06292',
        taskTypeIds: []
      })
      await waitForLoad()

      expect(payloadsOf(storeActions.newUntracked)).toEqual([
        expect.objectContaining({
          name: 'Foley',
          parent_id: 'seq-1',
          create_task: true,
          department_id: 'dep-sound',
          color: '#F06292'
        })
      ])
      expect(payloadsOf(storeActions.updateTask)).toEqual([
        {
          taskId: 'untracked-new-tt-sound',
          data: { start_date: '2026-05-04', due_date: '2026-05-04' }
        }
      ])
      // the task type may be new to the page and to the production
      expect(storeActions.loadTaskTypes).toHaveBeenCalled()
      expect(payloadsOf(storeActions.loadProduction)).toEqual(['production-1'])
    })

    it('keeps the modal open on an error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper } = await mountWithCreation({
        actions: {
          newShot: vi.fn(() => Promise.reject(new Error('Shot exists')))
        }
      })

      const modal = await openModal(wrapper)
      modal.vm.$emit('confirm', shotForm)
      await waitForLoad()

      expect(console.error).toHaveBeenCalled()
      expect(
        wrapper.findComponent(CreateScheduleTaskModal).props('isError')
      ).toBe(true)
    })

    describe('task type bar', () => {
      const lamp = {
        id: 'asset-new',
        name: 'Lamp',
        asset_type_id: 'asset-type-props'
      }

      // the store dates the task, the drill-down then loads it dated
      const createAsset = async (startDate, dueDate) => {
        assetStore.cache.assetMap.set(lamp.id, lamp)
        const mounted = await mountWithCreation({
          actions: {
            newAsset: vi.fn((context, data) => {
              mounted.taskMap.set('task-lamp', {
                id: 'task-lamp',
                entity_id: lamp.id,
                task_type_id: data.taskTypeIds[0]
              })
              return { id: lamp.id, tasks: ['task-lamp'] }
            }),
            loadTasks: vi.fn(() => [
              {
                id: 'task-lamp',
                entity_id: lamp.id,
                task_type_id: 'tt-modeling',
                assignees: [],
                start_date: startDate,
                due_date: dueDate
              }
            ])
          },
          getters: {
            productionAssetTypes: () => [
              { id: 'asset-type-props', name: 'Props', task_types: [] }
            ]
          }
        })
        const modal = await openModal(mounted.wrapper)
        modal.vm.$emit('confirm', {
          ...shotForm,
          kind: 'Asset',
          name: 'Lamp',
          assetTypeId: 'asset-type-props',
          taskTypeIds: ['tt-modeling'],
          startDate,
          dueDate
        })
        await waitForLoad()
        return mounted
      }

      afterEach(() => assetStore.cache.assetMap.clear())

      // like a task drag: the bar grows to the new task, never shrinks
      it('widens the bar of a task type to its new task', async () => {
        const { storeActions } = await createAsset('2026-05-04', '2026-05-08')

        expect(
          payloadsOf(storeActions.saveScheduleItem)
            .filter(item => item.id === 'bar-modeling')
            .map(item => [item.start_date, item.end_date])
        ).toEqual([['2026-02-01', '2026-05-08']])
      })

      it('leaves the bar of a task type covering the new task', async () => {
        const { storeActions } = await createAsset('2026-02-10', '2026-02-12')

        expect(storeActions.saveScheduleItem).not.toHaveBeenCalled()
      })
    })

    // the shot and its new sequence exist once the dating failed
    it('creates nothing twice when confirming again after an error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const updateTask = vi
        .fn()
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValue({})
      const { storeActions, wrapper } = await mountWithCreation({
        actions: {
          newSequence: vi.fn(() => ({ id: 'seq-new', name: 'SQ02' })),
          updateTask
        }
      })
      const form = { ...shotForm, sequenceId: null, newSequenceName: 'SQ02' }

      const modal = await openModal(wrapper)
      modal.vm.$emit('confirm', form)
      await waitForLoad()
      expect(modal.props('isError')).toBe(true)

      modal.vm.$emit('confirm', form)
      await waitForLoad()

      expect(storeActions.newSequence).toHaveBeenCalledTimes(1)
      expect(storeActions.newShot).toHaveBeenCalledTimes(1)
      expect(wrapper.findComponent(CreateScheduleTaskModal).exists()).toBe(
        false
      )

      // another shot, in the same new sequence
      const nextModal = await openModal(wrapper)
      nextModal.vm.$emit('confirm', { ...form, name: 'SH040' })
      await waitForLoad()
      expect(storeActions.newShot).toHaveBeenCalledTimes(2)
    })

    it('is disabled for a user who cannot edit the schedule', async () => {
      const { wrapper } = await mountWithCreation({
        getters: { isCurrentUserProductionManager: () => false }
      })

      expect(createButton(wrapper).props('disabled')).toBe(true)
    })

    it('is disabled on a schedule version', async () => {
      const { wrapper } = await mountWithCreation({
        query: { mode: 'prev', version: unlockedVersion.id },
        versions: [unlockedVersion]
      })

      expect(createButton(wrapper).props('disabled')).toBe(true)
    })

    it('shows the untracked items with their link', async () => {
      taskTypeStore.cache.taskTypeMap.set(soundDesign.id, soundDesign)
      const untrackedMap = new Map([
        [
          'untracked-1',
          {
            id: 'untracked-1',
            name: 'Foley',
            parent_id: 'seq-1',
            link_name: 'SQ01'
          }
        ]
      ])
      const { storeActions, wrapper } = await mountWithCreation({
        actions: {
          loadScheduleItems: vi.fn(() => [
            {
              id: 'bar-sound',
              task_type_id: 'tt-sound',
              object_id: null,
              start_date: '2026-02-01',
              end_date: '2026-03-01'
            }
          ]),
          loadUntracked: vi.fn(),
          loadUntrackedScheduleItems: vi.fn(() => [
            {
              id: 'bar-foley',
              task_type_id: 'tt-sound',
              object_id: 'untracked-1',
              name: 'Foley',
              start_date: '2026-02-01',
              end_date: '2026-02-20'
            }
          ]),
          loadTasks: vi.fn(() => [
            {
              id: 'task-foley',
              entity_id: 'untracked-1',
              task_type_id: 'tt-sound',
              start_date: '2026-02-02',
              due_date: '2026-02-10',
              assignees: []
            }
          ])
        },
        getters: {
          untrackedItems: () => [...untrackedMap.values()],
          untrackedMap: () => untrackedMap
        }
      })
      const [row] = rowsOf(wrapper)
      expect(row.name).toBe('Sound Design')
      expect(row.route).toBeNull()

      findSchedule(wrapper).vm.$emit('root-element-expanded', row)
      await waitForLoad()

      expect(storeActions.loadUntracked).toHaveBeenCalled()
      const [child] = rowsOf(wrapper)[0].children
      expect(child.name).toBe('Foley (SQ01)')
      expect(child.children.get('unassigned').map(task => task.id)).toEqual([
        'task-foley'
      ])
    })
  })
})
