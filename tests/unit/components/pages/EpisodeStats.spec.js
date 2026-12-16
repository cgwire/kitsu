import { flushPromises, shallowMount } from '@vue/test-utils'
import { ref } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

import '@/lib/auth'

import csv from '@/lib/csv'
import realStore from '@/store'
import shotsApi from '@/store/api/shots'

import EpisodeStatsList from '@/components/lists/EpisodeStatsList.vue'
import EpisodeStats from '@/components/pages/EpisodeStats.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxTaskTypeOptions from '@/components/widgets/ComboboxTaskTypeOptions.vue'
import ComboboxVisibleOptions from '@/components/widgets/ComboboxVisibleOptions.vue'
import SearchField from '@/components/widgets/SearchField.vue'

import { buildRefusal } from '../../fixtures/refusal'
import { recordUnhandledRejections } from '../../fixtures/unhandled-rejections'

const status = count => ({
  done: { name: 'done', color: '#22d160', count, frames: 0, drawings: 0 }
})
const retake = (retakes, done, max) => ({
  max_retake_count: max,
  evolution: {},
  retake: { count: retakes, frames: 0, drawings: 0 },
  done: { count: done, frames: 0, drawings: 0 },
  other: { count: 0, frames: 0, drawings: 0 }
})
// As on the server, an "all" column sums the task type columns.
const episodeStats = {
  all: { all: status(9), layout: status(5), anim: status(4) },
  e01: { all: status(3), layout: status(1), anim: status(2) },
  e02: { all: status(6), layout: status(4), anim: status(2) }
}
const episodeRetakeStats = {
  all: { all: retake(6, 6, 2), layout: retake(3, 3, 1), anim: retake(3, 3, 2) },
  e01: { all: retake(2, 2, 1), layout: retake(1, 1, 1), anim: retake(1, 1, 1) },
  e02: { all: retake(4, 4, 2), layout: retake(2, 2, 1), anim: retake(2, 2, 2) }
}
const e01 = { id: 'e01', name: 'E01', status: 'running' }
const e02 = { id: 'e02', name: 'E02', status: 'complete' }
const taskTypes = [
  { id: 'layout', name: 'Layout' },
  { id: 'anim', name: 'Animation' }
]

const savedSearches = [
  { id: 'search-1', name: 'No E02', search_query: 'hiddenEpisodes=e02' }
]

const buildProduction = fields => ({
  id: 'production-1',
  name: 'Wing It',
  asset_types: [],
  descriptors: [],
  production_type: 'tvshow',
  task_statuses: [],
  task_types: [],
  team: [],
  ...fields
})
const buildEpisode = name => ({
  id: name.toLowerCase(),
  name,
  data: {},
  project_id: 'production-1',
  status: 'running'
})

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/productions/:production_id/episode-stats',
      name: 'episode-stats',
      component: EpisodeStats
    }
  ]
})

let wrapper

const mountPage = async ({
  config = {},
  dispatch,
  getters = {},
  query = {}
} = {}) => {
  const store = createStore({
    state: () => ({
      currentProduction: { id: 'production-1', name: 'Wing It' }
    }),
    getters: {
      currentProduction: state => state.currentProduction,
      departmentMap: () => new Map(),
      displayedEpisodes: () => [e01, e02],
      episodeMap: () => new Map([e01, e02].map(e => [e.id, e])),
      episodeRetakeStats: () => episodeRetakeStats,
      episodeSearchText: () => '',
      episodeStats: () => episodeStats,
      episodeStatsSearchFilterGroups: () => [],
      episodeStatsSearchQueries: () => savedSearches,
      episodeStatColumns: () => ['layout', 'anim'],
      clientAccess: () => ({ isTaskTypeVisible: () => true }),
      isCurrentUserClient: () => false,
      isPaperProduction: () => false,
      taskStatusMap: () => new Map(),
      taskTypeMap: () => new Map(taskTypes.map(t => [t.id, t])),
      ...getters
    }
  })
  store.dispatch = dispatch || vi.fn(() => Promise.resolve())
  await router.push({ path: '/productions/production-1/episode-stats', query })
  await router.isReady()
  const push = vi.spyOn(router, 'push')
  const replace = vi.spyOn(router, 'replace')
  wrapper = shallowMount(EpisodeStats, {
    global: {
      config,
      plugins: [store, router],
      stubs: { PanelLayout: false, SearchField: false }
    }
  })
  await flushPromises()
  return { store, wrapper, push, replace }
}

