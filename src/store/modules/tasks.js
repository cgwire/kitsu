import * as Sentry from '@sentry/vue'

import tasksApi from '@/store/api/tasks'
import peopleApi from '@/store/api/people'
import playlistsApi from '@/store/api/playlists'
import {
  sortComments,
  sortRevisionPreviewFiles,
  sortByName
} from '@/lib/sorting'
import {
  applyTaskEdit,
  arrayMove,
  populateTask,
  removeModelFromList,
  setTasksEntityPreview,
  trackEdit
} from '@/lib/models'
import { isLatestTaskComment } from '@/lib/comments'
import errors, { isNotFound } from '@/lib/errors'
import func from '@/lib/func'
import { latestPreviewFileStatus } from '@/lib/preview'

import assetStore from '@/store/modules/assets'
import editStore from '@/store/modules/edits'
import episodeStore from '@/store/modules/episodes'
import personStore from '@/store/modules/people'
import sequenceStore from '@/store/modules/sequences'
import shotStore from '@/store/modules/shots'
import taskTypeStore from '@/store/modules/tasktypes'
import taskStatusStore from '@/store/modules/taskstatus'

import {
  CLEAR_SHOTS,
  CLEAR_ASSETS,
  LOAD_TASK_END,
  LOAD_TASK_STATUSES_END,
  LOAD_TASK_COMMENTS_START,
  LOAD_TASK_COMMENTS_END,
  LOAD_TASK_ENTITY_PREVIEW_FILES_START,
  LOAD_TASK_ENTITY_PREVIEW_FILES_END,
  LOAD_TASK_SUBSCRIBE_END,
  NEW_TASK_COMMENT_END,
  NEW_TASK_END,
  EDIT_TASK_END,
  EDIT_TASK_DATES,
  UPDATE_TASK,
  CREATE_TASKS_END,
  DELETE_TASK_END,
  EDIT_COMMENT_END,
  DELETE_COMMENT_END,
  SET_TASK_LAST_COMMENT,
  MOVE_COMMENT_END,
  PIN_COMMENT,
  ACK_COMMENT,
  REMOVE_TASK_COMMENT,
  ADD_REPLY_TO_COMMENT,
  REMOVE_REPLY_FROM_COMMENT,
  ADD_PREVIEW_START,
  ADD_PREVIEW_END,
  ADD_PREVIEW_ERROR,
  REMOVE_FAILED_COMMENT,
  REMOVE_PENDING_COMMENT,
  CHANGE_PREVIEW_END,
  UPDATE_PREVIEW_ANNOTATION,
  UPDATE_PREVIEW_TRIM,
  UPDATE_PREVIEW_VALIDATION_STATUS,
  ADD_SELECTED_TASK,
  ADD_SELECTED_TASKS,
  REMOVE_SELECTED_TASK,
  CLEAR_SELECTED_TASKS,
  ASSIGN_TASKS,
  UNASSIGN_TASK,
  UNASSIGN_TASKS,
  SET_PREVIEW,
  SET_PREVIEW_FILE_STATUS,
  SET_IS_SHOW_ASSIGNATIONS,
  SET_IS_SHOW_INFOS,
  SET_IS_SHOW_INFOS_BREAKDOWN,
  SET_IS_BIG_THUMBNAILS,
  DELETE_PREVIEW_END,
  LOAD_PERSON_TASKS_END,
  REGISTER_USER_TASKS,
  SAVE_TASK_SEARCH_END,
  REMOVE_TASK_SEARCH_END,
  UPDATE_COMMENT_CHECKLIST,
  UPDATE_COMMENT_REPLIES,
  SET_UPLOAD_PROGRESS,
  CLEAR_UPLOAD_PROGRESS,
  SET_COMMENT_UPLOAD_PROGRESS,
  CLEAR_COMMENT_UPLOAD_PROGRESS,
  SET_COMMENT_PREVIEW_REVISION,
  ADD_ATTACHMENT_TO_COMMENT,
  REMOVE_ATTACHMENT_FROM_COMMENT,
  UPDATE_REVISION_PREVIEW_POSITION,
  ADD_ANNOTATION,
  UPDATE_ANNOTATION,
  SET_TASK_EXTRA_DATA,
  RESET_ALL
} from '@/store/mutation-types'

const locks = {}
// The publications in progress by the id of their comment, from its creation
// until its last file is up.
const publications = new Map()
// The files of a deleted comment have nowhere to go: Zou deletes their entries
// along with it.
const cancelPublication = commentId => {
  const publication = publications.get(commentId)
  if (publication) {
    publication.isCancelled = true
    publication.request?.abort()
  }
}
// The tasks of a batch deletion, until Zou answers, each with whether Zou
// announced it deleted. Zou sends these events before its answer: applied at
// once, they shrank the selection under the action panel task by task.
const deletingTasks = new Map()

let lastPendingCommentId = 0
// The id each comment was shown under while Zou saved it, by its own id: the
// lists keep it as the key of its card, or they would draw the card again and
// play its animation a second time.
const renderKeys = new Map()

const setRenderKey = comment => {
  const renderKey = renderKeys.get(comment.id)
  if (renderKey) comment.renderKey = renderKey
}

const TASK_RELOAD_SIZE = 50

/*
 * Applies a change of tasks at once and follows each task until Zou answers:
 * undo() puts back the values the change replaced, on the given tasks or on
 * all of them. A value changed again since stays (see trackEdit).
 */
const editTasksAtOnce = ({ commit, state }, taskIds, applyEdit) => {
  const trackedEdits = new Map(
    taskIds.map(taskId => [
      taskId,
      trackEdit(
        () => state.taskMap.get(taskId),
        () => applyEdit(taskId)
      )
    ])
  )
  return {
    keep: (ids = taskIds) => ids.forEach(id => trackedEdits.get(id).keep()),
    undo: (ids = taskIds) =>
      ids.forEach(taskId => {
        const formerValues = trackedEdits.get(taskId).undo()
        if (formerValues) {
          commit(EDIT_TASK_DATES, { taskId, data: formerValues })
        }
      })
  }
}

// Zou works through a batch task by task: one that fails midway, or whose
// answer is lost, leaves tasks changed. Only Zou knows which.
const reloadAfterFailure = ({ dispatch }, taskIds) => {
  dispatch('reloadTasks', taskIds).catch(errors.logRequestFailure)
}

/*
 * Shows comments at once, each with the status it gives its task, while Zou
 * saves them. The function returned takes them back once Zou answered, given
 * the comments it saved: its answer applies next as it always did, and a
 * refusal leaves the tasks as they were.
 */
const showCommentsAtOnce = (context, comments) => {
  const { commit, rootGetters } = context
  const pendingComments = new Map(
    comments.map(
      ({
        taskId,
        taskStatusId,
        text,
        checklist,
        forClient,
        isDraft,
        attachmentNames
      }) => [
        taskId,
        {
          id: `pending-${++lastPendingCommentId}`,
          isPending: true,
          object_id: taskId,
          person_id: rootGetters.user?.id,
          // A guest is not in the person map the authors are read from.
          person: rootGetters.user,
          task_status_id: taskStatusId,
          text: text || '',
          checklist: checklist || [],
          for_client: forClient || false,
          is_draft: isDraft || false,
          // Zou dates are UTC, without a zone.
          created_at: new Date().toISOString().slice(0, 19),
          acknowledgements: [],
          // Zou gives the files their ids, which their links need: until
          // then, the comment shows their names alone.
          attachment_files: [],
          pendingAttachmentNames: attachmentNames || [],
          department_mentions: [],
          links: [],
          mentions: [],
          pinned: false,
          previews: [],
          replies: []
        }
      ]
    )
  )
  const taskIds = [...pendingComments.keys()]
  const edits = editTasksAtOnce(context, taskIds, taskId =>
    commit(NEW_TASK_COMMENT_END, {
      comment: pendingComments.get(taskId),
      taskId
    })
  )
  return (savedComments = []) => {
    savedComments.forEach(({ id, object_id }) => {
      const pendingComment = pendingComments.get(object_id)
      if (pendingComment) renderKeys.set(id, pendingComment.id)
    })
    taskIds.forEach(taskId =>
      commit(REMOVE_PENDING_COMMENT, {
        taskId,
        commentId: pendingComments.get(taskId).id
      })
    )
    edits.undo()
  }
}

const cache = {}

const initialState = {
  taskMap: new Map(),
  taskComments: {},
  taskPreviews: {},
  taskEntityPreviews: {},
  taskEntityPreviewsEntityId: null,
  entityPreviewsTaskId: null,
  selectedTasks: new Map(),
  selectedValidations: new Map(),

  nbSelectedTasks: 0,
  nbSelectedValidations: 0,
  isBigThumbnails: false,
  isShowAssignations: true,
  isShowInfos: true,

  isSavingCommentPreview: false,

  uploadProgress: {},
  // Percent of its files already sent, by comment id: the files above leave
  // with the comment box once the user opens another task.
  commentUploadProgress: {}
}

const state = {
  ...initialState
}

