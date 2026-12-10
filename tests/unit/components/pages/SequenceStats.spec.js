import { flushPromises, shallowMount } from '@vue/test-utils'
import { ref } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@/composables/tours/intro', () => ({ useIntroTour: vi.fn() }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

import '@/lib/auth'

import csv from '@/lib/csv'
import realStore from '@/store'
import shotsApi from '@/store/api/shots'

import SequenceStatsList from '@/components/lists/SequenceStatsList.vue'
import SequenceStats from '@/components/pages/SequenceStats.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxTaskTypeOptions from '@/components/widgets/ComboboxTaskTypeOptions.vue'
import ComboboxVisibleOptions from '@/components/widgets/ComboboxVisibleOptions.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'

import { buildRefusal } from '../../fixtures/refusal'
import { recordUnhandledRejections } from '../../fixtures/unhandled-rejections'

const status = (count, frames) => ({
  done: { name: 'done', color: '#22d160', count, frames, drawings: 0 }
})
const sequenceStats = {
  all: { all: status(9, 90), layout: status(5, 50), anim: status(4, 40) },
  sq01: { all: status(3, 30), layout: status(1, 10), anim: status(2, 20) },
  sq02: { all: status(6, 60), layout: status(4, 40), anim: status(2, 20) }
}
const sq01 = { id: 'sq01', name: 'SQ01' }
const sq02 = { id: 'sq02', name: 'SQ02' }
const taskTypes = [
  { id: 'layout', name: 'Layout', department_id: 'dep-layout' },
  { id: 'anim', name: 'Animation', department_id: 'dep-anim' }
]
const departments = [
  { id: 'dep-layout', name: 'Layout' },
  { id: 'dep-anim', name: 'Animation' }
]

const savedSearches = [
  { id: 'search-1', name: 'No SQ02', search_query: 'hiddenSequences=sq02' }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/productions/:production_id/sequence-stats',
      name: 'sequence-stats',
      component: SequenceStats
    }
  ]
})

let wrapper

const mountPage = async ({
  config = {},
  dispatch,
  getters = {},
  query = {},
  stubs = {}
} = {}) => {
  const store = createStore({
    state: () => ({
      currentEpisode: null,
      currentProduction: { id: 'production-1', name: 'Wing It' }
    }),
    getters: {
      currentEpisode: state => state.currentEpisode,
      currentProduction: state => state.currentProduction,
      departmentMap: () => new Map(departments.map(d => [d.id, d])),
      displayedSequences: () => [sq01, sq02],
      clientAccess: () => ({ isTaskTypeVisible: () => true }),
      isCurrentUserClient: () => false,
      isPaperProduction: () => false,
      isShotsLoading: () => false,
      isShotsLoadingError: () => false,
      isTVShow: () => false,
      searchSequenceFilters: () => ({}),
      sequenceMap: () => new Map([sq01, sq02].map(s => [s.id, s])),
      sequenceStatsSearchFilterGroups: () => [],
      sequenceStatsSearchQueries: () => savedSearches,
      sequenceSearchText: () => '',
      sequenceShotCounts: () => ({ sq01: 12, sq02: 3 }),
      sequenceStats: () => sequenceStats,
      shotValidationColumns: () => ['layout', 'anim'],
      taskStatusMap: () => new Map(),
      taskTypeMap: () => new Map(taskTypes.map(t => [t.id, t])),
      user: () => ({ departments: ['dep-anim'] }),
      ...getters
    }
  })
  store.dispatch = dispatch || vi.fn(() => Promise.resolve())
  await router.push({ path: '/productions/production-1/sequence-stats', query })
  await router.isReady()
  const push = vi.spyOn(router, 'push')
  const replace = vi.spyOn(router, 'replace')
  wrapper = shallowMount(SequenceStats, {
    global: {
      config,
      plugins: [store, router],
      stubs: { PanelLayout: false, SearchField: false, ...stubs }
    }
  })
  await flushPromises()
  return { store, wrapper, push, replace }
}

