<template>
  <panel-layout
    class="entities assets"
    phone-fold
    phone-fold-icon="more"
    :side="isTaskSidePanelOpen"
    side-drawer
    :side-focused="isTaskSidePanelOpen"
  >
    <template #filters>
      <div
        class="filters flexrow entity-filters"
        :class="{ 'beside-task': isTaskSidePanelOpen }"
      >
        <search-field
          ref="asset-search-field"
          class="flexrow-item phone-lead"
          :can-save="true"
          @change="onSearchChange"
          @save="saveSearchQuery"
          placeholder="ex: props modeling=wip"
        />
        <button-simple
          class="flexrow-item"
          :title="$t('entities.build_filter.title')"
          icon="funnel"
          @click="modals.isBuildFilterDisplayed = true"
        />
        <div class="filler"></div>
        <combobox-department
          :aria-label="$t('main.department')"
          class="combobox-department flexrow-item"
          :selectable-departments="selectableDepartments('Asset')"
          :display-all-and-my-departments="true"
          :width="200"
          rounded
          v-model="selectedDepartment"
          v-if="departments.length > 0 && !isCurrentUserClient"
        />
        <combobox-display-options
          class="flexrow-item"
          :has-linked-assets="isTVShow"
          :is-all-episodes="currentEpisode?.id === 'all'"
          :type="type"
          v-model="displaySettings"
        />
        <import-export-menu class="flexrow-item" v-if="isCurrentUserManager">
          <button-simple
            icon="import-files"
            :text="$t('entities.thumbnails.title')"
            @click="showAddThumbnailsModal"
          />
          <button-simple
            icon="import"
            :text="$t('main.csv.import_file')"
            @click="showImportModal"
          />
          <button-simple
            icon="export"
            :text="$t('main.csv.export_file')"
            @click="onExportClick"
          />
        </import-export-menu>
        <button-simple
          class="flexrow-item create-button"
          data-tour="new-asset"
          :text="$t('assets.new_assets')"
          :title="$t('assets.new_assets')"
          icon="plus"
          @click="showNewModal"
          v-if="isCurrentUserManager"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        ref="asset-search-query-list"
        :groups="productionAssetFilterGroups"
        :is-group-enabled="true"
        :queries="productionAssetSearchQueries"
        type="asset"
        :production-id="currentProduction?.id"
      />
      <error-text :text="cellSaveErrorText" v-if="cellSaveErrorText" />
      <sorting-info
        :sorting="assetSorting"
        @clear-sorting="onChangeSortClicked(null)"
        v-if="assetSorting?.length"
      />
      <asset-list
        ref="asset-list"
        data-tour="asset-list"
        :displayed-assets="displayedAssetsByType"
        :display-settings="displaySettings"
        :is-loading="isAssetsLoading || initialLoading"
        :is-error="isAssetsLoadingError"
        :department-filter="departmentFilter"
        :validation-columns="assetValidationColumns"
        @change-sort="onChangeSortClicked"
        @create-tasks="showCreateTasksModal"
        @delete-all-tasks="onDeleteAllTasksClicked"
        @new-clicked="showNewModal"
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        @restore-clicked="onRestoreClicked"
        @add-metadata="onAddMetadataClicked"
        @edit-metadata="onEditMetadataClicked"
        @delete-metadata="onDeleteMetadataClicked"
        @metadata-changed="onMetadataChanged"
        @asset-changed="onAssetChanged"
        @field-changed="onFieldChanged"
        @scroll="saveScrollPosition"
        @keep-task-panel-open="onKeepTaskPanelOpenChanged"
      />
    </template>
    <template #side>
      <task-info
        :task="selectedTasks.values().next().value"
        entity-type="Asset"
        with-actions
        @task-removed="onTaskRemoved"
      />
    </template>

    <edit-asset-modal
      ref="edit-asset-modal"
      data-tour="asset-form"
      :active="modals.isNewDisplayed"
      :is-loading="loading.edit"
      :is-loading-stay="loading.stay"
      :is-error="errors.edit"
      :is-deleted="errors.editDeleted"
      :is-success="success.edit"
      :asset-to-edit="assetToEdit"
      @confirm="confirmEditAsset"
      @confirm-and-stay="confirmNewAssetStay"
      @cancel="modals.isNewDisplayed = false"
    />

    <delete-modal
      :active="modals.isDeleteDisplayed"
      :delete-button-text="deleteButtonText"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="$t('assets.delete_error')"
      @confirm="confirmDeleteAsset"
      @cancel="modals.isDeleteDisplayed = false"
    />

    <confirm-modal
      :active="modals.isRestoreDisplayed"
      :confirm-button-text="$t('row_actions.restore')"
      :is-loading="loading.restore"
      :is-error="errors.restore"
      :text="restoreText"
      :error-text="$t('assets.restore_error')"
      @confirm="confirmRestoreAsset"
      @cancel="modals.isRestoreDisplayed = false"
    />

    <hard-delete-modal
      :active="modals.isDeleteAllTasksDisplayed"
      :is-loading="loading.deleteAllTasks"
      :is-error="errors.deleteAllTasks"
      :text="deleteAllTasksText"
      :error-text="$t('tasks.delete_all_error')"
      :lock-text="deleteAllTasksLockText"
      :selection-option="true"
      @confirm="confirmDeleteAllTasks"
      @cancel="modals.isDeleteAllTasksDisplayed = false"
    />

    <delete-modal
      :active="modals.isDeleteMetadataDisplayed"
      :is-loading="loading.deleteMetadata"
      :is-error="errors.deleteMetadata"
      :text="$t('productions.metadata.delete_asset_text')"
      :error-text="$t('productions.metadata.delete_error')"
      @confirm="confirmDeleteMetadata"
      @cancel="modals.isDeleteMetadataDisplayed = false"
    />

    <import-render-modal
      :active="modals.isImportRenderDisplayed"
      :is-loading="loading.importing"
      :is-error="errors.importing"
      :import-error="errors.importingError"
      :parsed-csv="parsedCSV"
      :columns="renderColumns"
      :data-matchers="dataMatchers"
      :database="filteredAssets"
      can-create-columns
      :column-error="errors.importColumn"
      :is-pasted="Boolean(importPastedData)"
      :reserved-columns="importReservedColumns"
      entity-type="Asset"
      @reupload="resetImport"
      @confirm="uploadImportFile"
      @cancel="hideImportRenderModal"
    />

    <import-modal
      ref="import-modal"
      :active="modals.isImportDisplayed"
      :is-loading="loading.importing"
      :is-error="errors.importing"
      :columns="dataMatchers"
      :optional-columns="optionalColumns"
      :pasted-data="importPastedData"
      :generic-columns="genericColumns"
      @confirm="renderImport"
      @cancel="hideImportModal"
    />

    <create-tasks-modal
      :active="modals.isCreateTasksDisplayed"
      :is-loading="loading.creatingTasks"
      :is-loading-stay="loading.creatingTasksStay"
      :is-loading-all="loading.creatingAllTasks"
      :is-error="errors.creatingTasks"
      :title="$t('tasks.create_tasks_asset')"
      :text="$t('tasks.create_tasks_asset_explanation')"
      :error-text="$t('tasks.create_tasks_asset_failed')"
      @confirm="confirmCreateTasks"
      @confirm-and-stay="confirmCreateTasksAndStay"
      @confirm-all-missing="confirmCreateAllMissingTasks"
      @cancel="hideCreateTasksModal"
    />

    <add-metadata-modal
      :active="modals.isAddMetadataDisplayed"
      :is-loading="loading.addMetadata"
      :is-error="errors.addMetadata"
      :taken-name="errors.takenMetadataName"
      :built-in-name="errors.builtInMetadataName"
      :descriptor-to-edit="descriptorToEdit"
      :descriptors="currentProduction?.descriptors"
      entity-type="Asset"
      @confirm="confirmAddMetadata"
      @cancel="modals.isAddMetadataDisplayed = false"
    />

    <add-thumbnails-modal
      ref="add-thumbnails-modal"
      active
      entity-type="Asset"
      parent="assets"
      :is-loading="loading.addThumbnails"
      :is-error="errors.addThumbnails"
      @confirm="confirmAddThumbnails"
      @cancel="hideAddThumbnailsModal"
      v-if="modals.isAddThumbnailsDisplayed"
    />

    <build-filter-modal
      :active="modals.isBuildFilterDisplayed"
      @confirm="confirmBuildFilter"
      @cancel="modals.isBuildFilterDisplayed = false"
    />
  </panel-layout>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import {
  GENERIC_IMPORT_COLUMNS as genericColumns,
  useEntityPage
} from '@/composables/entityPage'
import { useHelpPage } from '@/composables/helpPage'
import { useAssetsTour } from '@/composables/tours/assets'
import { getTaskCsvHeaders } from '@/lib/csv'
import { getExportDescriptors } from '@/lib/descriptors'
import { isNotFound } from '@/lib/errors'
import { splitDeletedEntities } from '@/lib/models'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import AssetList from '@/components/lists/AssetList.vue'
import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import AddThumbnailsModal from '@/components/modals/AddThumbnailsModal.vue'
import BuildFilterModal from '@/components/modals/BuildFilterModal.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import CreateTasksModal from '@/components/modals/CreateTasksModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditAssetModal from '@/components/modals/EditAssetModal.vue'
import HardDeleteModal from '@/components/modals/HardDeleteModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxDisplayOptions from '@/components/widgets/ComboboxDisplayOptions.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import ImportExportMenu from '@/components/widgets/ImportExportMenu.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import SortingInfo from '@/components/widgets/SortingInfo.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