const helpers = {
  getFileNames(forms) {
    return forms.map(form => form.get('file').name)
  },

  // The share of the bytes of its files a comment has sent: they go one
  // after the other. An empty file counts one byte, to have its share too,
  // and 100 waits for the last byte.
  getSentPercent(forms, form, percent) {
    const sizes = forms.map(f => Math.max(f.get('file').size, 1))
    const index = forms.indexOf(form)
    const sum = values => values.reduce((total, size) => total + size, 0)
    const sent = sum(sizes.slice(0, index)) + (sizes[index] * percent) / 100
    const total = sum(sizes)
    return sent < total ? Math.min(Math.round((sent / total) * 100), 99) : 100
  },

  // The answer of Zou emits the event too, and superagent gives no percent
  // when the browser gives no total.
  setCommentUploadProgress(commit, { commentId, forms, form, event }) {
    if (event.direction !== 'download' && event.percent !== undefined) {
      commit(SET_COMMENT_UPLOAD_PROGRESS, {
        commentId,
        percent: helpers.getSentPercent(forms, form, event.percent)
      })
    }
  },

  getPerson(personId) {
    return personStore.getters.getPerson(personStore.state)(personId)
  },

  getTaskType(taskTypeId) {
    return taskTypeStore.cache.taskTypeMap.get(taskTypeId)
  },

  getTaskStatus(taskStatusId) {
    return taskStatusStore.cache.taskStatusMap.get(taskStatusId)
  },

  // Fall back to the API-embedded author since guests aren't in personMap.
  resolveAuthor(personId, embedded) {
    const person = personStore.cache.personMap.get(personId) || embedded
    return personStore.helpers.addAdditionalInformation(person)
  },

  // Zou shows a vendor the comments of every task of the shots they work on,
  // but the file entries of their own tasks only.
  canReadPreviewFiles(state, rootGetters, taskId) {
    const task = state.taskMap.get(taskId) || rootGetters.todoMap.get(taskId)
    const role = rootGetters.currentUserRoleForProduction(task?.project_id)
    return (
      role !== 'vendor' ||
      Boolean(task?.assignees?.includes(rootGetters.user?.id))
    )
  },

  enrichCommentAuthors(comment) {
    comment.person = helpers.resolveAuthor(comment.person_id, comment.person)
    comment.replies?.forEach(reply => {
      reply.person = helpers.resolveAuthor(reply.person_id, reply.person)
    })
  },

  // Zou or the proxy refused the request (4xx, 500), or never got its whole
  // file: nothing of it goes on. After a proxy error (502 and up) or a
  // connection lost once the file left, Zou may still process the file.
  hasFailedForGood(err) {
    return err?.status ? err.status <= 500 : err?.isBodySent === false
  },

  // Zou names no file in its refusal, and a publication may hold several.
  nameUploadFailure(err, form) {
    err.uploadFileName = form.get('file').name
    return err
  },

  // Zou deletes the files of a comment along with it, and so their revision.
  // An entry keeps the id of its first file, which the trash may have taken
  // and a reload dropped: the files it still holds name it too. The player
  // also compares with the revisions of the entity, listed by task type: it
  // rebuilds its lookup only when the whole list changes.
  removeRevisionsOfFiles(state, taskId, files = []) {
    const fileIds = files.map(({ id }) => id)
    const isKept = ({ id, previews }) =>
      !fileIds.includes(id) &&
      !previews.some(preview => fileIds.includes(preview.id))
    if (state.taskPreviews[taskId]) {
      state.taskPreviews[taskId] = state.taskPreviews[taskId].filter(isKept)
    }
    state.taskEntityPreviews = Object.fromEntries(
      Object.entries(state.taskEntityPreviews).map(([taskTypeId, previews]) => [
        taskTypeId,
        previews.filter(isKept)
      ])
    )
  }
}

// One object for every entity the list is not of: the list of another entity
// changing gives a player no new object to react to.
const NO_ENTITY_PREVIEWS = Object.freeze({})

const getters = {
  taskMap: state => state.taskMap,
  taskComments: state => state.taskComments,
  getTaskComments: state => id => state.taskComments[id] ?? [],
  getTaskPreviews: state => id => state.taskPreviews[id] ?? [],
  canReadPreviewFiles: (state, getters, rootState, rootGetters) => taskId =>
    helpers.canReadPreviewFiles(state, rootGetters, taskId),
  // A player may still show the previews of a task of another entity.
  getTaskEntityPreviews: state => entityId =>
    state.taskEntityPreviewsEntityId === entityId
      ? state.taskEntityPreviews
      : NO_ENTITY_PREVIEWS,

  // The trash leaves the entry of a revision it emptied.
  isTaskRevisionTaken: state => (taskId, revision) =>
    (state.taskPreviews[taskId] ?? []).some(
      preview => preview.revision === revision && preview.previews.length > 0
    ),

  getTaskComment: state => (taskId, commentId) => {
    return state.taskComments[taskId]?.find(comment => comment.id === commentId)
  },
  // Read at call time: a publication joins its comment to the store once its
  // last file is up.
  isPublishingComment: () => commentId => publications.has(commentId),
  // The comment a tab posts comes back as an event, which has nothing to
  // load: the answer of Zou brings the comment. Until that answer its id is
  // unknown: the event is the echo when its author is the user and a comment
  // of this tab is pending on the task. Another tab of the user has none.
  isOwnCommentEvent:
    (state, getters, rootState, rootGetters) =>
    ({ comment_id, task_id, person_id }) =>
      (state.taskComments[task_id] || []).some(
        ({ id, isPending }) =>
          id === comment_id || (isPending && person_id === rootGetters.user?.id)
      ),

  selectedTasks: state => state.selectedTasks,
  selectedValidations: state => state.selectedValidations,
  nbSelectedTasks: state => state.nbSelectedTasks,
  nbSelectedValidations: state => state.nbSelectedValidations,
  // Read from the user store: a copy taken when the assets or the shots load
  // stays on the last production for a task type that loads neither.
  taskSearchQueries: (state, getters, rootState, rootGetters) =>
    rootGetters.userFilters.task?.[rootGetters.currentProduction?.id] || [],
  isBigThumbnails: state => state.isBigThumbnails,
  isShowAssignations: state => state.isShowAssignations,
  isShowInfos: state => state.isShowInfos,
  isSavingCommentPreview: state => state.isSavingCommentPreview,
  uploadProgress: state => state.uploadProgress,
  commentUploadProgress: state => state.commentUploadProgress
}

