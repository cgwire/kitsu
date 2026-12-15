vi.mock('@/store', () => ({ default: {} }))

import { flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

import assetStore from '@/store/modules/assets'
import assetTypeStore from '@/store/modules/assettypes'

import ValidationCell from '@/components/cells/ValidationCell.vue'
import ValidationHeader from '@/components/cells/ValidationHeader.vue'
import AssetList from '@/components/lists/AssetList.vue'
import AssetListNumbers from '@/components/widgets/AssetListNumbers.vue'
import StatsBar from '@/components/widgets/StatsBar.vue'
import TableHeaderMenu from '@/components/widgets/TableHeaderMenu.vue'

import {
  columnCounts,
  descriptor,
  groupHeaderSpan,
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

const getAssetTypeWorkflow = assetTypeId =>
  assetTypeStore.cache.assetTypeMap.get(assetTypeId)?.task_types || []

const modelingId = 'task-type-modeling'
const riggingId = 'task-type-rigging'
const propsTypeId = 'asset-type-props'
const charactersTypeId = 'asset-type-characters'

const buildAsset = (validations, fields = {}) => ({
  id: 'asset-1',
  name: 'Asset 1',
  data: {},
  asset_type_id: propsTypeId,
  validations,
  ...fields
})

// The character accepts both task types, so both columns show: the
// selectability of the props cells is read on the first row.
const character = buildAsset(
  new Map([
    [modelingId, 'task-2'],
    [riggingId, 'task-3']
  ]),
  { id: 'asset-2', name: 'Asset 2', asset_type_id: charactersTypeId }
)

const selectableCells = async asset => {
  const wrapper = await mountEntityList(AssetList, {
    getters: {
      currentProduction: production,
      displayedAssetsCount: 2,
      getAssetTypeWorkflow,
      productionAssetTaskTypes: [{ id: modelingId }, { id: riggingId }],
      taskMap: new Map([['task-1', { id: 'task-1' }]]),
      taskTypeMap: new Map([
        [modelingId, { id: modelingId, color: '#000000' }],
        [riggingId, { id: riggingId, color: '#000000' }]
      ])
    },
    props: {
      displaySettings: { showInfos: true, showSharedAssets: true },
      validationColumns: [modelingId, riggingId],
      displayedAssets: [[asset], [character]]
    }
  })
  const cells = wrapper.findAll('tbody validation-cell-stub').slice(0, 2)
  const [modeling, rigging] = cells.map(
    cell => cell.attributes('selectable') === 'true'
  )
  const hidden = cells[0].attributes('hidetask') === 'true'
  wrapper.unmount()
  return { modeling, rigging, hidden }
}

describe('lists/AssetList', () => {
  describe('selectable cells', () => {
    beforeEach(() => {
      assetTypeStore.cache.assetTypeMap.set(propsTypeId, {
        id: propsTypeId,
        task_types: [riggingId]
      })
      assetTypeStore.cache.assetTypeMap.set(charactersTypeId, {
        id: charactersTypeId,
        task_types: [modelingId, riggingId]
      })
    })

    afterEach(() => {
      assetTypeStore.cache.assetTypeMap.delete(propsTypeId)
      assetTypeStore.cache.assetTypeMap.delete(charactersTypeId)
    })

    test('cell with an existing task is masked when its task type left the workflow', async () => {
      const asset = buildAsset(new Map([[modelingId, 'task-1']]))
      const { modeling, hidden } = await selectableCells(asset)
      expect(modeling).toBe(false)
      expect(hidden).toBe(true)
    })

    test('empty cell outside the workflow is not selectable', async () => {
      expect((await selectableCells(buildAsset(new Map()))).modeling).toBe(false)
    })

    test('empty cell inside the workflow is selectable', async () => {
      expect((await selectableCells(buildAsset(new Map()))).rigging).toBe(true)
    })

    test('empty workflow allows every production task type', async () => {
      assetTypeStore.cache.assetTypeMap.get(propsTypeId).task_types = []
      expect((await selectableCells(buildAsset(new Map()))).modeling).toBe(true)
    })

    test('shared asset cells are never selectable', async () => {
      const asset = buildAsset(new Map([[modelingId, 'task-1']]), {
        shared: true
      })
      expect((await selectableCells(asset)).modeling).toBe(false)
    })

    test('stale validation entry pointing to a deleted task does not force selectability', async () => {
      const asset = buildAsset(new Map([[modelingId, 'task-gone']]))
      expect((await selectableCells(asset)).modeling).toBe(false)
    })

    // The asset creation only makes the tasks of the production task types
    // the workflow lists: the column follows the same rule, or a task type
    // removed from the production keeps a column the schedule no longer has.
    test('hides a workflow task type the production no longer has', async () => {
      const wrapper = await mountEntityList(AssetList, {
        getters: {
          currentProduction: production,
          displayedAssetsCount: 1,
          getAssetTypeWorkflow,
          productionAssetTaskTypes: [{ id: riggingId }],
          taskMap: new Map(),
          taskTypeMap: new Map([
            [modelingId, { id: modelingId, color: '#000000' }],
            [riggingId, { id: riggingId, color: '#000000' }]
          ])
        },
        props: {
          displaySettings: { showInfos: true, showSharedAssets: true },
          validationColumns: [modelingId, riggingId],
          displayedAssets: [[character]]
        }
      })

      expect(
        wrapper
          .findAllComponents(ValidationHeader)
          .map(header => header.props('columnId'))
      ).toEqual([riggingId])
      wrapper.unmount()
    })
  })
})

describe('lists/AssetList task selection', () => {
  const backgroundsTypeId = 'asset-type-backgrounds'
  const layout = { id: 'task-type-layout', name: 'Layout', color: '#000' }
  const color = { id: 'task-type-color', name: 'Color', color: '#000' }

  const buildEpisodeAsset = (
    name,
    episodeId,
    assetTypeId,
    taskTypes = [layout, color]
  ) => ({
    id: `asset-${name}`,
    name,
    full_name: name,
    data: {},
    asset_type_id: assetTypeId,
    episode_id: episodeId,
    validations: new Map(
      taskTypes.map(taskType => [
        taskType.id,
        `task-${name}-${taskType.name.toLowerCase()}`
      ])
    )
  })

  // Assets of the first episode cast in the second one sort before its own
  // assets, and the breakdown assets display option hides them.
  const castBackgrounds = ['E01_BG_01', 'E01_BG_02', 'E01_BG_03'].map(name =>
    buildEpisodeAsset(name, 'episode-1', backgroundsTypeId)
  )
  const ownBackgrounds = [
    'E02_BG_20',
    'E02_BG_21',
    'E02_BG_22',
    'E02_BG_23',
    'E02_BG_24'
  ].map(name => buildEpisodeAsset(name, 'episode-2', backgroundsTypeId))

  let listedAssets = []

  // The store result holds every listed asset, the hidden ones included.
  const mountList = async (
    displayedAssets,
    query = {},
    displaySettings = {},
    mount = mountEntityList
  ) => {
    listedAssets = displayedAssets.flat()
    listedAssets.forEach(asset => assetStore.cache.assetMap.set(asset.id, asset))
    assetStore.cache.result = listedAssets
    const selectionState = {
      assetSelectionGrid: reactive(new Set()),
      selectedAssets: new Map()
    }
    const wrapper = await mount(AssetList, {
      getters: {
        assetSelectionGrid: selectionState.assetSelectionGrid,
        currentEpisode: { id: 'episode-2' },
        currentProduction: production,
        displayedAssetsCount: listedAssets.length,
        isTVShow: true,
        getAssetTypeWorkflow,
        productionAssetTaskTypes: [layout, color],
        taskMap: new Map(
          listedAssets.flatMap(asset =>
            Array.from(asset.validations, ([taskTypeId, taskId]) => [
              taskId,
              {
                id: taskId,
                entity_id: asset.id,
                task_type_id: taskTypeId,
                assignees: []
              }
            ])
          )
        ),
        taskTypeMap: new Map([
          [layout.id, layout],
          [color.id, color]
        ])
      },
      props: {
        displaySettings: {
          showInfos: true,
          showLinkedAssets: false,
          showSharedAssets: true,
          ...displaySettings
        },
        displayedAssets,
        validationColumns: [layout.id, color.id]
      },
      query,
      // The cell reads its selection from the grid by itself.
      stubs: { ValidationCell: false }
    })
    // The real mutations fill the grid the cells read their state from.
    wrapper.vm.$store.commit.mockImplementation((type, payload) =>
      assetStore.mutations[type]?.(selectionState, payload)
    )
    return wrapper
  }

  // Opens the header menu of the column, then picks Select column.
  const selectColumn = async (wrapper, taskType) => {
    wrapper
      .findAllComponents(ValidationHeader)
      .find(header => header.props('columnId') === taskType.id)
      .vm.$emit('show-header-menu', {
        target: wrapper.find('thead th').element
      })
    wrapper.findComponent(TableHeaderMenu).vm.$emit('select-column')
    await flushPromises()
  }

  const selectedCells = wrapper =>
    wrapper
      .findAllComponents(ValidationCell)
      .filter(cell => cell.classes('selected'))
      .map(cell => `${cell.props('entity').name} ${cell.props('column').name}`)

  // The tasks the action panel changes.
  const committedSelection = wrapper =>
    wrapper.vm.$store.commit.mock.calls
      .filter(([type]) => type === 'ADD_SELECTED_TASKS')
      .flatMap(([, selection]) =>
        selection.map(({ entity, column }) => `${entity.name} ${column.name}`)
      )

  afterEach(() => {
    listedAssets.forEach(asset => assetStore.cache.assetMap.delete(asset.id))
    assetStore.cache.result = []
    assetTypeStore.cache.assetTypeMap.delete(charactersTypeId)
    localStorage.clear()
  })

  test('selects the cell of the task in the url below hidden cast assets', async () => {
    const wrapper = await mountList([[...castBackgrounds, ...ownBackgrounds]], {
      task_id: 'task-E02_BG_21-layout'
    })

    wrapper.vm.selectTaskFromQuery()
    await flushPromises()

    expect(wrapper.findAll('tbody tr.datatable-row')).toHaveLength(5)
    expect(selectedCells(wrapper)).toEqual(['E02_BG_21 Layout'])

    wrapper.unmount()
  })

  test('selects the cell of the task in the url after an asset type with hidden cast assets', async () => {
    const characters = [
      buildEpisodeAsset('E01_CH_01', 'episode-1', charactersTypeId),
      buildEpisodeAsset('E02_CH_01', 'episode-2', charactersTypeId)
    ]
    const wrapper = await mountList(
      [characters, [...castBackgrounds, ...ownBackgrounds]],
      { task_id: 'task-E02_BG_21-layout' }
    )

    wrapper.vm.selectTaskFromQuery()
    await flushPromises()

    expect(wrapper.findAll('tbody tr.datatable-row')).toHaveLength(6)
    expect(selectedCells(wrapper)).toEqual(['E02_BG_21 Layout'])

    wrapper.unmount()
  })

  const pressAltArrow = async keyCode => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { altKey: true, keyCode })
    )
    await flushPromises()
  }

  // The cells an Alt+arrow or a click added to the selection, in order.
  const addedCells = wrapper =>
    wrapper.vm.$store.commit.mock.calls
      .filter(([type]) => type === 'ADD_SELECTED_TASK')
      .map(([, { entity, column }]) => `${entity.name} ${column.name}`)

  // An Alt+arrow went on from the first cell, not from the one of the link.
  // The link to the first row guards the cell it leaves selected.
  test.each([
    ['E02_BG_20', 'E02_BG_21'],
    ['E02_BG_22', 'E02_BG_23']
  ])(
    'goes on from the cell of the task in the url on Alt+Down: %s',
    async (linked, below) => {
      const wrapper = await mountList([ownBackgrounds], {
        task_id: `task-${linked}-layout`
      })
      onTestFinished(() => wrapper.unmount())
      wrapper.vm.selectTaskFromQuery()
      await flushPromises()

      await pressAltArrow(40)

      // The harness leaves the highlight of the link: the selection the cells
      // read is cleared by the tasks store, which it does not run.
      expect(addedCells(wrapper)).toEqual([
        `${linked} Layout`,
        `${below} Layout`
      ])
    }
  )

  // A link to a hidden cast asset is no start: the Alt+arrows start from the
  // first cell, and a Shift+click selects no range, as on main.
  test('starts from the first cell after a link to a hidden asset', async () => {
    const wrapper = await mountList([[...castBackgrounds, ...ownBackgrounds]], {
      task_id: 'task-E01_BG_01-layout'
    })
    onTestFinished(() => wrapper.unmount())
    wrapper.vm.selectTaskFromQuery()
    await flushPromises()

    await pressAltArrow(38)

    expect(addedCells(wrapper)).toEqual([
      'E01_BG_01 Layout',
      'E02_BG_20 Layout'
    ])
  })

  test('starts no Shift+click range from a link to a hidden asset', async () => {
    const wrapper = await mountList([[...castBackgrounds, ...ownBackgrounds]], {
      task_id: 'task-E01_BG_01-layout'
    })
    onTestFinished(() => wrapper.unmount())
    wrapper.vm.selectTaskFromQuery()
    await flushPromises()

    const cell = wrapper
      .findAllComponents(ValidationCell)
      .find(
        cell =>
          cell.props('entity').name === 'E02_BG_23' &&
          cell.props('column').name === 'Color'
      )
    await cell.trigger('click', { shiftKey: true })

    expect(committedSelection(wrapper)).toEqual([])
  })

  // The start of a link waits for its row: a display setting that shows the
  // asset brings it back, as for a click. The link is off the first cell,
  // where the Alt+arrows also start without one.
  test('goes on from a hidden link once its asset shows', async () => {
    const wrapper = await mountList([[...castBackgrounds, ...ownBackgrounds]], {
      task_id: 'task-E01_BG_02-color'
    })
    onTestFinished(() => wrapper.unmount())
    wrapper.vm.selectTaskFromQuery()
    await flushPromises()

    await wrapper.setProps({
      displaySettings: {
        showInfos: true,
        showLinkedAssets: true,
        showSharedAssets: true
      }
    })
    await pressAltArrow(40)

    expect(addedCells(wrapper)).toEqual([
      'E01_BG_02 Color',
      'E01_BG_03 Color'
    ])
  })

  // A link the list hides, followed after a click, leaves no start either.
  test('starts from the first cell after a click then a link to a hidden asset', async () => {
    const wrapper = await mountList([[...castBackgrounds, ...ownBackgrounds]], {
      task_id: 'task-E01_BG_01-layout'
    })
    onTestFinished(() => wrapper.unmount())
    await wrapper
      .findAllComponents(ValidationCell)
      .find(
        cell =>
          cell.props('entity').name === 'E02_BG_23' &&
          cell.props('column').name === 'Layout'
      )
      .trigger('click')
    wrapper.vm.selectTaskFromQuery()
    await flushPromises()

    await pressAltArrow(40)

    expect(addedCells(wrapper)).toEqual([
      'E02_BG_23 Layout',
      'E01_BG_01 Layout',
      'E02_BG_20 Layout'
    ])
  })

  // The cell clicked last stayed the start of the Alt+arrows once a search
  // took its asset out of the list: Alt+Down went on from a row it no longer
  // had.
  test('starts from the first cell once the asset clicked last left the list', async () => {
    const wrapper = await mountList([ownBackgrounds])
    onTestFinished(() => wrapper.unmount())
    await wrapper
      .findAllComponents(ValidationCell)
      .find(
        cell =>
          cell.props('entity').name === 'E02_BG_24' &&
          cell.props('column').name === 'Layout'
      )
      .trigger('click')

    await wrapper.setProps({ displayedAssets: [ownBackgrounds.slice(0, 3)] })
    await pressAltArrow(40)

    expect(addedCells(wrapper)).toEqual([
      'E02_BG_24 Layout',
      'E02_BG_20 Layout'
    ])
  })

  // A Shift+click after a link added the clicked cell alone, with no range.
  test('extends a Shift+click from the cell of the task in the url', async () => {
    const wrapper = await mountList([ownBackgrounds], {
      task_id: 'task-E02_BG_20-layout'
    })
    onTestFinished(() => wrapper.unmount())
    wrapper.vm.selectTaskFromQuery()
    await flushPromises()

    const cell = wrapper
      .findAllComponents(ValidationCell)
      .find(
        cell =>
          cell.props('entity').name === 'E02_BG_22' &&
          cell.props('column').name === 'Layout'
      )
    await cell.trigger('click', { shiftKey: true })

    expect(committedSelection(wrapper)).toEqual([
      'E02_BG_21 Layout',
      'E02_BG_22 Layout'
    ])
  })

  // With no cell selected and a grayed first cell, Alt+Right and Alt+Up
  // selected nothing.
  test.each([
    ['Right', 39],
    ['Up', 38]
  ])(
    'selects the first selectable cell on Alt+%s past a grayed one',
    async (key, keyCode) => {
      const library = {
        ...buildEpisodeAsset('LIB_BG_01', null, backgroundsTypeId, []),
        shared: true
      }
      const wrapper = await mountList(
        [[library, ...ownBackgrounds]],
        {},
        { showLinkedAssets: true }
      )
      onTestFinished(() => wrapper.unmount())

      await pressAltArrow(keyCode)

      expect(selectedCells(wrapper)).toEqual(['E02_BG_20 Layout'])
    }
  )

  test('Select column leaves the hidden cast assets out', async () => {
    const wrapper = await mountList([[...castBackgrounds, ...ownBackgrounds]])

    await selectColumn(wrapper, layout)

    const ownCells = ownBackgrounds.map(({ name }) => `${name} Layout`)
    expect(selectedCells(wrapper)).toEqual(ownCells)
    expect(committedSelection(wrapper)).toEqual(ownCells)

    wrapper.unmount()
  })

  test('Select column leaves the grayed cells out', async () => {
    // Color is outside the workflow of the characters, and a library cell
    // is never selectable. The characters come first: the next rows keep
    // their place.
    assetTypeStore.cache.assetTypeMap.set(charactersTypeId, {
      id: charactersTypeId,
      task_types: [layout.id]
    })
    const characters = ['E02_CH_01', 'E02_CH_02'].map(name =>
      buildEpisodeAsset(name, 'episode-2', charactersTypeId, [layout])
    )
    const library = {
      ...buildEpisodeAsset('LIB_BG_01', null, backgroundsTypeId, []),
      shared: true
    }
    const wrapper = await mountList(
      [characters, [...ownBackgrounds, library]],
      {},
      { showLinkedAssets: true }
    )

    await selectColumn(wrapper, color)

    const backgroundCells = ownBackgrounds.map(({ name }) => `${name} Color`)
    expect(selectedCells(wrapper)).toEqual(backgroundCells)
    expect(committedSelection(wrapper)).toEqual(backgroundCells)

    wrapper.unmount()
  })

  test('grays the stuck cells outside the workflow like the others', async () => {
    localStorage.setItem(
      `stick-assets-${production.id}`,
      JSON.stringify({ [color.id]: true })
    )
    assetTypeStore.cache.assetTypeMap.set(charactersTypeId, {
      id: charactersTypeId,
      task_types: [layout.id]
    })
    const character = buildEpisodeAsset(
      'E02_CH_01',
      'episode-2',
      charactersTypeId,
      [layout]
    )
    const library = {
      ...buildEpisodeAsset('LIB_BG_01', null, backgroundsTypeId, []),
      shared: true
    }
    const wrapper = await mountList(
      [[character], [ownBackgrounds[0], library]],
      {},
      { showLinkedAssets: true }
    )

    const grayedCells = wrapper
      .findAllComponents(ValidationCell)
      .filter(cell => cell.props('disabled') && !cell.props('selectable'))
      .map(cell => `${cell.props('entity').name} ${cell.props('column').name}`)
    expect(grayedCells).toEqual([
      'E02_CH_01 Color',
      'LIB_BG_01 Color',
      'LIB_BG_01 Layout'
    ])

    wrapper.unmount()
  })

  test('Select column highlights its own column after a stuck one', async () => {
    localStorage.setItem(
      `stick-assets-${production.id}`,
      JSON.stringify({ [layout.id]: true })
    )
    const wrapper = await mountList([ownBackgrounds])

    await selectColumn(wrapper, color)

    const colorCells = ownBackgrounds.map(({ name }) => `${name} Color`)
    expect(selectedCells(wrapper)).toEqual(colorCells)
    expect(committedSelection(wrapper)).toEqual(colorCells)

    wrapper.unmount()
  })

  // The store counted the hidden cast assets in the rows: the x of the task
  // panel left the cell highlighted and unselected the one of a row below.
  test('unselects the cell of a task the task panel removes below hidden cast assets', async () => {
    const wrapper = await mountList(
      [[...castBackgrounds, ...ownBackgrounds]],
      {},
      {},
      mountEntityListInPage
    )
    await selectColumn(wrapper, layout)
    const task = wrapper.vm.$store.getters.taskMap.get('task-E02_BG_21-layout')

    wrapper.vm.$refs.list.unselectTask(task)
    await flushPromises()

    expect(selectedCells(wrapper)).toEqual(
      ['E02_BG_20', 'E02_BG_22', 'E02_BG_23', 'E02_BG_24'].map(
        name => `${name} Layout`
      )
    )

    wrapper.unmount()
  })
})

