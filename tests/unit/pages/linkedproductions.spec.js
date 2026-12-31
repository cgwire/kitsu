import { flushPromises } from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import AssetTypeList from '@/components/lists/AssetTypeList.vue'
import BackgroundList from '@/components/lists/BackgroundList.vue'
import TaskStatusList from '@/components/lists/TaskStatusList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import AssetTypes from '@/components/pages/AssetTypes.vue'
import Backgrounds from '@/components/pages/Backgrounds.vue'
import TaskStatus from '@/components/pages/TaskStatus.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'

import { shallowMountWithI18n } from '../fixtures/i18n'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [{ path: '/:path(.*)*', component: { template: '<div />' } }]
})

const used = { id: 'used', name: 'Main', priority: 1 }
const unused = { id: 'unused', name: 'Spare', priority: 2 }

const pages = [
  {
    name: 'AssetTypes',
    component: AssetTypes,
    list: AssetTypeList,
    field: 'asset_types',
    tab: 'assetTypes',
    getters: {
      archivedAssetTypes: () => [],
      assetTypes: () => [used, unused],
      taskTypeMap: () => new Map()
    },
    nbUnrestricted: 1
  },
  {
    name: 'Backgrounds',
    component: Backgrounds,
    list: BackgroundList,
    field: 'preview_background_files',
    tab: 'backgrounds',
    getters: {
      archivedBackgrounds: () => [],
      backgrounds: () => [used, unused]
    },
    nbUnrestricted: 0
  },
  {
    name: 'TaskStatus',
    component: TaskStatus,
    list: TaskStatusList,
    field: 'task_statuses',
    tab: 'taskStatus',
    getters: {
      archivedTaskStatus: () => [],
      taskStatus: () => [used, unused]
    },
    nbUnrestricted: 1
  }
]

describe.each(pages)(
  'pages/$name, productions of a row',
  ({ component, list, field, tab, getters, nbUnrestricted }) => {
    const production = (id, name, ids, status = 'Open') => ({
      id,
      name,
      project_status_name: status,
      [field]: ids
    })
    const alpha = production('p1', 'Alpha', ['used'])
    const oldShow = production('p2', 'Old show', ['used'], 'Closed')
    const free = production('p3', 'Free', [])
    const feature = { id: 't1', name: 'Feature', [field]: ['used'] }

    // Each load takes the next answer of its list, then the last one.
    const mountPage = async (productions, templates = [[]]) => {
      const answers = {
        loadProductionLinks: productions,
        loadProjectTemplates: templates
      }
      const store = createStore({ getters })
      store.dispatch = vi.fn(async action => {
        const list = answers[action]
        return list?.length > 1 ? list.shift() : list?.[0]
      })
      await router.push('/settings')
      await router.isReady()
      const wrapper = shallowMountWithI18n(component, {
        global: {
          plugins: [store, router],
          stubs: { DeleteModal: false, PanelLayout: false }
        }
      })
      await flushPromises()
      return wrapper
    }

    const openDeletion = async (wrapper, row) => {
      wrapper.findComponent(list).vm.$emit('delete-clicked', row)
      await flushPromises()
      return wrapper.findComponent(DeleteModal)
    }

    it('gives its list the productions of each row', async () => {
      const wrapper = await mountPage([[oldShow, alpha, free]], [[feature]])

      expect(wrapper.findComponent(list).props('links')).toEqual(
        new Map([
          ['used', { open: [alpha], closed: [oldShow], templates: [feature] }]
        ])
      )
    })

    it('lists the productions and the templates that use it', async () => {
      const wrapper = await mountPage([[oldShow, alpha, free]], [[feature]])
      const modal = wrapper.findComponent(LinkedProductionsModal)
      expect(modal.props('active')).toBe(false)

      wrapper.findComponent(list).vm.$emit('productions-clicked', used)
      await flushPromises()

      expect(modal.props()).toEqual({
        active: true,
        links: { open: [alpha], closed: [oldShow], templates: [feature] },
        nbUnrestricted,
        section: '',
        tab,
        title: 'Where Main is used'
      })
      modal.vm.$emit('cancel')
      await flushPromises()
      expect(modal.props('active')).toBe(false)
    })

    // Zou refuses it for a closed production or a template as for an open
    // production.
    it.each([
      ['an open production', [alpha], []],
      ['a closed production', [oldShow], []],
      ['a production template', [free], [feature]]
    ])(
      'names %s instead of offering a deletion Zou refuses',
      async (kind, productions, templates) => {
        const wrapper = await mountPage([productions], [templates])

        const modal = await openDeletion(wrapper, used)

        expect(modal.props('isBlocked')).toBe(true)
        expect(modal.get('.text').text()).toBe(
          'Main cannot be deleted while these productions or production ' +
            'templates use it. Open their settings to remove it from them.'
        )
        const shown = modal.findComponent(LinkedProductions)
        expect(shown.props('tab')).toBe(tab)
        expect(Object.values(shown.props('links')).flat()).toEqual(
          [...productions, ...templates].filter(({ id }) => id !== free.id)
        )
      }
    )

    it('offers the deletion of a row nothing uses', async () => {
      const wrapper = await mountPage([[alpha, free]], [[feature]])

      const modal = await openDeletion(wrapper, unused)

      expect(modal.props('isBlocked')).toBe(false)
      expect(modal.get('.text').text()).toContain('Spare')
      expect(modal.findComponent(LinkedProductions).exists()).toBe(false)
    })

    // The settings may have changed since the page load.
    it('reads the links again when the deletion opens', async () => {
      const wrapper = await mountPage([[alpha], []], [[feature], []])

      const modal = await openDeletion(wrapper, used)

      expect(modal.props('isBlocked')).toBe(false)
    })
  }
)

