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
import { getTaskTypePriorityOfProd } from '@/lib/productions'
import { buildEpisodeIndex, indexSearch } from '@/lib/indexing'
import {
  sortByName,
  sortByPersonName,
  sortEpisodeResult,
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
import { computeStats } from '@/lib/stats'
import {
  ADD_EPISODE,
  ADD_EPISODE_SEARCH,
  ADD_SELECTED_TASK,
  ADD_SELECTED_TASKS,
  CHANGE_EPISODE_SORT,
  CLEAR_EPISODES,
  CLEAR_SELECTED_EPISODES,
  CLEAR_SELECTED_TASKS,
  COMPUTE_EPISODE_STATS,
  CREATE_TASKS_END,
  DELETE_METADATA_DESCRIPTOR_END,
  DELETE_TASK_END,
  EDIT_EPISODE_END,
  EPISODE_CSV_FILE_SELECTED,
  IMPORT_EPISODES_END,
  LOAD_EPISODES_END,
  NEW_EPISODE_END,
  NEW_TASK_END,
  REMOVE_EPISODE,
  REMOVE_EPISODE_SEARCH,
  REMOVE_SELECTED_TASK,
  SET_CURRENT_EPISODE,
  SET_CURRENT_PRODUCTION,
  SET_EPISODE_LIST_SCROLL_POSITION,
  SET_EPISODE_SEARCH,
  SET_EPISODE_RETAKE_STATS,
  SET_EPISODE_STATS,
  SET_EPISODES_WITH_TASKS,
  SET_PREVIEW,
  SORT_EPISODES,
  UPDATE_EPISODE,
  UPDATE_METADATA_DESCRIPTOR_END,
  LOCK_EPISODE,
  UNLOCK_EPISODE,
  RESET_ALL
} from '@/store/mutation-types'

const EPISODE_STATUS = ['canceled', 'complete', 'running', 'standby']

const helpers = {
  buildResult(
    state,
    {
      episodeSearch,
      production,
      sorting,
      taskStatusMap,
      taskTypeMap,
      persons,
      taskMap
    }
  ) {
    const taskTypes = Array.from(taskTypeMap.values()).filter(
      taskType => taskType.for_entity === 'Episode'
    )
    const taskStatuses = Array.from(taskStatusMap.values())
    const query = episodeSearch
    const keywords = getKeyWords(query) || []
    const filters = getFilters({
      entryIndex: cache.episodeIndex,
      assetTypes: [],
      taskTypes,
      taskStatuses,
      descriptors: getEntityDescriptors(production, 'Episode'),
      persons,
      query
    })

    let result = indexSearch(cache.episodeIndex, keywords) || cache.episodes
    result = applyFilters(result, filters, taskMap)
    result = sortEpisodeResult(result, sorting, taskTypeMap, taskMap)
    cache.result = result

    // A new array: the sort works in place, and the same one reaches no render.
    const displayedEpisodes = [...result]

    helpers.setListStats(state, result)
    Object.assign(state, {
      displayedEpisodes: displayedEpisodes,
      episodeFilledColumns: getFilledColumns(displayedEpisodes),
      episodeSearchText: episodeSearch,
      episodeSelectionGrid: buildSelectionGrid()
    })
  },

  showInfoColumns(state, episode) {
    if (episode.description) state.isEpisodeDescription = true
    if (episode.data?.resolution) state.isEpisodeResolution = true
  },

  // A row joining a sorted list takes its place in the order of that list.
  sortList(state, episodes) {
    return sortEpisodeResult(
      episodes,
      state.isEpisodeListLoadedWithTasks ? state.episodeSorting : [],
      taskTypesStore.cache.taskTypeMap,
      tasksStore.state.taskMap
    )
  },

  populateTask(production, task, episode, taskTypeMap, taskStatusMap) {
    task.name = getTaskTypePriorityOfProd(
      taskTypeMap.get(task.task_type_id),
      production
    ).toString()
    task.task_status_short_name = taskStatusMap.get(
      task.task_status_id
    )?.short_name

    const episodeName = episode.name
    Object.assign(task, {
      project_id: episode.production_id,
      episode_id: episode.id,
      entity_name: episodeName,
      entity_type_name: 'Episode',
      entity: {
        id: episode.id,
        preview_file_id: episode.preview_file_id
      }
    })

    return task
  },

  // The listed rows, which "Create tasks", "Select column" and "Delete all"
  // read, hold the cached episodes: an edit puts copies among the displayed
  // ones, and a production switch clears the cache before them.
  setListedRows(state) {
    cache.result = state.displayedEpisodes
      .map(({ id }) => cache.episodeMap.get(id))
      .filter(Boolean)
  },

  setListStats(state, episodes) {
    let timeSpent = 0
    let estimation = 0
    episodes
      .filter(e => !e.canceled)
      .forEach(episode => {
        // An episode added or created live carries no totals yet.
        timeSpent += episode.timeSpent || 0
        estimation += episode.estimation || 0
      })
    Object.assign(state, {
      displayedEpisodesCount: episodes.length,
      displayedEpisodesLength: episodes.filter(e => !e.canceled).length,
      displayedEpisodesTimeSpent: timeSpent,
      displayedEpisodesEstimation: estimation
    })
  },

  sortValidationColumns(
    production,
    validationColumns,
    episodeFilledColumns,
    taskTypeMap
  ) {
    const columns = [...validationColumns]
    return sortValidationColumns(columns, taskTypeMap, production)
  },

  sortStatColumns(stats, taskTypeMap, production) {
    const validationColumnsMap = {}
    if (stats.all) {
      Object.keys(stats.all).forEach(entryId => {
        if (entryId !== 'all' && !stats.all[entryId].name) {
          validationColumnsMap[entryId] = true
        }
      })
    }
    const validationColumns = Object.keys(validationColumnsMap)
    return sortValidationColumns(validationColumns, taskTypeMap, production)
  }
}

const cache = {
  episodes: [],
  result: [],
  episodeIndex: {},
  episodeMap: new Map(),
  // Columns deleted or renamed: a list load replays on its response the
  // ones logged while it ran.
  columnChanges: createColumnChangeLog(),
  // A production switch sends a stats load while the one of the production
  // left may still run: only the last one sent lands.
  statsLoadCount: 0,
  retakeStatsLoadCount: 0
}

// Mirrors Zou's rename check: a name another episode of the production
// holds, canceled ones included, is refused.
const isEpisodeNameTaken = data => {
  const episode = cache.episodeMap.get(data.id)
  if (!episode) return false
  const name = data.name ?? episode.name
  if (name === episode.name) return false
  return cache.episodes.some(
    other => other.id !== episode.id && other.name === name
  )
}

const initialState = {
  currentEpisode: null,
  episodes: [],
  isEpisodeListLoaded: false,
  // Only the list of the Episodes page follows its sort: the plain list of the
  // topbar stays by name, and state.episodeSorting outlives a production.
  isEpisodeListLoadedWithTasks: false,

  displayedEpisodes: [],
  displayedEpisodesLength: 0,
  displayedEpisodesTimeSpent: 0,
  displayedEpisodesEstimation: 0,
  episodeFilledColumns: [],
  episodeSelectionGrid: new Set(),
  episodeValidationColumns: [],
  isEpisodeDescription: false,
  isEpisodeEstimation: false,
  isEpisodeResolution: false,
  isEpisodeTime: false,
  isEpisodesLoading: false,

  episodeListScrollPosition: 0,
  episodeSearchText: '',
  episodeSearchQueries: [],
  episodesCsvFormData: null,
  episodeSorting: [],
  selectedEpisodes: new Map(),

  episodeRetakeStats: {},
  episodeStats: {},
  episodeStatColumns: []
}

const state = { ...initialState }

const getters = {
  currentEpisode: state => state.currentEpisode,

  episodeSearchQueries: state => state.episodeSearchQueries,
  episodesCsvFormData: state => state.episodesCsvFormData,
  episodeSorting: state => state.episodeSorting,

  isEpisodesLoading: state => state.isEpisodesLoading,
  displayedEpisodes: state => state.displayedEpisodes,
  displayedEpisodesLength: state => state.displayedEpisodesLength,
  displayedEpisodesEstimation: state => state.displayedEpisodesEstimation,
  displayedEpisodesTimeSpent: state => state.displayedEpisodesTimeSpent,
  isEpisodeDescription: state => state.isEpisodeDescription,
  isEpisodeListLoadedWithTasks: state => state.isEpisodeListLoadedWithTasks,
  isEpisodeResolution: state => state.isEpisodeResolution,
  isEpisodeEstimation: state => state.isEpisodeEstimation,
  isEpisodeTime: state => state.isEpisodeTime,

  episodes: state => state.episodes,
  isEpisodeListLoaded: state => state.isEpisodeListLoaded,
  episodeMap: state => cache.episodeMap,
  episodeRetakeStats: state => state.episodeRetakeStats,
  episodeStats: state => state.episodeStats,
  episodeStatColumns: state => state.episodeStatColumns,

  episodeSearchText: state => state.episodeSearchText,
  episodeListScrollPosition: state => state.episodeListScrollPosition,
  episodeFilledColumns: state => state.episodeFilledColumns,
  episodeValidationColumns: state => state.episodeValidationColumns,
  episodeSelectionGrid: state => state.episodeSelectionGrid,

  episodeOptionGroups: state => {
    const groups = []
    const runnings = state.episodes.filter(e => e.status === 'running')
    const standbys = state.episodes.filter(e => e.status === 'standby')
    const completes = state.episodes.filter(e => e.status === 'complete')
    const canceleds = state.episodes.filter(e => e.status === 'canceled')

    const tmpGroups = [runnings, standbys, completes, canceleds]
    tmpGroups.forEach(group => {
      if (group.length > 0) {
        groups.push({
          name: group[0].status,
          episodeList: group.map(episode => {
            return { label: episode.name, value: episode.id }
          })
        })
      }
    })
    return groups
  }
}

const actions = {
  setCurrentEpisode({ commit }, episodeId) {
    commit(SET_CURRENT_EPISODE, episodeId)
  },

  changeEpisodeSort({ commit, rootGetters }, sortInfo) {
    const taskStatusMap = rootGetters.taskStatus
    const taskTypeMap = rootGetters.taskTypeMap
    const taskMap = rootGetters.taskMap
    const persons = rootGetters.people
    const production = rootGetters.currentProduction
    const sorting = sortInfo ? [sortInfo] : []
    commit(CHANGE_EPISODE_SORT, {
      taskStatusMap,
      taskTypeMap,
      taskMap,
      persons,
      production,
      sorting
    })
  },

  setEpisodeSearch({ commit, rootGetters }, episodeSearch) {
    const taskStatusMap = rootGetters.taskStatusMap
    const taskTypeMap = rootGetters.taskTypeMap
    const taskMap = rootGetters.taskMap
    const production = rootGetters.currentProduction
    const persons = rootGetters.people
    commit(SET_EPISODE_SEARCH, {
      episodeSearch,
      persons,
      taskStatusMap,
      taskMap,
      taskTypeMap,
      production
    })
  },

  saveEpisodeSearch({ commit, rootGetters }, searchFilter) {
    const production = rootGetters.currentProduction
    return peopleApi
      .createFilter('episode', searchFilter, production.id, 'Episode')
      .then(searchQuery => {
        commit(ADD_EPISODE_SEARCH, searchQuery)
        return searchQuery
      })
  },

  removeEpisodeSearch({ commit }, searchQuery) {
    return peopleApi.removeFilter(searchQuery).then(() => {
      commit(REMOVE_EPISODE_SEARCH, searchQuery)
    })
  },

  clearSelectedEpisodes({ commit }) {
    commit(CLEAR_SELECTED_EPISODES)
  },

  deleteAllEpisodeTasks(
    { dispatch },
    { projectId, taskTypeId, selectionOnly }
  ) {
    let taskIds
    if (selectionOnly) {
      // An episode received live comes without its tasks.
      taskIds = cache.result
        .map(episode => episode.validations?.get(taskTypeId))
        .filter(Boolean)
    }
    return dispatch('deleteAllTasks', { projectId, taskTypeId, taskIds })
  },

  initEpisodeStats({ commit, dispatch, state, rootState, rootGetters }) {
    const productionId = rootState.route.params.production_id
    const isTVShow = rootGetters.isTVShow
    dispatch('setLastProductionScreen', 'episodes')
    if (
      state.episodes.length === 0 ||
      state.episodes[0].production_id !== productionId
    ) {
      if (isTVShow) {
        // The page asks for the stats: it knows whether its load is the last.
        return dispatch('loadEpisodes')
      } else {
        return dispatch('resetEpisodeStats')
      }
    }
  },

  loadEpisode({ commit, state, rootGetters }, episodeId) {
    const episode = cache.episodeMap.get(episodeId)
    if (episode?.lock) return

    return shotsApi.getEpisode(episodeId).then(episode => {
      // The fetch may outlive a production switch: an episode of the
      // production left behind would stay in the list of the new one.
      if (episode.project_id !== rootGetters.currentProduction?.id) return
      if (cache.episodeMap.get(episode.id)) {
        commit(UPDATE_EPISODE, episode)
      } else {
        commit(ADD_EPISODE, episode)
      }
    })
  },

  // Episodes of an arbitrary production, without touching the
  // current-production episode state (used by cross-production pages).
  loadProductionEpisodes(context, production) {
    return shotsApi.getEpisodes(production)
  },

  loadEpisodes({ commit, state, rootGetters }) {
    const currentProduction = rootGetters.currentProduction
    const userFilters = rootGetters.userFilters
    const columnChangesSeen = cache.columnChanges.count
    return shotsApi.getEpisodes(currentProduction).then(episodes => {
      if (currentProduction?.id !== rootGetters.currentProduction?.id) {
        return episodes
      }
      // Read the route once the response is in: the user may have changed
      // episode during the fetch, and a snapshot taken at dispatch would
      // silently move the store back to the episode left behind.
      const routeEpisodeId = rootGetters.route.params.episode_id
      commit(LOAD_EPISODES_END, {
        episodes,
        columnChangesSeen,
        routeEpisodeId,
        userFilters
      })
      return episodes
    })
  },

  loadEpisodesWithTasks({ commit, state, rootGetters }) {
    const personMap = rootGetters.personMap
    const production = rootGetters.currentProduction
    const routeEpisodeId = rootGetters.route.params.episode_id
    const userFilters = rootGetters.userFilters
    const taskMap = rootGetters.taskMap
    const taskStatusMap = rootGetters.taskStatusMap
    const taskTypeMap = rootGetters.taskTypeMap
    const columnChangesSeen = cache.columnChanges.count
    return shotsApi.getEpisodesWithTasks(production).then(episodes => {
      if (production?.id !== rootGetters.currentProduction?.id) {
        return episodes
      }
      commit(SET_EPISODES_WITH_TASKS, {
        episodes,
        columnChangesSeen,
        routeEpisodeId,
        personMap,
        production,
        userFilters,
        taskMap,
        taskTypeMap,
        taskStatusMap
      })
      return episodes
    })
  },

  clearEpisodes({ commit }) {
    commit(CLEAR_EPISODES)
  },

  newEpisode({ commit, dispatch, state, rootGetters }, episode) {
    if (cache.episodes.find(ep => ep.name === episode.name)) {
      return Promise.reject(new Error('Episode already exists'))
    }
    // Read before the request: the production may change until it answers
    const production = rootGetters.currentProduction
    const taskTypeIds = rootGetters.productionEpisodeTaskTypeIds
    return shotsApi.newEpisode(episode).then(episode => {
      if (rootGetters.currentProduction?.id === production?.id) {
        commit(NEW_EPISODE_END, episode)
      }
      // An empty list means "all valid task types" server-side: skip the call.
      if (taskTypeIds.length === 0) return episode
      return dispatch('createEntityTasks', {
        entityId: episode.id,
        taskTypeIds
      })
        .then(() => {
          commit(SORT_EPISODES)
          return episode
        })
        .catch(console.error)
    })
  },

  editEpisode({ commit, state }, data) {
    if (isEpisodeNameTaken(data)) {
      return Promise.reject(new Error('Episode already exists'))
    }
    commit(LOCK_EPISODE, data)
    const trackedEdit = trackEdit(
      () => cache.episodeMap.get(data.id),
      () => commit(EDIT_EPISODE_END, data)
    )
    return shotsApi
      .updateEpisode(data)
      .then(
        result => {
          trackedEdit.keep()
          return result
        },
        err => {
          // A save Zou refuses puts back the values the changes replaced.
          const undoEdit = trackedEdit.undo()
          if (undoEdit) commit(EDIT_EPISODE_END, undoEdit)
          throw err
        }
      )
      .finally(() => {
        setTimeout(() => {
          commit(UNLOCK_EPISODE, data)
        }, 2000)
      })
  },

  deleteEpisode({ commit, state }, episode) {
    return shotsApi.deleteEpisode(episode).then(() => {
      commit(REMOVE_EPISODE, episode)
      return episode
    })
  },

  loadEpisodeStats({ commit, rootGetters }, productionId) {
    const taskTypeMap = rootGetters.taskTypeMap
    const production = rootGetters.currentProduction
    const count = ++cache.statsLoadCount
    commit(SET_EPISODE_STATS, { episodeStats: {}, taskTypeMap, production })
    return shotsApi.getEpisodeStats(productionId).then(episodeStats => {
      if (count === cache.statsLoadCount) {
        commit(SET_EPISODE_STATS, { episodeStats, taskTypeMap, production })
      }
      return episodeStats
    })
  },

  loadEpisodeRetakeStats({ commit, rootGetters }, productionId) {
    const count = ++cache.retakeStatsLoadCount
    commit(SET_EPISODE_RETAKE_STATS, { episodeRetakeStats: {} })
    // Zou refuses the retake stats to clients since 1.0.97. The role is read
    // on the requested production: the route may show another one by now.
    const isClient =
      !rootGetters.isCurrentUserAdmin &&
      rootGetters.currentUserRoleForProduction(productionId) === 'client'
    if (isClient) return Promise.resolve({})
    return shotsApi
      .getEpisodeRetakeStats(productionId)
      .then(episodeRetakeStats => {
        if (count === cache.retakeStatsLoadCount) {
          commit(SET_EPISODE_RETAKE_STATS, { episodeRetakeStats })
        }
        return episodeRetakeStats
      })
  },

  resetEpisodeStats({ commit, rootGetters }) {
    const taskStatusMap = rootGetters.taskStatusMap
    const taskMap = rootGetters.taskMap
    commit(COMPUTE_EPISODE_STATS, { taskStatusMap, taskMap })
  },

  uploadEpisodeFile({ commit, state }, { production, toUpdate }) {
    return shotsApi
      .postEpisodesCsv(production, state.episodesCsvFormData, toUpdate)
      .then(() => {
        commit(IMPORT_EPISODES_END)
      })
  },

  // `extraValues` write the columns that follow the description: the page
  // writes the status in the language of the user.
  getEpisodesCsvLines({ state, rootGetters }, { extraValues = [] } = {}) {
    // The rows of the search, or every row when it matches nothing.
    const episodes = cache.result?.length > 0 ? cache.result : cache.episodes
    return getEntityCsvLines(episodes, {
      descriptors: getExportDescriptors(
        rootGetters.currentProduction,
        'Episode'
      ),
      extraValues,
      isEstimation: state.isEpisodeEstimation,
      isTime: state.isEpisodeTime,
      organisation: rootGetters.organisation,
      personMap: rootGetters.personMap,
      taskMap: rootGetters.taskMap,
      taskTypeMap: rootGetters.taskTypeMap,
      validationColumns: state.episodeValidationColumns
    })
  }
}

const mutations = {
  [EPISODE_CSV_FILE_SELECTED](state, formData) {
    state.episodesCsvFormData = formData
  },

  [IMPORT_EPISODES_END](state) {
    state.episodesCsvFormData = null
  },

  [RESET_ALL](state) {
    Object.assign(state, { ...initialState })
    cache.episodes = []
    cache.result = []
    cache.episodeIndex = {}
  },

  [CHANGE_EPISODE_SORT](
    state,
    { taskStatusMap, taskTypeMap, taskMap, production, sorting, persons }
  ) {
    const episodeSearch = state.episodeSearchText
    state.episodeSorting = sorting
    helpers.buildResult(state, {
      persons,
      production,
      sorting,
      episodeSearch,
      taskStatusMap,
      taskTypeMap,
      taskMap
    })
  },

  // A new episode gets its tasks once in the list, and they decide its place
  // under a task type sort. No search here: it would hide that episode.
  [SORT_EPISODES](state) {
    cache.episodes = helpers.sortList(state, [...cache.episodes])
    state.displayedEpisodes = helpers.sortList(state, [
      ...state.displayedEpisodes
    ])
    helpers.setListedRows(state)
  },

  [ADD_EPISODE_SEARCH](state, searchQuery) {
    addSavedRow(state.episodeSearchQueries, searchQuery)
  },

  [REMOVE_EPISODE_SEARCH](state, searchQuery) {
    const queryIndex = state.episodeSearchQueries.findIndex(
      query => query.id === searchQuery.id
    )
    if (queryIndex >= 0) {
      state.episodeSearchQueries.splice(queryIndex, 1)
    }
  },

  [CLEAR_SELECTED_EPISODES](state) {
    if (state.selectedEpisodes.size > 0) state.selectedEpisodes = new Map()
  },

  [CLEAR_EPISODES](state) {
    state.episodes = []
    // The Episodes page takes them for a list already loaded with its tasks.
    state.episodeValidationColumns = []
    state.isEpisodeListLoaded = false
    state.currentEpisode = null
    cache.episodes = []
    cache.result = []
    state.isEpisodeListLoadedWithTasks = false
    cache.episodeIndex = {}
    // clear(), never a new Map(): the episodeMap getter has no reactive
    // dependency, so Vuex memoizes the reference captured at its first read.
    cache.episodeMap.clear()
  },

  [SET_CURRENT_EPISODE](state, episodeId) {
    if (episodeId && episodeId !== state.currentEpisode?.id) {
      if (['all', 'main'].includes(episodeId)) {
        state.currentEpisode = { id: episodeId }
      } else {
        state.currentEpisode = cache.episodeMap.get(episodeId)
      }
    }
  },

  [SET_CURRENT_PRODUCTION](state) {
    state.episodeSearchText = ''
  },

  [SET_EPISODES_WITH_TASKS](
    state,
    {
      production,
      episodes,
      columnChangesSeen,
      userFilters,
      taskMap,
      taskTypeMap,
      personMap,
      taskStatusMap
    }
  ) {
    // A column deleted or renamed during the load: the response may predate it.
    replayColumnChanges(
      episodes,
      cache.columnChanges,
      columnChangesSeen,
      production.id
    )
    const validationColumns = {}
    let isDescription = false
    let isTime = false
    let isEstimation = false
    let isResolution = false
    cache.episodeMap.clear()
    episodes.forEach(episode => {
      const taskIds = []
      const validations = new Map()
      let timeSpent = 0
      let estimation = 0
      episode.project_id = production.id
      episode.project_name = production.name
      episode.production_id = production.id
      episode.full_name = episode.name
      episode.tasks.forEach(task => {
        helpers.populateTask(
          production,
          task,
          episode,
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
      episode.tasks = taskIds
      episode.validations = validations
      episode.timeSpent = timeSpent
      episode.estimation = estimation

      if (!isTime && episode.timeSpent > 0) isTime = true
      if (!isEstimation && episode.estimation > 0) isEstimation = true
      if (!isDescription && episode.description) isDescription = true
      if (!isResolution && episode.data.resolution) isResolution = true

      cache.episodeMap.set(episode.id, episode)
    })
    episodes = sortByName(episodes)

    // The topbar may list an episode added live during the fetch: keep it
    // resolvable, or choosing it sets no current episode.
    state.episodes.forEach(episode => {
      if (!cache.episodeMap.has(episode.id)) {
        cache.episodeMap.set(episode.id, episode)
      }
    })
    cache.episodes = episodes
    cache.result = episodes
    state.isEpisodeListLoadedWithTasks = true
    cache.episodeIndex = buildEpisodeIndex(episodes)

    const displayedEpisodes = cache.episodes
    const filledColumns = getFilledColumns(displayedEpisodes)

    state.episodeValidationColumns = helpers.sortValidationColumns(
      production,
      Object.values(validationColumns),
      filledColumns,
      taskTypeMap
    )

    state.isEpisodeTime = isTime
    state.isEpisodeEstimation = isEstimation
    state.isEpisodeDescription = isDescription
    state.isEpisodeResolution = isResolution

    state.isEpisodesLoading = false

    state.displayedEpisodes = displayedEpisodes
    state.displayedEpisodesLength = displayedEpisodes.length
    state.episodeFilledColumns = filledColumns

    state.episodeSelectionGrid = buildSelectionGrid()
    helpers.setListStats(state, episodes)

    state.episodeSearchQueries = getSavedList(
      userFilters,
      'episode',
      production.id
    )
  },

  [ADD_EPISODE](state, episode) {
    // Each list copied from itself: after LOAD_EPISODES_END state.episodes and
    // the displayed list are the same array, and pushing into each in place
    // inserted the episode twice, while the Episodes page keeps its rows with
    // tasks in cache.episodes only and must not get the plain list instead.
    cache.episodeMap.set(episode.id, episode)
    state.episodes = sortByName([...state.episodes, episode])
    cache.episodes = helpers.sortList(state, [...cache.episodes, episode])
    state.displayedEpisodes = helpers.sortList(state, [
      ...state.displayedEpisodes,
      episode
    ])
    helpers.setListedRows(state)
    // The selected cells are keyed by their row.
    state.episodeSelectionGrid = addRowToSelectionGrid(
      state.episodeSelectionGrid,
      state.displayedEpisodes.indexOf(episode)
    )
    helpers.showInfoColumns(state, episode)
    cache.episodeIndex = buildEpisodeIndex(cache.episodes)
    state.displayedEpisodesLength = state.displayedEpisodes.length
  },

  [UPDATE_EPISODE](state, episode) {
    // The map holds raw objects: assigned through it first, the lists showing
    // the episode, the topbar selector among them, would see no change.
    const lists = [state.episodes, state.displayedEpisodes]
    lists.forEach(list => {
      const listedEpisode = list.find(({ id }) => id === episode.id)
      if (listedEpisode) Object.assign(listedEpisode, episode)
    })
    Object.assign(cache.episodeMap.get(episode.id), episode)
    helpers.showInfoColumns(state, episode)
    cache.episodeIndex = buildEpisodeIndex(cache.episodes)
    // A renamed episode moves in the topbar selector.
    state.episodes = sortByName([...state.episodes])
  },

  [REMOVE_EPISODE](state, episodeToDelete) {
    // The selected cells are keyed by their row.
    state.episodeSelectionGrid = removeRowFromSelectionGrid(
      state.episodeSelectionGrid,
      state.displayedEpisodes.findIndex(({ id }) => id === episodeToDelete.id)
    )
    cache.episodeMap.delete(episodeToDelete.id)
    cache.episodes = removeModelFromList(cache.episodes, episodeToDelete)
    // From the search result, not from the list it was just removed from:
    // recomputing it from cache.episodes would widen it to every episode.
    cache.result = removeModelFromList(cache.result, episodeToDelete)
    cache.episodeIndex = buildEpisodeIndex(cache.episodes)
    state.episodes = removeModelFromList(state.episodes, episodeToDelete)
    state.displayedEpisodes = removeModelFromList(
      state.displayedEpisodes,
      episodeToDelete
    )
    helpers.setListStats(state, state.displayedEpisodes)
  },

  [SET_EPISODE_SEARCH](state, payload) {
    const sorting = state.episodeSorting
    payload.sorting = sorting
    helpers.buildResult(state, payload)
  },

  [SET_EPISODE_LIST_SCROLL_POSITION](state, scrollPosition) {
    state.episodeListScrollPosition = scrollPosition
  },

  [NEW_EPISODE_END](state, episode) {
    episode.production_id = episode.project_id
    episode.preview_file_id = ''
    episode.tasks = []
    episode.validations = new Map()
    episode.data = episode.data || {}

    state.episodeSelectionGrid = buildSelectionGrid()

    // zou emits episode:new before this response lands, so the socket
    // handler may already have inserted the episode through ADD_EPISODE:
    // merge into that copy instead of appending a second one.
    const knownEpisode = cache.episodeMap.get(episode.id)
    if (knownEpisode) {
      Object.assign(knownEpisode, episode)
    } else {
      // Each list copied from itself, like ADD_EPISODE: the displayed list is
      // a search result, and taking it for the whole dataset dropped every
      // episode the search filtered out, the topbar selector included.
      cache.episodeMap.set(episode.id, episode)
      state.episodes = sortByName([...state.episodes, episode])
      cache.episodes = helpers.sortList(state, [...cache.episodes, episode])
      state.displayedEpisodes = helpers.sortList(state, [
        ...state.displayedEpisodes,
        episode
      ])
      helpers.setListedRows(state)
    }

    helpers.showInfoColumns(state, episode)
    helpers.setListStats(state, state.displayedEpisodes)
    state.episodeFilledColumns = getFilledColumns(state.displayedEpisodes)
    cache.episodeIndex = buildEpisodeIndex(cache.episodes)
  },

  [EDIT_EPISODE_END](state, newEpisode) {
    const episode = cache.episodeMap.get(newEpisode.id)
    // Outside the loaded list, the episode is left alone and its update
    // still goes out.
    if (!episode) return

    const episodeFromMain = state.episodes.find(e => e.id === newEpisode.id)
    const copyNewEpisode = { ...newEpisode }
    copyNewEpisode.data = { ...episode.data, ...newEpisode.data }
    Object.assign(episode, copyNewEpisode)
    Object.assign(episodeFromMain, copyNewEpisode)
    state.displayedEpisodes = state.displayedEpisodes.map(stateEpisode => {
      if (stateEpisode.id === newEpisode.id) {
        return { ...episode }
      }
      return stateEpisode
    })
    cache.episodeIndex = buildEpisodeIndex(cache.episodes)
    // A renamed episode moves in the topbar selector.
    state.episodes = sortByName([...state.episodes])
    helpers.showInfoColumns(state, episode)
  },

  [LOAD_EPISODES_END](state, { episodes, columnChangesSeen, routeEpisodeId }) {
    // The topbar refetches the list of a small production on every episode
    // change: a second response must not rebuild a list already loaded. An
    // empty list is rebuilt so the route episode is resolved again.
    if (state.isEpisodeListLoaded && state.episodes.length > 0) return
    if (!episodes) episodes = []
    // A column deleted or renamed during the load: the response may predate it.
    replayColumnChanges(episodes, cache.columnChanges, columnChangesSeen)
    // An episode:new received while the list was in flight filled the list
    // first, and the response may not hold that episode yet.
    const responseIds = new Set(episodes.map(({ id }) => id))
    const liveEpisodes = state.episodes.filter(({ id }) => !responseIds.has(id))
    episodes = episodes.concat(liveEpisodes)
    // The Episodes page may have loaded them with their tasks first: keep
    // those rows, refreshed, rather than plain ones without task columns.
    episodes = episodes.map(episode => {
      const loaded = cache.episodeMap.get(episode.id)
      return loaded?.validations ? Object.assign(loaded, episode) : episode
    })
    state.isEpisodeListLoaded = true
    cache.episodeMap.clear()
    episodes.forEach(episode => {
      if (!EPISODE_STATUS.includes(episode.status)) {
        episode.status = 'running'
      }
      cache.episodeMap.set(episode.id, episode)
    })
    state.episodes = sortByName(episodes)

    // Its own array: the Episodes page sorts this one in place, and the topbar
    // selector reads state.episodes.
    cache.episodes = [...state.episodes]
    cache.result = cache.episodes
    cache.episodeIndex = buildEpisodeIndex(state.episodes)

    state.displayedEpisodes = state.episodes
    state.displayedEpisodesLength = state.episodes.length

    // Set currentEpisode. The 'all' and 'main' pseudo-episodes are valid
    // even when the production has no episodes.
    if (routeEpisodeId === 'all') {
      state.currentEpisode = { id: 'all' }
    } else if (routeEpisodeId === 'main') {
      state.currentEpisode = { id: 'main' }
    } else if (state.episodes.length > 0) {
      if (routeEpisodeId) {
        state.currentEpisode = cache.episodeMap.get(routeEpisodeId)
      }
      if (!state.currentEpisode) {
        const runningEpisodes = state.episodes.filter(
          e => e.status === 'running'
        )
        if (runningEpisodes.length > 0) {
          state.currentEpisode = runningEpisodes[0]
        } else {
          state.currentEpisode = state.episodes[0]
        }
      }
    } else {
      state.currentEpisode = null
    }
  },

  [SET_EPISODE_STATS](state, { episodeStats, taskTypeMap, production }) {
    state.episodeStatColumns = helpers.sortStatColumns(
      episodeStats,
      taskTypeMap,
      production
    )
    state.episodeStats = episodeStats
  },

  // The columns come from the status stats, which count the same tasks: a
  // retake load that is skipped or fails must not empty the table.
  [SET_EPISODE_RETAKE_STATS](state, { episodeRetakeStats }) {
    state.episodeRetakeStats = episodeRetakeStats
  },

  [COMPUTE_EPISODE_STATS](state, { taskMap, taskStatusMap }) {
    state.episodeStats = computeStats(
      shotStore.cache.shots,
      'episode_id',
      taskStatusMap,
      taskMap
    )
  },

  [CREATE_TASKS_END](state, { tasks, production, taskTypeMap, taskStatusMap }) {
    tasks.forEach(task => {
      if (task) {
        const episode = cache.episodeMap.get(task.entity_id)
        if (episode) {
          helpers.populateTask(
            production,
            task,
            episode,
            taskTypeMap,
            taskStatusMap
          )
          // An episode added live has no task columns yet.
          if (!episode.validations) episode.validations = new Map()
          if (!episode.tasks) episode.tasks = []
          episode.validations.set(task.task_type_id, task.id)
          const displayedEpisode = state.displayedEpisodes.find(
            e => e.id === episode.id
          )
          if (displayedEpisode) {
            displayedEpisode.validations = new Map(episode.validations)
          }
          episode.tasks.push(task.id)
        }
      }
    })
  },

  [REMOVE_SELECTED_TASK](state, validationInfo) {
    state.episodeSelectionGrid.delete(`${validationInfo.x}-${validationInfo.y}`)
  },

  [ADD_SELECTED_TASK](state, validationInfo) {
    state.episodeSelectionGrid.add(`${validationInfo.x}-${validationInfo.y}`)
    // Unselect the lines. An empty selection keeps its Map: the lists read
    // it in every row, and a new one renders them all at each cell click.
    if (state.selectedEpisodes.size > 0) state.selectedEpisodes = new Map()
  },

  [ADD_SELECTED_TASKS](state, selection) {
    selection.forEach(validationInfo => {
      state.episodeSelectionGrid.add(`${validationInfo.x}-${validationInfo.y}`)
    })
    if (state.selectedEpisodes.size > 0) state.selectedEpisodes = new Map()
  },

  [CLEAR_SELECTED_TASKS](state) {
    clearSelectionGrid(state.episodeSelectionGrid)
  },

  [NEW_TASK_END](state, { task, taskTypeMap, taskStatusMap, production }) {
    const episode = cache.episodeMap.get(task.entity_id)
    if (episode && task) {
      task = helpers.populateTask(
        production,
        task,
        episode,
        taskTypeMap,
        taskStatusMap
      )
      // Add Column if it is missing
      if (!state.episodeValidationColumns.includes(task.task_type_id)) {
        state.episodeValidationColumns.push(task.task_type_id)
        state.episodeFilledColumns[task.task_type_id] = true
      }
      // Push task and readds the whole map to activate the realtime display.
      if (!episode.tasks) episode.tasks = []
      episode.tasks.push(task.id)
      if (!episode.validations) episode.validations = new Map()
      episode.validations.set(task.task_type_id, task.id)
      const displayedEpisode = state.displayedEpisodes.find(
        e => e.id === episode.id
      )
      if (displayedEpisode) {
        displayedEpisode.validations = new Map(episode.validations)
      }
    }
  },

  [DELETE_TASK_END](state, task) {
    const episode = cache.episodeMap.get(task.entity_id)
    // loadEpisodes fills the map without tasks, unlike
    // loadEpisodesWithTasks.
    if (episode?.tasks) {
      const validations = new Map(episode.validations)
      validations.delete(task.task_type_id)
      delete episode.validations
      episode.validations = validations
      const taskIndex = episode.tasks.findIndex(
        episodeTaskId => episodeTaskId === task.id
      )
      if (taskIndex >= 0) episode.tasks.splice(taskIndex, 1)
    }
  },

  [SET_PREVIEW](state, { entityId, previewId, taskMap }) {
    const episode = state.displayedEpisodes.find(e => e.id === entityId)
    if (episode) {
      episode.preview_file_id = previewId
      // loadEpisodes fills displayedEpisodes without tasks, unlike
      // loadEpisodesWithTasks.
      episode.tasks?.forEach(taskId => {
        const task = taskMap.get(taskId)
        if (task?.entity) task.entity.preview_file_id = previewId
      })
    }
  },

  [UPDATE_METADATA_DESCRIPTOR_END](
    state,
    { descriptor, previousDescriptorFieldName }
  ) {
    if (
      descriptor.entity_type === 'Episode' &&
      previousDescriptorFieldName &&
      previousDescriptorFieldName !== descriptor.field_name
    ) {
      renameMetadataField(
        cache.episodes,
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
    if (descriptor?.entity_type === 'Episode') {
      removeMetadataField(cache.episodes, descriptor)
      logColumnChange(cache.columnChanges, descriptor)
    }
  },

  [LOCK_EPISODE](state, episode) {
    episode = cache.episodeMap.get(episode.id)
    if (episode) {
      episode.lock = !episode.lock ? 1 : episode.lock + 1
    }
  },

  [UNLOCK_EPISODE](state, episode) {
    episode = cache.episodeMap.get(episode.id)
    if (episode) {
      episode.lock = !episode.lock ? 0 : episode.lock - 1
    }
  }
}

export default {
  actions,
  cache,
  getters,
  mutations,
  state
}
