import moment from 'moment'

import entitiesApi from '@/store/api/entities'
import peopleApi from '@/store/api/people'
import shotsApi from '@/store/api/shots'

import episodeStore from '@/store/modules/episodes'
import productionsStore from '@/store/modules/productions'
import sequenceStore from '@/store/modules/sequences'
import tasksStore from '@/store/modules/tasks'
import taskStatusStore from '@/store/modules/taskstatus'
import taskTypesStore from '@/store/modules/tasktypes'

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
import { captureBug } from '@/lib/errors'
import { PAGE_SIZE } from '@/lib/pagination'
import { getTaskTypePriorityOfProd } from '@/lib/productions'
import {
  insertShotInPage,
  insertSortedShot,
  sortByPersonName,
  sortShotResult,
  sortShots,
  sortValidationColumns
} from '@/lib/sorting'
import {
  addRowToSelectionGrid,
  buildSelectionGrid,
  clearSelectionGrid
} from '@/lib/selection'
import {
  getFilledColumns,
  getOwnValue,
  groupEntitiesByParents,
  removeModelFromList,
  setCanceled,
  trackEdit
} from '@/lib/models'
import { minutesToDays } from '@/lib/time'
import {
  buildShotIndex,
  getShotIndexWords,
  indexSearch,
  removeEntryFromIndex,
  updateEntryInIndex
} from '@/lib/indexing'
import { applyFilters, getFilters, getKeyWords } from '@/lib/filtering'
import { addSavedRow, getSavedList } from '@/lib/searchfilters'

import {
  CLEAR_SHOTS,
  LOAD_SHOTS_START,
  LOAD_SHOTS_ERROR,
  LOAD_SHOTS_END,
  END_SHOTS_LOADING,
  MARK_SHOTS_PARTIAL,
  SORT_VALIDATION_COLUMNS,
  SET_CURRENT_EPISODE,
  SHOT_CSV_FILE_SELECTED,
  IMPORT_SHOTS_END,
  NEW_SHOT_END,
  EDIT_SHOT_END,
  ADD_SHOT,
  UPDATE_SHOT,
  REMOVE_SHOT,
  REMOVE_SHOTS,
  CANCEL_SHOT,
  RESTORE_SHOT_END,
  NEW_TASK_END,
  CREATE_TASKS_END,
  SET_SHOT_SEARCH,
  SET_CURRENT_PRODUCTION,
  DISPLAY_MORE_SHOTS,
  SET_SHOT_LIST_SCROLL_POSITION,
  REMOVE_SELECTED_TASK,
  ADD_SELECTED_TASK,
  ADD_SELECTED_TASKS,
  DELETE_METADATA_DESCRIPTOR_END,
  DELETE_TASK_END,
  CLEAR_SELECTED_TASKS,
  SET_PREVIEW,
  SAVE_SHOT_SEARCH_END,
  SAVE_SHOT_SEARCH_FILTER_GROUP_END,
  REMOVE_SHOT_SEARCH_END,
  REMOVE_SHOT_SEARCH_FILTER_GROUP_END,
  CHANGE_SHOT_SORT,
  UPDATE_METADATA_DESCRIPTOR_END,
  LOCK_SHOT,
  UNLOCK_SHOT,
  RESET_ALL,
  CLEAR_SELECTED_SHOTS,
  SET_SHOT_SELECTION,
  LOAD_TASK_END
} from '@/store/mutation-types'

const cache = {
  shots: [],
  // Shots deleted while a list load runs: its response may still hold them.
  removedShotIds: new Set(),
  // Columns deleted or renamed: a list load replays on its response the
  // ones logged while it ran.
  columnChanges: createColumnChangeLog(),
  shotsLoadingPromise: null,
  shotsLoadingKey: null,
  shotMap: new Map(),
  shotIndex: {},
  result: []
}

// The inline cells of the shots list save on every keystroke: the edits of a
// shot dispatched within this delay go to the server as one request, so a
// typed number reaches it (and its version history) as a single value.
const EDIT_SHOT_DELAY = 400
const pendingEdits = new Map()

const mergeShotEdits = (previous, next) => {
  const merged = { ...previous, ...next }
  if (previous.data && next.data) {
    merged.data = { ...previous.data, ...next.data }
  }
  return merged
}

// Shows the edit at once, and returns it followed until its save settles.
const applyShotEdit = ({ commit, rootGetters }, data) => {
  commit(LOCK_SHOT, data)
  return trackEdit(
    () => cache.shotMap.get(data.id),
    () =>
      commit(EDIT_SHOT_END, {
        newShot: data,
        sequences: rootGetters.displayedSequences
      })
  )
}

// Mirrors Zou's rename check: once the name or the sequence changes, a name
// another shot of the sequence holds, canceled ones included, is refused.
const isShotNameTaken = data => {
  const shot = cache.shotMap.get(data.id)
  if (!shot) return false
  const name = data.name ?? shot.name
  const sequenceId = data.sequence_id ?? shot.sequence_id
  if (name === shot.name && sequenceId === shot.sequence_id) return false
  return cache.shots.some(
    other =>
      other.id !== shot.id &&
      other.name === name &&
      other.sequence_id === sequenceId
  )
}

// A save Zou refuses puts back the values the changes replaced.
const undoShotEdit = ({ commit, rootGetters }, trackedEdit) => {
  const undoEdit = trackedEdit.undo()
  if (undoEdit) {
    commit(EDIT_SHOT_END, {
      newShot: undoEdit,
      sequences: rootGetters.displayedSequences
    })
  }
}

// The list and a shot added live read the search with the same task types.
const getShotTaskTypes = taskTypeMap =>
  Array.from(taskTypeMap.values()).filter(
    taskType => taskType.for_entity === 'Shot'
  )

