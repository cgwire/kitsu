<template>
  <div class="columns fixed-page">
    <div class="column main-column">
      <div class="sequences page">
        <div class="sequence-list-header page-header">
          <div class="flexrow">
            <search-field
              ref="sequence-search-field"
              :can-save="!isLoading && !initialLoading && !isLoadingError"
              @change="onSearchChange"
              @save="saveSearchQuery"
              placeholder="ex: e01 sequence=wip"
            />
            <button-simple
              class="flexrow-item"
              :title="$t('entities.build_filter.title')"
              icon="funnel"
              @click="() => (modals.isBuildFilterDisplayed = true)"
            />
            <div class="filler"></div>
            <div class="flexrow flexrow-item">
              <combobox-department
                :aria-label="$t('main.department')"
                class="combobox-department flexrow-item"
                :selectable-departments="selectableDepartments('Sequence')"
                :display-all-and-my-departments="true"
                rounded
                v-model="selectedDepartment"
                v-if="departments.length > 0 && !isCurrentUserClient"
              />
              <combobox-display-options
                class="flexrow-item"
                :type="type"
                v-model="displaySettings"
              />
            </div>
            <div class="flexrow" v-if="isCurrentUserManager">
              <button-simple
                class="flexrow-item"
                :title="$t('main.csv.import_file')"
                icon="import"
                @click="showImportModal"
              />
              <button-simple
                class="flexrow-item"
                icon="export"
                :title="$t('main.csv.export_file')"
                @click="exportEntityCsv"
              />
              <button-simple
                class="flexrow-item"
                data-tour="new-sequences"
                :text="$t('sequences.new_sequences')"
                icon="plus"
                @click="showNewModal"
              />
            </div>
          </div>

          <div class="query-list mt1">
            <search-query-list
              ref="sequence-search-query-list"
              :queries="sequenceSearchQueries"
              type="sequence"
              :production-id="currentProduction?.id"
              v-if="!isLoading && !initialLoading && !isLoadingError"
            />
          </div>
          <error-text :text="cellSaveErrorText" v-if="cellSaveErrorText" />
        </div>

        <sorting-info
          :sorting="sequenceSorting"
          @clear-sorting="onChangeSortClicked(null)"
          v-if="sequenceSorting?.length"
        />
        <sequence-list
          data-tour="sequences-list"
          ref="sequence-list"
          :display-settings="displaySettings"
          :displayed-sequences="displayedSequences"
          :is-loading="isLoading || initialLoading"
          :is-error="isLoadingError"
          :validation-columns="validationColumns"
          :department-filter="departmentFilter"
          @add-metadata="onAddMetadataClicked"
          @add-sequences="showNewModal"
          @change-sort="onChangeSortClicked"
          @create-tasks="showCreateTasksModal"
          @delete-all-tasks="onDeleteAllTasksClicked"
          @delete-clicked="onDeleteClicked"
          @delete-metadata="onDeleteMetadataClicked"
          @edit-clicked="onEditClicked"
          @edit-metadata="onEditMetadataClicked"
          @field-changed="onFieldChanged"
          @metadata-changed="onMetadataChanged"
          @scroll="onListScroll"
          @keep-task-panel-open="onKeepTaskPanelOpenChanged"
        />
      </div>
    </div>

    <div
      id="side-column"
      class="column side-column"
      v-show="isTaskSidePanelOpen"
    >
      <task-info
        :task="selectedTasks.values().next().value"
        entity-type="Sequence"
        with-actions
        @task-removed="onTaskRemoved"
      />
    </div>

    <delete-modal
      :active="modals.isDeleteMetadataDisplayed"
      :is-loading="loading.deleteMetadata"
      :is-error="errors.deleteMetadata"
      :text="$t('productions.metadata.delete_sequence_text')"
      :error-text="$t('productions.metadata.delete_error')"
      @cancel="modals.isDeleteMetadataDisplayed = false"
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

    <create-tasks-modal
      :active="modals.isCreateTasksDisplayed"
      :is-loading="loading.creatingTasks"
      :is-loading-stay="loading.creatingTasksStay"
      :is-loading-all="loading.creatingAllTasks"
      :is-error="errors.creatingTasks"
      :title="$t('tasks.create_tasks_sequence')"
      :text="$t('tasks.create_tasks_sequence_explanation')"
      :error-text="$t('tasks.create_tasks_sequence_failed')"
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
      entity-type="Sequence"
      @cancel="closeMetadataModal"
      @confirm="confirmAddMetadata"
    />

    <add-thumbnails-modal
      entity-type="Sequence"
      parent="sequences"
      :active="modals.isAddThumbnailsDisplayed"
      :is-loading="loading.addThumbnails"
      :is-error="errors.addThumbnails"
      @cancel="hideAddThumbnailsModal"
      @confirm="confirmAddThumbnails"
      v-if="false"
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
      entity-type="Sequence"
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
      :generic-columns="genericColumns"
      @cancel="hideImportModal"
      @confirm="renderImport"
    />

    <build-filter-modal
      :active="modals.isBuildFilterDisplayed"
      entity-type="sequence"
      @cancel="modals.isBuildFilterDisplayed = false"
      @confirm="confirmBuildFilter"
    />

    <edit-sequence-modal
      data-tour="sequences-form"
      :active="modals.isNewDisplayed"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :is-deleted="errors.editDeleted"
      :sequence-to-edit="sequenceToEdit"
      @cancel="modals.isNewDisplayed = false"
      @confirm="confirmEditSequence"
    />

    <hard-delete-modal
      :active="modals.isDeleteDisplayed"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="$t('sequences.delete_error')"
      :lock-text="sequenceToDelete ? sequenceToDelete.name : ''"
      @cancel="modals.isDeleteDisplayed = false"
      @confirm="confirmDeleteSequence"
    />
  </div>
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
import { useStore } from 'vuex'

