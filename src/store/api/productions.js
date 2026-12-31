import client from '@/store/api/client'

// The studio items a production uses, and what it takes to name it.
const PRODUCTION_LINK_FIELDS = [
  'id',
  'name',
  'has_avatar',
  'updated_at',
  'project_status_name',
  'asset_types',
  'preview_background_files',
  'status_automations',
  'task_statuses',
  'task_types'
]

const toBoolean = value => value === true || value === 'true'

export default {
  getProductions() {
    return client.pget('/api/data/projects/all')
  },

  getProduction(productionId) {
    return client.getModel('projects', productionId)
  },

  // The listing holds the open productions of the user's teams, all of them
  // for an admin: unlike a read, it answers another with none rather than a
  // refusal.
  getListedProduction(productionId) {
    return client
      .pget(`/api/data/projects?id=${productionId}`)
      .then(([production]) => production)
  },

  // Every production for an admin, closed ones included.
  getProductionLinks() {
    const fields = PRODUCTION_LINK_FIELDS.join(',')
    return client.pget(`/api/data/projects?relations=true&fields=${fields}`)
  },

  getProductionStatus() {
    return client.pget('/api/data/project-status')
  },

  getProductionStats() {
    return client.pget('/api/data/tasks/open-tasks/stats')
  },

  newProduction(production) {
    return client.ppost('/api/data/projects/', production)
  },

  // HTTP PUT, but Zou preserves any field absent from the payload — so
  // callers can send a full or partial payload and only the fields they
  // explicitly provide are forwarded.
  updateProduction(production) {
    const BOOLEAN_FIELDS = [
      'is_clients_isolated',
      'is_frame_in_numbering',
      'is_preview_download_allowed',
      'is_set_preview_automated',
      'is_publish_default_for_artists',
      'is_single_preview_per_revision'
    ]
    const { id, ...data } = production
    BOOLEAN_FIELDS.forEach(field => {
      if (data[field] !== undefined) {
        data[field] = toBoolean(data[field])
      }
    })
    return client.pput(`/api/data/projects/${id}`, data)
  },

  postAvatar(productionId, formData) {
    return client.ppost(
      `/api/pictures/thumbnails/projects/${productionId}`,
      formData
    )
  },

  deleteProduction(production) {
    return client.pdel(`/api/data/projects/${production.id}?force=true`)
  },

  addPersonToTeam(productionId, personId) {
    const data = { person_id: personId }
    return client.ppost(`/api/data/projects/${productionId}/team`, data)
  },

  getTeam(productionId) {
    return client.pget(`/api/data/projects/${productionId}/team`)
  },

  updateTeamMemberRole(productionId, personId, role) {
    const data = { role }
    const path = `/api/data/projects/${productionId}/team/${personId}`
    return client.pput(path, data)
  },

  removePersonFromTeam(productionId, personId) {
    return client.pdel(`/api/data/projects/${productionId}/team/${personId}`)
  },

  addAssetTypeToProduction(productionId, assetTypeId) {
    const data = { asset_type_id: assetTypeId }
    const path = `/api/data/projects/${productionId}/settings/asset-types`
    return client.ppost(path, data)
  },

  removeAssetTypeFromProduction(productionId, assetTypeId) {
    const path = `/api/data/projects/${productionId}/settings/asset-types/${assetTypeId}`
    return client.pdel(path)
  },

  setAssetTypeWorkflow(productionId, assetTypeId, taskTypeIds) {
    const path = `/api/data/projects/${productionId}/settings/asset-types/${assetTypeId}/task-types`
    return client.pput(path, { task_type_ids: taskTypeIds })
  },

  setTaskTypeTaskStatuses(productionId, taskTypeId, taskStatusIds) {
    const path = `/api/data/projects/${productionId}/settings/task-types/${taskTypeId}/task-statuses`
    return client.pput(path, { task_status_ids: taskStatusIds })
  },

  addBackgroundToProduction(productionId, backgroundId) {
    const data = { preview_background_file_id: backgroundId }
    return client.ppost(
      `/api/data/projects/${productionId}/settings/preview-background-files`,
      data
    )
  },

  removeBackgroundFromProduction(productionId, backgroundId) {
    return client.pdel(
      `/api/data/projects/${productionId}/settings/preview-background-files/${backgroundId}`
    )
  },

  setDefaultBackgroundToProduction(productionId, backgroundId) {
    return client.pput(`/api/data/projects/${productionId}`, {
      default_preview_background_file_id: backgroundId
    })
  },

  addTaskTypeToProduction(productionId, taskTypeId, priority, bitrates = {}) {
    const data = { task_type_id: taskTypeId, priority, ...bitrates }
    const path = `/api/data/projects/${productionId}/settings/task-types`
    return client.ppost(path, data)
  },

  setTaskTypeClientVisibility(productionId, taskTypeId, isClientVisible) {
    const data = {
      task_type_id: taskTypeId,
      is_client_visible: isClientVisible
    }
    const path = `/api/data/projects/${productionId}/settings/task-types`
    return client.ppost(path, data)
  },

  addSettingsToProduction(
    productionId,
    {
      taskTypes = [],
      taskStatusIds = [],
      assetTypeIds = [],
      replaceTaskTypes = false
    } = {}
  ) {
    const data = {
      task_types: taskTypes.map(({ taskTypeId, priority = null }) => ({
        task_type_id: taskTypeId,
        priority
      })),
      task_status_ids: taskStatusIds,
      asset_type_ids: assetTypeIds,
      replace_task_types: replaceTaskTypes
    }
    const path = `/api/data/projects/${productionId}/settings/batch`
    return client.ppost(path, data)
  },

  removeTaskTypeFromProduction(productionId, taskTypeId) {
    const path = `/api/data/projects/${productionId}/settings/task-types/${taskTypeId}`
    return client.pdel(path)
  },

  addTaskStatusToProduction(productionId, taskStatusId) {
    const data = { task_status_id: taskStatusId }
    const path = `/api/data/projects/${productionId}/settings/task-status`
    return client.ppost(path, data)
  },

  setTaskStatusClientAllowed(productionId, taskStatusId, isClientAllowed) {
    const data = { is_client_allowed: isClientAllowed }
    const path = `/api/data/projects/${productionId}/settings/task-status/${taskStatusId}`
    return client.pput(path, data)
  },

  removeTaskStatusFromProduction(productionId, taskStatusId) {
    const path = `/api/data/projects/${productionId}/settings/task-status/${taskStatusId}`
    return client.pdel(path)
  },

  addStatusAutomationToProduction(productionId, statusAutomationId) {
    const data = { status_automation_id: statusAutomationId }
    const path = `/api/data/projects/${productionId}/settings/status-automations`
    return client.ppost(path, data)
  },

  removeStatusAutomationFromProduction(productionId, statusAutomationId) {
    const path = `/api/data/projects/${productionId}/settings/status-automations/${statusAutomationId}`
    return client.pdel(path)
  },

  addMetadataDescriptor(productionId, descriptor) {
    const data = {
      name: descriptor.name,
      data_type: descriptor.data_type,
      choices: descriptor.values,
      for_client: toBoolean(descriptor.for_client),
      entity_type: descriptor.entity_type,
      departments: descriptor.departments
    }
    if (descriptor.task_type_id) {
      data.task_type_id = descriptor.task_type_id
    }
    return client.ppost(
      `/api/data/projects/${productionId}/metadata-descriptors`,
      data
    )
  },

  // The columns of the production that the role of the user on it shows.
  getMetadataDescriptors(productionId) {
    return client.pget(
      `/api/data/projects/${productionId}/metadata-descriptors`
    )
  },

  getMetadataDescriptor(productionId, descriptorId) {
    return client.pget(
      `/api/data/projects/${productionId}/metadata-descriptors/${descriptorId}`
    )
  },

  updateMetadataDescriptor(productionId, descriptor) {
    const data = {
      id: descriptor.id,
      name: descriptor.name,
      data_type: descriptor.data_type,
      choices: descriptor.values,
      for_client: toBoolean(descriptor.for_client),
      entity_type: descriptor.entity_type,
      departments: descriptor.departments
    }
    return client.pput(
      `/api/data/projects/${productionId}/metadata-descriptors/${descriptor.id}`,
      data
    )
  },

  deleteMetadataDescriptor(productionId, descriptorId) {
    return client.pdel(
      `/api/data/projects/${productionId}/metadata-descriptors/${descriptorId}`
    )
  },

  reorderMetadataDescriptors(productionId, entityType, descriptorIds) {
    const data = {
      entity_type: entityType,
      descriptor_ids: descriptorIds
    }
    return client.ppost(
      `/api/data/projects/${productionId}/metadata-descriptors/reorder`,
      data
    )
  },

  addMetadataDescriptorToAllProjects(descriptor) {
    const data = {
      name: descriptor.name,
      data_type: descriptor.data_type,
      choices: descriptor.values,
      for_client: toBoolean(descriptor.for_client),
      entity_type: descriptor.entity_type,
      departments: descriptor.departments
    }
    return client.ppost('/api/data/metadata-descriptors/all-projects', data)
  },

  updateMetadataDescriptorOnAllProjects(fieldName, descriptor) {
    const data = {
      name: descriptor.name,
      data_type: descriptor.data_type,
      choices: descriptor.values,
      for_client: toBoolean(descriptor.for_client),
      entity_type: descriptor.entity_type,
      departments: descriptor.departments
    }
    return client.pput(
      `/api/data/metadata-descriptors/all-projects/${fieldName}`,
      data
    )
  },

  deleteMetadataDescriptorOnAllProjects(fieldName, entityType) {
    return client.pdel(
      `/api/data/metadata-descriptors/all-projects/${fieldName}?entity_type=${entityType}`
    )
  },

  reorderMetadataDescriptorsOnAllProjects(entityType, fieldOrder) {
    return client.ppost(
      '/api/actions/metadata-descriptors/all-projects/reorder',
      {
        entity_type: entityType,
        field_order: fieldOrder
      }
    )
  },

  getPreviewAccount(productionId) {
    return client.pget(`/api/data/projects/${productionId}/preview-account`)
  },

  createPreviewAccount(productionId) {
    return client.ppost(`/api/data/projects/${productionId}/preview-account`)
  },

  setPreviewAccountOpen(productionId, isOpen) {
    return client.pput(`/api/data/projects/${productionId}/preview-account`, {
      is_open: isOpen
    })
  },

  deletePreviewAccount(productionId) {
    return client.pdel(`/api/data/projects/${productionId}/preview-account`)
  }
}