const listProps = () => wrapper.findComponent(SequenceStatsList).props()

const taskTypeFilter = () => wrapper.findComponent(ComboboxTaskTypeOptions)

const departmentFilter = () => wrapper.findComponent(ComboboxDepartment)

const sequenceFilter = () => wrapper.findComponent(ComboboxVisibleOptions)

const findButton = icon =>
  wrapper
    .findAllComponents(ButtonSimple)
    .find(button => button.props('icon') === icon)

describe('SequenceStats page', () => {
  describe('saved searches', () => {
    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
    })

    test('saves the filters of the URL, by production', async () => {
      await mountPage()

      expect(
        wrapper.find('.list-panel').findComponent(SearchQueryList).props()
      ).toMatchObject({
        productionId: 'production-1',
        queries: savedSearches,
        type: 'sequenceStats',
        withRouteQuery: true
      })
    })

    test('lays its filters and its list out in the two panels', async () => {
      await mountPage()

      expect(
        wrapper.find('.filters-panel').findComponent(SearchField).exists()
      ).toBe(true)
      expect(
        wrapper.find('.list-panel').findComponent(SequenceStatsList).exists()
      ).toBe(true)
    })

    test('offers the reset only when the URL holds a filter', async () => {
      await mountPage()
      expect(findButton('remove')).toBeUndefined()

      await router.push({ query: { hiddenSequences: 'sq02' } })
      await flushPromises()

      expect(findButton('remove').exists()).toBe(true)
    })

    test('shows everything again on reset', async () => {
      const { store } = await mountPage({
        query: { search: 'sq01', hiddenTaskTypes: 'anim' }
      })

      await findButton('remove').vm.$emit('click')
      await flushPromises()

      expect(wrapper.vm.$route.query).toEqual({})
      expect(store.dispatch).toHaveBeenLastCalledWith(
        'setSequenceStatsSearch',
        undefined
      )
      expect(listProps().validationColumns).toEqual(['layout', 'anim'])
    })
  })

  describe('client', () => {
    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
    })

    test('offers the search to the studio', async () => {
      await mountPage()
      expect(wrapper.findComponent(SearchField).exists()).toBe(true)
    })

    test('keeps the search from a client', async () => {
      await mountPage({ getters: { isCurrentUserClient: () => true } })
      expect(wrapper.findComponent(SearchField).exists()).toBe(false)
      expect(wrapper.findComponent(SearchQueryList).exists()).toBe(false)
    })

    // on a phone the first line keeps one stretched control, the reload
    // button and the funnel
    test('leads the filters of a phone with the search', async () => {
      await mountPage()

      const panel = wrapper.find('.filters-panel')
      expect(panel.classes()).toContain('phone-fold')
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      expect(panel.find('.search-field.phone-lead').exists()).toBe(true)
      // a tablet folds them too, and keeps the export a phone hides
      expect(panel.classes()).toContain('tablet-fold')
      expect(
        panel.findAll('.phone-keep').map(button => button.attributes('icon'))
      ).toEqual(['refresh', 'download'])
      expect(panel.find('.export-button').classes()).toContain('phone-keep')
    })

    test('counts the hidden rows and columns on the funnel of a phone', async () => {
      await mountPage({
        query: { hiddenSequences: 'sequence-1', hiddenTaskTypes: 'task-type-1' }
      })

      expect(wrapper.findComponent({ name: 'PanelLayout' }).props('phoneFoldCount')).toBe(2)
    })

    // the sequences of a client are on the first line
    test('counts the folded filters only', async () => {
      await mountPage({
        getters: { isCurrentUserClient: () => true },
        query: { hiddenSequences: 'sequence-1', hiddenTaskTypes: 'task-type-1' }
      })

      expect(wrapper.findComponent({ name: 'PanelLayout' }).props('phoneFoldCount')).toBe(1)
    })

    test('leads them with the first filter for a client', async () => {
      await mountPage({ getters: { isCurrentUserClient: () => true } })

      const leads = wrapper.findAll('.filters-panel .phone-lead')
      expect(leads).toHaveLength(1)
      expect(leads[0].classes()).toContain('options-filter')
    })
  })

  beforeEach(() => {
    localStorage.clear()
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
  })

  test('shows the page with the search of the URL when the first load fails', async () => {
    const failure = buildRefusal(502)
    const errorHandler = vi.fn()
    const { store } = await mountPage({
      config: { errorHandler },
      dispatch: vi.fn(action =>
        action === 'initSequences' ? Promise.reject(failure) : Promise.resolve()
      ),
      query: { search: 'sq01' }
    })
    expect(listProps().isLoading).toBe(false)
    expect(store.dispatch).toHaveBeenCalledWith('setSequenceStatsSearch', 'sq01')
    expect(console.error.mock.calls).toEqual([[failure]])
    expect(errorHandler).not.toHaveBeenCalled()
  })

  test('stops loading when a reload fails', async () => {
    const failure = buildRefusal(502)
    let failing = false
    await mountPage({
      dispatch: vi.fn(action =>
        failing && action === 'loadShots'
          ? Promise.reject(failure)
          : Promise.resolve()
      )
    })
    failing = true
    await findButton('refresh').vm.$emit('click')
    await flushPromises()
    expect(listProps().isLoading).toBe(false)
    expect(console.error.mock.calls).toEqual([[failure]])
  })

  describe('bugs of a load', () => {
    // The API client reports a failed request: anything else is a bug, which
    // must reach Sentry without leaving the page loading.
    const bug = new TypeError("Cannot read properties of null (reading 'id')")
    const failAfterMount = () => {
      const state = { failing: false }
      const dispatch = vi.fn(action =>
        state.failing && action === 'loadShots'
          ? Promise.reject(bug)
          : Promise.resolve()
      )
      return { state, dispatch }
    }

    // Without a production, the load and the search both break on it: the error
    // of the search must not take the place of the first one.
    test('leaves a bug of the first load to Sentry and stops loading', async () => {
      const errorHandler = vi.fn()
      const searchBug = new TypeError(
        "Cannot read properties of null (reading 'descriptors')"
      )
      await mountPage({
        config: { errorHandler },
        dispatch: vi.fn(action => {
          if (action === 'setSequenceStatsSearch') throw searchBug
          return action === 'initSequences'
            ? Promise.reject(bug)
            : Promise.resolve()
        }),
        query: { search: 'sq01' }
      })
      expect(errorHandler.mock.calls.map(([err]) => err)).toEqual([bug])
      expect(listProps().isLoading).toBe(false)
      expect(console.error).not.toHaveBeenCalled()
    })

    test('leaves a bug of a reload to Sentry and stops loading', async () => {
      const errorHandler = vi.fn()
      const { state, dispatch } = failAfterMount()
      await mountPage({ config: { errorHandler }, dispatch })
      state.failing = true
      await findButton('refresh').vm.$emit('click')
      await flushPromises()
      expect(errorHandler.mock.calls.map(([err]) => err)).toEqual([bug])
      expect(listProps().isLoading).toBe(false)
    })

    test('leaves a bug of an episode load to Sentry, stops loading, skips the search', async () => {
      const errorHandler = vi.fn()
      // The first load is still running when the episode comes.
      let shotLoads = 0
      const dispatch = vi.fn(action => {
        if (action !== 'loadShots') return Promise.resolve()
        shotLoads += 1
        return shotLoads === 1 ? new Promise(() => {}) : Promise.reject(bug)
      })
      const { store } = await mountPage({
        config: { errorHandler },
        dispatch,
        getters: { isTVShow: () => true }
      })
      expect(listProps().isLoading).toBe(true)
      store.state.currentEpisode = { id: 'ep-1', name: 'E01' }
      await flushPromises()
      expect(errorHandler.mock.calls.map(([err]) => err)).toEqual([bug])
      expect(listProps().isLoading).toBe(false)
      expect(
        dispatch.mock.calls.filter(
          ([action]) => action === 'setSequenceStatsSearch'
        )
      ).toEqual([])
    })

    test('leaves a bug of a production load to Sentry, skips the search', async () => {
      const { state, dispatch } = failAfterMount()
      const { store } = await mountPage({ dispatch })
      state.failing = true
      dispatch.mockClear()
      const rejections = await recordUnhandledRejections(async () => {
        store.state.currentProduction = { id: 'production-2', name: 'Other' }
        await flushPromises()
      })
      expect(rejections).toEqual([bug])
      expect(
        dispatch.mock.calls.filter(
          ([action]) => action === 'setSequenceStatsSearch'
        )
      ).toEqual([])
    })
  })

  describe('production switch', () => {
    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
    })

    // The search field sends a typed search to the URL after a pause: the
    // switch may come first.
    test('clears a search typed before a switch to another production', async () => {
      const { store } = await mountPage()
      const searchField = wrapper.findComponent(SearchField)
      searchField.vm.setValue('sq01')

      store.state.currentProduction = { id: 'production-2', name: 'Other' }
      await flushPromises()

      expect(searchField.vm.getValue()).toBe('')
    })
  })

  // A load lists every sequence again in the store: mocked, it would not.
  describe('search kept by a load', () => {
    const buildProduction = fields => ({
      id: 'production-1',
      name: 'Wing It',
      asset_types: [],
      descriptors: [],
      production_type: 'short',
      task_statuses: [],
      task_types: [],
      team: [],
      ...fields
    })
    const mountWithStore = async (productions = [buildProduction()]) => {
      realStore.state.route = { params: { production_id: 'production-1' } }
      realStore.commit('LOAD_OPEN_PRODUCTIONS_END', productions)
      await router.push({
        path: '/productions/production-1/sequence-stats',
        query: { search: 'sq01' }
      })
      wrapper = shallowMount(SequenceStats, {
        global: {
          plugins: [realStore, router],
          stubs: { PanelLayout: false, SearchField: false }
        }
      })
      await flushPromises()
    }
    const listedNames = () => listProps().entries.map(({ name }) => name)
    const buildShot = (id, sequenceId) => ({
      id,
      name: id,
      data: {},
      episode_id: 'episode-1',
      project_id: 'production-1',
      sequence_id: sequenceId,
      tasks: []
    })

    beforeEach(() => {
      const loadSequences = async () =>
        [sq01, sq02].map(sequence => ({
          ...sequence,
          data: {},
          project_id: 'production-1',
          tasks: []
        }))
      vi.spyOn(shotsApi, 'getSequences').mockImplementation(loadSequences)
      vi.spyOn(shotsApi, 'getSequencesWithTasks').mockImplementation(
        loadSequences
      )
      vi.spyOn(shotsApi, 'getShots').mockImplementation(async () => [
        buildShot('sh01', 'sq01')
      ])
    })

    afterEach(() => {
      wrapper.unmount()
      wrapper = null
      realStore.commit('CLEAR_SHOTS')
      realStore.commit('CLEAR_EPISODES')
      realStore.commit('SET_CURRENT_PRODUCTION', null)
    })

    test('keeps the searched sequences on a reload, with the new stats', async () => {
      await mountWithStore()
      expect(listedNames()).toEqual(['SQ01'])
      expect(listProps().shotCounts).toEqual({ sq01: 1 })

      shotsApi.getShots.mockResolvedValue([
        buildShot('sh01', 'sq01'),
        buildShot('sh02', 'sq01')
      ])
      await findButton('refresh').vm.$emit('click')
      await flushPromises()

      expect(listedNames()).toEqual(['SQ01'])
      expect(listProps().shotCounts).toEqual({ sq01: 2 })
      expect(console.error).not.toHaveBeenCalled()
    })

    test('keeps the searched sequences when the episode comes after the page', async () => {
      await mountWithStore([buildProduction({ production_type: 'tvshow' })])
      expect(listedNames()).toEqual(['SQ01'])

      realStore.commit('LOAD_EPISODES_END', {
        episodes: [{ id: 'episode-1', name: 'E01', data: {}, tasks: [] }],
        routeEpisodeId: 'episode-1'
      })
      await flushPromises()

      expect(shotsApi.getShots).toHaveBeenCalled()
      expect(listedNames()).toEqual(['SQ01'])
      expect(listProps().shotCounts).toEqual({ sq01: 1 })
      expect(console.error).not.toHaveBeenCalled()
    })

    // The store gives the first open production until the topbar sets the one
    // of the route.
    test('keeps the searched sequences when the production comes after the page', async () => {
      const answers = []
      const sequences = await shotsApi.getSequences()
      shotsApi.getSequences.mockImplementation(
        () => new Promise(resolve => answers.push(() => resolve(sequences)))
      )
      await mountWithStore([
        buildProduction({ id: 'production-2', name: 'Other' }),
        buildProduction()
      ])
      realStore.commit('SET_CURRENT_PRODUCTION', 'production-1')
      await flushPromises()
      expect(answers).toHaveLength(2)
      answers[0]()
      await flushPromises()
      answers[1]()
      await flushPromises()

      expect(wrapper.findComponent(SearchField).vm.getValue()).toBe('sq01')
      expect(listedNames()).toEqual(['SQ01'])
      expect(console.error).not.toHaveBeenCalled()
    })

    // On a link to a closed production, the topbar may set it once the first
    // load is over: the URL still holds the search.
    test('keeps the search of the URL when the production comes after the first load', async () => {
      await mountWithStore([
        buildProduction({ id: 'production-2', name: 'Other' }),
        buildProduction()
      ])
      expect(wrapper.findComponent(SearchField).vm.getValue()).toBe('sq01')

      realStore.commit('SET_CURRENT_PRODUCTION', 'production-1')
      await flushPromises()

      expect(wrapper.findComponent(SearchField).vm.getValue()).toBe('sq01')
      expect(listedNames()).toEqual(['SQ01'])
      expect(router.currentRoute.value.query).toEqual({ search: 'sq01' })
      expect(console.error).not.toHaveBeenCalled()
    })

    // The Sequences page reads the same list.
    describe('once the page is left', () => {
      const holdShots = () => {
        let answer
        shotsApi.getShots.mockImplementation(
          () =>
            new Promise(resolve => {
              answer = () => resolve([buildShot('sh01', 'sq01')])
            })
        )
        return () => {
          answer()
          return flushPromises()
        }
      }
      const searchOnNextPage = async () => {
        wrapper.unmount()
        await router.push({
          path: '/productions/production-1/sequence-stats',
          query: { search: 'sq02' }
        })
        realStore.dispatch('setSequenceSearch', 'sq02')
      }
      const expectNextPageSearch = () => {
        expect(
          realStore.getters.displayedSequences.map(({ name }) => name)
        ).toEqual(['SQ02'])
        expect(realStore.getters.sequenceSearchText).toBe('sq02')
        expect(router.currentRoute.value.query).toEqual({ search: 'sq02' })
      }

      test('leaves the search of the next page alone after a reload', async () => {
        await mountWithStore()
        const answerShots = holdShots()
        await findButton('refresh').vm.$emit('click')
        await flushPromises()
        await searchOnNextPage()
        await answerShots()
        expectNextPageSearch()
      })

      test('leaves the search of the next page alone after the first load', async () => {
        const answerShots = holdShots()
        await mountWithStore()
        await searchOnNextPage()
        await answerShots()
        expectNextPageSearch()
      })
    })
  })

  test('applies the search of the URL at mount, without a history entry', async () => {
    const { store, push, replace } = await mountPage({
      query: { search: 'sq01' }
    })
    expect(store.dispatch).toHaveBeenCalledWith('setSequenceStatsSearch', 'sq01')
    expect(push).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledWith({ query: { search: 'sq01' } })
  })

  test('lets the user choose the sequences to display, all by default', async () => {
    await mountPage()
    expect(sequenceFilter().props()).toMatchObject({
      label: 'sequences.title',
      options: [
        { label: 'SQ01', value: 'sq01' },
        { label: 'SQ02', value: 'sq02' }
      ],
      hidden: []
    })
    expect(listProps().entries).toEqual([sq01, sq02])
    expect(listProps().isFiltered).toBe(false)
  })

  test('lists the sequences by name, whatever the sort of the Sequences page', async () => {
    const sortedRows = [sq02, sq01]
    await mountPage({ getters: { displayedSequences: () => sortedRows } })
    expect(listProps().entries).toEqual([sq01, sq02])
    expect(sequenceFilter().props('options')).toEqual([
      { label: 'SQ01', value: 'sq01' },
      { label: 'SQ02', value: 'sq02' }
    ])
    expect(sortedRows).toEqual([sq02, sq01])
  })

  test('keeps the sequences by name when the list changes', async () => {
    const rows = ref([{ ...sq01 }, { id: 'sq03', name: 'SQ03' }])
    const rowIds = () => listProps().entries.map(({ id }) => id)
    await mountPage({ getters: { displayedSequences: () => rows.value } })

    rows.value = [...rows.value, { id: 'sq00', name: 'SQ00' }]
    await flushPromises()
    expect(rowIds()).toEqual(['sq00', 'sq01', 'sq03'])

    rows.value[0].name = 'SQ04'
    await flushPromises()
    expect(rowIds()).toEqual(['sq00', 'sq03', 'sq01'])
  })

  test('restores the hidden sequences from the URL', async () => {
    await mountPage({ query: { hiddenSequences: 'sq02' } })
    expect(sequenceFilter().props('hidden')).toEqual(['sq02'])
    expect(listProps().entries).toEqual([sq01])
    expect(listProps().isFiltered).toBe(true)
  })

  test('takes a hidden sequence out of the table, the totals and the URL', async () => {
    const { replace } = await mountPage()
    await sequenceFilter().vm.$emit('update:hidden', ['sq02'])
    expect(listProps().entries).toEqual([sq01])
    const stats = listProps().sequenceStats
    expect(Object.keys(stats).sort()).toEqual(['all', 'sq01'])
    expect(stats.all.all.done.count).toBe(3)
    expect(replace).toHaveBeenCalledWith({ query: { hiddenSequences: 'sq02' } })
  })

  test('lets the user choose the task types to display, all by default', async () => {
    await mountPage()
    expect(taskTypeFilter().props()).toMatchObject({
      label: 'task_types.title',
      taskTypes,
      hidden: []
    })
    expect(listProps().validationColumns).toEqual(['layout', 'anim'])
  })

  test('restores the hidden task types from the URL', async () => {
    await mountPage({ query: { hiddenTaskTypes: 'anim' } })
    expect(taskTypeFilter().props('hidden')).toEqual(['anim'])
    expect(listProps().validationColumns).toEqual(['layout'])
  })

  test('takes a hidden task type out of the columns, the totals and the URL', async () => {
    const { replace } = await mountPage()
    await taskTypeFilter().vm.$emit('update:hidden', ['anim'])
    expect(listProps().validationColumns).toEqual(['layout'])
    const stats = listProps().sequenceStats
    expect(Object.keys(stats.sq01).sort()).toEqual(['all', 'layout'])
    expect(stats.sq01.all.done).toMatchObject({ count: 1, frames: 10 })
    expect(stats.all.all.done).toMatchObject({ count: 5, frames: 50 })
    expect(replace).toHaveBeenCalledWith({
      query: { hiddenTaskTypes: 'anim' }
    })
  })

  test('offers the departments of the columns, all by default', async () => {
    await mountPage()
    expect(departmentFilter().props()).toMatchObject({
      selectableDepartments: departments,
      displayAllAndMyDepartments: true,
      modelValue: 'ALL'
    })
  })

  test('hides the department filter from a client', async () => {
    await mountPage({ getters: { isCurrentUserClient: () => true } })
    expect(departmentFilter().exists()).toBe(false)
  })

  test('keeps the columns of a department out of the others, the totals and the URL', async () => {
    const { replace } = await mountPage()
    await departmentFilter().vm.$emit('update:modelValue', 'dep-layout')
    expect(listProps().validationColumns).toEqual(['layout'])
    expect(taskTypeFilter().props('taskTypes')).toEqual([taskTypes[0]])
    expect(listProps().sequenceStats.all.all.done.count).toBe(5)
    expect(replace).toHaveBeenCalledWith({
      query: { department: 'dep-layout' }
    })
  })

  test('restores the department from the URL', async () => {
    await mountPage({ query: { department: 'MY_DEPARTMENTS' } })
    expect(departmentFilter().props('modelValue')).toBe('MY_DEPARTMENTS')
    expect(listProps().validationColumns).toEqual(['anim'])
  })

  // The URL kept from another production names a department of its own.
  test('shows every column for a department none of them is in', async () => {
    await mountPage({ query: { department: 'dep-other' } })
    expect(listProps().validationColumns).toEqual(['layout', 'anim'])
  })

  test('keeps the task types of no department under any department', async () => {
    await mountPage({
      getters: {
        taskTypeMap: () =>
          new Map([
            ['layout', taskTypes[0]],
            ['anim', { id: 'anim', name: 'Animation', department_id: null }]
          ])
      },
      query: { department: 'dep-layout' }
    })
    expect(listProps().validationColumns).toEqual(['layout', 'anim'])
  })

  test('totals the displayed sequences only', async () => {
    await mountPage({ getters: { displayedSequences: () => [sq01] } })
    const stats = listProps().sequenceStats
    expect(Object.keys(stats).sort()).toEqual(['all', 'sq01'])
    expect(stats.all.all.done).toMatchObject({ count: 3, frames: 30 })
    expect(stats.all.anim.done.count).toBe(2)
  })

  test('gives the shot counts to the list', async () => {
    await mountPage()
    expect(listProps().shotCounts).toEqual({ sq01: 12, sq02: 3 })
  })

  test('exports the displayed sequences and task types only', async () => {
    const generateStatReports = vi
      .spyOn(csv, 'generateStatReports')
      .mockImplementation(() => {})
    await mountPage({
      getters: { displayedSequences: () => [sq01] },
      query: { hiddenTaskTypes: 'anim' }
    })

    await findButton('download').vm.$emit('click')

    const [, exportedStats, , , , countMode] = generateStatReports.mock.calls[0]
    expect(Object.keys(exportedStats).sort()).toEqual(['all', 'sq01'])
    expect(Object.keys(exportedStats.all).sort()).toEqual(['all', 'layout'])
    expect(countMode).toBe('count')
  })

  // Mobile is read-only: the page hides the export through this class.
  test('marks the export button as such', async () => {
    await mountPage()
    expect(findButton('download').classes()).toContain('export-button')
    expect(findButton('refresh').classes()).not.toContain('export-button')
  })

  test('offers the stacked bars and the heatmap as display modes', async () => {
    await mountPage()
    const options = wrapper.findAllComponents(Combobox)[0].props('options')
    expect(options.map(option => option.value)).toEqual([
      'pie',
      'count',
      'bars',
      'heatmap'
    ])
  })

  test('remembers the display mode between visits', async () => {
    await mountPage()
    expect(listProps().displayMode).toBe('pie')
    await wrapper
      .findAllComponents(Combobox)[0]
      .vm.$emit('update:model-value', 'bars')
    wrapper.unmount()

    await mountPage()
    expect(listProps().displayMode).toBe('bars')
  })
})