import {
  GENERIC_IMPORT_COLUMNS as genericColumns,
  useEntityPage
} from '@/composables/entityPage'
import { useHelpPage } from '@/composables/helpPage'
import { useListTour } from '@/composables/tours/list'
import { isNotFound, logRequestFailure } from '@/lib/errors'

import SequenceList from '@/components/lists/SequenceList.vue'
import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import AddThumbnailsModal from '@/components/modals/AddThumbnailsModal.vue'
import BuildFilterModal from '@/components/modals/BuildFilterModal.vue'
import CreateTasksModal from '@/components/modals/CreateTasksModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditSequenceModal from '@/components/modals/EditSequenceModal.vue'
import HardDeleteModal from '@/components/modals/HardDeleteModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxDisplayOptions from '@/components/widgets/ComboboxDisplayOptions.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import SortingInfo from '@/components/widgets/SortingInfo.vue'

const { t } = useI18n()
const store = useStore()

const type = 'sequence'

// State
// --------------------------------------------------------------------------

const importModalRef = useTemplateRef('import-modal')
const listRef = useTemplateRef('sequence-list')
const searchFieldRef = useTemplateRef('sequence-search-field')
const searchQueryListRef = useTemplateRef('sequence-search-query-list')

const initialLoading = ref(true)
// No store action flags a load of this list or its failure.
const isLoading = ref(false)
const isLoadingError = ref(false)
let lastLoadId = 0

// Computed
// --------------------------------------------------------------------------

const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const currentSection = computed(() => store.getters.currentSection)
const departments = computed(() => store.getters.departments)
const displayedSequences = computed(() => store.getters.displayedSequences)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isTVShow = computed(() => store.getters.isTVShow)
const selectedTasks = computed(() => store.getters.selectedTasks)
const sequenceMap = computed(() => store.getters.sequenceMap)
const sequenceSearchQueries = computed(
  () => store.getters.sequenceSearchQueries
)
const sequenceSorting = computed(() => store.getters.sequenceSorting)
const sequenceValidationColumns = computed(
  () => store.getters.sequenceValidationColumns
)
// After a failed load, the store still holds the columns of the production
// left.
const validationColumns = computed(() =>
  isLoadingError.value ? [] : sequenceValidationColumns.value
)
const user = computed(() => store.getters.user)

// Functions
// --------------------------------------------------------------------------

const loadList = () => {
  const loadId = ++lastLoadId
  isLoading.value = true
  isLoadingError.value = false
  return store
    .dispatch('loadSequencesWithTasks')
    .catch(err => {
      // An older load may fail after a newer one, of this production or of
      // another, succeeded.
      if (loadId === lastLoadId) isLoadingError.value = true
      logRequestFailure(err)
    })
    .finally(() => {
      if (loadId === lastLoadId) isLoading.value = false
    })
}

const reset = () => {
  initialLoading.value = false
  loadList()
}

