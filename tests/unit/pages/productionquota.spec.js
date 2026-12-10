import { useHead } from '@unhead/vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import moment from 'moment'
import { h, onMounted, reactive, ref } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/composables/tours/intro', () => ({ useIntroTour: vi.fn() }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

// Pre-load the real store to avoid circular-import race from child components.
import '@/lib/auth'

import csv from '@/lib/csv'
import errors from '@/lib/errors'
import personStore from '@/store/modules/people'

import ProductionQuota from '@/components/pages/ProductionQuota.vue'
import PeopleQuotaInfo from '@/components/sides/PeopleQuotaInfo.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import PeriodStepper from '@/components/widgets/PeriodStepper.vue'

import { buildRefusal } from '../fixtures/refusal'
import { recordUnhandledRejections } from '../fixtures/unhandled-rejections'

const shotTaskTypes = [
  { id: 'shot-1', name: 'Layout', for_entity: 'Shot' },
  { id: 'shot-2', name: 'Animation', for_entity: 'Shot' }
]
const currentProduction = { id: 'production-1', name: 'Wing It', team: [] }

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/productions/:production_id/quota/day/:year/:month',
      name: 'quota-day',
      component: ProductionQuota
    },
    {
      path: '/productions/:production_id/quota/day/:year/:month/:day/persons/:person_id',
      name: 'quota-day-person',
      component: ProductionQuota
    },
    {
      path: '/productions/:production_id/episodes/:episode_id/quota/day/:year/:month',
      name: 'episode-quota-day',
      component: ProductionQuota
    },
    {
      path: '/productions/:production_id/quota/week/:year',
      name: 'quota-week',
      component: ProductionQuota
    },
    {
      path: '/productions/:production_id/quota/week/:year/:week/persons/:person_id',
      name: 'quota-week-person',
      component: ProductionQuota
    }
  ]
})

const personWeekPath = week =>
  `/productions/production-1/quota/week/2026/${week}/persons/person-1`

const jane = { id: 'person-1', name: 'Jane Doe', full_name: 'Jane Doe' }

// A quota on the first day of the month the page opens on.
const dayQuota = () => {
  const period = () => ({ frames: {}, entries: {} })
  return {
    day: { frames: { '2026-09-01': 5 }, entries: {} },
    week: period(),
    month: period(),
    year: period()
  }
}

const shotsLoads = store =>
  store.dispatch.mock.calls.filter(
    ([action]) => action === 'getPersonQuotaShots'
  )

const teamLoads = store =>
  store.dispatch.mock.calls.filter(
    ([action]) => action === 'loadProductionTeam'
  )

// The shots loads, answered when and how the test decides.
const holdLoads = () => {
  const loads = []
  const load = ({ week }) =>
    new Promise((resolve, reject) => loads.push({ week, resolve, reject }))
  return { loads, load }
}

// The page writes the text of the URL into the field through its ref.
const searchFieldStub = {
  name: 'SearchField',
  emits: ['change'],
  template: '<div />',
  methods: { setValue: vi.fn() }
}

let wrapper

const mountPage = async (
  query = {},
  {
    getters = {},
    quotas = {},
    stubs = {},
    path = '/productions/production-1/quota/day/2026/9',
    loadPersonShots = () => Promise.resolve([]),
    siblings = [],
    loadTeam = () => Promise.resolve()
  } = {}
) => {
  const store = createStore({
    getters: {
      currentEpisode: () => null,
      currentProduction: () => currentProduction,
      isCurrentUserArtist: () => false,
      isPaperProduction: () => false,
      personMap: () => personStore.cache.personMap,
      productionShotTaskTypes: () => shotTaskTypes,
      quotasSearchFilterGroups: () => [],
      quotasSearchQueries: () => [],
      taskTypeMap: () => new Map(),
      user: () => ({ id: 'user-1' }),
      ...getters
    }
  })
  store.dispatch = vi.fn((action, payload) => {
    if (action === 'getPersonQuotaShots') return loadPersonShots(payload)
    if (action === 'loadProductionTeam') return loadTeam()
    return Promise.resolve(action === 'computeQuota' ? quotas : undefined)
  })
  await router.push({ path, query })
  await router.isReady()
  const page = siblings.length
    ? { render: () => [...siblings, ProductionQuota].map(child => h(child)) }
    : ProductionQuota
  wrapper = shallowMount(page, {
    global: {
      plugins: [store, router],
      stubs: { PanelLayout: false, SearchField: searchFieldStub, ...stubs }
    }
  })
  await flushPromises()
  return { store, wrapper }
}

