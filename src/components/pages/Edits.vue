<template>
  <panel-layout
    class="entities edits"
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
          class="flexrow-item phone-lead"
          ref="edit-search-field"
          :can-save="!isEditsLoading && !initialLoading"
          @change="onSearchTyped"
          @enter="onSearchChange"
          @save="saveSearchQuery"
          placeholder="ex: e01 edit=wip"
        />
        <button-simple
          class="flexrow-item"
          :title="$t('entities.build_filter.title')"
          icon="funnel"
          @click="() => (modals.isBuildFilterDisplayed = true)"
        />
        <div class="filler"></div>
        <combobox-department
          :aria-label="$t('main.department')"
          class="combobox-department flexrow-item"
          :selectable-departments="selectableDepartments('Edit')"
          :display-all-and-my-departments="true"
          :width="200"
          rounded
          v-model="selectedDepartment"
          v-if="departments.length > 0 && !isCurrentUserClient"
        />
        <combobox-display-options
          class="flexrow-item"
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
            @click="exportEntityCsv"
          />
        </import-export-menu>
        <button-simple
          class="flexrow-item create-button"
          data-tour="new-edits"
          :text="$t('edits.new_edits')"
          :title="$t('edits.new_edits')"
          icon="plus"
          @click="showNewModal"
          v-if="isCurrentUserManager"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        ref="edit-search-query-list"
        :queries="editSearchQueries"
        type="edit"
        :production-id="currentProduction?.id"
        v-if="!isEditsLoading && !initialLoading"
      />
      <error-text :text="cellSaveErrorText" v-if="cellSaveErrorText" />
      <sorting-info
        :sorting="editSorting"
        @clear-sorting="onChangeSortClicked(null)"
        v-if="editSorting?.length"
      />
      <edit-list
        ref="edit-list"
        data-tour="edits-list"
        :displayed-edits="displayedEdits"
        :is-loading="isEditsLoading || initialLoading"
        :is-error="isEditsLoadingError"
        :validation-columns="editValidationColumns"
        :department-filter="departmentFilter"
        :display-settings="displaySettings"
        @add-edits="showNewModal"
        @add-metadata="onAddMetadataClicked"
        @change-sort="onChangeSortClicked"
        @create-tasks="showCreateTasksModal"
        @delete-all-tasks="onDeleteAllTasksClicked"
        @delete-clicked="onDeleteClicked"
        @delete-metadata="onDeleteMetadataClicked"
        @edit-clicked="onEditClicked"
        @edit-metadata="onEditMetadataClicked"
        @field-changed="onFieldChanged"
        @metadata-changed="onMetadataChanged"
        @restore-clicked="onRestoreClicked"
        @scroll="saveScrollPosition"
        @keep-task-panel-open="onKeepTaskPanelOpenChanged"
      />
    </template>
    <template #side>
      <task-info
        :task="selectedTasks.values().next().value"
        entity-type="Edit"
        with-actions
        @task-removed="onTaskRemoved"
      />
    </template>

    <edit-edit-modal
      data-tour="edits-form"
      :active="modals.isNewDisplayed"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :is-deleted="errors.editDeleted"
      :edit-to-edit="editToEdit"
      @cancel="modals.isNewDisplayed = false"
      @confirm="confirmEditEdit"
    />

    <delete-modal
      :active="modals.isDeleteDisplayed"
      :delete-button-text="deleteButtonText"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="$t('edits.delete_error')"
      @cancel="modals.isDeleteDisplayed = false"
      @confirm="confirmDeleteEdit"
    />

    <confirm-modal
      :active="modals.isRestoreDisplayed"
      :confirm-button-text="$t('row_actions.restore')"
      :is-loading="loading.restore"
      :is-error="errors.restore"
      :text="restoreText"
      :error-text="$t('edits.restore_error')"
      @cancel="modals.isRestoreDisplayed = false"
      @confirm="confirmRestoreEdit"
    />

    <delete-modal
      :active="modals.isDeleteMetadataDisplayed"
      :is-loading="loading.deleteMetadata"
      :is-error="errors.deleteMetadata"
      @cancel="modals.isDeleteMetadataDisplayed = false"
      :text="$t('productions.metadata.delete_edit_text')"
      :error-text="$t('productions.metadata.delete_error')"
      @confirm="confirmDeleteMetadata"
    />

    <hard-delete-modal
      :active="modals.isDeleteAllTasksDisplayed"
      :is-loading="loading.deleteAllTasks"
      :is-error="errors.deleteAllTasks"
      :text="deleteAllTasksText"
      :error-text="$t('tasks.delete_all_error')"
      :lock-text="deleteAllTasksLockText"
      :selection-option="true"
      @cancel="modals.isDeleteAllTasksDisplayed = false"
      @confirm="confirmDeleteAllTasks"
    />

    <import-render-modal
      :active="modals.isImportRenderDisplayed"
      :is-loading="loading.importing"
      :is-error="errors.importing"
      :import-error="errors.importingError"
      :parsed-csv="parsedCSV"
      :columns="renderColumns"
      :data-matchers="dataMatchers"
      :database="importDatabase"
      :required-values="importRequiredValues"
      entity-type="Edit"
      can-create-columns
      :column-error="errors.importColumn"
      :is-pasted="Boolean(importPastedData)"
      :reserved-columns="importReservedColumns"
      @reupload="resetImport"
      @cancel="hideImportRenderModal"
      @confirm="uploadImportFile"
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
      @cancel="hideImportModal"
      @confirm="renderImport"
    />

    <create-tasks-modal
      :active="modals.isCreateTasksDisplayed"
      :is-loading="loading.creatingTasks"
      :is-loading-stay="loading.creatingTasksStay"
      :is-loading-all="loading.creatingAllTasks"
      :is-error="errors.creatingTasks"
      :title="$t('tasks.create_tasks_edit')"
      :text="$t('tasks.create_tasks_edit_explanation')"
      :error-text="$t('tasks.create_tasks_edit_failed')"
      @cancel="hideCreateTasksModal"
      @confirm="confirmCreateTasks"
      @confirm-and-stay="confirmCreateTasksAndStay"
      @confirm-all-missing="confirmCreateAllMissingTasks"
    />

    <add-metadata-modal
      :active="modals.isAddMetadataDisplayed"
      :is-loading="loading.addMetadata"
      :is-error="errors.addMetadata"
      :taken-name="errors.takenMetadataName"
      :built-in-name="errors.builtInMetadataName"
      :descriptor-to-edit="descriptorToEdit"
      :descriptors="currentProduction?.descriptors"
      entity-type="Edit"
      @cancel="closeMetadataModal"
      @confirm="confirmAddMetadata"
    />

    <add-thumbnails-modal
      ref="add-thumbnails-modal"
      active
      entity-type="Edit"
      :parent="isTVShow ? 'edits_tvshow' : 'edits'"
      :is-loading="loading.addThumbnails"
      :is-error="errors.addThumbnails"
      @cancel="hideAddThumbnailsModal"
      @confirm="confirmAddThumbnails"
      v-if="modals.isAddThumbnailsDisplayed"
    />

    <build-filter-modal
      :active="modals.isBuildFilterDisplayed"
      entity-type="edit"
      @cancel="modals.isBuildFilterDisplayed = false"
      @confirm="confirmBuildFilter"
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
import { useListTour } from '@/composables/tours/list'
import { isNotFound } from '@/lib/errors'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import EditList from '@/components/lists/EditList.vue'
import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import AddThumbnailsModal from '@/components/modals/AddThumbnailsModal.vue'
import BuildFilterModal from '@/components/modals/BuildFilterModal.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import CreateTasksModal from '@/components/modals/CreateTasksModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditEditModal from '@/components/modals/EditEditModal.vue'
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

