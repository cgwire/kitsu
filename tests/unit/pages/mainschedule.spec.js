import { flushPromises, shallowMount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'

import en from '@/locales/en'

import MainSchedule from '@/components/pages/MainSchedule.vue'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

// t() returns its key: reading the English text also proves the key exists
const inEnglish = key =>
  key.split('.').reduce((messages, part) => messages?.[part], en)

const Page = { template: '<div />' }
const ScheduleStub = {
  name: 'Schedule',
  props: {
    closuresEditable: Boolean,
    hierarchy: Array,
    milestones: Array,
    hideManDays: Boolean
  },
  emits: ['add-closure', 'edit-closure', 'root-element-expanded'],
  template: '<div />',
  methods: { scrollByPeriod: vi.fn(), scrollToToday() {} }
}

const production = {
  id: 'production-1',
  name: 'Production',
  type: 'Project',
  start_date: '2026-01-01',
  end_date: '2026-06-01'
}

const mountPage = async productions => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/main-schedule', component: Page },
      {
        name: 'schedule',
        path: '/productions/:production_id/schedule',
        component: Page
      },
      {
        name: 'episode-schedule',
        path: '/productions/:production_id/episodes/:episode_id/schedule',
        component: Page
      }
    ]
  })
  await router.push('/main-schedule')
  const store = createStore({
    getters: {
      mainScheduleSearchFilterGroups: () => [],
      mainScheduleSearchQueries: () => [],
      openProductions: () => productions,
      taskTypes: () => [],
      archivedTaskTypes: () => [],
      taskTypeMap: () => new Map()
    },
    actions: { loadAllMilestones: () => [] }
  })
  const wrapper = shallowMount(MainSchedule, {
    global: {
      plugins: [router, store],
      stubs: { PanelLayout: false, Schedule: ScheduleStub }
    }
  })
  await flushPromises()
  const [item] = wrapper.findComponent(ScheduleStub).props('hierarchy')
  return router.resolve(item.route).path
}

describe('MainSchedule page', () => {
  it('opens all the episodes of a TV show, where the selector shows', async () => {
    const path = await mountPage([{ ...production, production_type: 'tvshow' }])
    expect(path).toBe('/productions/production-1/episodes/all/schedule')
  })

  it('opens the schedule of a production without episodes', async () => {
    const path = await mountPage([{ ...production, production_type: 'short' }])
    expect(path).toBe('/productions/production-1/schedule')
  })
})

// in no order: the page sorts them
const taskTypes = [
  { id: 'tt-edit', name: 'Conform', color: '#ff0', for_entity: 'Edit' },
  { id: 'tt-light', name: 'Lighting', color: '#0f0', for_entity: 'Shot' },
  { id: 'tt-anim', name: 'Animation', color: '#f00', for_entity: 'Shot' },
  { id: 'tt-design', name: 'Design', color: '#0ff', for_entity: 'Concept' },
  { id: 'tt-story', name: 'Storyboard', color: '#f0f', for_entity: 'Episode' },
  { id: 'tt-model', name: 'Modeling', color: '#888', for_entity: 'Asset' },
  { id: 'tt-layout', name: 'Layout', color: '#808', for_entity: 'Sequence' },
  {
    id: 'tt-roto',
    name: 'Roto',
    color: '#00f',
    for_entity: 'Shot',
    archived: true
  },
  {
    id: 'tt-block',
    name: 'Blocking',
    color: '#080',
    for_entity: 'Shot',
    archived: true
  },
  {
    id: 'tt-sketch',
    name: 'Sketch',
    color: '#088',
    for_entity: 'Concept',
    archived: true
  }
]

const filteredProductions = [
  { ...production, task_types: ['tt-anim', 'tt-light'] },
  { ...production, id: 'production-2', name: 'Other', task_types: ['tt-anim'] }
]

const filteredScheduleItems = [
  { id: 'item-1', task_type_id: 'tt-anim', start_date: '2026-01-01' },
  { id: 'item-2', task_type_id: 'tt-light', start_date: '2026-02-01' }
]

const savedSearch = {
  id: 'search-1',
  name: 'Animation only',
  search_query: 'zoom=2&hiddenTypes=tt-light'
}

