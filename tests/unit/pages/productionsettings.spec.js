import { flushPromises, shallowMount } from '@vue/test-utils'
import { computed, h, onMounted, watch } from 'vue'
import {
  createMemoryHistory,
  createRouter,
  createWebHashHistory,
  RouterView,
  useRoute
} from 'vue-router'
import { createStore } from 'vuex'
import { describe, expect, it, vi } from 'vitest'

import {
  dropBefore,
  isArmed,
  pressOn,
  recordListenerErrors,
  release,
  startDrag
} from '../fixtures/sortable'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

import AssetTypeSettings from '@/components/pages/production/AssetTypeSettings.vue'
import ProductionSettings from '@/components/pages/ProductionSettings.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'

const allAssetTypes = [
  { id: 'at-1', name: 'Character' },
  { id: 'at-2', name: 'Prop' },
  { id: 'at-3', name: 'Set' }
]
const archivedAssetTypes = [{ id: 'at-4', name: 'Matte', archived: true }]

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/productions/:production_id/settings',
      name: 'production-settings',
      component: { template: '<div />' }
    }
  ]
})

const SETTINGS_PATH = '/productions/prod-1/settings'

const mountWithAssetTypes = async (assetTypeIds, path = SETTINGS_PATH) => {
  const store = createStore({
    getters: {
      archivedAssetTypes: () => archivedAssetTypes,
      assetTypes: () => allAssetTypes,
      currentProduction: () => ({
        id: 'prod-1',
        name: 'Test',
        asset_types: assetTypeIds,
        task_statuses: []
      }),
      isCurrentUserProductionManager: () => true,
      productionAssetTaskTypes: () => [],
      productionTaskStatuses: () => [],
      taskStatus: () => [],
      // Mirrors the real getter: an empty asset_types means "all".
      productionAssetTypes: () =>
        assetTypeIds.length
          ? allAssetTypes.filter(at => assetTypeIds.includes(at.id))
          : allAssetTypes
    }
  })
  store.dispatch = vi.fn()
  await router.push(path)
  await router.isReady()
  return shallowMount(ProductionSettings, {
    global: {
      plugins: [store, router],
      // The menu and the tabs render through the layout
      stubs: { SettingsLayout: false }
    }
  })
}

describe('ProductionSettings — asset types tab', () => {
  // Regression: the tab must edit the production's explicit restriction set.
  // Feeding it productionAssetTypes (empty => every asset type) made the last
  // removal repaint the whole list and blocked removing asset types.
  it('passes an empty list when the production restricts no asset type', async () => {
    const wrapper = await mountWithAssetTypes([])
    expect(wrapper.findComponent(AssetTypeSettings).props('assetTypes')).toEqual(
      []
    )
  })

  it('explains the tab under its title, as the other tabs', async () => {
    const wrapper = await mountWithAssetTypes([], `${SETTINGS_PATH}?tab=assetTypes`)
    const section = wrapper.findComponent(AssetTypeSettings).element.parentElement

    expect(section.querySelector('.explanation').textContent.trim()).toBe(
      'asset_types.production_description'
    )
  })

  it('passes only the explicit asset types, not every one', async () => {
    const wrapper = await mountWithAssetTypes(['at-2'])
    expect(
      wrapper.findComponent(AssetTypeSettings).props('assetTypes')
    ).toEqual([{ id: 'at-2', name: 'Prop' }])
  })

  // The studio keeps an archived type as long as a production uses it: this
  // is where to remove it from the production.
  it('passes the archived asset types it uses, for the user to remove', async () => {
    const wrapper = await mountWithAssetTypes(['at-4', 'at-2', 'at-1'])
    const settings = wrapper.findComponent(AssetTypeSettings)

    expect(settings.props('assetTypes').map(({ name }) => name)).toEqual([
      'Character',
      'Matte',
      'Prop'
    ])
    expect(settings.props('allAssetTypes')).toEqual(allAssetTypes)
  })

  it('imports the asset types in the production on screen', async () => {
    const wrapper = await mountWithAssetTypes(['at-2'])
    const done = vi.fn()

    wrapper
      .findComponent(AssetTypeSettings)
      .vm.$emit('import-items', { ids: ['at-1', 'at-3'], done })
    await flushPromises()

    expect(wrapper.vm.$store.dispatch).toHaveBeenCalledExactlyOnceWith(
      'addSettingsToProduction',
      {
        production: expect.objectContaining({ id: 'prod-1' }),
        assetTypeIds: ['at-1', 'at-3']
      }
    )
    expect(done).toHaveBeenCalledTimes(1)
  })
})