const type = 'asset'

// State
// --------------------------------------------------------------------------

const addThumbnailsModalRef = useTemplateRef('add-thumbnails-modal')
const editAssetModalRef = useTemplateRef('edit-asset-modal')
const importModalRef = useTemplateRef('import-modal')
const listRef = useTemplateRef('asset-list')
const searchFieldRef = useTemplateRef('asset-search-field')
const searchQueryListRef = useTemplateRef('asset-search-query-list')

const initialLoading = ref(true)

let resetTimeout = null

// Computed
// --------------------------------------------------------------------------

const assetMap = computed(() => store.getters.assetMap)
const assetSearchText = computed(() => store.getters.assetSearchText)
const assetSorting = computed(() => store.getters.assetSorting)
const assetValidationColumns = computed(() =>
  store.getters.assetValidationColumns.filter(
    store.getters.clientAccess.isTaskTypeVisible
  )
)
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const currentSection = computed(() => store.getters.currentSection)
const departments = computed(() => store.getters.departments)
const displayedAssets = computed(() => store.getters.displayedAssets)
const displayedAssetsByType = computed(() =>
  splitDeletedEntities(store.getters.displayedAssetsByType)
)
const episodeMap = computed(() => store.getters.episodeMap)
const isAssetEstimation = computed(() => store.getters.isAssetEstimation)
const isAssetResolution = computed(() => store.getters.isAssetResolution)
const isAssetsLoading = computed(() => store.getters.isAssetsLoading)
const isAssetsLoadingError = computed(() => store.getters.isAssetsLoadingError)
const isAssetTime = computed(() => store.getters.isAssetTime)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isPaperProduction = computed(() => store.getters.isPaperProduction)
const isTVShow = computed(() => store.getters.isTVShow)
const selectedTasks = computed(() => store.getters.selectedTasks)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const userFilterGroups = computed(() => store.getters.userFilterGroups)
const userFilters = computed(() => store.getters.userFilters)