const mountFilteredPage = async (
  path = '/main-schedule',
  {
    productions = filteredProductions,
    scheduleItems = filteredScheduleItems
  } = {}
) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/main-schedule', component: Page },
      {
        name: 'schedule',
        path: '/productions/:production_id/schedule',
        component: Page
      }
    ]
  })
  await router.push(path)
  const store = createStore({
    getters: {
      mainScheduleSearchFilterGroups: () => [],
      mainScheduleSearchQueries: () => [savedSearch],
      openProductions: () => productions,
      taskTypes: () => taskTypes.filter(taskType => !taskType.archived),
      archivedTaskTypes: () => taskTypes.filter(taskType => taskType.archived),
      taskTypeMap: () => new Map(taskTypes.map(t => [t.id, t]))
    },
    actions: {
      loadAllMilestones: () => [
        { id: 'm1', project_id: 'production-1', name: 'Delivery' },
        { id: 'm2', project_id: 'production-2', name: 'Review' },
        { id: 'm3', project_id: 'closed-production', name: 'Old' }
      ],
      loadScheduleItems: () => scheduleItems
    }
  })
  const wrapper = shallowMount(MainSchedule, {
    global: {
      plugins: [router, store],
      stubs: { PanelLayout: false, Schedule: ScheduleStub }
    }
  })
  await flushPromises()
  return wrapper
}

const hierarchyOf = wrapper =>
  wrapper.findComponent(ScheduleStub).props('hierarchy')