const helpers = {
  getCurrentProduction() {
    return productionsStore.getters.currentProduction(productionsStore.state)
  },
  getTaskStatus(taskStatusId) {
    return taskStatusStore.cache.taskStatusMap.get(taskStatusId)
  },
  getTaskType(taskTypeId) {
    return taskTypesStore.cache.taskTypeMap.get(taskTypeId)
  },

  getShotName(shot) {
    let shotName = `${shot.sequence_name} / ${shot.name}`
    if (shot.episode_name) {
      shotName = `${shot.episode_name} / ${shotName}`
    }
    return shotName
  },

  populateTask(task, shot) {
    task.name = getTaskTypePriorityOfProd(
      helpers.getTaskType(task.task_type_id),
      helpers.getCurrentProduction()
    ).toString()
    task.task_status_short_name = helpers.getTaskStatus(
      task.task_status_id
    )?.short_name

    const shotName = helpers.getShotName(shot)
    Object.assign(task, {
      project_id: shot.production_id,
      entity_name: shotName,
      entity_type_name: 'Shot',
      sequence_name: shot.sequence_name,
      entity: {
        id: shot.id,
        preview_file_id: shot.preview_file_id
      }
    })

    return task
  },

  setListStats(state, shots) {
    let timeSpent = 0
    let estimation = 0
    let nbFrames = 0
    let nbDrawings = 0
    shots
      .filter(s => !s.canceled)
      .forEach(shot => {
        timeSpent += shot.timeSpent
        estimation += shot.estimation
        nbFrames += shot.nb_frames
        nbDrawings += shot.nb_drawings || 0
      })
    Object.assign(state, {
      displayedShotsCount: shots.length,
      displayedShotsLength: shots.filter(s => !s.canceled).length,
      displayedShotsTimeSpent: timeSpent,
      displayedShotsEstimation: estimation,
      displayedShotsFrames: nbFrames,
      displayedShotsDrawings: nbDrawings
    })
  },

  sortValidationColumns(validationColumns, shotFilledColumns, taskTypeMap) {
    const columns = [...validationColumns]
    return sortValidationColumns(
      columns,
      taskTypeMap,
      helpers.getCurrentProduction()
    )
  },

  buildResult(
    state,
    {
      shotSearch,
      production,
      sorting,
      taskStatusMap,
      taskTypeMap,
      persons,
      taskMap
    }
  ) {
    const taskTypes = getShotTaskTypes(taskTypeMap)
    const taskStatuses = Array.from(taskStatusMap.values())

    const query = shotSearch
    const keywords = getKeyWords(query) || []
    const filters = getFilters({
      entryIndex: cache.shotIndex,
      assetTypes: [],
      taskTypes,
      taskStatuses,
      descriptors: getEntityDescriptors(production, 'Shot'),
      persons,
      query
    })
    let result = indexSearch(cache.shotIndex, keywords) || cache.shots
    result = applyFilters(result, filters, taskMap)
    result = sortShotResult(result, sorting, taskTypeMap, taskMap)
    cache.result = result

    const limit =
      state.displayedShots.length > PAGE_SIZE
        ? state.displayedShots.length
        : PAGE_SIZE
    const displayedShots = result.slice(0, limit)

    helpers.setListStats(state, result)
    Object.assign(state, {
      displayedShots: displayedShots,
      shotFilledColumns: getFilledColumns(displayedShots),
      shotSearchText: shotSearch,
      shotSelectionGrid: buildSelectionGrid()
    })
  }
}

const initialState = {
  shotSearchText: '',
  shotSearchQueries: [],
  shotSearchFilterGroups: [],
  shotSorting: [],

  isFps: false,
  isFrames: false,
  isFrameIn: false,
  isFrameOut: false,
  isMaxRetakes: false,
  isResolution: false,
  isShotDescription: false,
  isShotEstimation: false,
  isShotTime: false,

  displayedShots: [],
  displayedShotsCount: 0,
  displayedShotsLength: 0,
  displayedShotsTimeSpent: 0,
  displayedShotsEstimation: 0,
  displayedShotsFrames: 0,
  displayedShotsDrawings: 0,
  shotFilledColumns: {},

  shotSelectionGrid: new Set(),

  isShotsLoading: false,
  isShotsLoadingError: false,
  shotsLoadingKey: null,
  shotsCsvFormData: null,

  shotListScrollPosition: 0,

  shotValidationColumns: [],

  selectedShots: new Map()
}

const state = {
  ...initialState
}

const getters = {
  shotValidationColumns: state => state.shotValidationColumns,

  shotSearchQueries: state => state.shotSearchQueries,
  shotSearchFilterGroups: state => state.shotSearchFilterGroups,
  shotMap: state => cache.shotMap,
  shotSorting: state => state.shotSorting,

  isFps: state => state.isFps,
  isFrames: state => state.isFrames,
  isFrameIn: state => state.isFrameIn,
  isFrameOut: state => state.isFrameOut,
  isMaxRetakes: state => state.isMaxRetakes,
  isResolution: state => state.isResolution,
  isShotDescription: state => state.isShotDescription,
  isShotEstimation: state => state.isShotEstimation,
  isShotTime: state => state.isShotTime,

  shotSearchText: state => state.shotSearchText,
  shotSelectionGrid: state => state.shotSelectionGrid,

  displayedShots: state => state.displayedShots,
  displayedShotsCount: state => state.displayedShotsCount,
  displayedShotsLength: state => state.displayedShotsLength,
  displayedShotsTimeSpent: state => state.displayedShotsTimeSpent,
  displayedShotsEstimation: state => state.displayedShotsEstimation,
  displayedShotsFrames: state => state.displayedShotsFrames,
  displayedShotsDrawings: state => state.displayedShotsDrawings,
  shotFilledColumns: state => state.shotFilledColumns,

  displayedShotsBySequence: state => {
    // Sequence names repeat across episodes (All shots view): group on id.
    return groupEntitiesByParents(state.displayedShots, 'sequence_id')
  },
  // Scope ("<productionId>/<episodeId>") of the last started load, so the
  // page can tell whether the store holds the shots of the current context.
  shotsLoadingKey: state => state.shotsLoadingKey,

  isShotsLoading: state => state.isShotsLoading,
  isShotsLoadingError: state => state.isShotsLoadingError,

  shotsCsvFormData: state => state.shotsCsvFormData,
  shotListScrollPosition: state => state.shotListScrollPosition,

  selectedShots: state => state.selectedShots
}

