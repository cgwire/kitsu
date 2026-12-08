import client from '@/store/api/client'

export default {
  getPlaylists(production, episode, taskTypeId, sortBy, page, forEntity) {
    let path = `/api/data/projects/${production.id}`
    if (episode) {
      path += `/episodes/${episode.id}/playlists?sort_by=${sortBy}&page=${page}`
    } else {
      path += `/playlists?sort_by=${sortBy}&page=${page}`
    }
    if (taskTypeId?.length) {
      path += `&task_type_id=${taskTypeId}`
    }
    if (forEntity) {
      path += `&for_entity=${forEntity}`
    }
    return client.pget(path)
  },

  getPlaylist(production, playlist) {
    const path = `/api/data/projects/${production.id}/playlists/${playlist.id}`
    return client.pget(path)
  },

  getEntityPreviewFiles(entity) {
    const path = `/api/data/playlists/entities/${entity.id}/preview-files`
    return client.pget(path)
  },

  addEntitiesToPlaylist(playlist, entityIds) {
    // Send (entity, preview) couples. No preview_file_id: the server resolves
    // each entity's latest preview for the playlist task type.
    return client.ppost(`/api/actions/playlists/${playlist.id}/add-entities`, {
      entities: entityIds.map(entityId => ({ entity_id: entityId }))
    })
  },

  getPreviewFile(previewFileId) {
    return client.pget(`/api/data/preview-files/${previewFileId}`)
  },

  getRunningPreviewFiles(limit, lastPreviewFileId = null) {
    let path = `/api/data/playlists/preview-files/running?limit=${limit}`
    if (lastPreviewFileId) {
      path += `&cursor_preview_file_id=${lastPreviewFileId}`
    }
    return client.pget(path)
  },

  markPreviewFileAsBroken(previewFileId) {
    return client.pput(`/api/data/preview-files/${previewFileId}`, {
      status: 'broken'
    })
  },

  updatePreviewFileValidationStatus(previewFile, status) {
    return client.pput(`/api/data/preview-files/${previewFile.id}`, {
      validation_status: status
    })
  },

  newPlaylist(playlist) {
    const data = {
      name: playlist.name,
      project_id: playlist.production_id,
      episode_id: playlist.episode_id,
      for_client: playlist.for_client,
      for_entity: playlist.for_entity,
      is_for_all: playlist.is_for_all,
      task_type_id: playlist.task_type_id
    }
    return client.ppost('/api/data/playlists/', data)
  },

  updatePlaylist(playlist) {
    const data = {}
    if (playlist.name) data.name = playlist.name
    if (playlist.for_client !== undefined) {
      data.for_client = playlist.for_client
    }
    // Zou serves an entry whose preview is gone without preview_file_id, and
    // drops the saved entries that lack the key.
    if (playlist.shots)
      data.shots = playlist.shots.map(shot => ({
        entity_id: shot.entity_id,
        preview_file_id: shot.preview_file_id ?? null
      }))
    if (playlist.for_entity) data.for_entity = playlist.for_entity
    data.task_type_id = playlist.task_type_id || null
    return client.pput(`/api/data/playlists/${playlist.id}`, data)
  },

  deletePlaylist(playlist) {
    return client.pdel(`/api/data/playlists/${playlist.id}`)
  },

  deleteBuildJob(job) {
    const path = `/api/data/playlists/${job.playlist_id}/jobs/${job.id}`
    return client.pdel(path)
  },

  runPlaylistBuild(playlist, full = false) {
    let path = `/api/data/playlists/${playlist.id}/build/mp4`
    if (full) path += '?full=true'
    return client.pget(path)
  },

  // The temporary playlists are heavy reads: on a large selection Zou may
  // need minutes, so they wait as long as a write.
  loadTempPlaylist(production, taskIds, sort) {
    let path = `/api/data/projects/${production.id}/playlists/temp`
    if (sort) path += '?sort=true'
    return client.ppost(path, { task_ids: taskIds })
  },

  // one entry per entity, on the task holding its current preview
  loadTempPlaylistFromEntities(production, entityIds, sort) {
    let path = `/api/data/projects/${production.id}/playlists/temp`
    if (sort) path += '?sort=true'
    return client.ppost(path, { entity_ids: entityIds })
  },

  notifyClients(playlist, studioId, departmentId) {
    const data = { studio_id: studioId, department_id: departmentId }
    return client.ppost(
      `/api/data/playlists/${playlist.id}/notify-clients`,
      data
    )
  },

  getShareLinks(playlistId) {
    return client.pget(`/api/data/playlists/${playlistId}/share`)
  },

  createShareLink(playlistId, data) {
    return client.ppost(`/api/data/playlists/${playlistId}/share`, data)
  },

  revokeShareLink(playlistId, token) {
    return client.pdel(`/api/data/playlists/${playlistId}/share/${token}`)
  },

  sendShareInvitations(playlistId, token, data) {
    return client.ppost(
      `/api/data/playlists/${playlistId}/share/${token}/invite`,
      data
    )
  },

  postSharedPlaylistGuest(shareToken, data) {
    return client.ppost(`/api/shared/playlists/${shareToken}/guest`, data)
  },

  loadSharedPlaylist(shareToken) {
    return client.pget(`/api/shared/playlists/${shareToken}`)
  },

  loadSharedPlaylistContext(shareToken) {
    return client.pget(`/api/shared/playlists/${shareToken}/context`)
  },

  saveSharedPlaylistAnnotations(shareToken, data) {
    return client.pput(`/api/shared/playlists/${shareToken}/annotations`, data)
  },

  loadSharedPlaylistComments(shareToken) {
    return client.pget(`/api/shared/playlists/${shareToken}/comments`)
  },

  postSharedPlaylistComment(shareToken, data) {
    return client.ppost(`/api/shared/playlists/${shareToken}/comments`, data)
  },

  editSharedPlaylistComment(shareToken, commentId, data) {
    return client.pput(
      `/api/shared/playlists/${shareToken}/comments/${commentId}`,
      data
    )
  },

  deleteSharedPlaylistComment(shareToken, commentId, guestId) {
    return client.pdel(
      `/api/shared/playlists/${shareToken}/comments/${commentId}?guest_id=${guestId}`
    )
  },

  postSharedPlaylistCommentAttachments(shareToken, commentId, formData) {
    return client.ppostFile(
      `/api/shared/playlists/${shareToken}/comments/${commentId}/attachments`,
      formData
    ).promise
  },

  deleteSharedPlaylistCommentAttachment(
    shareToken,
    commentId,
    attachmentId,
    guestId
  ) {
    return client.pdel(
      `/api/shared/playlists/${shareToken}/comments/${commentId}/attachments/${attachmentId}?guest_id=${guestId}`
    )
  }
}
