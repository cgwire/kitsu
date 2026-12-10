import { flushPromises, shallowMount } from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import AssetTypeList from '@/components/lists/AssetTypeList.vue'
import BackgroundList from '@/components/lists/BackgroundList.vue'
import ClosureList from '@/components/lists/ClosureList.vue'
import CustomActionList from '@/components/lists/CustomActionList.vue'
import DepartmentList from '@/components/lists/DepartmentList.vue'
import HardwareItemList from '@/components/lists/HardwareItemList.vue'
import ProjectTemplateList from '@/components/lists/ProjectTemplateList.vue'
import SoftwareLicenseList from '@/components/lists/SoftwareLicenseList.vue'
import StatusAutomationList from '@/components/lists/StatusAutomationList.vue'
import StudioList from '@/components/lists/StudioList.vue'
import TaskStatusList from '@/components/lists/TaskStatusList.vue'
import TaskTypeList from '@/components/lists/TaskTypeList.vue'
import AssetTypes from '@/components/pages/AssetTypes.vue'
import Backgrounds from '@/components/pages/Backgrounds.vue'
import Closures from '@/components/pages/Closures.vue'
import CustomActions from '@/components/pages/CustomActions.vue'
import Departments from '@/components/pages/Departments.vue'
import HardwareItems from '@/components/pages/HardwareItems.vue'
import ProjectTemplates from '@/components/pages/ProjectTemplates.vue'
import SoftwareLicenses from '@/components/pages/SoftwareLicenses.vue'
import StatusAutomations from '@/components/pages/StatusAutomations.vue'
import Studios from '@/components/pages/Studios.vue'
import TaskStatus from '@/components/pages/TaskStatus.vue'
import TaskTypes from '@/components/pages/TaskTypes.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [{ path: '/:path(.*)*', component: { template: '<div />' } }]
})

const entry = { id: 'entry-1', name: 'Main', departments: [], for_entity: 'Asset' }
const lists = [
  'activePeople',
  'archivedAssetTypes',
  'archivedBackgrounds',
  'archivedDepartments',
  'archivedHardwareItems',
  'archivedSoftwareLicenses',
  'archivedStatusAutomations',
  'archivedStudios',
  'archivedTaskStatus',
  'archivedTaskTypes',
  'assetTypes',
  'backgrounds',
  'customActions',
  'departments',
  'hardwareItems',
  'projectTemplates',
  'softwareLicenses',
  'statusAutomations',
  'closures',
  'studios',
  'taskStatus',
  'taskTypes'
]
const maps = ['departmentMap', 'taskStatusMap', 'taskTypeMap']

const pages = [
  ['AssetTypes', AssetTypes, AssetTypeList],
  ['Backgrounds', Backgrounds, BackgroundList],
  ['CustomActions', CustomActions, CustomActionList],
  ['Departments', Departments, DepartmentList],
  ['HardwareItems', HardwareItems, HardwareItemList],
  ['SoftwareLicenses', SoftwareLicenses, SoftwareLicenseList],
  ['StatusAutomations', StatusAutomations, StatusAutomationList],
  ['Closures', Closures, ClosureList],
  ['Studios', Studios, StudioList],
  ['TaskStatus', TaskStatus, TaskStatusList],
  ['TaskTypes', TaskTypes, TaskTypeList]
]

const mountPage = async component => {
  const store = createStore({
    getters: {
      ...Object.fromEntries(lists.map(name => [name, () => [entry]])),
      ...Object.fromEntries(maps.map(name => [name, () => new Map()]))
    }
  })
  store.dispatch = vi.fn(() => Promise.resolve())
  await router.push('/admin')
  await router.isReady()
  const wrapper = shallowMount(component, {
    global: {
      plugins: [store, router],
      stubs: { PanelLayout: false }
    }
  })
  await flushPromises()
  return wrapper
}

// The header of an admin page (its tabs, its export and its creation button)
// stands above the panel of its list, as the tabs of Quotas and Logs.
describe('Admin pages', () => {
  it.each(pages)(
    '%s lays its header above the panel of its list',
    async (name, component, list) => {
      const wrapper = await mountPage(component)

      expect(wrapper.classes()).toContain('panel-layout')
      expect(
        wrapper.find('.page-tabs').findComponent(ListPageHeader).exists()
      ).toBe(true)
      expect(wrapper.find('.list-panel').findComponent(list).exists()).toBe(
        true
      )
      // no panel of filters: these pages have none
      expect(wrapper.find('.filters-panel').exists()).toBe(false)
      wrapper.unmount()
    }
  )

  // Templates have no tabs: their header is a panel of its own, above the
  // panel of their cards.
  it('ProjectTemplates lays its header in a panel above its cards', async () => {
    const wrapper = await mountPage(ProjectTemplates)

    expect(
      wrapper.find('.filters-panel').findComponent(ListPageHeader).exists()
    ).toBe(true)
    expect(
      wrapper.find('.list-panel').findComponent(ProjectTemplateList).exists()
    ).toBe(true)
    expect(wrapper.find('.page-tabs').exists()).toBe(false)
    wrapper.unmount()
  })
})
