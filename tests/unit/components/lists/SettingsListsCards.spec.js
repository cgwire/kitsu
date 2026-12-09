import { shallowMount } from '@vue/test-utils'
import { createStore } from 'vuex'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key, te: () => false })
}))

import AssetTypeList from '@/components/lists/AssetTypeList.vue'
import BackgroundList from '@/components/lists/BackgroundList.vue'
import CustomActionList from '@/components/lists/CustomActionList.vue'
import DepartmentList from '@/components/lists/DepartmentList.vue'
import HardwareItemList from '@/components/lists/HardwareItemList.vue'
import ProductionTeamList from '@/components/lists/ProductionTeamList.vue'
import ProjectTemplateList from '@/components/lists/ProjectTemplateList.vue'
import SoftwareLicenseList from '@/components/lists/SoftwareLicenseList.vue'
import StatusAutomationList from '@/components/lists/StatusAutomationList.vue'
import StudioList from '@/components/lists/StudioList.vue'
import TaskStatusList from '@/components/lists/TaskStatusList.vue'
import TaskTypeList from '@/components/lists/TaskTypeList.vue'

const RouterLinkStub = {
  name: 'RouterLink',
  props: { to: { type: Object, default: () => ({}) } },
  template: '<a><slot /></a>'
}

const mountList = (component, props) => {
  const store = createStore({
    getters: {
      getDepartment: () => id => ({ id, name: 'Modeling' }),
      getTaskType: () => () => undefined,
      isCurrentUserManager: () => true,
      isCurrentUserProductionManager: () => true,
      isDarkTheme: () => false,
      isStatusAutomationDisabled: () => () => false,
      taskStatusMap: () =>
        new Map([['todo', { id: 'todo', name: 'Todo', short_name: 'todo' }]]),
      taskTypeMap: () => new Map(),
      user: () => ({ id: 'me' })
    }
  })
  return shallowMount(component, {
    props,
    global: {
      plugins: [store],
      stubs: { draggable: false, RouterLink: RouterLinkStub }
    }
  })
}

const statusAutomation = {
  id: 'automation-1',
  entity_type: 'asset',
  in_field_type: 'status',
  in_task_type_id: 'modeling',
  in_task_status_id: 'todo',
  out_field_type: 'status',
  out_task_type_id: 'rigging',
  out_task_status_id: 'todo',
  out_only_if_task_status_ids: ['todo'],
  import_last_revision: false
}

