/*
 * Shared logic of the entity pages (assets, shots, sequences, episodes,
 * edits): search field and URL query, department filter and display
 * settings, task creation and deletion, metadata descriptors, thumbnails.
 * Composition API counterpart of the former entities and search mixins.
 *
 * The page passes the template refs of its list, its search field and its
 * thumbnails modal, plus `reset`, its own reload of the entities.
 */
import moment from 'moment'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { getEntityName, useCellSave } from '@/composables/cellSave'
import csv, { getTaskCsvHeaders } from '@/lib/csv'
import {
  getExportDescriptors,
  isBuiltInDescriptorNameError,
  isTakenDescriptorNameError
} from '@/lib/descriptors'
import func from '@/lib/func'
import preferences from '@/lib/preferences'
import stringHelpers from '@/lib/string'

export const GENERIC_IMPORT_COLUMNS = [
  'Metadata column name (text value)',
  'Task type name (task status name value)',
  'Task type name + comment (text value)',
  'Task type name + assignations (full names or emails, separated by commas)',
  'Task type name + priority (0 normal, 1 high, 2 very high, 3 emergency)'
]

// The columns the export writes under a translated label, by the name Zou
// reads, with the key of their label: the import gives these labels their
// name back, so a file exported in the language of the user imports as is.
const CSV_LABEL_KEYS = {
  asset: {
    Type: 'assets.fields.type',
    Name: 'assets.fields.name',
    Description: 'assets.fields.description',
    'Ready for': 'assets.fields.ready_for',
    Resolution: 'shots.fields.resolution'
  },
  edit: {
    Name: 'edits.fields.name',
    Description: 'edits.fields.description'
  },
  episode: {
    Name: 'episodes.fields.name',
    Description: 'episodes.fields.description',
    Status: 'main.status'
  },
  sequence: {
    Name: 'sequences.fields.name',
    Description: 'sequences.fields.description'
  },
  shot: {
    Sequence: 'shots.fields.sequence',
    Name: 'shots.fields.name',
    Description: 'shots.fields.description',
    Frames: 'main.frames',
    'Frame In': 'main.frame_in',
    'Frame Out': 'main.frame_out',
    FPS: 'main.fps',
    Resolution: 'shots.fields.resolution'
  }
}

// The pages whose CSV export and import share their columns: the name, the
// description, the metadata, and the tasks of an entity. In a TV show, an
// edit or a sequence hangs under an episode, and the export of the All
// pseudo-episode is named after the label of its list. Zou refuses a
// sequence of a TV show without its episode.
//
// `valueColumns` follow the description: the export writes the label of a
// value in the language of the user, and the import gives the label its
// value back, the only form Zou reads.
const ENTITY_CSV = {
  edit: { hasEpisode: true, allEpisodesKey: 'main.all_edits' },
  episode: {
    hasEpisode: false,
    valueColumns: {
      Status: {
        field: 'status',
        valueKeys: {
          canceled: 'episodes.status.canceled',
          complete: 'episodes.status.complete',
          running: 'episodes.status.running',
          standby: 'episodes.status.standby'
        }
      }
    }
  },
  sequence: { hasEpisode: true, isEpisodeRequired: true }
}

// Names Zou reads as built-in fields besides the ones of the preview, in a
// paper production too.
const ZOU_FIELD_ALIASES = {
  asset: ['Ready for'],
  shot: ['Frames', 'Nb Frames', 'In', 'Out']
}

const DISPLAY_SETTINGS = {
  bigThumbnails: false,
  contactSheetMode: false,
  fullTaskTypeNames: false,
  showAssignations: true,
  showInfos: true,
  showSectionStats: false
}

const MODALS = {
  isAddMetadataDisplayed: false,
  isAddThumbnailsDisplayed: false,
  isBuildFilterDisplayed: false,
  isCreateTasksDisplayed: false,
  isDeleteAllTasksDisplayed: false,
  isDeleteDisplayed: false,
  isDeleteMetadataDisplayed: false,
  isImportDisplayed: false,
  isImportRenderDisplayed: false,
  isNewDisplayed: false,
  isRestoreDisplayed: false
}

const LOADING = {
  addMetadata: false,
  addThumbnails: false,
  creatingAllTasks: false,
  creatingTasks: false,
  creatingTasksStay: false,
  del: false,
  deleteAllTasks: false,
  deleteMetadata: false,
  edit: false,
  importing: false,
  restore: false,
  stay: false
}

