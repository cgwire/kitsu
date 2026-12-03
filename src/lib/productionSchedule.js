/*
 * Helpers of the production schedule page: the query params it reads and
 * writes, the task type filter, the bar dates and the task save payloads.
 * refreshRawDates, widenParents and the parent fit update the bars they are
 * given.
 */

import moment from 'moment'

export const DEFAULT_MODE = 'prev'
export const DEFAULT_VERSION = 'ref'
// Zoom levels: the whole schedule fit in the width, a column per week, then
// a day column wider at each level (see getZoomOptions).
export const ZOOM_FULL = 0
export const ZOOM_WEEKS = 1
export const DEFAULT_ZOOM = ZOOM_WEEKS

// Query params
// --------------------------------------------------------------------------

// A query param repeated in the URL reaches the page as an array of values.
// The filters below serve task types and productions alike.

// knownIds: a Map or a Set
export const parseHiddenIds = (queryValue, knownIds) =>
  [queryValue]
    .flat()
    .filter(Boolean)
    .flatMap(value => value.split(','))
    .filter(id => knownIds.has(id))

export const formatHiddenIds = hiddenIds => hiddenIds.join(',') || null

// Return the query to navigate to, and whether it replaces the history
// entry, or null when nothing changes.
export const getScheduleRouteChange = (
  currentQuery,
  { mode, type, version, zoom, hiddenTypes }
) => {
  const query = { ...currentQuery }
  if (mode !== undefined) {
    query.mode = mode || undefined
  }
  if (type !== undefined) {
    query.type = type || undefined
  }
  if (version !== undefined) {
    query.version = version || undefined
  }
  if (zoom !== undefined) {
    query.zoom = String(zoom)
  }
  if (hiddenTypes !== undefined) {
    query.hiddenTypes = hiddenTypes || undefined
  }
  if (JSON.stringify(query) === JSON.stringify(currentQuery)) {
    return null
  }
  // the page never reads the history back, and the task type checkboxes
  // stay open: one entry per click would take as many Back presses
  return { query, isReplace: hiddenTypes !== undefined }
}

// Zoom
// --------------------------------------------------------------------------

const ZOOM_DAY_SIZES = ['S', 'M', 'L', 'XL']

const getZoomLabel = (t, level) => {
  if (level === ZOOM_FULL) return t('schedule.zoom_full_project')
  if (level === ZOOM_WEEKS) return t('schedule.zoom_weeks')
  return t('schedule.zoom_days', {
    size: ZOOM_DAY_SIZES[level - ZOOM_WEEKS - 1]
  })
}

// Level 0 fits the whole schedule in the width with a column per week,
// level 1 draws a 20px column per week, the next ones a day column wider
// at each level.
export const getZoomOptions = (t, levels) =>
  levels.map(level => ({ label: getZoomLabel(t, level), value: level }))

// Task type filter
// --------------------------------------------------------------------------

// Named and ordered like the rows they toggle: two entities can share a task
// type name, the bare name would list two identical options.
export const getTaskTypeFilterOptions = scheduleItems =>
  scheduleItems.map(item => ({
    label: item.name,
    value: item.task_type_id
  }))

// A single option is nothing to choose from, unless it is the hidden one:
// dropping the filter there would leave no way to bring the row back.
export const isTaskTypeFilterShown = (optionCount, visibleCount, scopedCount) =>
  optionCount > 1 || visibleCount < scopedCount

export const getFilterTitle = (visibleCount, optionCount, allLabel) =>
  visibleCount === optionCount ? allLabel : `(${visibleCount}/${optionCount})`

export const getVisibilityMap = (options, hiddenIds) =>
  options.reduce((map, option) => {
    map[option.value] = !hiddenIds.includes(option.value)
    return map
  }, {})

export const removeHiddenTaskTypes = (scheduleItems, hiddenTaskTypeIds) =>
  hiddenTaskTypeIds.length
    ? scheduleItems.filter(
        item => !hiddenTaskTypeIds.includes(item.task_type_id)
      )
    : scheduleItems

// One id at a time: the options only cover the current entity filter, and
// rebuilding the list from them would show the types hidden in the others.
export const setVisibility = (hiddenIds, id, visible) =>
  visible ? hiddenIds.filter(hiddenId => hiddenId !== id) : [...hiddenIds, id]

// Bar dates
// --------------------------------------------------------------------------

// The raw strings feed the Excel export and the side panel ranges, while a
// drag moves the startDate / endDate moments.
export const refreshRawDates = item => {
  item.start_date = item.startDate.format('YYYY-MM-DD')
  item.end_date = item.endDate.format('YYYY-MM-DD')
}

// The rows of a task type bar, the tasks of a row (one array per
// assignee), nothing under a task.
export const subItemsOf = item =>
  Array.isArray(item.children)
    ? item.children
    : item.children instanceof Map
      ? Array.from(item.children.values()).flat()
      : []

