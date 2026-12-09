import {
  getChoiceValues,
  getColumnData,
  isChoiceDescriptor
} from '@/lib/descriptors'
import {
  buildExactNameIndex,
  buildTaskStatusIndex,
  buildTaskTypeIndex,
  indexSearch
} from '@/lib/indexing'
import { getOwnValue } from '@/lib/models'

const UNION_REGEX = /\+\(.*\)/
const EQUAL_REGEX =
  /\[([^[]*)\]=\[([^[]*)\]|([^ ]*)=\[([^[]*)\]|([^ ]*)=([^ ]*)|\[([^[]*)\]=([^ ]*)/g
const EQUAL_ASSET_TYPE_REGEX = /type=\[([^[]*)\]|type=([^ ]*)/g
const EQUAL_PEOPLE_DEPARTMENT_REGEX =
  /department=\[([^[]*)\]|department=([^ ]*)/g
const EQUAL_READY_FOR_REGEX = /readyfor=\[([^[]*)\]|readyfor=([^ ]*)/g
const EQUAL_PRIORITY_REGEX = /priority-\[([^[]*)\]=\d|priority-([^ ]*)=\d/g
const EQUAL_ASSETS_READY_REGEX =
  /assetsready=\[([^[]*)\]|assetsready=([^ ]*)|assetsready=([^ ]*)/g
const MULTIPLE_REGEX = /\[([^[]*)\]/g
const EQUAL_ASSIGNATION_REGEX = /assignedto\[([^[]*)\]=\[([^[]*)\]/g

/*
 * Look in the search query for task type filter like anim=wip.
 * Then apply filters found on result list.
 */
export const applyFilters = (entries, filters, taskMap) => {
  if (!filters || filters.length === 0) return entries

  const matchesFilter = (entry, filter) =>
    applyFiltersFunctions[filter.type](entry, filter, taskMap) || false

  // filters.union switches the combinator: OR (some) when set by a +(...)
  // query group, AND (every) otherwise.
  return filters.union
    ? entries.filter(entry =>
        filters.some(filter => matchesFilter(entry, filter))
      )
    : entries.filter(entry =>
        filters.every(filter => matchesFilter(entry, filter))
      )
}

/*
 * Private function for filtering on names
 * Simple hash to compare user name
 * It removes spaces and lowercases the name
 */
const hashName = name => {
  return name.toLowerCase().replace(/ /g, '')
}

/*
 * A filter names a task type, but several task types can carry that name
 * once lower-cased: Zou's unique constraint is per department, and older
 * databases hold twins differing only by case. All of them are matched, so
 * filtering on "compositing" covers every column bearing that name, and a
 * negated filter excludes an entry as soon as one of them matches.
 */
const getFilterTaskTypes = filter =>
  filter.taskTypes ?? (filter.taskType ? [filter.taskType] : [])

const getFilterTasks = (entry, filter, taskMap) =>
  getFilterTaskTypes(filter)
    .map(taskType => taskMap.get(entry.validations?.get(taskType.id)))
    .filter(Boolean)

const getEntryTasks = (taskIds, taskMap) =>
  Array.from(taskIds ?? [], taskId => taskMap.get(taskId)).filter(Boolean)

/*
 * A negated status or assignment filter keeps only the entries that have a
 * task to check: "Animation not Done" leaves out the shots without an
 * Animation task.
 */
const matchTasks = (tasks, excluding, isMatch) => {
  const isOk = tasks.some(isMatch)
  return excluding ? tasks.length > 0 && !isOk : isOk
}

const applyFiltersFunctions = {
  assettype(entry, filter, taskMap) {
    let isOk = filter.assetTypes.some(
      assetType => entry.asset_type_id === assetType.id
    )
    if (filter.excluding) isOk = !isOk
    return isOk
  },

  assignation(entry, filter, taskMap) {
    return matchTasks(
      getFilterTasks(entry, filter, taskMap),
      !filter.assigned,
      task => task.assignees?.length > 0
    )
  },

  assignedto(entry, filter, taskMap) {
    const hasPerson = task =>
      filter.personIds.some(personId => task?.assignees.includes(personId))
    let tasks
    if (getFilterTaskTypes(filter).length > 0) {
      tasks = getFilterTasks(entry, filter, taskMap)
    } else {
      tasks = getEntryTasks(entry.tasks, taskMap)
    }
    return matchTasks(tasks, filter.excluding, hasPerson)
  },

  // Columns of the same name, such as a column of the task type and one of
  // the entity on a task type page, are all read, like the task types of the
  // same name: an entry holds a value as soon as one of them does, and is
  // empty only when all of them are.
  descriptor(entry, filter, taskMap) {
    let isOk = false
    if (filter.values) {
      const descriptors = filter.descriptors ?? [filter.descriptor]
      const matches = descriptors.map(descriptor =>
        matchDescriptor(entry, descriptor, filter.values)
      )
      isOk =
        matches.includes(true) ||
        (filter.values.includes('') && matches.every(match => match === null))
    }
    return filter.excluding ? !isOk : isOk
  },

  empty(entry, filter, taskMap) {
    const isEmpty = getFilterTasks(entry, filter, taskMap).length === 0
    return filter.excluding ? !isEmpty : isEmpty
  },

  exclusion(entry, filter, taskMap) {
    return !filter.excludedIds[entry.id]
  },

  taskunion(entry, filter, taskMap) {
    return filter.unionIds.get(entry.id)
  },

  status(entry, filter, taskMap) {
    return matchTasks(
      getFilterTasks(entry, filter, taskMap),
      filter.excluding,
      task => filter.taskStatuses.includes(task.task_status_id)
    )
  },

  statusAny(entry, filter, taskMap) {
    const tasks = getEntryTasks(entry.validations?.values(), taskMap)
    return matchTasks(tasks, filter.excluding, task =>
      filter.taskStatuses.includes(task.task_status_id)
    )
  },

  thumbnail(entry, filter, taskMap) {
    const hasAvatar =
      entry.preview_file_id !== '' &&
      entry.preview_file_id !== undefined &&
      entry.preview_file_id !== null
    return filter.excluding ? !hasAvatar : hasAvatar
  },

  department(entry, filter, taskMap) {
    if (!entry.departments) return false
    let hasDepartment = false
    filter.values.forEach(value => {
      hasDepartment =
        hasDepartment || entry.departments.indexOf(value.id) !== -1
    })
    return filter.excluding ? !hasDepartment : hasDepartment
  },

  priority(entry, filter, taskMap) {
    const taskTypeIds = filter.taskTypeIds ?? [filter.taskTypeId]
    return taskTypeIds.some(taskTypeId => {
      const task = taskMap.get(entry.validations?.get(taskTypeId))
      return task?.priority === filter.value
    })
  },

  readyfor(entry, filter, taskMap) {
    return (filter.values ?? [filter.value]).includes(entry.ready_for)
  },

  assetsready(entry, filter, taskMap) {
    if (entry.nb_entities_out <= 0) {
      return filter.excluding
    }
    const isOk =
      entry.tasks?.some(taskId => {
        const task = taskMap.get(taskId)
        return (
          task &&
          (filter.values ?? [filter.value]).includes(task.task_type_id) &&
          entry.nb_entities_out === task.nb_assets_ready
        )
      }) ?? false
    return filter.excluding ? !isOk : isOk
  }
}

// Whether the cell of a column holds one of the values asked for, or null
// when the cell is empty.
const matchDescriptor = (entry, descriptor, filterValues) => {
  let isOk = false
  let dataValue = getOwnValue(
    getColumnData(descriptor, entry),
    descriptor.field_name
  )
  // A list or tag list cell shows only the values still among the choices.
  const choiceValues = isChoiceDescriptor(descriptor)
    ? getChoiceValues(descriptor, dataValue)
    : null
  const isBlank = choiceValues
    ? choiceValues.length === 0
    : dataValue === undefined || dataValue === null || dataValue === ''
  if (isBlank) return null
  if (typeof dataValue === 'string') dataValue = dataValue.toLowerCase()

  // List and tag list case: whole values, REUT does not match REUT PARTIAL
  if (choiceValues) {
    const values = choiceValues.map(value => value.trim().toLowerCase())
    const choices = (descriptor.choices || []).map(choice =>
      choice.trim().toLowerCase()
    )
    isOk = getQueryChoices(choices, filterValues).some(value =>
      values.includes(value)
    )

    // Checklist case
  } else if (
    filterValues.length === 1 &&
    filterValues[0].match(new RegExp('(:true)|(:false)$'))
  ) {
    const isTrue = Boolean(filterValues[0].match(new RegExp(':true$')))
    let value = filterValues[0].replace(new RegExp('(:true)|(:false)$'), '')
    value = value.toLowerCase()
    try {
      dataValue = JSON.parse(dataValue)
      isOk =
        (dataValue[value] === undefined && !isTrue) ||
        dataValue[value] === isTrue
    } catch {
      isOk = false
    }

    // Number case
  } else if (descriptor.data_type === 'number') {
    try {
      dataValue = parseFloat(dataValue)
      filterValues.forEach(value => {
        const val = parseFloat(value)
        isOk = isOk || dataValue === val
      })
    } catch {
      isOk = false
    }

    // String case
  } else {
    filterValues.forEach(value => {
      dataValue = `${dataValue}`
      value = value.toLowerCase()
      isOk =
        isOk || (value === '' ? dataValue === '' : dataValue.includes(value))
    })
  }
  return isOk
}

// The query splits its values on commas, which a list choice can hold: from
// the first value, the longest run of values that rejoins into a choice asks
// for that choice, and the reading goes on after it. The spaces typed around a
// value, after a comma as the tags show, do not count, nor those an older
// choice was saved with.
const getQueryChoices = (choices, values) => {
  if (values.length === 0) return []
  const runs = values.map((_, index) =>
    values
      .slice(0, index + 1)
      .join(',')
      .trim()
      .toLowerCase()
  )
  const length = runs.map(run => choices.includes(run)).lastIndexOf(true) + 1
  return length > 0
    ? [runs[length - 1], ...getQueryChoices(choices, values.slice(length))]
    : getQueryChoices(choices, values.slice(1))
}

/**
 * Extract keywords from a given text. Remove equality and exclusion
 * expressions.
 * Replace spaces inside quotes with '\u00A0' to allow searching for names containing spaces
 *    (e.g., "my sequence" becomes "my\u00A0sequence")
 * The '\u00A0' will be removed after splitting on spaces
 */
export const getKeyWords = queryText => {
  if (!queryText) {
    return []
  } else {
    queryText = queryText.trim()
    queryText = queryText.replace(/"([^"]*)"/g, (match, p1) => {
      return '"' + p1.replace(/ /g, '\u00A0') + '"'
    })

    return queryText
      .replace(UNION_REGEX, '')
      .replace(EQUAL_PRIORITY_REGEX, '')
      .replace(EQUAL_ASSIGNATION_REGEX, '')
      .replace(EQUAL_REGEX, '')
      .replace(MULTIPLE_REGEX, '')
      .split(' ')
      .map(query => query.replace(/\u00A0/g, ' '))
      .map(query => {
        if (query[0] === '"') {
          query = query.substring(1)
        }
        if (query[query.length - 1] === '"') {
          query = query.substring(0, query.length - 1)
        }
        return query.trim()
      })
      .filter(query => {
        return query.length > 0 && query[0] !== '-' && query !== 'withthumbnail'
      })
  }
}

/**
 * Extract multiple keywords from a given text. Remove equality and exclusion
 * expressions.
 */
export const getMultipleKeyWords = queryText => {
  if (!queryText) {
    return []
  } else {
    const rgxMatches = queryText.match(MULTIPLE_REGEX)
    if (rgxMatches) {
      let keywords = []
      rgxMatches.forEach(rgxMatch => {
        rgxMatch = cleanParenthesis(rgxMatch)
        keywords = keywords.concat(rgxMatch.split(','))
      })
      return keywords
    } else {
      return []
    }
  }
}

/**
 * Extract excluding keywords from a given text. Remove equality expresions
 * and tradition keywords.
 */
export const getExcludingKeyWords = queryText => {
  return queryText
    .replace(UNION_REGEX, '')
    .replace(EQUAL_REGEX, '')
    .split(' ')
    .filter(keyword => {
      return (
        keyword.length > 0 && keyword[0] === '-' && keyword !== '-withthumbnail'
      )
    })
    .map(keyword => keyword.substring(1))
}

/*
 * Build all filters data struct generated by a query and return them as
 * an array. It includes:
 * * status filters
 * * assignation filters
 * * exclusion filters
 */
export const getFilters = ({
  entryIndex,
  assetTypes = [],
  taskTypes = [],
  readyForTaskTypes = taskTypes,
  taskStatuses = [],
  descriptors = [],
  departments = [],
  persons,
  query
}) => {
  const unionExtraction = getUnion(query)
  query = unionExtraction.query
  const filters = [
    ...getAssetTypeFilters(assetTypes, query),
    ...getTaskTypeFilters(taskTypes, taskStatuses, query),
    ...getDescFilters(descriptors, taskTypes, query),
    ...getAssignedToFilters(persons, taskTypes, query),
    ...getDepartmentFilters(departments, query),
    ...(getThumbnailFilters(query) || []),
    ...getPriorityFilter(taskTypes, query),
    ...getReadyForFilter(readyForTaskTypes, query),
    ...getAssetsReadyFilter(taskTypes, query),
    ...getExcludingFilters(entryIndex, query)
  ]
  filters.union = unionExtraction.union
  return filters
}

const getUnion = (query = '') => {
  const rgxMatches = query.match(UNION_REGEX)
  let union = false
  if (rgxMatches) {
    union = true
    query = rgxMatches[0].substring(2, rgxMatches[0].length - 1)
  }
  return {
    query,
    union
  }
}

/*
 *  Extract filters excluding entities based on their name.
 */
const getExcludingFilters = (entryIndex, query) => {
  const filters = []
  const excludingKeywords = getExcludingKeyWords(query) || []
  excludingKeywords.forEach(keyword => {
    const excludedMap = {}
    const excludedEntries = indexSearch(entryIndex, [keyword]) || []
    excludedEntries.forEach(entry => {
      excludedMap[entry.id] = true
    })
    filters.push({
      type: 'exclusion',
      excludedIds: excludedMap
    })
  })
  return filters
}

/*
 *  Extract filters from a query dedicated to task list.
 */
export const getTaskFilters = (entryIndex, query) => {
  const filters = []
  const multipleKeywords = getMultipleKeyWords(query) || []
  const excludingKeywords = getExcludingKeyWords(query) || []
  excludingKeywords.forEach(keyword => {
    const excludedMap = {}
    const excludedEntries = indexSearch(entryIndex, [keyword]) || []
    excludedEntries.forEach(entry => {
      excludedMap[entry.id] = true
    })
    filters.push({
      type: 'exclusion',
      excludedIds: excludedMap
    })
  })
  const unionMap = new Map()
  multipleKeywords.forEach(keyword => {
    const unionEntries = indexSearch(entryIndex, [keyword]) || []
    unionEntries.forEach(entry => {
      unionMap.set(entry.id, true)
    })
  })
  if (unionMap.size > 0) {
    filters.push({
      type: 'taskunion',
      unionIds: unionMap
    })
  }
  return filters
}

const cleanParenthesis = value => {
  if (value[0] === '[') {
    return value.substring(1, value.length - 1)
  } else {
    return value
  }
}

/*
 * Extract asset type filters (like type=characters or type=[-chars,props])
 * from given query.
 */
export const getAssetTypeFilters = (assetTypes, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_ASSET_TYPE_REGEX)

  if (rgxMatches) {
    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      let value = cleanParenthesis(pattern[1])
      const excluding = value.startsWith('-')
      if (excluding) value = value.substring(1)
      const names = value.split(',')
      results.push({
        assetTypes: assetTypes.filter(t => names.includes(t.name)),
        excluding,
        type: 'assettype'
      })
    })
  }
  return results
}
/*
 * Extract task type filters (like anim=wip or [mode facial]=wip) from given
 * query.
 */
export const getTaskTypeFilters = (taskTypes, taskStatuses, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_REGEX)

  if (rgxMatches) {
    const taskTypeNameIndex = buildTaskTypeIndex(taskTypes)
    const taskStatusShortNameIndex = buildTaskStatusIndex(taskStatuses)
    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      let value = cleanParenthesis(pattern[1])
      const excluding = value.startsWith('-')
      if (excluding) value = value.substring(1)
      const taskTypeName = cleanParenthesis(pattern[0])

      // Cross-task-type status filter: status=WIP matches entries where ANY
      // task is in one of the given statuses, regardless of the task type.
      if (taskTypeName.toLowerCase() === 'status' && value) {
        const values = value
          .split(',')
          .map(shortName => shortName.toLowerCase())
          .filter(shortName => taskStatusShortNameIndex[shortName])
          .map(shortName => taskStatusShortNameIndex[shortName].id)
        if (values.length > 0) {
          results.push({
            taskStatuses: values,
            type: 'statusAny',
            excluding
          })
        }
        return
      }

      const matchedTaskTypes = taskTypeNameIndex[taskTypeName.toLowerCase()]
      if (matchedTaskTypes) {
        if (value === 'unassigned') {
          results.push({
            taskType: matchedTaskTypes[0],
            taskTypes: matchedTaskTypes,
            assigned: false,
            type: 'assignation'
          })
        } else if (value === 'assigned') {
          results.push({
            taskType: matchedTaskTypes[0],
            taskTypes: matchedTaskTypes,
            assigned: true,
            type: 'assignation'
          })
        } else if (value === 'empty' && !taskStatusShortNameIndex.empty) {
          results.push({
            taskType: matchedTaskTypes[0],
            taskTypes: matchedTaskTypes,
            type: 'empty',
            excluding
          })
        } else if (value) {
          const values = value
            .split(',')
            .map(shortName => shortName.toLowerCase())
            .filter(shortName => taskStatusShortNameIndex[shortName])
            .map(shortName => taskStatusShortNameIndex[shortName].id)
          if (values.length > 0) {
            results.push({
              taskType: matchedTaskTypes[0],
              taskTypes: matchedTaskTypes,
              taskStatuses: values,
              type: 'status',
              excluding
            })
          }
        }
      }
    })
  }
  return results
}

/*
 * Extract metadata filters (like size=big or size=small) from given
 * query.
 */
export const getDescFilters = (descriptors, taskTypes, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_REGEX)

  if (rgxMatches) {
    const descriptorNameIndex = buildExactNameIndex(descriptors)
    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      const descriptorName = cleanParenthesis(pattern[0])
      if (
        descriptorName === 'type' ||
        descriptorName === 'department' ||
        taskTypes.find(
          t => t.name.toLowerCase() === descriptorName.toLowerCase()
        )
      ) {
        return
      }

      const matchedDescriptors =
        descriptorNameIndex[descriptorName.toLowerCase()]
      let value = cleanParenthesis(pattern[1])
      const excluding = value.startsWith('-')
      if (excluding) value = value.substring(1)
      const values = value.split(',')
      if (matchedDescriptors) {
        results.push({
          descriptor: matchedDescriptors[0],
          descriptors: matchedDescriptors,
          values,
          type: 'descriptor',
          excluding
        })
      }
    })
  }
  return results
}