const actions = {
  countShots() {
    return shotsApi.countShots()
  },

  getPendingShots({ commit }, daily = false) {
    const shots = []
    cache.shots.forEach(shot => {
      let isPending = false
      shot.tasks.forEach(taskId => {
        const task = tasksStore.state.taskMap.get(taskId)
        if (task && !isPending) {
          const taskStatus = helpers.getTaskStatus(task.task_status_id)
          if (taskStatus) {
            if (daily) {
              if (task.last_comment_date) {
                const lastCommentDate = moment(task.last_comment_date)
                const yesterday = moment().subtract(1, 'days')
                isPending =
                  taskStatus.is_feedback_request &&
                  lastCommentDate.isAfter(yesterday)
              }
            } else {
              isPending = taskStatus.is_feedback_request
            }
          }
        }
      })
      if (isPending) shots.push(shot)
    })
    return shots
  },

  loadShots({ commit, dispatch, state, rootGetters }) {
    const production = rootGetters.currentProduction
    const episodes = rootGetters.episodes
    const userFilters = rootGetters.userFilters
    const userFilterGroups = rootGetters.userFilterGroups
    const taskTypeMap = rootGetters.taskTypeMap
    const episodeMap = episodeStore.cache.episodeMap
    const personMap = rootGetters.personMap
    const isTVShow = rootGetters.isTVShow
    let episode = isTVShow ? rootGetters.currentEpisode : null

    if (!production) return Promise.resolve()

    if (episode?.id === 'main') {
      // No main pack for shots: nothing to load.
      commit(SET_CURRENT_EPISODE, episode.id)
      return Promise.resolve()
    }
    // 'all' is the cross-episode pseudo-episode: query the whole production
    // (no episode_id on the wire) and keep 'all' as the loading scope.
    const isAllEpisodes = episode?.id === 'all'
    if (isTVShow && !episode) {
      // If it's tv show and if we don't have any episode set, we use the first
      // one.
      episode = episodes.length > 0 ? episodes[0] : null
      if (!episode) return Promise.resolve()
      commit(SET_CURRENT_EPISODE, episode.id)
    }

    if (!isTVShow && episode) {
      commit(SET_CURRENT_EPISODE, null)
    }

    const loadingKey = `${production.id}/${episode?.id ?? ''}`
    if (state.isShotsLoading) {
      if (cache.shotsLoadingKey === loadingKey) {
        // Same production+episode already loading: share it so concurrent
        // callers (e.g. parallel schedule expands) await the same shots
        // instead of racing ahead with an empty shotMap/sequenceMap.
        return cache.shotsLoadingPromise || Promise.resolve()
      }
      // A different production/episode is in flight (e.g. the user switched
      // episode mid-load): wait for it to settle, then run our own load so the
      // newly selected episode's shots are actually fetched, instead of
      // adopting a load whose stale response gets discarded and leaves this
      // caller with an empty map.
      return (cache.shotsLoadingPromise || Promise.resolve()).then(() =>
        dispatch('loadShots')
      )
    }

    commit(LOAD_SHOTS_START, { loadingKey })
    cache.shotsLoadingKey = loadingKey
    const columnChangesSeen = cache.columnChanges.count
    const loadingPromise = dispatch('loadSequencesWithTasks')
      .then(() => {
        return shotsApi.getShots(production, isAllEpisodes ? null : episode)
      })
      .then(shots => {
        // Ignore a response for a scope the user already left: a production
        // switch (CLEAR_SHOTS forgets the key) or a newer load started after
        // it. The loading flag and the key belong to that newer load.
        if (state.shotsLoadingKey !== loadingKey) {
          return
        }
        // Discard a response whose scope is not the one displayed any more
        // (the user switched episode mid-load).
        if (
          !isTVShow ||
          shots.length === 0 ||
          (isAllEpisodes
            ? rootGetters.currentEpisode?.id === 'all'
            : shots[0].episode_id === rootGetters.currentEpisode?.id)
        ) {
          const sequenceMap = sequenceStore.cache.sequenceMap
          const taskMap = rootGetters.taskMap
          commit(LOAD_SHOTS_END, {
            production,
            shots,
            columnChangesSeen,
            userFilters,
            userFilterGroups,
            taskTypeMap,
            taskMap,
            personMap,
            sequenceMap,
            episodeMap
          })
        } else {
          commit(END_SHOTS_LOADING)
        }
      })
      .catch(err => {
        // Same guard as the success path: a rejection for a scope the user
        // already left would forget the scope of the load running now.
        if (state.shotsLoadingKey === loadingKey) {
          commit(LOAD_SHOTS_ERROR)
        }
        console.error(err)
        captureBug(err)
      })
    cache.shotsLoadingPromise = loadingPromise
    return loadingPromise
  },

  // Reloads a shot after a remote change, unless it is locked by a recent
  // local update. A socket event passes { shotId, onlyInScope: true } so a
  // shot created in another episode stays out of the loaded dataset. A load
  // by id (detail page) always adds.
  loadShot({ commit, state, rootGetters }, payload) {
    const { shotId, onlyInScope = false } =
      typeof payload === 'string' ? { shotId: payload } : payload
    const displayedShot = cache.shotMap.get(shotId)
    if (displayedShot?.lock) return

    const personMap = rootGetters.personMap
    const production = rootGetters.currentProduction
    const taskMap = rootGetters.taskMap
    const taskTypeMap = rootGetters.taskTypeMap
    const persons = rootGetters.people
    const taskStatusMap = rootGetters.taskStatusMap

    // A list load in flight replaces the whole dataset: fetch once it has
    // settled, so the payload is younger than its response and a shot
    // deleted meanwhile is not re-inserted (the fetch fails instead). A
    // displayed shot is refreshed now: waiting would apply this payload
    // after a younger response and undo it.
    const listSettled =
      (!displayedShot && state.isShotsLoading && cache.shotsLoadingPromise) ||
      Promise.resolve()
    return listSettled
      .then(() => shotsApi.getShot(shotId))
      .then(shot => {
        // Read by id, a shot without data has null where its list has {}
        if (!shot.data) shot.data = {}
        if (cache.shotMap.get(shot.id)) {
          commit(UPDATE_SHOT, shot)
          return
        }
        // Displayed when its refresh started and gone since: deleted, or
        // dropped by a list load whose own response decides.
        if (displayedShot) return
        const isInLoadedScope = isEpisodeInLoadedScope(
          state.shotsLoadingKey,
          shot.episode_id,
          shot.project_id
        )
        if (!onlyInScope || isInLoadedScope) {
          shot.tasks.forEach(task => {
            commit(NEW_TASK_END, { task })
          })
          commit(ADD_SHOT, {
            taskStatusMap,
            taskTypeMap,
            taskMap,
            persons,
            personMap,
            production,
            shot,
            isInLoadedScope
          })
          // A detail page loads its shot whatever the list holds: holding more
          // than its recorded scope, the list must be refetched by its pages.
          if (!isInLoadedScope) commit(MARK_SHOTS_PARTIAL)
        }
      })
  },

  newShot({ commit, dispatch, rootGetters }, data) {
    // Read before the request: the production may change until it answers.
    // The caller may pick the task types itself (schedule creation).
    const taskTypeIds =
      data.taskTypeIds || rootGetters.productionShotTaskTypeIds
    return shotsApi.newShot(data).then(shot => {
      // An episode picked while the shot was created replaced the sequences
      // of the list: the shot belongs to another one.
      if (sequenceStore.cache.sequenceMap.has(shot.parent_id)) {
        commit(NEW_SHOT_END, { shot })
      }
      // An empty list means "all valid task types" server-side: skip the call.
      if (taskTypeIds.length === 0) return shot
      return dispatch('createEntityTasks', { entityId: shot.id, taskTypeIds })
        .then(() => shot)
        .catch(console.error)
    })
  },

  editShot(context, data) {
    if (isShotNameTaken(data)) {
      return Promise.reject(new Error('Shot already exists'))
    }
    const trackedEdit = applyShotEdit(context, data)
    return shotsApi
      .updateShot(data)
      .then(
        result => {
          trackedEdit.keep()
          return result
        },
        err => {
          undoShotEdit(context, trackedEdit)
          throw err
        }
      )
      .finally(() => {
        setTimeout(() => {
          context.commit(UNLOCK_SHOT, data)
        }, 2000)
      })
  },

  // editShot for the inline cells: the list is updated at once, the edits of
  // a shot made within EDIT_SHOT_DELAY are merged into one request, each call
  // resolves once that request settles and keeps its own lock 2 s after it.
  editShotDebounced(context, data) {
    const trackedEdit = applyShotEdit(context, data)
    const pending = pendingEdits.get(data.id) || { data: {}, waiters: [] }
    pending.data = mergeShotEdits(pending.data, data)
    clearTimeout(pending.timer)
    pendingEdits.set(data.id, pending)
    return new Promise((resolve, reject) => {
      pending.waiters.push({ trackedEdit, resolve, reject })
      pending.timer = setTimeout(() => {
        pendingEdits.delete(data.id)
        shotsApi
          .updateShot(pending.data)
          .then(
            result =>
              pending.waiters.forEach(waiter => {
                waiter.trackedEdit.keep()
                waiter.resolve(result)
              }),
            err =>
              pending.waiters.forEach(waiter => {
                undoShotEdit(context, waiter.trackedEdit)
                waiter.reject(err)
              })
          )
          .finally(() => {
            setTimeout(() => {
              pending.waiters.forEach(() => context.commit(UNLOCK_SHOT, data))
            }, 2000)
          })
      }, EDIT_SHOT_DELAY)
    })
  },

  deleteShot({ commit, state }, shot) {
    return shotsApi.deleteShot(shot).then(() => {
      const previousShot = cache.shotMap.get(shot.id)
      if (
        previousShot &&
        previousShot.tasks.length > 0 &&
        !previousShot.canceled
      ) {
        commit(CANCEL_SHOT, previousShot)
      } else {
        commit(REMOVE_SHOT, shot)
      }
    })
  },

  restoreShot({ commit, state }, shot) {
    return shotsApi.restoreShot(shot).then(shot => {
      commit(RESTORE_SHOT_END, shot)
      return shot
    })
  },

  uploadShotFile({ commit, state, rootGetters }, toUpdate) {
    const production = rootGetters.currentProduction
    return shotsApi
      .postCsv(production, state.shotsCsvFormData, toUpdate)
      .then(() => {
        commit(IMPORT_SHOTS_END)
      })
  },

  bulkCreateShots(
    { commit, dispatch, rootGetters },
    { shotNames, sequenceName, episodeName }
  ) {
    const isTVShow = rootGetters.isTVShow
    const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`
    const header = isTVShow ? 'Episode,Sequence,Name' : 'Sequence,Name'
    const rows = shotNames.map(name =>
      isTVShow
        ? `${q(episodeName)},${q(sequenceName)},${q(name)}`
        : `${q(sequenceName)},${q(name)}`
    )
    const csv = [header, ...rows].join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const file = new File([blob], 'shots.csv', { type: 'text/csv' })
    const formData = new FormData()
    formData.append('file', file)
    commit(SHOT_CSV_FILE_SELECTED, formData)
    return dispatch('uploadShotFile', false)
  },

  uploadEdlFile({ rootGetters }, { edl_file, namingConvention, matchCase }) {
    const production = rootGetters.currentProduction
    const episode = rootGetters.isTVShow ? rootGetters.currentEpisode : null
    return shotsApi.postEdl(
      production,
      edl_file,
      namingConvention,
      matchCase,
      episode
    )
  },

  displayMoreShots({ commit, rootGetters }) {
    commit(DISPLAY_MORE_SHOTS, {
      taskTypeMap: taskTypesStore.cache.taskTypeMap,
      taskStatusMap: tasksStore.cache.taskStatusMap,
      taskMap: rootGetters.taskMap,
      production: rootGetters.currentProduction
    })
  },

  setShotSearch({ commit, rootGetters }, shotSearch) {
    const taskStatusMap = rootGetters.taskStatusMap
    const taskTypeMap = rootGetters.taskTypeMap
    const taskMap = rootGetters.taskMap
    const production = rootGetters.currentProduction
    const persons = rootGetters.people
    commit(SET_SHOT_SEARCH, {
      shotSearch,
      persons,
      taskStatusMap,
      taskMap,
      taskTypeMap,
      production
    })
  },

  saveShotSearch({ commit, rootGetters }, searchFilter) {
    const production = rootGetters.currentProduction
    return peopleApi
      .createFilter('shot', searchFilter, production.id, null)
      .then(searchQuery => {
        commit(SAVE_SHOT_SEARCH_END, { searchQuery, production })
        return searchQuery
      })
  },

  saveShotSearchFilterGroup({ commit, rootGetters }, filterGroup) {
    const production = rootGetters.currentProduction
    return peopleApi
      .createFilterGroup(
        'shot',
        filterGroup.name,
        filterGroup.color,
        production.id,
        filterGroup.is_shared,
        filterGroup.department_id
      )
      .then(filterGroup => {
        commit(SAVE_SHOT_SEARCH_FILTER_GROUP_END, { filterGroup, production })
        return filterGroup
      })
  },

  removeShotSearch({ commit, rootGetters }, searchQuery) {
    const production = rootGetters.currentProduction
    return peopleApi.removeFilter(searchQuery).then(() => {
      commit(REMOVE_SHOT_SEARCH_END, { searchQuery, production })
    })
  },

  removeShotSearchFilterGroup({ commit, rootGetters }, filterGroup) {
    const production = rootGetters.currentProduction
    return peopleApi.removeFilterGroup(filterGroup).then(() => {
      commit(REMOVE_SHOT_SEARCH_FILTER_GROUP_END, { filterGroup, production })
    })
  },

  getShotsCsvLines({ state, rootGetters }) {
    const production = rootGetters.currentProduction
    const isTVShow = rootGetters.isTVShow
    const organisation = rootGetters.organisation
    const personMap = rootGetters.personMap
    let shots = cache.shots
    if (cache.result && cache.result.length > 0) {
      shots = cache.result
    }
    const sortedDescriptors = getExportDescriptors(production, 'Shot')
    const lines = shots.map(shot => {
      let shotLine = []
      if (isTVShow) {
        shotLine.push(shot.episode_name)
      }
      shotLine = shotLine.concat([
        shot.sequence_name,
        shot.name,
        shot.description
      ])
      sortedDescriptors.forEach(descriptor => {
        const value = getOwnValue(shot.data, descriptor.field_name)
        if (descriptor.data_type === 'boolean') {
          shotLine.push(value?.toLowerCase() === 'true')
        } else if (descriptor.data_type === 'person') {
          const person = personMap.get(value)
          shotLine.push(person ? person.full_name : '')
        } else {
          shotLine.push(value)
        }
      })
      if (state.isShotTime) {
        shotLine.push(minutesToDays(organisation, shot.timeSpent).toFixed(2))
      }
      if (state.isShotEstimation) {
        shotLine.push(minutesToDays(organisation, shot.estimation).toFixed(2))
      }
      if (state.isFrames) shotLine.push(shot.nb_frames)
      if (state.isFrameIn) shotLine.push(shot.data.frame_in)
      if (state.isFrameOut) shotLine.push(shot.data.frame_out)
      if (state.isFps) shotLine.push(shot.data.fps)
      if (state.isResolution) shotLine.push(shot.data.resolution)
      if (state.isMaxRetakes) shotLine.push(shot.data.max_retakes)
      state.shotValidationColumns.forEach(validationColumn => {
        const task = rootGetters.taskMap.get(
          shot.validations.get(validationColumn)
        )
        if (task) {
          shotLine.push(task.task_status_short_name)
          shotLine.push(
            task.assignees
              .map(id => personMap.get(id)?.full_name)
              .filter(Boolean)
              .join(',')
          )
        } else {
          shotLine.push('') // Status
          shotLine.push('') // Assignations
        }
      })
      return shotLine
    })
    return lines
  },

  loadShotHistory({ commit, state }, shotId) {
    return shotsApi.loadShotHistory(shotId)
  },

  computeQuota(
    { commit, state, rootGetters },
    { taskTypeId, personId, detailLevel, countMode, computeMode }
  ) {
    const production = rootGetters.currentProduction
    return shotsApi.getQuotas(
      production.id,
      taskTypeId,
      personId,
      detailLevel,
      computeMode
    )
  },

  changeShotSort({ commit, rootGetters }, sortInfo) {
    const taskStatusMap = rootGetters.taskStatus
    const taskTypeMap = rootGetters.taskTypeMap
    const taskMap = rootGetters.taskMap
    const persons = rootGetters.people
    const production = rootGetters.currentProduction
    const sorting = sortInfo ? [sortInfo] : []
    commit(CHANGE_SHOT_SORT, {
      taskStatusMap,
      taskTypeMap,
      taskMap,
      persons,
      production,
      sorting
    })
  },

  deleteAllShotTasks({ dispatch }, { projectId, taskTypeId, selectionOnly }) {
    let taskIds
    if (selectionOnly) {
      taskIds = cache.result
        .filter(shot => shot.validations.get(taskTypeId))
        .map(shot => shot.validations.get(taskTypeId))
    }
    return dispatch('deleteAllTasks', { projectId, taskTypeId, taskIds })
  },

  setShotSelection({ commit }, { shot, selected }) {
    commit(SET_SHOT_SELECTION, { shot, selected })
  },

  clearSelectedShots({ commit }) {
    commit(CLEAR_SELECTED_SHOTS)
  },

  async deleteSelectedShots({ state, commit, rootGetters }) {
    const activeShots = [...state.selectedShots.values()].filter(
      shot => !shot.canceled
    )
    // Nothing left to cancel: the selection is already canceled, so the gesture
    // is the hard deletion the unitary path forces on a canceled shot.
    const force = activeShots.length === 0
    const selectedShotIds = force
      ? [...state.selectedShots.keys()]
      : activeShots.map(shot => shot.id)
    const shots = selectedShotIds
      .map(shotId => cache.shotMap.get(shotId))
      .filter(shot => shot)
    if (shots.length === 0) return
    await entitiesApi.deleteEntities(
      rootGetters.currentProduction.id,
      shots.map(shot => shot.id),
      force
    )
    // Store bookkeeping batched into a single mutation: a per-shot commit
    // costs a full list pass each.
    const removedShots = []
    const canceledShots = []
    shots.forEach(shot => {
      if (shot.tasks.length > 0 && !shot.canceled) {
        canceledShots.push(shot)
      } else {
        removedShots.push(shot)
      }
    })
    commit(REMOVE_SHOTS, { removedShots, canceledShots })
  },

  async setNbFramesFromTaskTypePreviews(
    { commit, rootGetters },
    { taskTypeId, productionId, episodeId }
  ) {
    const shotNbFrames = await shotsApi.setNbFramesFromTaskTypePreviews(
      taskTypeId,
      productionId,
      episodeId
    )
    shotNbFrames.forEach(shot => {
      commit(UPDATE_SHOT, shot)
    })
    return shotNbFrames
  }
}

const mutations = {
  [CLEAR_SHOTS](state) {
    cache.shots = []
    cache.result = []
    cache.shotIndex = {}
    // clear(), never a new Map(): the shotMap getter has no reactive
    // dependency, so Vuex memoizes the reference captured at its first
    // read. Reassigning would leave every consumer on a stale, empty map.
    cache.shotMap.clear()

    state.isShotsLoading = false
    state.isShotsLoadingError = false
    state.shotsLoadingKey = null
    state.displayedShots = []
    helpers.setListStats(state, [])
    state.shotSearchQueries = []
    state.shotSearchFilterGroups = []

    state.selectedShots = new Map()
  },

  [LOAD_SHOTS_START](state, { loadingKey } = {}) {
    cache.shots = []
    cache.result = []
    cache.shotIndex = {}
    // Same as CLEAR_SHOTS: keep the map identity, the getter is memoized.
    cache.shotMap.clear()
    cache.removedShotIds.clear()
    state.shotValidationColumns = []

    state.isShotsLoading = true
    state.isShotsLoadingError = false
    state.shotsLoadingKey = loadingKey ?? null

    state.displayedShots = []
    helpers.setListStats(state, [])
    state.shotSearchQueries = []
    state.shotSearchFilterGroups = []

    state.selectedShots = new Map()
  },

  [LOAD_SHOTS_ERROR](state) {
    state.isShotsLoading = false
    state.isShotsLoadingError = true
    state.shotsLoadingKey = null
  },

  [LOAD_SHOTS_END](
    state,
    {
      production,
      shots,
      columnChangesSeen,
      userFilters,
      userFilterGroups,
      taskMap,
      taskTypeMap,
      personMap,
      episodeMap,
      sequenceMap
    }
  ) {
    // Deleted during the load, after the response was built.
    shots = shots.filter(({ id }) => !cache.removedShotIds.has(id))
    cache.removedShotIds.clear()
    // A column deleted or renamed during the load: the response may predate it.
    replayColumnChanges(
      shots,
      cache.columnChanges,
      columnChangesSeen,
      production.id
    )
    const validationColumns = {}
    let isFps = false
    let isFrames = false
    let isFrameIn = false
    let isFrameOut = false
    let isDescription = false
    let isTime = false
    let isEstimation = false
    let isMaxRetakes = false
    let isResolution = false
    // A shot read by id during the load joined the map without marking the
    // scope: the list replaces the whole map.
    cache.shotMap.clear()
    shots.forEach(shot => {
      const taskIds = []
      const validations = new Map()
      let timeSpent = 0
      let estimation = 0
      const sequence = sequenceMap.get(shot.sequence_id)
      const episode = episodeMap.get(shot.episode_id)
      shot.sequence_name = sequence?.name || ''
      shot.episode_name = episode?.name || ''
      shot.project_name = production.name
      shot.production_id = production.id
      shot.full_name = helpers.getShotName(shot)
      shot.nb_drawings = shot.nb_drawings || 0
      shot.tasks.forEach(task => {
        helpers.populateTask(task, shot, production)
        timeSpent += task.duration
        estimation += task.estimation
        task.episode_id = shot.episode_id
        shot.nb_drawings += task.nb_drawings || 0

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
      shot.tasks = taskIds
      shot.validations = validations
      shot.timeSpent = timeSpent
      shot.estimation = estimation

      if (!isFps && shot.data.fps) isFps = true
      if (!isFrames && shot.nb_frames) isFrames = true
      if (!isFrameIn && shot.data.frame_in != null) isFrameIn = true
      if (!isFrameOut && shot.data.frame_out) isFrameOut = true
      if (!isTime && shot.timeSpent > 0) isTime = true
      if (!isEstimation && shot.estimation > 0) isEstimation = true
      if (!isDescription && shot.description) isDescription = true
      if (!isResolution && shot.data.resolution) isResolution = true
      if (!isMaxRetakes && shot.data.max_retakes) isMaxRetakes = true

      cache.shotMap.set(shot.id, shot)
    })
    shots = sortShots(shots)
    cache.shots = shots
    cache.result = shots
    cache.shotIndex = buildShotIndex(shots)

    const displayedShots = shots.slice(0, PAGE_SIZE)
    const filledColumns = getFilledColumns(displayedShots)

    state.shotValidationColumns = helpers.sortValidationColumns(
      Object.values(validationColumns),
      filledColumns,
      taskTypeMap
    )

    state.isFps = isFps
    state.isFrames = isFrames
    state.isFrameIn = isFrameIn
    state.isFrameOut = isFrameOut
    state.isShotTime = isTime
    state.isMaxRetakes = isMaxRetakes
    state.isResolution = isResolution
    state.isShotEstimation = isEstimation
    state.isShotDescription = isDescription

    state.isShotsLoading = false
    state.isShotsLoadingError = false

    state.displayedShots = displayedShots
    state.shotFilledColumns = filledColumns

    state.shotSelectionGrid = buildSelectionGrid()
    helpers.setListStats(state, shots)

    state.shotSearchQueries = getSavedList(userFilters, 'shot', production.id)
    state.shotSearchFilterGroups = getSavedList(
      userFilterGroups,
      'shot',
      production.id
    )
  },

  [END_SHOTS_LOADING](state) {
    state.isShotsLoading = false
    state.shotsLoadingKey = null
  },

  // A load in flight replaces the list, and drops its answer once its scope
  // changed: it stays unmarked.
  [MARK_SHOTS_PARTIAL](state) {
    if (
      state.shotsLoadingKey &&
      !state.shotsLoadingKey.includes('#') &&
      !state.isShotsLoading
    ) {
      state.shotsLoadingKey = `${state.shotsLoadingKey}#partial`
    }
  },

  [SAVE_SHOT_SEARCH_END](state, { searchQuery }) {
    addSavedRow(state.shotSearchQueries, searchQuery)
  },

  [SAVE_SHOT_SEARCH_FILTER_GROUP_END](state, { filterGroup }) {
    addSavedRow(state.shotSearchFilterGroups, filterGroup)
  },

  [REMOVE_SHOT_SEARCH_END](state, { searchQuery }) {
    const queryIndex = state.shotSearchQueries.findIndex(
      query => query.id === searchQuery.id
    )
    if (queryIndex >= 0) {
      state.shotSearchQueries.splice(queryIndex, 1)
    }
  },

  [REMOVE_SHOT_SEARCH_FILTER_GROUP_END](state, { filterGroup }) {
    const groupIndex = state.shotSearchFilterGroups.findIndex(
      query => query.id === filterGroup.id
    )
    if (groupIndex >= 0) {
      state.shotSearchFilterGroups.splice(groupIndex, 1)
    }
  },

  [SHOT_CSV_FILE_SELECTED](state, formData) {
    state.shotsCsvFormData = formData
  },
  [IMPORT_SHOTS_END](state) {
    state.shotsCsvFormData = null
  },

  [EDIT_SHOT_END](state, { newShot, sequences }) {
    const shot = cache.shotMap.get(newShot.id)
    // The edit payload is partial: a shot outside the loaded list (trim saved
    // from the task panel on the news feed) must not enter it.
    if (!shot) return
    const sequence = sequences.find(
      sequence => sequence.id === newShot.parent_id
    )
    if (sequence) newShot.sequence_name = sequence.name

    const copyNewShot = { ...newShot }
    copyNewShot.data = { ...shot.data, ...newShot.data }
    Object.assign(shot, copyNewShot)
    state.displayedShots = state.displayedShots.map(stateShot => {
      if (stateShot.id === newShot.id) {
        return { ...shot }
      }
      return stateShot
    })
    updateEntryInIndex(cache.shotIndex, shot, getShotIndexWords(shot))

    if (state.shotSearchText) {
      helpers.setListStats(state, cache.result)
    } else {
      helpers.setListStats(state, cache.shots)
    }

    if (!newShot.data) newShot.data = {}
    if (newShot.data.fps && !state.isFps) state.isFps = true
    if (newShot.nb_frames && !state.isFrames) state.isFrames = true
    // 0 is a frame in, the empty field of the edit modal is not.
    const frameIn = newShot.data.frame_in
    if (frameIn != null && frameIn !== '') state.isFrameIn = true
    if (newShot.data.frame_out && !state.isFrameOut) state.isFrameOut = true
    if (newShot.data.resolution && !state.isResolution) {
      state.isResolution = true
    }
    if (newShot.data.max_retakes && !state.isMaxRetakes) {
      state.isMaxRetakes = true
    }
    if (shot.description && !state.isShotDescription) {
      state.isShotDescription = true
    }
  },

  [RESTORE_SHOT_END](state, shotToRestore) {
    const shot = cache.shotMap.get(shotToRestore.id)
    setCanceled(state.displayedShots, [shot], false)
    // No index update needed: restoring only flips `canceled`, none of the
    // indexed words change.
    state.displayedShotsLength = cache.result.filter(s => !s.canceled).length
  },

  [SET_SHOT_SEARCH](state, payload) {
    const sorting = state.shotSorting
    payload.sorting = sorting
    helpers.buildResult(state, payload)
  },

  [NEW_SHOT_END](state, { shot, episodeMap }) {
    const sequence = sequenceStore.cache.sequenceMap.get(shot.parent_id)
    // Sequences loaded with their tasks name their episode in episode_id only
    const episode = episodeStore.cache.episodeMap.get(
      sequence.parent_id || sequence.episode_id
    )
    shot.production_id = shot.project_id
    shot.sequence_name = sequence.name
    shot.sequence_id = sequence.id
    shot.episode_name = episode ? episode.name : null
    shot.episode_id = episode ? episode.id : null
    shot.preview_file_id = ''

    shot.tasks = []
    shot.validations = new Map()
    shot.data = {}
    shot.timeSpent = 0
    shot.estimation = 0

    // zou emits shot:new before this response lands, so the socket handler
    // may already have inserted the shot through ADD_SHOT: merge into that
    // copy instead of appending a second one.
    const knownShot = cache.shotMap.get(shot.id)
    const listedShot = knownShot || shot
    if (knownShot) {
      Object.assign(knownShot, shot)
    } else {
      insertSortedShot(cache.shots, shot)
      cache.shotMap.set(shot.id, shot)
    }
    // A search stays, and the list shows the new shot whatever it asks for.
    if (!state.shotSearchText) {
      cache.result = cache.shots
    } else if (!cache.result.includes(listedShot)) {
      insertSortedShot(cache.result, listedShot)
    }
    state.displayedShots = cache.result.slice(0, PAGE_SIZE)
    helpers.setListStats(state, cache.result)
    state.shotFilledColumns = getFilledColumns(state.displayedShots)
    updateEntryInIndex(
      cache.shotIndex,
      listedShot,
      getShotIndexWords(listedShot)
    )

    state.shotSelectionGrid = buildSelectionGrid()

    if (shot.data.fps) state.isFps = true
    if (shot.nb_frames) state.isFrames = true
    if (shot.data.frame_in != null) state.isFrameIn = true
    if (shot.data.frame_out) state.isFrameOut = true
    if (shot.data.resolution) state.isResolution = true
    if (shot.data.max_retakes) state.isMaxRetakes = true
  },

  [CREATE_TASKS_END](state, { tasks }) {
    tasks.forEach(task => {
      if (task) {
        const shot = cache.shotMap.get(task.entity_id)
        if (shot) {
          helpers.populateTask(task, shot)
          shot.validations.set(task.task_type_id, task.id)
          shot.tasks.push(task.id)
        }
        const displayedShot = state.displayedShots.find(
          s => s.id === task.entity_id
        )
        if (displayedShot) {
          displayedShot.validations = new Map(shot.validations)
        }
      }
    })
  },

  [DISPLAY_MORE_SHOTS](
    state,
    { taskTypeMap, taskStatusMap, taskMap, production }
  ) {
    const shots = cache.result
    const newLength = state.displayedShots.length + PAGE_SIZE
    if (newLength < shots.length + PAGE_SIZE) {
      state.displayedShots = shots.slice(
        0,
        state.displayedShots.length + PAGE_SIZE
      )
      state.shotFilledColumns = getFilledColumns(state.displayedShots)
    }
  },

  [SET_CURRENT_PRODUCTION](state, production) {
    state.shotSearchText = ''
  },

  [SET_PREVIEW](state, { entityId, previewId, taskMap }) {
    const shot = state.displayedShots.find(s => s.id === entityId)
    if (shot) {
      shot.preview_file_id = previewId
      shot.tasks?.forEach(taskId => {
        const task = taskMap.get(taskId)
        if (task?.entity) task.entity.preview_file_id = previewId
      })
    }
  },

  [SET_SHOT_LIST_SCROLL_POSITION](state, scrollPosition) {
    state.shotListScrollPosition = scrollPosition
  },

  [REMOVE_SELECTED_TASK](state, validationInfo) {
    state.shotSelectionGrid.delete(`${validationInfo.x}-${validationInfo.y}`)
  },

  [ADD_SELECTED_TASK](state, validationInfo) {
    state.shotSelectionGrid.add(`${validationInfo.x}-${validationInfo.y}`)
    // Unselect the lines. An empty selection keeps its Map: the lists read
    // it in every row, and a new one renders them all at each cell click.
    if (state.selectedShots.size > 0) state.selectedShots = new Map()
  },

  [CLEAR_SELECTED_TASKS](state) {
    if (
      tasksStore.state.nbSelectedValidations > 0 ||
      tasksStore.state.nbSelectedTasks > 0
    ) {
      clearSelectionGrid(state.shotSelectionGrid)
    }
  },

  [NEW_TASK_END](state, { task }) {
    const shot = cache.shotMap.get(task.entity_id)
    if (shot && task) {
      task = helpers.populateTask(task, shot)
      // Add Column if it is missing
      if (!state.shotValidationColumns.includes(task.task_type_id)) {
        state.shotValidationColumns.push(task.task_type_id)
        state.shotFilledColumns[task.task_type_id] = true
      }
      // Push task and readds the whole map to activate the realtime display.
      shot.tasks.push(task.id)
      if (!shot.validations) shot.validations = new Map()
      shot.validations.set(task.task_type_id, task.id)
      const displayedShot = state.displayedShots.find(
        s => s.id === task.entity_id
      )
      if (displayedShot) {
        displayedShot.validations = new Map(shot.validations)
      }
    }
  },

  [DELETE_TASK_END](state, task) {
    const shot = state.displayedShots.find(shot => shot.id === task.entity_id)
    if (shot) {
      const validations = new Map(shot.validations)
      validations.delete(task.task_type_id)
      delete shot.validations
      shot.validations = validations

      const taskIndex = shot.tasks.findIndex(
        shotTaskId => shotTaskId === task.id
      )
      if (taskIndex >= 0) shot.tasks.splice(taskIndex, 1)
    }
  },

  [LOAD_TASK_END](state, task) {
    const shot = cache.shotMap.get(task.entity_id)
    if (shot) {
      let timeSpent = 0
      let estimation = 0
      shot.tasks.forEach(taskId => {
        const t = tasksStore.state.taskMap.get(taskId)
        if (t) {
          timeSpent += t.duration || 0
          estimation += t.estimation || 0
        }
      })
      shot.timeSpent = timeSpent
      shot.estimation = estimation
    }
  },

  [ADD_SELECTED_TASKS](state, selection) {
    selection.forEach(validationInfo => {
      state.shotSelectionGrid.add(`${validationInfo.x}-${validationInfo.y}`)
    })
    if (state.selectedShots.size > 0) state.selectedShots = new Map()
  },

  [ADD_SHOT](
    state,
    {
      taskStatusMap,
      taskTypeMap,
      taskMap,
      persons,
      personMap,
      production,
      shot,
      isInLoadedScope = true
    }
  ) {
    const taskIds = []
    const validations = new Map()
    let timeSpent = 0
    let estimation = 0
    shot.project_name = production.name
    shot.production_id = production.id
    shot.tasks.forEach(task => {
      helpers.populateTask(task, shot, production)
      timeSpent += task.duration
      estimation += task.estimation
      task.episode_id = shot.episode_id

      taskMap.set(task.id, task)
      validations.set(task.task_type_id, task.id)
      taskIds.push(task.id)

      if (task.assignees.length > 1) {
        task.assignees = sortByPersonName(task.assignees, personMap)
      }
    })
    shot.tasks = taskIds
    shot.validations = validations
    shot.timeSpent = timeSpent
    shot.estimation = estimation

    insertSortedShot(cache.shots, shot)
    cache.shotMap.set(shot.id, shot)
    updateEntryInIndex(cache.shotIndex, shot, getShotIndexWords(shot))

    // Test the new shot only against existing filters
    const taskStatuses = Array.from(taskStatusMap.values())
    const addedShotIndex = buildShotIndex([shot])
    const query = state.shotSearchText
    const keywords = getKeyWords(query) || []
    const filters = getFilters({
      entryIndex: addedShotIndex,
      assetTypes: [],
      taskTypes: getShotTaskTypes(taskTypeMap),
      taskStatuses,
      descriptors: getEntityDescriptors(production, 'Shot'),
      persons,
      query
    })
    // No keyword leaves the shot to the filters, as for a list.
    let result = indexSearch(addedShotIndex, keywords) || [shot]
    result = applyFilters(result, filters, taskMap)

    if (isInLoadedScope && result.length > 0) {
      if (!state.shotSearchText) {
        cache.result = cache.shots
      } else if (cache.result !== cache.shots) {
        insertSortedShot(cache.result, shot)
      }
      helpers.setListStats(state, cache.result)

      const rowIndex = insertShotInPage(
        state.displayedShots,
        shot,
        cache.result.length
      )
      if (rowIndex >= 0) {
        state.shotFilledColumns = getFilledColumns(state.displayedShots)
      }
      // Select column reaches the rows of the next pages too.
      state.shotSelectionGrid = addRowToSelectionGrid(
        state.shotSelectionGrid,
        rowIndex >= 0 ? rowIndex : cache.result.indexOf(shot)
      )
    }
  },

  [UPDATE_SHOT](state, shot) {
    const cachedShot = cache.shotMap.get(shot.id)
    if (cachedShot) {
      // A refetched shot lists task objects where the cache keeps the ids the
      // task columns and the detail page resolve: tasks have their own events.
      const fields = { ...shot }
      delete fields.tasks
      // The map holds raw objects: assigned through it only, the displayed
      // list would see no change.
      const displayedShot = state.displayedShots.find(
        ({ id }) => id === shot.id
      )
      if (displayedShot) Object.assign(displayedShot, fields)
      Object.assign(cachedShot, fields)
      updateEntryInIndex(
        cache.shotIndex,
        cachedShot,
        getShotIndexWords(cachedShot)
      )
    }
  },

  [REMOVE_SHOT](state, shotToDelete) {
    if (state.isShotsLoading) cache.removedShotIds.add(shotToDelete.id)
    cache.shotMap.delete(shotToDelete.id)
    cache.shots = removeModelFromList(cache.shots, shotToDelete)
    cache.result = removeModelFromList(cache.result, shotToDelete)
    removeEntryFromIndex(cache.shotIndex, shotToDelete)
    state.displayedShots = removeModelFromList(
      state.displayedShots,
      shotToDelete
    )
    if (shotToDelete.timeSpent && !shotToDelete.canceled) {
      state.displayedShotsTimeSpent -= shotToDelete.timeSpent
    }
    if (shotToDelete.estimation && !shotToDelete.canceled) {
      state.displayedShotsEstimation -= shotToDelete.estimation
    }
    if (shotToDelete.nb_frames) {
      state.displayedShotsFrames -= shotToDelete.nb_frames
    }
    state.displayedShotsDrawings -= shotToDelete.nb_drawings || 0
    state.displayedShotsCount = cache.result.length
    state.displayedShotsLength = cache.result.filter(s => !s.canceled).length
  },

  // Bulk variant of REMOVE_SHOT/CANCEL_SHOT: one pass over each list
  // instead of one per deleted shot.
  [REMOVE_SHOTS](state, { removedShots, canceledShots }) {
    const removedIds = new Set(removedShots.map(shot => shot.id))
    removedShots.forEach(shot => {
      cache.shotMap.delete(shot.id)
      removeEntryFromIndex(cache.shotIndex, shot)
      if (shot.timeSpent && !shot.canceled) {
        state.displayedShotsTimeSpent -= shot.timeSpent
      }
      if (shot.estimation && !shot.canceled) {
        state.displayedShotsEstimation -= shot.estimation
      }
      if (shot.nb_frames) {
        state.displayedShotsFrames -= shot.nb_frames
      }
      state.displayedShotsDrawings -= shot.nb_drawings || 0
    })
    cache.shots = cache.shots.filter(shot => !removedIds.has(shot.id))
    cache.result = cache.result.filter(shot => !removedIds.has(shot.id))
    state.displayedShots = state.displayedShots.filter(
      shot => !removedIds.has(shot.id)
    )
    setCanceled(state.displayedShots, canceledShots, true)
    state.displayedShotsCount = cache.result.length
    state.displayedShotsLength = cache.result.filter(
      shot => !shot.canceled
    ).length
  },

  [CANCEL_SHOT](state, shot) {
    setCanceled(state.displayedShots, [shot], true)
    state.displayedShotsLength = cache.result.filter(s => !s.canceled).length
  },

  [CHANGE_SHOT_SORT](
    state,
    { taskStatusMap, taskTypeMap, taskMap, production, sorting, persons }
  ) {
    const shotSearch = state.shotSearchText
    state.shotSorting = sorting
    helpers.buildResult(state, {
      persons,
      production,
      sorting,
      shotSearch,
      taskStatusMap,
      taskTypeMap,
      taskMap
    })
  },

  [UPDATE_METADATA_DESCRIPTOR_END](
    state,
    { descriptor, previousDescriptorFieldName }
  ) {
    if (
      descriptor.entity_type === 'Shot' &&
      previousDescriptorFieldName &&
      previousDescriptorFieldName !== descriptor.field_name
    ) {
      renameMetadataField(cache.shots, descriptor, previousDescriptorFieldName)
      logColumnChange(
        cache.columnChanges,
        descriptor,
        previousDescriptorFieldName
      )
    }
  },

  [DELETE_METADATA_DESCRIPTOR_END](state, { descriptor }) {
    if (descriptor?.entity_type === 'Shot') {
      removeMetadataField(cache.shots, descriptor)
      logColumnChange(cache.columnChanges, descriptor)
    }
  },

  [LOCK_SHOT](state, shot) {
    shot = cache.shotMap.get(shot.id)
    if (shot) {
      shot.lock = !shot.lock ? 1 : shot.lock + 1
    }
  },

  [UNLOCK_SHOT](state, shot) {
    shot = cache.shotMap.get(shot.id)
    if (shot) {
      shot.lock = !shot.lock ? 0 : shot.lock - 1
    }
  },

  [RESET_ALL](state) {
    Object.assign(state, { ...initialState })

    cache.shots = []
    cache.result = []
    cache.shotIndex = {}
  },

  [SET_SHOT_SELECTION](state, { shot, selected }) {
    if (!selected && state.selectedShots.has(shot.id)) {
      state.selectedShots.delete(shot.id)
    }
    if (selected) {
      state.selectedShots.set(shot.id, shot)
      // unselect previously selected tasks
      state.shotSelectionGrid = buildSelectionGrid()
    }
  },

  [SORT_VALIDATION_COLUMNS](state, taskTypeMap) {
    const columns = [...state.shotValidationColumns]
    state.shotValidationColumns = []
    state.shotValidationColumns = helpers.sortValidationColumns(
      columns,
      state.shotFilledColumns,
      taskTypeMap
    )
  },

  [CLEAR_SELECTED_SHOTS](state) {
    if (state.selectedShots.size > 0) state.selectedShots = new Map()
  }
}

export default {
  state,
  getters,
  actions,
  mutations,
  cache
}