const actions = {
  loadTask({ commit, state }, { taskId }) {
    return tasksApi.getTask(taskId).then(task => {
      commit(LOAD_TASK_END, task)
      // LOAD_TASK_END merges the answer into the task the store already
      // holds: return that one, which later changes also reach.
      return state.taskMap.get(task.id)
    })
  },

  // The tasks the store holds, read again 50 a request: more would not fit
  // in the address. A row of the task list has the fields of the task
  // without its project nor its entity, whose names the held task keeps.
  reloadTasks({ commit, state }, taskIds) {
    const heldIds = taskIds.filter(taskId => state.taskMap.has(taskId))
    const requests = Array.from(
      { length: Math.ceil(heldIds.length / TASK_RELOAD_SIZE) },
      (_, index) =>
        heldIds.slice(index * TASK_RELOAD_SIZE, (index + 1) * TASK_RELOAD_SIZE)
    ).map(ids =>
      tasksApi
        .getTasks({ id: JSON.stringify(ids), relations: true })
        .then(tasks => tasks.forEach(task => commit(LOAD_TASK_END, task)))
    )
    return Promise.all(requests)
  },

  loadTasks({}, filters) {
    return tasksApi.getTasks(filters)
  },

  countTasks({}, filters) {
    return tasksApi.countTasks(filters)
  },

  hasTaskAssignedBy({}, personId) {
    return tasksApi.hasTaskAssignedBy(personId)
  },

  loadOpenTasks({}, filters) {
    return tasksApi.getOpenTasks(filters)
  },

  loadOpenTasksBurndown({}, filters) {
    return tasksApi.getOpenTasksBurndown(filters)
  },

  subscribeToTask({ commit }, taskId) {
    return tasksApi.subscribeToTask(taskId).then(() => {
      commit(LOAD_TASK_SUBSCRIBE_END, { taskId, subscribed: true })
      return true
    })
  },

  unsubscribeFromTask({ commit }, taskId) {
    return tasksApi.unsubscribeFromTask(taskId).then(() => {
      commit(LOAD_TASK_SUBSCRIBE_END, { taskId, subscribed: false })
      return false
    })
  },

  subscribeToTasks({ commit }, taskIds) {
    if (taskIds.length === 0) return Promise.resolve()
    return tasksApi.subscribeToTasks(taskIds).then(() => {
      taskIds.forEach(taskId =>
        commit(LOAD_TASK_SUBSCRIBE_END, { taskId, subscribed: true })
      )
    })
  },

  unsubscribeFromTasks({ commit }, taskIds) {
    if (taskIds.length === 0) return Promise.resolve()
    return tasksApi.unsubscribeFromTasks(taskIds).then(() => {
      taskIds.forEach(taskId =>
        commit(LOAD_TASK_SUBSCRIBE_END, { taskId, subscribed: false })
      )
    })
  },

  // A panel without a player has no revisions to compare: it neither loads
  // them nor takes the list from the panel that has one.
  loadTaskComments(
    { commit, dispatch, state },
    { taskId, entityId, withEntityPreviews = true }
  ) {
    if (withEntityPreviews) {
      commit(LOAD_TASK_COMMENTS_START, { taskId })
    }
    return tasksApi.getTaskComments(taskId).then(comments => {
      commit(LOAD_TASK_COMMENTS_END, { comments, taskId })
      dispatch(
        'registerPreviewFileStatuses',
        comments.flatMap(comment => comment.previews || [])
      )
      // Only the comparison of the player reads them, and their annotations
      // can take long to arrive: the comments do not wait for them. Those of
      // a task left meanwhile load none.
      if (withEntityPreviews && state.entityPreviewsTaskId === taskId) {
        dispatch('loadTaskEntityPreviewFiles', entityId).catch(
          errors.logRequestFailure
        )
      }
    })
  },

  // The player compares the revisions shown with these: those of another
  // entity must not stay offered while the new ones load, nor come after them.
  loadTaskEntityPreviewFiles({ commit, state }, entityId) {
    if (state.taskEntityPreviewsEntityId !== entityId) {
      commit(LOAD_TASK_ENTITY_PREVIEW_FILES_START, { entityId })
    }
    const entity = { id: entityId }
    return playlistsApi.getEntityPreviewFiles(entity).then(previewFiles => {
      if (state.taskEntityPreviewsEntityId === entityId) {
        commit(LOAD_TASK_ENTITY_PREVIEW_FILES_END, previewFiles)
      }
      return previewFiles
    })
  },

  // The comparison of the player lists the revisions of every task of the
  // entity: a comment deleted on another task may have taken one of them, and
  // its event names no file. The list of another entity waits for the
  // comments of the new task.
  refreshTaskEntityPreviewFiles({ dispatch, state }, { entityId, taskId }) {
    const isListed =
      state.taskEntityPreviewsEntityId === entityId &&
      Object.values(state.taskEntityPreviews).some(previews =>
        previews.some(preview => preview.task_id === taskId)
      )
    return isListed
      ? dispatch('loadTaskEntityPreviewFiles', entityId)
      : Promise.resolve()
  },

  // Given its task, as Zou names it for a new comment, the comment also moves
  // the task. The reload of an edit leaves it: an old comment would roll the
  // status back.
  loadComment(
    { commit, rootGetters, state },
    { commentId, taskId = undefined }
  ) {
    return tasksApi.getTaskComment({ id: commentId }).then(comment => {
      // The API returns a list of preview IDs instead of objects: keep the
      // previews the store holds, a bare ID has no revision to show.
      const commentTaskId = comment.object_id
      const storedComment = state.taskComments[commentTaskId]?.find(
        ({ id }) => id === comment.id
      )
      const knownPreviews = [
        ...(storedComment?.previews || []),
        ...(state.taskPreviews[commentTaskId] || []).flatMap(
          p => p.previews || []
        )
      ].filter(preview => preview.revision !== undefined)
      // Zou lists them in no order: first the previews the store knows, as
      // it holds them, then the file Zou is adding, with no revision yet.
      const rankOf = ({ id }) => {
        const index = knownPreviews.findIndex(preview => preview.id === id)
        return index < 0 ? knownPreviews.length : index
      }
      comment.previews = comment.previews
        .map(id => knownPreviews.find(preview => preview.id === id) || { id })
        .sort((a, b) => rankOf(a) - rankOf(b))
      // Moved to another task meanwhile, the comment leaves that one alone.
      commit(NEW_TASK_COMMENT_END, {
        comment,
        taskId: taskId === commentTaskId ? taskId : undefined
      })

      // Zou announces a new revision of a colleague before its file is up:
      // the entry of the file alone tells its number. The comment is stored
      // first, so that a later reload or a deletion keeps the last word.
      const [firstPreview] = comment.previews
      if (!firstPreview || firstPreview.revision !== undefined) return comment
      if (!helpers.canReadPreviewFiles(state, rootGetters, commentTaskId)) {
        return comment
      }
      return tasksApi
        .getPreviewFile(firstPreview.id)
        .then(
          ({ revision }) =>
            commit(SET_COMMENT_PREVIEW_REVISION, {
              taskId: commentTaskId,
              commentId: comment.id,
              previewId: firstPreview.id,
              revision
            }),
          errors.logRequestFailure
        )
        .then(() => comment)
    })
  },

  // The todos and the person tasks show the last comment of a task, which
  // the reload of the task Zou resets after a deletion lacks. Older Zou
  // versions name no task in the deletion: it is then the one whose stored
  // comments, or listed last comment, hold the deleted one.
  async reloadTaskLastComment(
    { commit, state, rootState },
    { commentId, taskId = undefined }
  ) {
    const isDeleted = comment => comment?.id === commentId
    const listedTasks = [
      ...rootState.user.todos,
      ...rootState.people.personTasks
    ]
    taskId ??=
      Object.keys(state.taskComments).find(id =>
        state.taskComments[id]?.some(isDeleted)
      ) ?? listedTasks.find(task => isDeleted(task.last_comment))?.id
    if (!listedTasks.some(task => task.id === taskId)) return
    // Zou lists them newest first.
    const [comment] = await tasksApi.getTaskComments(taskId)
    if (comment) helpers.enrichCommentAuthors(comment)
    commit(SET_TASK_LAST_COMMENT, { taskId, commentId, comment })
  },

  addAttachmentToComment({ commit }, { comment, files }) {
    if (files.length === 0) return Promise.resolve(comment)
    return tasksApi
      .addAttachmentToComment(comment, files)
      .then(attachmentFiles => {
        commit(ADD_ATTACHMENT_TO_COMMENT, { comment, attachmentFiles })
        return comment
      })
  },

  deleteAttachment({ commit }, { comment, attachment }) {
    return tasksApi.deleteAttachment(comment, attachment).then(() => {
      commit(REMOVE_ATTACHMENT_FROM_COMMENT, { comment, attachment })
      return comment
    })
  },

  // The page can show another production, episode, or search before the last
  // task type: every type gets the production and the entities of the start.
  async createTasks({ commit, rootGetters }, payload) {
    const production = rootGetters.currentProduction
    const taskStatusMap = taskStatusStore.cache.taskStatusMap
    const taskTypeMap = taskTypeStore.cache.taskTypeMap
    let entityIds = []
    if (payload.selectionOnly) {
      if (payload.type === 'shots') {
        entityIds = shotStore.cache.result.map(shot => shot.id)
      } else if (payload.type === 'assets') {
        entityIds = assetStore.cache.result.map(asset => asset.id)
      } else if (payload.type === 'edits') {
        entityIds = editStore.cache.result.map(edit => edit.id)
      } else if (payload.type === 'episodes') {
        entityIds = episodeStore.cache.result.map(episode => episode.id)
      } else if (payload.type === 'sequences') {
        entityIds = sequenceStore.cache.result.map(sequence => sequence.id)
      }
      // Zou takes an empty list for every entity of the production.
      if (entityIds.length === 0) return []
    }
    const createdTasks = []
    await func.runPromiseMapAsSeries(
      payload.task_type_ids,
      async taskTypeId => {
        const tasks = await tasksApi.createTasks({
          task_type_id: taskTypeId,
          type: payload.type,
          project_id: payload.project_id,
          entityIds
        })
        commit(CREATE_TASKS_END, {
          tasks,
          production,
          taskStatusMap,
          taskTypeMap
        })
        createdTasks.push(...tasks)
      }
    )
    return createdTasks
  },

  createSelectedTasks({ commit, state, rootGetters }, { type, projectId }) {
    const production = rootGetters.currentProduction
    const taskTypeMap = taskTypeStore.cache.taskTypeMap
    const taskStatusMap = taskStatusStore.cache.taskStatusMap
    const selectedTaskIds = Array.from(state.selectedValidations.keys())
    const entityIdsByTaskType = {}
    selectedTaskIds.forEach(taskId => {
      const validationInfo = state.selectedValidations.get(taskId)
      const entityId = validationInfo.entity.id
      const taskTypeId = validationInfo.column.id
      if (!entityIdsByTaskType[taskTypeId]) {
        entityIdsByTaskType[taskTypeId] = []
      }
      entityIdsByTaskType[taskTypeId].push(entityId)
    })
    // The created tasks take the place of their cells in the selection once
    // every type is created. A failed request does not stop the other types;
    // an error while storing a type's tasks does. After a failure, only the
    // cells still empty stay selected: a selection of tasks closes the task
    // creation bar, which shows the error. The selected cell carries its place
    // in the list, for the highlight of the list.
    const createdTasks = []
    let failure = null
    const releaseCreatedCells = isDone => {
      createdTasks.forEach(task => {
        const cell = state.selectedValidations.get(
          `${task.entity_id}-${task.task_type_id}`
        )
        if (cell) {
          commit(REMOVE_SELECTED_TASK, cell)
          if (isDone) {
            commit(ADD_SELECTED_TASK, { ...cell, task })
          }
        }
      })
    }
    return func
      .runPromiseMapAsSeries(Object.keys(entityIdsByTaskType), taskTypeId => {
        const data = {
          task_type_id: taskTypeId,
          type,
          project_id: projectId,
          entityIds: entityIdsByTaskType[taskTypeId]
        }
        return tasksApi.createTasks(data).then(
          tasks => {
            commit(CREATE_TASKS_END, {
              tasks,
              production,
              taskStatusMap,
              taskTypeMap
            })
            createdTasks.push(...tasks)
          },
          err => {
            failure ||= err
          }
        )
      })
      .then(
        () => {
          releaseCreatedCells(!failure)
          if (failure) throw failure
          return createdTasks
        },
        err => {
          releaseCreatedCells(false)
          throw err
        }
      )
  },

  async deleteSelectedTasks({ commit, state }) {
    const selectedTasks = Array.from(state.selectedTasks.keys())
      .map(taskId => state.taskMap.get(taskId))
      .filter(task => task)
    // One batch call per production instead of one request per task.
    const tasksByProject = new Map()
    selectedTasks.forEach(task => {
      if (!tasksByProject.has(task.project_id)) {
        tasksByProject.set(task.project_id, [])
      }
      tasksByProject.get(task.project_id).push(task)
    })
    for (const tasks of tasksByProject.values()) {
      // Emptying the selection unmounts the action panel, which then lets the
      // same tasks go into a second deletion: the first one keeps its hold.
      const heldTasks = tasks.filter(task => !deletingTasks.has(task.id))
      heldTasks.forEach(task => deletingTasks.set(task.id, false))
      try {
        await tasksApi.deleteAllTasks(
          tasks[0].project_id,
          null,
          tasks.map(task => task.id)
        )
        tasks.forEach(task => commit(DELETE_TASK_END, task))
      } catch (err) {
        // Zou deletes the tasks one by one: those it announced are gone.
        tasks
          .filter(task => deletingTasks.get(task.id))
          .forEach(task => commit(DELETE_TASK_END, task))
        throw err
      } finally {
        heldTasks.forEach(task => deletingTasks.delete(task.id))
      }
    }
  },

  dropDeletedTask({ commit, state }, taskId) {
    if (deletingTasks.has(taskId)) {
      deletingTasks.set(taskId, true)
    } else {
      const task = state.taskMap.get(taskId)
      if (task) {
        commit(DELETE_TASK_END, task)
      }
    }
  },

  deleteAllTasks({}, { projectId, taskTypeId, taskIds }) {
    return tasksApi.deleteAllTasks(projectId, taskTypeId, taskIds)
  },

  createTask(
    { commit, rootGetters },
    { entityId, projectId, taskTypeId, type }
  ) {
    const production = rootGetters.currentProduction
    const taskTypeMap = taskTypeStore.cache.taskTypeMap
    const taskStatusMap = taskStatusStore.cache.taskStatusMap
    const data = {
      entity_id: entityId,
      task_type_id: taskTypeId,
      type,
      project_id: projectId
    }
    return tasksApi.createTask(data).then(tasks => {
      commit(NEW_TASK_END, {
        task: tasks[0],
        production,
        taskTypeMap,
        taskStatusMap
      })
      return tasks[0]
    })
  },

  createEntityTasks({ commit, rootGetters }, { entityId, taskTypeIds }) {
    const production = rootGetters.currentProduction
    const taskTypeMap = taskTypeStore.cache.taskTypeMap
    const taskStatusMap = taskStatusStore.cache.taskStatusMap
    return tasksApi.createEntityTasks(entityId, taskTypeIds).then(tasks => {
      tasks.forEach(task => {
        commit(NEW_TASK_END, {
          task,
          production,
          taskTypeMap,
          taskStatusMap
        })
      })
      return tasks
    })
  },

  // Without a status, each task keeps its own and only the comment goes out.
  changeSelectedTaskStatus(context, { taskStatusId, comment }) {
    const { commit, state } = context
    const tasksToChange = []
    Array.from(state.selectedTasks.keys()).forEach(taskId => {
      const task = state.taskMap.get(taskId)
      const isChanged =
        task &&
        ((taskStatusId && task.task_status_id !== taskStatusId) ||
          (comment && comment.length > 0))
      if (isChanged) {
        tasksToChange.push({
          object_id: taskId,
          task_status_id: taskStatusId || task.task_status_id,
          comment: comment || '',
          checklist: []
        })
      }
    })
    // Zou takes the tasks of a single production per batch, and My Tasks
    // lists those of several.
    const batches = tasksToChange.reduce((result, taskComment) => {
      const projectId = state.taskMap.get(taskComment.object_id).project_id
      const batch = result.get(projectId) || []
      batch.push(taskComment)
      return result.set(projectId, batch)
    }, new Map())
    const takePendingCommentsBack = showCommentsAtOnce(
      context,
      tasksToChange.map(taskComment => ({
        taskId: taskComment.object_id,
        taskStatusId: taskComment.task_status_id,
        text: taskComment.comment
      }))
    )
    return Promise.allSettled(
      [...batches].map(([projectId, taskComments]) =>
        tasksApi.commentTasks(projectId, taskComments)
      )
    ).then(answers => {
      const comments = answers
        .filter(answer => answer.status === 'fulfilled')
        .flatMap(answer => answer.value)
      // Zou leaves out the tasks the user may not comment: they are back as
      // they were.
      takePendingCommentsBack(comments)
      comments.forEach(comment => {
        commit(NEW_TASK_COMMENT_END, { comment, taskId: comment.object_id })
      })
      const failure = answers.find(answer => answer.status === 'rejected')
      if (failure) {
        reloadAfterFailure(
          context,
          tasksToChange.map(taskComment => taskComment.object_id)
        )
        throw failure.reason
      }
      return comments
    })
  },

  // Artists do not see the client comments: the last one of each selected
  // task is copied into a comment of the current user.
  async copyLastClientComments({ commit, state }, { prefix }) {
    const tasks = Array.from(state.selectedTasks.keys())
      .map(taskId => state.taskMap.get(taskId))
      .filter(Boolean)
    const taskIdsByProject = tasks.reduce((result, task) => {
      result[task.project_id] = [...(result[task.project_id] || []), task.id]
      return result
    }, {})
    const comments = (
      await Promise.all(
        Object.entries(taskIdsByProject).map(([projectId, taskIds]) =>
          tasksApi.copyLastClientComments(projectId, taskIds, prefix)
        )
      )
    ).flat()
    comments.forEach(comment => {
      commit(NEW_TASK_COMMENT_END, { comment, taskId: comment.object_id })
    })
    return {
      nbCopied: comments.length,
      nbSkipped: tasks.length - comments.length
    }
  },

  async changeSelectedPriorities({ commit, state, rootGetters }, { priority }) {
    const tasksToUpdate = Array.from(state.selectedTasks.keys())
      .map(taskId => state.taskMap.get(taskId))
      .filter(task => task && task.priority !== priority)
    if (tasksToUpdate.length === 0) return
    const updatedTasks = await tasksApi.setTasksPriority(
      tasksToUpdate.map(task => task.id),
      priority
    )
    updatedTasks.forEach(updatedTask => {
      const taskType = rootGetters.taskTypeMap.get(updatedTask.task_type_id)
      commit(EDIT_TASK_END, { task: updatedTask, taskType })
    })
  },

  updateTask({ commit, state, rootGetters }, { taskId, data }) {
    // the people module holds the done tasks of the person page, out of the
    // map: its EDIT_TASK_DATES handler moves them
    const getTask = () =>
      state.taskMap.get(taskId) ?? rootGetters.getPersonDoneTask(taskId)
    const trackedEdit = trackEdit(getTask, () =>
      commit(EDIT_TASK_DATES, { taskId, data })
    )
    return tasksApi.updateTask(taskId, data).then(
      result => {
        trackedEdit.keep()
        return result
      },
      err => {
        // A save Zou refuses puts back the values the changes replaced.
        const undoEdit = trackedEdit.undo()
        if (undoEdit) commit(EDIT_TASK_DATES, { taskId, data: undoEdit })
        throw err
      }
    )
  },

  editTaskComment({ commit, state }, { taskId, comment }) {
    // Zou checks a status sent with an edit against the role, even an
    // unchanged one.
    const oldComment = state.taskComments[taskId]?.find(
      ({ id }) => id === comment.id
    )
    const { task_status_id: taskStatusId, ...changes } = comment
    const sentComment =
      taskStatusId === oldComment?.task_status_id ? changes : comment
    return tasksApi.editTaskComment(sentComment).then(comment => {
      commit(EDIT_COMMENT_END, { taskId, comment })
      return comment
    })
  },

  deleteTaskComment({ commit, rootState }, { taskId, commentId }) {
    return tasksApi.deleteTaskComment(taskId, commentId).then(() => {
      const taskStatusMap = taskStatusStore.cache.taskStatusMap
      const todoStatus = rootState.taskStatus.taskStatuses.find(
        taskStatus => taskStatus.is_default
      )
      commit(DELETE_COMMENT_END, {
        commentId,
        taskId,
        taskStatusMap,
        todoStatus
      })
      cancelPublication(commentId)
    })
  },

  // For a comment deleted from another session.
  cancelPublication(context, { commentId }) {
    cancelPublication(commentId)
  },

  moveCommentToTask({ commit }, { taskId, commentId, targetTaskId }) {
    return tasksApi
      .moveCommentToTask(taskId, commentId, targetTaskId)
      .then(comment => {
        commit(MOVE_COMMENT_END, {
          sourceTaskId: taskId,
          targetTaskId,
          comment
        })
        return comment
      })
  },

  commentTask(
    context,
    { taskId, taskStatusId, comment, attachment, checklist, forClient, isDraft }
  ) {
    const { commit } = context
    const data = {
      taskId,
      taskStatusId,
      comment,
      attachment,
      checklist,
      forClient,
      isDraft
    }
    const takePendingCommentBack = showCommentsAtOnce(context, [
      {
        taskId,
        taskStatusId,
        text: comment,
        checklist,
        forClient,
        isDraft,
        attachmentNames: helpers.getFileNames(attachment || [])
      }
    ])
    return tasksApi.commentTask(data).then(
      comment => {
        takePendingCommentBack([comment])
        commit(NEW_TASK_COMMENT_END, { comment, taskId })
        return comment
      },
      err => {
        takePendingCommentBack()
        reloadAfterFailure(context, [taskId])
        throw err
      }
    )
  },

  commentTaskWithPreview(
    { commit, dispatch },
    {
      taskId,
      taskStatusId,
      attachment,
      checklist,
      comment,
      forms,
      revision,
      links,
      forClient,
      isDraft
    }
  ) {
    const data = {
      taskId,
      taskStatusId,
      comment,
      attachment,
      checklist,
      links,
      forClient,
      isDraft
    }
    const [mainForm, ...extraForms] = forms
    const publication = { isCancelled: false, request: null }
    const uploadFile = (previewId, form) => {
      // Deleted while Zou created the entry of the file.
      if (publication.isCancelled) throw new Error('Publication cancelled')
      const { request, promise } = tasksApi.uploadPreview(previewId, form)
      publication.request = request
      request.on('progress', e => {
        commit(SET_UPLOAD_PROGRESS, {
          previewId,
          percent: e.percent,
          name: form.get('file').name
        })
        helpers.setCommentUploadProgress(commit, {
          commentId: newComment.id,
          forms,
          form,
          event: e
        })
      })
      return promise.catch(err => {
        throw helpers.nameUploadFailure(err, form)
      })
    }
    commit(ADD_PREVIEW_START)
    let newComment
    let mainPreview
    locks[taskId] = true
    return (
      tasksApi
        .commentTask(data)
        // Create the comment entry.
        .then(comment => {
          newComment = comment
          publications.set(comment.id, publication)
          commit(SET_COMMENT_UPLOAD_PROGRESS, {
            commentId: comment.id,
            percent: 0
          })
          const previewData = {
            taskId,
            commentId: newComment.id,
            revision
          }
          return tasksApi.addPreview(previewData)
        })
        // Create the main preview entry.
        .then(preview => {
          mainPreview = preview
          return uploadFile(preview.id, mainForm)
        })
        .then(preview => {
          commit(ADD_PREVIEW_END, {
            preview,
            taskId,
            commentId: newComment.id,
            comment: newComment
          })
          // Zou may still build its files: the status goes to the store the
          // thumbnails read before any of them shows the preview.
          dispatch('registerPreviewFileStatuses', [preview])
          // Create the remaining previews if there are some.
          if (extraForms.length > 0) {
            const addPreview = form => {
              return tasksApi
                .addExtraPreview(preview.id, taskId, newComment.id)
                .then(extraPreview => uploadFile(extraPreview.id, form))
                .then(preview => {
                  commit(ADD_PREVIEW_END, {
                    preview,
                    taskId,
                    commentId: newComment.id,
                    comment: newComment
                  })
                  dispatch('registerPreviewFileStatuses', [preview])
                  return preview
                })
            }
            // run promises in sequence
            return extraForms.reduce(
              (accumulatorPromise, form) =>
                accumulatorPromise.then(() => addPreview(form)),
              Promise.resolve()
            )
          } else {
            return preview
          }
        })
        .then(preview => {
          commit(NEW_TASK_COMMENT_END, { comment: newComment, taskId })
          commit(CLEAR_UPLOAD_PROGRESS, helpers.getFileNames(forms))
          return { newComment, preview }
        })
        .catch(async err => {
          commit(ADD_PREVIEW_ERROR)
          const removeComment = () =>
            commit(REMOVE_FAILED_COMMENT, {
              taskId,
              commentId: newComment.id,
              previewId: mainPreview?.id
            })
          const cancel = () => {
            removeComment()
            commit(CLEAR_UPLOAD_PROGRESS, helpers.getFileNames(forms))
            err.isPublicationCancelled = true
          }
          if (publication.isCancelled) {
            cancel()
          } else if (newComment && helpers.hasFailedForGood(err)) {
            // Zou keeps the comment, its status change and its notifications,
            // while the comment box keeps everything to publish again.
            await tasksApi
              .deleteTaskComment(taskId, newComment.id)
              .then(removeComment, deletionErr => {
                // Deleted meanwhile, but Zou has not announced it yet.
                if (isNotFound(err) && isNotFound(deletionErr)) {
                  cancel()
                } else {
                  errors.logRequestFailure(deletionErr)
                }
              })
          }
          throw err
        })
        .finally(() => {
          locks[taskId] = false
          publications.delete(newComment?.id)
          commit(CLEAR_COMMENT_UPLOAD_PROGRESS, newComment?.id)
        })
    )
  },

  addCommentExtraPreview(
    { commit, dispatch, getters },
    { taskId, commentId, previewId, forms }
  ) {
    // A retry starts the bars of its files from zero.
    commit(CLEAR_UPLOAD_PROGRESS, helpers.getFileNames(forms))
    commit(SET_COMMENT_UPLOAD_PROGRESS, { commentId, percent: 0 })
    const addPreview = form => {
      return tasksApi
        .addExtraPreview(previewId, taskId, commentId)
        .then(preview => {
          const { request, promise } = tasksApi.uploadPreview(preview.id, form)
          request.on('progress', e => {
            commit(SET_UPLOAD_PROGRESS, {
              previewId: preview.id,
              percent: e.percent,
              name: form.get('file').name
            })
            helpers.setCommentUploadProgress(commit, {
              commentId,
              forms,
              form,
              event: e
            })
          })
          return promise.catch(async err => {
            // Left without its file, the preview shows as processing for good.
            // Zou deletes it on its own when it refuses the file (400). Zou
            // 1.1.7 and older keep the preview of a picture they cannot read.
            if (helpers.hasFailedForGood(err) && err.status !== 400) {
              await tasksApi
                .deletePreview(taskId, commentId, preview.id)
                .catch(errors.logRequestFailure)
            }
            throw helpers.nameUploadFailure(err, form)
          })
        })
        .then(preview => {
          const comment = getters.getTaskComment(taskId, commentId)
          commit(ADD_PREVIEW_END, {
            preview,
            taskId,
            commentId,
            comment
          })
          dispatch('registerPreviewFileStatuses', [preview])
          return preview
        })
    }
    // run promises in sequence
    return forms
      .reduce(
        (accumulatorPromise, form) =>
          accumulatorPromise.then(() => addPreview(form)),
        Promise.resolve()
      )
      .then(preview => {
        commit(CLEAR_UPLOAD_PROGRESS, helpers.getFileNames(forms))
        return preview
      })
      .finally(() => commit(CLEAR_COMMENT_UPLOAD_PROGRESS, commentId))
  },

  deleteTaskPreview({ commit }, { taskId, commentId, previewId }) {
    return tasksApi.deletePreview(taskId, commentId, previewId).then(() => {
      commit(DELETE_PREVIEW_END, { taskId, previewId })
      return previewId
    })
  },

  setPreview(
    { commit, dispatch, state },
    { taskId, entityId, previewId, frame }
  ) {
    const taskMap = state.taskMap
    return tasksApi.setPreview(entityId, previewId, frame).then(entity => {
      // Zou may still build the files of the new main preview.
      dispatch('registerPreviewFileStatuses', [
        { id: previewId, status: entity?.preview_file_status }
      ])
      const task = taskMap.get(taskId)
      if (task && task.entity_preview_file_id === previewId) {
        commit(SET_PREVIEW, { taskId, entityId, previewId, taskMap })
      } else {
        // Trick needed to trigger reactivity when only the preview frame is
        // modified and not the preview itself.
        commit(SET_PREVIEW, { taskId, entityId, previewId: '', taskMap })
        setTimeout(() => {
          commit(SET_PREVIEW, { taskId, entityId, previewId, taskMap })
          return Promise.resolve()
        }, 0)
      }
    })
  },

  setLastTaskPreview({ commit, dispatch, state }, taskId) {
    const taskMap = state.taskMap
    return tasksApi.setLastTaskPreviewAsEntityThumbnail(taskId).then(entity => {
      if (!entity) return
      dispatch('registerPreviewFileStatuses', [
        { id: entity.preview_file_id, status: entity.preview_file_status }
      ])
      commit(SET_PREVIEW, {
        taskId,
        entityId: entity.id,
        previewId: entity.preview_file_id,
        taskMap
      })
    })
  },

  setTasksMainPreview({ commit, dispatch, state }, taskIds) {
    if (taskIds.length === 0) return Promise.resolve()
    const taskMap = state.taskMap
    return tasksApi.setTasksMainPreview(taskIds).then(entities => {
      dispatch(
        'registerPreviewFileStatuses',
        entities.map(entity => ({
          id: entity.preview_file_id,
          status: entity.preview_file_status
        }))
      )
      // The route returns a flat entity list; match each back to its task
      // through the entity id. Tasks without a preview are skipped server-side.
      const entityMap = new Map(entities.map(entity => [entity.id, entity]))
      taskIds.forEach(taskId => {
        const entity = entityMap.get(taskMap.get(taskId)?.entity?.id)
        if (entity) {
          commit(SET_PREVIEW, {
            taskId,
            entityId: entity.id,
            previewId: entity.preview_file_id,
            taskMap
          })
        }
      })
    })
  },

  updatePreviewAnnotation(
    { commit },
    { taskId, preview, additions, deletions, updates }
  ) {
    return tasksApi
      .updatePreviewAnnotation(preview, additions, updates, deletions)
      .then(updatedPreview => {
        commit(UPDATE_PREVIEW_ANNOTATION, {
          taskId,
          preview,
          annotations: updatedPreview.annotations
        })
        return preview
      })
      .catch(err => {
        // The preview was deleted meanwhile: drop the strokes, a retry could
        // never succeed.
        if (err?.response?.status === 404) return
        Sentry.captureException(err, {
          tags: { feature: 'annotations' },
          extra: {
            previewId: preview?.id,
            taskId,
            additionsCount: additions?.length || 0,
            updatesCount: updates?.length || 0,
            deletionsCount: deletions?.length || 0,
            status: err?.response?.status
          }
        })
        throw err
      })
  },

  // Single entry point for pushing a preview's annotations into the store.
  // `extraPreviews` carries store copies that mirror the main preview
  // (playlist revision copies) and must receive the same annotations.
  updatePreviewAnnotations(
    { commit },
    { preview, annotations, extraPreviews = [] }
  ) {
    commit(UPDATE_PREVIEW_ANNOTATION, {
      taskId: preview.task_id,
      preview,
      annotations
    })
    extraPreviews.forEach(({ taskId, preview: extraPreview }) => {
      commit(UPDATE_PREVIEW_ANNOTATION, {
        taskId,
        preview: extraPreview,
        annotations
      })
    })
  },

  refreshPreview({ commit }, { taskId, previewId }) {
    return tasksApi.getPreviewFile(previewId).then(preview => {
      commit(UPDATE_PREVIEW_ANNOTATION, {
        taskId,
        preview,
        annotations: preview.annotations
      })
      // The trim of an extra preview lives in its data: another user may
      // have moved its handles.
      const data = preview.data || {}
      commit(UPDATE_PREVIEW_TRIM, {
        preview: { id: preview.id, task_id: taskId },
        trim: {
          handle_in: data.handle_in ?? null,
          handle_out: data.handle_out ?? null
        }
      })
      return preview
    })
  },

  // In/out handles of an extra preview of a revision. The main preview
  // keeps using the trim of its shot.
  updatePreviewTrim({ commit }, { preview, trim }) {
    const previousTrim = Object.fromEntries(
      Object.keys(trim).map(key => [key, preview[key] ?? null])
    )
    commit(UPDATE_PREVIEW_TRIM, { preview, trim })
    return tasksApi.updatePreviewTrim(preview.id, trim).catch(err => {
      commit(UPDATE_PREVIEW_TRIM, { preview, trim: previousTrim })
      throw err
    })
  },

  assignSelectedTasks(context, { personId, taskIds }) {
    const { commit, state } = context
    const selectedTaskIds = taskIds || Array.from(state.selectedTasks.keys())
    const edits = editTasksAtOnce(context, selectedTaskIds, taskId =>
      commit(ASSIGN_TASKS, { taskIds: [taskId], personId })
    )
    return tasksApi.assignTasks(personId, selectedTaskIds).then(
      response => {
        const successfulTaskIds = response.map(task => task.id)
        const failedTaskIds = selectedTaskIds.filter(
          taskId => !successfulTaskIds.includes(taskId)
        )
        edits.keep(successfulTaskIds.filter(id => selectedTaskIds.includes(id)))
        edits.undo(failedTaskIds)
        if (failedTaskIds.length) {
          const error = new Error(
            `Failed to assign ${failedTaskIds.length} task(s). Task IDs: ${failedTaskIds.join(', ')}`
          )
          error.failedTaskIds = failedTaskIds
          error.successfulTaskIds = successfulTaskIds
          // Zou answers a refused assignment, a task out of the departments of
          // a supervisor or deleted meanwhile, with the tasks it assigned only.
          errors.markRequestFailure(error)
          throw error
        }
      },
      err => {
        if (!err.failedTaskIds) {
          edits.undo()
          reloadAfterFailure(context, selectedTaskIds)
        }
        throw err
      }
    )
  },

  unassignSelectedTasks(context, { taskIds } = {}) {
    const { commit, state } = context
    const selectedTaskIds = taskIds || Array.from(state.selectedTasks.keys())
    const edits = editTasksAtOnce(context, selectedTaskIds, taskId =>
      commit(UNASSIGN_TASKS, { taskIds: [taskId] })
    )
    return tasksApi.unassignTasks(selectedTaskIds).then(
      clearedTaskIds => {
        // Zou answers with the tasks it cleared, and skips a refused one.
        const cleared = new Set(clearedTaskIds)
        edits.keep(selectedTaskIds.filter(taskId => cleared.has(taskId)))
        edits.undo(selectedTaskIds.filter(taskId => !cleared.has(taskId)))
      },
      err => {
        edits.undo()
        reloadAfterFailure(context, selectedTaskIds)
        throw err
      }
    )
  },

  unassignPersonFromTask({ dispatch }, { task, person }) {
    return dispatch('unassignPersonFromTasks', { tasks: [task], person })
  },

  unassignPersonFromTasks({ commit }, { tasks, person }) {
    if (tasks.length === 0) return Promise.resolve()
    return tasksApi
      .unassignPersonFromTasks(
        tasks.map(task => task.id),
        person.id
      )
      .then(clearedTaskIds => {
        // Zou answers with the tasks it cleared, and skips a refused one.
        const cleared = new Set(clearedTaskIds)
        tasks.forEach(task => {
          if (cleared.has(task.id)) {
            commit(UNASSIGN_TASK, { task, person })
          }
        })
        const failedTaskIds = tasks
          .map(task => task.id)
          .filter(taskId => !cleared.has(taskId))
        if (failedTaskIds.length) {
          const error = new Error(
            `Failed to unassign ${failedTaskIds.length} task(s). Task IDs: ${failedTaskIds.join(', ')}`
          )
          error.failedTaskIds = failedTaskIds
          errors.markRequestFailure(error)
          throw error
        }
      })
  },

  showAssignations({ commit }) {
    commit(SET_IS_SHOW_ASSIGNATIONS, true)
  },

  hideAssignations({ commit }) {
    commit(SET_IS_SHOW_ASSIGNATIONS, false)
  },

  showInfos({ commit }) {
    commit(SET_IS_SHOW_INFOS, true)
  },

  hideInfos({ commit }) {
    commit(SET_IS_SHOW_INFOS, false)
  },

  showInfosBreakdown({ commit }) {
    commit(SET_IS_SHOW_INFOS_BREAKDOWN, true)
  },

  hideInfosBreakdown({ commit }) {
    commit(SET_IS_SHOW_INFOS_BREAKDOWN, false)
  },

  setBigThumbnails({ commit }) {
    commit(SET_IS_BIG_THUMBNAILS, true)
  },

  setSmallThumbnails({ commit }) {
    commit(SET_IS_BIG_THUMBNAILS, false)
  },

  addSelectedTask({ commit }, task) {
    commit(ADD_SELECTED_TASK, task)
  },

  addSelectedTasks({ commit }, selection) {
    commit(ADD_SELECTED_TASKS, selection)
  },

  clearSelectedTasks({ commit }, selection) {
    commit(CLEAR_SELECTED_TASKS, selection)
  },

  removeSelectedTask({ commit }, task) {
    commit(REMOVE_SELECTED_TASK, task)
  },

  saveTaskSearch({ commit, rootGetters }, searchFilter) {
    const production = rootGetters.currentProduction
    return peopleApi
      .createFilter(
        'task',
        searchFilter,
        production.id,
        searchFilter.entity_type
      )
      .then(searchQuery => {
        commit(SAVE_TASK_SEARCH_END, { searchQuery, production })
        return searchQuery
      })
  },

  removeTaskSearch({ commit, rootGetters }, searchQuery) {
    const production = rootGetters.currentProduction
    return peopleApi.removeFilter(searchQuery).then(() => {
      commit(REMOVE_TASK_SEARCH_END, { searchQuery, production })
    })
  },

  ackComment({ commit, rootGetters }, comment) {
    const user = rootGetters.user
    commit(ACK_COMMENT, { comment, user })
    return tasksApi.ackComment(comment).catch(err => {
      // ACK_COMMENT toggles: re-committing restores the previous state.
      commit(ACK_COMMENT, { comment, user })
      throw err
    })
  },

  async replyToComment({ commit }, { comment, text, attachments }) {
    const reply = await tasksApi.replyToComment(comment, text, attachments)
    commit(ADD_REPLY_TO_COMMENT, { comment, reply })
    return reply
  },

  async deleteReply({ commit }, { comment, reply }) {
    await tasksApi.deleteReply(comment, reply)
    commit(REMOVE_REPLY_FROM_COMMENT, { comment, reply })
    return reply
  },

  pinComment({ commit }, comment) {
    commit(PIN_COMMENT, comment)
    return tasksApi.pinComment(comment).catch(err => {
      // PIN_COMMENT toggles: re-committing restores the previous state.
      commit(PIN_COMMENT, comment)
      throw err
    })
  },

  toggleCommentForClient({ commit }, comment) {
    const next = !comment.for_client
    return tasksApi.updateCommentForClient(comment.id, next).then(updated => {
      commit(UPDATE_COMMENT_REPLIES, updated)
      return updated
    })
  },

  toggleCommentDraft({ commit }, comment) {
    const next = !comment.is_draft
    return tasksApi.updateCommentDraft(comment.id, next).then(updated => {
      commit(UPDATE_COMMENT_REPLIES, updated)
      return updated
    })
  },

  refreshComment({ commit }, { commentId }) {
    return tasksApi.getTaskComment({ id: commentId }).then(comment => {
      commit(UPDATE_COMMENT_REPLIES, comment)
      return comment
    })
  },

  updateRevisionPreviewPosition({ commit }, payload) {
    if (payload.newIndex < payload.previousIndex) payload.newIndex++
    commit(UPDATE_REVISION_PREVIEW_POSITION, payload)
    return tasksApi.updateRevisionPreviewPosition(
      payload.previewId,
      payload.newIndex
    )
  },

  getPersonsTasksDates() {
    return tasksApi.getPersonsTasksDates()
  }
}