const {
  applySearchFromUrl,
  cellSaveErrorText,
  clearSearchAndScroll,
  closeMetadataModal,
  confirmAddMetadata,
  confirmAddThumbnails,
  confirmBuildFilter,
  confirmCreateAllMissingTasks,
  confirmCreateTasks,
  confirmCreateTasksAndStay,
  confirmDelete: confirmDeleteSequence,
  confirmDeleteAllTasks,
  confirmDeleteMetadata,
  dataMatchers,
  deleteAllTasksLockText,
  deleteAllTasksText,
  deleteText,
  departmentFilter,
  descriptorToEdit,
  displaySettings,
  entityToDelete: sequenceToDelete,
  entityToEdit: sequenceToEdit,
  errors,
  exportEntityCsv,
  hideAddThumbnailsModal,
  hideCreateTasksModal,
  hideImportModal,
  hideImportRenderModal,
  importDatabase,
  importRequiredValues,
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
  onSearchChange,
  onTaskRemoved,
  openEditModal: onEditClicked,
  optionalColumns,
  parsedCSV,
  renderColumns,
  renderImport,
  resetImport,
  saveCell,
  saveScrollPosition,
  saveSearchQuery,
  selectableDepartments,
  selectedDepartment,
  setScrollPosition,
  showCreateTasksModal,
  showImportModal,
  uploadImportFile
} = useEntityPage({
  type,
  pageName: 'Sequences',
  listRef,
  searchFieldRef,
  searchQueryListRef,
  importModalRef,
  reset,
  loadEntities: loadList
})

const showNewModal = () => onEditClicked()

// Hiding the rows during a load scrolls the list back to the top.
const onListScroll = position => {
  if (!isLoading.value) saveScrollPosition(position)
}

const clearListAndReset = () => {
  clearSearchAndScroll()
  initialLoading.value = false
  reset()
}

const reloadEpisodeSequencesIfNeeded = () => {
  if (isLoadedScopeStale()) clearListAndReset()
}

const confirmEditSequence = async form => {
  loading.edit = true
  errors.edit = false
  try {
    if (form.id) {
      await store.dispatch('editSequence', form)
      applySearchFromUrl(false)
    } else {
      await store.dispatch('newSequence', {
        ...form,
        project_id: currentProduction.value.id,
        ...(currentEpisode.value ? { episode_id: currentEpisode.value.id } : {})
      })
    }
    modals.isNewDisplayed = false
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
    store.dispatch('editSequence', { id: entry.id, [fieldName]: value })
  )
  if (isSaved) applySearchFromUrl(false)
}

// Watchers
// --------------------------------------------------------------------------

watch(currentProduction, clearListAndReset)
watch(currentEpisode, clearListAndReset)
watch(currentSection, reloadEpisodeSequencesIfNeeded)

watch(isLoading, () => {
  if (isLoading.value) return
  initialLoading.value = false
  // The rows come back with the next render: the list can scroll then.
  nextTick(() => {
    applySearchFromUrl()
    setScrollPosition()
  })
})

// Lifecycle
// --------------------------------------------------------------------------

store.dispatch('setLastProductionScreen', 'sequences')

onMounted(() => {
  setScrollPosition()
  if (!isCurrentUserManager.value && user.value.departments.length > 0) {
    selectedDepartment.value = 'MY_DEPARTMENTS'
    departmentFilter.value = user.value.departments
  } else {
    departmentFilter.value = []
  }

  const finalize = () => {
    initialLoading.value = false
    if (listRef.value) {
      setScrollPosition()
      listRef.value.selectTaskFromQuery()
      setTimeout(() => {
        applySearchFromUrl()
      }, 200)
    }
  }

  if (
    sequenceMap.value.size < 1 ||
    sequenceValidationColumns.value.length === 0 ||
    sequenceMap.value.values().next().value?.project_id !==
      currentProduction.value.id
  ) {
    loadList().then(() => {
      initialLoading.value = false
      finalize()
    })
  } else {
    finalize()
    reloadEpisodeSequencesIfNeeded()
  }
})

onBeforeUnmount(() => {
  store.dispatch('clearSelectedSequences')
})

// Head
// --------------------------------------------------------------------------

useHead({
  title: computed(() => {
    const productionName = currentProduction.value?.name || ''
    const title = `${t('sequences.title')} - Kitsu`
    if (isTVShow.value) {
      return `${productionName} - ${currentEpisode.value?.name || ''} | ${title}`
    }
    return `${productionName} | ${title}`
  })
})
useHelpPage('guides/production-structure/manage-sequences/')
useListTour({
  id: 'sequences',
  isReady: computed(() => !isLoading.value && !initialLoading.value),
  canCreate: isCurrentUserManager,
  isFormOpen: computed(() => modals.isNewDisplayed)
})
</script>

<style lang="scss" scoped>
.data-list {
  margin-top: 0;
}

.page-header {
  margin-bottom: 1em;
}

.sequences {
  display: flex;
  flex-direction: column;
}

.columns {
  display: flex;
  flex-direction: row;
  padding: 0;
}

.column {
  overflow-y: auto;
  padding: 0;
}
</style>
