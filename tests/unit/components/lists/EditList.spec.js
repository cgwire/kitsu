vi.mock('@/store', () => ({ default: {} }))

import { flushPromises } from '@vue/test-utils'

import DescriptionCell from '@/components/cells/DescriptionCell.vue'
import EditList from '@/components/lists/EditList.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

import {
  columnCounts,
  descriptor,
  filledColumns,
  mountEntityList,
  mountEntityListInPage,
  production,
  setHeaderWidth,
  stickColumns,
  stickyLeft,
  stubHeaderWidths,
  stubResizeObserver,
  taskTypeId
} from '../../fixtures/entity-list'

const showsEmptyState = async ({ editSearchText = '', ...props } = {}) => {
  const wrapper = await mountEntityList(EditList, {
    getters: { currentProduction: production, editSearchText },
    props: { displayedEdits: [], ...props }
  })
  const isShown = wrapper.find('empty-list-stub').exists()
  wrapper.unmount()
  return isShown
}

describe('lists/EditList', () => {
  describe('empty state', () => {
    test('a production without any edit shows the empty state', async () => {
      expect(await showsEmptyState()).toBe(true)
    })

    test('a production with edits hides the empty state', async () => {
      const displayedEdits = [{ id: 'edit-1', name: 'Edit 1', data: {} }]
      expect(await showsEmptyState({ displayedEdits })).toBe(false)
    })

    test('a search returning nothing keeps the empty state hidden', async () => {
      expect(await showsEmptyState({ editSearchText: 'unknown' })).toBe(false)
    })

    test('a search returning nothing says so', async () => {
      const wrapper = await mountEntityList(EditList, {
        getters: {
          currentProduction: production,
          displayedEditsLength: 0,
          editSearchText: 'unknown'
        },
        props: { displayedEdits: [] }
      })
      expect(wrapper.findComponent(TableInfo).props()).toMatchObject({
        isEmpty: true,
        isSearch: true
      })
      wrapper.unmount()
    })

    test('the empty state waits for the loading to end', async () => {
      expect(await showsEmptyState({ isLoading: true })).toBe(false)
    })

    test('the empty state stays hidden on error', async () => {
      expect(await showsEmptyState({ isError: true })).toBe(false)
    })
  })

  // app.scss gives the label of a field header the room left, as on the
  // sortable headers of the other lists: the "+" ends the cell.
  test('pushes the "+" of the name header to the right', async () => {
    const wrapper = await mountEntityList(EditList, {
      getters: {
        currentProduction: production,
        isCurrentUserProductionManager: true
      },
      props: { displayedEdits: [] }
    })
    const header = wrapper.find('th.name .field-header')

    expect(header.exists()).toBe(true)
    expect(header.element.firstElementChild.className).toBe('flexrow-item')
    expect(header.find('button-simple-stub').attributes('icon')).toBe('plus')
    wrapper.unmount()
  })

  // The Edits page saves the description on field-changed, which useEntityList
  // emits for the list: EditList.vue has no emit call for it.
  test('hands the description change of a row to the page', async () => {
    const displayedEdits = ['edit-1', 'edit-2'].map(id => ({
      id,
      name: id,
      description: 'Rough cut',
      data: {}
    }))
    const entry = displayedEdits[1]
    const wrapper = await mountEntityList(EditList, {
      getters: {
        currentProduction: production,
        displayedEditsCount: displayedEdits.length,
        isCurrentUserProductionManager: true,
        isEditDescription: true
      },
      props: { displayedEdits }
    })

    const cell = wrapper.findAllComponents(DescriptionCell)[1]
    expect(cell.props('editable')).toBe(true)

    cell.vm.$emit('description-changed', 'Final cut')

    expect(wrapper.emitted('field-changed')).toEqual([
      [{ entry, fieldName: 'description', value: 'Final cut' }]
    ])
    wrapper.unmount()
  })
})

describe('lists/EditList sticky columns', () => {
  const mountList = displaySettings =>
    mountEntityList(EditList, {
      getters: {
        currentProduction: production,
        displayedEditsCount: 1,
        editFilledColumns: filledColumns,
        editMetadataDescriptors: [descriptor]
      },
      props: {
        displaySettings,
        displayedEdits: [
          {
            id: 'edit-1',
            name: 'Edit 1',
            data: {},
            validations: new Map([[taskTypeId, 'task-1']])
          }
        ]
      }
    })

  beforeEach(() => {
    stubHeaderWidths()
    stickColumns('edit')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  test('keeps the sticky metadata columns while the infos are hidden', async () => {
    const wrapper = await mountList({ showInfos: false })

    const cells = wrapper.findAll('tbody td.metadata-descriptor')
    expect(cells).toHaveLength(1)
    const { header, row } = columnCounts(wrapper)
    expect(row).toBe(header)
    expect(cells[0].element.style.left).toBe('200px')
    // A list opens in a popup layer: a z-index would lift the cell over
    // the sticky header of a group.
    expect(cells[0].element.style.zIndex).toBe('')
    expect(stickyLeft(wrapper, 'metadata-header-stub')).toBe('200px')
    expect(stickyLeft(wrapper, 'validation-header-stub')).toBe('320px')

    wrapper.unmount()
  })

  test('moves the sticky columns along with a resized name column', async () => {
    const resize = stubResizeObserver()
    const wrapper = await mountList({ showInfos: true })

    setHeaderWidth('name', 250)
    resize(wrapper.find('thead th.name').element)
    await flushPromises()

    expect(stickyLeft(wrapper, 'metadata-header-stub')).toBe('250px')
    expect(stickyLeft(wrapper, 'validation-header-stub')).toBe('370px')

    wrapper.unmount()
  })
})

describe('lists/EditList task panel', () => {
  test('unselects the cell of a task the task panel removes', async () => {
    const wrapper = await mountEntityListInPage(EditList, {
      getters: {
        currentProduction: production,
        editFilledColumns: filledColumns
      },
      props: {
        displayedEdits: ['edit-1', 'edit-2'].map(id => ({ id, name: id, data: {} }))
      }
    })
    const task = {
      id: 'task-edit-2',
      entity_id: 'edit-2',
      task_type_id: taskTypeId
    }

    wrapper.vm.$refs.list.unselectTask(task)

    expect(wrapper.vm.$store.commit).toHaveBeenCalledWith(
      'REMOVE_SELECTED_TASK',
      { task, x: 1, y: 0 }
    )

    wrapper.unmount()
  })
})