describe('ProductionSettings — tab widths', () => {
  it('lets the board and automation tabs fill the page', async () => {
    const wrapper = await mountWithAssetTypes([])

    expect(
      wrapper.findAll('.tab.is-full h2.subtitle').map(title => title.text())
    ).toEqual(['board.settings.title', 'status_automations.title'])
  })
})

describe('ProductionSettings — tab from the URL', () => {
  // The menu rows follow menuGroups: parameters, brief, clients, ...
  const activeTab = wrapper =>
    wrapper.findAll('.settings-menu li').findIndex(row => row.classes('is-active'))

  it('opens the tab of the query on mount', async () => {
    const wrapper = await mountWithAssetTypes([], `${SETTINGS_PATH}?tab=clients`)
    expect(activeTab(wrapper)).toBe(2)
  })

  it('ignores an unknown tab', async () => {
    const wrapper = await mountWithAssetTypes([], `${SETTINGS_PATH}?tab=foo`)
    expect(activeTab(wrapper)).toBe(0)
  })
})

describe('ProductionSettings — access', () => {
  // The tree of the app: the top bar, rendered before the page, sets the
  // production of the route in the store, which holds the first open one
  // until then.
  const mountApp = async (path, { managedIds, loading, isVendor }) => {
    const mountedFor = []
    const askedFor = []
    const store = createStore({
      state: { managedIds, productionId: 'first' },
      getters: {
        archivedAssetTypes: () => [],
        assetTypes: () => [],
        currentProduction: ({ productionId: id }) => ({ id, name: id }),
        isCurrentUserProductionManager: ({ managedIds, productionId }) =>
          managedIds.includes(productionId),
        isCurrentUserVendor: () => isVendor,
        productionAssetTaskTypes: () => [],
        productionTaskStatuses: () => [],
        taskStatus: () => []
      },
      mutations: {
        setManagedIds: (state, ids) => {
          state.managedIds = ids
        },
        setProduction: (state, id) => {
          state.productionId = id
        }
      }
    })
    const Topbar = {
      name: 'Topbar',
      setup() {
        const route = useRoute()
        const setProduction = async () => {
          if (loading) await loading
          const id = route.params.production_id
          if (id) store.commit('setProduction', id)
        }
        onMounted(setProduction)
        watch(route, setProduction)
        return () => null
      }
    }
    const Main = {
      name: 'Main',
      render: () => [h(Topbar), h(RouterView)]
    }
    // The tab asks for the preview account of the production when it mounts
    // and when the production changes. Zou refuses it to the other roles.
    const ProductionClients = {
      setup() {
        const productionId = computed(() => store.getters.currentProduction.id)
        const ask = () => askedFor.push(productionId.value)
        onMounted(() => {
          mountedFor.push(productionId.value)
          ask()
        })
        watch(productionId, ask)
        return () => null
      }
    }
    const appRouter = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: '/',
          component: Main,
          children: [
            {
              path: 'productions/:production_id/settings',
              name: 'production-settings',
              component: ProductionSettings
            },
            {
              path: 'productions/:production_id/brief',
              name: 'brief',
              component: { name: 'Brief', template: '<div />' }
            },
            {
              path: 'productions/:production_id/assets',
              name: 'assets',
              component: { name: 'Assets', template: '<div />' }
            }
          ]
        }
      ]
    })
    await appRouter.push(path)
    const wrapper = shallowMount(RouterView, {
      global: {
        plugins: [store, appRouter],
        stubs: {
          Assets: false,
          Brief: false,
          Main: false,
          ProductionClients,
          ProductionSettings: false,
          RouterView: false,
          SettingsLayout: false,
          Topbar: false
        }
      }
    })
    await flushPromises()
    return {
      askedFor,
      mountedFor,
      hasTabs: () => wrapper.find('.tab').exists(),
      path: () => appRouter.currentRoute.value.path,
      router: appRouter,
      store
    }
  }

  it.each([
    { id: 'first', managedIds: [] },
    { id: 'link', managedIds: [] },
    { id: 'link', managedIds: ['first'] }
  ])(
    'sends to the brief of $id a user who manages $managedIds',
    async ({ id, managedIds }) => {
      const { askedFor, path } = await mountApp(
        `/productions/${id}/settings`,
        { managedIds }
      )

      expect(askedFor).toEqual([])
      expect(path()).toBe(`/productions/${id}/brief`)
    }
  )

  // Their section menu has no brief.
  it('sends a vendor to the assets', async () => {
    const { askedFor, path } = await mountApp('/productions/link/settings', {
      isVendor: true,
      managedIds: []
    })

    expect(askedFor).toEqual([])
    expect(path()).toBe('/productions/link/assets')
  })

  it('opens the brief when the user stops managing the production', async () => {
    const { path, store } = await mountApp('/productions/first/settings', {
      managedIds: ['first']
    })

    store.commit('setManagedIds', [])
    await flushPromises()

    expect(path()).toBe('/productions/first/brief')
  })

  it('opens the link of a user who manages its production only', async () => {
    const { mountedFor, hasTabs, path } = await mountApp(
      '/productions/link/settings',
      { managedIds: ['link'] }
    )

    expect(mountedFor).toEqual(['link'])
    expect(hasTabs()).toBe(true)
    expect(path()).toBe('/productions/link/settings')
  })

  it('waits for a closed production, which the top bar loads first', async () => {
    let endLoad
    const loading = new Promise(resolve => {
      endLoad = resolve
    })
    const { mountedFor, hasTabs, path } = await mountApp(
      '/productions/link/settings',
      { managedIds: ['link'], loading }
    )
    expect(hasTabs()).toBe(false)
    expect(path()).toBe('/productions/link/settings')

    endLoad()
    await flushPromises()

    expect(mountedFor).toEqual(['link'])
    expect(hasTabs()).toBe(true)
    expect(path()).toBe('/productions/link/settings')
  })

  // The page stays mounted when the top bar switches the production.
  it('keeps its tabs mounted between two productions the user manages', async () => {
    const { mountedFor, router } = await mountApp(
      '/productions/first/settings',
      { managedIds: ['first', 'next'] }
    )

    await router.push('/productions/next/settings')
    await flushPromises()

    expect(mountedFor).toEqual(['first'])
  })

  it('opens the brief of a production the user does not manage, and Back returns', async () => {
    const { askedFor, hasTabs, path, router } = await mountApp(
      '/productions/first/settings',
      { managedIds: ['first'] }
    )

    await router.push('/productions/next/settings')
    await flushPromises()
    expect(askedFor).toEqual(['first'])
    expect(path()).toBe('/productions/next/brief')

    router.back()
    await flushPromises()
    expect(path()).toBe('/productions/first/settings')
    expect(hasTabs()).toBe(true)
  })
})