/*
 * Extract department filters (like department=Modeling) from given
 * query.
 */
export const getDepartmentFilters = (departments, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_PEOPLE_DEPARTMENT_REGEX)

  if (rgxMatches) {
    const departmentNameIndex = buildExactNameIndex(departments)

    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      let departmentName = cleanParenthesis(pattern[1])
      const excluding = departmentName.startsWith('-')
      if (excluding) departmentName = departmentName.substring(1)
      const departmentNames = departmentName.split(',')

      const departments = departmentNames
        .map(departmentName => {
          const department = departmentNameIndex[departmentName.toLowerCase()]
          if (department) return department[0]
          else return null
        })
        .filter(department => department !== null)

      if (departments.length > 0) {
        results.push({
          values: departments,
          type: 'department',
          excluding
        })
      }
    })
  }
  return results
}

/*
 * Extract person filters (like size=big or size=small) from given
 * query.
 */
export const getAssignedToFilters = (persons, taskTypes, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_ASSIGNATION_REGEX)
  if (rgxMatches) {
    const taskTypeNameIndex = buildTaskTypeIndex(taskTypes)
    const personIndex = Object.create(null)
    persons.forEach(person => {
      const name = hashName(person.name)
      if (!personIndex[name]) {
        personIndex[name] = []
      }
      personIndex[name].push(person.id)
    })

    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      let taskTypeName = pattern[0].substring('assignedto'.length)
      taskTypeName = cleanParenthesis(taskTypeName)
      const matchedTaskTypes = taskTypeName
        ? taskTypeNameIndex[taskTypeName.toLowerCase()]
        : null
      const taskType = matchedTaskTypes?.[0] ?? null
      let value = pattern[1]
      value = cleanParenthesis(value)
      const excluding = value.startsWith('-')
      if (excluding) value = value.substring(1)
      const simplifiedValue = hashName(value)
      // [] means every task type, but an unknown name drops the filter, as
      // it does for a status.
      const isTaskTypeKnown = !taskTypeName || Boolean(matchedTaskTypes)

      if (personIndex[simplifiedValue] && isTaskTypeKnown) {
        results.push({
          personIds: personIndex[simplifiedValue],
          taskType,
          taskTypes: matchedTaskTypes,
          value,
          type: 'assignedto',
          excluding
        })
      }
    })
  }
  return results
}