const productionAssetSearchQueries = computed(
  () => userFilters.value?.asset?.[currentProduction.value?.id] || []
)

const productionAssetFilterGroups = computed(
  () => userFilterGroups.value?.asset?.[currentProduction.value?.id] || []
)

const dataMatchers = computed(() =>
  isTVShow.value ? ['Episode', 'Type', 'Name'] : ['Type', 'Name']
)
// Zou reads these names only, whatever the language: it drops a translated
// column without a word.
const optionalColumns = computed(() => [
  'Description',
  ...(isPaperProduction.value ? [] : ['Ready for']),
  'Resolution'
])

// Built from the full asset cache, not the paginated display list, so the
// import duplicate check sees every asset. The cache Map is not reactive:
// depend on displayedAssets (updated by the same mutations) to invalidate.
// The library is left out: Zou creates the assets the production lacks.
const filteredAssets = computed(() => {
  displayedAssets.value // eslint-disable-line no-unused-expressions
  // Without this column, Zou looks for the asset in every episode.
  const hasEpisode = isTVShow.value && parsedCSV.value[0]?.includes('Episode')
  return Object.fromEntries(
    Array.from(assetMap.value.values())
      .filter(asset => !asset.shared)
      .flatMap(asset => {
        const episodeCells = hasEpisode ? getEpisodeCells(asset) : ['']
        return episodeCells.map(cell => [
          `${cell}${asset.asset_type_name}${asset.name}`,
          true
        ])
      })
  )
})

