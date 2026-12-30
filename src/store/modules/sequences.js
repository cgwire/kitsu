import peopleApi from '@/store/api/people'
import shotsApi from '@/store/api/shots'
import shotStore from '@/store/modules/shots'
import tasksStore from '@/store/modules/tasks'
import taskTypesStore from '@/store/modules/tasktypes'

import { getEntityCsvLines } from '@/lib/csv'
import {
  createColumnChangeLog,
  getEntityDescriptors,
  getExportDescriptors,
  logColumnChange,
  removeMetadataField,
  renameMetadataField,
  replayColumnChanges
} from '@/lib/descriptors'
import { isEpisodeInLoadedScope } from '@/lib/episodes'
import { getTaskTypePriorityOfProd } from '@/lib/productions'
import { buildSequenceIndex, indexSearch } from '@/lib/indexing'
import {
  sortByName,
  sortByPersonName,
  sortSequences,
  sortSequenceResult,
  sortValidationColumns
} from '@/lib/sorting'
import {
  addRowToSelectionGrid,
  buildSelectionGrid,
  clearSelectionGrid,
  removeRowFromSelectionGrid
} from '@/lib/selection'
import { applyFilters, getFilters, getKeyWords } from '@/lib/filtering'
import { addSavedRow, getSavedList } from '@/lib/searchfilters'
import { getFilledColumns, removeModelFromList, trackEdit } from '@/lib/models'
import { computeStats, countEntities } from '@/lib/stats'
import {
  ADD_SEQUENCE,
  ADD_SELECTED_TASK,
  ADD_SELECTED_TASKS,
  CHANGE_SEQUENCE_SORT,
  CLEAR_SELECTED_SEQUENCES,
  CLEAR_SELECTED_TASKS,
  CLEAR_SHOTS,
  COMPUTE_SEQUENCE_STATS,
  CREATE_TASKS_END,
  DELETE_METADATA_DESCRIPTOR_END,
  DELETE_TASK_END,
  EDIT_SEQUENCE_END,
  IMPORT_SEQUENCES_END,
  LOAD_SEQUENCES_END,
  LOCK_SEQUENCE,
  NEW_SEQUENCE_END,
  NEW_TASK_END,
  REMOVE_SEQUENCE,
  REMOVE_SEQUENCE_SEARCH,
  REMOVE_SELECTED_TASK,
  SAVE_SEQUENCE_SEARCH_END,
  SEQUENCE_CSV_FILE_SELECTED,
  SET_CURRENT_EPISODE,
  SET_CURRENT_PRODUCTION,
  SET_SEQUENCE_LIST_SCROLL_POSITION,
  SET_SEQUENCE_SEARCH,
  SET_SEQUENCE_STATS_SEARCH,
  SET_SEQUENCES_WITH_TASKS,
  SET_PREVIEW,
  SORT_SEQUENCES,
  UNLOCK_SEQUENCE,
  UPDATE_SEQUENCE,
  UPDATE_METADATA_DESCRIPTOR_END,
  RESET_SEQUENCES,
  RESET_ALL
} from '@/store/mutation-types'

