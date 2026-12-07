import client from '@/store/api/client'

// The compact listing gives one link per row; rebuild the map of entity ids
// to castings. An older Zou answers the map itself.
function getCastingListing(path) {
  return client.pgetNdjson(path).then(links => {
    if (!Array.isArray(links)) return links
    const castings = {}
    links.forEach(({ entity_id, ...link }) => {
      link.name = link.asset_name
      ;(castings[entity_id] ||= []).push(link)
    })
    return castings
  })
}

export default {
  getProductionEpisodesCasting(productionId) {
    const path = `/api/data/projects/${productionId}/episodes/casting`
    return getCastingListing(path)
  },

  getSequenceCasting(productionId, sequenceId, episodeId) {
    let path = `/api/data/projects/${productionId}/sequences/${sequenceId}/casting`
    if (episodeId && episodeId !== 'all') {
      path = `/api/data/projects/${productionId}/episodes/${episodeId}/sequences/all/casting`
    }
    return getCastingListing(path)
  },

  getAssetTypeCasting(productionId, assetTypeId) {
    const path = `/api/data/projects/${productionId}/asset-types/${assetTypeId}/casting`
    return getCastingListing(path)
  },

  updateCastings(productionId, castings) {
    const path = `/api/data/projects/${productionId}/entities/casting`
    return client.pput(path, castings)
  },

  castAsset(productionId, assetId, data) {
    const path = `/api/data/projects/${productionId}/entities/casting/assets/${assetId}`
    return client.pput(path, data)
  },

  postCastingCsv(production, formData) {
    const path = `/api/import/csv/projects/${production.id}/casting`
    return client.ppost(path, formData)
  },

  getAssetCastIn(asset) {
    return client.pget(`/api/data/assets/${asset.id}/cast-in`)
  },

  getEpisodeCasting(episode) {
    const path = `/api/data/projects/${episode.project_id}/entities/${episode.id}/casting`
    return client.pget(path)
  },

  getShotCasting(shot) {
    const path = `/api/data/projects/${shot.project_id}/entities/${shot.id}/casting`
    return client.pget(path)
  },

  getAssetCasting(asset) {
    const projectId = asset.project_id || asset.production_id
    const path = `/api/data/projects/${projectId}/entities/${asset.id}/casting`
    return client.pget(path)
  }
}