const mutations = {
  [LOAD_TASK_END](state, task) {
    // A row of the task list (reloadTasks) has neither project nor entity
    // to name the task after: the held one keeps its names.
    if (!task.entity_type) {
      const heldTask = state.taskMap.get(task.id)
      if (heldTask) Object.assign(heldTask, task)
      return
    }
    Object.assign(task, {
      project_name: task.project.name,
      entity_type_name: task.entity_type.name
    })
    // The links to the task page read the episode id, or fall back on the
    // episode the user browsed last. Zou nests the episode of a shot or a
    // sequence; the task lists take an edit's parent and an asset's source (a
    // shot made from a scene has that scene for source).
    const isAsset = !['Edit', 'Episode', 'Sequence', 'Shot'].includes(
      task.entity_type.name
    )
    if (task.episode) {
      task.episode_id = task.episode.id
    } else if (task.entity_type.name === 'Edit' && task.entity.parent_id) {
      task.episode_id = task.entity.parent_id
    } else if (isAsset && task.entity.source_id) {
      task.episode_id = task.entity.source_id
    }
    if (task.entity_type.name === 'Shot') {
      if (task.episode) {
        task.entity_name = `${task.episode.name} / ${task.sequence.name} / ${task.entity.name}`
      } else {
        task.entity_name = `${task.sequence.name} / ${task.entity.name}`
      }
    } else if (task.entity_type.name === 'Episode') {
      task.entity_name = `${task.entity.name}`
    } else if (['Sequence', 'Edit'].includes(task.entity_type_name)) {
      if (task.episode) {
        task.entity_name = `${task.episode.name} / ${task.entity.name}`
      } else {
        task.entity_name = `${task.entity.name}`
      }
    } else {
      task.entity_name = `${task.entity_type.name} / ${task.entity.name}`
    }
    if (!state.taskMap.get(task.id)) {
      state.taskMap.set(task.id, task)
    } else {
      Object.assign(state.taskMap.get(task.id), task)
    }
  },

  [LOAD_TASK_ENTITY_PREVIEW_FILES_START](state, { entityId }) {
    state.taskEntityPreviewsEntityId = entityId
    state.taskEntityPreviews = {}
  },

  [LOAD_TASK_ENTITY_PREVIEW_FILES_END](state, previewFiles) {
    state.taskEntityPreviews = previewFiles
  },

  [LOAD_TASK_COMMENTS_START](state, { taskId }) {
    state.entityPreviewsTaskId = taskId
  },

  [LOAD_TASK_COMMENTS_END](state, { taskId, comments }) {
    comments.forEach(comment => {
      helpers.enrichCommentAuthors(comment)
      setRenderKey(comment)
    })
    // Zou lists a comment once saved: those shown meanwhile stay until their
    // answer (see showCommentsAtOnce).
    const pendingComments = (state.taskComments[taskId] || []).filter(
      ({ isPending }) => isPending
    )
    state.taskComments[taskId] = sortComments([...pendingComments, ...comments])
    state.taskPreviews[taskId] = comments.reduce((previews, comment) => {
      if (comment.previews && comment.previews.length > 0) {
        const preview = comment.previews[0]
        preview.previews = sortRevisionPreviewFiles(
          comment.previews.map(p => {
            const prev = {
              id: p.id,
              annotations: p.annotations,
              extension: p.extension,
              width: p.width,
              height: p.height,
              task_id: p.task_id,
              status: p.status,
              revision: p.revision,
              position: p.position,
              duration: p.duration,
              original_name: p.original_name,
              validation_status: p.validation_status,
              handle_in: p.handle_in ?? null,
              handle_out: p.handle_out ?? null
            }
            return prev
          })
        )
        previews.push(preview)
        return previews
      } else {
        return previews
      }
    }, [])
  },

  [LOAD_TASK_STATUSES_END](state, taskStatuses) {
    state.taskStatuses = sortByName(taskStatuses)
  },

  [LOAD_TASK_SUBSCRIBE_END](state, { taskId, subscribed }) {
    const task = state.taskMap.get(taskId)
    task.is_subscribed = subscribed
  },

  [NEW_TASK_COMMENT_END](state, { comment, taskId = undefined }) {
    const task = state.taskMap.get(taskId)
    if (comment.task_status === undefined) {
      comment.task_status = helpers.getTaskStatus(comment.task_status_id)
    }

    helpers.enrichCommentAuthors(comment)
    setRenderKey(comment)

    if (!taskId) {
      taskId = comment.object_id
    }
    if (!state.taskComments[taskId]) state.taskComments[taskId] = []
    const commentIndex = state.taskComments[taskId].findIndex(
      ({ id }) => id === comment.id
    )
    if (commentIndex < 0) {
      state.taskComments[taskId].unshift(comment)
    } else {
      state.taskComments[taskId].splice(commentIndex, 1, comment)
    }
    state.taskComments[taskId] = sortComments(state.taskComments[taskId])

    if (task && isLatestTaskComment(task, comment)) {
      Object.assign(task, {
        task_status_id: comment.task_status_id,
        last_comment: comment,
        last_comment_date: comment.created_at || task.last_comment_date
      })
    }
  },

  [DELETE_TASK_END](state, task) {
    state.taskComments[task.id] = undefined
    state.taskPreviews[task.id] = undefined
    state.taskMap.delete(task.id)
    // A selected task leaves its empty cell selected in its place. Any other
    // deletion, a colleague's included, must not plant a selection: the next
    // task creation would recreate the deleted task from it.
    if (state.selectedTasks.delete(task.id)) {
      const validationKey = `${task.entity_id}-${task.task_type_id}`
      state.selectedValidations.set(validationKey, {
        entity: { id: task.entity_id },
        column: { id: task.task_type_id }
      })
      state.nbSelectedTasks = state.selectedTasks.size
      state.nbSelectedValidations = state.selectedValidations.size
    }
  },

  [DELETE_COMMENT_END](
    state,
    { taskId, commentId, taskStatusMap, todoStatus }
  ) {
    const task = state.taskMap.get(taskId)
    let comments = state.taskComments[taskId]
    const oldCommentIndex = comments.findIndex(c => c.id === commentId)
    const oldComment = comments.find(c => c.id === commentId)
    const pinnedCount = comments.filter(c => c.pinned).length

    comments = comments.filter(c => c.id !== commentId)
    state.taskComments[taskId] = comments
    if (oldComment) {
      helpers.removeRevisionsOfFiles(state, taskId, oldComment.previews)
    }

    if (oldCommentIndex === pinnedCount) {
      let newStatus = todoStatus
      if (comments.length > 0) {
        let newStatusId = comments[0].task_status_id
        if (pinnedCount < comments.length) {
          newStatusId = comments[pinnedCount].task_status_id
        }
        newStatus = taskStatusMap.get(newStatusId)
      }

      if (task) {
        Object.assign(task, {
          task_status_id: newStatus.id,
          task_status_priority: newStatus.priority
        })
      }
    }
  },

  [EDIT_COMMENT_END](state, { taskId, comment }) {
    const oldComment = state.taskComments[taskId]?.find(
      c => c.id === comment.id
    )
    if (!oldComment) return
    Object.assign(oldComment, {
      text: comment.text,
      task_status_id: comment.task_status_id,
      task_status: taskStatusStore.cache.taskStatusMap.get(
        comment.task_status_id
      ),
      checklist: comment.checklist || [],
      links: comment.links
    })
  },

  [MOVE_COMMENT_END](state, { sourceTaskId, targetTaskId, comment }) {
    const sourceComments = state.taskComments[sourceTaskId]
    if (sourceComments) {
      state.taskComments[sourceTaskId] = sourceComments.filter(
        c => c.id !== comment.id
      )
    }
    if (state.taskComments[targetTaskId]) {
      const enriched = {
        ...comment,
        person: personStore.cache.personMap.get(comment.person_id),
        task_status: taskStatusStore.cache.taskStatusMap.get(
          comment.task_status_id
        )
      }
      state.taskComments[targetTaskId] = sortComments([
        ...state.taskComments[targetTaskId].filter(c => c.id !== comment.id),
        enriched
      ])
    }
  },

  [ADD_PREVIEW_START](state) {
    state.isSavingCommentPreview = true
  },

  [ADD_PREVIEW_ERROR](state) {
    state.isSavingCommentPreview = false
  },

  [ADD_PREVIEW_END](state, { preview, taskId, commentId, comment }) {
    state.isSavingCommentPreview = false
    const newPreview = {
      id: preview.id,
      feedback: false,
      revision: preview.revision,
      status: preview.status,
      position: preview.position,
      original_name: preview.original_name,
      extension: preview.extension,
      duration: preview.duration,
      task_id: taskId
    }

    if (state.taskPreviews[taskId]) {
      const existingPreview = state.taskPreviews[taskId].find(
        p => p.revision === preview.revision
      )

      if (existingPreview?.previews.length > 0) {
        const existingSubPreview = existingPreview.previews.find(
          p => p.id === newPreview.id
        )
        if (!existingSubPreview) {
          existingPreview.previews.push(newPreview)
        }
        // A deletion the socket missed left the entry: this is the first file
        // of the revision for its comment.
        if (comment && !comment.previews?.length) {
          comment.previews = [{ ...newPreview }]
        }
      } else if (comment) {
        // The entry the trash emptied names a file gone, as its old comment
        // does: it must not stand for the new one.
        newPreview.previews = [{ ...newPreview }]
        state.taskPreviews[taskId] = [newPreview].concat(
          state.taskPreviews[taskId].filter(p => p !== existingPreview)
        )

        comment.preview = newPreview
        comment.previews = [newPreview]
      }
    }
  },

  // The comment events may have stored the comment of a failed publication,
  // and its main preview may be listed already.
  [REMOVE_FAILED_COMMENT](state, { taskId, commentId, previewId }) {
    // The task panel renders the list it read once: another list would leave
    // it without the comments posted next.
    if (state.taskComments[taskId]?.some(({ id }) => id === commentId)) {
      state.taskComments[taskId] = state.taskComments[taskId].filter(
        ({ id }) => id !== commentId
      )
    }
    helpers.removeRevisionsOfFiles(state, taskId, [{ id: previewId }])
  },

  // Out of the very array: the task panel and the task page render the
  // list they read once.
  [REMOVE_PENDING_COMMENT](state, { taskId, commentId }) {
    const comments = state.taskComments[taskId] || []
    const index = comments.findIndex(({ id }) => id === commentId)
    if (index > -1) comments.splice(index, 1)
  },

  [DELETE_PREVIEW_END](state, { taskId, previewId }) {
    state.taskPreviews[taskId].forEach(p => {
      const index = p.previews.findIndex(
        subPreview => subPreview.id === previewId
      )
      if (index >= 0) {
        p.previews.splice(index, 1)
      }
    })
  },

  // The player works on copies of the comment previews (see
  // LOAD_TASK_COMMENTS_END), so both sides must be updated.
  [UPDATE_PREVIEW_VALIDATION_STATUS](state, { previewFile, status }) {
    const taskId = previewFile.task_id
    const subPreviews = [
      ...(state.taskComments[taskId] || []).flatMap(c => c.previews || []),
      ...(state.taskPreviews[taskId] || []).flatMap(p => p.previews || [])
    ]
    subPreviews
      .filter(p => p.id === previewFile.id)
      .forEach(p => (p.validation_status = status))
  },

  // The same preview file shows in the comments and in the revision
  // previews of its task, and the player may hold yet another copy.
  [UPDATE_PREVIEW_TRIM](state, { preview, trim }) {
    const taskId = preview.task_id
    const subPreviews = [
      preview,
      ...(state.taskComments[taskId] || []).flatMap(c => c.previews || []),
      ...(state.taskPreviews[taskId] || []).flatMap(p => p.previews || [])
    ]
    subPreviews
      .filter(p => p.id === preview.id)
      .forEach(p => Object.assign(p, trim))
  },

  [UPDATE_PREVIEW_ANNOTATION](state, { taskId, preview, annotations }) {
    if (annotations) {
      preview.annotations = annotations
    }
    if (state.taskPreviews[taskId]) {
      state.taskPreviews[taskId].forEach(p => {
        p.previews.forEach(subPreview => {
          if (subPreview.id === preview.id) {
            if (annotations) {
              subPreview.annotations = annotations
            }
            // An older answer must not undo a status announced since.
            subPreview.status = latestPreviewFileStatus(
              subPreview.status,
              preview.status
            )
          }
        })
        if (p.id === preview.id) {
          if (annotations) {
            p.annotations = annotations
          }
          p.status = latestPreviewFileStatus(p.status, preview.status)
        }
      })
    }
  },

  [CHANGE_PREVIEW_END](state, { preview, comment }) {
    const taskId = comment.object_id

    const newPreview = {
      id: preview.id,
      feedback: false,
      revision: preview.revision,
      position: preview.position,
      original_name: preview.original_name,
      extension: preview.extension,
      duration: preview.duration
    }
    state.taskPreviews[taskId].shift()
    state.taskPreviews[taskId] = [newPreview].concat(state.taskPreviews[taskId])
  },

  [ADD_SELECTED_TASK](state, validationInfo) {
    if (validationInfo.id) {
      const task = validationInfo
      state.selectedTasks.set(task.id, task)
      state.nbSelectedTasks = state.selectedTasks.size
    } else if (validationInfo.task) {
      state.selectedTasks.set(validationInfo.task.id, validationInfo.task)
      state.nbSelectedTasks = state.selectedTasks.size
    } else {
      const taskTypeId = validationInfo.column.id
      const entityId = validationInfo.entity.id
      const validationKey = `${entityId}-${taskTypeId}`
      state.selectedValidations.set(validationKey, validationInfo)
      state.nbSelectedValidations = state.selectedValidations.size
    }
  },

  [ADD_SELECTED_TASKS](state, selection) {
    const tmpSelectedTasks = new Map(state.selectedTasks)
    const tmpSelectedValidations = new Map(state.selectedValidations)
    let isValidationChanged = false
    selection.forEach(validationInfo => {
      if (validationInfo.task) {
        tmpSelectedTasks.set(validationInfo.task.id, validationInfo.task)
      } else {
        const taskTypeId = validationInfo.column.id
        const entityId = validationInfo.entity.id
        const validationKey = `${entityId}-${taskTypeId}`
        tmpSelectedValidations.set(validationKey, validationInfo)
        isValidationChanged = true
      }
    })
    state.selectedTasks = tmpSelectedTasks
    state.nbSelectedTasks = state.selectedTasks.size
    if (isValidationChanged) {
      state.selectedValidations = tmpSelectedValidations
      state.nbSelectedValidations = state.selectedValidations.size
    }
  },

  [REMOVE_SELECTED_TASK](state, validationInfo) {
    if (validationInfo.task) {
      const task = validationInfo.task
      state.selectedTasks.delete(task.id)
      state.nbSelectedTasks = state.selectedTasks.size
      // A created task stays selected as an empty cell until the creation of
      // every type ends (createSelectedTasks).
      state.selectedValidations.delete(`${task.entity_id}-${task.task_type_id}`)
      state.nbSelectedValidations = state.selectedValidations.size
    } else {
      const taskTypeId = validationInfo.column.id
      const entityId = validationInfo.entity.id
      const validationKey = `${entityId}-${taskTypeId}`
      state.selectedValidations.delete(validationKey)
      state.nbSelectedValidations = state.selectedValidations.size
    }
  },

  [CLEAR_SELECTED_TASKS](state) {
    if (state.nbSelectedTasks > 0) {
      state.selectedTasks = new Map()
      state.nbSelectedTasks = 0
    }
    if (state.nbSelectedValidations > 0) {
      state.selectedValidations = new Map()
      state.nbSelectedValidations = 0
    }
  },

  [CREATE_TASKS_END](state, { tasks }) {
    tasks.forEach(task => {
      state.taskMap.set(task.id, task)
    })
  },

  [NEW_TASK_END](state, { task }) {
    state.taskMap.set(task.id, task)
  },

  [EDIT_TASK_END](state, { task }) {
    const currentTask = state.taskMap.get(task.id)
    if (currentTask) {
      Object.assign(state.taskMap.get(task.id), {
        task_status_id: task.task_status_id,
        task_status_short_name: taskStatusStore.cache.taskStatusMap.get(
          task.task_status_id
        ).short_name,
        priority: task.priority,
        estimation: task.estimation,
        difficulty: task.difficulty,
        duration: task.duration,
        real_start_date: task.real_start_date,
        end_date: task.end_date,
        due_date: task.due_date,
        real_end_date: task.end_date,
        last_comment_date: task.last_comment_date,
        retake_count: task.retake_count
      })
    }
  },

  [UPDATE_TASK](state, { task, nbAssetsReady, taskStatusId }) {
    if (nbAssetsReady !== undefined) task.nb_assets_ready = nbAssetsReady
    if (taskStatusId) task.task_status_id = taskStatusId
  },

  [EDIT_TASK_DATES](state, { taskId, data }) {
    const task = state.taskMap.get(taskId)
    if (task) applyTaskEdit(task, data)
  },

  [ASSIGN_TASKS](state, { taskIds, personId }) {
    taskIds.forEach(taskId => {
      const task = state.taskMap.get(taskId)
      if (task && !task.assignees.find(assigneeId => assigneeId === personId)) {
        // A new array: the one replaced goes back as it was when Zou
        // refuses the assignment.
        task.assignees = [...task.assignees, personId]
      }
    })
  },

  // Without a person, as for the clearing of a selection, every assignee
  // goes.
  [UNASSIGN_TASKS](state, { taskIds, personId }) {
    taskIds.forEach(taskId => {
      const task = state.taskMap.get(taskId)
      if (task) {
        task.assignees = personId
          ? task.assignees.filter(assigneeId => assigneeId !== personId)
          : []
      }
    })
  },

  [UNASSIGN_TASK](state, { person, task }) {
    if (task) {
      task.assignees = task.assignees.filter(pId => pId !== person.id)
    }
  },

  // REGISTER_USER_TASKS registers the todo, done and to-check lists into the
  // map as the very objects those pages render, so sweeping it refreshes them
  // all, including the my-checks tasks held in component state.
  [SET_PREVIEW](state, { entityId, previewId }) {
    setTasksEntityPreview(state.taskMap, entityId, previewId)
  },

  // The players draw the copies LOAD_TASK_COMMENTS_END and ADD_PREVIEW_END
  // make of the comment previews: they follow the status Zou announces.
  [SET_PREVIEW_FILE_STATUS](state, { previewFileId, status }) {
    Object.values(state.taskPreviews)
      .flatMap(previews => previews || [])
      .flatMap(preview => [preview, ...(preview.previews || [])])
      .filter(preview => preview.id === previewFileId)
      .forEach(preview => {
        preview.status = latestPreviewFileStatus(preview.status, status)
      })
  },

  [SET_IS_BIG_THUMBNAILS](state, isBigThumbnails) {
    state.isBigThumbnails = isBigThumbnails
  },

  [SET_IS_SHOW_ASSIGNATIONS](state, isShowAssignations) {
    state.isShowAssignations = isShowAssignations
  },

  [SET_IS_SHOW_INFOS](state, isShowInfos) {
    state.isShowInfos = isShowInfos
  },

  [LOAD_PERSON_TASKS_END](state, { tasks }) {
    tasks.forEach(task => {
      if (task.last_comment?.person_id) {
        const person = helpers.getPerson(task.last_comment.person_id)
        task.last_comment.person = person
      }
      populateTask(task)
      state.taskMap.set(task.id, task)
    })
  },

  [REGISTER_USER_TASKS](state, { tasks }) {
    tasks.forEach(task => {
      if (task.last_comment?.person_id) {
        const person = helpers.getPerson(task.last_comment.person_id)
        task.last_comment.person = person
      }
      populateTask(task)
      state.taskMap.set(task.id, task)
    })
  },

  [PIN_COMMENT](state, comment) {
    comment.pinned = !comment.pinned
    state.taskComments[comment.object_id] = sortComments(
      state.taskComments[comment.object_id]
    )
  },

  [ACK_COMMENT](state, { comment, user }) {
    if (comment.acknowledgements.includes(user.id)) {
      comment.acknowledgements = comment.acknowledgements.filter(
        personId => personId !== user.id
      )
    } else {
      comment.acknowledgements.push(user.id)
    }
    state.taskComments[comment.object_id] = sortComments(
      state.taskComments[comment.object_id]
    )
  },

  [ADD_REPLY_TO_COMMENT](state, { comment, reply }) {
    if (!comment.replies) comment.replies = []
    if (!comment.replies.find(r => r.id === reply.id)) {
      reply.person = helpers.resolveAuthor(reply.person_id, reply.person)
      comment.replies.push(reply)
      comment.attachment_files = [
        ...(comment.attachment_files || []),
        ...(reply.attachment_files || [])
      ]
    }
  },

  [REMOVE_REPLY_FROM_COMMENT](state, { comment, reply }) {
    if (!comment.replies) comment.replies = []
    comment.replies = comment.replies.filter(r => r.id !== reply.id)
  },

  [REMOVE_TASK_COMMENT](state, { task, comment }) {
    if (!state.taskComments[task.id]) return
    state.taskComments[task.id] = state.taskComments[task.id].filter(
      c => c.id !== comment.id
    )
    helpers.removeRevisionsOfFiles(state, task.id, comment.previews)
  },

  [UPDATE_COMMENT_CHECKLIST](state, { comment, checklist }) {
    if (state.taskComments[comment.object_id]) {
      const localComment = state.taskComments[comment.object_id].find(
        c => c.id === comment.id
      )
      if (!localComment) return
      localComment.checklist = [...checklist]
    }
  },

  [UPDATE_COMMENT_REPLIES](state, comment) {
    if (state.taskComments[comment.object_id]) {
      const localComment = state.taskComments[comment.object_id].find(
        c => c.id === comment.id
      )
      if (!localComment) return
      // Raw replies only carry person_id, so the author has to be resolved
      // here too. Without it a reply arriving through the realtime event
      // renders with a broken avatar until the page is reloaded.
      helpers.enrichCommentAuthors(comment)
      localComment.replies = comment.replies
      localComment.for_client = comment.for_client
      if ('is_draft' in comment) localComment.is_draft = comment.is_draft
    }
  },

  BLANK_COMMENT_CONTENT(state, { taskId, commentId }) {
    if (!state.taskComments[taskId]) return
    const localComment = state.taskComments[taskId].find(
      c => c.id === commentId
    )
    if (!localComment) return
    localComment.text = ''
    localComment.attachment_files = []
    localComment.checklist = []
    localComment.replies = []
    localComment.for_client = false
  },

  [ADD_ATTACHMENT_TO_COMMENT](state, { comment, attachmentFiles }) {
    const oldComment = state.taskComments[comment.object_id]?.find(
      c => c.id === comment.id
    )
    if (!comment.attachment_files) {
      comment.attachment_files = []
    }
    if (!oldComment) return
    oldComment.attachment_files = (oldComment.attachment_files ?? []).concat(
      attachmentFiles
    )
  },

  [REMOVE_ATTACHMENT_FROM_COMMENT](state, { comment, attachment }) {
    const oldComment = state.taskComments[comment.object_id]?.find(
      c => c.id === comment.id
    )
    if (!oldComment) return
    oldComment.attachment_files = removeModelFromList(
      oldComment.attachment_files,
      attachment
    )
  },

  [CLEAR_ASSETS](state) {
    state.taskMap = new Map()
  },

  [CLEAR_SHOTS](state) {
    state.taskMap = new Map()
  },

  [UPDATE_REVISION_PREVIEW_POSITION](
    state,
    { previousIndex, newIndex, revision, taskId }
  ) {
    const preview = state.taskPreviews[taskId].find(
      p => p.revision === revision
    )
    preview.previews = arrayMove(preview.previews, previousIndex, newIndex)
    preview.previews.forEach((preview, index) => {
      preview.position = index + 1
    })
  },

  [SET_UPLOAD_PROGRESS](state, { name, percent }) {
    state.uploadProgress[name] = percent
  },

  // Given file names, only theirs: the comment box and the extra preview
  // modal upload at the same time.
  [CLEAR_UPLOAD_PROGRESS](state, names) {
    if (names) {
      names.forEach(name => delete state.uploadProgress[name])
    } else {
      state.uploadProgress = {}
    }
  },

  [SET_COMMENT_UPLOAD_PROGRESS](state, { commentId, percent }) {
    state.commentUploadProgress[commentId] = percent
  },

  [CLEAR_COMMENT_UPLOAD_PROGRESS](state, commentId) {
    delete state.commentUploadProgress[commentId]
  },

  // A file up meanwhile, or a comment deleted, keeps what the store holds.
  [SET_COMMENT_PREVIEW_REVISION](
    state,
    { taskId, commentId, previewId, revision }
  ) {
    const preview = state.taskComments[taskId]
      ?.find(({ id }) => id === commentId)
      ?.previews.find(({ id }) => id === previewId)
    if (preview && preview.revision === undefined) {
      preview.revision = revision
    }
  },

  [ADD_ANNOTATION](state, { annotations, annotation }) {
    annotations.push(annotation)
    annotations.sort((a, b) => {
      return a.time < b.time
    })
  },

  [UPDATE_ANNOTATION](state, { annotation, data }) {
    Object.assign(annotation, data)
  },

  [SET_TASK_EXTRA_DATA](state, { task, data }) {
    // Linked entity metadata lands in entity_data: task.data holds the
    // task's own metadata and must not be shadowed by the entity's.
    task.entity_data = data
  },

  [RESET_ALL](state) {
    Object.assign(state, { ...initialState })
  }
}

export default {
  state,
  getters,
  actions,
  mutations,
  cache
}