// Each list comes with two rows: a full one, then one with its optional
// values left empty. The labels are the i18n keys of the column headers.
const lists = [
  {
    name: 'StudioList',
    component: StudioList,
    props: { entries: [{ id: 's1', name: 'Paris', color: '#f00' }] },
    head: 'td.name',
    labels: [['studios.fields.color']]
  },
  {
    name: 'DepartmentList',
    component: DepartmentList,
    props: {
      entries: [
        { id: 'd1', name: 'Anim', color: '#f00' },
        { id: 'd2', name: 'Fx', color: '#0f0' }
      ],
      linkedHardwareItems: { d1: [{ name: 'Tablet' }], d2: [] },
      linkedSoftwareLicenses: { d1: [{ name: 'Blender' }] }
    },
    head: 'td.name',
    labels: [
      [
        'departments.fields.color',
        'departments.hardware_used_by_artists',
        'departments.software_used_by_artists'
      ],
      ['departments.fields.color']
    ]
  },
  {
    name: 'AssetTypeList',
    component: AssetTypeList,
    props: {
      entries: [
        { id: 'a1', name: 'Characters', short_name: 'chr', task_types: [] },
        { id: 'a2', name: 'Props', short_name: '', task_types: [] }
      ]
    },
    head: 'td.name',
    labels: [
      ['asset_types.fields.short_name', 'asset_types.fields.task_types'],
      ['asset_types.fields.task_types']
    ]
  },
  {
    name: 'BackgroundList',
    component: BackgroundList,
    props: { entries: [{ id: 'b1', name: 'Studio', is_default: true }] },
    head: 'td.name',
    labels: [['backgrounds.fields.is_default']]
  },
  {
    name: 'HardwareItemList',
    component: HardwareItemList,
    props: {
      entries: [
        { id: 'h1', name: 'Tablet', short_name: 'tab', monthly_cost: 10 },
        { id: 'h2', name: 'Screen', short_name: '' }
      ]
    },
    head: 'td.name',
    labels: [
      [
        'hardware_items.fields.short_name',
        'hardware_items.fields.monthly_cost',
        'hardware_items.fields.inventory_amount',
        'hardware_items.fields.remaining_amount'
      ],
      [
        'hardware_items.fields.monthly_cost',
        'hardware_items.fields.inventory_amount',
        'hardware_items.fields.remaining_amount'
      ]
    ]
  },
  {
    name: 'ProjectTemplateList',
    component: ProjectTemplateList,
    props: {
      entries: [
        { id: 't1', name: 'Series', description: 'A TV show' },
        { id: 't2', name: 'Short' }
      ]
    },
    head: 'td.name',
    labels: [
      [
        'productions.fields.type',
        'productions.fields.style',
        'project_templates.fields.description'
      ],
      ['productions.fields.type', 'productions.fields.style']
    ]
  },
  {
    name: 'SoftwareLicenseList',
    component: SoftwareLicenseList,
    props: {
      entries: [
        {
          id: 'l1',
          name: 'Blender',
          short_name: 'bl',
          file_extension: 'blend',
          version: '5'
        },
        { id: 'l2', name: 'Krita' }
      ]
    },
    head: 'td.name',
    labels: [
      [
        'software_licenses.fields.short_name',
        'software_licenses.fields.extension',
        'software_licenses.fields.version',
        'software_licenses.fields.monthly_cost',
        'software_licenses.fields.inventory_amount',
        'hardware_items.fields.remaining_amount'
      ],
      [
        'software_licenses.fields.monthly_cost',
        'software_licenses.fields.inventory_amount',
        'hardware_items.fields.remaining_amount'
      ]
    ]
  },
  {
    name: 'CustomActionList',
    component: CustomActionList,
    props: {
      entries: [{ id: 'c1', name: 'Open', url: 'x://y', entity_type: 'all' }]
    },
    head: 'td.name',
    labels: [
      [
        'custom_actions.fields.url',
        'custom_actions.fields.entity_type',
        'custom_actions.fields.is_ajax'
      ]
    ]
  },
  {
    name: 'StatusAutomationList',
    component: StatusAutomationList,
    props: {
      entries: [
        statusAutomation,
        {
          ...statusAutomation,
          id: 'automation-2',
          out_field_type: 'ready_for'
        }
      ]
    },
    head: 'td.entity-type',
    labels: [
      [
        'status_automations.fields.conditions',
        'status_automations.fields.out_field_type',
        'status_automations.fields.out_task_type',
        'status_automations.fields.out_task_status',
        'status_automations.fields.out_only_if_task_status_ids',
        'status_automations.fields.import_last_revision'
      ],
      [
        'status_automations.fields.conditions',
        'status_automations.fields.out_field_type',
        'status_automations.fields.out_task_type',
        'status_automations.fields.import_last_revision'
      ]
    ]
  },
  {
    name: 'TaskStatusList',
    component: TaskStatusList,
    props: { entries: [{ id: 'todo', name: 'Todo', short_name: 'todo' }] },
    head: 'td.name',
    labels: [
      [
        'task_status.fields.short_name',
        'task_status.fields.is_default',
        'task_status.fields.is_wip',
        'task_status.fields.is_done',
        'task_status.fields.is_retake',
        'task_status.fields.is_artist_allowed',
        'task_status.fields.is_client_allowed',
        'task_status.fields.is_feedback_request'
      ]
    ]
  },
  {
    name: 'TaskTypeList',
    component: TaskTypeList,
    props: {
      entries: [
        {
          id: 'tt1',
          name: 'Modeling',
          short_name: 'mod',
          department_id: 'd1',
          description: 'Meshes'
        },
        { id: 'tt2', name: 'Rigging' }
      ]
    },
    head: 'task-type-cell-stub.name',
    labels: [
      [
        'task_types.fields.department',
        'task_types.fields.short_name',
        'task_types.fields.allow_timelog',
        'task_types.fields.description'
      ],
      ['task_types.fields.allow_timelog']
    ]
  },
  {
    name: 'ProductionTeamList',
    component: ProductionTeamList,
    props: {
      entries: [
        {
          id: 'ann',
          name: 'Ann',
          role: 'user',
          email: 'ann@example.com',
          contract_type: 'freelance',
          departments: ['d1']
        },
        { id: 'bob', name: 'Bob', role: 'user', departments: [] }
      ]
    },
    head: 'people-name-cell-stub.name',
    labels: [
      [
        'people.list.email',
        'people.list.contract',
        'people.list.role',
        'people.list.departments'
      ],
      ['people.list.role']
    ]
  }
]

