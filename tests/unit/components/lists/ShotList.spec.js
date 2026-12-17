vi.mock('@/store', () => ({ default: {} }))

import { flushPromises } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'

import shotStore from '@/store/modules/shots'

import ShotList from '@/components/lists/ShotList.vue'
import StatsBar from '@/components/widgets/StatsBar.vue'

import {
  columnCounts,
  countUpdates,
  descriptor,
  filledColumns,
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
import { useNumberField } from '../../fixtures/number-input'

describe('lists/ShotList sticky columns', () => {
  const mountList = (displaySettings, descriptors = [descriptor]) =>
    mountEntityList(ShotList, {
      getters: {
        currentProduction: production,
        displayedShotsCount: 1,
        shotFilledColumns: filledColumns,
        shotMetadataDescriptors: descriptors
      },
      props: {
        displaySettings,
        displayedShots: [
          [
            {
              id: 'shot-1',
              name: 'Shot 1',
              data: {},
              validations: new Map([[taskTypeId, 'task-1']])
            }
          ]
        ]
      }
    })

  beforeEach(() => {
    stubHeaderWidths()
    stickColumns('shot')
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

describe('lists/ShotList number cells', () => {
  // The shots page saves each key: the new value comes back to the list at
  // once.
  const mountList = async () => {
    let wrapper
    const update = changes => {
      const [[shot]] = wrapper.props('displayedShots')
      return wrapper.setProps({ displayedShots: [[{ ...shot, ...changes }]] })
    }
    wrapper = await mountEntityList(ShotList, {
      getters: {
        currentProduction: production,
        displayedShotsCount: 1,
        isCurrentUserProductionManager: true,
        isFps: true,
        isFrameIn: true,
        isFrames: true
      },
      props: {
        displayedShots: [
          [{ id: 'shot-1', name: 'Shot 1', data: {}, validations: new Map() }]
        ],
        onFieldChanged: ({ fieldName, value }) =>
          update({ [fieldName]: value }),
        onMetadataChanged: ({ entry, descriptor, value }) =>
          update({ data: { ...entry.data, [descriptor.field_name]: value } })
      }
    })
    return wrapper
  }

  const savedValues = (wrapper, event = 'metadata-changed') =>
    wrapper.emitted(event).map(([{ value }]) => value)

  // Written back from the number saved, "25.0" turned into "25": typing
  // 25.05 key by key saved 255.
  test('keeps the zero typed after the decimal point of an FPS', async () => {
    const wrapper = await mountList()
    const field = useNumberField(wrapper.find('td.fps input').element)

    expect(await field.type('25.05')).toEqual([
      '2',
      '25',
      '25.',
      '25.0',
      '25.05'
    ])
    expect(savedValues(wrapper)).toEqual([2, 25, 25, 25.05])

    wrapper.unmount()
  })

  // 12.05 is no frame: it stays as typed, unsaved, instead of saving 125.
  test('keeps a decimal point typed in a frame in', async () => {
    const wrapper = await mountList()
    const field = useNumberField(wrapper.find('td.framein input').element)

    expect(await field.type('12.05')).toEqual([
      '1',
      '12',
      '12.',
      '12.0',
      '12.05'
    ])
    expect(savedValues(wrapper)).toEqual([1, 12, 12])

    wrapper.unmount()
  })

  // Read digit by digit, "12." saved no frame count and 12.5 saved 125.
  test('saves no frame count for an entry that is no whole number', async () => {
    const wrapper = await mountList()
    const field = useNumberField(wrapper.find('td.frames input').element)

    expect(await field.type('12.5')).toEqual(['1', '12', '12.', '12.5'])
    expect(savedValues(wrapper, 'field-changed')).toEqual([1, 12])

    wrapper.unmount()
  })

  test('saves no frame count for an emptied field', async () => {
    const wrapper = await mountList()
    const field = useNumberField(wrapper.find('td.frames input').element)
    await field.type('12')

    await field.clear()

    expect(savedValues(wrapper, 'field-changed')).toEqual([1, 12, null])

    wrapper.unmount()
  })
})

describe('lists/ShotList in and out timecodes', () => {
  const shot = (id, data) => ({ id, name: id, data, validations: new Map() })

  const timecodes = wrapper =>
    wrapper
      .findAll('tbody tr.datatable-row')
      .map(row => [
        row.find('td.framein').text(),
        row.find('td.frameout').text()
      ])

  // cgwire/kitsu#2303: counted at 25 fps, frame 1266 read 00:00:50:16. The
  // in and out are positions in the edit, which runs at the production rate
  // whatever the rate of the shot media (the EDL import counts them so).
  test('counts at the frame rate of the production', async () => {
    const wrapper = await mountEntityList(ShotList, {
      getters: {
        currentProduction: { ...production, fps: '30' },
        displayedShotsCount: 2,
        isFrameIn: true,
        isFrameOut: true
      },
      props: {
        displaySettings: { inOutTimecode: true, showInfos: true },
        displayedShots: [
          [
            shot('shot-1', { frame_in: 1266, frame_out: 1440 }),
            shot('shot-2', { frame_in: 1266, frame_out: 1440, fps: 24 })
          ]
        ]
      }
    })

    expect(timecodes(wrapper)).toEqual([
      ['00:00:42:06', '00:00:48:00'],
      ['00:00:42:06', '00:00:48:00']
    ])

    wrapper.unmount()
  })
})

describe('lists/ShotList selection', () => {
  const shot = id => ({
    id,
    name: id,
    data: {},
    validations: new Map([[taskTypeId, `task-${id}`]])
  })

  // The list read the grid for every cell: one click rendered all the rows.
  test('updates only the cell whose selection changes', async () => {
    const updates = countUpdates()
    const shotSelectionGrid = reactive(new Set())
    const wrapper = await mountEntityList(ShotList, {
      getters: {
        currentProduction: production,
        displayedShotsCount: 3,
        shotFilledColumns: filledColumns,
        shotSelectionGrid
      },
      mixins: [updates.mixin],
      props: {
        displayedShots: [[shot('shot-1'), shot('shot-2')], [shot('shot-3')]]
      },
      stubs: { ValidationCell: false }
    })

    updates.reset()

    shotSelectionGrid.add('2-0')
    await nextTick()

    expect(updates.counts).toEqual({ ValidationCell: 1 })
    expect(
      wrapper.findAll('td.validation').map(cell => cell.classes('selected'))
    ).toEqual([false, false, true])

    wrapper.unmount()
  })

  test('unselects the cell of a task the task panel removes', async () => {
    const wrapper = await mountEntityListInPage(ShotList, {
      getters: {
        currentProduction: production,
        shotFilledColumns: filledColumns
      },
      props: {
        displayedShots: [[shot('shot-1'), shot('shot-2')], [shot('shot-3')]]
      }
    })
    const task = {
      id: 'task-shot-3',
      entity_id: 'shot-3',
      task_type_id: taskTypeId
    }

    wrapper.vm.$refs.list.unselectTask(task)

    expect(wrapper.vm.$store.commit).toHaveBeenCalledWith(
      'REMOVE_SELECTED_TASK',
      { task, x: 2, y: 0 }
    )

    wrapper.unmount()
  })
})

// A production has thousands of shots: the list renders the rows around the
// view only. jsdom lays nothing out: the view is 768px tall, a row 40px, the
// header of a sequence 51px.
describe('lists/ShotList rows window', () => {
  const sequence = (name, count) =>
    Array.from({ length: count }, (_, x) => ({
      id: `${name}-${x}`,
      name: `SH${x}`,
      data: {},
      sequence_name: name,
      validations: new Map([[taskTypeId, `task-${name}-${x}`]])
    }))

  const mountList = displayedShots =>
    mountEntityList(ShotList, {
      getters: {
        currentProduction: production,
        displayedShotsCount: displayedShots.flat().length,
        shotFilledColumns: filledColumns
      },
      props: { displayedShots }
    })

  const scrollTo = (wrapper, scrollTop) => {
    const body = wrapper.find('.datatable-wrapper')
    body.element.scrollTop = scrollTop
    return body.trigger('scroll')
  }

  const rowIds = wrapper =>
    wrapper.findAll('tr.datatable-row').map(row => row.attributes('data-id'))

  const spacerHeights = wrapper =>
    wrapper
      .findAll('tr.datatable-spacer td')
      .map(cell => cell.element.style.height)

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  test('renders the rows of the view, over a spacer for the next ones', async () => {
    const wrapper = await mountList([sequence('SQ01', 300)])

    const rows = rowIds(wrapper)
    expect(rows[0]).toBe('SQ01-0')
    expect(rows.length).toBeLessThan(40)
    expect(spacerHeights(wrapper)).toEqual([`${(300 - rows.length) * 40}px`])
  })

  test('renders the rows the scroll reaches, between two spacers', async () => {
    const wrapper = await mountList([sequence('SQ01', 300)])

    await scrollTo(wrapper, 4000)

    const rows = rowIds(wrapper)
    const first = Number(rows[0].split('-')[1])
    expect(rows).toContain('SQ01-100')
    expect(rows).not.toContain('SQ01-0')
    expect(spacerHeights(wrapper)).toEqual([
      `${first * 40}px`,
      `${(300 - first - rows.length) * 40}px`
    ])
    // The header stays over its rows, the spacer under it.
    expect(
      wrapper.findAll('tbody.datatable-body > tr').map(row => row.classes()[0])
    ).toEqual([
      'datatable-type-header',
      'datatable-spacer',
      ...rows.map(() => 'datatable-row'),
      'datatable-spacer'
    ])
  })

  // The selection grid numbers the rows of the whole list.
  test('keeps the number of a row in the grid past the rows left out', async () => {
    const wrapper = await mountList([sequence('SQ01', 150), sequence('SQ02', 150)])

    await scrollTo(wrapper, 150 * 40 + 51 + 1000)

    const row = wrapper.find('tr[data-id="SQ02-30"]')
    expect(row.find('validation-cell-stub').attributes('rowx')).toBe('180')
  })

  test('leaves the sequences out of the view to the spacers around the list', async () => {
    const wrapper = await mountList([
      sequence('SQ01', 100),
      sequence('SQ02', 100),
      sequence('SQ03', 100)
    ])

    await scrollTo(wrapper, 100 * 40 + 51 + 2000)

    expect(
      wrapper.findAll('.datatable-type-header').map(header => header.text())
    ).toEqual(['SQ02'])
    const outer = wrapper
      .findAll('tbody:not(.datatable-body) > tr.datatable-spacer td')
      .map(cell => cell.element.style.height)
    expect(outer).toEqual(['4051px', '4051px'])
  })

  // The rows of a sequence scroll under its name.
  test('sticks the header of a sequence under the head of the table', async () => {
    const resize = stubResizeObserver()
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(39)
    const wrapper = await mountList([sequence('SQ01', 3)])

    resize(wrapper.find('thead th.name').element)
    await flushPromises()

    // One pixel under the head: at a fractional zoom the rows showed through
    // the seam between the two.
    const cells = wrapper.findAll('.datatable-type-header--sticky > *')
    expect(cells.map(cell => cell.element.style.top)).toEqual(
      cells.map(() => '38px')
    )
    // Every column: the rows show nowhere through the header.
    expect(cells.at(-1).attributes('colspan')).toBe('1000')
  })
})

// The header of a sequence shows, under each task type, how the statuses of
// its shots split.
describe('lists/ShotList group stats', () => {
  const taskStatusMap = new Map([
    ['done', { id: 'done', short_name: 'done', color: 'green', is_done: true }],
    ['wip', { id: 'wip', short_name: 'wip', color: 'blue' }]
  ])

  // One shot per status given, each with its task of the task type.
  const sequence = (name, statusIds) =>
    statusIds.map((statusId, x) => ({
      id: `${name}-${x}`,
      name: `SH${x}`,
      data: {},
      sequence_id: name,
      sequence_name: name,
      tasks: [`task-${name}-${x}`],
      validations: new Map([[taskTypeId, `task-${name}-${x}`]]),
      statusId
    }))

  const mountList = (displayedShots, { shots, getters, props } = {}) => {
    shotStore.cache.result = shots || displayedShots.flat()
    return mountEntityList(ShotList, {
      getters: {
        currentProduction: production,
        displayedShotsCount: displayedShots.flat().length,
        shotFilledColumns: filledColumns,
        taskMap: new Map(
          shotStore.cache.result.map(({ tasks: [id], statusId }) => [
            id,
            { id, task_type_id: taskTypeId, task_status_id: statusId }
          ])
        ),
        taskStatusMap,
        ...getters
      },
      props: {
        displaySettings: { showInfos: true, showSectionStats: true },
        displayedShots,
        ...props
      }
    })
  }

  const bars = wrapper =>
    wrapper
      .findAll('.datatable-type-header')
      .map(header =>
        header.findAllComponents(StatsBar).map(bar => bar.props('data'))
      )

  afterEach(() => {
    shotStore.cache.result = []
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    localStorage.clear()
  })

  test('counts the statuses of a sequence under its task type', async () => {
    const wrapper = await mountList([
      sequence('SQ01', ['done', 'wip', 'done']),
      sequence('SQ02', ['wip'])
    ])

    expect(bars(wrapper)).toEqual([
      [
        [
          ['done', 2, 'green', true],
          ['wip', 1, 'blue', false]
        ]
      ],
      [[['wip', 1, 'blue', false]]]
    ])
    expect(wrapper.findComponent(StatsBar).props('compact')).toBe(true)
  })

  // The list loads its rows page after page: the bar is the one of the
  // whole sequence from the first page.
  // The global $t mock gives the key: the deleted group says what it counts.
  test('tells the deleted shots of a sequence apart in their header', async () => {
    const [kept, removed] = sequence('SQ01', ['done', 'wip'])
    const deleted = { ...removed, canceled: true }
    const wrapper = await mountList([[kept], [deleted]])

    expect(
      wrapper
        .findAll('.datatable-type-header th')
        .map(header => header.text().replace(/\s+/g, ' '))
    ).toEqual(['SQ01 (1)', 'SQ01 (entities.deleted_count)'])
    expect(
      wrapper
        .findAll('.datatable-type-header .group-name')
        .map(name => name.classes('is-deleted'))
    ).toEqual([false, true])
  })

  test('counts the shots the list has not loaded yet', async () => {
    const shots = sequence('SQ01', ['done', 'wip', 'wip'])
    const wrapper = await mountList([shots.slice(0, 1)], { shots })

    expect(bars(wrapper)).toEqual([
      [
        [
          ['done', 1, 'green', true],
          ['wip', 2, 'blue', false]
        ]
      ]
    ])
  })

  test('follows the status of a task that changes', async () => {
    const shots = sequence('SQ01', ['done', 'wip'])
    shotStore.cache.result = shots
    const taskMap = reactive(
      new Map(
        shots.map(({ tasks: [id], statusId }) => [
          id,
          { id, task_type_id: taskTypeId, task_status_id: statusId }
        ])
      )
    )
    const wrapper = await mountList([shots], { getters: { taskMap } })

    taskMap.get('task-SQ01-1').task_status_id = 'done'
    await nextTick()

    expect(bars(wrapper)).toEqual([[[['done', 2, 'green', true]]]])
  })

  // A display setting, off until the user asks for the bars.
  test('shows no bar while the display setting is off', async () => {
    const wrapper = await mountList([sequence('SQ01', ['done'])], {
      props: { displaySettings: { showInfos: true } }
    })

    expect(bars(wrapper)).toEqual([[]])
    expect(groupHeaderSpan(wrapper)).toBe(columnCounts(wrapper).row)
  })

  test('leaves the canceled shots out of the count', async () => {
    const shots = sequence('SQ01', ['done', 'wip'])
    shots[1].canceled = true
    const wrapper = await mountList([shots])

    expect(bars(wrapper)).toEqual([[[['done', 1, 'green', true]]]])
  })

  // The bar of a task type stands in the column of that task type, whatever
  // columns come before it.
  test('gives the header of a sequence one cell per column', async () => {
    const wrapper = await mountList([sequence('SQ01', ['done'])], {
      getters: { isFrames: true, isFrameIn: true }
    })

    expect(groupHeaderSpan(wrapper)).toBe(columnCounts(wrapper).row)
    const header = wrapper.find('.datatable-type-header')
    const bar = [...header.element.children].findIndex(cell =>
      cell.querySelector('stats-bar-stub')
    )
    const row = wrapper.find('tr.datatable-row')
    const cell = [...row.element.children].findIndex(
      cell => cell.tagName === 'VALIDATION-CELL-STUB'
    )
    expect(
      [...header.element.children]
        .slice(0, bar)
        .reduce((span, cell) => span + cell.colSpan, 0)
    ).toBe(cell)
  })

  test('keeps the bar of a sticky task type in its sticky column', async () => {
    stubHeaderWidths()
    stickColumns('shot')
    const wrapper = await mountList([sequence('SQ01', ['done'])], {
      getters: { shotMetadataDescriptors: [descriptor] }
    })

    expect(groupHeaderSpan(wrapper)).toBe(columnCounts(wrapper).row)
    const header = wrapper.find('.datatable-type-header')
    // The name and the sticky descriptor, then the sticky task type.
    expect(header.find('th').attributes('colspan')).toBe('2')
    const cell = header.findAll('td')[0]
    expect(cell.findComponent(StatsBar).exists()).toBe(true)
    expect(cell.element.style.left).toBe('320px')
  })
})

// The chevron of a sequence folds its shots under its header, the button of
// the head of the table folds every sequence.
describe('lists/ShotList collapsed sequences', () => {
  const sequence = (name, count) =>
    Array.from({ length: count }, (_, x) => ({
      id: `${name}-${x}`,
      name: `SH${x}`,
      data: {},
      sequence_id: name,
      sequence_name: name,
      validations: new Map([[taskTypeId, `task-${name}-${x}`]])
    }))

  const mountList = () => {
    const displayedShots = [sequence('SQ01', 2), sequence('SQ02', 2)]
    return mountEntityList(ShotList, {
      getters: {
        currentProduction: production,
        displayedShotsCount: 4,
        shotFilledColumns: filledColumns
      },
      props: { displayedShots },
      // The button of the head is in a slot of the name header.
      stubs: { SortableFieldHeader: false }
    })
  }

  const rowIds = wrapper =>
    wrapper.findAll('tr.datatable-row').map(row => row.attributes('data-id'))

  const toggles = wrapper =>
    wrapper.findAll('.datatable-type-header .group-toggle')

  const expanded = wrapper =>
    toggles(wrapper).map(toggle => toggle.attributes('aria-expanded'))

  test('folds the shots of a sequence under its header, and back', async () => {
    const wrapper = await mountList()
    expect(expanded(wrapper)).toEqual(['true', 'true'])
    expect(toggles(wrapper)[0].attributes('title')).toBe('main.collapse')

    await toggles(wrapper)[0].trigger('click')

    expect(rowIds(wrapper)).toEqual(['SQ02-0', 'SQ02-1'])
    expect(
      wrapper.findAll('.datatable-type-header').map(header => header.text())
    ).toEqual(['SQ01', 'SQ02'])
    expect(expanded(wrapper)).toEqual(['false', 'true'])
    expect(toggles(wrapper)[0].attributes('title')).toBe('main.expand')

    await toggles(wrapper)[0].trigger('click')

    expect(rowIds(wrapper)).toHaveLength(4)
  })

  test('gives the number of shots of a sequence by its name, the ones not loaded yet included', async () => {
    shotStore.cache.result = [...sequence('SQ01', 2), ...sequence('SQ02', 5)]
    const wrapper = await mountList()

    expect(
      wrapper
        .findAll('.datatable-type-header')
        .map(header => header.text().replace(/\s+/g, ' '))
    ).toEqual(['SQ01 (2)', 'SQ02 (5)'])
    shotStore.cache.result = []
  })

  test('folds a sequence on a click on its name, and back', async () => {
    const wrapper = await mountList()
    const name = wrapper.find('.datatable-type-header .pointer')

    await name.trigger('click')
    expect(expanded(wrapper)).toEqual(['false', 'true'])

    await name.trigger('click')
    expect(expanded(wrapper)).toEqual(['true', 'true'])
  })

  test('folds every sequence from the head of the table, and back', async () => {
    const wrapper = await mountList()
    const button = () => wrapper.find('thead .collapse-all')
    expect(button().attributes('title')).toBe('main.collapse_all')
    expect(button().attributes('icon')).toBe('collapse')

    await button().trigger('click')

    expect(rowIds(wrapper)).toEqual([])
    expect(expanded(wrapper)).toEqual(['false', 'false'])
    expect(button().attributes('title')).toBe('main.expand_all')
    expect(button().attributes('icon')).toBe('expand')

    await button().trigger('click')

    expect(rowIds(wrapper)).toHaveLength(4)
    expect(button().attributes('icon')).toBe('collapse')
  })
})