// The sub-items a drag moved from where the widget stamped them. A task
// with several assignees sits in several arrays: listed once.
export const movedSubItems = item => {
  const moved = new Set()
  const walk = parent =>
    subItemsOf(parent).forEach(child => {
      if (
        child._dragOrigStartDate &&
        (!child.startDate.isSame(child._dragOrigStartDate) ||
          !child.endDate.isSame(child._dragOrigEndDate))
      ) {
        moved.add(child)
      }
      walk(child)
    })
  walk(item)
  return [...moved]
}

export const getMinDate = (parentElement, fallbackDate) => {
  let minDate = fallbackDate.clone()
  parentElement.children.forEach(item => {
    if (item.startDate && item.startDate.isBefore(minDate)) {
      minDate = item.startDate
    }
  })
  return minDate.clone()
}

export const getMaxDate = (parentElement, fallbackDate) => {
  let maxDate = fallbackDate.clone()
  parentElement.children.forEach(item => {
    if (item.endDate && item.endDate.isAfter(maxDate)) {
      maxDate = item.endDate
    }
  })
  return maxDate.clone()
}

// Widen the bars above a moved one so they still enclose it. Return each
// widened bar once, to be saved with both its dates.
export const widenParents = item => {
  const widenedParents = []
  let child = item
  let parent = item.parentElement
  let isWidened = true
  while (parent && isWidened) {
    isWidened = false
    if (child.startDate.isBefore(parent.startDate)) {
      parent.startDate = child.startDate.clone()
      isWidened = true
    }
    if (child.endDate.isAfter(parent.endDate)) {
      parent.endDate = child.endDate.clone()
      isWidened = true
    }
    if (isWidened) {
      widenedParents.push(parent)
    }
    child = parent
    parent = parent.parentElement
  }
  return widenedParents
}

// Where the bar that moved sat before, and where it sits now. The widget
// stamps the origin when a drag starts.
export const movedRangeOf = item => ({
  wasStart: item._dragOrigStartDate || item.startDate,
  wasEnd: item._dragOrigEndDate || item.endDate,
  start: item.startDate,
  end: item.endDate
})

// The stamps outlive the drag, so a later edit through the side panel would
// otherwise be read as a move in whichever direction the bar was last dragged.
export const clearDragOrigin = item => {
  delete item._dragOrigStartDate
  delete item._dragOrigEndDate
}

export const childElementsOf = element => {
  const children = element.children
  if (Array.isArray(children)) return children
  if (children instanceof Map) return [...children.values()].flat()
  return []
}

export const childDateRange = element => {
  const children = childElementsOf(element).filter(
    child => child.startDate && child.endDate
  )
  if (!children.length) return null
  return {
    start: moment.min(children.map(child => child.startDate)),
    end: moment.max(children.map(child => child.endDate))
  }
}

/*
 * Fit the bars above the one that moved. Each edge follows only the
 * direction the child moved, and only outwards: a bar drafted wider than the
 * work inside it collapsed onto that work the moment any child was nudged,
 * and the episode view shrank a task type bar that spans the whole
 * production to the rows one episode happens to hold. Only a resize of the
 * bar itself shortens it, through the confirmation it already asks for.
 *
 * Returns the bars that changed.
 */
export const fitParentsToChildren = (item, moved) => {
  const changed = []
  const pulledStart = moved.start.isBefore(moved.wasStart)
  const pushedEnd = moved.end.isAfter(moved.wasEnd)
  let child = item
  let parent = child.parentElement
  while (parent) {
    const range = childDateRange(parent)
    // never later/earlier than the parent's own current bound
    const nextStart =
      pulledStart && range
        ? moment.min(parent.startDate, range.start).clone()
        : child.startDate.isBefore(parent.startDate)
          ? child.startDate.clone()
          : parent.startDate.clone()
    const nextEnd =
      pushedEnd && range
        ? moment.max(parent.endDate, range.end).clone()
        : child.endDate.isAfter(parent.endDate)
          ? child.endDate.clone()
          : parent.endDate.clone()

    const settled =
      nextStart.isSame(parent.startDate) && nextEnd.isSame(parent.endDate)
    // Refusing rather than drawing a backwards bar: only reachable if a
    // child sits outside the edge that is not being refitted.
    if (!settled && nextStart.isBefore(nextEnd)) {
      parent.startDate = nextStart
      parent.endDate = nextEnd
      changed.push(parent)
    }
    child = parent
    parent = parent.parentElement
  }
  return changed
}

// Task saves
// --------------------------------------------------------------------------

export const getVersionedTaskUpdate = task => ({
  id: task.versionedTaskId,
  estimation: task.estimation,
  startDate: task.startDate.format('YYYY-MM-DD'),
  dueDate: task.endDate.format('YYYY-MM-DD'),
  // 'unassigned' is the local row placeholder, not a person id: the API
  // rejects it and drops the whole update
  assignees: task.assignees.filter(id => id !== 'unassigned')
})

export const getTaskUpdate = task => ({
  taskId: task.id,
  data: {
    estimation: task.estimation,
    start_date: task.startDate.format('YYYY-MM-DD'),
    due_date: task.endDate.format('YYYY-MM-DD')
  }
})