const ERRORS = {
  addMetadata: false,
  addThumbnails: false,
  builtInMetadataName: '',
  creatingTasks: false,
  del: false,
  deleteAllTasks: false,
  deleteMetadata: false,
  edit: false,
  editDeleted: false,
  // The column the import preview could not create: { name, error }
  importColumn: null,
  importing: false,
  importingError: null,
  restore: false,
  takenMetadataName: ''
}

/*
 * Options:
 * - type: 'asset' | 'edit' | 'episode' | 'sequence' | 'shot'
 * - pageName: the preference key prefix ('Shots')
 * - listRef, searchFieldRef, searchQueryListRef, addThumbnailsModalRef,
 *   importModalRef: template refs
 * - reset: () => void, reloads the entities of the page
 * - loadEntities: () => Promise, the plain load run after a CSV import
 * - dataMatchers: ref of the CSV columns identifying an entity (the pages
 *   of ENTITY_CSV get theirs)
 * - optionalColumns: ref of the other CSV columns (same)
 * - hasAssignationColumns: the CSV import takes the assignations and the
 *   priorities too (the pages of ENTITY_CSV do)
 * - canCancel: deleting an entity with tasks cancels it instead
 * - displaySettings, modals, loading, errors: extra keys of the page
 */
export const useEntityPage = ({
  type,
  pageName,
  listRef,
  searchFieldRef,
  searchQueryListRef,
  addThumbnailsModalRef = ref(null),
  importModalRef = ref(null),
  reset,
  loadEntities = () => Promise.resolve(),
  dataMatchers: pageDataMatchers = null,
  optionalColumns: pageOptionalColumns = null,
  hasAssignationColumns = false,
  canCancel = false,
  displaySettings: extraDisplaySettings = {},
  modals: extraModals = {},
  loading: extraLoading = {},
  errors: extraErrors = {}
}) => {
  const { t } = useI18n()
  const route = useRoute()
  const router = useRouter()
  const store = useStore()
  // A partial entry, as the ready for of an asset, takes its name from the
  // cache.
  const { cellSaveErrorText, saveCell } = useCellSave(entry =>
    getEntityName(store.getters[`${type}Map`]?.get(entry.id) || entry)
  )

  const entityTypeName = stringHelpers.capitalize(type)
  const TYPE = type.toUpperCase()
  const csvLabelKeys = CSV_LABEL_KEYS[type] || {}
  const entityCsv = ENTITY_CSV[type]

  // State
  // --------------------------------------------------------------------------

  const deleteAllTasksLockText = ref(null)
  const departmentFilter = ref([])
  const descriptorIdToDelete = ref(null)
  const descriptorToEdit = ref({})
  const displaySettings = ref({ ...DISPLAY_SETTINGS, ...extraDisplaySettings })
  const entityToDelete = ref(null)
  const entityToEdit = ref(null)
  const entityToRestore = ref(null)
  // The data of the import preview, when pasted: they come back to the
  // import modal from the preview, to be edited.
  const importPastedData = ref('')
  const keepTaskPanelOpen = ref(false)
  const parsedCSV = ref([])
  const selectedDepartment = ref('ALL')
  const taskTypeForTaskDeletion = ref(null)

  const errors = reactive({ ...ERRORS, ...extraErrors })
  const loading = reactive({ ...LOADING, ...extraLoading })
  const modals = reactive({ ...MODALS, ...extraModals })
  // Only the asset modal reads it: the other edit modals close on success.
  const success = reactive({ edit: false })

  // Computed
  // --------------------------------------------------------------------------

  const currentEpisode = computed(() => store.getters.currentEpisode)
  const currentProduction = computed(() => store.getters.currentProduction)
  const departmentMap = computed(() => store.getters.departmentMap)
  const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
  const isCurrentUserManager = computed(
    () => store.getters.isCurrentUserProductionManager
  )
  const isTVShow = computed(() => store.getters.isTVShow)
  const listScrollPosition = computed(
    () => store.getters[`${type}ListScrollPosition`]
  )
  const loadingKey = computed(() => store.getters[`${type}sLoadingKey`])
  const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
  const nbSelectedValidations = computed(
    () => store.getters.nbSelectedValidations
  )
  const productionTaskTypes = computed(
    () => store.getters[`production${entityTypeName}TaskTypes`]
  )
  const searchText = computed(() => store.getters[`${type}SearchText`])
  const taskTypeMap = computed(() => store.getters.taskTypeMap)
  const user = computed(() => store.getters.user)

  // The episode and sequence pages have no line selection.
  const selectedEntities = computed(() =>
    ['Episode', 'Sequence'].includes(entityTypeName)
      ? new Map()
      : store.getters[`selected${entityTypeName}s`]
  )

  const nbSelectedEntities = computed(() => selectedEntities.value.size)

  const isTaskSidePanelOpen = computed(
    () =>
      store.getters.clientAccess.isTaskPanelVisible &&
      (nbSelectedTasks.value > 0 ||
        keepTaskPanelOpen.value ||
        nbSelectedEntities.value > 0 ||
        nbSelectedValidations.value > 0)
  )

  const deleteAllTasksText = computed(() => {
    const taskType = taskTypeForTaskDeletion.value
    return taskType ? t('tasks.delete_all_text', { name: taskType.name }) : ''
  })

  const restoreText = computed(() => {
    const entity = entityToRestore.value
    return entity ? t(`${type}s.restore_text`, { name: entity.name }) : ''
  })

  // Deleting an entity that has tasks archives it
  const isDeleteArchiving = computed(() => {
    const entity = entityToDelete.value
    return Boolean(canCancel && !entity?.canceled && entity?.tasks?.length > 0)
  })

  const deleteText = computed(() => {
    const entity = entityToDelete.value
    if (!entity?.name) return ''
    const key = isDeleteArchiving.value ? 'cancel_text' : 'delete_text'
    return t(`${type}s.${key}`, { name: entity.name })
  })

  const deleteButtonText = computed(() =>
    t(isDeleteArchiving.value ? 'row_actions.archive' : 'main.delete')
  )

  // The CSV columns of the pages of ENTITY_CSV
  const isCsvEpisode = computed(
    () => Boolean(entityCsv?.hasEpisode) && isTVShow.value
  )
  const dataMatchers =
    pageDataMatchers ||
    computed(() => (isCsvEpisode.value ? ['Episode', 'Name'] : ['Name']))
  const valueColumns = entityCsv?.valueColumns || {}
  const optionalColumns =
    pageOptionalColumns ||
    ref(entityCsv ? ['Description', ...Object.keys(valueColumns)] : [])
  const hasAssignations = hasAssignationColumns || Boolean(entityCsv)
  // The import preview offers to create the columns the production lacks,
  // but these hold no metadata: the export writes the time spent, the
  // estimation, and the retake cap, which Zou does not import.
  const importReservedColumns = computed(() => [
    ...(ZOU_FIELD_ALIASES[type] || []),
    t(`${type}s.fields.time_spent`),
    t('main.estimation_short'),
    ...(type === 'shot' ? [t('shots.fields.max_retakes')] : [])
  ])
  // Zou refuses a line without these values: the preview points at it
  // first.
  const importRequiredValues = computed(() => {
    if (!entityCsv) return []
    return isCsvEpisode.value && entityCsv.isEpisodeRequired
      ? ['Episode', 'Name']
      : ['Name']
  })

  // The names the production holds, for the preview to tell the new rows:
  // taken from the whole cache, not from the displayed rows. The cache Map
  // is not reactive: the displayed list, which the same mutations update,
  // invalidates it.
  const importDatabase = computed(() => {
    store.getters[`displayed${entityTypeName}s`] // eslint-disable-line no-unused-expressions
    const episodeMap = store.getters.episodeMap
    return Object.fromEntries(
      Array.from(store.getters[`${type}Map`].values()).map(entity => {
        const episode = isCsvEpisode.value && episodeMap.get(entity.episode_id)
        return [`${episode ? episode.name : ''}${entity.name}`, true]
      })
    )
  })

  const renderColumns = computed(() => [
    ...dataMatchers.value,
    ...optionalColumns.value,
    ...productionTaskTypes.value.flatMap(taskType => [
      taskType.name,
      `${taskType.name} comment`,
      ...(hasAssignations
        ? [`${taskType.name} assignations`, `${taskType.name} priority`]
        : [])
    ])
  ])

  // Search
  // --------------------------------------------------------------------------

  const getSearchValue = () => searchFieldRef.value?.getValue() || ''

  const setSearchInUrl = query => {
    const searchQuery = query || searchFieldRef.value?.getValue()
    router.push({
      query: { ...route.query, search: searchQuery || undefined }
    })
  }

  const setSearchFromUrl = () => {
    const searchFromUrl = route.query.search
    if (!getSearchValue() && searchFromUrl) {
      searchFieldRef.value?.setValue(searchFromUrl)
    }
  }

  const applySearch = (search, force = true) => {
    if (search === searchFieldRef.value?.getValue() && !force) return
    searchFieldRef.value?.setValue(search)
    store.dispatch(`set${entityTypeName}Search`, search || '')
  }

  const applySearchFromUrl = (force = true) => {
    const search = route.query.search
    applySearch(search?.length > 0 ? `${search}` : '', force)
  }

  const clearSelection = () => {
    store.dispatch(`clearSelected${entityTypeName}s`)
    store.dispatch('clearSelectedTasks')
  }

  // The URL carries the search: its watcher applies the query written here.
  const onSearchChange = (clearSelectionAfter = true) => {
    if (!searchFieldRef.value) return
    setSearchInUrl(getSearchValue())
    if (clearSelectionAfter) setTimeout(clearSelection, 10)
  }

  const confirmBuildFilter = query => {
    modals.isBuildFilterDisplayed = false
    searchFieldRef.value.setValue(query)
    setSearchInUrl(query)
    onSearchChange()
  }

  const focusSearchField = options => {
    searchFieldRef.value?.focus(options)
  }

  const saveSearchQuery = searchQuery => {
    searchQueryListRef.value?.addSearch(searchQuery)
  }

  // Scroll and scope
  // --------------------------------------------------------------------------

  const setScrollPosition = () => {
    listRef.value?.setScrollPosition(listScrollPosition.value)
  }

  const clearSearchAndScroll = () => {
    searchFieldRef.value?.setValue('')
    store.commit(`SET_${TYPE}_LIST_SCROLL_POSITION`, 0)
  }

  // The topbar sets the current episode before the page instance exists,
  // so its episode watcher cannot fire on a fresh mount: the scope of the
  // last load tells whether the cache of another episode is displayed.
  const isLoadedScopeStale = () => {
    const scope = isTVShow.value ? (currentEpisode.value?.id ?? '') : ''
    return (
      Boolean(currentProduction.value) &&
      loadingKey.value !== `${currentProduction.value.id}/${scope}`
    )
  }

  // Departments and display
  // --------------------------------------------------------------------------

  const selectableDepartments = forEntity => {
    if (!currentProduction.value) return []
    return [
      ...new Set(
        currentProduction.value.task_types
          .map(id => taskTypeMap.value.get(id))
          .filter(taskType => taskType?.for_entity === forEntity)
          .map(taskType => departmentMap.value.get(taskType.department_id))
          .filter(Boolean)
      )
    ]
  }

  const onSelectedDepartmentChanged = () => {
    const departmentId = selectedDepartment.value
    if (departmentId === 'ALL') {
      departmentFilter.value = []
    } else if (departmentId === 'MY_DEPARTMENTS') {
      departmentFilter.value = user.value.departments
    } else {
      departmentFilter.value = [departmentId]
    }
    store.dispatch('clearSelectedTasks')
    preferences.setPreference(`${pageName}:department`, departmentId)
  }

  const onKeepTaskPanelOpenChanged = keepOpen => {
    keepTaskPanelOpen.value = keepOpen
  }

  // Only the list knows the cell of a task removed from the task panel.
  const onTaskRemoved = task => {
    listRef.value?.unselectTask(task)
  }

  const onChangeSortClicked = sortInfo => {
    store.dispatch(`change${entityTypeName}Sort`, sortInfo)
  }

  const saveScrollPosition = scrollPosition => {
    store.commit(`SET_${TYPE}_LIST_SCROLL_POSITION`, scrollPosition)
  }

  const getPath = section => {
    const path = {
      name: section,
      params: { production_id: currentProduction.value.id }
    }
    if (isTVShow.value && currentEpisode.value) {
      path.name = `episode-${section}`
      path.params.episode_id = currentEpisode.value.id
    }
    return path
  }

  // Modals
  // --------------------------------------------------------------------------

  const showImportModal = () => {
    errors.importing = false
    importPastedData.value = ''
    modals.isImportDisplayed = true
  }

  const hideImportModal = () => {
    modals.isImportDisplayed = false
  }

  const showImportRenderModal = () => {
    modals.isImportRenderDisplayed = true
  }

  const hideImportRenderModal = () => {
    modals.isImportRenderDisplayed = false
  }

  const showCreateTasksModal = () => {
    errors.creatingTasks = false
    modals.isCreateTasksDisplayed = true
  }

  const hideCreateTasksModal = () => {
    modals.isCreateTasksDisplayed = false
  }

  const showAddThumbnailsModal = () => {
    errors.addThumbnails = false
    modals.isAddThumbnailsDisplayed = true
  }

  const hideAddThumbnailsModal = () => {
    modals.isAddThumbnailsDisplayed = false
  }

  const closeMetadataModal = () => {
    modals.isAddMetadataDisplayed = false
  }

  // Entity edition
  // --------------------------------------------------------------------------

  // Runs a store action behind the loading and error flags of its key.
  const runAction = async (key, action, onSuccess) => {
    loading[key] = true
    errors[key] = false
    try {
      await action()
      onSuccess()
    } catch (err) {
      console.error(err)
      errors[key] = true
    } finally {
      loading[key] = false
    }
  }

  // Close leaves the messages of the last save: opening drops them.
  const openEditModal = (entity = {}) => {
    errors.edit = false
    success.edit = false
    entityToEdit.value = entity
    modals.isNewDisplayed = true
  }

  const onDeleteClicked = entity => {
    errors.del = false
    entityToDelete.value = entity
    modals.isDeleteDisplayed = true
  }

  const confirmDelete = () =>
    runAction(
      'del',
      () => store.dispatch(`delete${entityTypeName}`, entityToDelete.value),
      () => {
        modals.isDeleteDisplayed = false
      }
    )

  const confirmRestore = () =>
    runAction(
      'restore',
      () => store.dispatch(`restore${entityTypeName}`, entityToRestore.value),
      () => {
        modals.isRestoreDisplayed = false
      }
    )

  const onMetadataChanged = async ({ entry, descriptor, value }) => {
    const isSaved = await saveCell(entry, () =>
      store.dispatch(`edit${entityTypeName}`, {
        id: entry.id,
        data: { [descriptor.field_name]: value }
      })
    )
    if (isSaved) applySearchFromUrl(false)
  }

  // CSV export
  // --------------------------------------------------------------------------

  // The header the export writes for the column Zou reads as `name`.
  const csvLabel = name => t(csvLabelKeys[name])

  // `episodeName` goes in the file name when given, and `options` go to the
  // action that writes the lines.
  const exportCsv = async (headers, episodeName, options) => {
    const lines = await store.dispatch(`get${entityTypeName}sCsvLines`, options)
    const name = stringHelpers.slugify(
      [
        moment().format('YYYY-MM-DD'),
        'kitsu',
        currentProduction.value.name,
        ...(episodeName ? [episodeName] : []),
        t(`${type}s.title`)
      ].join('_')
    )
    csv.buildCsvFile(name, [headers, ...lines])
  }

  // The export of the pages of ENTITY_CSV: its headers follow the order of
  // the lines of csv.getEntityCsvLines, and read the same task types.
  const exportEntityCsv = () => {
    const isAllEpisodes = currentEpisode.value?.id === 'all'
    const episodeName =
      isAllEpisodes && entityCsv.allEpisodesKey
        ? t(entityCsv.allEpisodesKey)
        : currentEpisode.value?.name
    const descriptors = getExportDescriptors(
      currentProduction.value,
      entityTypeName
    )
    return exportCsv(
      [
        ...(isCsvEpisode.value ? ['Episode'] : []),
        csvLabel('Name'),
        csvLabel('Description'),
        ...Object.keys(valueColumns).map(csvLabel),
        ...descriptors.map(descriptor => descriptor.name),
        ...(store.getters[`is${entityTypeName}Time`]
          ? [t(`${type}s.fields.time_spent`)]
          : []),
        ...(store.getters[`is${entityTypeName}Estimation`]
          ? [t('main.estimation_short')]
          : []),
        ...getTaskCsvHeaders(store.getters[`${type}ValidationColumns`], {
          descriptors,
          taskTypeMap: taskTypeMap.value
        })
      ],
      entityCsv.hasEpisode ? episodeName : null,
      {
        extraValues: Object.values(valueColumns).map(
          ({ field, valueKeys }) =>
            entity =>
              valueKeys[entity[field]]
                ? t(valueKeys[entity[field]])
                : (entity[field] ?? '')
        )
      }
    )
  }

  // Metadata descriptors
  // --------------------------------------------------------------------------

  // Close leaves the error of the last save: opening drops it.
  const onAddMetadataClicked = () => {
    errors.addMetadata = false
    errors.builtInMetadataName = ''
    errors.takenMetadataName = ''
    descriptorToEdit.value = {}
    modals.isAddMetadataDisplayed = true
  }

  const onEditMetadataClicked = descriptorId => {
    errors.addMetadata = false
    errors.builtInMetadataName = ''
    errors.takenMetadataName = ''
    descriptorToEdit.value = currentProduction.value.descriptors.find(
      descriptor => descriptor.id === descriptorId
    )
    modals.isAddMetadataDisplayed = true
  }

  const onDeleteMetadataClicked = descriptorId => {
    errors.deleteMetadata = false
    descriptorIdToDelete.value = descriptorId
    modals.isDeleteMetadataDisplayed = true
  }

  // Zou refuses the name sent, which the modal may have closed on since.
  const confirmAddMetadata = async form => {
    const { name } = form
    const opening = descriptorToEdit.value
    loading.addMetadata = true
    errors.addMetadata = false
    try {
      await store.dispatch('addMetadataDescriptor', {
        ...form,
        entity_type: entityTypeName
      })
      modals.isAddMetadataDisplayed = false
    } catch (err) {
      if (isTakenDescriptorNameError(err)) {
        if (descriptorToEdit.value === opening) {
          errors.takenMetadataName = name
        }
      } else if (isBuiltInDescriptorNameError(err)) {
        if (descriptorToEdit.value === opening) {
          errors.builtInMetadataName = name
        }
      } else {
        console.error(err)
        errors.addMetadata = true
      }
    } finally {
      loading.addMetadata = false
    }
  }

  const confirmDeleteMetadata = async () => {
    errors.deleteMetadata = false
    loading.deleteMetadata = true
    try {
      await store.dispatch(
        'deleteMetadataDescriptor',
        descriptorIdToDelete.value
      )
      modals.isDeleteMetadataDisplayed = false
    } catch (err) {
      console.error(err)
      errors.deleteMetadata = true
    } finally {
      loading.deleteMetadata = false
    }
  }

  // Tasks
  // --------------------------------------------------------------------------

  const onDeleteAllTasksClicked = taskTypeId => {
    errors.deleteAllTasks = false
    const taskType = taskTypeMap.value.get(taskTypeId)
    taskTypeForTaskDeletion.value = taskType
    deleteAllTasksLockText.value = taskType.name
    modals.isDeleteAllTasksDisplayed = true
  }

  const confirmDeleteAllTasks = async selectionOnly => {
    errors.deleteAllTasks = false
    loading.deleteAllTasks = true
    try {
      await store.dispatch(`deleteAll${entityTypeName}Tasks`, {
        projectId: currentProduction.value.id,
        taskTypeId: taskTypeForTaskDeletion.value.id,
        selectionOnly
      })
      if (!selectionOnly) reset()
      modals.isDeleteAllTasksDisplayed = false
    } catch (err) {
      console.error(err)
      errors.deleteAllTasks = true
    } finally {
      loading.deleteAllTasks = false
    }
  }

  const createTasksForType = (taskTypeId, selectionOnly) =>
    store.dispatch('createTasks', {
      type: `${type}s`,
      task_type_id: taskTypeId,
      project_id: currentProduction.value.id,
      selectionOnly
    })

  const runTasksCreation = async (loadingKey, create, closeModal) => {
    errors.creatingTasks = false
    loading[loadingKey] = true
    try {
      await create()
      reset()
      if (closeModal) hideCreateTasksModal()
    } catch (err) {
      console.error(err)
      errors.creatingTasks = true
    } finally {
      loading[loadingKey] = false
    }
  }

  const confirmCreateTasks = ({ form, selectionOnly }) =>
    runTasksCreation(
      'creatingTasks',
      () => createTasksForType(form.task_type_id, selectionOnly),
      true
    )

  const confirmCreateTasksAndStay = ({ form, selectionOnly }) =>
    runTasksCreation(
      'creatingTasksStay',
      () => createTasksForType(form.task_type_id, selectionOnly),
      false
    )

  const confirmCreateAllMissingTasks = ({
    missingTaskTypeIds,
    selectionOnly
  }) =>
    runTasksCreation(
      'creatingAllTasks',
      () =>
        func
          .runPromiseMapAsSeries(missingTaskTypeIds, taskTypeId =>
            createTasksForType(taskTypeId, selectionOnly)
          )
          .catch(err => {
            // The task types created before the failure need their columns.
            reset()
            throw err
          }),
      true
    )

  // CSV import
  // --------------------------------------------------------------------------

  // A descriptor or a task type named like a label keeps its column.
  const renameExportLabels = headers =>
    csv.renameHeaders(
      headers,
      new Map(Object.keys(csvLabelKeys).map(name => [csvLabel(name), name])),
      [
        ...(currentProduction.value?.descriptors || [])
          .filter(descriptor => descriptor.entity_type === entityTypeName)
          .map(descriptor => descriptor.name),
        ...productionTaskTypes.value.map(taskType => taskType.name)
      ]
    )

  const renderImport = async (data, mode) => {
    loading.importing = true
    errors.importing = false
    errors.importColumn = null
    try {
      const [headers, ...lines] = await csv.processCSV(
        mode === 'file' ? data.get('file') : data
      )
      parsedCSV.value = [renameExportLabels(headers), ...lines]
      importPastedData.value = mode === 'text' ? data : ''
      hideImportModal()
      showImportRenderModal()
    } catch (err) {
      errors.importing = true
      csv.logReadFailure(err)
    } finally {
      loading.importing = false
    }
  }

  // A cell the export wrote as the label of a value gets its value back.
  const renameExportValues = entries =>
    Object.entries(valueColumns).reduce(
      (renamed, [column, { valueKeys }]) =>
        csv.renameValues(
          renamed,
          column,
          new Map(
            Object.entries(valueKeys).map(([value, key]) => [
              t(key).toLowerCase(),
              value
            ])
          )
        ),
      entries
    )

  // The columns to create come first, one at a time in the order of the
  // file: a refusal stops before the upload, and the columns created before
  // it stay, matched by the next try.
  const createImportColumns = newColumns =>
    func.runPromiseMapAsSeries(newColumns, column =>
      store
        .dispatch('addMetadataDescriptor', {
          name: column.name,
          data_type: column.data_type,
          values: column.values,
          for_client: 'false',
          departments: [],
          entity_type: entityTypeName
        })
        .catch(error => {
          errors.importColumn = { name: column.name, error }
          throw error
        })
    )

  const uploadImportFile = async (data, toUpdate, newColumns = []) => {
    const formData = new FormData()
    // A film has no episode: the preview shows its Episode column as
    // ignored, so the upload leaves it out instead of having Zou refuse it.
    // Named after a task type or a metadata column, it is shown and sent.
    const isEpisodeIgnored =
      entityCsv?.hasEpisode &&
      !isTVShow.value &&
      !renderColumns.value.includes('Episode') &&
      !(store.getters[`${type}MetadataDescriptors`] || []).some(
        descriptor => descriptor.name === 'Episode'
      )
    const entries = isEpisodeIgnored ? csv.removeColumn(data, 'Episode') : data
    const csvContent = csv.turnEntriesToCsvString(renameExportValues(entries))
    formData.append(
      'file',
      new File([csvContent], 'import.csv', { type: 'text/csv' })
    )
    loading.importing = true
    errors.importing = false
    errors.importingError = null
    errors.importColumn = null
    try {
      await createImportColumns(newColumns)
      // Stored once the columns exist: another import may store its own
      // file meanwhile.
      store.commit(`${TYPE}_CSV_FILE_SELECTED`, formData)
      await store.dispatch(`upload${entityTypeName}File`, toUpdate)
      store.dispatch('loadEpisodes').catch(console.error)
      hideImportRenderModal()
      loadEntities()
    } catch (err) {
      if (!errors.importColumn) {
        console.error(err)
        errors.importingError = err
        errors.importing = true
      } else if (
        !isTakenDescriptorNameError(err) &&
        !isBuiltInDescriptorNameError(err)
      ) {
        console.error(err)
      }
    } finally {
      loading.importing = false
    }
  }

  const resetImport = () => {
    errors.importing = false
    errors.importColumn = null
    hideImportRenderModal()
    store.commit(`${TYPE}_CSV_FILE_SELECTED`, null)
    importModalRef.value?.reset()
    modals.isImportDisplayed = true
  }

  // Thumbnails
  // --------------------------------------------------------------------------

  const confirmAddThumbnails = forms => {
    let hasCancelledFile = false
    const addPreview = async form => {
      addThumbnailsModalRef.value?.markLoading(form.task.entity_id)
      try {
        const { preview } = await store.dispatch('commentTaskWithPreview', {
          taskId: form.task.id,
          commentText: '',
          taskStatusId: form.task.task_status_id,
          forms: [form]
        })
        await store.dispatch('setPreview', {
          taskId: form.task.id,
          entityId: form.task.entity_id,
          previewId: preview.id
        })
        addThumbnailsModalRef.value?.markUploaded(form.task.entity_id)
      } catch (err) {
        // Its comment was deleted meanwhile: the next files still go, and its
        // line stays unchecked, to send it again.
        if (!err.isPublicationCancelled) throw err
        hasCancelledFile = true
      }
    }
    return runAction(
      'addThumbnails',
      () => func.runPromiseMapAsSeries(forms, addPreview),
      () => {
        modals.isAddThumbnailsDisplayed = hasCancelledFile
      }
    )
  }

  const onRestoreClicked = entity => {
    errors.restore = false
    entityToRestore.value = entity
    modals.isRestoreDisplayed = true
  }

  // Watchers
  // --------------------------------------------------------------------------

  watch(selectedDepartment, onSelectedDepartmentChanged)

  watch(currentProduction, (production, previous) => {
    if (!previous || !production || previous.id === production.id) return
    keepTaskPanelOpen.value = false
    clearSelection()
  })

  watch(
    displaySettings,
    settings => {
      preferences.setObjectPreference(`${type}s:display_settings`, settings)
    },
    { deep: true }
  )

  const getRouteComponent = () =>
    route.matched[route.matched.length - 1]?.components?.default
  const pageComponent = getRouteComponent()

  // The URL drives the selection and the search: a task id selects its
  // cell, a search different from the applied one is applied. The route of
  // another page changes the query while this one is still mounted: applying
  // its empty search would rebuild the whole list before leaving it.
  watch(
    () => route.query,
    (query, previousQuery) => {
      if (getRouteComponent() !== pageComponent) return
      if (query.episode_id !== previousQuery.episode_id) {
        clearSelection()
      } else if (query.task_id !== previousQuery.task_id) {
        if (query.task_id) {
          clearSelection()
          listRef.value?.selectTaskFromQuery()
        }
      } else if (query.search !== searchText.value) {
        applySearchFromUrl()
        clearSelection()
      }
    }
  )

  // Lifecycle
  // --------------------------------------------------------------------------

  onMounted(() => {
    const departmentId = preferences.getPreference(`${pageName}:department`)
    const departmentIds = selectableDepartments(entityTypeName).map(
      department => department.id
    )
    if (
      departmentId &&
      !isCurrentUserClient.value &&
      (!user.value.departments.length ||
        departmentIds.includes(departmentId) ||
        departmentId === 'ALL')
    ) {
      selectedDepartment.value = departmentId
    } else if (!isCurrentUserManager.value && user.value.departments.length) {
      selectedDepartment.value = 'MY_DEPARTMENTS'
    }
    onSelectedDepartmentChanged()

    displaySettings.value = {
      ...displaySettings.value,
      ...preferences.getObjectPreference(`${type}s:display_settings`)
    }
  })

  return {
    dataMatchers,
    deleteAllTasksLockText,
    departmentFilter,
    descriptorToEdit,
    displaySettings,
    entityToDelete,
    entityToEdit,
    errors,
    loading,
    modals,
    optionalColumns,
    parsedCSV,
    selectedDepartment,
    success,

    cellSaveErrorText,
    deleteAllTasksText,
    deleteButtonText,
    deleteText,
    importDatabase,
    importPastedData,
    importRequiredValues,
    importReservedColumns,
    isTaskSidePanelOpen,
    nbSelectedEntities,
    renderColumns,
    restoreText,
    selectedEntities,

    applySearch,
    applySearchFromUrl,
    clearSearchAndScroll,
    clearSelection,
    closeMetadataModal,
    confirmAddMetadata,
    confirmAddThumbnails,
    confirmBuildFilter,
    confirmCreateAllMissingTasks,
    confirmCreateTasks,
    confirmCreateTasksAndStay,
    confirmDelete,
    confirmDeleteAllTasks,
    confirmDeleteMetadata,
    confirmRestore,
    csvLabel,
    exportCsv,
    exportEntityCsv,
    focusSearchField,
    getPath,
    hideAddThumbnailsModal,
    hideCreateTasksModal,
    hideImportModal,
    hideImportRenderModal,
    isLoadedScopeStale,
    onAddMetadataClicked,
    onChangeSortClicked,
    onDeleteAllTasksClicked,
    onDeleteClicked,
    onDeleteMetadataClicked,
    onEditMetadataClicked,
    onKeepTaskPanelOpenChanged,
    onMetadataChanged,
    onRestoreClicked,
    openEditModal,
    onSearchChange,
    onTaskRemoved,
    renderImport,
    resetImport,
    saveCell,
    saveScrollPosition,
    saveSearchQuery,
    selectableDepartments,
    setScrollPosition,
    setSearchFromUrl,
    setSearchInUrl,
    showAddThumbnailsModal,
    showCreateTasksModal,
    showImportModal,
    showImportRenderModal,
    uploadImportFile
  }
}
