import {
  DEFAULT_NB_FRAMES_PICTURE,
  getPlaylistListKey,
  isPlaylistInScope
} from '@/lib/playlist'
import playlistsApi from '@/store/api/playlists'
import { sortByDate } from '@/lib/sorting'
import { removeModelFromList, updateModelFromList } from '@/lib/models'

import {
  ADD_PLAYLISTS,
  LOAD_PLAYLISTS_END,
  LOAD_PLAYLIST_START,
  LOAD_PLAYLIST_END,
  EDIT_PLAYLIST_START,
  EDIT_PLAYLIST_ERROR,
  EDIT_PLAYLIST_END,
  DELETE_PLAYLIST_START,
  DELETE_PLAYLIST_ERROR,
  DELETE_PLAYLIST_END,
  CHANGE_PLAYLIST_PREVIEW,
  PIN_PLAYLIST_ENTRY,
  CHANGE_PLAYLIST_ORDER,
  CHANGE_PLAYLIST_TYPE,
  UPDATE_PLAYLIST_TO_LATEST_VERSION,
  ADD_ENTITY_TO_PLAYLIST,
  REMOVE_ENTITY_FROM_PLAYLIST,
  LOAD_ENTITY_PREVIEW_FILES_END,
  LOAD_PRODUCTIONS_END,
  EDIT_TASK_STATUS_END,
  EDIT_TASK_TYPE_END,
  ADD_NEW_JOB,
  MARK_JOB_AS_DONE,
  REMOVE_BUILD_JOB,
  SET_CURRENT_PRODUCTION,
  SET_PLAYLIST_ENTRY_MAP,
  SET_PLAYLIST_LIST_KEY,
  UPDATE_PREVIEW_ANNOTATION,
  SET_PREVIEW_FILE_ANNOTATIONS,
  UPDATE_PREVIEW_VALIDATION_STATUS,
  RESET_ALL
} from '@/store/mutation-types'

// In-flight annotation requests, keyed by preview file id, to dedupe the
// concurrent fetches triggered by the player's sliding-window prefetch.
const annotationRequests = new Map()

// The last order save of each playlist, keyed by playlist id. Each save sends
// the whole order, and Zou keeps the one it stores last: a save waits for the
// previous one, then sends the order of that moment, unless a later move
// queued a save of its own meanwhile.
const orderSaves = new Map()

// The latest live refresh of each playlist, keyed by playlist id. Two events
// close together can be answered in the reverse order.
const latestRefreshes = new Map()
let refreshCount = 0

const helpers = {
  getEntityPreviewFile(entity, previewFileList, taskTypeId) {
    const previewFiles = taskTypeId
      ? previewFileList.filter(p => p.task_type_id === taskTypeId)
      : previewFileList

    const previewFile = previewFiles.find(
      file => !state.playlistEntryMap.has(`${entity.id}-${file.id}`)
    )

    if (previewFile) {
      state.playlistEntryMap.set(`${entity.id}-${previewFile.id}`, previewFile)
    }

    return previewFile || null
  },

  getSharedPlaylistGuestErrorMessage(err) {
    const body = err?.body
    if (body && typeof body === 'object') {
      if (body.message) return String(body.message)
      if (body.error) return String(body.error)
    }
    if (typeof body === 'string' && body.trim()) return body
    return ''
  }
}

const initialState = {
  playlists: [],
  // The list the playlists make once loaded, see getPlaylistListKey.
  playlistListKey: null,
  playlistMap: new Map(),
  previewFileMap: new Map(),
  previewFileEntityMap: new Map(),
  playlistEntryMap: new Map()
}

const state = { ...initialState }

const getters = {
  playlists: state => state.playlists,
  playlistMap: state => state.playlistMap,
  playlistEntryMap: state => state.playlistEntryMap,
  previewFileMap: state => state.previewFileMap
}

// Playlist loads land in click order only by chance: the load started last
// owns the preview maps.
let playlistRequest = 0