describe.each(lists)(
  'lists/$name, card layout on mobile',
  ({ component, props, head, labels }) => {
    const rows = () =>
      mountList(component, props).findAll('tbody tr.datatable-row')

    test('opts into the shared card layout', () => {
      const wrapper = mountList(component, props)
      expect(wrapper.find('table').classes()).toContain('datatable--cards')
      expect(wrapper.find('.mobile-label').exists()).toBe(false)
    })

    test('heads each card with its name cell', () => {
      rows().forEach(row => {
        expect(row.find(head).classes()).toContain('card-head')
        expect(row.find(head).attributes('data-label')).toBeUndefined()
      })
    })

    // An unlabelled cell is hidden on a card: no line for an empty value,
    // and none for the row actions, since a phone only reads.
    test('labels the cells that hold a value', () => {
      expect(
        rows().map(row =>
          row.findAll('[data-label]').map(cell => cell.attributes('data-label'))
        )
      ).toEqual(labels)
    })
  }
)

// The entries of the menus are in the store before the page reads its own:
// under the skeleton they would show a list that is still loading.
test.each(lists.filter(list => list.name !== 'ProductionTeamList'))(
  'lists/$name leaves its rows to the skeleton while it loads',
  ({ component, props }) => {
    const wrapper = mountList(component, { ...props, isLoading: true })
    expect(wrapper.find('thead').exists()).toBe(true)
    expect(wrapper.find('tbody tr').exists()).toBe(false)
    expect(wrapper.find('p.has-text-centered').exists()).toBe(false)
  }
)

// The hooks of the loading skeleton: a dot under a color, a rectangle under
// a task type and a tag under a status, instead of a text bar.
test.each([
  ['DepartmentList', 'th.color', 'color'],
  ['StudioList', 'th.color', 'color'],
  ['TaskTypeList', 'th.name', 'task-type'],
  ['TaskStatusList', 'th.short-name', 'status']
])('lists/%s tells its skeleton what %s holds', (name, selector, shape) => {
  const { component, props } = lists.find(list => list.name === name)
  const header = mountList(component, props).find(selector)
  expect(header.attributes('data-skeleton')).toBe(shape)
})

// The first column of the desktop is too wide for a tablet: one shared rule
// narrows it for the tables that ask for it.
test.each([
  'AssetTypeList',
  'BackgroundList',
  'DepartmentList',
  'ProjectTemplateList',
  'TaskTypeList'
])('lists/%s narrows its first column on tablets', name => {
  const { component, props } = lists.find(list => list.name === name)
  expect(mountList(component, props).find('table').classes()).toContain(
    'datatable--tablet-name'
  )
})

// The cards of a phone are read-only, in landscape too: no row to drag.
test.each(['TaskStatusList', 'TaskTypeList'])(
  'lists/%s keeps its rows in place on a phone',
  name => {
    const { component, props } = lists.find(list => list.name === name)
    const isSortable = () => {
      const wrapper = mountList(component, props)
      // (vuedraggable hands its attributes over to SortableJS)
      const { disabled } = wrapper.findComponent({ name: 'draggable' }).vm.$attrs
      wrapper.unmount()
      return !disabled
    }
    expect(isSortable()).toBe(true)

    vi.stubGlobal(
      'matchMedia',
      vi.fn(query => ({
        matches: query.includes('orientation: landscape'),
        addEventListener: () => {},
        removeEventListener: () => {}
      }))
    )
    expect(isSortable()).toBe(false)
    vi.unstubAllGlobals()
  }
)

describe('lists/ProductionTeamList, read-only cards', () => {
  // The CSS of the cards hides the editor and shows the value.
  test('keeps the role as text next to its select', () => {
    const wrapper = mountList(ProductionTeamList, {
      entries: [{ id: 'ann', name: 'Ann', role: 'user', departments: [] }]
    })
    const role = wrapper.find('td.role')
    expect(role.classes()).toContain('editing')
    expect(role.find('.editor').exists()).toBe(true)
    expect(role.find('.value').text()).toBe('people.role.user')
  })
})