describe('ProductionQuota', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  // The mounted page keeps a $route watcher that rewrites the query: unmount
  // it so it cannot answer the navigation of the next test.
  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    personStore.cache.personMap.delete(jane.id)
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  // The period goes by month on the days of a month, by year on the weeks
  // or months of a year, from 2018 on.
  describe('period', () => {
    const stepperOf = () => wrapper.findComponent(PeriodStepper)
    const route = () => router.currentRoute.value

    it('shows the month of the days', async () => {
      await mountPage()

      expect(stepperOf().props()).toMatchObject({
        firstYear: 2018,
        id: 'quotas-period',
        label: 'quota.month_label',
        month: 9,
        picker: 'month',
        year: 2026
      })
      expect(stepperOf().classes()).toContain('tablet-keep')
    })

    it('shows the year of the weeks', async () => {
      await mountPage({}, { path: '/productions/production-1/quota/week/2025' })

      expect(stepperOf().props()).toMatchObject({
        label: 'quota.year_label',
        picker: 'year',
        year: 2025
      })
    })

    it('shows the month chosen and keeps its filters', async () => {
      await mountPage({ computeMode: 'done' })

      stepperOf().vm.$emit('change', { year: 2025, month: 12 })
      await flushPromises()

      expect(route().path).toBe('/productions/production-1/quota/day/2025/12')
      expect(route().query.computeMode).toBe('done')
      expect(stepperOf().props()).toMatchObject({ month: 12, year: 2025 })
    })

    it('shows the month chosen in the episode', async () => {
      await mountPage(
        {},
        {
          getters: { currentEpisode: () => ({ id: 'episode-1' }) },
          path: '/productions/production-1/episodes/episode-1/quota/day/2026/9'
        }
      )

      stepperOf().vm.$emit('change', { year: 2025, month: 12 })
      await flushPromises()

      expect(route().path).toBe(
        '/productions/production-1/episodes/episode-1/quota/day/2025/12'
      )
    })

    it('shows the year chosen', async () => {
      await mountPage({}, { path: '/productions/production-1/quota/week/2025' })

      stepperOf().vm.$emit('change', { year: 2024, month: 9 })
      await flushPromises()

      expect(route().path).toBe('/productions/production-1/quota/week/2024')
      expect(stepperOf().props('year')).toBe(2024)
    })
  })

  it('lets the user pick a task type on a first visit', async () => {
    const { wrapper } = await mountPage()

    const combobox = wrapper.findComponent(ComboboxTaskType)
    expect(combobox.exists()).toBe(true)
    expect(combobox.props('modelValue')).toBe('shot-1')
    expect(combobox.props('disabled')).toBe(false)
    expect(wrapper.findComponent(PeopleField).exists()).toBe(false)
  })

  // A link opened with no production open mounts the page before the
  // topbar sets the production.
  it('titles the page without a production', async () => {
    const production = ref(currentProduction)
    useHead.mockClear()
    await mountPage(
      {},
      { getters: { currentProduction: () => production.value } }
    )
    const title = useHead.mock.calls.at(-1)[0].title
    expect(title.value).toBe('Wing It | quota.title - Kitsu')
    production.value = null
    expect(title.value).toBe(' | quota.title - Kitsu')
  })

  describe('panel layout', () => {
    it('lays its tabs above its filters and its list, in two panels', async () => {
      const { wrapper } = await mountPage()
      const filters = wrapper.find('.filters-panel')
      const list = wrapper.find('.list-panel')

      expect(
        wrapper.find('.page-tabs').findComponent({ name: 'RouteTabs' }).exists()
      ).toBe(true)
      expect(filters.findComponent({ name: 'RouteTabs' }).exists()).toBe(false)
      expect(filters.findComponent(ComboboxTaskType).exists()).toBe(true)
      expect(list.findComponent({ name: 'SearchQueryList' }).exists()).toBe(
        true
      )
      expect(list.findComponent({ name: 'Quota' }).exists()).toBe(true)
    })

    // on a phone the task type and the funnel take the first line, the rest
    // unfolds with the filters
    it('folds its filters behind the same toggle on a phone', async () => {
      const { wrapper } = await mountPage()
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      // a tablet folds them too, and keeps the export a phone hides
      expect(panel.classes()).toContain('tablet-fold')
      expect(panel.findAll('.phone-keep')).toHaveLength(1)
      // with the detail level and the period, which a phone folds
      expect(panel.findAll('.tablet-keep')).toHaveLength(2)
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      expect(panel.findComponent(ComboboxTaskType).classes()).toContain(
        'phone-lead'
      )
      expect(panel.classes()).not.toContain('phone-unfolded')

      wrapper
        .findComponent({ name: 'FiltersToggle' })
        .vm.$emit('update:modelValue', true)
      await wrapper.vm.$nextTick()

      expect(panel.classes()).toContain('phone-unfolded')
    })

    it('shows the shots of a person in the side panel', async () => {
      personStore.cache.personMap.set(jane.id, jane)
      const { wrapper } = await mountPage({}, { path: personWeekPath(42) })

      expect(
        wrapper.find('.side-column').findComponent(PeopleQuotaInfo).exists()
      ).toBe(true)
      // a drawer up to landscape tablets: beside the list it broke the
      // header in two lines
      expect(wrapper.find('.quotas').classes()).toEqual(
        expect.arrayContaining(['side-drawer', 'wide-drawer'])
      )
    })
  })

  describe('saved searches', () => {
    const quotaList = wrapper => wrapper.findComponent({ name: 'Quota' })

    it('saves the filters of the URL, by production', async () => {
      const { wrapper } = await mountPage()

      expect(
        wrapper.findComponent({ name: 'SearchQueryList' }).props()
      ).toMatchObject({
        productionId: 'production-1',
        type: 'quotas',
        withRouteQuery: true
      })
    })

    it('writes the searched text in the URL', async () => {
      const { wrapper } = await mountPage()

      await wrapper
        .findComponent({ name: 'SearchField' })
        .vm.$emit('change', 'jane')
      await flushPromises()

      expect(router.currentRoute.value.query.search).toBe('jane')
      expect(quotaList(wrapper).props('searchText')).toBe('jane')
    })

    // A saved search, or the back button, sets a query the page did not
    // write.
    it('follows the filters of the URL', async () => {
      const { wrapper } = await mountPage()

      await router.push({
        query: {
          ...router.currentRoute.value.query,
          countMode: 'seconds',
          department: 'department-1',
          role: 'supervisor',
          search: 'jane'
        }
      })
      await flushPromises()

      expect(quotaList(wrapper).props()).toMatchObject({
        countMode: 'seconds',
        departmentId: 'department-1',
        role: 'supervisor',
        searchText: 'jane'
      })
      expect(searchFieldStub.methods.setValue).toHaveBeenLastCalledWith('jane')
      expect(router.currentRoute.value.query).toMatchObject({
        countMode: 'seconds',
        department: 'department-1',
        role: 'supervisor',
        search: 'jane'
      })
    })

    // The filters show on one tab only: the other one keeps them in its
    // URL, for the way back.
    it('keeps the filters of the URL on the people tab', async () => {
      await mountPage({ department: 'department-1', role: 'supervisor' })

      await router.push({
        query: { ...router.currentRoute.value.query, tab: 'persons' }
      })
      await flushPromises()

      expect(router.currentRoute.value.query).toMatchObject({
        department: 'department-1',
        role: 'supervisor',
        tab: 'persons'
      })
    })
  })

  describe('filters reset', () => {
    const toggle = wrapper => wrapper.findComponent({ name: 'FiltersToggle' })

    it('counts no filter on a first visit', async () => {
      const { wrapper } = await mountPage()

      expect(toggle(wrapper).props()).toMatchObject({
        count: 0,
        resettable: false
      })
    })

    it('counts the filters of the folded row and clears them', async () => {
      const { wrapper } = await mountPage({
        department: 'department-1',
        role: 'supervisor',
        search: 'jane'
      })
      expect(toggle(wrapper).props()).toMatchObject({
        count: 3,
        resettable: true
      })

      await toggle(wrapper).vm.$emit('reset')
      await flushPromises()

      expect(wrapper.findComponent({ name: 'Quota' }).props()).toMatchObject({
        departmentId: '',
        role: 'all',
        searchText: ''
      })
      const { query } = router.currentRoute.value
      expect([query.department, query.role, query.search]).toEqual([
        undefined,
        undefined,
        undefined
      ])
      expect(toggle(wrapper).props('resettable')).toBe(false)
    })
  })

  describe('team load', () => {
    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    it('logs a load Zou refuses', async () => {
      const failure = buildRefusal(502)
      const rejections = await recordUnhandledRejections(() =>
        mountPage({}, { loadTeam: () => Promise.reject(failure) })
      )
      expect(rejections).toEqual([])
      expect(console.error.mock.calls).toEqual([[failure]])
    })

    // The API client reports a failed request: anything else is a bug, which
    // must reach Sentry.
    it('leaves a bug to Sentry', async () => {
      const bug = new TypeError("Cannot read properties of null (reading 'id')")
      const rejections = await recordUnhandledRejections(() =>
        mountPage({}, { loadTeam: () => Promise.reject(bug) })
      )
      expect(rejections).toEqual([bug])
      expect(console.error).not.toHaveBeenCalled()
    })
  })

  it('shows no quota for a production without shot task types', async () => {
    const { wrapper } = await mountPage(
      {},
      {
        getters: { productionShotTaskTypes: () => [] },
        stubs: { Quota: false }
      }
    )

    expect(wrapper.findComponent(ComboboxTaskType).props('modelValue')).toBe('')
    expect(wrapper.find('.empty-quota').exists()).toBe(true)
  })

  // The quotas come from Zou: no part of the page reads the shots.
  it('loads no shot', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const { store } = await mountPage(
      {},
      { getters: { shotMap: () => new Map() }, stubs: { Quota: false } }
    )
    vi.advanceTimersByTime(100)
    await flushPromises()

    expect(store.dispatch).not.toHaveBeenCalledWith('loadShots')
  })

  // On a direct link, the topbar, mounted before the page, replaces the first
  // open production with the one of the route
  it('loads the team once on a direct link', async () => {
    const state = reactive({ production: { ...currentProduction, id: 'other' } })
    const Topbar = {
      name: 'Topbar',
      setup: () => onMounted(() => (state.production = currentProduction)),
      render: () => null
    }
    const { store } = await mountPage(
      {},
      {
        getters: { currentProduction: () => state.production },
        siblings: [Topbar],
        stubs: { ProductionQuota: false, Topbar: false }
      }
    )

    expect(teamLoads(store)).toHaveLength(1)
    expect(wrapper.findComponent(ComboboxTaskType).props('modelValue')).toBe(
      'shot-1'
    )
  })

  it('loads the team again on a production switch', async () => {
    const production = ref(currentProduction)
    const { store } = await mountPage(
      {},
      { getters: { currentProduction: () => production.value } }
    )
    expect(teamLoads(store)).toHaveLength(1)

    await router.push('/productions/production-2/quota/day/2026/9')
    production.value = { ...currentProduction, id: 'production-2' }
    await flushPromises()

    expect(teamLoads(store)).toHaveLength(2)
  })

  // The first open production stands in for a closed one until the topbar has
  // loaded it: moving to that first one leaves the store unchanged
  it('starts when a closed production is left for the first open one', async () => {
    const { store } = await mountPage(
      {},
      { path: '/productions/closed/quota/day/2026/9' }
    )
    expect(teamLoads(store)).toHaveLength(0)

    await router.push('/productions/production-1/quota/day/2026/9')
    await flushPromises()

    expect(teamLoads(store)).toHaveLength(1)
    expect(router.currentRoute.value.query.taskTypeId).toBe('shot-1')
  })

  it('keeps the params of the production left out of the URL of a closed one', async () => {
    await mountPage({ countMode: 'seconds', taskTypeId: 'shot-2' })

    await router.push('/productions/closed/quota/day/2026/9')
    await flushPromises()

    expect(router.currentRoute.value.query).toEqual({})
  })

  it('waits for the production of a user without any open one', async () => {
    const production = ref(null)
    const { store } = await mountPage(
      {},
      { getters: { currentProduction: () => production.value } }
    )
    expect(teamLoads(store)).toHaveLength(0)

    production.value = currentProduction
    await flushPromises()

    expect(teamLoads(store)).toHaveLength(1)
  })

  it('loads no shot on a production or an episode switch', async () => {
    const production = ref(currentProduction)
    const episode = ref(null)
    localStorage.setItem(
      'quota:production-2:params',
      JSON.stringify({ taskTypeId: 'shot-2' })
    )
    const { store } = await mountPage(
      {},
      {
        getters: {
          currentEpisode: () => episode.value,
          currentProduction: () => production.value
        }
      }
    )

    // The production list of the topbar opens the page without its query.
    await router.push('/productions/production-2/quota/day/2026/9')
    production.value = { ...currentProduction, id: 'production-2' }
    await flushPromises()
    episode.value = { id: 'episode-1' }
    await flushPromises()

    expect(store.dispatch).not.toHaveBeenCalledWith('loadShots')
    expect(router.currentRoute.value.query.taskTypeId).toBe('shot-2')
  })

  // The page rewrites the query of a cell link: one click changed the
  // route twice.
  it('loads the shots of a clicked quota once', async () => {
    personStore.cache.personMap.set(jane.id, jane)
    const { store, wrapper } = await mountPage(
      {},
      {
        quotas: { [jane.id]: dayQuota(), total: dayQuota() },
        stubs: { Quota: false, RouterLink: false }
      }
    )

    await wrapper.find('a.quota-button').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('quota-day-person')
    expect(shotsLoads(store)).toHaveLength(1)
  })

  it('loads the shots of a clicked task type of a person once', async () => {
    personStore.cache.personMap.set(jane.id, jane)
    const { store, wrapper } = await mountPage(
      { tab: 'persons', personId: jane.id },
      {
        getters: {
          taskTypeMap: () => new Map([['shot-1', shotTaskTypes[0]]])
        },
        quotas: { 'shot-1': dayQuota(), total: dayQuota() },
        stubs: { Quota: false, RouterLink: false }
      }
    )

    await wrapper.find('a.quota-button').trigger('click')
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('quota-day-person')
    expect(shotsLoads(store)).toHaveLength(1)
    expect(shotsLoads(store)[0][1].taskTypeId).toBe('shot-1')
  })

  // The page reads the quotas computed by the list through its template ref.
  it('exports the quotas computed by the list', async () => {
    const period = { frames: {}, entries: {} }
    const quota = { day: period, week: period, month: period, year: period }
    const quotas = { 'person-1': quota, total: quota }
    const person = { id: 'person-1', name: 'Jane Doe', full_name: 'Jane Doe' }
    personStore.cache.personMap.set(person.id, person)
    const generateQuotas = vi
      .spyOn(csv, 'generateQuotas')
      .mockImplementation(() => {})

    const { wrapper } = await mountPage({}, { quotas, stubs: { Quota: false } })
    await wrapper
      .findAll('button-simple-stub')
      .find(button => button.attributes('icon') === 'download')
      .trigger('click')

    expect(generateQuotas).toHaveBeenCalledTimes(1)
    const [, exportedQuotas, people, countMode] = generateQuotas.mock.calls[0]
    expect(exportedQuotas).toEqual(quotas)
    expect(people).toEqual([person])
    expect(countMode).toBe('frames')
    expect(generateQuotas.mock.calls[0].at(-1)).toBe('Person')
    personStore.cache.personMap.delete(person.id)
    generateQuotas.mockRestore()
  })

  it('exports the quotas of a person by task type', async () => {
    const production = {
      ...currentProduction,
      task_types_priority: { 'shot-1': 1, 'shot-2': 2 }
    }
    personStore.cache.personMap.set(jane.id, jane)
    const quotas = {
      'shot-2': dayQuota(),
      'shot-1': dayQuota(),
      total: dayQuota()
    }
    const buildCsvFile = vi
      .spyOn(csv, 'buildCsvFile')
      .mockImplementation(() => {})

    const { wrapper } = await mountPage(
      { tab: 'persons', personId: jane.id },
      {
        quotas,
        getters: {
          currentProduction: () => production,
          taskTypeMap: () => new Map(shotTaskTypes.map(type => [type.id, type]))
        },
        stubs: { Quota: false }
      }
    )
    await wrapper
      .findAll('button-simple-stub')
      .find(button => button.attributes('icon') === 'download')
      .trigger('click')

    const [, lines] = buildCsvFile.mock.calls[0]
    expect(lines.map(line => line.slice(0, 3))).toEqual([
      ['Task Type', '2026-09-01', '2026-09-02'],
      ['Layout', 5, '-'],
      ['Animation', 5, '-']
    ])
  })

  // A failed load left the panel closed, or loading for good when it was
  // already open.
  it('shows a failed load of the shots of a person in the panel', async () => {
    const failure = new Error('Internal server error')
    errors.markRequestFailure(failure)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})

    const { wrapper } = await mountPage(
      {},
      {
        path: personWeekPath(42),
        loadPersonShots: () => Promise.reject(failure)
      }
    )

    const panel = wrapper.findComponent(PeopleQuotaInfo)
    expect(panel.exists()).toBe(true)
    expect(panel.props('isLoading')).toBe(false)
    expect(panel.props('isLoadingError')).toBe(true)
    expect(consoleError).toHaveBeenCalledWith(failure)
  })

  // A filter that leaves the request as it was, like the count unit, still
  // tries a failed load again.
  it('loads the shots of a person again after a failed load', async () => {
    const failure = new Error('Internal server error')
    errors.markRequestFailure(failure)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const shots = [{ id: 'shot-a', weight: 1 }]
    const { loads, load } = holdLoads()
    const { wrapper } = await mountPage(
      {},
      { path: personWeekPath(42), loadPersonShots: load }
    )
    loads[0].reject(failure)
    await flushPromises()
    expect(consoleError).toHaveBeenCalledWith(failure)

    wrapper
      .findAllComponents(Combobox)
      .find(combobox => combobox.props('label') === 'quota.count_label')
      .vm.$emit('update:model-value', 'seconds')
    await flushPromises()
    loads[1]?.resolve(shots)
    await flushPromises()

    const panel = wrapper.findComponent(PeopleQuotaInfo)
    expect(loads).toHaveLength(2)
    expect(panel.props('isLoadingError')).toBe(false)
    expect(panel.props('shots')).toEqual(shots)
  })

  // The list shows its shots above the error: those of the week left must
  // not stay listed under the week that failed.
  it('drops the shots of the previous period when a load fails', async () => {
    const failure = new Error('Internal server error')
    errors.markRequestFailure(failure)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let loadShots = () => Promise.resolve([{ id: 'shot-a', weight: 1 }])
    const { wrapper } = await mountPage(
      {},
      { path: personWeekPath(41), loadPersonShots: () => loadShots() }
    )

    loadShots = () => Promise.reject(failure)
    await router.push(personWeekPath(42))
    await flushPromises()

    const panel = wrapper.findComponent(PeopleQuotaInfo)
    expect(panel.props('isLoadingError')).toBe(true)
    expect(panel.props('shots')).toEqual([])
  })

  // A click on a cell loads twice, and the user can move on before an
  // answer: a late answer must not overwrite the panel of the latest load.
  it('keeps the answer of the latest load only', async () => {
    const failure = new Error('Internal server error')
    errors.markRequestFailure(failure)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const shots = [{ id: 'shot-43', weight: 1 }]
    const { loads, load } = holdLoads()
    const { wrapper } = await mountPage(
      {},
      { path: personWeekPath(42), loadPersonShots: load }
    )
    await router.push(personWeekPath(43))
    await flushPromises()

    loads
      .filter(({ week }) => week === '43')
      .forEach(({ resolve }) => resolve(shots))
    await flushPromises()
    loads
      .filter(({ week }) => week === '42')
      .forEach(({ reject }) => reject(failure))
    await flushPromises()

    const panel = wrapper.findComponent(PeopleQuotaInfo)
    expect(panel.props('isLoading')).toBe(false)
    expect(panel.props('isLoadingError')).toBe(false)
    expect(panel.props('shots')).toEqual(shots)
  })

  it('lists the shots of the latest week when the week left answers last', async () => {
    const shots = [{ id: 'shot-43', weight: 1 }]
    const { loads, load } = holdLoads()
    const { wrapper } = await mountPage(
      {},
      { path: personWeekPath(42), loadPersonShots: load }
    )
    await router.push(personWeekPath(43))
    await flushPromises()

    loads
      .filter(({ week }) => week === '43')
      .forEach(({ resolve }) => resolve(shots))
    await flushPromises()
    loads
      .filter(({ week }) => week === '42')
      .forEach(({ resolve }) => resolve([{ id: 'shot-42', weight: 1 }]))
    await flushPromises()

    expect(wrapper.findComponent(PeopleQuotaInfo).props('shots')).toEqual(shots)
  })

  it('keeps the panel closed when a load ends after it was closed', async () => {
    const failure = new Error('Internal server error')
    errors.markRequestFailure(failure)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { loads, load } = holdLoads()
    const { wrapper } = await mountPage(
      {},
      { path: personWeekPath(42), loadPersonShots: load }
    )
    await router.push('/productions/production-1/quota/week/2026')
    await flushPromises()

    loads.forEach(({ reject }) => reject(failure))
    await flushPromises()

    expect(wrapper.findComponent(PeopleQuotaInfo).exists()).toBe(false)
  })

  // The quotas count ISO weeks. The week of the English locale starts on
  // Sunday and holds 1 January: on Monday 28 December 2026 it gave 1.
  it('opens on the ISO week of today', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 28, 12) })
    expect(moment.locale()).toBe('en')
    personStore.cache.personMap.set(jane.id, jane)

    const { wrapper } = await mountPage(
      {},
      { path: '/productions/production-1/quota/day/2026/12/28/persons/person-1' }
    )

    expect(wrapper.findComponent(PeopleQuotaInfo).props('week')).toBe(53)
  })
})
