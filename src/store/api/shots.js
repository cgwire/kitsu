import client from '@/store/api/client'
import { sanitizeIntegerLight } from '@/composables/format'

export default {
  getShot(shotId) {
    return client.getModel('shots', shotId)
  },

  // /data/shots lists every shot: the generic entity listing paginates, and a
  // page carries the total.
  countShots() {
    return client
      .pget('/api/data/entity-types?name=Shot')
      .then(([shotType]) => {
        if (!shotType) return 0
        return client
          .pget(
            `/api/data/entities?entity_type_id=${shotType.id}&page=1&limit=1`
          )
          .then(result => result.total)
      })
  },

  getShots(production, episode) {
    let path = '/api/data/shots/with-tasks'
    if (production) path += `?project_id=${production.id}`
    if (episode) path += `&episode_id=${episode.id}`
    return client.pgetNdjson(path)
  },

  getSequence(sequenceId) {
    return client.getModel('sequences', sequenceId)
  },

  getSequences(production, episode) {
    let path = `/api/data/projects/${production.id}/sequences`
    if (episode) path = `/api/data/episodes/${episode.id}/sequences`
    return client.pget(path)
  },

  getSequencesWithTasks(production, episode) {
    let path = `/api/data/sequences/with-tasks?project_id=${production.id}`
    if (episode) path += `&episode_id=${episode.id}`
    return client.pget(path)
  },

  getEpisode(episodeId) {
    return client.getModel('episodes', episodeId)
  },

  getEpisodes(production) {
    const path = `/api/data/projects/${production.id}/episodes`
    return client.pget(path)
  },

  getEpisodesWithTasks(production) {
    const path = `/api/data/episodes/with-tasks?project_id=${production.id}`
    return client.pget(path)
  },

  newShot(shot) {
    const data = {
      name: shot.name,
      description: shot.description,
      sequence_id: shot.sequence_id
    }
    return client.ppost(`/api/data/projects/${shot.project_id}/shots`, data)
  },

  newSequence(sequence) {
    const data = {
      name: sequence.name,
      episode_id: sequence.episode_id,
      description: sequence.description,
      data: sequence.data
    }
    const path = `/api/data/projects/${sequence.project_id}/sequences`
    return client.ppost(path, data)
  },

  newEpisode(episode) {
    const data = {
      name: episode.name,
      description: episode.description || '',
      status: episode.status || 'running',
      data: episode.data || {}
    }
    const path = `/api/data/projects/${episode.project_id}/episodes`
    return client.ppost(path, data)
  },

  updateShot(shot) {
    const data = {
      name: shot.name,
      parent_id: shot.sequence_id,
      description: shot.description,
      data: shot.data
    }
    if (shot.is_casting_standby !== undefined) {
      data.is_casting_standby = Boolean(shot.is_casting_standby)
    }
    if (shot.nb_frames !== undefined) {
      if (shot.nb_frames !== null) {
        data.nb_frames = parseInt(shot.nb_frames)
      } else {
        data.nb_frames = null
      }
    }
    if (
      shot.frameOut !== undefined ||
      shot.frameIn !== undefined ||
      shot.fps !== undefined ||
      shot.resolution !== undefined ||
      shot.max_retakes !== undefined
    ) {
      Object.assign(data.data, {
        // Store an empty frame as null (not ''), and a filled one as an int,
        // so shots stay homogeneous for consumers expecting a number.
        frame_in:
          shot.frameIn !== undefined
            ? sanitizeIntegerLight(shot.frameIn)
            : undefined,
        frame_out:
          shot.frameOut !== undefined
            ? sanitizeIntegerLight(shot.frameOut)
            : undefined,
        fps: shot.fps,
        resolution: shot.resolution,
        max_retakes: parseInt(shot.max_retakes)
      })
    }
    const path = `/api/data/entities/${shot.id}`
    return client.pput(path, data)
  },

  updateSequence(sequence) {
    const data = {
      name: sequence.name,
      description: sequence.description,
      data: sequence.data
    }
    return client.pput(`/api/data/entities/${sequence.id}`, data)
  },

  updateEpisode(episode) {
    const data = {
      name: episode.name,
      description: episode.description,
      status: episode.status,
      data: episode.data
    }
    if (episode.is_casting_standby !== undefined) {
      data.is_casting_standby = Boolean(episode.is_casting_standby)
    }
    return client.pput(`/api/data/entities/${episode.id}`, data)
  },

  deleteShot(shot) {
    if (shot.canceled) {
      return client.pdel(`/api/data/shots/${shot.id}?force=true`)
    } else {
      return client.pdel(`/api/data/shots/${shot.id}`)
    }
  },

  deleteSequence(sequence) {
    return client.pdel(`/api/data/sequences/${sequence.id}?force=true`)
  },

  deleteEpisode(episode) {
    return client.pdel(`/api/data/episodes/${episode.id}?force=true`)
  },

  restoreShot(shot) {
    const data = { canceled: false }
    return client.pput(`/api/data/entities/${shot.id}`, data)
  },

  postCsv(production, formData, toUpdate) {
    let path = `/api/import/csv/projects/${production.id}/shots`
    if (toUpdate) path += '?update=true'
    return client.ppost(path, formData)
  },

  postSequencesCsv(production, formData, toUpdate) {
    let path = `/api/import/csv/projects/${production.id}/sequences`
    if (toUpdate) path += '?update=true'
    return client.ppost(path, formData)
  },

  postEpisodesCsv(production, formData, toUpdate) {
    let path = `/api/import/csv/projects/${production.id}/episodes`
    if (toUpdate) path += '?update=true'
    return client.ppost(path, formData)
  },

  postEdl(production, edl_file, namingConvention, matchCase, episode) {
    const formData = new FormData()
    formData.append('file', edl_file)
    formData.append('naming_convention', namingConvention)
    formData.append('match_case', matchCase)
    let path = `/api/import/otio/projects/${production.id}`
    if (episode) path += `/episodes/${episode.id}`
    return client.ppost(path, formData)
  },

  getEpisodeStats(productionId) {
    return client.pget(`/api/data/projects/${productionId}/episodes/stats`)
  },

  getEpisodeRetakeStats(productionId) {
    const path = `/api/data/projects/${productionId}/episodes/retake-stats`
    return client.pget(path)
  },

  loadShotHistory(shotId) {
    return client.pget(`/api/data/shots/${shotId}/versions`)
  },

  getQuotas(productionId, taskTypeId, personId, detailLevel, computeMode) {
    if (personId) {
      return client.pget(
        `/api/data/projects/${productionId}/quotas/persons/` +
          `${personId}?detail=${detailLevel}&count_mode=${computeMode}`
      )
    } else {
      return client.pget(
        `/api/data/projects/${productionId}/quotas/` +
          `${taskTypeId}?detail=${detailLevel}&count_mode=${computeMode}`
      )
    }
  },

  getPersonQuotas(productionId, personId, computeMode) {
    return client.pget(
      `/api/data/projects/${productionId}/quotas/persons/` +
        `${personId}?count_mode=${computeMode}`
    )
  },

  setNbFramesFromTaskTypePreviews(taskTypeId, productionId, episodeId) {
    let path =
      `/api/actions/projects/${productionId}/task-types/` +
      `${taskTypeId}/set-shot-nb-frames`
    if (episodeId) path += `?episode_id=${episodeId}`
    return client.ppost(path)
  }
}