// Functions
// --------------------------------------------------------------------------

// The cells that give an asset its episode: the export writes MP for the main
// pack, and Zou reads a blank cell the same way.
const getEpisodeCells = asset => {
  if (!asset.episode_id) return ['MP', '']
  const episode = episodeMap.value.get(asset.episode_id)
  return episode ? [episode.name] : []
}

const loadAssets = async () => {
  await store.dispatch('loadAssets')
  initialLoading.value = false
  applySearchFromUrl()
}

// Debounced: a cross-production navigation changes the current episode
// twice in a row (a transient 'main', then 'all').
const reset = () => {
  if (resetTimeout) clearTimeout(resetTimeout)
  resetTimeout = setTimeout(() => {
    resetTimeout = null
    // No bail while a load runs: the store queues the new scope behind the
    // in-flight one, where returning would drop the episode switch.
    initialLoading.value = true
    loadAssets()
  }, 50)
}

const {
  applySearchFromUrl,
  cellSaveErrorText,
  clearSearchAndScroll,
  confirmAddMetadata,
  confirmAddThumbnails,
  confirmBuildFilter,
  confirmCreateAllMissingTasks,
  confirmCreateTasks,
  confirmCreateTasksAndStay,
  confirmDelete: confirmDeleteAsset,
  confirmDeleteAllTasks,
  confirmDeleteMetadata,
  confirmRestore: confirmRestoreAsset,
  csvLabel,
  deleteAllTasksLockText,
  deleteAllTasksText,
  deleteButtonText,
  deleteText,
  departmentFilter,
  descriptorToEdit,
  displaySettings,
  entityToEdit: assetToEdit,
  errors,
  exportCsv,
  hideAddThumbnailsModal,
  hideCreateTasksModal,
  hideImportModal,
  hideImportRenderModal,
  importPastedData,
  importReservedColumns,
  isLoadedScopeStale,
  isTaskSidePanelOpen,
  loading,
  modals,
  onAddMetadataClicked,
  onChangeSortClicked,
  onDeleteAllTasksClicked,
  onDeleteClicked,
  onDeleteMetadataClicked,
  onEditMetadataClicked,
  onKeepTaskPanelOpenChanged,
  onMetadataChanged,
  onRestoreClicked,
  onSearchChange,
  onTaskRemoved,
  openEditModal: onEditClicked,
  parsedCSV,
  renderColumns,
  renderImport,
  resetImport,
  restoreText,
  saveCell,
  saveScrollPosition,
  saveSearchQuery,
  selectableDepartments,
  selectedDepartment,
  setScrollPosition,
  showAddThumbnailsModal,
  showCreateTasksModal,
  showImportModal,
  success,
  uploadImportFile
} = useEntityPage({
  type,
  pageName: 'Assets',
  listRef,
  searchFieldRef,
  searchQueryListRef,
  addThumbnailsModalRef,
  importModalRef,
  reset,
  loadEntities: () => store.dispatch('loadAssets'),
  dataMatchers,
  optionalColumns,
  hasAssignationColumns: true,
  canCancel: true,
  displaySettings: { showSharedAssets: true, showLinkedAssets: true }
})

const showNewModal = () => onEditClicked()

const reloadEpisodeAssetsIfNeeded = () => {
  if (!isLoadedScopeStale()) return
  clearSearchAndScroll()
  initialLoading.value = true
  loadAssets()
}

const onExportClick = () => {
  const descriptors = getExportDescriptors(currentProduction.value, 'Asset')
  return exportCsv(
    [
      ...(isTVShow.value ? ['Episode'] : []),
      csvLabel('Type'),
      csvLabel('Name'),
      csvLabel('Description'),
      csvLabel('Ready for'),
      ...descriptors.map(descriptor => descriptor.name),
      ...(isAssetTime.value ? [t('assets.fields.time_spent')] : []),
      ...(isAssetEstimation.value ? [t('main.estimation_short')] : []),
      ...(isAssetResolution.value ? [csvLabel('Resolution')] : []),
      ...getTaskCsvHeaders(assetValidationColumns.value, {
        descriptors,
        taskTypeMap: taskTypeMap.value
      })
    ],
    currentEpisode.value?.name
  )
}