const helpers = {
  buildResult(
    state,
    {
      sequenceSearch,
      production,
      sorting,
      taskStatusMap,
      taskTypeMap,
      persons,
      taskMap
    },
    applySequenceFilters = true
  ) {
    const taskTypes = Array.from(taskTypeMap.values()).filter(
      taskType => taskType.for_entity === 'Sequence'
    )
    const taskStatuses = Array.from(taskStatusMap.values())
    const query = sequenceSearch
    const keywords = getKeyWords(query) || []
    const filters = getFilters({
      entryIndex: cache.sequenceIndex,
      assetTypes: [],
      taskTypes,
      taskStatuses,
      descriptors: getEntityDescriptors(production, 'Sequence'),
      persons,
      query
    })
    let result = indexSearch(cache.sequenceIndex, keywords) || cache.sequences
    if (applySequenceFilters) {
      result = applyFilters(result, filters, taskMap)
    }
    result = sortSequenceResult(result, sorting, taskTypeMap, taskMap)
    cache.result = result
    cache.sorting = sorting || []

    // A new array: the sort works in place, and the same one reaches no render.
    const displayedSequences = [...result]

    helpers.setListStats(state, result)
    Object.assign(state, {
      displayedSequences: displayedSequences,
      sequenceFilledColumns: getFilledColumns(displayedSequences),
      sequenceSearchText: sequenceSearch,
      sequenceSelectionGrid: buildSelectionGrid()
    })
    return result
  },

  // A row joining the list takes its place in the order of its rows. The
  // Shots page loads the sequences with their tasks too, and does not apply
  // the sort of the Sequences page.
  sortList(sequences) {
    if (!cache.sorting) return sortSequences(sequences)
    return sortSequenceResult(
      sequences,
      cache.sorting,
      taskTypesStore.cache.taskTypeMap,
      tasksStore.state.taskMap
    )
  },

  showInfoColumns(state, sequence) {
    if (sequence.description) state.isSequenceDescription = true
    if (sequence.data?.resolution) state.isSequenceResolution = true
  },

  // The listed rows, which "Create tasks", "Select column" and "Delete all"
  // read, hold the cached sequences: an edit puts copies among the displayed
  // ones.
  setListedRows(state) {
    cache.result = state.displayedSequences
      .map(({ id }) => cache.sequenceMap.get(id))
      .filter(Boolean)
  },

  getSequenceName(sequence) {
    if (sequence.episode_name) {
      return `${sequence.episode_name} / ${sequence.name}`
    }
    return sequence.name
  },

  // Sequences reach the cache from several loads (with tasks, plain list,
  // single fetch, creation); resolve the episode the same way for all so
  // the derived names never depend on which one ran.
  setEpisodeInfo(sequence, episodeMap) {
    const episode = episodeMap?.get(sequence.parent_id || sequence.episode_id)
    if (episode) {
      Object.assign(sequence, {
        episode_id: episode.id,
        episode_name: episode.name
      })
    }
    sequence.full_name = helpers.getSequenceName(sequence)
  },

  populateTask(production, task, sequence, taskTypeMap, taskStatusMap) {
    task.name = getTaskTypePriorityOfProd(
      taskTypeMap.get(task.task_type_id),
      production
    ).toString()
    task.task_status_short_name = taskStatusMap.get(
      task.task_status_id
    )?.short_name

    Object.assign(task, {
      project_id: sequence.production_id,
      sequence_id: sequence.id,
      entity_name: helpers.getSequenceName(sequence),
      entity_type_name: 'Sequence',
      entity: {
        id: sequence.id,
        preview_file_id: sequence.preview_file_id
      }
    })

    return task
  },

  setListStats(state, sequences) {
    let timeSpent = 0
    let estimation = 0
    sequences
      .filter(e => !e.canceled)
      .forEach(sequence => {
        // A sequence added or created live carries no totals yet.
        timeSpent += sequence.timeSpent || 0
        estimation += sequence.estimation || 0
      })
    Object.assign(state, {
      displayedSequencesCount: sequences.length,
      displayedSequencesLength: sequences.filter(e => !e.canceled).length,
      displayedSequencesTimeSpent: timeSpent,
      displayedSequencesEstimation: estimation
    })
  },

  sortValidationColumns(
    production,
    validationColumns,
    sequenceFilledColumns,
    taskTypeMap
  ) {
    const columns = [...validationColumns]
    return sortValidationColumns(columns, taskTypeMap, production)
  }
}

const cache = {
  // Settled or not, the last list load: the single-sequence load waits for
  // it before deciding, the response replaces the whole dataset.
  sequencesLoadingPromise: null,
  // Columns deleted or renamed: a list load replays on its response the
  // ones logged while it ran.
  columnChanges: createColumnChangeLog(),
  sequences: [],
  result: [],
  // The sort the rows are in: the one of the last search or sort change, an
  // empty sort after a plain load (by name), or null for their default order
  // after a load with tasks, a production switch, or a logout.
  sorting: null,
  sequenceIndex: {},
  // Mutate sequenceMap in place, never reassign it (see tasktypes.js).
  sequenceMap: new Map()
}

// Mirrors Zou's rename check: a name another sequence of the episode holds,
// canceled ones included, is refused. A film has a single scope.
const isSequenceNameTaken = (data, isTVShow) => {
  const sequence = cache.sequenceMap.get(data.id)
  if (!sequence) return false
  const name = data.name ?? sequence.name
  if (name === sequence.name) return false
  return cache.sequences.some(
    other =>
      other.id !== sequence.id &&
      other.name === name &&
      (!isTVShow || other.episode_id === sequence.episode_id)
  )
}

const initialState = {
  displayedSequences: [],
  displayedSequencesLength: 0,
  displayedSequencesTimeSpent: 0,
  displayedSequencesEstimation: 0,
  sequenceFilledColumns: [],
  sequenceSelectionGrid: new Set(),
  sequenceValidationColumns: [],
  isSequenceDescription: false,
  isSequenceEstimation: false,
  isSequenceResolution: false,
  isSequenceTime: false,
  isSequencesLoading: false,
  sequencesLoadingKey: null,

  sequenceListScrollPosition: 0,
  sequenceSearchText: '',
  sequenceSearchQueries: [],
  sequencesCsvFormData: null,
  searchSequenceFilters: [],
  sequenceSorting: [],
  selectedSequences: new Map(),

  sequenceStats: {},
  sequenceShotCounts: {}
}

const state = { ...initialState }

const getters = {
  sequenceSearchQueries: state => state.sequenceSearchQueries,
  sequencesCsvFormData: state => state.sequencesCsvFormData,
  sequenceSorting: state => state.sequenceSorting,

  isSequencesLoading: state => state.isSequencesLoading,
  sequencesLoadingKey: state => state.sequencesLoadingKey,
  displayedSequences: state => state.displayedSequences,
  displayedSequencesLength: state => state.displayedSequencesLength,
  displayedSequencesEstimation: state => state.displayedSequencesEstimation,
  displayedSequencesTimeSpent: state => state.displayedSequencesTimeSpent,
  isSequenceDescription: state => state.isSequenceDescription,
  isSequenceEstimation: state => state.isSequenceEstimation,
  isSequenceResolution: state => state.isSequenceResolution,
  isSequenceTime: state => state.isSequenceTime,

  sequenceMap: state => cache.sequenceMap,
  sequenceStats: state => state.sequenceStats,
  sequenceShotCounts: state => state.sequenceShotCounts,

  sequenceListScrollPosition: state => state.sequenceListScrollPosition,
  sequenceFilledColumns: state => state.sequenceFilledColumns,
  sequenceValidationColumns: state => state.sequenceValidationColumns,
  sequenceSelectionGrid: state => state.sequenceSelectionGrid,
  sequenceSearchText: state => state.sequenceSearchText,
  searchSequenceFilters: state => state.searchSequenceFilters,

  // In All mode the list spans the production, where sequence names repeat
  // from one episode to the next: qualify them with the episode name.
  sequenceOptions: (state, getters, rootState, rootGetters) => {
    const isAllEpisodes = rootGetters?.currentEpisode?.id === 'all'
    return state.displayedSequences.map(sequence => ({
      label: isAllEpisodes
        ? sequence.full_name || sequence.name
        : sequence.name,
      value: sequence.id
    }))
  }
}

