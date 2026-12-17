import client from '@/store/api/client'

import { buildQueryString } from '../../lib/query'

export default {
  getTask(taskId) {
    return client.pget(`/api/data/tasks/${taskId}/full`)
  },

  getTasks(filters) {
    const path = '/api/data/tasks'
    return client.pget(buildQueryString(path, filters))
  },

  // A page carries the total of the matching tasks: one row is enough.
  countTasks(filters) {
    const path = '/api/data/tasks'
    return client
      .pget(buildQueryString(path, { ...filters, page: 1, limit: 1 }))
      .then(result => result.total)
  },

  // Zou sets the assigner at creation too: only a task with assignees was
  // assigned. An assignment updates the task, which moves it to the first
  // page.
  hasTaskAssignedBy(personId) {
    const path = '/api/data/tasks'
    const filters = {
      assigner_id: personId,
      relations: true,
      page: 1,
      limit: 50
    }
    return client
      .pget(buildQueryString(path, filters))
      .then(({ data }) => data.some(task => task.assignees?.length > 0))
  },

  getOpenTasks(filters) {
    const path = '/api/data/tasks/open-tasks'
    return client.pget(buildQueryString(path, filters))
  },

  getOpenTasksBurndown(filters) {
    const path = '/api/data/tasks/open-tasks/burndown'
    return client.pget(buildQueryString(path, filters))
  },

  updateTask(taskId, data) {
    return client.pput(`/api/data/tasks/${taskId}`, data)
  },

  subscribeToTask(taskId) {
    return client.ppost(`/api/actions/user/tasks/${taskId}/subscribe`, {})
  },

  unsubscribeFromTask(taskId) {
    return client.pdel(`/api/actions/user/tasks/${taskId}/unsubscribe`)
  },

  subscribeToTasks(taskIds) {
    return client.ppost('/api/actions/user/tasks/subscribe', {
      task_ids: taskIds
    })
  },

  unsubscribeFromTasks(taskIds) {
    return client.ppost('/api/actions/user/tasks/unsubscribe', {
      task_ids: taskIds
    })
  },

  getTaskComments(taskId) {
    return client.pget(`/api/data/tasks/${taskId}/comments`)
  },

  commentTask(data) {
    let commentData = {
      task_status_id: data.taskStatusId,
      comment: data.comment,
      checklist: data.checklist || [],
      links: data.links,
      for_client: data.forClient || false,
      is_draft: data.isDraft || false
    }
    if (data.attachment?.length) {
      commentData = new FormData()
      data.attachment.forEach((attachment, index) => {
        commentData.append(`file-${index}`, attachment.get('file'))
      })
      commentData.set('task_status_id', data.taskStatusId)
      commentData.set('comment', data.comment)
      commentData.set('checklist', JSON.stringify(data.checklist || []))
      commentData.set('for_client', data.forClient ? 'true' : 'false')
      commentData.set('is_draft', data.isDraft ? 'true' : 'false')
    }
    const path = `/api/actions/tasks/${data.taskId}/comment`
    return commentData instanceof FormData
      ? client.ppostFile(path, commentData).promise
      : client.ppost(path, commentData)
  },

  updateCommentForClient(commentId, forClient) {
    return client.pput(`/api/data/comments/${commentId}`, {
      for_client: forClient
    })
  },

  updateCommentDraft(commentId, isDraft) {
    return client.pput(`/api/data/comments/${commentId}`, {
      is_draft: isDraft
    })
  },

  addAttachmentToComment(comment, files) {
    const attachments = new FormData()
    const taskId = comment.object_id
    files.forEach((attachment, index) => {
      attachments.append(`file-${index}`, attachment.get('file'))
    })
    return client.ppostFile(
      `/api/actions/tasks/${taskId}/comments/${comment.id}/add-attachment`,
      attachments
    ).promise
  },

  deleteAttachment(comment, attachment) {
    return client.pdel(
      `/api/data/tasks/${comment.object_id}/comments/${comment.id}/attachments/${attachment.id}`
    )
  },

  commentTasks(projectId, comments) {
    return client.ppost(
      `/api/actions/projects/${projectId}/tasks/comment-many`,
      comments
    )
  },

  copyLastClientComments(projectId, taskIds, prefix) {
    return client.ppost(
      `/api/actions/projects/${projectId}/tasks/copy-client-comments`,
      { task_ids: taskIds, prefix }
    )
  },

  getTaskComment(data) {
    return client.pget(`/api/data/comments/${data.id}?relations=true`)
  },

  editTaskComment(comment) {
    const data = {
      text: comment.text,
      task_status_id: comment.task_status_id,
      checklist: comment.checklist,
      links: comment.links
    }
    return client.pput(`/api/data/comments/${comment.id}`, data)
  },

  deleteTaskComment(taskId, commentId) {
    return client.pdel(`/api/data/tasks/${taskId}/comments/${commentId}`)
  },

  moveCommentToTask(taskId, commentId, targetTaskId) {
    return client.ppost(
      `/api/actions/tasks/${taskId}/comments/${commentId}/move`,
      { target_task_id: targetTaskId }
    )
  },

  createTasks(data) {
    const taskTypeId = data.task_type_id
    const type = data.type
    const projectId = data.project_id
    const entityIds = data.entityIds
    const url = ['episodes', 'sequences'].includes(type)
      ? `/api/actions/projects/${projectId}/task-types/${taskTypeId}/create-tasks/${type.slice(0, -1)}`
      : `/api/actions/projects/${projectId}/task-types/${taskTypeId}/${type}/create-tasks`
    return client.ppost(url, entityIds)
  },

  createTask(data) {
    const entityId = data.entity_id
    const taskTypeId = data.task_type_id
    const type = data.type
    const projectId = data.project_id
    const url = ['episodes', 'sequences'].includes(type)
      ? `/api/actions/projects/${projectId}/task-types/${taskTypeId}/create-tasks/${type.slice(0, -1)}`
      : `/api/actions/projects/${projectId}/task-types/${taskTypeId}/${type}/create-tasks?id=${entityId}`
    return client.ppost(url, {})
  },

  createEntityTasks(entityId, taskTypeIds) {
    return client.ppost(`/api/data/entities/${entityId}/tasks`, {
      task_type_ids: taskTypeIds
    })
  },

  deleteAllTasks(projectId, taskTypeId, taskIds) {
    // No list deletes every task of the type across the production. An empty
    // list deletes nothing.
    if (!taskIds) {
      return client.pdel(
        `/api/actions/projects/${projectId}/task-types/${taskTypeId}/delete-tasks`
      )
    }
    if (taskIds.length === 0) return Promise.resolve()
    return client.ppost(
      `/api/actions/projects/${projectId}/delete-tasks`,
      taskIds
    )
  },

  addPreview(data) {
    const taskId = data.taskId
    const commentId = data.commentId
    const revision = data.revision
    return client.ppost(
      `/api/actions/tasks/${taskId}/comments/${commentId}/add-preview`,
      { revision }
    )
  },

  addExtraPreview(previewId, taskId, commentId) {
    return client.ppost(
      `/api/actions/tasks/${taskId}/comments/${commentId}/preview-files/${previewId}`,
      {}
    )
  },

  deletePreview(taskId, commentId, previewId) {
    return client.pdel(
      `/api/actions/tasks/${taskId}/comments/${commentId}/preview-files/${previewId}`
    )
  },

  setPreview(entityId, previewId, frame) {
    const data = frame !== undefined ? { frame_number: frame } : {}
    return client.pput(
      `/api/actions/preview-files/${previewId}/set-main-preview`,
      data
    )
  },

  setLastTaskPreviewAsEntityThumbnail(taskId) {
    return client.pput(`/api/actions/tasks/${taskId}/set-main-preview`, {})
  },

  setTasksMainPreview(taskIds) {
    return client.pput('/api/actions/tasks/set-main-preview', {
      task_ids: taskIds
    })
  },

  uploadPreview(previewId, formData) {
    return client.ppostFile(
      `/api/pictures/preview-files/${previewId}`,
      formData
    )
  },

  updatePreviewAnnotation(preview, additions, updates, deletions) {
    return client.pput(
      `/api/actions/preview-files/${preview.id}/update-annotations`,
      { additions, updates, deletions }
    )
  },

  getPreviewFile(previewId) {
    return client.pget(`/api/data/preview-files/${previewId}`)
  },

  assignTasks(personId, selectedTaskIds) {
    return client.pput(`/api/actions/persons/${personId}/assign`, {
      task_ids: selectedTaskIds
    })
  },

  unassignTasks(selectedTaskIds) {
    return client.pput('/api/actions/tasks/clear-assignation', {
      task_ids: selectedTaskIds
    })
  },

  setTasksPriority(taskIds, priority) {
    return client.pput('/api/actions/tasks/set-priority', {
      task_ids: taskIds,
      priority
    })
  },

  unassignPersonFromTasks(taskIds, personId) {
    return client.pput('/api/actions/tasks/clear-assignation', {
      task_ids: taskIds,
      person_id: personId
    })
  },

  pinComment(comment) {
    const data = {
      pinned: comment.pinned
    }
    return client.pput(`/api/data/comments/${comment.id}`, data)
  },

  ackComment(comment) {
    const path = `/api/data/tasks/${comment.object_id}/comments/${comment.id}/ack`
    return client.ppost(path, {})
  },

  replyToComment(comment, text, attachments) {
    let replyData = { text }
    if (attachments?.length) {
      replyData = new FormData()
      attachments.forEach((attachment, index) => {
        replyData.append(`file-${index}`, attachment.get('file'))
      })
      replyData.set('text', text)
    }
    const path = `/api/data/tasks/${comment.object_id}/comments/${comment.id}/reply`
    return replyData instanceof FormData
      ? client.ppostFile(path, replyData).promise
      : client.ppost(path, replyData)
  },

  deleteReply(comment, reply) {
    const path = `/api/data/tasks/${comment.object_id}/comments/${comment.id}/reply/${reply.id}`
    return client.pdel(path)
  },

  // Only the sent keys change, null clears a handle.
  updatePreviewTrim(previewId, trim) {
    const path = `/api/actions/preview-files/${previewId}/update-trim`
    return client.pput(path, trim)
  },

  updateRevisionPreviewPosition(previewId, position) {
    const path = `/api/actions/preview-files/${previewId}/update-position`
    return client.pput(path, { position: position + 1 })
  },

  getPersonsTasksDates() {
    return client.pget('/api/data/persons/task-dates')
  }
}