describe('MainSchedule filters', () => {
  it('offers the open productions and their task types', async () => {
    const wrapper = await mountFilteredPage()
    const [productionCombo, taskTypeCombo] = wrapper.findAllComponents({
      name: 'ComboboxOptions'
    })
    expect(productionCombo.props('options')).toEqual([
      { label: 'Production', value: 'production-1' },
      { label: 'Other', value: 'production-2' }
    ])
    expect(taskTypeCombo.props('options')).toEqual([
      { label: 'Animation', value: 'tt-anim', group: 'shots.title' },
      { label: 'Lighting', value: 'tt-light', group: 'shots.title' }
    ])
  })

  // Their titles count what they show: "All" or "(2/3)".
  it('names the filters by their labels', async () => {
    const wrapper = await mountFilteredPage()
    const [productionCombo, taskTypeCombo] = wrapper.findAllComponents({
      name: 'ComboboxOptions'
    })

    expect(productionCombo.props('ariaLabel')).toBe('productions.title')
    expect(taskTypeCombo.props('ariaLabel')).toBe('task_types.title')
  })

  const taskTypeComboOf = wrapper =>
    wrapper.findAllComponents({ name: 'ComboboxOptions' })[1]

  const offeredTaskTypeIds = wrapper =>
    taskTypeComboOf(wrapper)
      .props('options')
      .map(option => option.value)

  it('offers the archived task types a production still lists', async () => {
    const wrapper = await mountFilteredPage('/main-schedule', {
      productions: [{ ...production, task_types: ['tt-anim', 'tt-roto'] }]
    })
    expect(offeredTaskTypeIds(wrapper)).toEqual(['tt-anim', 'tt-roto'])
  })

  const mountWithEveryTaskType = () =>
    mountFilteredPage('/main-schedule', {
      productions: [
        { ...production, task_types: ['tt-anim'] },
        { ...production, id: 'production-2', task_types: [] }
      ]
    })

  it('offers every task type once a production lists none, concept ones aside', async () => {
    const wrapper = await mountWithEveryTaskType()
    expect(offeredTaskTypeIds(wrapper).sort()).toEqual([
      'tt-anim',
      'tt-block',
      'tt-edit',
      'tt-layout',
      'tt-light',
      'tt-model',
      'tt-roto',
      'tt-story'
    ])
  })

  it('groups the task types by entity as the Task Types page, archived ones last, by name', async () => {
    const wrapper = await mountWithEveryTaskType()
    expect(
      taskTypeComboOf(wrapper)
        .props('options')
        .map(option => `${option.group}: ${option.label}`)
    ).toEqual([
      'assets.title: Modeling',
      'shots.title: Animation',
      'shots.title: Lighting',
      'sequences.title: Layout',
      'episodes.title: Storyboard',
      'edits.title: Conform',
      'main.archived: Blocking',
      'main.archived: Roto'
    ])
  })

  it('shows only the checked task type, in a production without it', async () => {
    const wrapper = await mountFilteredPage('/main-schedule', {
      productions: [
        { ...production, task_types: ['tt-anim'] },
        { ...production, id: 'production-2', task_types: [] }
      ],
      scheduleItems: [
        { id: 'item-2', task_type_id: 'tt-light', start_date: '2026-02-01' },
        { id: 'item-3', task_type_id: 'tt-roto', start_date: '2026-03-01' }
      ]
    })
    const taskTypeCombo = taskTypeComboOf(wrapper)
    taskTypeCombo
      .props('options')
      .filter(option => option.value !== 'tt-anim')
      .forEach(option =>
        taskTypeCombo.vm.$emit('change', { key: option.value, value: false })
      )
    const schedule = wrapper.findComponent(ScheduleStub)
    schedule.vm.$emit('root-element-expanded', hierarchyOf(wrapper)[1])
    await flushPromises()

    expect(hierarchyOf(wrapper)[1].children).toEqual([])
  })

  it('hides the unchecked productions', async () => {
    const wrapper = await mountFilteredPage()
    const [productionCombo] = wrapper.findAllComponents({
      name: 'ComboboxOptions'
    })
    productionCombo.vm.$emit('change', { key: 'production-2', value: false })
    await flushPromises()
    expect(hierarchyOf(wrapper).map(item => item.id)).toEqual(['production-1'])
  })

  it('says that the filters hide every production', async () => {
    const wrapper = await mountFilteredPage()
    const [productionCombo] = wrapper.findAllComponents({
      name: 'ComboboxOptions'
    })
    const ids = hierarchyOf(wrapper).map(item => item.id)
    ids.forEach(key =>
      productionCombo.vm.$emit('change', { key, value: false })
    )
    await flushPromises()

    expect(wrapper.findComponent(ScheduleStub).exists()).toBe(false)
    expect(
      wrapper.findComponent({ name: 'EmptySection' }).props('text')
    ).toBe('main.no_results')
  })

  it('hides the unchecked task types of the unfolded productions', async () => {
    const wrapper = await mountFilteredPage()
    const schedule = wrapper.findComponent(ScheduleStub)
    schedule.vm.$emit('root-element-expanded', hierarchyOf(wrapper)[0])
    await flushPromises()
    const taskTypeCombo = wrapper.findAllComponents({
      name: 'ComboboxOptions'
    })[1]

    taskTypeCombo.vm.$emit('change', { key: 'tt-anim', value: false })
    await flushPromises()
    expect(hierarchyOf(wrapper)[0].children.map(c => c.id)).toEqual(['item-2'])

    taskTypeCombo.vm.$emit('change', { key: 'tt-anim', value: true })
    await flushPromises()
    expect(hierarchyOf(wrapper)[0].children.map(c => c.id)).toEqual([
      'item-1',
      'item-2'
    ])
  })

  it('shows the milestones of the shown productions', async () => {
    const wrapper = await mountFilteredPage()
    const milestoneNames = () =>
      wrapper
        .findComponent(ScheduleStub)
        .props('milestones')
        .map(milestone => milestone.name)
    expect(milestoneNames()).toEqual(['Production: Delivery', 'Other: Review'])

    const [productionCombo] = wrapper.findAllComponents({
      name: 'ComboboxOptions'
    })
    productionCombo.vm.$emit('change', { key: 'production-2', value: false })
    await flushPromises()
    expect(milestoneNames()).toEqual(['Production: Delivery'])
  })

  it('steps the schedule by the chosen unit', async () => {
    const wrapper = await mountFilteredPage()
    const { scrollByPeriod } = ScheduleStub.methods
    scrollByPeriod.mockClear()

    await wrapper.find('.previous-period').trigger('click')
    wrapper.findComponent({ name: 'Combobox' }).vm.$emit(
      'update:model-value',
      'months'
    )
    await flushPromises()
    await wrapper.find('.next-period').trigger('click')

    expect(scrollByPeriod.mock.calls).toEqual([
      [-1, 'weeks'],
      [1, 'months']
    ])
  })

  it('offers no day step on the week zoom, where it would not move', async () => {
    const wrapper = await mountFilteredPage()
    const unitCombo = () => wrapper.findComponent({ name: 'Combobox' })
    const zoomCombo = wrapper.findComponent({ name: 'ComboboxNumber' })
    unitCombo().vm.$emit('update:model-value', 'days')
    zoomCombo.vm.$emit('update:model-value', 1)
    await flushPromises()

    expect(unitCombo().props('options').map(o => o.value)).toEqual([
      'weeks',
      'months'
    ])
    expect(unitCombo().props('modelValue')).toBe('weeks')
  })

  it('names the arrows after the chosen step', async () => {
    const wrapper = await mountFilteredPage()
    const unitCombo = wrapper.findComponent({ name: 'Combobox' })
    const titles = () =>
      [
        wrapper.find('.previous-period').attributes('title'),
        wrapper.find('.next-period').attributes('title')
      ].map(inEnglish)

    expect(titles()).toEqual(['Previous week', 'Next week'])
    unitCombo.vm.$emit('update:model-value', 'days')
    await flushPromises()
    expect(titles()).toEqual(['Previous day', 'Next day'])
    unitCombo.vm.$emit('update:model-value', 'months')
    await flushPromises()
    expect(titles()).toEqual(['Previous month', 'Next month'])
  })

  it('says what the step selector sets', async () => {
    const wrapper = await mountFilteredPage()

    expect(inEnglish(wrapper.find('.period-unit').attributes('title'))).toBe(
      'Arrow step'
    )
  })

  it('puts the step selector between the arrows, right after Today', async () => {
    const wrapper = await mountFilteredPage()
    const parts = ['previous-period', 'period-unit', 'next-period']

    const stepper = wrapper.find('.period-stepper').element
    expect(
      [...stepper.children].map(child =>
        parts.find(part => child.classList.contains(part))
      )
    ).toEqual(parts)
    expect(inEnglish(stepper.previousElementSibling.getAttribute('text'))).toBe(
      'Today'
    )
  })

  it('words the steps as lengths of time', async () => {
    const wrapper = await mountFilteredPage()
    const { localeKeyPrefix, options } = wrapper
      .findComponent({ name: 'Combobox' })
      .props()

    expect(
      options.map(option => inEnglish(localeKeyPrefix + option.label))
    ).toEqual(['1 day', '1 week', '1 month'])
  })

  it('keeps the filters in the URL, for a reload', async () => {
    const wrapper = await mountFilteredPage()
    const [productionCombo, taskTypeCombo] = wrapper.findAllComponents({
      name: 'ComboboxOptions'
    })
    productionCombo.vm.$emit('change', { key: 'production-2', value: false })
    taskTypeCombo.vm.$emit('change', { key: 'tt-anim', value: false })
    await flushPromises()
    const { query } = wrapper.vm.$route
    expect(query.hiddenProductions).toBe('production-2')
    expect(query.hiddenTypes).toBe('tt-anim')

    const reloaded = await mountFilteredPage(
      '/main-schedule?hiddenProductions=production-2,gone&hiddenTypes=tt-anim'
    )
    const [reloadedProductions, reloadedTypes] = reloaded.findAllComponents({
      name: 'ComboboxOptions'
    })
    expect(hierarchyOf(reloaded).map(item => item.id)).toEqual(['production-1'])
    expect(reloadedProductions.props('modelValue')).toEqual({
      'production-1': true,
      'production-2': false
    })
    expect(reloadedTypes.props('modelValue')).toEqual({
      'tt-anim': false,
      'tt-light': true
    })
  })

  it('keeps hidden on reload a type only a production without settings or an archive brings', async () => {
    const wrapper = await mountFilteredPage(
      '/main-schedule?hiddenTypes=tt-light,tt-roto',
      {
        productions: [
          { ...production, task_types: ['tt-anim', 'tt-roto'] },
          { ...production, id: 'production-2', task_types: [] }
        ]
      }
    )
    const visibility = taskTypeComboOf(wrapper).props('modelValue')
    expect(visibility['tt-anim']).toBe(true)
    expect(visibility['tt-light']).toBe(false)
    expect(visibility['tt-roto']).toBe(false)
  })

  const isFilterRowShown = wrapper =>
    wrapper.findAll('.toolbar-row')[1].element.style.display !== 'none'

  const toggleOf = wrapper => wrapper.findComponent({ name: 'FiltersToggle' })

  // on a phone the dates and the funnel take the first line, the rest of the
  // toolbar unfolds with the filters
  it('folds its toolbar behind the same toggle on a phone', async () => {
    const wrapper = await mountFilteredPage()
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

  it('keeps the filters folded when none is set', async () => {
    const wrapper = await mountFilteredPage()
    expect(isFilterRowShown(wrapper)).toBe(false)
    expect(toggleOf(wrapper).props('count')).toBe(0)
    expect(toggleOf(wrapper).props('resettable')).toBe(false)
  })

  it.each([
    ['/main-schedule?hiddenProductions=production-2', 1],
    ['/main-schedule?hiddenTypes=tt-anim', 1],
    ['/main-schedule?hiddenProductions=production-2&hiddenTypes=tt-anim', 2]
  ])(
    'keeps the filters of a link folded and counts them on its toggle (%s)',
    async (path, count) => {
      const wrapper = await mountFilteredPage(path)
      expect(isFilterRowShown(wrapper)).toBe(false)
      expect(toggleOf(wrapper).props('count')).toBe(count)
    }
  )

  it('unfolds the filters from its toggle', async () => {
    const wrapper = await mountFilteredPage()
    toggleOf(wrapper).vm.$emit('update:modelValue', true)
    await flushPromises()
    expect(isFilterRowShown(wrapper)).toBe(true)
  })

  it('clears its filters and keeps its zoom', async () => {
    const wrapper = await mountFilteredPage(
      '/main-schedule?zoom=2&hiddenProductions=production-2&hiddenTypes=tt-anim'
    )

    toggleOf(wrapper).vm.$emit('reset')
    await flushPromises()

    expect(wrapper.vm.$route.query).toEqual({ zoom: '2' })
    expect(hierarchyOf(wrapper).map(item => item.id)).toEqual([
      'production-1',
      'production-2'
    ])
    expect(taskTypeComboOf(wrapper).props('modelValue')).toEqual({
      'tt-anim': true,
      'tt-light': true
    })
    expect(toggleOf(wrapper).props('resettable')).toBe(false)
  })

  it('lists its saved searches, which hold its whole URL query', async () => {
    const wrapper = await mountFilteredPage()

    expect(
      wrapper.findComponent({ name: 'SearchQueryList' }).props()
    ).toMatchObject({
      groups: [],
      isGroupEnabled: true,
      queries: [savedSearch],
      type: 'mainSchedule',
      withRouteQuery: true
    })
  })

  // A saved search, or the back button, changes the URL query of the page
  // shown.
  it('shows the zoom and the filters of a new URL query', async () => {
    const wrapper = await mountFilteredPage()
    const schedule = wrapper.findComponent(ScheduleStub)
    schedule.vm.$emit('root-element-expanded', hierarchyOf(wrapper)[0])
    await flushPromises()

    await wrapper.vm.$router.push(
      '/main-schedule?zoom=3&hiddenProductions=production-2&hiddenTypes=tt-anim'
    )
    await flushPromises()

    expect(hierarchyOf(wrapper).map(item => item.id)).toEqual(['production-1'])
    expect(hierarchyOf(wrapper)[0].children.map(c => c.id)).toEqual(['item-2'])
    expect(
      wrapper.findComponent({ name: 'ComboboxNumber' }).props('modelValue')
    ).toBe(3)
    expect(wrapper.vm.$route.query).toEqual({
      zoom: '3',
      hiddenProductions: 'production-2',
      hiddenTypes: 'tt-anim'
    })
  })

  it('leaves the query of the next page alone', async () => {
    const wrapper = await mountFilteredPage('/main-schedule?zoom=2')

    await wrapper.vm.$router.push('/productions/production-1/schedule')
    await flushPromises()

    expect(wrapper.vm.$route.fullPath).toBe(
      '/productions/production-1/schedule'
    )
  })

  it('keeps the filters folded when the link hides only gone productions', async () => {
    const wrapper = await mountFilteredPage(
      '/main-schedule?hiddenProductions=gone'
    )
    expect(isFilterRowShown(wrapper)).toBe(false)
  })
})

describe('MainSchedule rows', () => {
  it('hides the man-days, which no field of the page fills', async () => {
    const wrapper = await mountFilteredPage()
    expect(wrapper.findComponent(ScheduleStub).props('hideManDays')).toBe(true)
  })
})

// An admin adds, edits, and deletes the closures of the studio, the public
// holidays among them, from the header and the toolbar.
describe('MainSchedule closures', () => {
  const summer = {
    id: 'closure-1',
    date: '2026-08-03',
    end_date: '2026-08-21',
    description: 'Summer closure'
  }
  const form = {
    date: new Date('2026-08-04T00:00:00.000Z'),
    end_date: new Date('2026-08-04T00:00:00.000Z'),
    description: 'Holiday'
  }

  const mountClosurePage = async ({
    isAdmin = true,
    closureActions = {}
  } = {}) => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [{ path: '/main-schedule', component: Page }]
    })
    await router.push('/main-schedule')
    const actions = {
      deleteClosure: vi.fn(),
      editClosure: vi.fn(),
      newClosure: vi.fn(),
      ...closureActions
    }
    const store = createStore({
      getters: {
        isCurrentUserAdmin: () => isAdmin,
        mainScheduleSearchFilterGroups: () => [],
        mainScheduleSearchQueries: () => [],
        openProductions: () => [
          {
            id: 'production-1',
            name: 'Alpha',
            start_date: '2026-01-01',
            end_date: '2026-12-31'
          }
        ],
        taskTypes: () => [],
        archivedTaskTypes: () => [],
        taskTypeMap: () => new Map()
      },
      actions: { loadAllMilestones: () => [], ...actions }
    })
    const wrapper = shallowMount(MainSchedule, {
      global: {
        plugins: [router, store],
        stubs: { PanelLayout: false, Schedule: ScheduleStub }
      }
    })
    await flushPromises()
    return { actions, wrapper }
  }

  const modalOf = wrapper => wrapper.findComponent({ name: 'EditClosureModal' })
  const addButtonOf = wrapper =>
    wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.classes('add-closure'))
  const scheduleOf = wrapper => wrapper.findComponent(ScheduleStub)

  it('lets an admin edit the closures in the schedule', async () => {
    const { wrapper } = await mountClosurePage()
    expect(scheduleOf(wrapper).props('closuresEditable')).toBe(true)
    expect(addButtonOf(wrapper).props('text')).toBe('closures.add')
    expect(inEnglish('closures.add')).toBe('Add a closure')
  })

  // the filters stay last of the toolbar, and Today first of the right block
  it('puts the add button right before the filters', async () => {
    const { wrapper } = await mountClosurePage()
    const filters = wrapper.findComponent({ name: 'FiltersToggle' }).element

    expect(wrapper.find('.toolbar-row').element.lastElementChild).toBe(filters)
    expect(addButtonOf(wrapper).element.nextElementSibling).toBe(filters)
  })

  it('keeps the closures read only for anyone else', async () => {
    const { wrapper } = await mountClosurePage({ isAdmin: false })
    expect(scheduleOf(wrapper).props('closuresEditable')).toBe(false)
    expect(addButtonOf(wrapper)).toBeUndefined()
  })

  it('keeps the closures read only on a phone', async () => {
    window.matchMedia = query => ({
      matches: query === '(max-width: 768px)',
      addEventListener: () => {},
      removeEventListener: () => {}
    })
    try {
      const { wrapper } = await mountClosurePage()
      expect(addButtonOf(wrapper)).toBeUndefined()
    } finally {
      delete window.matchMedia
    }
  })

  it('adds a closure from the toolbar, on the day of the user', async () => {
    const { actions, wrapper } = await mountClosurePage()
    expect(modalOf(wrapper).props('active')).toBe(false)

    await addButtonOf(wrapper).vm.$emit('click')
    expect(modalOf(wrapper).props('active')).toBe(true)
    expect(modalOf(wrapper).props('closureToEdit')).toEqual({})

    modalOf(wrapper).vm.$emit('confirm', form)
    await flushPromises()
    expect(actions.newClosure).toHaveBeenCalledWith(expect.anything(), form)
    expect(modalOf(wrapper).props('active')).toBe(false)
  })

  it('adds a closure on the day picked in the header', async () => {
    const { wrapper } = await mountClosurePage()

    await scheduleOf(wrapper).vm.$emit('add-closure', '2026-08-04')

    expect(modalOf(wrapper).props('active')).toBe(true)
    expect(modalOf(wrapper).props('closureToEdit')).toEqual({
      date: '2026-08-04'
    })
  })

  it('edits the closure picked in the header', async () => {
    const { actions, wrapper } = await mountClosurePage()

    await scheduleOf(wrapper).vm.$emit('edit-closure', summer)
    expect(modalOf(wrapper).props('closureToEdit')).toEqual(summer)
    expect(modalOf(wrapper).props('deletable')).toBe(true)

    modalOf(wrapper).vm.$emit('confirm', form)
    await flushPromises()
    expect(actions.editClosure).toHaveBeenCalledWith(expect.anything(), {
      ...form,
      id: 'closure-1'
    })
    expect(actions.newClosure).not.toHaveBeenCalled()
    expect(modalOf(wrapper).props('active')).toBe(false)
  })

  it('deletes the closure picked in the header', async () => {
    const { actions, wrapper } = await mountClosurePage()

    await scheduleOf(wrapper).vm.$emit('edit-closure', summer)
    modalOf(wrapper).vm.$emit('delete', summer)
    await flushPromises()

    expect(actions.deleteClosure).toHaveBeenCalledWith(
      expect.anything(),
      summer
    )
    expect(modalOf(wrapper).props('active')).toBe(false)
  })

  it('keeps the modal open on a failed deletion, with its error', async () => {
    const error = new Error('Server error')
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await mountClosurePage({
      closureActions: { deleteClosure: vi.fn().mockRejectedValue(error) }
    })

    await scheduleOf(wrapper).vm.$emit('edit-closure', summer)
    modalOf(wrapper).vm.$emit('delete', summer)
    await flushPromises()

    expect(consoleSpy).toHaveBeenCalledWith(error)
    consoleSpy.mockRestore()
    expect(modalOf(wrapper).props('active')).toBe(true)
    expect(modalOf(wrapper).props('isDeleteError')).toBe(true)
    expect(modalOf(wrapper).props('isError')).toBe(false)
    expect(modalOf(wrapper).props('isLoading')).toBe(false)

    // a new opening starts without the error
    modalOf(wrapper).vm.$emit('cancel')
    await scheduleOf(wrapper).vm.$emit('edit-closure', summer)
    expect(modalOf(wrapper).props('isDeleteError')).toBe(false)
  })

  it('keeps the modal open on a failed save, with its error', async () => {
    const error = new Error('Server error')
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await mountClosurePage({
      closureActions: { newClosure: vi.fn().mockRejectedValue(error) }
    })

    await scheduleOf(wrapper).vm.$emit('add-closure', '2026-08-04')
    modalOf(wrapper).vm.$emit('confirm', form)
    await flushPromises()

    expect(consoleSpy).toHaveBeenCalledWith(error)
    consoleSpy.mockRestore()
    expect(modalOf(wrapper).props('active')).toBe(true)
    expect(modalOf(wrapper).props('isError')).toBe(true)
    expect(modalOf(wrapper).props('isDeleteError')).toBe(false)
  })

  // the answer of a request sent before Cancel leaves a new opening alone
  it('leaves a new opening alone when an older request answers', async () => {
    let resolveSave
    const { wrapper } = await mountClosurePage({
      closureActions: {
        newClosure: () => new Promise(resolve => (resolveSave = resolve))
      }
    })

    await scheduleOf(wrapper).vm.$emit('add-closure', '2026-08-04')
    modalOf(wrapper).vm.$emit('confirm', form)
    await flushPromises()
    expect(modalOf(wrapper).props('isLoading')).toBe(true)
    modalOf(wrapper).vm.$emit('cancel')
    await scheduleOf(wrapper).vm.$emit('edit-closure', summer)
    expect(modalOf(wrapper).props('isLoading')).toBe(false)

    resolveSave()
    await flushPromises()
    expect(modalOf(wrapper).props('active')).toBe(true)
    expect(modalOf(wrapper).props('closureToEdit')).toEqual(summer)
  })
})