const actions = {
  changeSequenceSort({ commit, rootGetters }, sortInfo) {
    const taskStatusMap = rootGetters.taskStatus
    const taskTypeMap = rootGetters.taskTypeMap
    const taskMap = rootGetters.taskMap
    const persons = rootGetters.people
    const production = rootGetters.currentProduction
    const sorting = sortInfo ? [sortInfo] : []
    commit(CHANGE_SEQUENCE_SORT, {
      taskStatusMap,
      taskTypeMap,
      taskMap,
      persons,
      production,
      sorting
    })
  },

  setSequenceSearch({ commit, rootGetters }, sequenceSearch) {
    const taskStatusMap = rootGetters.taskStatusMap
    const taskTypeMap = rootGetters.taskTypeMap
    const taskMap = rootGetters.taskMap
    const production = rootGetters.currentProduction
    const persons = rootGetters.people
    commit(SET_SEQUENCE_SEARCH, {
      sequenceSearch,
      persons,
      taskStatusMap,
      taskMap,
      taskTypeMap,
      production
    })
  },

  setSequenceStatsSearch({ commit, rootGetters }, sequenceSearch) {
    const taskStatusMap = rootGetters.taskStatusMap
    const taskTypeMap = rootGetters.taskTypeMap
    const taskMap = rootGetters.taskMap
    const production = rootGetters.currentProduction
    const persons = rootGetters.people
    commit(SET_SEQUENCE_STATS_SEARCH, {
      sequenceSearch,
      persons,
      taskStatusMap,
      taskMap,
      taskTypeMap,
      production
    })
  },

  saveSequenceSearch({ commit, rootGetters }, searchFilter) {
    const production = rootGetters.currentProduction
    return peopleApi
      .createFilter('sequence', searchFilter, production.id, 'Sequence')
      .then(searchQuery => {
        commit(SAVE_SEQUENCE_SEARCH_END, { searchQuery, production })
        return searchQuery
      })
  },

  removeSequenceSearch({ commit }, searchQuery) {
    return peopleApi.removeFilter(searchQuery).then(() => {
      commit(REMOVE_SEQUENCE_SEARCH, searchQuery)
    })
  },

  clearSelectedSequences({ commit }) {
    commit(CLEAR_SELECTED_SEQUENCES)
  },

  deleteAllSequenceTasks(
    { dispatch },
    { projectId, taskTypeId, selectionOnly }
  ) {
    let taskIds
    if (selectionOnly) {
      // A sequence received live comes without its tasks.
      taskIds = cache.result
        .map(sequence => sequence.validations?.get(taskTypeId))
        .filter(Boolean)
    }
    return dispatch('deleteAllTasks', { projectId, taskTypeId, taskIds })
  },

  initSequences({ commit, dispatch, state, rootState, rootGetters }) {
    const productionId = rootState.route.params.production_id
    dispatch('setLastProductionScreen', 'sequences')
    if (
      cache.sequences.length === 0 ||
      cache.sequences[0].production_id !== productionId ||
      cache.sequences[0].tasks.length === 0
    ) {
      return dispatch('loadSequences').then(() => {
        return dispatch('computeSequenceStats')
      })
    } else {
      return dispatch('computeSequenceStats')
    }
  },

  loadSequences({ commit, state, rootGetters }) {
    const production = rootGetters.currentProduction
    // A cold link mounts its page before the topbar sets the production:
    // the page loads again once it is there.
    if (!production) return Promise.resolve()
    const userFilters = rootGetters.userFilters
    const isTVShow = rootGetters.isTVShow
    const currentEpisode = rootGetters.currentEpisode
    // 'all' is the cross-episode pseudo-episode: list the whole production.
    const episode =
      isTVShow && currentEpisode?.id !== 'all' ? currentEpisode : null
    const episodeMap = rootGetters.episodeMap
    // Recorded with a marker: the pages that need the tasks refetch, while
    // the live insertion still knows which episode this dataset holds.
    const scope = isTVShow ? (currentEpisode?.id ?? '') : ''
    const loadingKey = `${production.id}/${scope}#partial`
    const columnChangesSeen = cache.columnChanges.count
    const loadingPromise = shotsApi
      .getSequences(production, episode)
      .then(sequences => {
        // A production or an episode switched during the fetch: its page
        // loads the sequences of the new scope.
        const currentScope = rootGetters.isTVShow
          ? (rootGetters.currentEpisode?.id ?? '')
          : ''
        if (
          production.id !== rootGetters.currentProduction?.id ||
          scope !== currentScope
        ) {
          return sequences
        }
        commit(LOAD_SEQUENCES_END, {
          sequences,
          columnChangesSeen,
          episodeMap,
          production,
          userFilters,
          loadingKey
        })
        return sequences
      })
    cache.sequencesLoadingPromise = loadingPromise.catch(() => [])
    return loadingPromise
  },

  loadSequencesWithTasks({ commit, state, rootGetters }) {
    const episodeMap = rootGetters.episodeMap
    const personMap = rootGetters.personMap
    const production = rootGetters.currentProduction
    let episode = rootGetters.currentEpisode
    const isAllEpisodes = episode?.id === 'all'
    const isTVShow = rootGetters.isTVShow
    const routeSequenceId = rootGetters.route.params.sequence_id
    const userFilters = rootGetters.userFilters
    const taskMap = rootGetters.taskMap
    const taskStatusMap = rootGetters.taskStatusMap
    const taskTypeMap = rootGetters.taskTypeMap

    if (!production) {
      return []
    }

    if (!episode && isTVShow) {
      if (rootGetters.episodes && rootGetters.episodes.length > 0) {
        episode = rootGetters.episodes[0]
        // Publish the fallback so the pages, which read currentEpisode to
        // build the scope they compare against, agree with the key below.
        commit(SET_CURRENT_EPISODE, episode.id)
      } else {
        commit(SET_SEQUENCES_WITH_TASKS, {
          sequences: [],
          episodeMap,
          personMap,
          production,
          userFilters,
          routeSequenceId,
          taskMap,
          taskTypeMap,
          taskStatusMap,
          loadingKey: `${production.id}/`
        })
        return []
      }
    }

    // Scope of the dataset about to be loaded, recorded for the pages that
    // decide whether their cache is stale. 'all' is a pseudo-episode: it must
    // be recorded as itself even though the request is not filtered by it.
    const loadingKey = `${production.id}/${isTVShow ? (episode?.id ?? '') : ''}`
    const columnChangesSeen = cache.columnChanges.count
    const loadingPromise = shotsApi
      .getSequencesWithTasks(production, isAllEpisodes ? null : episode)
      .then(sequences => {
        if (production.id !== rootGetters.currentProduction?.id) {
          return sequences
        }
        // Discard a response whose scope is not the one displayed any more
        // (the user switched episode mid-load).
        // An empty response carries no episode: compare the one requested.
        const isCurrentScope = isAllEpisodes
          ? rootGetters.currentEpisode?.id === 'all'
          : (sequences[0]?.episode_id ?? episode?.id) ===
            rootGetters.currentEpisode?.id
        if (!isTVShow || isCurrentScope) {
          commit(SET_SEQUENCES_WITH_TASKS, {
            sequences,
            columnChangesSeen,
            episodeMap,
            personMap,
            production,
            routeSequenceId,
            taskMap,
            taskTypeMap,
            taskStatusMap,
            userFilters,
            loadingKey
          })
        }
        return sequences
      })
    cache.sequencesLoadingPromise = loadingPromise.catch(() => [])
    return loadingPromise
  },

  newSequence({ commit, dispatch, state, rootGetters }, sequence) {
    const episodeMap = rootGetters.episodeMap
    const isTVShow = rootGetters.isTVShow
    if (
      cache.sequences.find(
        seq =>
          seq.name === sequence.name &&
          (!isTVShow || seq.episode_id === sequence.episode_id)
      )
    ) {
      return Promise.reject(new Error('Sequence already exists'))
    }
    // The caller may pick the task types itself, none included (schedule
    // creation); otherwise every production sequence task type is created.
    const chosenTaskTypeIds = sequence.taskTypeIds
    return shotsApi.newSequence(sequence).then(sequence => {
      commit(NEW_SEQUENCE_END, { sequence, episodeMap })
      const taskTypeIds =
        chosenTaskTypeIds || rootGetters.productionSequenceTaskTypeIds
      // An empty list means "all valid task types" server-side: skip the call.
      if (taskTypeIds.length === 0) return sequence
      return dispatch('createEntityTasks', {
        entityId: sequence.id,
        taskTypeIds
      })
        .then(() => {
          commit(SORT_SEQUENCES)
          return sequence
        })
        .catch(console.error)
    })
  },

  editSequence({ commit, rootGetters }, data) {
    if (isSequenceNameTaken(data, rootGetters.isTVShow)) {
      return Promise.reject(new Error('Sequence already exists'))
    }
    commit(LOCK_SEQUENCE, data)
    const trackedEdit = trackEdit(
      () => cache.sequenceMap.get(data.id),
      () => commit(EDIT_SEQUENCE_END, data)
    )
    return shotsApi
      .updateSequence(data)
      .then(
        result => {
          trackedEdit.keep()
          return result
        },
        err => {
          // A save Zou refuses puts back the values the changes replaced.
          const undoEdit = trackedEdit.undo()
          if (undoEdit) commit(EDIT_SEQUENCE_END, undoEdit)
          throw err
        }
      )
      .finally(() => {
        setTimeout(() => {
          commit(UNLOCK_SEQUENCE, data)
        }, 2000)
      })
  },

  deleteSequence({ commit, state }, sequence) {
    return shotsApi.deleteSequence(sequence).then(() => {
      commit(REMOVE_SEQUENCE, sequence)
      return sequence
    })
  },

  // A socket event passes { sequenceId, onlyInScope: true } so a sequence
  // created in another episode stays out of the loaded dataset. A load by id
  // (detail page) always adds.
  loadSequence({ commit, state, rootGetters }, payload) {
    const { sequenceId, onlyInScope = false } =
      typeof payload === 'string' ? { sequenceId: payload } : payload
    const displayedSequence = cache.sequenceMap.get(sequenceId)
    if (displayedSequence?.lock) return

    const episodeMap = rootGetters.episodeMap
    // A list load in flight replaces the whole dataset: fetch once it has
    // settled, so the payload is younger than its response and a sequence
    // deleted meanwhile is not re-inserted (the fetch fails instead). A
    // displayed sequence is refreshed now: waiting would apply this payload
    // after a younger response and undo it. The list actions never raise
    // isSequencesLoading: the promise, settled or not, is the only signal.
    const listSettled =
      (!displayedSequence && cache.sequencesLoadingPromise) || Promise.resolve()
    return listSettled
      .then(() => shotsApi.getSequence(sequenceId))
      .then(sequence => {
        if (cache.sequenceMap.get(sequence.id)) {
          commit(UPDATE_SEQUENCE, sequence)
          return sequence
        }
        // Displayed when its refresh started and gone since: deleted, or
        // dropped by a list load whose own response decides.
        if (displayedSequence) return sequence
        if (
          !onlyInScope ||
          isEpisodeInLoadedScope(
            state.sequencesLoadingKey,
            sequence.parent_id,
            sequence.project_id
          )
        ) {
          commit(ADD_SEQUENCE, { sequence, episodeMap })
        }
        return sequence
      })
  },

  computeSequenceStats({ commit, rootGetters }) {
    const taskStatusMap = rootGetters.taskStatusMap
    const taskMap = rootGetters.taskMap
    commit(COMPUTE_SEQUENCE_STATS, { taskStatusMap, taskMap })
  },

  resetSequences({ commit }) {
    commit(RESET_SEQUENCES)
  },

  uploadSequenceFile({ commit, state, rootGetters }, toUpdate) {
    const production = rootGetters.currentProduction
    return shotsApi
      .postSequencesCsv(production, state.sequencesCsvFormData, toUpdate)
      .then(() => {
        commit(IMPORT_SEQUENCES_END)
      })
  },

  getSequencesCsvLines({ state, rootGetters }) {
    // The rows of the search, or every row when it matches nothing.
    const sequences = cache.result?.length > 0 ? cache.result : cache.sequences
    return getEntityCsvLines(sequences, {
      descriptors: getExportDescriptors(
        rootGetters.currentProduction,
        'Sequence'
      ),
      hasEpisode: rootGetters.isTVShow,
      isEstimation: state.isSequenceEstimation,
      isTime: state.isSequenceTime,
      organisation: rootGetters.organisation,
      personMap: rootGetters.personMap,
      taskMap: rootGetters.taskMap,
      validationColumns: state.sequenceValidationColumns
    })
  }
}

