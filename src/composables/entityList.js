/*
 * Shared logic of the entity lists (assets, shots, sequences, episodes,
 * edits): column menus, sticky columns, task selection grid, metadata
 * edition and drag browsing. Composition API counterpart of the former
 * entity_list, selection and descriptors mixins.
 *
 * The list template owns the refs this composable reads: `body`,
 * `th-name`, `th-episode`, the header menus (`headerMenu`,
 * `headerMetadataMenu`, `headerFieldMenu`), the sticky headers
 * (`editor-${j}`, `validation-${j}`) and the validation cells
 * (`validation-${i}-${j}`), which only the scroll to a cell reads.
 *
 * The lists of groups (assets, shots) render the rows of `rowsWindow` only:
 * each row carries its entity id in `data-id`, and the table the `datatable`
 * class.
 */
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUpdated,
  provide,
  reactive,
  ref,
  watch
} from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import {
  addEvents,
  getClientX,
  getClientY,
  pauseEvent,
  removeEvents
} from '@/composables/dom'
import { isBehindModal } from '@/composables/modal'
import colors from '@/lib/colors'
import { getMetadataEventValue, getMetadataFieldValue } from '@/lib/descriptors'
import { isCaretMoveOnMac } from '@/lib/keyboard'
import { getRowTop, getRowsWindow } from '@/lib/listwindow'
import preferences from '@/lib/preferences'
import { computeStats, getChartData } from '@/lib/stats'
import stringHelpers from '@/lib/string'
import assetStore from '@/store/modules/assets'
import editStore from '@/store/modules/edits'
import episodeStore from '@/store/modules/episodes'
import sequenceStore from '@/store/modules/sequences'
import shotStore from '@/store/modules/shots'

const ENTITY_STORES = {
  asset: assetStore,
  edit: editStore,
  episode: episodeStore,
  sequence: sequenceStore,
  shot: shotStore
}

const HEADER_MENUS = ['headerMenu', 'headerMetadataMenu', 'headerFieldMenu']

const HEADER_MENU_OFFSET = { left: -3, top: 4 }

// The window of rendered rows moves by steps, and runs a step past the view
// on both sides: a render every few rows scrolled, not at every pixel.
const WINDOW_STEP = 200

// How far a press may slip, in pixels, and still be a click.
const BROWSING_CLICK_TOLERANCE = 5

// The field that holds the group of an entity, in the lists that have groups.
const GROUP_FIELDS = { asset: 'asset_type_id', shot: 'sequence_id' }

const getWindowRange = (scrollTop, height) => ({
  top: (Math.floor(scrollTop / WINDOW_STEP) - 1) * WINDOW_STEP,
  bottom: (Math.ceil((scrollTop + height) / WINDOW_STEP) + 1) * WINDOW_STEP
})

const getHeaderCell = event => event.target.closest('th')

const getWidth = element => element.getBoundingClientRect().width

export const hideHeaderMenus = (menus, exceptName = null) => {
  Object.entries(menus)
    .filter(([name]) => name !== exceptName)
    .forEach(([, menuEl]) => menuEl?.classList.add('hidden'))
}

/*
 * Shows the named menu under the header of the event, or hides it when
 * the same column is clicked again. `menus` maps each menu name to its
 * element.
 */
export const showHeaderMenuAt = (
  menus,
  name,
  event,
  getHeaderElement,
  offset = {},
  isSameColumn = false
) => {
  const menuEl = menus[name]
  if (!menuEl) return
  if (!event || (!menuEl.classList.contains('hidden') && isSameColumn)) {
    menuEl.classList.add('hidden')
    return
  }

  hideHeaderMenus(menus, name)
  menuEl.classList.remove('hidden')

  const headerBox = getHeaderElement(event).getBoundingClientRect()
  const left = headerBox.left + (offset.left || 0)
  const top = headerBox.bottom + (offset.top || 0)
  const width = Math.max(100, headerBox.width - 1)
  menuEl.style.left = `${left}px`
  menuEl.style.top = `${top}px`
  menuEl.style.width = `${width}px`
}

/*
 * Left offset of each sticky column: the full width of the columns before
 * it, from the template refs of the headers.
 */
export const getStickyOffsets = (refs, { metadataCount, validationCount }) => {
  const nameWidth = refs['th-name'] ? getWidth(refs['th-name']) : 0
  let offset = nameWidth
  if (refs['th-episode']) offset += getWidth(refs['th-episode'])
  const offsets = {}
  const place = (prefix, count) => {
    Array.from({ length: count }).forEach((_, index) => {
      const key = `${prefix}-${index}`
      offsets[key] = offset
      offset += getWidth(refs[key][0].$el)
    })
  }
  place('editor', metadataCount)
  place('validation', validationCount)
  return { nameWidth, offsets }
}

const EDITABLE_SELECTOR = 'input:not([type="checkbox"]), select, textarea'

const getEditor = cell => cell.querySelector(EDITABLE_SELECTOR)

// The items after `start`, in steps of `step` and wrapping around.
const cycleFrom = (items, start, step) =>
  Array.from({ length: items.length - 1 }, (_, n) => {
    const distance = step * (n + 1)
    return items[(start + distance + items.length * (n + 1)) % items.length]
  })

/*
 * Arrow key navigation between the editors of a table: the next cell of
 * the row holding an editor, or the cell of the same column in the next
 * row holding one, wrapping around. Null when there is none.
 */
export const getNextEditableCell = (cell, key) => {
  const row = cell.parentElement
  const cells = Array.from(row.children)
  const column = cells.indexOf(cell)
  if (['ArrowLeft', 'ArrowRight'].includes(key)) {
    const step = key === 'ArrowRight' ? 1 : -1
    return cycleFrom(cells, column, step).find(getEditor) || null
  }
  if (['ArrowUp', 'ArrowDown'].includes(key)) {
    const rows = Array.from(row.parentElement.children)
    const step = key === 'ArrowDown' ? 1 : -1
    return (
      cycleFrom(rows, rows.indexOf(row), step)
        .map(nextRow => nextRow.children[column])
        .find(nextCell => nextCell && getEditor(nextCell)) || null
    )
  }
  return null
}