const listProps = () => wrapper.findComponent(EpisodeStatsList).props()

const episodeFilter = () => wrapper.findComponent(ComboboxVisibleOptions)
const taskTypeFilter = () => wrapper.findComponent(ComboboxTaskTypeOptions)

const combobox = label =>
  wrapper
    .findAllComponents(Combobox)
    .find(box => box.props('label') === label)

const findButton = icon =>
  wrapper
    .findAllComponents(ButtonSimple)
    .find(button => button.props('icon') === icon)

// The page opens on the running episodes only.
const showAllEpisodes = () =>
  combobox('statistics.episode_status').vm.$emit('update:model-value', 'all')

describe('EpisodeStats page', () => {
  describe('client access', () => {
    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
    })

    test('drops the task type columns hidden from the client', async () => {
      await mountPage({
        getters: {
          clientAccess: () => ({ isTaskTypeVisible: id => id !== 'anim' })
        }
      })
      expect(listProps().validationColumns).toEqual(['layout'])
    })

    test('keeps the hidden task type out of the totals and the export', async () => {
      const generateStatReports = vi
        .spyOn(csv, 'generateStatReports')
        .mockImplementation(() => {})
      await mountPage({
        getters: {
          clientAccess: () => ({ isTaskTypeVisible: id => id !== 'anim' }),
          isCurrentUserClient: () => true
        }
      })
      expect(listProps().episodeStats.all.all.done.count).toBe(1)
      await findButton('download').vm.$emit('click')
      const [, stats] = generateStatReports.mock.calls[0]
      expect(Object.keys(stats.all).sort()).toEqual(['all', 'layout'])
    })

    test('keeps every column for the studio', async () => {
      await mountPage()
      expect(listProps().validationColumns).toEqual(['layout', 'anim'])
    })
  })

  describe('panel layout', () => {
    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
    })

    test('lays its filters and its list out in the two panels', async () => {
      await mountPage()

      expect(
        wrapper.find('.filters-panel').findComponent(SearchField).exists()
      ).toBe(true)
      expect(
        wrapper.find('.list-panel').findComponent(EpisodeStatsList).exists()
      ).toBe(true)
    })

    // on a phone the first line keeps one stretched control, the reload
    // button and the funnel
    test('counts the hidden rows and columns on the funnel of a phone', async () => {
      await mountPage({
        query: { hiddenEpisodes: 'episode-1', hiddenTaskTypes: 'task-type-1' }
      })

      expect(wrapper.findComponent({ name: 'PanelLayout' }).props('phoneFoldCount')).toBe(2)
    })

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

    test('leads them with the first filter for a client', async () => {
      await mountPage({ getters: { isCurrentUserClient: () => true } })

      const leads = wrapper.findAll('.filters-panel .phone-lead')
      expect(leads).toHaveLength(1)
      expect(leads[0].classes()).toContain('options-filter')
    })

    test('saves the filters of the URL, by production', async () => {
      await mountPage()

      expect(
        wrapper.findComponent({ name: 'SearchQueryList' }).props()
      ).toMatchObject({
        productionId: 'production-1',
        queries: savedSearches,
        type: 'episodeStats',
        withRouteQuery: true
      })
    })

    test('keeps the saved searches from a client', async () => {
      await mountPage({ getters: { isCurrentUserClient: () => true } })

      expect(wrapper.findComponent({ name: 'SearchQueryList' }).exists()).toBe(
        false
      )
    })

    // A saved search, or the back button, sets a search the page did not
    // write.
    test('follows the search of the URL', async () => {
      const { store } = await mountPage()

      await router.push({ query: { search: 'e01' } })
      await flushPromises()

      expect(store.dispatch).toHaveBeenLastCalledWith('setEpisodeSearch', 'e01')
    })

    test('offers the reset only when the URL holds a filter', async () => {
      await mountPage()
      expect(findButton('remove')).toBeUndefined()

      await router.push({ query: { hiddenEpisodes: 'e02' } })
      await flushPromises()

      expect(findButton('remove').exists()).toBe(true)
    })

    test('shows everything again on reset', async () => {
      const { store } = await mountPage({
        query: { search: 'e01', hiddenTaskTypes: 'anim' }
      })

      await findButton('remove').vm.$emit('click')
      await flushPromises()

      expect(wrapper.vm.$route.query).toEqual({})
      expect(store.dispatch).toHaveBeenLastCalledWith(
        'setEpisodeSearch',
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
    })

    // Zou refuses the retake stats to clients since 1.0.97.
    test('keeps the retakes mode from a client', async () => {
      await mountPage({ getters: { isCurrentUserClient: () => true } })
      const labels = wrapper
        .findAllComponents(Combobox)
        .map(box => box.props('label'))
      expect(labels).not.toContain('statistics.data_mode')
      expect(listProps().dataMode).toBe('status')
      expect(listProps().episodeRetakeStats).toEqual({})
    })

    test('exports the status stats for a client', async () => {
      const generateRetakeStatReports = vi
        .spyOn(csv, 'generateRetakeStatReports')
        .mockImplementation(() => {})
      const generateStatReports = vi
        .spyOn(csv, 'generateStatReports')
        .mockImplementation(() => {})
      await mountPage({ getters: { isCurrentUserClient: () => true } })
      await findButton('download').vm.$emit('click')
      expect(generateStatReports).toHaveBeenCalled()
      expect(generateRetakeStatReports).not.toHaveBeenCalled()
    })
  })

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
  })

  describe('failed loads', () => {
    const bug = new TypeError("Cannot read properties of null (reading 'id')")
    const failOn = (action, err) =>
      vi.fn(name =>
        name === action ? Promise.reject(err) : Promise.resolve()
      )
    const switchProduction = store => {
      store.state.currentProduction = { id: 'production-2', name: 'Other' }
      return flushPromises()
    }

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      wrapper?.unmount()
      wrapper = null
      vi.restoreAllMocks()
    })

    test('shows and logs an episode list Zou refuses', async () => {
      const failure = buildRefusal(502)
      const errorHandler = vi.fn()
      await mountPage({
        config: { errorHandler },
        dispatch: failOn('initEpisodeStats', failure)
      })
      expect(listProps()).toMatchObject({ isError: true, isLoading: false })
      expect(console.error.mock.calls).toEqual([[failure]])
      expect(errorHandler).not.toHaveBeenCalled()
    })

    // The API client reports a failed request: anything else is a bug, which
    // must reach Sentry.
    test('shows a bug of the first load and leaves it to Sentry', async () => {
      const errorHandler = vi.fn()
      await mountPage({
        config: { errorHandler },
        dispatch: failOn('initEpisodeStats', bug)
      })
      expect(listProps()).toMatchObject({ isError: true, isLoading: false })
      expect(errorHandler.mock.calls.map(([err]) => err)).toEqual([bug])
      expect(console.error).not.toHaveBeenCalled()
    })

    test('shows a bug of a production load and leaves it to Sentry', async () => {
      const { store } = await mountPage({
        dispatch: failOn('loadEpisodeStats', bug)
      })
      const rejections = await recordUnhandledRejections(() =>
        switchProduction(store)
      )
      expect(listProps()).toMatchObject({ isError: true, isLoading: false })
      expect(rejections).toEqual([bug])
      expect(console.error).not.toHaveBeenCalled()
    })
  })

  test('applies the search of the URL at mount, without a history entry', async () => {
    const { store, push, replace } = await mountPage({
      query: { search: 'e01' }
    })
    expect(store.dispatch).toHaveBeenCalledWith('setEpisodeSearch', 'e01')
    expect(push).not.toHaveBeenCalled()
    expect(replace).toHaveBeenCalledWith({ query: { search: 'e01' } })
  })

  test('lets the user choose among the episodes of the current status filter', async () => {
    await mountPage()
    expect(episodeFilter().props()).toMatchObject({
      label: 'episodes.title',
      options: [{ label: 'E01', value: 'e01' }],
      hidden: []
    })
    await showAllEpisodes()
    expect(episodeFilter().props('options')).toEqual([
      { label: 'E01', value: 'e01' },
      { label: 'E02', value: 'e02' }
    ])
    expect(listProps().entries).toEqual([e01, e02])
    expect(listProps().isFiltered).toBe(false)
  })

  test('lists the episodes by name, whatever the sort of the Episodes page', async () => {
    const e03 = { id: 'e03', name: 'E03', status: 'running' }
    const sortedRows = [e03, e02, e01]
    await mountPage({ getters: { displayedEpisodes: () => sortedRows } })
    expect(listProps().entries).toEqual([e01, e03])
    await showAllEpisodes()
    expect(listProps().entries).toEqual([e01, e02, e03])
    expect(episodeFilter().props('options')).toEqual([
      { label: 'E01', value: 'e01' },
      { label: 'E02', value: 'e02' },
      { label: 'E03', value: 'e03' }
    ])
    expect(sortedRows).toEqual([e03, e02, e01])
  })

  test('keeps the episodes by name when the list changes', async () => {
    const e03 = { id: 'e03', name: 'E03', status: 'running' }
    const rows = ref([{ ...e01 }, e03])
    const rowIds = () => listProps().entries.map(({ id }) => id)
    await mountPage({ getters: { displayedEpisodes: () => rows.value } })

    rows.value = [
      ...rows.value,
      { id: 'e00', name: 'E00', status: 'running' }
    ]
    await flushPromises()
    expect(rowIds()).toEqual(['e00', 'e01', 'e03'])

    rows.value[0].name = 'E04'
    await flushPromises()
    expect(rowIds()).toEqual(['e00', 'e03', 'e01'])
  })

  test('takes a hidden episode out of the table, the totals and the URL', async () => {
    const { replace } = await mountPage()
    await showAllEpisodes()
    await episodeFilter().vm.$emit('update:hidden', ['e02'])
    expect(listProps().entries).toEqual([e01])
    expect(listProps().isFiltered).toBe(true)
    expect(Object.keys(listProps().episodeStats).sort()).toEqual(['all', 'e01'])
    expect(listProps().episodeStats.all.all.done.count).toBe(3)
    expect(listProps().episodeRetakeStats.all.all.retake.count).toBe(2)
    expect(replace).toHaveBeenCalledWith({ query: { hiddenEpisodes: 'e02' } })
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

  test('totals every task type while none is hidden', async () => {
    await mountPage()
    expect(listProps().episodeStats.e01.all).toEqual(episodeStats.e01.all)
    expect(listProps().episodeRetakeStats.e01.all).toMatchObject({
      max_retake_count: 1,
      retake: { count: 2 },
      done: { count: 2 }
    })
  })

  test('takes a hidden task type out of the columns and of the totals', async () => {
    await mountPage({ query: { hiddenTaskTypes: 'anim' } })
    expect(taskTypeFilter().props('hidden')).toEqual(['anim'])
    expect(listProps().validationColumns).toEqual(['layout'])
    const stats = listProps().episodeStats
    expect(Object.keys(stats.e01).sort()).toEqual(['all', 'layout'])
    expect(stats.e01.all.done.count).toBe(1)
    const retakeStats = listProps().episodeRetakeStats
    expect(Object.keys(retakeStats.e01).sort()).toEqual(['all', 'layout'])
    expect(retakeStats.e01.all).toMatchObject({
      max_retake_count: 1,
      retake: { count: 1 }
    })
  })

  // The page is reused from a production to the next: the new URL starts
  // without any filter.
  test('follows the hidden ids of the URL when the route changes', async () => {
    await mountPage({
      query: { hiddenEpisodes: 'e01', hiddenTaskTypes: 'anim' }
    })
    await router.push({ path: '/productions/production-2/episode-stats' })
    await flushPromises()
    expect(episodeFilter().props('hidden')).toEqual([])
    expect(taskTypeFilter().props('hidden')).toEqual([])
    expect(listProps().entries).toEqual([e01])
    expect(listProps().validationColumns).toEqual(['layout', 'anim'])
  })

  test('builds the retake stats in the retakes mode only', async () => {
    await mountPage()
    expect(Object.keys(listProps().episodeRetakeStats)).toContain('e01')
    await combobox('statistics.data_mode').vm.$emit(
      'update:model-value',
      'status'
    )
    expect(listProps().episodeRetakeStats).toEqual({})
  })

  test('exports the displayed episodes and task types, in the current data mode', async () => {
    const generateRetakeStatReports = vi
      .spyOn(csv, 'generateRetakeStatReports')
      .mockImplementation(() => {})
    const generateStatReports = vi
      .spyOn(csv, 'generateStatReports')
      .mockImplementation(() => {})
    await mountPage({ query: { hiddenTaskTypes: 'anim' } })

    await findButton('download').vm.$emit('click')
    const [, retakeStats] = generateRetakeStatReports.mock.calls[0]
    expect(Object.keys(retakeStats).sort()).toEqual(['all', 'e01'])
    expect(Object.keys(retakeStats.all).sort()).toEqual(['all', 'layout'])

    await combobox('statistics.data_mode').vm.$emit(
      'update:model-value',
      'status'
    )
    await findButton('download').vm.$emit('click')
    const [, stats] = generateStatReports.mock.calls[0]
    expect(Object.keys(stats).sort()).toEqual(['all', 'e01'])
    expect(Object.keys(stats.all).sort()).toEqual(['all', 'layout'])
  })

  test('names the export button and marks it for the mobile layout', async () => {
    await mountPage()
    expect(findButton('download').props('title')).toBe('main.csv.export_file')
    expect(findButton('download').classes()).toContain('export-button')
  })

  test('offers the stacked bars and the heatmap as display modes', async () => {
    await mountPage()
    const options = combobox('statistics.display_mode').props('options')
    expect(options.map(option => option.value)).toEqual([
      'pie',
      'count',
      'bars',
      'heatmap'
    ])
  })

  test('remembers the display mode and the data mode between visits', async () => {
    await mountPage()
    expect(listProps().displayMode).toBe('pie')
    expect(listProps().dataMode).toBe('retakes')
    await combobox('statistics.display_mode').vm.$emit(
      'update:model-value',
      'heatmap'
    )
    await combobox('statistics.data_mode').vm.$emit(
      'update:model-value',
      'status'
    )
    wrapper.unmount()

    await mountPage()
    expect(listProps().displayMode).toBe('heatmap')
    expect(listProps().dataMode).toBe('status')
  })

  // The top bar empties the episode list, then lists the episodes again.
  test('applies the search once the episodes are listed again', async () => {
    const isListed = ref(true)
    const { store } = await mountPage({
      query: { search: 'e01' },
      getters: { isEpisodeListLoaded: () => isListed.value }
    })
    const searches = () =>
      store.dispatch.mock.calls.filter(([name]) => name === 'setEpisodeSearch')
    store.dispatch.mockClear()

    isListed.value = false
    await flushPromises()
    expect(searches()).toEqual([])

    isListed.value = true
    await flushPromises()
    expect(searches()).toEqual([['setEpisodeSearch', 'e01']])
  })

  // The first load may answer once the page is left.
  describe('once the page is left', () => {
    test('leaves the search of the next page alone', async () => {
      let answer
      const { store } = await mountPage({
        query: { search: 'e01' },
        dispatch: vi.fn(name =>
          name === 'initEpisodeStats'
            ? new Promise(resolve => {
                answer = resolve
              })
            : Promise.resolve()
        )
      })
      wrapper.unmount()
      wrapper = null
      await router.push({
        path: '/productions/production-1/episode-stats',
        query: { search: 'e02' }
      })
      answer()
      await flushPromises()
      expect(router.currentRoute.value.query).toEqual({ search: 'e02' })
      expect(
        store.dispatch.mock.calls.filter(
          ([name]) => name === 'setEpisodeSearch'
        )
      ).toEqual([])
    })
  })

  // On a link to a closed production, the top bar sets it once the first
  // load is over, then loads its episodes again: the URL still holds the
  // search.
  describe('search of a link', () => {
    const listedNames = () => listProps().entries.map(({ name }) => name)

    beforeEach(() => {
      vi.spyOn(shotsApi, 'getEpisodes').mockResolvedValue([
        buildEpisode('E01'),
        buildEpisode('E03')
      ])
      vi.spyOn(shotsApi, 'getEpisodeStats').mockResolvedValue({})
      vi.spyOn(shotsApi, 'getEpisodeRetakeStats').mockResolvedValue({})
    })

    afterEach(() => {
      wrapper.unmount()
      wrapper = null
      realStore.commit('CLEAR_EPISODES')
      realStore.commit('SET_CURRENT_PRODUCTION', null)
    })

    const mountOnLink = async () => {
      realStore.state.route = { params: { production_id: 'production-1' } }
      realStore.commit('LOAD_OPEN_PRODUCTIONS_END', [
        buildProduction({ id: 'production-2', name: 'Other' }),
        buildProduction()
      ])
      await router.push({
        path: '/productions/production-1/episode-stats',
        query: { search: 'e01' }
      })
      wrapper = shallowMount(EpisodeStats, {
        global: {
          plugins: [realStore, router],
          stubs: { PanelLayout: false, SearchField: false }
        }
      })
      await flushPromises()
    }
    // What the top bar does once it knows the production of the route
    const setByTopbar = async productionId => {
      await realStore.dispatch('setProduction', productionId)
      realStore.dispatch('clearEpisodes')
      await realStore.dispatch('loadEpisodes')
      await flushPromises()
    }
    const searchValue = () => wrapper.findComponent(SearchField).vm.getValue()

    test('keeps it when the production comes after the first load', async () => {
      await mountOnLink()
      expect(listedNames()).toEqual(['E01'])

      await setByTopbar('production-1')

      expect(searchValue()).toBe('e01')
      expect(listedNames()).toEqual(['E01'])
      expect(router.currentRoute.value.query).toEqual({ search: 'e01' })
    })

    test('drops it on a switch to another production', async () => {
      await mountOnLink()
      await setByTopbar('production-1')

      await router.push('/productions/production-2/episode-stats')
      await setByTopbar('production-2')

      expect(searchValue()).toBe('')
      expect(listedNames()).toEqual(['E01', 'E03'])
      expect(router.currentRoute.value.query).toEqual({})
    })
  })

  // The real store, as the top bar leaves it: the production is set and
  // listed before the page loads its stats.
  describe('stats loads', () => {
    const otherProduction = buildProduction({ id: 'production-2', name: 'Other' })

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.spyOn(shotsApi, 'getEpisodes').mockResolvedValue([buildEpisode('E01')])
      vi.spyOn(shotsApi, 'getEpisodeStats').mockResolvedValue({})
      vi.spyOn(shotsApi, 'getEpisodeRetakeStats').mockResolvedValue({})
    })

    afterEach(() => {
      wrapper.unmount()
      wrapper = null
      realStore.commit('CLEAR_EPISODES')
      realStore.commit('SET_CURRENT_PRODUCTION', null)
      vi.restoreAllMocks()
    })

    const mountWithStore = async () => {
      realStore.state.route = { params: { production_id: 'production-1' } }
      realStore.commit('LOAD_OPEN_PRODUCTIONS_END', [
        buildProduction(),
        otherProduction
      ])
      await realStore.dispatch('setProduction', 'production-1')
      await router.push('/productions/production-1/episode-stats')
      wrapper = shallowMount(EpisodeStats, {
        global: {
          plugins: [realStore, router],
          stubs: { PanelLayout: false, SearchField: false }
        }
      })
      await flushPromises()
    }
    const switchTo = async productionId => {
      await realStore.dispatch('setProduction', productionId)
      await flushPromises()
    }

    test.each(['getEpisodeStats', 'getEpisodeRetakeStats'])(
      'shows the error of a first load whose %s Zou refuses',
      async request => {
        const failure = buildRefusal(502)
        shotsApi[request].mockRejectedValue(failure)

        await mountWithStore()

        expect(listProps()).toMatchObject({ isError: true, isLoading: false })
        expect(console.error.mock.calls).toEqual([[failure]])
      }
    )

    test.each(['getEpisodeStats', 'getEpisodeRetakeStats'])(
      'shows the error of a production load whose %s Zou refuses',
      async request => {
        await mountWithStore()
        const failure = buildRefusal(502)
        shotsApi[request].mockRejectedValue(failure)

        await switchTo('production-2')

        expect(listProps()).toMatchObject({ isError: true, isLoading: false })
        expect(console.error.mock.calls).toEqual([[failure]])
      }
    )
  })
})