describe('pages/TaskStatus, tabs', () => {
  it.each([
    ['entities', false],
    ['concepts', true]
  ])('on %s, hides the productions: %s', async (entity, isHidden) => {
    const store = createStore({
      getters: { archivedTaskStatus: () => [], taskStatus: () => [used] }
    })
    store.dispatch = vi.fn().mockResolvedValue([])
    await router.push(`/task-status?entity=${entity}`)
    await router.isReady()
    const wrapper = shallowMountWithI18n(TaskStatus, {
      global: { plugins: [store, router], stubs: { PanelLayout: false } }
    })
    await flushPromises()

    expect(wrapper.findComponent(TaskStatusList).props('hideProductions')).toBe(
      isHidden
    )
  })
})

describe('pages/TaskStatus, productions with no selection', () => {
  // They use the active statuses of the studio only.
  it.each([
    ['an active', false, 1],
    ['an archived', true, 0]
  ])('counts for %s status', async (kind, archived, expected) => {
    const status = { ...used, archived }
    const store = createStore({
      getters: { archivedTaskStatus: () => [status], taskStatus: () => [status] }
    })
    const production = { name: 'Alpha', project_status_name: 'Open' }
    const productions = [
      { ...production, id: 'p1', task_statuses: ['used'] },
      { ...production, id: 'p2', task_statuses: [] }
    ]
    store.dispatch = vi.fn(async action =>
      action === 'loadProductionLinks' ? productions : []
    )
    await router.push(`/task-status?tab=${archived ? 'archived' : 'active'}`)
    await router.isReady()
    const wrapper = shallowMountWithI18n(TaskStatus, {
      global: { plugins: [store, router], stubs: { PanelLayout: false } }
    })
    await flushPromises()

    wrapper
      .findComponent(TaskStatusList)
      .vm.$emit('productions-clicked', status)
    await flushPromises()

    expect(
      wrapper.findComponent(LinkedProductionsModal).props('nbUnrestricted')
    ).toBe(expected)
  })
})