const actions = {
  loadPlaylists(
    { commit, rootGetters },
    { sortBy = 'updated_at', page = 1, taskTypeId, forEntity }
  ) {
    const production = rootGetters.currentProduction
    let episode = rootGetters.currentEpisode
    const isTVShow = rootGetters.isTVShow

    if (isTVShow && !episode) return Promise.resolve([])
    if (!isTVShow) episode = null

    commit(LOAD_PLAYLISTS_END, [])
    return playlistsApi
      .getPlaylists(production, episode, taskTypeId, sortBy, page, forEntity)
      .then(playlists => {
        commit(LOAD_PLAYLISTS_END, playlists)
        commit(
          SET_PLAYLIST_LIST_KEY,
          getPlaylistListKey(production.id, episode?.id, forEntity)
        )
        return playlists
      })
  },

  loadMorePlaylists(
    { commit, rootGetters },
    { sortBy = 'updated_at', page = 1, taskTypeId, forEntity }
  ) {
    const production = rootGetters.currentProduction
    let episode = rootGetters.currentEpisode
    const isTVShow = rootGetters.isTVShow

    if (state.playlists.length === 0) return Promise.resolve([])
    if (isTVShow && !episode) return Promise.resolve([])
    if (!isTVShow) episode = null
    return playlistsApi
      .getPlaylists(production, episode, taskTypeId, sortBy, page, forEntity)
      .then(playlists => {
        commit(ADD_PLAYLISTS, playlists)
        return playlists
      })
  },

  loadPlaylist({ commit, rootGetters }, playlist) {
    const currentProduction = rootGetters.currentProduction
    const request = ++playlistRequest
    commit(LOAD_PLAYLIST_START)
    return playlistsApi
      .getPlaylist(currentProduction, playlist)
      .then(playlist => {
        if (request === playlistRequest) commit(LOAD_PLAYLIST_END, playlist)
        return playlist
      })
      .catch(err => {
        // A deleted playlist, or an internal one read by a client: a link, the
        // list, or a reload can still name it.
        if (![403, 404].includes(err?.status)) console.error(err)
        return {}
      })
  },

  // A live event refetches a playlist. Given the scope the list was loaded
  // for (a new playlist, or one a client sees shared since), it joins the
  // list only if it matches that scope; without a scope, it is refreshed only
  // while listed: the list may have been replaced during the fetch.
  // Events reach every user of the event stream, while a client reads only
  // the playlists shared with clients: one that the event names internal is
  // not refetched. Older Zou versions leave the flag out of the event, and
  // refuse the refetch instead (403). A deleted playlist is gone (404). An
  // unreadable playlist resolves to false and leaves the list. A failed
  // fetch resolves to null, as one that a later refresh of the same playlist
  // overtook: only the latest counts.
  async refreshPlaylist(
    { commit, state, rootGetters },
    { id, scope = null, forClient }
  ) {
    const refresh = ++refreshCount
    latestRefreshes.set(id, refresh)
    const isOvertaken = () => latestRefreshes.get(id) !== refresh
    const currentProduction = rootGetters.currentProduction
    if (
      forClient === false &&
      rootGetters.currentUserRoleForProduction(currentProduction.id) ===
        'client'
    ) {
      if (state.playlistMap.get(id)) commit(DELETE_PLAYLIST_END, { id })
      return false
    }
    let playlist
    try {
      playlist = await playlistsApi.getPlaylist(currentProduction, { id })
    } catch (err) {
      const isUnreadable = [403, 404].includes(err?.status)
      if (!isUnreadable) console.error(err)
      if (isOvertaken()) return null
      if (isUnreadable && state.playlistMap.get(id)) {
        commit(DELETE_PLAYLIST_END, { id })
      }
      return isUnreadable ? false : null
    }
    if (isOvertaken()) return null
    const isListed = scope
      ? isPlaylistInScope(playlist, scope)
      : Boolean(state.playlistMap.get(playlist.id))
    if (isListed) commit(EDIT_PLAYLIST_END, playlist)
    return playlist
  },

  loadEntityPreviewFiles({ commit }, entity) {
    return playlistsApi.getEntityPreviewFiles(entity)
  },

  // Annotations are no longer embedded in the playlist payload (too heavy):
  // they are fetched on demand for the current preview and its neighbours.
  loadPreviewFileAnnotations({ state, commit }, previewFileId) {
    if (!previewFileId) return Promise.resolve([])
    const cached = state.previewFileMap.get(previewFileId)
    if (cached && cached.annotations !== undefined) {
      return Promise.resolve(cached.annotations)
    }
    if (annotationRequests.has(previewFileId)) {
      return annotationRequests.get(previewFileId)
    }
    const request = playlistsApi
      .getPreviewFile(previewFileId)
      .then(previewFile => {
        const annotations = previewFile.annotations || []
        commit(SET_PREVIEW_FILE_ANNOTATIONS, { previewFileId, annotations })
        return annotations
      })
      .finally(() => annotationRequests.delete(previewFileId))
    annotationRequests.set(previewFileId, request)
    return request
  },

  // The list loaded can change while Zou creates the playlist, through the
  // topbar or a page opened meanwhile: the playlist joins it only if it is
  // still the list of its production, episode, and listForEntity, the All
  // shots, All episodes, or All assets list it was created in.
  async newPlaylist({ commit, state }, { listForEntity, ...data }) {
    const listKey = getPlaylistListKey(
      data.production_id,
      data.episode_id,
      listForEntity
    )
    commit(EDIT_PLAYLIST_START, data)
    const playlist = await playlistsApi.newPlaylist(data)
    if (state.playlistListKey === listKey) commit(EDIT_PLAYLIST_END, playlist)
    return playlist
  },

  async editPlaylist({ commit, rootGetters, state }, { data }) {
    if (!rootGetters.isCurrentUserClient) {
      commit(EDIT_PLAYLIST_START)
      try {
        const playlist = await playlistsApi.updatePlaylist(data)
        // A switch of production meanwhile loads another list: update only
        // a playlist it holds, as refreshPlaylist does.
        if (state.playlistMap.get(playlist.id)) {
          commit(EDIT_PLAYLIST_END, playlist)
        }
        return playlist
      } catch (err) {
        console.error(err)
        commit(EDIT_PLAYLIST_ERROR)
        return null
      }
    }
  },

  async deletePlaylist({ commit }, { playlist }) {
    commit(DELETE_PLAYLIST_START)
    await playlistsApi.deletePlaylist(playlist)
    commit(DELETE_PLAYLIST_END, playlist)
    return playlist
  },

  async addEntitiesToPlaylist({ commit, state }, { playlist, entityIds }) {
    const updatedPlaylist = await playlistsApi.addEntitiesToPlaylist(
      playlist,
      entityIds
    )
    // Same rule as editPlaylist.
    if (state.playlistMap.get(updatedPlaylist.id)) {
      commit(EDIT_PLAYLIST_END, updatedPlaylist)
    }
    return updatedPlaylist
  },

  async pushEntityToPlaylist(
    { commit, dispatch },
    { playlist, entity, previewFiles, task, entityMap }
  ) {
    commit(LOAD_ENTITY_PREVIEW_FILES_END, { playlist, entity, previewFiles })
    if (!entity.preview_file_id && entityMap[entity.id]) {
      return null
    } else {
      commit(ADD_ENTITY_TO_PLAYLIST, { playlist, entity, task })
      await dispatch('editPlaylist', { data: playlist })
      return entity
    }
  },

  removeEntityPreviewFromPlaylist(
    { commit, dispatch },
    { playlist, entity, previewFileId }
  ) {
    commit(REMOVE_ENTITY_FROM_PLAYLIST, { playlist, entity, previewFileId })
    dispatch('editPlaylist', { data: playlist })
  },

  changePlaylistOrder({ commit, dispatch }, { playlist, info }) {
    if (!playlist) return null
    commit(CHANGE_PLAYLIST_ORDER, { playlist, info })
    const send = () =>
      orderSaves.get(playlist.id) === save
        ? dispatch('editPlaylist', { data: playlist })
        : null
    const save = (orderSaves.get(playlist.id) ?? Promise.resolve())
      .then(send, send)
      .finally(() => {
        if (orderSaves.get(playlist.id) === save) orderSaves.delete(playlist.id)
      })
    orderSaves.set(playlist.id, save)
    return save
  },

  changePlaylistPreview(
    { commit, dispatch },
    { playlist, entity, previewFileId, previousPreviewFileId, remote = true }
  ) {
    commit(CHANGE_PLAYLIST_PREVIEW, {
      playlist,
      entityId: entity.id,
      previewFileId,
      previousPreviewFileId
    })

    if (remote) {
      return dispatch('editPlaylist', { data: playlist })
    } else {
      return Promise.resolve()
    }
  },

  removeBuildJob({ commit }, job) {
    commit(REMOVE_BUILD_JOB, job)
    return playlistsApi.deleteBuildJob(job)
  },

  removeBuildJobFromList({ commit }, job) {
    commit(REMOVE_BUILD_JOB, job)
  },

  addNewBuildJob({ commit }, job) {
    commit(ADD_NEW_JOB, job)
  },

  markBuildJobAsDone({ commit }, job) {
    commit(MARK_JOB_AS_DONE, job)
  },

  runPlaylistBuild({ commit }, { playlist, full }) {
    return playlistsApi.runPlaylistBuild(playlist, full)
  },

  changePlaylistType({ commit, dispatch }, { playlist, taskTypeId }) {
    commit(CHANGE_PLAYLIST_TYPE, { playlist, taskTypeId })
    return dispatch('editPlaylist', { data: playlist })
  },

  updatePlaylistToLatestVersion({ commit, dispatch }, { playlist }) {
    commit(UPDATE_PLAYLIST_TO_LATEST_VERSION, { playlist })
    return dispatch('editPlaylist', { data: playlist })
  },

  loadTempPlaylist({ commit, dispatch, rootGetters }, { taskIds, sort }) {
    const production = rootGetters.currentProduction
    return playlistsApi.loadTempPlaylist(production, taskIds, sort)
  },

  loadTempPlaylistFromEntities({ rootGetters }, { entityIds, sort }) {
    const production = rootGetters.currentProduction
    return playlistsApi.loadTempPlaylistFromEntities(
      production,
      entityIds,
      sort
    )
  },

  getRunningPreviewFiles(_, { limit, lastPreviewFileId = null }) {
    return playlistsApi.getRunningPreviewFiles(limit, lastPreviewFileId)
  },

  markPreviewFileAsBroken(utils, previewFileId) {
    return playlistsApi.markPreviewFileAsBroken(previewFileId)
  },

  updatePreviewFileValidationStatus({ commit }, { previewFile, status }) {
    commit(UPDATE_PREVIEW_VALIDATION_STATUS, { previewFile, status })
    return playlistsApi.updatePreviewFileValidationStatus(previewFile, status)
  },

  notifyClients({ commit }, { playlist, studioId, departmentId }) {
    return playlistsApi.notifyClients(playlist, studioId, departmentId)
  },

  async postSharedPlaylistGuest(_, { shareToken, data }) {
    try {
      return await playlistsApi.postSharedPlaylistGuest(shareToken, data)
    } catch (err) {
      throw new Error(helpers.getSharedPlaylistGuestErrorMessage(err), {
        cause: err
      })
    }
  },

  loadSharedPlaylist(_, shareToken) {
    return playlistsApi.loadSharedPlaylist(shareToken)
  },

  async loadSharedPlaylistContext({ commit, rootGetters }, shareToken) {
    const data = await playlistsApi.loadSharedPlaylistContext(shareToken)
    if (data.project) {
      commit(LOAD_PRODUCTIONS_END, [data.project])
      commit(SET_CURRENT_PRODUCTION, data.project.id)
    }
    // Only add what is missing: a share link opened in a logged in tab would
    // otherwise trim both sets down to this production, and overwrite the
    // allowance flags the task status load normalises.
    const taskTypeMap = rootGetters.taskTypeMap
    const taskTypes = data.task_types || []
    taskTypes.forEach(taskType => {
      if (!taskTypeMap.has(taskType.id)) {
        commit(EDIT_TASK_TYPE_END, taskType)
      }
    })
    const taskStatusMap = rootGetters.taskStatusMap
    const taskStatuses = data.task_statuses || []
    taskStatuses.forEach(taskStatus => {
      if (!taskStatusMap.has(taskStatus.id)) {
        commit(EDIT_TASK_STATUS_END, taskStatus)
      }
    })
    return data
  },

  saveSharedPlaylistAnnotations(_, { shareToken, data }) {
    return playlistsApi.saveSharedPlaylistAnnotations(shareToken, data)
  },

  loadSharedPlaylistComments(_, shareToken) {
    return playlistsApi.loadSharedPlaylistComments(shareToken)
  },

  postSharedPlaylistComment(_, { shareToken, data }) {
    return playlistsApi.postSharedPlaylistComment(shareToken, data)
  },

  editSharedPlaylistComment(_, { shareToken, commentId, data }) {
    return playlistsApi.editSharedPlaylistComment(shareToken, commentId, data)
  },

  deleteSharedPlaylistComment(_, { shareToken, commentId, guestId }) {
    return playlistsApi.deleteSharedPlaylistComment(
      shareToken,
      commentId,
      guestId
    )
  },

  postSharedPlaylistCommentAttachments(_, { shareToken, commentId, formData }) {
    return playlistsApi.postSharedPlaylistCommentAttachments(
      shareToken,
      commentId,
      formData
    )
  },

  deleteSharedPlaylistCommentAttachment(
    _,
    { shareToken, commentId, attachmentId, guestId }
  ) {
    return playlistsApi.deleteSharedPlaylistCommentAttachment(
      shareToken,
      commentId,
      attachmentId,
      guestId
    )
  },

  loadPlaylistShareLinks(_, playlistId) {
    return playlistsApi.getShareLinks(playlistId)
  },

  createPlaylistShareLink(_, { playlistId, data }) {
    return playlistsApi.createShareLink(playlistId, data)
  },

  revokePlaylistShareLink(_, { playlistId, token }) {
    return playlistsApi.revokeShareLink(playlistId, token)
  },

  sendPlaylistShareInvitations(_, { playlistId, token, data }) {
    return playlistsApi.sendShareInvitations(playlistId, token, data)
  }
}