/*
 * Options:
 * - type: 'asset' | 'edit' | 'episode' | 'sequence' | 'shot'
 * - props: the list props (displaySettings, validationColumns, isLoading,
 *   departmentFilter)
 * - emit: the list emit
 * - entities: ref of the displayed entities, grouped for assets and shots,
 *   whose lists render the rows around the view only (`rowsWindow`)
 * - isEntityShown: whether the display settings show an entity of the store
 *   result, which Select column and unselectTask go through
 * - isCellSelectable: whether the cell of an entity in a task type column
 *   can be selected, which Select column goes through too
 * - filledColumns: ref of the columns holding at least one task
 * - metadataDescriptors: ref of the production descriptors of the type
 * - metadataDisplayHeaders: the initial column display switches
 * - isEmptyList: ref
 * - onScrollEnd: called when the body is scrolled near its end
 */
export const useEntityList = ({
  type,
  props,
  emit,
  entities,
  isEntityShown = () => true,
  isCellSelectable = () => true,
  filledColumns,
  metadataDescriptors,
  metadataDisplayHeaders: initialDisplayHeaders = {},
  isEmptyList,
  onScrollEnd = null
}) => {
  const instance = getCurrentInstance()
  const route = useRoute()
  const router = useRouter()
  const store = useStore()

  const Type = stringHelpers.capitalize(type)
  const isGrouped = ['asset', 'shot'].includes(type)
  // The refs object is replaced on the first ref set: read it each time.
  const getRef = name => instance.refs[name]
  const getBody = () => getRef('body')
  const getMenus = () =>
    Object.fromEntries(HEADER_MENUS.map(name => [name, getRef(name)?.$el]))

  // State
  // --------------------------------------------------------------------------

  const columnSelectorDisplayed = ref(false)
  const hiddenColumns = reactive({})
  const lastHeaderMenuDisplayed = ref(null)
  const lastMetadataHeaderMenuDisplayed = ref(null)
  const metadataDisplayHeaders = ref({ ...initialDisplayHeaders })
  const nameWidth = ref(0)
  const offsets = ref({})
  const headHeight = ref(0)
  // Until a row is measured. A row counted too small only renders a few more.
  const rowHeight = ref(40)
  const groupHeaderHeight = ref(51)
  const groupSpans = ref({ head: 1, infos: 0 })
  // The groups whose rows are folded under their header, by id.
  const collapsedGroupIds = ref(new Set())
  // jsdom lays nothing out: the height of the window stands for the view.
  const windowRange = ref(getWindowRange(0, window.innerHeight))
  const shiftKeyPressed = ref(false)
  const stickedColumns = ref({})

  let lastFieldHeaderMenuDisplayed = null
  let lastFieldHeaderMenuLabel = null
  let lastSelection = null
  let lineIndex = {}
  let lineIndexRef = null
  let isBrowsingX = false
  let isBrowsingY = false
  let hasBrowsed = false
  let initialClientX = null
  let initialClientY = null
  let browsingOrigin = null
  let stickyHeaders = new Set()
  let stickyHeadersObserver = null
  let rowsObserver = null
  // Out of the reactive state: a measure changes no row already rendered.
  const rowHeights = new Map()

  // Computed
  // --------------------------------------------------------------------------

  const currentProduction = computed(() => store.getters.currentProduction)
  const isCurrentUserManager = computed(
    () => store.getters.isCurrentUserProductionManager
  )
  const isCurrentUserSupervisor = computed(
    () => store.getters.isCurrentUserProductionSupervisor
  )
  const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
  const selectedTasks = computed(() => store.getters.selectedTasks)
  const taskMap = computed(() => store.getters.taskMap)
  const taskTypeMap = computed(() => store.getters.taskTypeMap)
  const user = computed(() => store.getters.user)
  const sorting = computed(() => store.getters[`${type}Sorting`])
  const selectionGrid = computed(() => store.getters[`${type}SelectionGrid`])
  const selectedEntities = computed(() => store.getters[`selected${Type}s`])

  const localStorageStickKey = computed(
    () => `stick-${type}s-${currentProduction.value?.id}`
  )

  const activeFieldSort = computed(() => {
    const current = sorting.value?.[0]
    return current && current.type === 'field' ? current : null
  })
  provide('activeFieldSort', activeFieldSort)

  const visibleMetadataDescriptors = computed(() =>
    metadataDescriptors.value.filter(descriptor => {
      const header = metadataDisplayHeaders.value[descriptor.field_name]
      return header === undefined || header
    })
  )

  const nonStickedVisibleMetadataDescriptors = computed(() =>
    visibleMetadataDescriptors.value.filter(
      descriptor =>
        !stickedColumns.value[descriptor.id] &&
        metadataDescriptorIsInDepartmentFilter(descriptor)
    )
  )

  const stickedVisibleMetadataDescriptors = computed(() =>
    visibleMetadataDescriptors.value.filter(
      descriptor =>
        stickedColumns.value[descriptor.id] &&
        metadataDescriptorIsInDepartmentFilter(descriptor)
    )
  )

  const displayedValidationColumns = computed(() =>
    props.validationColumns.filter(
      columnId =>
        filledColumns.value[columnId] &&
        (!hiddenColumns[columnId] || props.displaySettings.showInfos)
    )
  )

  const nonStickedDisplayedValidationColumns = computed(() =>
    displayedValidationColumns.value.filter(
      columnId =>
        !stickedColumns.value[columnId] &&
        validationColumnsIsInDepartmentFilter(columnId)
    )
  )

  const stickedDisplayedValidationColumns = computed(() =>
    displayedValidationColumns.value.filter(
      columnId =>
        stickedColumns.value[columnId] &&
        validationColumnsIsInDepartmentFilter(columnId)
    )
  )

  // The sticky columns can change without any loading state: the task
  // types of the sequence and episode pages arrive once they have loaded.
  const stickyColumnIds = computed(() =>
    [
      ...stickedVisibleMetadataDescriptors.value.map(({ id }) => id),
      ...stickedDisplayedValidationColumns.value
    ].join()
  )

  const isEmptyTask = computed(
    () =>
      !isEmptyList.value &&
      !props.isLoading &&
      props.validationColumns &&
      props.validationColumns.length === 0
  )

  // Shared by the "+" of the name header and the visible columns menu.
  const isMetadataAddAllowed = computed(
    () =>
      (isCurrentUserManager.value || isCurrentUserSupervisor.value) &&
      !props.isLoading
  )

  // Columns
  // --------------------------------------------------------------------------

  const metadataDescriptorIsInDepartmentFilter = descriptor =>
    props.departmentFilter.length === 0 ||
    descriptor.departments.length === 0 ||
    props.departmentFilter.some(d => descriptor.departments.includes(d))

  const validationColumnsIsInDepartmentFilter = columnId => {
    const departmentId = taskTypeMap.value.get(columnId)?.department_id
    return (
      props.departmentFilter.length === 0 ||
      departmentId === null ||
      props.departmentFilter.includes(departmentId)
    )
  }

  const buildHideKey = columnId =>
    `column-${currentProduction.value.id}-${columnId}`

  const initHiddenColumns = () => {
    props.validationColumns.forEach(columnId => {
      hiddenColumns[columnId] =
        localStorage.getItem(buildHideKey(columnId)) === 'true'
    })
  }

  const hideColumn = columnId => {
    const key = buildHideKey(columnId)
    const isColumnHidden = localStorage.getItem(key) !== 'true'
    localStorage.setItem(key, isColumnHidden)
    hiddenColumns[columnId] = isColumnHidden
    return isColumnHidden
  }

  const toggleStickedColumns = columnId => {
    stickedColumns.value = {
      ...stickedColumns.value,
      [columnId]: !stickedColumns.value[columnId]
    }
    preferences.setObjectPreference(
      localStorageStickKey.value,
      stickedColumns.value
    )
  }

  const getBackground = color => colors.hexToRGBa(color, 0.08)

  const getValidationStyle = columnId => {
    const taskType = taskTypeMap.value.get(columnId)
    if (!taskType) return {}
    return {
      'border-left': `1px solid ${taskType.color}`,
      background: getBackground(taskType.color)
    }
  }

  const toggleColumnSelector = () => {
    columnSelectorDisplayed.value = !columnSelectorDisplayed.value
  }

  const isMetadataColumnEditAllowed = descriptorId => {
    if (typeof descriptorId !== 'string') return false
    if (isCurrentUserManager.value) return true
    if (!isCurrentUserSupervisor.value) return false

    const descriptor = visibleMetadataDescriptors.value.find(
      descriptor => descriptor.id === descriptorId
    )
    if (!descriptor) return false
    const departments = user.value.departments
    if (!departments.length) return true
    if (descriptor.departments.length !== departments.length) return false
    return departments.every(department =>
      descriptor.departments.includes(department)
    )
  }

  // Group header
  // --------------------------------------------------------------------------

  const getGroupId = group => group[0]?.[GROUP_FIELDS[type]]

  const isGroupCollapsed = group =>
    collapsedGroupIds.value.has(getGroupId(group))

  const areAllGroupsCollapsed = computed(() => {
    const groups = (entities.value || []).filter(group => group.length)
    return groups.length > 0 && groups.every(isGroupCollapsed)
  })

  // A string: it changes only when another group comes into the view, not
  // at each step of the window.
  const shownGroupIds = computed(() =>
    rowsWindow.value.sections.map(({ group }) => getGroupId(group)).join()
  )

  // The statuses of the groups in the view, task type by task type, counted
  // over every entity the search keeps: the rows not loaded yet are in the
  // cache only, so the count follows the list given. The groups out of the
  // view are left out: every task read here is watched for a change.
  const groupStats = computed(() => {
    const groupIds = new Set(shownGroupIds.value.split(','))
    return entities.value
      ? computeStats(
          getColumnRows().filter(entity =>
            groupIds.has(entity[GROUP_FIELDS[type]])
          ),
          GROUP_FIELDS[type],
          store.getters.taskStatusMap,
          store.getters.taskMap
        )
      : {}
  })

  const getGroupStats = (group, columnId) =>
    getChartData(groupStats.value, getGroupId(group), columnId)

  // The header of a group has a cell under each task type and spans the
  // other columns: those are counted in the head of the table, whatever
  // columns the list shows.
  const updateGroupSpans = () => {
    const cells = getRef('th-name')?.parentElement.children.length
    if (!isGrouped || !cells) return
    const head =
      1 +
      (getRef('th-episode') ? 1 : 0) +
      stickedVisibleMetadataDescriptors.value.length
    const infos =
      cells -
      head -
      stickedDisplayedValidationColumns.value.length -
      nonStickedDisplayedValidationColumns.value.length -
      1
    if (head !== groupSpans.value.head || infos !== groupSpans.value.infos) {
      groupSpans.value = { head, infos }
    }
  }

  // Sticky offsets
  // --------------------------------------------------------------------------

  const updateOffsets = () => {
    if (props.isLoading) return
    nextTick(() => {
      const sticky = getStickyOffsets(instance.refs, {
        metadataCount: stickedVisibleMetadataDescriptors.value.length,
        validationCount: stickedDisplayedValidationColumns.value.length
      })
      nameWidth.value = sticky.nameWidth
      offsets.value = sticky.offsets
      headHeight.value = getRef('th-name')?.offsetHeight || 0
    })
  }

  // A sticky header resized by a drag or by its content moves the next
  // sticky columns.
  const observeStickyHeaders = () => {
    if (!stickyHeadersObserver) return
    const headers = new Set(
      [
        getRef('th-name'),
        getRef('th-episode'),
        ...stickedVisibleMetadataDescriptors.value.map(
          (descriptor, j) => getRef(`editor-${j}`)?.[0]?.$el
        ),
        ...stickedDisplayedValidationColumns.value.map(
          (columnId, j) => getRef(`validation-${j}`)?.[0]?.$el
        )
      ].filter(Boolean)
    )
    stickyHeaders.forEach(header => {
      if (!headers.has(header)) stickyHeadersObserver.unobserve(header)
    })
    headers.forEach(header => {
      if (!stickyHeaders.has(header)) stickyHeadersObserver.observe(header)
    })
    stickyHeaders = headers
  }

  // Rows window
  // --------------------------------------------------------------------------

  const rowsLayout = {
    get headerHeight() {
      return groupHeaderHeight.value
    },
    getRowHeight: entity => rowHeights.get(entity.id) ?? rowHeight.value,
    isCollapsed: isGroupCollapsed
  }

  const rowsWindow = computed(() =>
    isGrouped
      ? getRowsWindow(entities.value, { ...windowRange.value, ...rowsLayout })
      : { before: 0, sections: [], after: 0 }
  )

  const updateWindow = () => {
    const body = getBody()
    if (!isGrouped || !body) return
    const range = getWindowRange(
      body.scrollTop,
      body.clientHeight || window.innerHeight
    )
    const { top, bottom } = windowRange.value
    if (range.top !== top || range.bottom !== bottom) windowRange.value = range
  }

  // The rows keep the height they had once out of the window: the spacers
  // take their exact place, and the rows of the view stay where they are.
  const measureRows = () => {
    const body = getBody()
    const rows = Array.from(body?.querySelectorAll('tr[data-id]') || [])
      .map(row => {
        const { height, bottom } = row.getBoundingClientRect()
        return { id: row.dataset.id, height, bottom }
      })
      // a list not laid out has nothing to measure
      .filter(({ height }) => height)
    if (!rows.length) return
    const header = body.querySelector('.datatable-type-header')
    const viewTop = body.getBoundingClientRect().top + headHeight.value
    if (rowHeights.size === 0) {
      // The rows not rendered yet count as tall as most of these.
      const heights = rows.map(({ height }) => height).sort((a, b) => a - b)
      rowHeight.value = heights[heights.length >> 1]
      if (header)
        groupHeaderHeight.value = header.getBoundingClientRect().height
    } else {
      // A row above the view taller than counted pushes the view down. Under
      // a pixel, the scroll is left alone: setting it stops a smooth scroll.
      const shift = rows
        .filter(({ bottom }) => bottom <= viewTop)
        .reduce(
          (sum, { id, height }) =>
            sum + height - rowsLayout.getRowHeight({ id }),
          0
        )
      if (Math.abs(shift) >= 1) body.scrollTop += shift
    }
    rows.forEach(({ id, height }) => rowHeights.set(id, height))
  }

  // Brings a row the window leaves out under the header of its group.
  const showRow = x => {
    if (!isGrouped) return
    // A row folded under its header comes out with its group.
    const groupId = entities.value.flat()[x]?.[GROUP_FIELDS[type]]
    if (collapsedGroupIds.value.has(groupId)) {
      collapsedGroupIds.value = new Set(
        [...collapsedGroupIds.value].filter(id => id !== groupId)
      )
    }
    const top = getRowTop(entities.value, x, rowsLayout)
    const range = windowRange.value
    if (top === null || (top >= range.top && top < range.bottom)) return
    setScrollPosition(top - groupHeaderHeight.value)
  }

  // Asks for the next rows until they reach past the view: collapsed rows
  // have no height, and a list that cannot scroll asks for nothing more.
  const loadToViewEnd = async (scrollTop = getBody()?.scrollTop) => {
    const body = getBody()
    if (!onScrollEnd || !body) return
    if (body.scrollHeight - body.offsetHeight >= scrollTop + 100) return
    const count = entities.value.flat().length
    onScrollEnd()
    await nextTick()
    if (entities.value.flat().length > count) loadToViewEnd()
  }

  // Collapsed groups
  // --------------------------------------------------------------------------

  const setCollapsedGroups = (groupIds, top) => {
    collapsedGroupIds.value = groupIds
    if (getBody()?.scrollTop > top) setScrollPosition(top)
    nextTick(() => loadToViewEnd())
  }

  // A header stuck over its rows goes back to its place: the next groups
  // would take the view.
  const toggleGroup = group => {
    const groupId = getGroupId(group)
    const groupIds = new Set(collapsedGroupIds.value)
    if (!groupIds.delete(groupId)) groupIds.add(groupId)
    const x = entities.value.flat().indexOf(group[0])
    setCollapsedGroups(
      groupIds,
      getRowTop(entities.value, x, rowsLayout) - groupHeaderHeight.value
    )
  }

  // The groups of the rows not loaded yet come collapsed too.
  const toggleAllGroups = () => {
    const firstRows = entities.value.map(group => group[0]).filter(Boolean)
    const groupIds = areAllGroupsCollapsed.value
      ? []
      : [...firstRows, ...getColumnRows()].map(
          entity => entity[GROUP_FIELDS[type]]
        )
    setCollapsedGroups(new Set(groupIds), 0)
  }

  // Scroll
  // --------------------------------------------------------------------------

  const setScrollPosition = scrollPosition => {
    if (!getBody()) return
    getBody().scrollTop = scrollPosition
    updateWindow()
  }

  const setScrollLeftPosition = scrollPosition => {
    if (getBody()) getBody().scrollLeft = scrollPosition
  }

  const onBodyScroll = event => {
    const body = getBody()
    if (!body) return
    const position = event.target
    emit('scroll', position.scrollTop)
    updateWindow()
    loadToViewEnd(position.scrollTop)
  }

  // Header menus
  // --------------------------------------------------------------------------

  const showHeaderMenu = (columnId, event) => {
    showHeaderMenuAt(
      getMenus(),
      'headerMenu',
      event,
      getHeaderCell,
      HEADER_MENU_OFFSET,
      lastHeaderMenuDisplayed.value === columnId
    )
    lastHeaderMenuDisplayed.value = columnId
  }

  const showMetadataHeaderMenu = (columnId, event) => {
    showHeaderMenuAt(
      getMenus(),
      'headerMetadataMenu',
      event,
      getHeaderCell,
      HEADER_MENU_OFFSET,
      lastMetadataHeaderMenuDisplayed.value === columnId
    )
    lastMetadataHeaderMenuDisplayed.value = columnId
  }

  const showFieldHeaderMenu = (fieldName, label, event) => {
    showHeaderMenuAt(
      getMenus(),
      'headerFieldMenu',
      event,
      getHeaderCell,
      HEADER_MENU_OFFSET,
      lastFieldHeaderMenuDisplayed === fieldName
    )
    lastFieldHeaderMenuDisplayed = fieldName
    if (label !== undefined) lastFieldHeaderMenuLabel = label
  }

  const onHeaderMenuDocumentClick = event => {
    if (
      event.target.closest('.header-menu') ||
      event.target.closest('.header-icon')
    ) {
      return
    }
    hideHeaderMenus(getMenus())
  }

  const onHeaderMenuDocumentKeyDown = event => {
    if (event.key !== 'Escape') return
    const menus = getMenus()
    const isMenuOpen = Object.values(menus).some(
      menuEl => menuEl && !menuEl.classList.contains('hidden')
    )
    if (isMenuOpen) {
      // Tells isFreeEscape the key is taken: the menus are hidden by the
      // time the page listener runs.
      event.preventDefault()
      hideHeaderMenus(menus)
    }
  }

  const onSortByFieldClicked = () => {
    const column = lastFieldHeaderMenuDisplayed
    const current = sorting.value?.[0]
    const ascending =
      current && current.type === 'field' && current.column === column
        ? !current.ascending
        : true
    emit('change-sort', {
      type: 'field',
      column,
      name: lastFieldHeaderMenuLabel,
      ascending
    })
    showFieldHeaderMenu(column)
  }

  const onSortByTaskTypeClicked = () => {
    const taskTypeId = lastHeaderMenuDisplayed.value
    emit('change-sort', {
      type: 'status',
      column: taskTypeId,
      name: taskTypeMap.value.get(taskTypeId)?.name || ''
    })
    showHeaderMenu()
  }

  const onSortByMetadataClicked = () => {
    const column = currentProduction.value.descriptors.find(
      descriptor => descriptor.id === lastMetadataHeaderMenuDisplayed.value
    )
    emit('change-sort', {
      type: 'metadata',
      column: column.field_name,
      name: column.name,
      data_type: column.data_type
    })
    showMetadataHeaderMenu()
  }

  const onMinimizeColumnToggled = () => {
    hideColumn(lastHeaderMenuDisplayed.value)
    showHeaderMenu()
  }

  const onDeleteAllTasksClicked = () => {
    emit('delete-all-tasks', lastHeaderMenuDisplayed.value)
    showHeaderMenu()
  }

  const stickColumnClicked = () => {
    toggleStickedColumns(lastHeaderMenuDisplayed.value)
    showHeaderMenu()
  }

  const metadataStickColumnClicked = event => {
    toggleStickedColumns(lastMetadataHeaderMenuDisplayed.value)
    showMetadataHeaderMenu(lastMetadataHeaderMenuDisplayed.value, event)
  }

  const onAddMetadataClicked = () => emit('add-metadata')

  const onEditMetadataClicked = () => {
    emit('edit-metadata', lastMetadataHeaderMenuDisplayed.value)
    showMetadataHeaderMenu()
  }

  const onDeleteMetadataClicked = () => {
    emit('delete-metadata', lastMetadataHeaderMenuDisplayed.value)
    showMetadataHeaderMenu()
  }

  // Task selection
  // --------------------------------------------------------------------------

  // The rendered cell, which the scroll reads the place of: a row out of the
  // window has none.
  const getValidationCell = (x, y) => getRef(`validation-${x}-${y}`)?.[0]

  // The rows and the columns of the selection grid, the stuck columns first.
  const getGrid = () => ({
    rows: entities.value.flat(),
    columnIds: [
      ...stickedDisplayedValidationColumns.value,
      ...nonStickedDisplayedValidationColumns.value
    ]
  })

  // What a cell of the grid hands to the selection, null out of the grid.
  const getGridCell = ({ rows, columnIds }, x, y) => {
    const entity = rows[x]
    const columnId = columnIds[y]
    if (!entity || !columnId) return null
    return {
      entity,
      column: taskTypeMap.value.get(columnId),
      task: taskMap.value.get(entity.validations?.get(columnId)) || null,
      selectable: isCellSelectable(entity, columnId),
      x,
      y
    }
  }

  // Each cell reads its own key of the grid: read from the template of the
  // list, the grid rendered every row at each click.
  provide('isCellSelected', (x, y, sticked) => {
    const columnOffset = sticked
      ? 0
      : stickedDisplayedValidationColumns.value.length
    return selectionGrid.value.has(`${x}-${y + columnOffset}`)
  })

  // The start of the Alt+arrows and of the Shift+click ranges, a click or a
  // link, stays on its entity, whichever row a new one moved it to, and
  // leaves with it: a search can take it out of the list. A cell with no
  // entity has no row to follow, and keeps its own.
  const getLastSelection = () => {
    if (!lastSelection) return null
    if (!lastSelection.entityId) return lastSelection
    const rows = entities.value.flat()
    const x = rows.findIndex(({ id }) => id === lastSelection.entityId)
    return x > -1 ? { ...lastSelection, x } : null
  }

  // Column of a task type in the selection grid, -1 when it is not
  // displayed: the stuck columns come first.
  const getColumnIndexInGrid = taskTypeId => {
    const stickedIndex =
      stickedDisplayedValidationColumns.value.indexOf(taskTypeId)
    if (stickedIndex > -1) return stickedIndex
    const nonStickedIndex =
      nonStickedDisplayedValidationColumns.value.indexOf(taskTypeId)
    if (nonStickedIndex === -1) return -1
    return nonStickedIndex + stickedDisplayedValidationColumns.value.length
  }

  // Rows of the list, the rows not loaded yet included, which Select column
  // numbers in the grid.
  const getColumnRows = () =>
    ENTITY_STORES[type].cache.result.filter(entity => isEntityShown(entity))

  // Row of an entity in the selection grid, -1 when it is not displayed: a
  // row not loaded yet keeps the number Select column gave it.
  const getRowIndexInGrid = entityId => {
    const x = entities.value.flat().findIndex(({ id }) => id === entityId)
    if (x > -1) return x
    return getColumnRows().findIndex(({ id }) => id === entityId)
  }

  /*
   * Writes the selected task id in the url query string, or removes it
   * when 0 or more than 1 task is selected.
   */
  const updateTaskInQuery = () => {
    const taskId =
      nbSelectedTasks.value === 1
        ? Array.from(selectedTasks.value.keys())[0]
        : undefined
    router.push({ query: { ...route.query, task_id: taskId } })
  }

  const scrollToCell = (x, y) => {
    if (nbSelectedTasks.value <= 0) return
    showRow(x)
    nextTick(() => {
      const validationCell = getValidationCell(x, y)
      if (!validationCell) return
      const margin = 20
      const headers = document.querySelectorAll(
        '.datatable-head .datatable-row-header'
      )
      const stickyHeaderWidth = Array.from(headers).reduce(
        (width, header) => width + header.offsetWidth,
        0
      )
      const body = getBody()
      const rect = validationCell.$el.getBoundingClientRect()
      const listRect = body.getBoundingClientRect()
      // The head sticks over the rows, and the header of a group under it.
      const top =
        listRect.top +
        headHeight.value +
        (isGrouped ? groupHeaderHeight.value : 0)
      const isBelow = rect.bottom > listRect.bottom - margin
      const isAbove = rect.top < top + margin
      const isRight = rect.x + rect.width > listRect.width
      const isLeft = rect.x < stickyHeaderWidth + margin

      if (isBelow) {
        const scrollingRequired = rect.bottom - listRect.bottom + margin
        setScrollPosition(body.scrollTop + scrollingRequired)
      } else if (isAbove) {
        const scrollingRequired = top - rect.top + 2 * margin
        setScrollPosition(body.scrollTop - scrollingRequired)
      }

      if (isRight) {
        const scrollingRequired = rect.right - listRect.right + margin
        setScrollLeftPosition(body.scrollLeft + scrollingRequired)
      } else if (isLeft) {
        const scrollingRequired = stickyHeaderWidth - rect.left + 2 * margin
        setScrollLeftPosition(body.scrollLeft - scrollingRequired)
      }
    })
  }

  const onTaskSelected = (info, sticked) => {
    if (!store.getters.clientAccess.isTaskPanelVisible) return
    const columnOffset = stickedDisplayedValidationColumns.value.length
    const validationInfo = sticked
      ? info
      : { ...info, y: info.y + columnOffset }
    const selection = []
    emit('keep-task-panel-open', true)
    if (validationInfo.isShiftKey) {
      const anchor = getLastSelection()
      if (anchor) {
        const startX = Math.min(anchor.x, validationInfo.x)
        const endX = Math.max(anchor.x, validationInfo.x)
        const startY = Math.min(anchor.y, validationInfo.y)
        const endY = Math.max(anchor.y, validationInfo.y)

        const grid = getGrid()
        for (let i = startX; i <= endX; i++) {
          for (let j = startY; j <= endY; j++) {
            const cell = getGridCell(grid, i, j)
            const isSelectedCell = selectionGrid.value?.has(`${i}-${j}`)
            if (cell?.selectable && !isSelectedCell) {
              const { entity, column, task, x, y } = cell
              selection.push({ entity, column, task, x, y })
            }
          }
        }
        store.commit('ADD_SELECTED_TASK', validationInfo)
      }
    } else if (!validationInfo.isCtrlKey) {
      store.commit('CLEAR_SELECTED_TASKS')
    }
    if (selection.length === 0) {
      store.commit('ADD_SELECTED_TASK', validationInfo)
    } else {
      store.commit('ADD_SELECTED_TASKS', selection)
    }
    updateTaskInQuery()

    if (!validationInfo.isShiftKey && validationInfo.isUserClick) {
      // Kept in grid columns, the stuck ones first: a range may end in the
      // other group.
      const { x, y } = validationInfo
      lastSelection = { x, y, entityId: validationInfo.entity?.id }
      nextTick(() => {
        scrollToCell(x, y)
      })
    }

    nextTick(() => {
      emit('keep-task-panel-open', false)
    })
  }

  const onTaskUnselected = (info, sticked) => {
    const validationInfo = sticked
      ? info
      : { ...info, y: info.y + stickedDisplayedValidationColumns.value.length }
    if (validationInfo.isCtrlKey || nbSelectedTasks.value === 1) {
      store.commit('REMOVE_SELECTED_TASK', validationInfo)
    } else {
      store.commit('CLEAR_SELECTED_TASKS')
      store.commit('ADD_SELECTED_TASK', validationInfo)
    }
    updateTaskInQuery()
  }

  const unselectTask = task => {
    const x = getRowIndexInGrid(task.entity_id)
    const y = getColumnIndexInGrid(task.task_type_id)
    if (x > -1 && y > -1) {
      store.commit('REMOVE_SELECTED_TASK', { task, x, y })
    }
  }

  const onSelectColumn = () => {
    const taskTypeId = lastHeaderMenuDisplayed.value
    const y = getColumnIndexInGrid(taskTypeId)
    // The rows are numbered before the canceled rows and the grayed cells
    // leave: the next rows keep their place in the grid.
    const selection = getColumnRows()
      .map((entity, x) => ({ entity, x }))
      .filter(
        ({ entity }) => !entity.canceled && isCellSelectable(entity, taskTypeId)
      )
      .map(({ entity, x }) => ({
        entity,
        column: taskTypeMap.value.get(taskTypeId),
        // An episode or a sequence received live comes without its tasks.
        task: taskMap.value.get(entity.validations?.get(taskTypeId)),
        x,
        y
      }))

    store.commit('CLEAR_SELECTED_TASKS')
    nextTick(() => {
      store.commit('ADD_SELECTED_TASKS', selection)
      updateTaskInQuery()
      showHeaderMenu()
    })
  }

  /*
   * Selects the task listed in the url query string (task_id field) if
   * present.
   */
  const selectTaskFromQuery = () => {
    const task = taskMap.value.get(route.query.task_id)
    if (!task) return
    const entity = ENTITY_STORES[type].cache[`${type}Map`].get(task.entity_id)
    if (!entity) return

    const list = ['asset', 'shot'].includes(type)
      ? entities.value.flat()
      : entities.value
    const x = list.findIndex(e => e.id === entity.id)
    const y = getColumnIndexInGrid(task.task_type_id)
    if (y > -1) {
      store.commit('ADD_SELECTED_TASK', {
        task,
        entity,
        column: taskTypeMap.value.get(task.task_type_id),
        x,
        y
      })
    }
    // The Alt+arrows go on from the cell of the link, once the list shows its
    // row: getLastSelection finds it.
    lastSelection = y > -1 ? { x, y, entityId: entity.id } : null
  }

  // The first cell a click selects, row by row: a grayed one never answers.
  const findFirstSelectableCell = () => {
    const { rows, columnIds } = getGrid()
    const firstOf = entity =>
      columnIds.findIndex(columnId => isCellSelectable(entity, columnId))
    const x = rows.findIndex(entity => firstOf(entity) > -1)
    return x > -1 ? [x, firstOf(rows[x])] : null
  }

  // What a click on the cell does, in grid columns: the cell of a row out of
  // the window is not rendered.
  const select = (x, y) => {
    const cell = getGridCell(getGrid(), x, y)
    if (cell?.selectable) {
      const info = {
        ...cell,
        isCtrlKey: false,
        isShiftKey: false,
        isUserClick: true
      }
      if (selectionGrid.value.has(`${x}-${y}`)) onTaskUnselected(info, true)
      else onTaskSelected(info, true)
    }
    scrollToCell(x, y)
  }

  const stopEvent = event => {
    const e = event || window.event
    e.stopPropagation()
    e.cancelBubble = true
    e.returnValue = false
  }

  const onKeyUp = event => {
    shiftKeyPressed.value = event.shiftKey
  }

  const onKeyDown = event => {
    shiftKeyPressed.value = event.shiftKey
    if (!event.altKey || ![37, 38, 39, 40].includes(event.keyCode)) return
    // A field out of the list keeps the caret moves of macOS.
    if (isCaretMoveOnMac(event) && !getBody()?.contains(event.target)) return
    // A modal may be asking about the selection, which stays as it is. The key
    // stays caught: Alt+Left would leave the page.
    if (isBehindModal(getBody())) {
      stopEvent(event)
      return
    }
    // With no cell to go on from, every arrow selects the first one a click
    // selects.
    const lastCell = getLastSelection()
    if (!lastCell) {
      const firstCell = findFirstSelectableCell()
      if (firstCell) select(...firstCell)
      stopEvent(event)
      return
    }
    const { x: i, y: j } = lastCell
    const moves = {
      37: [i, j - 1],
      38: [i - 1, j],
      39: [i, j + 1],
      40: [i + 1, j]
    }
    select(...moves[event.keyCode])
    stopEvent(event)
  }

  // Rows
  // --------------------------------------------------------------------------

  // i = line number in entity group and k is the index of the entity group
  const getEntityLineNumber = (groups, i, k) => {
    if (lineIndexRef !== groups) {
      lineIndex = {}
      lineIndexRef = groups
    }
    const key = `${i}-${k}`
    if (lineIndex[key] === undefined) {
      lineIndex[key] =
        i + groups.slice(0, k).reduce((sum, group) => sum + group.length, 0)
    }
    return lineIndex[key]
  }

  const getGroupKey = (group, i, fieldName) => {
    const key = group[0] ? group[0][fieldName] + group[0].canceled : ''
    return `${i}-${key}`
  }

  const onDescriptionChanged = (entry, value) => {
    emit('field-changed', { entry, fieldName: 'description', value })
  }

  const onNumberFieldKeyDown = event => {
    if (['ArrowDown', 'ArrowUp'].includes(event.key)) pauseEvent(event)
  }

  const isValidResolution = entity => {
    if (!entity) return true
    const res = getMetadataFieldValue({ field_name: 'resolution' }, entity)
    if (!res || res.length === 0) return true
    return /\d{3,4}x\d{3,4}/.test(res)
  }

  // Metadata edition
  // --------------------------------------------------------------------------

  const emitMetadataChanged = (entry, descriptor, value) => {
    emit('metadata-changed', { entry, descriptor, value })
  }

  // A change on a selected line applies to every selected line.
  const onMetadataFieldChanged = (entry, descriptor, event) => {
    const value = getMetadataEventValue(descriptor, entry, event)
    if (value === undefined) return
    if (selectedEntities.value?.has(entry.id)) {
      selectedEntities.value.forEach(selected => {
        emitMetadataChanged(selected, descriptor, value)
      })
    } else {
      emitMetadataChanged(entry, descriptor, value)
    }
  }

  // Ctrl + arrow in an editor focuses the editor of the neighbouring cell.
  const onInputKeyUp = event => {
    const cell = event.target.closest('td, th')
    const nextCell = cell && getNextEditableCell(cell, event.key)
    if (!nextCell) return
    getEditor(nextCell).focus()
    return pauseEvent(event)
  }

  // Drag browsing
  // --------------------------------------------------------------------------

  const startBrowsing = event => {
    if (event.target.tagName === 'INPUT') return
    document.body.style.cursor = 'grabbing'
    isBrowsingX = true
    isBrowsingY = true
    initialClientX = getClientX(event)
    initialClientY = getClientY(event)
    browsingOrigin = { x: initialClientX, y: initialClientY }
  }

  const stopBrowsing = () => {
    if (!isBrowsingX && !isBrowsingY) return
    document.body.style.cursor = 'default'
    isBrowsingX = false
    isBrowsingY = false
    initialClientX = null
    initialClientY = null
    // The click of the release comes right after the mouse up.
    setTimeout(() => {
      hasBrowsed = false
    })
  }

  const onMouseMove = event => {
    const body = getBody()
    if (isBrowsingX || isBrowsingY) {
      const distance = Math.hypot(
        getClientX(event) - browsingOrigin.x,
        getClientY(event) - browsingOrigin.y
      )
      if (distance > BROWSING_CLICK_TOLERANCE) hasBrowsed = true
    }
    if (isBrowsingX) {
      const movementX = event.movementX || getClientX(event) - initialClientX
      initialClientX = getClientX(event)
      body.scrollLeft -= movementX
    }
    if (isBrowsingY) {
      const movementY = event.movementY || getClientY(event) - initialClientY
      initialClientY = getClientY(event)
      body.scrollTop -= movementY
    }
  }

  // Firefox starts a native drag of the task links and thumbnails under
  // the pointer, which swallows the mouse moves the grab scrolls with.
  const onDragStart = event => {
    if (isBrowsingX || isBrowsingY) event.preventDefault()
  }

  // The rows follow the pointer: a grab released on the cell it started from
  // is a click for the browser, which would select its task or open its link.
  const onBrowsingClick = event => {
    if (hasBrowsed) pauseEvent(event)
  }

  const domEvents = [
    ['click', onBrowsingClick, true],
    ['dragstart', onDragStart],
    ['mousemove', onMouseMove],
    ['touchmove', onMouseMove],
    ['mouseup', stopBrowsing],
    ['mouseleave', stopBrowsing],
    ['touchend', stopBrowsing],
    ['touchcancel', stopBrowsing],
    ['keyup', stopBrowsing]
  ]

  // Watchers
  // --------------------------------------------------------------------------

  watch(nbSelectedTasks, updateTaskInQuery)
  watch(stickyColumnIds, updateOffsets)
  watch(stickedColumns, updateOffsets)
  watch(() => props.isLoading, updateOffsets)
  watch(() => props.displaySettings.bigThumbnails, updateOffsets)
  // The infos add or remove the sticky episode column of the assets.
  watch(() => props.displaySettings.showInfos, updateOffsets)
  watch(() => props.validationColumns, initHiddenColumns, { deep: true })
  // Big thumbnails, the contact sheet or the assignees give the rows another
  // height.
  watch(
    () => props.displaySettings,
    () => {
      rowHeights.clear()
      measureRows()
    },
    { deep: true, flush: 'post' }
  )

  // Lifecycle
  // --------------------------------------------------------------------------

  initHiddenColumns()

  onMounted(() => {
    window.addEventListener('keydown', onKeyDown, false)
    window.addEventListener('keyup', onKeyUp, false)
    document.addEventListener('click', onHeaderMenuDocumentClick)
    document.addEventListener('keydown', onHeaderMenuDocumentKeyDown)
    addEvents(domEvents)
    stickedColumns.value =
      preferences.getObjectPreference(localStorageStickKey.value) || {}
    if (typeof ResizeObserver !== 'undefined') {
      stickyHeadersObserver = new ResizeObserver(() => updateOffsets())
      observeStickyHeaders()
      if (isGrouped) {
        // A row that changes height changes the height of the table.
        rowsObserver = new ResizeObserver(() => {
          measureRows()
          updateWindow()
        })
        const body = getBody()
        ;[body, body?.querySelector('.datatable')]
          .filter(Boolean)
          .forEach(element => rowsObserver.observe(element))
      }
    }
    updateWindow()
    updateGroupSpans()
  })

  // Sticky headers come and go with the stick menu and the display settings.
  onUpdated(() => {
    observeStickyHeaders()
    updateGroupSpans()
  })

  onBeforeUnmount(() => {
    stickyHeadersObserver?.disconnect()
    rowsObserver?.disconnect()
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keyup', onKeyUp)
    document.removeEventListener('click', onHeaderMenuDocumentClick)
    document.removeEventListener('keydown', onHeaderMenuDocumentKeyDown)
    removeEvents(domEvents)
    document.body.style.cursor = 'default'
  })

  return {
    columnSelectorDisplayed,
    hiddenColumns,
    lastHeaderMenuDisplayed,
    lastMetadataHeaderMenuDisplayed,
    metadataDisplayHeaders,
    headHeight,
    nameWidth,
    offsets,
    shiftKeyPressed,
    stickedColumns,

    areAllGroupsCollapsed,
    groupSpans,
    isEmptyTask,
    isMetadataAddAllowed,
    nonStickedDisplayedValidationColumns,
    nonStickedVisibleMetadataDescriptors,
    rowsWindow,
    stickedDisplayedValidationColumns,
    stickedVisibleMetadataDescriptors,
    visibleMetadataDescriptors,

    getEntityLineNumber,
    getGroupKey,
    getGroupStats,
    getValidationStyle,
    isGroupCollapsed,
    isMetadataColumnEditAllowed,
    isValidResolution,
    metadataStickColumnClicked,
    onAddMetadataClicked,
    onBodyScroll,
    onDeleteAllTasksClicked,
    onDeleteMetadataClicked,
    onDescriptionChanged,
    onEditMetadataClicked,
    onInputKeyUp,
    onMetadataFieldChanged,
    onMinimizeColumnToggled,
    onNumberFieldKeyDown,
    onSelectColumn,
    onSortByFieldClicked,
    onSortByMetadataClicked,
    onSortByTaskTypeClicked,
    onTaskSelected,
    onTaskUnselected,
    selectTaskFromQuery,
    setScrollPosition,
    showFieldHeaderMenu,
    showHeaderMenu,
    showMetadataHeaderMenu,
    startBrowsing,
    stickColumnClicked,
    toggleAllGroups,
    toggleColumnSelector,
    toggleGroup,
    unselectTask,
    updateOffsets
  }
}