const type = 'edit'

// State
// --------------------------------------------------------------------------

const addThumbnailsModalRef = useTemplateRef('add-thumbnails-modal')
const importModalRef = useTemplateRef('import-modal')
const listRef = useTemplateRef('edit-list')
const searchFieldRef = useTemplateRef('edit-search-field')
const searchQueryListRef = useTemplateRef('edit-search-query-list')

const initialLoading = ref(true)

// Computed
// --------------------------------------------------------------------------

const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const departments = computed(() => store.getters.departments)
const displayedEdits = computed(() => store.getters.displayedEdits)
const editMap = computed(() => store.getters.editMap)
const editSearchQueries = computed(() => store.getters.editSearchQueries)
const editSearchText = computed(() => store.getters.editSearchText)
const editSorting = computed(() => store.getters.editSorting)
const editValidationColumns = computed(() =>
  store.getters.editValidationColumns.filter(
    store.getters.clientAccess.isTaskTypeVisible
  )
)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isEditsLoading = computed(() => store.getters.isEditsLoading)
const isEditsLoadingError = computed(() => store.getters.isEditsLoadingError)
const isTVShow = computed(() => store.getters.isTVShow)
const selectedTasks = computed(() => store.getters.selectedTasks)

// Functions
// --------------------------------------------------------------------------

const reset = () => {
  initialLoading.value = true
  store.dispatch('loadEdits', err => {
    if (err) console.error(err)
    initialLoading.value = false
  })
}