const taskStatuses = ['Todo', 'WIP', 'WFA', 'Retake', 'Done'].map(
  (name, index) => ({ id: name.toLowerCase(), name, priority: index + 1 })
)

// Mounts the real vuedraggable, so that SortableJS handles the rows.
const mountWithTaskStatuses = async (taskStatusIds, { errorHandler } = {}) => {
  const store = createStore({
    state: { taskStatusIds },
    getters: {
      productionAssetTaskTypes: () => [],
      archivedAssetTypes: () => [],
      assetTypes: () => [],
      currentProduction: state => ({
        id: 'prod-1',
        name: 'Test',
        asset_types: [],
        task_statuses: state.taskStatusIds
      }),
      isCurrentUserProductionManager: () => true,
      productionAssetTypes: () => [],
      productionTaskStatuses: state =>
        taskStatuses.filter(status => state.taskStatusIds.includes(status.id)),
      taskStatus: () => taskStatuses
    },
    mutations: {
      // In place, as the real one.
      addTaskStatusId: (state, id) => {
        state.taskStatusIds.push(id)
      },
      setTaskStatusIds: (state, ids) => {
        state.taskStatusIds = ids
      }
    }
  })
  store.dispatch = vi.fn()
  await router.push(SETTINGS_PATH)
  await router.isReady()
  const wrapper = shallowMount(ProductionSettings, {
    global: {
      config: { errorHandler },
      plugins: [store, router],
      stubs: { draggable: false, SettingsLayout: false }
    }
  })
  return { store, wrapper }
}