const saveAsset = async (form, { stay = false } = {}) => {
  const loadingKey = stay ? 'stay' : 'edit'
  loading[loadingKey] = true
  success.edit = false
  errors.edit = false
  try {
    if (!stay && assetToEdit.value?.id) {
      await store.dispatch('editAsset', { ...form, id: assetToEdit.value.id })
    } else {
      await store.dispatch('newAsset', form)
    }
    if (stay) {
      // The modal stays open, ready for the next asset of the same type.
      assetToEdit.value = {
        name: '',
        entity_type_id: assetToEdit.value.entity_type_id,
        production_id: currentProduction.value.id
      }
      editAssetModalRef.value.focusName()
    } else {
      modals.isNewDisplayed = false
      applySearchFromUrl(false)
    }
    success.edit = true
  } catch (err) {
    console.error(err)
    errors.edit = true
    errors.editDeleted = isNotFound(err)
  } finally {
    loading[loadingKey] = false
    loading.edit = false
  }
}

const confirmEditAsset = form => saveAsset(form)

const confirmNewAssetStay = form => saveAsset(form, { stay: true })

const onFieldChanged = async ({ entry, fieldName, value }) => {
  const isSaved = await saveCell(entry, () =>
    store.dispatch('editAsset', { id: entry.id, [fieldName]: value })
  )
  if (isSaved) applySearchFromUrl(false)
}

const onAssetChanged = async asset => {
  const isSaved = await saveCell(asset, () =>
    store.dispatch('editAsset', asset)
  )
  if (isSaved) applySearchFromUrl(false)
}

// Watchers
// --------------------------------------------------------------------------

watch(currentProduction, () => {
  clearSearchAndScroll()
  initialLoading.value = true
  if (!isTVShow.value) reset()
})

watch(currentEpisode, () => {
  clearSearchAndScroll()
  if (isTVShow.value && currentEpisode.value) reset()
})

watch(currentSection, reloadEpisodeAssetsIfNeeded)

// Lifecycle
// --------------------------------------------------------------------------

store.dispatch('setLastProductionScreen', 'assets')

onMounted(() => {
  const searchQuery = route.query.search ?? ''
  if (assetSearchText.value) {
    searchFieldRef.value?.setValue(assetSearchText.value)
  }
  setScrollPosition()
  const finalize = () => {
    if (listRef.value) {
      searchFieldRef.value.setValue(searchQuery)
      applySearchFromUrl()
      setScrollPosition()
      nextTick(() => {
        listRef.value?.selectTaskFromQuery()
      })
    }
  }

  const firstAsset = assetMap.value.get(assetMap.value.keys().next().value)
  if (
    assetMap.value.size < 2 ||
    assetValidationColumns.value.length === 0 ||
    !firstAsset.validations?.size
  ) {
    setTimeout(() => {
      store.dispatch('loadAssets').then(() => {
        setTimeout(() => {
          initialLoading.value = false
          finalize()
        }, 500)
      })
    }, 0)
  } else {
    if (!isAssetsLoading.value) initialLoading.value = false
    finalize()
    reloadEpisodeAssetsIfNeeded()
  }
})

onBeforeUnmount(() => {
  store.dispatch('clearSelectedAssets')
  if (resetTimeout) clearTimeout(resetTimeout)
})

// Head
// --------------------------------------------------------------------------

const episodeName = computed(() => {
  if (!currentEpisode.value) return ''
  if (currentEpisode.value.id === 'all') return t('main.all')
  if (currentEpisode.value.id === 'main') return t('main.main_pack')
  return currentEpisode.value.name
})

useHead({
  title: computed(() => {
    const productionName = currentProduction.value?.name || ''
    const title = `${t('assets.title')} - Kitsu`
    if (isTVShow.value) {
      return `${productionName} - ${episodeName.value} | ${title}`
    }
    return `${productionName} | ${title}`
  })
})
useHelpPage('guides/production/manage-assets/')
useAssetsTour({
  isReady: computed(() => !initialLoading.value && !isAssetsLoading.value),
  isManager: isCurrentUserManager,
  isNewModalOpen: computed(() => modals.isNewDisplayed)
})
</script>