const mutations = {
  [RESET_ALL](state) {
    Object.assign(state, { ...initialState })
    cache.sequences = []
    cache.result = []
    cache.sorting = null
    cache.sequenceIndex = {}
  },

  [SEQUENCE_CSV_FILE_SELECTED](state, formData) {
    state.sequencesCsvFormData = formData
  },

  [IMPORT_SEQUENCES_END](state) {
    state.sequencesCsvFormData = null
  },

  [CHANGE_SEQUENCE_SORT](
    state,
    { taskStatusMap, taskTypeMap, taskMap, production, sorting, persons }
  ) {
    const sequenceSearch = state.sequenceSearchText
    state.sequenceSorting = sorting
    helpers.buildResult(state, {
      persons,
      production,
      sorting,
      sequenceSearch,
      taskStatusMap,
      taskTypeMap,
      taskMap
    })
  },

  [REMOVE_SEQUENCE_SEARCH](state, searchQuery) {
    const queryIndex = state.sequenceSearchQueries.findIndex(
      query => query.id === searchQuery.id
    )
    if (queryIndex >= 0) {
      state.sequenceSearchQueries.splice(queryIndex, 1)
    }
  },

  [CLEAR_SHOTS](state) {
    cache.sequences = []
    cache.sorting = null
    state.displayedSequences = []
    state.sequencesLoadingKey = null
    cache.sequenceMap.clear()
    state.selectedSequences = new Map()
  },

  [CLEAR_SELECTED_SEQUENCES](state) {
    if (state.selectedSequences.size > 0) state.selectedSequences = new Map()
  },

  [SET_CURRENT_PRODUCTION](state, production) {
    state.sequenceSearchText = ''
  },

  [SET_SEQUENCES_WITH_TASKS](
    state,
    {
      episodeMap,
      userFilters,
      personMap,
      production,
      sequences,
      columnChangesSeen,
      taskMap,
      taskTypeMap,
      taskStatusMap,
      loadingKey
    }
  ) {
    // A column deleted or renamed during the load: the response may predate it.
    replayColumnChanges(
      sequences,
      cache.columnChanges,
      columnChangesSeen,
      production.id
    )
    const validationColumns = {}
    let isDescription = false
    let isTime = false
    let isEstimation = false
    let isResolution = false
    cache.sequenceMap.clear()
    sequences.forEach(sequence => {
      const taskIds = []
      const validations = new Map()
      let timeSpent = 0
      let estimation = 0
      sequence.project_name = production.name
      sequence.production_id = production.id
      helpers.setEpisodeInfo(sequence, episodeMap)
      sequence.tasks.forEach(task => {
        helpers.populateTask(
          production,
          task,
          sequence,
          taskTypeMap,
          taskStatusMap
        )
        timeSpent += task.duration
        estimation += task.estimation

        taskMap.set(task.id, task)
        validations.set(task.task_type_id, task.id)
        taskIds.push(task.id)

        const taskType = taskTypeMap.get(task.task_type_id)
        if (taskType && !validationColumns[taskType.name]) {
          validationColumns[taskType.name] = taskType.id
        }
        if (task.assignees.length > 1) {
          task.assignees = sortByPersonName(task.assignees, personMap)
        }
      })
      sequence.tasks = taskIds
      sequence.validations = validations
      sequence.timeSpent = timeSpent
      sequence.estimation = estimation

      if (!isTime && sequence.timeSpent > 0) isTime = true
      if (!isEstimation && sequence.estimation > 0) isEstimation = true
      if (!isDescription && sequence.description) isDescription = true
      if (!isResolution && sequence.data.resolution) isResolution = true

      cache.sequenceMap.set(sequence.id, sequence)
    })
    sequences = sortSequences(sequences)
    cache.sequences = sequences
    cache.result = sequences
    cache.sorting = null
    cache.sequenceIndex = buildSequenceIndex(sequences)

    const displayedSequences = cache.sequences
    const filledColumns = getFilledColumns(displayedSequences)

    state.sequenceValidationColumns = helpers.sortValidationColumns(
      production,
      Object.values(validationColumns),
      filledColumns,
      taskTypeMap
    )

    state.isSequenceTime = isTime
    state.isSequenceEstimation = isEstimation
    state.isSequenceDescription = isDescription
    state.isSequenceResolution = isResolution

    state.isSequencesLoading = false
    state.sequencesLoadingKey = loadingKey ?? null

    state.displayedSequences = displayedSequences
    state.displayedSequencesLength = displayedSequences.length
    state.sequenceFilledColumns = filledColumns

    state.sequenceSelectionGrid = buildSelectionGrid()
    helpers.setListStats(state, sequences)

    state.sequenceSearchQueries = getSavedList(
      userFilters,
      'sequence',
      production.id
    )
  },

  [SET_SEQUENCE_SEARCH](state, payload) {
    const sorting = state.sequenceSorting
    payload.sorting = sorting
    helpers.buildResult(state, payload)
  },

  [SET_SEQUENCE_STATS_SEARCH](state, payload) {
    const sorting = state.sequenceSorting
    payload.sorting = sorting
    const result = helpers.buildResult(state, payload, false)
    const descriptors = payload.production.descriptors
      ? payload.production.descriptors.filter(d => d.entity_type === 'Shot')
      : []
    state.searchSequenceFilters = getFilters({
      entryIndex: shotStore.cache.shotIndex,
      assetTypes: [],
      taskTypes: [],
      taskStatuses: [],
      descriptors,
      persons: [],
      query: payload.sequenceSearch
    })
    state.displayedSequences = result
    state.displayedSequencesLength = result.length
    state.sequenceSearchText = payload.sequenceSearch
  },

  [SET_SEQUENCE_LIST_SCROLL_POSITION](state, scrollPosition) {
    state.sequenceListScrollPosition = scrollPosition
  },

  [SAVE_SEQUENCE_SEARCH_END](state, { searchQuery }) {
    addSavedRow(state.sequenceSearchQueries, searchQuery)
  },

  [SET_PREVIEW](state, { entityId, previewId, taskMap }) {
    const sequence = state.displayedSequences.find(s => s.id === entityId)
    if (sequence) {
      sequence.preview_file_id = previewId
      // loadSequences fills displayedSequences without tasks, unlike
      // loadSequencesWithTasks.
      sequence.tasks?.forEach(taskId => {
        const task = taskMap.get(taskId)
        if (task?.entity) task.entity.preview_file_id = previewId
      })
    }
  },

  [NEW_SEQUENCE_END](state, { sequence, episodeMap }) {
    sequence.production_id = sequence.project_id
    sequence.preview_file_id = ''
    sequence.tasks = []
    sequence.validations = new Map()
    sequence.data = sequence.data || {}
    helpers.setEpisodeInfo(sequence, episodeMap)

    state.sequenceSelectionGrid = buildSelectionGrid()

    // zou emits sequence:new before this response lands, so the socket
    // handler may already have inserted the sequence through ADD_SEQUENCE:
    // merge into that copy instead of appending a second one.
    const knownSequence = cache.sequenceMap.get(sequence.id)
    if (knownSequence) {
      Object.assign(knownSequence, sequence)
    } else {
      // Each list copied from itself, like ADD_SEQUENCE: the displayed list
      // is a search result, and taking the whole list for it dropped the
      // search.
      cache.sequenceMap.set(sequence.id, sequence)
      cache.sequences = helpers.sortList([...cache.sequences, sequence])
      state.displayedSequences = helpers.sortList([
        ...state.displayedSequences,
        sequence
      ])
      helpers.setListedRows(state)
    }
    helpers.showInfoColumns(state, sequence)
    helpers.setListStats(state, state.displayedSequences)
    state.sequenceFilledColumns = getFilledColumns(state.displayedSequences)
    cache.sequenceIndex = buildSequenceIndex(cache.sequences)
  },

  // A new sequence gets its tasks once in the list, and they decide its place
  // under a task type sort. No search here: it would hide that sequence.
  [SORT_SEQUENCES](state) {
    cache.sequences = helpers.sortList([...cache.sequences])
    state.displayedSequences = helpers.sortList([...state.displayedSequences])
    helpers.setListedRows(state)
  },

  [EDIT_SEQUENCE_END](state, newSequence) {
    const sequence = cache.sequenceMap.get(newSequence.id)
    // Outside the loaded list, the sequence is left alone and its update
    // still goes out.
    if (!sequence) return

    const copyNewSequence = { ...newSequence }
    copyNewSequence.data = { ...sequence.data, ...newSequence.data }
    Object.assign(sequence, copyNewSequence)
    state.displayedSequences = state.displayedSequences.map(stateSequence => {
      if (stateSequence.id === newSequence.id) {
        return { ...sequence }
      }
      return stateSequence
    })
    cache.sequenceIndex = buildSequenceIndex(cache.sequences)
    helpers.showInfoColumns(state, sequence)
  },

  [LOAD_SEQUENCES_END](
    state,
    {
      sequences,
      columnChangesSeen,
      episodeMap,
      production,
      userFilters,
      loadingKey
    }
  ) {
    cache.sequenceMap.clear()
    state.sequenceSearchQueries = production
      ? getSavedList(userFilters, 'sequence', production.id)
      : []
    if (!sequences) sequences = []
    // A column deleted or renamed during the load: the response may predate it.
    replayColumnChanges(
      sequences,
      cache.columnChanges,
      columnChangesSeen,
      production?.id
    )
    sequences.forEach(sequence => {
      cache.sequenceMap.set(sequence.id, sequence)
      helpers.setEpisodeInfo(sequence, episodeMap)
    })
    cache.sequences = sortByName(sequences)
    // By name, as a search without a sort.
    cache.sorting = []
    cache.sequenceIndex = buildSequenceIndex(cache.sequences)
    state.displayedSequences = cache.sequences
    state.displayedSequencesLength = cache.sequences.length
    // This task-less dataset replaces the one the recorded scope describes.
    state.sequencesLoadingKey = loadingKey ?? null
  },

  [COMPUTE_SEQUENCE_STATS](state, { taskMap, taskStatusMap }) {
    let shots = shotStore.cache.shots
    if (state.searchSequenceFilters.length > 0) {
      shots = applyFilters(shots, state.searchSequenceFilters, {})
      shots = shots.filter(shot => !shot.canceled)
    }
    state.sequenceStats = computeStats(
      shots,
      'sequence_id',
      taskStatusMap,
      taskMap
    )
    state.sequenceShotCounts = countEntities(shots, 'sequence_id')
  },

  [CREATE_TASKS_END](state, { tasks, production, taskTypeMap, taskStatusMap }) {
    tasks.forEach(task => {
      if (task) {
        const sequence = cache.sequenceMap.get(task.entity_id)
        if (sequence) {
          helpers.populateTask(
            production,
            task,
            sequence,
            taskTypeMap,
            taskStatusMap
          )
          // A sequence added live has no task columns yet.
          if (!sequence.validations) sequence.validations = new Map()
          if (!sequence.tasks) sequence.tasks = []
          sequence.validations.set(task.task_type_id, task.id)
          sequence.tasks.push(task.id)
          const displayedSequence = state.displayedSequences.find(
            e => e.id === sequence.id
          )
          if (displayedSequence) {
            displayedSequence.validations = new Map(sequence.validations)
          }
        }
      }
    })
  },

  [REMOVE_SELECTED_TASK](state, validationInfo) {
    state.sequenceSelectionGrid.delete(
      `${validationInfo.x}-${validationInfo.y}`
    )
  },

  [ADD_SELECTED_TASK](state, validationInfo) {
    state.sequenceSelectionGrid.add(`${validationInfo.x}-${validationInfo.y}`)
    // Unselect the lines. An empty selection keeps its Map: the lists read
    // it in every row, and a new one renders them all at each cell click.
    if (state.selectedSequences.size > 0) state.selectedSequences = new Map()
  },

  [ADD_SELECTED_TASKS](state, selection) {
    selection.forEach(validationInfo => {
      state.sequenceSelectionGrid.add(`${validationInfo.x}-${validationInfo.y}`)
    })
    if (state.selectedSequences.size > 0) state.selectedSequences = new Map()
  },

  [CLEAR_SELECTED_TASKS](state) {
    clearSelectionGrid(state.sequenceSelectionGrid)
  },

  [NEW_TASK_END](state, { task, production, taskTypeMap, taskStatusMap }) {
    const sequence = cache.sequenceMap.get(task.entity_id)
    if (sequence && task) {
      task = helpers.populateTask(
        production,
        task,
        sequence,
        taskTypeMap,
        taskStatusMap
      )
      // Add Column if it is missing
      if (!state.sequenceValidationColumns.includes(task.task_type_id)) {
        state.sequenceValidationColumns.push(task.task_type_id)
        state.sequenceFilledColumns[task.task_type_id] = true
      }
      // Push task and readds the whole map to activate the realtime display.
      if (!sequence.tasks) sequence.tasks = []
      sequence.tasks.push(task.id)
      if (!sequence.validations) sequence.validations = new Map()
      sequence.validations.set(task.task_type_id, task.id)
      const displayedSequence = state.displayedSequences.find(
        e => e.id === sequence.id
      )
      if (displayedSequence) {
        displayedSequence.validations = new Map(sequence.validations)
      }
    }
  },

  [DELETE_TASK_END](state, task) {
    const sequence = cache.sequenceMap.get(task.entity_id)
    // loadSequences fills the map without tasks, unlike
    // loadSequencesWithTasks.
    if (sequence?.tasks) {
      const validations = new Map(sequence.validations)
      validations.delete(task.task_type_id)
      delete sequence.validations
      sequence.validations = validations
      const taskIndex = sequence.tasks.findIndex(
        sequenceTaskId => sequenceTaskId === task.id
      )
      if (taskIndex >= 0) sequence.tasks.splice(taskIndex, 1)
    }
  },

  [ADD_SEQUENCE](state, { sequence, episodeMap }) {
    // Each list copied from itself: a list load leaves them as the same
    // array, and pushing into each in place inserted the sequence twice.
    // The episode is resolved first, the sort reads its name.
    helpers.setEpisodeInfo(sequence, episodeMap)
    cache.sequenceMap.set(sequence.id, sequence)
    cache.sequences = helpers.sortList([...cache.sequences, sequence])
    state.displayedSequences = helpers.sortList([
      ...state.displayedSequences,
      sequence
    ])
    helpers.setListedRows(state)
    // The selected cells are keyed by their row.
    state.sequenceSelectionGrid = addRowToSelectionGrid(
      state.sequenceSelectionGrid,
      state.displayedSequences.indexOf(sequence)
    )
    helpers.showInfoColumns(state, sequence)
    cache.sequenceIndex = buildSequenceIndex(cache.sequences)
    state.displayedSequencesLength = state.displayedSequences.length
  },

  [UPDATE_SEQUENCE](state, sequence) {
    // The map holds raw objects: assigned through it only, the displayed
    // list would see no change.
    const displayedSequence = state.displayedSequences.find(
      ({ id }) => id === sequence.id
    )
    if (displayedSequence) Object.assign(displayedSequence, sequence)
    Object.assign(cache.sequenceMap.get(sequence.id), sequence)
    helpers.showInfoColumns(state, sequence)
    cache.sequenceIndex = buildSequenceIndex(cache.sequences)
  },

  [REMOVE_SEQUENCE](state, sequenceToDelete) {
    // The selected cells are keyed by their row.
    state.sequenceSelectionGrid = removeRowFromSelectionGrid(
      state.sequenceSelectionGrid,
      state.displayedSequences.findIndex(({ id }) => id === sequenceToDelete.id)
    )
    cache.sequenceMap.delete(sequenceToDelete.id)
    cache.sequences = removeModelFromList(cache.sequences, sequenceToDelete)
    cache.result = removeModelFromList(cache.result, sequenceToDelete)
    cache.sequenceIndex = buildSequenceIndex(cache.sequences)
    state.displayedSequences = removeModelFromList(
      state.displayedSequences,
      sequenceToDelete
    )
    helpers.setListStats(state, state.displayedSequences)
  },

  [LOCK_SEQUENCE](state, sequence) {
    sequence = cache.sequenceMap.get(sequence.id)
    if (sequence) {
      sequence.lock = !sequence.lock ? 1 : sequence.lock + 1
    }
  },

  [UNLOCK_SEQUENCE](state, sequence) {
    sequence = cache.sequenceMap.get(sequence.id)
    if (sequence) {
      sequence.lock = !sequence.lock ? 0 : sequence.lock - 1
    }
  },

  [UPDATE_METADATA_DESCRIPTOR_END](
    state,
    { descriptor, previousDescriptorFieldName }
  ) {
    if (
      descriptor.entity_type === 'Sequence' &&
      previousDescriptorFieldName &&
      previousDescriptorFieldName !== descriptor.field_name
    ) {
      renameMetadataField(
        cache.sequences,
        descriptor,
        previousDescriptorFieldName
      )
      logColumnChange(
        cache.columnChanges,
        descriptor,
        previousDescriptorFieldName
      )
    }
  },

  [DELETE_METADATA_DESCRIPTOR_END](state, { descriptor }) {
    if (descriptor?.entity_type === 'Sequence') {
      removeMetadataField(cache.sequences, descriptor)
      logColumnChange(cache.columnChanges, descriptor)
    }
  },

  [RESET_SEQUENCES](state) {
    const sequences = cache.result
    state.displayedSequences = sequences
    state.sequenceFilledColumns = getFilledColumns(state.displayedSequences)
  }
}

export default {
  actions,
  cache,
  getters,
  mutations,
  state
}