describe('ProductionSettings task status tab', () => {
  // Regression: the status to add was chosen once, when the page opened. On
  // another production, the Add button sent one that was not on offer.
  it('selects a status the production can add, and keeps the one picked', async () => {
    const { store, wrapper } = await mountWithTaskStatuses(['todo'])
    const combobox = wrapper.findComponent(ComboboxStatus)
    const add = async () => {
      store.dispatch.mockClear()
      await wrapper.find('.add-task-status button').trigger('click')
      return store.dispatch.mock.calls[0]
    }
    expect(combobox.props('modelValue')).toBe('wip')

    store.commit('setTaskStatusIds', ['todo', 'wip', 'wfa'])
    await flushPromises()
    expect(combobox.props('modelValue')).toBe('retake')
    expect(await add()).toEqual(['addTaskStatusToProduction', 'retake'])

    combobox.vm.$emit('update:modelValue', 'done')
    store.commit('setTaskStatusIds', ['todo'])
    await flushPromises()
    expect(combobox.props('modelValue')).toBe('done')
  })

  // The store adds the status before Zou answers, and the next one is then
  // selected: the second click of a double click would add it too.
  it('adds one status on a double click on Add', async () => {
    const { store, wrapper } = await mountWithTaskStatuses(['todo'])
    const button = wrapper.find('.add-task-status button')
    const selected = () =>
      wrapper.findComponent(ComboboxStatus).props('modelValue')
    let endAddition
    store.dispatch.mockImplementation((action, id) => {
      if (action !== 'addTaskStatusToProduction') return Promise.resolve()
      store.commit('addTaskStatusId', id)
      return new Promise(resolve => {
        endAddition = resolve
      })
    })

    await button.trigger('click')
    expect(selected()).toBe('wfa')
    await button.trigger('click')
    endAddition()
    await flushPromises()

    expect(store.dispatch.mock.calls).toEqual([
      ['addTaskStatusToProduction', 'wip'],
      ['loadContext']
    ])
  })

  it('lets the user add again after a failure', async () => {
    const errorHandler = vi.fn()
    const { store, wrapper } = await mountWithTaskStatuses(['todo'], {
      errorHandler
    })
    const error = new Error('Bad Gateway')
    store.dispatch.mockRejectedValue(error)
    const button = wrapper.find('.add-task-status button')

    await button.trigger('click')
    await flushPromises()
    await button.trigger('click')
    await flushPromises()

    expect(errorHandler.mock.calls.map(([err]) => err)).toEqual([error, error])
  })

  // Regression: quick removals made a reload put a removed status back while
  // the next Remove button was held. On the release, Sortable reported the
  // shifted row as moved, vuedraggable threw, and no drag worked afterwards.
  it('keeps the rows draggable when they shift under a held Remove button', async () => {
    const { store, wrapper } = await mountWithTaskStatuses([
      'todo',
      'wip',
      'retake',
      'done'
    ])
    const rows = () => wrapper.findAll('tr.task-status')
    const names = () => rows().map(row => row.findAll('td')[1].text())

    const errors = await recordListenerErrors(async () => {
      pressOn(rows()[2].find('button').element)
      store.commit('setTaskStatusIds', ['todo', 'wip', 'wfa', 'retake', 'done'])
      await flushPromises()
      expect(names()).toEqual(['Todo', 'WIP', 'WFA', 'Retake', 'Done'])
      release()
    })

    expect(errors).toEqual([])
    expect(names()).toEqual(['Todo', 'WIP', 'WFA', 'Retake', 'Done'])
    pressOn(rows()[0].find('td.grab').element)
    expect(isArmed(rows()[0])).toBe(true)
    release()
  })

  it('keeps the rows draggable when they shift under a pressed row', async () => {
    const { store, wrapper } = await mountWithTaskStatuses([
      'todo',
      'wip',
      'retake',
      'done'
    ])
    const rows = () => wrapper.findAll('tr.task-status')
    const names = () => rows().map(row => row.findAll('td')[1].text())

    const errors = await recordListenerErrors(async () => {
      pressOn(rows()[2].findAll('td')[1].element)
      store.commit('setTaskStatusIds', ['todo', 'wip', 'wfa', 'retake', 'done'])
      await flushPromises()
      release()
      await flushPromises()
    })

    expect(errors).toEqual([])
    expect(names()).toEqual(['Todo', 'WIP', 'WFA', 'Retake', 'Done'])
    pressOn(rows()[0].find('td.grab').element)
    expect(isArmed(rows()[0])).toBe(true)
    release()
  })

  // Regression: the row before which vuedraggable puts the dragged row back
  // was gone, and the drop threw.
  it('saves the dropped order when a reload removes a status during the drag', async () => {
    const { store, wrapper } = await mountWithTaskStatuses([
      'todo',
      'wip',
      'retake',
      'done'
    ])
    const rows = () => wrapper.findAll('tr.task-status')
    const names = () => rows().map(row => row.findAll('td')[1].text())
    const [first, , , last] = rows().map(row => row.element)

    const errors = await recordListenerErrors(async () => {
      await startDrag(last.querySelector('td.grab'))
      store.commit('setTaskStatusIds', ['todo', 'retake', 'done'])
      await flushPromises()
      dropBefore(last, first)
      await flushPromises()
    })

    expect(errors).toEqual([])
    expect(names()).toEqual(['Done', 'Todo', 'WIP', 'Retake'])
    expect(store.dispatch).toHaveBeenCalledWith('reorderTaskStatusLinks', {
      projectId: 'prod-1',
      taskStatusIds: ['done', 'todo', 'wip', 'retake']
    })

    // The reload that follows the save.
    store.commit('setTaskStatusIds', ['todo', 'retake'])
    await flushPromises()
    expect(names()).toEqual(['Todo', 'Retake'])
  })

  // Regression: a failed save brings no reload, so the list kept what it
  // showed during the drag, a status removed meanwhile included.
  it('rebuilds the list from the production when the save fails', async () => {
    const errorHandler = vi.fn()
    const { store, wrapper } = await mountWithTaskStatuses(
      ['todo', 'wip', 'retake', 'done'],
      { errorHandler }
    )
    const error = new Error('Bad Gateway')
    store.dispatch.mockImplementation(async action => {
      if (action === 'reorderTaskStatusLinks') throw error
    })
    const rows = () => wrapper.findAll('tr.task-status')
    const names = () => rows().map(row => row.findAll('td')[1].text())
    const [first, , , last] = rows().map(row => row.element)

    await startDrag(last.querySelector('td.grab'))
    store.commit('setTaskStatusIds', ['todo', 'retake', 'done'])
    await flushPromises()
    dropBefore(last, first)
    await flushPromises()

    expect(errorHandler.mock.calls[0][0]).toBe(error)
    expect(names()).toEqual(['Todo', 'Retake', 'Done'])
  })

  it('keeps the saved order when the reload after the save fails', async () => {
    const errorHandler = vi.fn()
    const { store, wrapper } = await mountWithTaskStatuses(
      ['todo', 'wip', 'retake', 'done'],
      { errorHandler }
    )
    const error = new Error('Bad Gateway')
    store.dispatch.mockImplementation(async action => {
      if (action === 'loadContext') throw error
    })
    const rows = () => wrapper.findAll('tr.task-status')
    const names = () => rows().map(row => row.findAll('td')[1].text())
    const [first, , , last] = rows().map(row => row.element)

    await startDrag(last.querySelector('td.grab'))
    dropBefore(last, first)
    await flushPromises()

    expect(errorHandler.mock.calls[0][0]).toBe(error)
    expect(names()).toEqual(['Done', 'Todo', 'WIP', 'Retake'])
  })
})