const {
  applySearch,
  applySearchFromUrl,
  cellSaveErrorText,
  clearSearchAndScroll,
  clearSelection,
  closeMetadataModal,
  confirmAddMetadata,
  confirmAddThumbnails,
  confirmBuildFilter,
  confirmCreateAllMissingTasks,
  confirmCreateTasks,
  confirmCreateTasksAndStay,
  confirmDelete: confirmDeleteEdit,
  confirmDeleteAllTasks,
  confirmDeleteMetadata,
  confirmRestore: confirmRestoreEdit,
  dataMatchers,
  deleteAllTasksLockText,
  deleteAllTasksText,
  deleteButtonText,
  deleteText,
  departmentFilter,
  descriptorToEdit,
  displaySettings,
  entityToEdit: editToEdit,
  errors,
  exportEntityCsv,
  hideAddThumbnailsModal,
  hideCreateTasksModal,
  hideImportModal,
  hideImportRenderModal,
  importDatabase,
  importPastedData,
  importRequiredValues,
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
  onTaskRemoved,
  openEditModal: onEditClicked,
  optionalColumns,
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
  setSearchInUrl,
  showAddThumbnailsModal,
  showCreateTasksModal,
  showImportModal,
  uploadImportFile
} = useEntityPage({
  type,
  pageName: 'Edits',
  listRef,
  searchFieldRef,
  searchQueryListRef,
  addThumbnailsModalRef,
  importModalRef,
  reset,
  loadEntities: () => store.dispatch('loadEdits'),
  canCancel: true
})

const showNewModal = () => onEditClicked()

const reloadEpisodeEditsIfNeeded = () => {
  if (!isLoadedScopeStale()) return
  clearSearchAndScroll()
  reset()
}

// The edit map is not reactive: its size is read as the search is typed.
// Like the shot list, a long list is only searched on Enter.
const onSearchTyped = () => {
  if (editMap.value.size <= 500 || searchFieldRef.value?.getValue() === '') {
    onSearchChange()
  }
}

const onSearchChange = (clearSelectionAfter = true) => {
  if (!searchFieldRef.value) return
  const searchQuery = searchFieldRef.value.getValue() || ''
  setSearchInUrl()
  if (searchQuery.length !== 1) {
    applySearch(searchQuery)
  }
  if (clearSelectionAfter) clearSelection()
}

const confirmEditEdit = async form => {
  loading.edit = true
  errors.edit = false
  try {
    if (editToEdit.value?.id) {
      await store.dispatch('editEdit', { ...form, id: editToEdit.value.id })
    } else {
      await store.dispatch('newEdit', form)
    }
    modals.isNewDisplayed = false
    applySearchFromUrl(false)
  } catch (err) {
    console.error(err)
    errors.edit = true
    errors.editDeleted = isNotFound(err)
  } finally {
    loading.edit = false
  }
}

const onFieldChanged = async ({ entry, fieldName, value }) => {
  const isSaved = await saveCell(entry, () =>
    store.dispatch('editEdit', {
      id: entry.id,
      description: entry.description,
      [fieldName]: value
    })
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

watch(isEditsLoading, isLoading => {
  if (isLoading) return
  const search = route.query.search
  const searchQuery = search?.length > 0 ? `${search}` : ''
  initialLoading.value = false
  searchFieldRef.value.setValue(searchQuery)
  nextTick(() => {
    applySearch(searchQuery)
  })
  setScrollPosition()
})

// Lifecycle
// --------------------------------------------------------------------------

store.dispatch('setLastProductionScreen', 'edits')

onMounted(() => {
  if (editSearchText.value.length > 0) {
    searchFieldRef.value?.setValue(editSearchText.value)
  }
  setScrollPosition()
  const finalize = () => {
    if (listRef.value) {
      applySearchFromUrl()
      setScrollPosition()
      listRef.value.selectTaskFromQuery()
    }
  }

  const firstEdit = editMap.value.get(editMap.value.keys().next().value)
  if (
    editMap.value.size < 2 ||
    (editValidationColumns.value.length > 0 && !firstEdit.validations)
  ) {
    setTimeout(() => {
      store.dispatch('loadEdits').then(() => {
        setTimeout(() => {
          initialLoading.value = false
          finalize()
        }, 200)
      })
    }, 0)
  } else {
    if (!isEditsLoading.value) initialLoading.value = false
    finalize()
    reloadEpisodeEditsIfNeeded()
  }
})

onBeforeUnmount(() => {
  store.dispatch('clearSelectedEdits')
})

// Head
// --------------------------------------------------------------------------

useHead({
  title: computed(() => {
    const productionName = currentProduction.value?.name || ''
    const title = `${t('edits.title')} - Kitsu`
    if (isTVShow.value) {
      const episodeName = currentEpisode.value
        ? currentEpisode.value.name || t('main.all')
        : ''
      return `${productionName} - ${episodeName} | ${title}`
    }
    return `${productionName} ${title}`
  })
})
useHelpPage('guides/review-publishing/manage-edits/')
useListTour({
  id: 'edits',
  isReady: computed(() => !isEditsLoading.value && !initialLoading.value),
  canCreate: isCurrentUserManager,
  isFormOpen: computed(() => modals.isNewDisplayed)
})
</script>