const mutations = {
  [LOAD_PLAYLISTS_END](state, playlists) {
    state.playlists = playlists
    state.playlistListKey = null
    state.playlistMap = new Map()
    playlists.forEach(playlist => {
      if (!playlist.entities) playlist.entities = []
      state.playlistMap.set(playlist.id, playlist)
    })
  },

  [LOAD_PLAYLIST_START](state) {},

  [LOAD_PLAYLIST_END](state, playlist) {
    const cachedPlaylist = state.playlistMap.get(playlist.id)
    if (cachedPlaylist) cachedPlaylist.build_jobs = playlist.build_jobs
    state.previewFileMap.clear()
    state.previewFileEntityMap.clear()
    state.playlistEntryMap.clear()
    if (playlist.shots) {
      playlist.shots.forEach(entity => {
        state.previewFileEntityMap.set(entity.preview_file_id, entity)
        const previewFileGroups = Object.values(entity.preview_files)
        previewFileGroups.forEach(previewFiles => {
          previewFiles.forEach(previewFile => {
            state.previewFileMap.set(previewFile.id, previewFile)
          })
        })
        const key = `${entity.entity_id}-${entity.preview_file_id}`
        state.playlistEntryMap.set(key, entity)
      })
    }
  },

  [UPDATE_PREVIEW_ANNOTATION](state, { taskId, preview, annotations }) {
    const previewFile = state.previewFileMap.get(preview.id)
    const entity = state.previewFileEntityMap.get(preview.id)
    if (previewFile) {
      previewFile.annotations = annotations
    }
    if (entity) {
      entity.preview_file_annotations = annotations
    }
  },

  [SET_PREVIEW_FILE_ANNOTATIONS](state, { previewFileId, annotations }) {
    const previewFile = state.previewFileMap.get(previewFileId)
    if (previewFile) {
      previewFile.annotations = annotations
    }
    const entity = state.previewFileEntityMap.get(previewFileId)
    if (entity) {
      entity.preview_file_annotations = annotations
    }
  },

  [UPDATE_PREVIEW_VALIDATION_STATUS](state, { previewFile, status }) {
    previewFile.validation_status = status
  },

  [EDIT_PLAYLIST_START](state, data) {},

  [EDIT_PLAYLIST_ERROR](state) {},

  [EDIT_PLAYLIST_END](state, newPlaylist) {
    const playlist = state.playlistMap.get(newPlaylist.id)
    if (playlist && playlist.id) {
      Object.assign(playlist, newPlaylist)
    } else {
      state.playlists = [newPlaylist].concat(state.playlists)
      state.playlistMap.set(newPlaylist.id, newPlaylist)
    }
  },

  [DELETE_PLAYLIST_START](state) {},
  [DELETE_PLAYLIST_ERROR](state) {},
  [DELETE_PLAYLIST_END](state, playlistToDelete) {
    state.playlists = removeModelFromList(state.playlists, playlistToDelete)
    state.playlistMap.delete(playlistToDelete.id)
  },

  [LOAD_ENTITY_PREVIEW_FILES_END](state, { playlist, entity, previewFiles }) {
    let previewFileList = []
    Object.keys(previewFiles).forEach(taskTypeId => {
      previewFiles[taskTypeId].forEach(previewFile => {
        previewFile.task_type_id = taskTypeId
        previewFileList.push(previewFile)
      })
    })
    previewFileList = sortByDate(previewFileList)

    // We get the latest preview file uploaded
    if (previewFileList.length > 0) {
      const preview = helpers.getEntityPreviewFile(
        entity,
        previewFileList,
        playlist.task_type_id
      )
      if (preview) {
        entity.preview_file_id = preview.id
        entity.preview_file_extension = preview.extension
        entity.preview_file_revision = preview.revision
        entity.preview_file_width = preview.width
        entity.preview_file_height = preview.height
        entity.preview_file_duration = preview.duration
        entity.preview_file_annotations = preview.annotations
        entity.preview_file_task_id = preview.task_id
      } else {
        entity.preview_file_id = null
      }
    }
    entity.preview_files = previewFiles
  },

  [ADD_ENTITY_TO_PLAYLIST](state, { playlist, entity }) {
    if (!playlist.shots) playlist.shots = []

    playlist.shots.push({
      entity_id: entity.id,
      preview_file_task_id: entity.preview_file_task_id,
      preview_file_id: entity.preview_file_id,
      preview_file_extension: entity.preview_file_extension,
      preview_file_width: entity.preview_file_width,
      preview_file_height: entity.preview_file_height,
      preview_file_duration: entity.preview_file_duration,
      preview_file_revision: entity.preview_file_revision,
      preview_file_annotations: entity.preview_file_annotations,
      preview_files: entity.preview_files,
      preview_nb_frames: entity.nb_frames || DEFAULT_NB_FRAMES_PICTURE
    })
  },

  [REMOVE_ENTITY_FROM_PLAYLIST](state, { playlist, entity, previewFileId }) {
    if (!playlist.shots) playlist.shots = []
    const entityPlaylistToDeleteIndex = playlist.shots.findIndex(
      entityPlaylist =>
        entityPlaylist.entity_id === entity.id &&
        entityPlaylist.preview_file_id === previewFileId
    )
    if (entityPlaylistToDeleteIndex >= 0) {
      playlist.shots.splice(entityPlaylistToDeleteIndex, 1)
      state.playlistEntryMap.delete(`${entity.id}-${previewFileId}`)
    }
  },

  // Give a stored entry the preview fields Zou serves for a pinned one.
  [PIN_PLAYLIST_ENTRY](state, { entry, previewFile }) {
    const entityId = entry.entity_id || entry.id
    state.playlistEntryMap.delete(`${entityId}-${entry.preview_file_id}`)
    Object.assign(entry, {
      preview_file_id: previewFile.id,
      preview_file_task_id: previewFile.task_id,
      preview_file_extension: previewFile.extension,
      preview_file_revision: previewFile.revision,
      preview_file_width: previewFile.width,
      preview_file_height: previewFile.height,
      preview_file_duration: previewFile.duration,
      preview_file_annotations: previewFile.annotations,
      preview_file_previews: previewFile.previews
    })
    state.playlistEntryMap.set(`${entityId}-${previewFile.id}`, entry)
    state.previewFileEntityMap.set(previewFile.id, entry)
  },

  [CHANGE_PLAYLIST_ORDER](state, { playlist, info }) {
    const entityToMove = playlist.shots.find(
      entityPlaylist =>
        entityPlaylist.entity_id === info.after.entity_id &&
        entityPlaylist.preview_file_id === info.after.preview_file_id
    )
    const entityToMoveIndex = playlist.shots.findIndex(
      entityPlaylist =>
        entityPlaylist.entity_id === info.after.entity_id &&
        entityPlaylist.preview_file_id === info.after.preview_file_id
    )
    let targetShotIndex = playlist.shots.findIndex(
      entityPlaylist =>
        entityPlaylist.entity_id === info.before.entity_id &&
        entityPlaylist.preview_file_id === info.before.preview_file_id
    )
    if (entityToMoveIndex >= 0 && targetShotIndex >= 0) {
      const tmpShots = [...playlist.shots]
      tmpShots.splice(entityToMoveIndex, 1)
      if (entityToMoveIndex > targetShotIndex) targetShotIndex++
      tmpShots.splice(targetShotIndex, 0, entityToMove)
      playlist.shots = tmpShots
    }
  },

  [CHANGE_PLAYLIST_PREVIEW](
    state,
    { playlist, entityId, previewFileId, previousPreviewFileId }
  ) {
    let entityToChange = playlist.shots.find(
      e =>
        e.entity_id === entityId && e.preview_file_id === previousPreviewFileId
    )
    if (!entityToChange) {
      entityToChange = playlist.shots.find(
        e => e.id === entityId && e.preview_file_id === previousPreviewFileId
      )
    }
    // An entry without preview can come with another unset value than its
    // stored row: undefined, null, or an empty string.
    if (!entityToChange) {
      entityToChange = playlist.shots.find(
        e => (e.entity_id || e.id) === entityId && !e.preview_file_id
      )
    }
    state.playlistEntryMap.delete(`${entityId}-${previousPreviewFileId}`)
    if (entityToChange) {
      state.playlistEntryMap.delete(
        `${entityId}-${entityToChange.preview_file_id}`
      )
      state.playlistEntryMap.set(`${entityId}-${previewFileId}`, entityToChange)
      entityToChange.preview_file_id = previewFileId
    }
  },

  [ADD_NEW_JOB](state, job) {
    const playlist = state.playlistMap.get(job.playlist_id)
    playlist.build_jobs = [
      {
        id: job.build_job_id,
        created_at: job.created_at,
        status: 'running',
        playlist_id: playlist.id
      }
    ].concat(playlist.build_jobs)
  },

  [MARK_JOB_AS_DONE](state, job) {
    const playlist = state.playlistMap.get(job.playlist_id)
    updateModelFromList(playlist.build_jobs, {
      id: job.build_job_id,
      status: 'succeeded'
    })
  },

  [REMOVE_BUILD_JOB](state, job) {
    // The Playlist page can show a playlist its list does not hold, or holds
    // without its builds: the list carries none, and "Load more" can list a
    // playlist after its load.
    const playlist = state.playlistMap.get(job.playlist_id)
    if (playlist?.build_jobs) {
      playlist.build_jobs = removeModelFromList(playlist.build_jobs, job)
    }
  },

  [CHANGE_PLAYLIST_TYPE](state, { playlist, taskTypeId }) {
    if (playlist) {
      playlist.shots.forEach(entity => {
        if (entity.preview_files[taskTypeId]) {
          const previewFile = helpers.getEntityPreviewFile(
            entity,
            entity.preview_files[taskTypeId]
          )
          if (previewFile) {
            state.playlistEntryMap.delete(
              `${entity.id}-${entity.preview_file_id}`
            )
            entity.preview_file_id = previewFile.id
            entity.preview_file_task_id = previewFile.task_id
            entity.preview_file_extension = previewFile.extension
            entity.preview_file_revision = previewFile.revision
            entity.preview_file_width = previewFile.width
            entity.preview_file_height = previewFile.height
            entity.preview_file_duration = previewFile.duration
            entity.preview_file_annotations = previewFile.annotations
            entity.extension = previewFile.extension
            entity.revision = previewFile.revision
            entity.width = previewFile.width
            entity.height = previewFile.height
            entity.duration = previewFile.duration
            entity.annotations = previewFile.annotations
            state.playlistEntryMap.set(`${entity.id}-${previewFile.id}`, entity)
          }
        }
      })
    }
  },

  // Bump every entity to the latest revision of the task type it is
  // currently showing, without changing the task type. Unlike
  // CHANGE_PLAYLIST_TYPE, the task type is resolved per entity from its
  // current preview file, so a playlist mixing several task types keeps
  // that mix.
  [UPDATE_PLAYLIST_TO_LATEST_VERSION](state, { playlist }) {
    if (!playlist) return
    playlist.shots.forEach(entity => {
      const taskTypeId = Object.keys(entity.preview_files).find(id =>
        entity.preview_files[id].some(p => p.id === entity.preview_file_id)
      )
      if (!taskTypeId) return
      const files = entity.preview_files[taskTypeId]
      if (!files || files.length === 0) return
      const previewFile = files.reduce(
        (latest, file) => (file.revision > latest.revision ? file : latest),
        files[0]
      )
      if (!previewFile || previewFile.id === entity.preview_file_id) return
      state.playlistEntryMap.delete(`${entity.id}-${entity.preview_file_id}`)
      entity.preview_file_id = previewFile.id
      entity.preview_file_task_id = previewFile.task_id
      entity.preview_file_extension = previewFile.extension
      entity.preview_file_revision = previewFile.revision
      entity.preview_file_width = previewFile.width
      entity.preview_file_height = previewFile.height
      entity.preview_file_duration = previewFile.duration
      entity.preview_file_annotations = previewFile.annotations
      entity.extension = previewFile.extension
      entity.revision = previewFile.revision
      entity.width = previewFile.width
      entity.height = previewFile.height
      entity.duration = previewFile.duration
      entity.annotations = previewFile.annotations
      state.playlistEntryMap.set(`${entity.id}-${previewFile.id}`, entity)
    })
  },

  [ADD_PLAYLISTS](state, playlists) {
    state.playlists = state.playlists.concat(playlists)
    playlists.forEach(playlist => {
      if (!playlist.entities) playlist.entities = []
      state.playlistMap.set(playlist.id, playlist)
    })
  },

  [SET_PLAYLIST_ENTRY_MAP](state, playlistEntryMap) {
    state.playlistEntryMap = new Map(Object.entries(playlistEntryMap))
  },

  [SET_PLAYLIST_LIST_KEY](state, playlistListKey) {
    state.playlistListKey = playlistListKey
  },

  [RESET_ALL](state) {
    state.playlistEntryMap.clear()
    Object.assign(state, { ...initialState })
  }
}

export default {
  state,
  getters,
  actions,
  mutations
}