describe('lists/AssetList sticky columns', () => {
  const mountList = (displaySettings, descriptors = [descriptor]) =>
    mountEntityList(AssetList, {
      getters: {
        assetMetadataDescriptors: descriptors,
        currentProduction: production,
        displayedAssetsCount: 1,
        getAssetTypeWorkflow,
        productionAssetTaskTypes: [{ id: taskTypeId }]
      },
      props: {
        displaySettings,
        displayedAssets: [
          [
            {
              id: 'asset-1',
              asset_type_id: propsTypeId,
              name: 'Asset 1',
              data: {},
              validations: new Map([[taskTypeId, 'task-1']])
            }
          ]
        ]
      }
    })

  beforeEach(() => {
    stubHeaderWidths()
    stickColumns('asset')
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  test('leaves a stuck tag list cell under the header of a group', async () => {
    const tagList = { ...descriptor, data_type: 'taglist', choices: ['a'] }
    const wrapper = await mountList({ showInfos: true }, [tagList])

    // Its list opens in a popup layer: a z-index would lift the cell over
    // the sticky header of a group.
    const cell = wrapper.find('tbody td.metadata-descriptor')
    expect(cell.element.style.zIndex).toBe('')

    wrapper.unmount()
  })

  test('keeps the sticky metadata columns while the infos are hidden', async () => {
    const wrapper = await mountList({ showInfos: false })

    const cells = wrapper.findAll('tbody td.metadata-descriptor')
    expect(cells).toHaveLength(1)
    const { header, row } = columnCounts(wrapper)
    expect(row).toBe(header)
    expect(cells[0].element.style.left).toBe('200px')
    expect(stickyLeft(wrapper, 'metadata-header-stub')).toBe('200px')
    expect(stickyLeft(wrapper, 'validation-header-stub')).toBe('320px')

    wrapper.unmount()
  })

  test('keeps the sticky columns in place once the infos hide', async () => {
    const wrapper = await mountList({ showInfos: true })

    await wrapper.setProps({ displaySettings: { showInfos: false } })
    await flushPromises()

    expect(stickyLeft(wrapper, 'metadata-header-stub')).toBe('200px')
    expect(stickyLeft(wrapper, 'validation-header-stub')).toBe('320px')

    wrapper.unmount()
  })

  test('moves the next sticky columns along with a resized one', async () => {
    const resize = stubResizeObserver()
    const wrapper = await mountList({ showInfos: true })

    setHeaderWidth('metadata-header-stub', 90)
    resize(wrapper.find('thead metadata-header-stub').element)
    await flushPromises()

    expect(stickyLeft(wrapper, 'validation-header-stub')).toBe('290px')

    wrapper.unmount()
  })
})

// jsdom lays nothing out: the view is 768px tall, a row 40px, the header of
// an asset type 51px.
describe('lists/AssetList rows window', () => {
  const assetType = (name, count) =>
    Array.from({ length: count }, (_, x) => ({
      id: `${name}-${x}`,
      name: `${name} ${x}`,
      data: {},
      asset_type_id: name,
      asset_type_name: name,
      validations: new Map()
    }))

  test('renders the rows of the view only, under the header of their type', async () => {
    const wrapper = await mountEntityList(AssetList, {
      getters: {
        currentProduction: production,
        displayedAssetsCount: 400,
        getAssetTypeWorkflow: () => []
      },
      props: {
        displaySettings: { showSharedAssets: true, showLinkedAssets: true },
        displayedAssets: [assetType('Props', 200), assetType('Sets', 200)]
      }
    })
    const body = wrapper.find('.datatable-wrapper')
    body.element.scrollTop = 4000
    await body.trigger('scroll')

    const rows = wrapper.findAll('tr.datatable-row')
    const first = Number(rows[0].attributes('data-id').split('-')[1])
    expect(first).toBeGreaterThan(85)
    expect(rows.length).toBeLessThan(40)
    expect(
      wrapper
        .findAll('tr.datatable-spacer td')
        .map(cell => cell.element.style.height)
    ).toEqual([
      `${first * 40}px`,
      `${(200 - first - rows.length) * 40}px`,
      `${51 + 200 * 40}px`
    ])
    const header = wrapper.find('.datatable-type-header--sticky')
    expect(header.find('th').text()).toBe('Props')
    expect(header.findAll('td').at(-1).attributes('colspan')).toBe('1000')
  })

  test('folds the assets of a type under its header, and every type at once', async () => {
    const wrapper = await mountEntityList(AssetList, {
      getters: {
        currentProduction: production,
        displayedAssetsCount: 4,
        getAssetTypeWorkflow: () => []
      },
      props: {
        displaySettings: { showSharedAssets: true, showLinkedAssets: true },
        displayedAssets: [assetType('Props', 2), assetType('Sets', 2)]
      },
      // The button of the head is in a slot of the name header.
      stubs: { SortableFieldHeader: false }
    })
    const rowIds = () =>
      wrapper.findAll('tr.datatable-row').map(row => row.attributes('data-id'))
    const toggles = () =>
      wrapper.findAll('.datatable-type-header .group-toggle')

    await toggles()[0].trigger('click')

    expect(rowIds()).toEqual(['Sets-0', 'Sets-1'])
    expect(toggles().map(toggle => toggle.attributes('aria-expanded'))).toEqual(
      ['false', 'true']
    )
    expect(
      wrapper.findAll('.datatable-type-header').map(header => header.text())
    ).toEqual(['Props', 'Sets'])

    const collapseAll = () => wrapper.find('thead .collapse-all')
    expect(collapseAll().attributes('icon')).toBe('collapse')

    await collapseAll().trigger('click')

    expect(rowIds()).toEqual([])
    expect(collapseAll().attributes('icon')).toBe('expand')
  })

  test('folds a type on a click on its name, and counts its assets', async () => {
    assetStore.cache.result = [
      ...assetType('Props', 2),
      ...assetType('Sets', 3)
    ]
    const wrapper = await mountEntityList(AssetList, {
      getters: {
        currentProduction: production,
        displayedAssetsCount: 4,
        getAssetTypeWorkflow: () => []
      },
      props: {
        displaySettings: { showSharedAssets: true, showLinkedAssets: true },
        displayedAssets: [assetType('Props', 2), assetType('Sets', 2)]
      }
    })
    assetStore.cache.result = []
    expect(
      wrapper
        .findAll('.datatable-type-header')
        .map(header => header.text().replace(/\s+/g, ' '))
    ).toEqual(['Props (2)', 'Sets (3)'])
    const toggle = wrapper.find('.group-toggle')

    await wrapper.find('.datatable-type-header .pointer').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('false')

    await wrapper.find('.datatable-type-header .pointer').trigger('click')
    expect(toggle.attributes('aria-expanded')).toBe('true')
  })

  // The deleted assets of a type come last, under a header of their own.
  test('counts and folds the deleted assets of a type apart from the others', async () => {
    const deleted = { ...assetType('Props', 3)[2], canceled: true }
    const props = [...assetType('Props', 2), deleted]
    assetStore.cache.result = props
    const wrapper = await mountEntityList(AssetList, {
      getters: {
        currentProduction: production,
        displayedAssetsCount: 3,
        getAssetTypeWorkflow: () => []
      },
      props: {
        displaySettings: { showSharedAssets: true, showLinkedAssets: true },
        displayedAssets: [props.slice(0, 2), [deleted]]
      }
    })
    assetStore.cache.result = []
    const headers = () =>
      wrapper
        .findAll('.datatable-type-header')
        .map(header => header.text().replace(/\s+/g, ' '))
    const toggles = () =>
      wrapper.findAll('.datatable-type-header .group-toggle')
    // The global $t mock gives the key: the deleted group says what it counts.
    expect(headers()).toEqual(['Props (2)', 'Props (entities.deleted_count)'])
    expect(
      wrapper
        .findAll('.datatable-type-header .group-name')
        .map(name => name.classes('is-deleted'))
    ).toEqual([false, true])

    await toggles()[0].trigger('click')

    expect(toggles().map(toggle => toggle.attributes('aria-expanded'))).toEqual(
      ['false', 'true']
    )
    expect(
      wrapper.findAll('tr.datatable-row').map(row => row.attributes('data-id'))
    ).toEqual(['Props-2'])
  })

  // Under each task type, how the statuses of the assets of the type split.
  test('counts the statuses of an asset type under its task type', async () => {
    const assets = ['done', 'wip', 'done'].map((statusId, x) => ({
      id: `asset-${x}`,
      name: `Asset ${x}`,
      data: {},
      asset_type_id: 'props',
      asset_type_name: 'Props',
      tasks: [`task-${x}`],
      validations: new Map([[taskTypeId, `task-${x}`]]),
      statusId
    }))
    assetStore.cache.result = assets
    const wrapper = await mountEntityList(AssetList, {
      getters: {
        currentProduction: production,
        displayedAssetsCount: 1,
        getAssetTypeWorkflow: () => [],
        isAssetDescription: true,
        productionAssetTaskTypes: [{ id: taskTypeId }],
        taskMap: new Map(
          assets.map(({ tasks: [id], statusId }) => [
            id,
            { id, task_type_id: taskTypeId, task_status_id: statusId }
          ])
        ),
        taskStatusMap: new Map([
          ['done', { id: 'done', short_name: 'done', color: 'green', is_done: true }],
          ['wip', { id: 'wip', short_name: 'wip', color: 'blue' }]
        ])
      },
      props: {
        displaySettings: { showInfos: true, showSectionStats: true },
        displayedAssets: [assets.slice(0, 1)]
      }
    })

    const header = wrapper.find('.datatable-type-header')
    expect(
      header.findAllComponents(StatsBar).map(bar => bar.props('data'))
    ).toEqual([
      [
        ['done', 2, 'green', true],
        ['wip', 1, 'blue', false]
      ]
    ])
    expect(groupHeaderSpan(wrapper)).toBe(columnCounts(wrapper).row)
    assetStore.cache.result = []
  })

  // The cells of such a task type are grayed in the rows of the type.
  test('shows no bar for a task type the asset type does not take', async () => {
    const asset = (typeId, x) => ({
      id: `${typeId}-${x}`,
      name: `Asset ${x}`,
      data: {},
      asset_type_id: typeId,
      asset_type_name: typeId,
      tasks: [`task-${typeId}`],
      validations: new Map([[taskTypeId, `task-${typeId}`]])
    })
    const assets = [asset('props', 0), asset('sets', 1)]
    assetStore.cache.result = assets
    const wrapper = await mountEntityList(AssetList, {
      getters: {
        currentProduction: production,
        displayedAssetsCount: 2,
        getAssetTypeWorkflow: typeId => (typeId === 'sets' ? ['other'] : []),
        productionAssetTaskTypes: [{ id: taskTypeId }],
        taskMap: new Map(
          assets.map(({ tasks: [id] }) => [
            id,
            { id, task_type_id: taskTypeId, task_status_id: 'done' }
          ])
        ),
        taskStatusMap: new Map([
          ['done', { id: 'done', short_name: 'done', color: 'green' }]
        ])
      },
      props: {
        displaySettings: { showInfos: true, showSectionStats: true },
        displayedAssets: [[assets[0]], [assets[1]]]
      }
    })

    expect(
      wrapper
        .findAll('.datatable-type-header')
        .map(header => header.findAllComponents(StatsBar).length)
    ).toEqual([1, 0])
    assetStore.cache.result = []
  })
})

// The store changes the result in place, in the cache, out of the reactive
// state: the rows and the count are what tell the footer.
describe('lists/AssetList footer', () => {
  const mountFooter = async assets => {
    assetStore.cache.result = assets
    const getters = reactive({
      currentProduction: production,
      displayedAssetsCount: assets.length,
      getAssetTypeWorkflow,
      organisation: { hours_by_day: 8 }
    })
    const wrapper = await mountEntityList(AssetList, {
      getters,
      props: { displayedAssets: [assets] },
      stubs: { AssetListNumbers: false }
    })
    return { footer: wrapper.findComponent(AssetListNumbers), getters, wrapper }
  }

  afterEach(() => {
    assetStore.cache.result = []
  })

  test('counts an asset added to the list', async () => {
    const asset = buildAsset(new Map())
    const { footer, wrapper } = await mountFooter([asset])
    expect(footer.text()).toMatch(/^1 /)

    assetStore.cache.result.push(character)
    await wrapper.setProps({ displayedAssets: [[asset], [character]] })

    expect(footer.text()).toMatch(/^2 /)
    wrapper.unmount()
  })

  test('counts an asset left out of the displayed rows', async () => {
    const asset = buildAsset(new Map())
    const { footer, getters, wrapper } = await mountFooter([asset])
    expect(footer.text()).toMatch(/^1 /)

    assetStore.cache.result.push(character)
    getters.displayedAssetsCount = 2
    await flushPromises()

    expect(wrapper.findComponent(AssetListNumbers).text()).toMatch(/^2 /)
    wrapper.unmount()
  })

  test('stops counting an asset once canceled', async () => {
    const asset = buildAsset(new Map())
    const assets = [asset, { ...character }]
    const { footer, wrapper } = await mountFooter(assets)
    expect(footer.text()).toMatch(/^2 /)

    assets[1].canceled = true
    await wrapper.setProps({ displayedAssets: [[...assets]] })

    expect(footer.text()).toMatch(/^1 /)
    wrapper.unmount()
  })
})