export const getThumbnailFilters = queryText => {
  const results = []
  if (queryText.indexOf('-withthumbnail') > -1) {
    results.push({
      type: 'thumbnail',
      excluding: true
    })
  } else if (queryText.indexOf('withthumbnail') > -1) {
    results.push({
      type: 'thumbnail',
      excluding: false
    })
  }
  return results
}

export const getPriorityFilter = (taskTypes, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_PRIORITY_REGEX)

  if (rgxMatches) {
    const taskTypeNameIndex = buildTaskTypeIndex(taskTypes)
    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      const taskTypeName = cleanParenthesis(pattern[0].substring(9))
      const value = cleanParenthesis(pattern[1])
      const matchedTaskTypes = taskTypeNameIndex[taskTypeName.toLowerCase()]
      if (matchedTaskTypes && matchedTaskTypes.length > 0) {
        results.push({
          taskTypeId: matchedTaskTypes[0].id,
          taskTypeIds: matchedTaskTypes.map(taskType => taskType.id),
          value: parseInt(value),
          type: 'priority'
        })
      }
    })
  }
  return results
}

export const getReadyForFilter = (taskTypes, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_READY_FOR_REGEX)

  if (rgxMatches) {
    const taskTypeNameIndex = buildTaskTypeIndex(taskTypes)
    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      const taskTypeName = cleanParenthesis(pattern[1])
      const matchedTaskTypes = taskTypeNameIndex[taskTypeName.toLowerCase()]
      if (matchedTaskTypes && matchedTaskTypes.length > 0) {
        results.push({
          value: matchedTaskTypes[0].id,
          values: matchedTaskTypes.map(taskType => taskType.id),
          type: 'readyfor'
        })
      }
    })
  }
  return results
}

export const getAssetsReadyFilter = (taskTypes, queryText) => {
  if (!queryText) return []

  const results = []
  const rgxMatches = queryText.match(EQUAL_ASSETS_READY_REGEX)

  if (rgxMatches) {
    const taskTypeNameIndex = buildTaskTypeIndex(taskTypes)

    rgxMatches.forEach(rgxMatch => {
      const pattern = rgxMatch.split('=')
      let taskTypeName = cleanParenthesis(pattern[1])
      const excluding = taskTypeName.startsWith('-')
      if (excluding) taskTypeName = taskTypeName.substring(1)
      const matchedTaskTypes = taskTypeNameIndex[taskTypeName.toLowerCase()]
      if (matchedTaskTypes && matchedTaskTypes.length > 0) {
        results.push({
          value: matchedTaskTypes[0].id,
          values: matchedTaskTypes.map(taskType => taskType.id),
          type: 'assetsready',
          excluding
        })
      }
    })
  }
  return results
}
