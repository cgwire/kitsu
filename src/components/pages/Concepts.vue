<template>
  <panel-layout
    class="concepts"
    :class="{ 'drawer-open': isDrawerOpen }"
    :filters-shown="showExtraFilters"
    phone-fold
    plain-side
    side
    @dragover="onFileDragover"
  >
    <template #filters>
      <div class="filters" :class="{ folded: !showExtraFilters }">
        <combobox-status
          class="phone-keep"
          :label="$t('main.status')"
          :task-status-list="taskStatusList"
          v-model="filters.taskStatusId"
        />
        <span class="field phone-lead">
          <label class="label">
            {{ $t('concepts.fields.publisher') }}
          </label>
          <people-field
            small
            :people="publishers"
            v-model="filters.publisher"
          />
        </span>
        <combobox
          class="extra-filter"
          :label="$t('concepts.fields.asset_type')"
          :options="assetTypeOptions"
          v-model="filters.assetTypeId"
        />
        <span class="field extra-filter">
          <label class="label">
            {{ $t('concepts.fields.asset') }}
          </label>
          <multiselect
            class="asset-filter"
            label="name"
            track-by="id"
            :allow-empty="false"
            :model-value="selectedAssetOption"
            :options="assetOptions"
            :show-labels="false"
            @update:model-value="filters.assetId = $event.id"
          >
            <template #noResult></template>
          </multiselect>
        </span>
        <combobox
          class="extra-filter"
          :label="$t('main.sorted_by')"
          locale-key-prefix="concepts.fields."
          :options="sortByOptions"
          v-model="filters.sortBy"
        />
        <filters-toggle
          :count="extraFilterCount"
          :resettable="hasFilters"
          v-model="showExtraFilters"
          @reset="resetFilters"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        :groups="conceptsSearchFilterGroups"
        :is-group-enabled="true"
        :kept-query-keys="FOLDER_PARAMS"
        :queries="conceptsSearchQueries"
        type="concepts"
        with-route-query
      />
      <table-info
        :is-loading="loading.loadingConcepts"
        :is-error="errors.loadingConcepts"
        v-if="loading.loadingConcepts || errors.loadingConcepts"
      />
      <div class="concept-panel" v-else>
        <div
          class="drop-mask"
          @drop="onFileDrop"
          @dragover="onFileDragover"
          @dragleave="onFileDragLeave"
          v-if="isDraggingFile"
        >
          {{ $t('concepts.drop_new_concepts') }}
        </div>
        <div class="folder-bar">
          <nav class="folder-path">
            <router-link
              :class="{ 'drop-target': dropTargetId === ROOT }"
              :to="{ query: folderQuery(null) }"
              @dragover="onFolderDragOver(null, $event)"
              @dragleave="onFolderDragLeave"
              @drop="onFolderDrop(null, $event)"
            >
              {{ $t('concepts.title') }}
            </router-link>
            <span>/</span>
            <span class="current-folder" v-if="currentFolder">
              {{ currentFolder.name }}
            </span>
          </nav>
          <span class="filler"></span>
          <button-simple
            class="new-folder"
            icon="plus"
            :text="$t('concepts.folders.new')"
            @click="openFolderModal(null)"
            v-if="isFolderManager && !currentFolder"
          />
          <template v-if="isFolderManager && currentFolder">
            <button-simple
              class="rename-folder"
              icon="edit"
              :title="$t('concepts.folders.rename')"
              @click="openFolderModal(currentFolder)"
            />
            <button-simple
              class="delete-folder"
              icon="trash"
              :title="$t('concepts.folders.delete')"
              @click="openDeleteFolderModal"
            />
          </template>
          <button-simple
            class="add-concepts"
            icon="image"
            :disabled="isUploading"
            :text="$t('concepts.add_new_concept')"
            @click="openAddConceptModal"
          />
        </div>
        <div
          class="upload-status"
          :class="{ 'is-error': upload.isError }"
          role="status"
          v-if="upload.total"
        >
          <span>
            {{
              upload.isError
                ? $t('concepts.add_concept_error')
                : $t('concepts.uploading')
            }}
          </span>
          <span class="upload-file" :title="upload.fileName">
            {{ upload.fileName }}
          </span>
          <div class="upload-bar">
            <div class="fill" :style="{ width: `${uploadPercent}%` }"></div>
          </div>
          <span class="upload-count">
            {{ upload.done }} / {{ upload.total }}
          </span>
          <button-simple
            class="dismiss-upload"
            icon="remove"
            is-thin
            :title="$t('main.close')"
            @click="upload.total = 0"
            v-if="upload.isError"
          />
        </div>
        <div
          class="concept-list pb1"
          v-if="filteredConcepts.length || shownFolders.length"
        >
          <ul class="folders" v-if="shownFolders.length">
            <li
              :key="folder.id"
              @dragover="onFolderDragOver(folder.id, $event)"
              @dragleave="onFolderDragLeave"
              @drop="onFolderDrop(folder.id, $event)"
              v-for="folder in shownFolders"
            >
              <router-link :to="{ query: folderQuery(folder.id) }">
                <concept-folder-tile
                  :count="nbConceptsByFolder.get(folder.id) ?? 0"
                  :highlighted="dropTargetId === folder.id"
                  :name="folder.name"
                />
              </router-link>
            </li>
          </ul>
          <ul class="items" v-if="filteredConcepts.length">
            <li
              class="item"
              :draggable="isFolderManager"
              :key="concept.id"
              @dragstart="onConceptDragStart(concept, $event)"
              @dragend="onConceptDragEnd"
              v-for="concept in filteredConcepts"
            >
              <concept-card
                :concept="concept"
                :selected="isSelected(concept)"
                @click="
                  onSelectConcept(concept, $event.ctrlKey || $event.metaKey)
                "
              />
            </li>
          </ul>
        </div>
        <div
          class="empty-concepts"
          role="button"
          tabindex="0"
          @click="openAddConceptModal"
          @keydown.enter.prevent="openAddConceptModal"
          v-else
        >
          <image-icon :size="48" />
          <strong>
            {{
              currentFolder
                ? $t('concepts.folders.empty')
                : $t('concepts.empty')
            }}
          </strong>
          <span>{{ $t('concepts.drop_new_concepts') }}</span>
        </div>
      </div>
    </template>

    <add-preview-modal
      ref="add-preview-modal"
      :active="modals.addConcept"
      :extensions="imgExtensions"
      is-concept
      message=""
      @cancel="closeAddConceptModal"
      @confirm="confirmAddConceptModal"
    />

    <edit-concept-folder-modal
      :active="modals.editFolder"
      :folder-to-edit="folderToEdit"
      :is-error="errors.editingFolder"
      :is-loading="loading.editingFolder"
      @cancel="modals.editFolder = false"
      @confirm="confirmFolderModal"
    />

    <delete-modal
      :active="modals.deleteFolder"
      :error-text="$t('concepts.folders.delete_error')"
      :is-error="errors.deletingFolder"
      :is-loading="loading.deletingFolder"
      :text="deleteFolderText"
      @cancel="modals.deleteFolder = false"
      @confirm="confirmDeleteFolder"
    />

    <div
      class="drawer-backdrop"
      :class="{ 'is-open': isDrawerOpen }"
      @click="clearSelection"
    ></div>

    <template #side>
      <side-panel-close @click="clearSelection" />
      <task-info entity-type="Concept" :task="currentTask" with-actions>
        <template #selection>
          <ul class="selected-concepts">
            <li :key="concept.id" v-for="concept in selectedConcepts.values()">
              <concept-card
                compact
                :concept="concept"
                @click="onSelectConcept(concept, true)"
              />
            </li>
          </ul>
        </template>
      </task-info>
    </template>
  </panel-layout>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { ImageIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import { firstBy } from 'thenby'
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import Multiselect from 'vue-multiselect'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { pauseEvent } from '@/composables/dom'
import { useHelpPage } from '@/composables/helpPage'
import { logRequestFailure } from '@/lib/errors'
import files from '@/lib/files'
import func from '@/lib/func'
import {
  hasPreviewFilePicture,
  isPreviewFileStatus,
  latestPreviewFileStatus
} from '@/lib/preview'
import { toSortedQueryString } from '@/lib/query'
import { sortAssets, sortByName, sortPeople } from '@/lib/sorting'
import assetsStore from '@/store/modules/assets'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import AddPreviewModal from '@/components/modals/AddPreviewModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditConceptFolderModal from '@/components/modals/EditConceptFolderModal.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ConceptCard from '@/components/widgets/ConceptCard.vue'
import ConceptFolderTile from '@/components/widgets/ConceptFolderTile.vue'
import FiltersToggle from '@/components/widgets/FiltersToggle.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()

const socket = getCurrentInstance().appContext.config.globalProperties.$socket

const DEFAULT_SORT = 'created_at'
// The parameters a change of folder rewrites: the folder and the concepts
// it held.
const FOLDER_PARAMS = ['concept-id', 'concept-preview', 'folder']
const NO_LINK = 'none'
const ROOT = 'root'
const imgExtensions = files.IMG_EXTENSIONS_STRING
const sortByOptions = [DEFAULT_SORT, 'updated_at', 'last_comment_date'].map(
  name => ({ label: name, value: name })
)

// State
// --------------------------------------------------------------------------
const addPreviewModalRef = useTemplateRef('add-preview-modal')

// Query updates wait for each other: two of them in the same tick would
// both start from the same query and the last one would drop the first.
let queryUpdates = Promise.resolve()
// the query the page wrote last, as one string
let writtenQuery = null

// The concepts of a card drag, read on the folder the drag ends on: the
// drag data is not readable before the drop.
const draggedConceptIds = ref([])
const showExtraFilters = ref(false)
const dropTargetId = ref(null)
const folderToEdit = ref(null)
const isDraggingFile = ref(false)

const errors = reactive({
  deletingFolder: false,
  editingFolder: false,
  loadingConcepts: false
})
// The query carries the filters, so a link opens the page as it was shared.
// A filter missing from it is unset: a saved search replaces them all.
const filtersFromQuery = query => ({
  assetId: query.asset ?? '',
  assetTypeId: query['asset-type'] ?? '',
  publisher: store.getters.personMap.get(query.publisher) ?? null,
  sortBy: query.sort ?? DEFAULT_SORT,
  taskStatusId: query.status ?? null
})
const filters = reactive(filtersFromQuery(route.query))
const loading = reactive({
  deletingFolder: false,
  editingFolder: false,
  loadingConcepts: false
})
// The files of the last upload: sent one at a time, the cards land in the
// grid as they go.
const upload = reactive({
  done: 0,
  fileName: '',
  filePercent: 0,
  isError: false,
  total: 0
})
const modals = reactive({
  addConcept: false,
  deleteFolder: false,
  editFolder: false
})

// Computed
// --------------------------------------------------------------------------
const conceptFolders = computed(() => store.getters.conceptFolders)
const concepts = computed(() => store.getters.concepts)
const previewFileIdToShow = computed(() => store.getters.previewFileIdToShow)
const previewFileStatusMap = computed(() => store.getters.previewFileStatusMap)
const currentProduction = computed(() => store.getters.currentProduction)
const personMap = computed(() => store.getters.personMap)
const selectedConcepts = computed(() => store.getters.selectedConcepts)
const taskStatusMap = computed(() => store.getters.taskStatusMap)

// The assets at least one concept is linked to. The asset cache is not
// reactive: it is read here, behind the concepts loaded after the assets.
const linkedAssets = computed(() =>
  sortAssets(
    [...new Set(concepts.value.flatMap(getLinks))]
      .map(assetId => assetsStore.cache.assetMap.get(assetId))
      .filter(Boolean)
  )
)

const assetTypeOptions = computed(() => [
  { label: t('main.all'), value: '' },
  ...sortByName(
    [...new Set(linkedAssets.value.map(asset => asset.asset_type_id))].map(
      id => ({
        id,
        name: linkedAssets.value.find(asset => asset.asset_type_id === id)
          .asset_type_name
      })
    )
  ).map(type => ({ label: type.name, value: type.id }))
])

// Without a type, the full name tells two assets of the same name apart.
const assetOptions = computed(() => [
  { id: '', name: t('main.all') },
  ...(filters.assetTypeId || concepts.value.every(hasLinks)
    ? []
    : [{ id: NO_LINK, name: t('concepts.actions.empty') }]),
  ...linkedAssets.value
    .filter(
      asset =>
        !filters.assetTypeId || asset.asset_type_id === filters.assetTypeId
    )
    .map(asset => ({
      id: asset.id,
      name: filters.assetTypeId ? asset.name : asset.full_name
    }))
])

const selectedAssetOption = computed(() =>
  assetOptions.value.find(option => option.id === filters.assetId)
)

const isFolderManager = computed(
  () =>
    store.getters.isCurrentUserManager || store.getters.isCurrentUserSupervisor
)

// A folder id the production does not carry (deleted folder, old link)
// shows the root.
const currentFolder = computed(
  () =>
    conceptFolders.value.find(folder => folder.id === route.query.folder) ??
    null
)

const shownFolders = computed(() =>
  currentFolder.value ? [] : conceptFolders.value
)

const deleteFolderText = computed(() =>
  t('concepts.folders.delete_text', { name: currentFolder.value?.name })
)

// The concepts the filters keep, whatever their folder.
const matchingConcepts = computed(() =>
  concepts.value
    .filter(isLinkedToFilteredType)
    .filter(isLinkedToFilteredAsset)
    .filter(
      concept =>
        !filters.taskStatusId ||
        concept.tasks[0]?.task_status_id === filters.taskStatusId
    )
    .filter(
      concept =>
        !filters.publisher || concept.created_by === filters.publisher.id
    )
)

const filteredConcepts = computed(() =>
  matchingConcepts.value
    .filter(
      concept => getFolderId(concept) === (currentFolder.value?.id ?? null)
    )
    .sort(firstBy(filters.sortBy, -1).thenBy('created_at', -1))
)

const nbConceptsByFolder = computed(() =>
  matchingConcepts.value.reduce(
    (counts, concept) =>
      counts.set(concept.parent_id, (counts.get(concept.parent_id) ?? 0) + 1),
    new Map()
  )
)

const publishers = computed(() => {
  const personIds = new Set(concepts.value.map(concept => concept.created_by))
  return sortPeople(
    [...personIds]
      .map(personId => personMap.value.get(personId))
      .filter(Boolean)
  )
})

const isDrawerOpen = computed(() => selectedConcepts.value.size > 0)

const conceptsSearchFilterGroups = computed(
  () => store.getters.conceptsSearchFilterGroups
)
const conceptsSearchQueries = computed(
  () => store.getters.conceptsSearchQueries
)

// the filters the narrow layouts fold: the sort is not one
const extraFilterCount = computed(
  () => [filters.assetTypeId, filters.assetId].filter(Boolean).length
)

const hasFilters = computed(
  () =>
    extraFilterCount.value > 0 ||
    Boolean(filters.publisher || filters.taskStatusId)
)
const isUploading = computed(
  () => upload.done < upload.total && !upload.isError
)
const uploadProgress = computed(() => store.getters.uploadProgress)
const uploadPercent = computed(
  () => ((upload.done + upload.filePercent / 100) / upload.total) * 100
)

const singleSelectedId = computed(() =>
  selectedConcepts.value.size === 1
    ? selectedConcepts.value.keys().next().value
    : null
)

const currentConcept = computed(() =>
  selectedConcepts.value.size === 1
    ? selectedConcepts.value.values().next().value
    : null
)

const currentTask = computed(() => currentConcept.value?.tasks?.[0])

const taskStatusList = computed(() => [
  {
    id: null,
    color: '#999',
    name: t('main.all'),
    short_name: t('main.all')
  },
  ...sortByName(
    [...taskStatusMap.value.values()].filter(status => status.for_concept)
  )
])

// Functions
// --------------------------------------------------------------------------
const getLinks = concept => concept.entity_concept_links ?? []

const hasLinks = concept => getLinks(concept).length > 0

const isLinkedToFilteredType = concept =>
  !filters.assetTypeId ||
  getLinks(concept).some(
    assetId =>
      assetsStore.cache.assetMap.get(assetId)?.asset_type_id ===
      filters.assetTypeId
  )

const isLinkedToFilteredAsset = concept => {
  if (!filters.assetId) return true
  if (filters.assetId === NO_LINK) return !hasLinks(concept)
  return getLinks(concept).includes(filters.assetId)
}

// A concept whose folder is gone stays reachable from the root.
const getFolderId = concept =>
  conceptFolders.value.some(folder => folder.id === concept.parent_id)
    ? concept.parent_id
    : null

// The full screen preview modal shows pictures only: movies play in their
// card. Zou answers 404 for the picture of a preview it is still processing.
const hasBrowsablePicture = concept =>
  Boolean(concept.preview_file_id) &&
  concept.preview_file_extension !== 'mp4' &&
  hasPreviewFilePicture(
    latestPreviewFileStatus(
      concept.preview_file_status,
      previewFileStatusMap.value?.get(concept.preview_file_id)
    )
  )

const setQuery = patch => {
  queryUpdates = queryUpdates
    .then(() => {
      const query = Object.fromEntries(
        Object.entries({ ...route.query, ...patch }).filter(
          ([, value]) => value
        )
      )
      writtenQuery = toSortedQueryString(query)
      return router.replace({ query })
    })
    .catch(console.error)
}

const resetFilters = () => {
  Object.assign(filters, {
    assetId: '',
    assetTypeId: '',
    publisher: null,
    taskStatusId: null
  })
}

// Changing folder leaves the concept behind, not the filters.
const folderQuery = folderId => {
  const query = Object.fromEntries(
    Object.entries(route.query).filter(([key]) => !FOLDER_PARAMS.includes(key))
  )
  return folderId ? { ...query, folder: folderId } : query
}

// A link may name the concept of the side panel (concept-id) and the one
// shown in full screen (concept-preview): both wait for the concepts, then
// for the folder that holds them.
const applyConceptQuery = () => {
  if (loading.loadingConcepts || errors.loadingConcepts) return
  const params = ['concept-id', 'concept-preview']
  const [selected, linked] = params.map(param =>
    concepts.value.find(concept => concept.id === route.query[param])
  )
  const previewed = linked && hasBrowsablePicture(linked) ? linked : undefined
  const unknownParams = params.filter(
    (param, index) => route.query[param] && ![selected, previewed][index]
  )
  if (unknownParams.length) {
    setQuery(Object.fromEntries(unknownParams.map(param => [param, ''])))
  }
  const located = previewed ?? selected
  if (!located) return
  if (getFolderId(located) !== (currentFolder.value?.id ?? null)) {
    setQuery({ folder: getFolderId(located) ?? '' })
    return
  }
  if (selected && singleSelectedId.value !== selected.id) {
    onSelectConcept(selected)
  }
  if (
    previewed?.preview_file_id &&
    previewFileIdToShow.value !== previewed.preview_file_id
  ) {
    store.commit('SHOW_PREVIEW_FILE', previewed.preview_file_id)
  }
}

const refreshConcepts = async () => {
  loading.loadingConcepts = true
  errors.loadingConcepts = false
  try {
    await store.dispatch('loadAssets', { all: true })
    await store.dispatch('loadConcepts')
    await store.dispatch('loadConceptFolders')
  } catch (err) {
    console.error(err)
    errors.loadingConcepts = true
  }
  loading.loadingConcepts = false
}

const isSelected = concept => selectedConcepts.value.has(concept.id)

const onSelectConcept = (concept, isMultipleSelection = false) => {
  const selection = isMultipleSelection
    ? new Map(selectedConcepts.value)
    : new Map()
  if (
    (isMultipleSelection && isSelected(concept)) ||
    (!isMultipleSelection && concept === currentConcept.value)
  ) {
    selection.delete(concept.id)
  } else {
    selection.set(concept.id, concept)
  }
  store.dispatch('clearSelectedConcepts')
  store.dispatch('addSelectedConcepts', selection)

  store.dispatch('clearSelectedTasks')
  if (currentTask.value) {
    store.dispatch('addSelectedTask', currentTask.value)
  }
}

// One upload at a time: the modal stays shut while files are being sent.
const openAddConceptModal = () => {
  modals.addConcept = !isUploading.value
}

const closeAddConceptModal = () => {
  modals.addConcept = false
}

const confirmAddConceptModal = async forms => {
  closeAddConceptModal()
  Object.assign(upload, { done: 0, isError: false, total: forms.length })
  const parentId = currentFolder.value?.id ?? null
  try {
    // Each concept creation is several requests (entity, task, preview):
    // one file at a time avoids hammering the server.
    await func.runPromiseMapAsSeries(forms, async form => {
      Object.assign(upload, {
        fileName: form.get('file')?.name ?? '',
        filePercent: 0
      })
      await store.dispatch('newConcept', { form, parentId })
      Object.assign(upload, { done: upload.done + 1, filePercent: 0 })
    })
    upload.total = 0
  } catch (err) {
    upload.isError = true
    logRequestFailure(err)
  }
}

const openFolderModal = folder => {
  folderToEdit.value = folder
  errors.editingFolder = false
  modals.editFolder = true
}

const confirmFolderModal = async name => {
  loading.editingFolder = true
  errors.editingFolder = false
  try {
    await (folderToEdit.value
      ? store.dispatch('editConceptFolder', { id: folderToEdit.value.id, name })
      : store.dispatch('newConceptFolder', name))
    modals.editFolder = false
  } catch (err) {
    console.error(err)
    errors.editingFolder = true
  }
  loading.editingFolder = false
}

const openDeleteFolderModal = () => {
  errors.deletingFolder = false
  modals.deleteFolder = true
}

const confirmDeleteFolder = async () => {
  loading.deletingFolder = true
  errors.deletingFolder = false
  try {
    await store.dispatch('deleteConceptFolder', currentFolder.value)
    modals.deleteFolder = false
    router.push({ query: folderQuery(null) })
  } catch (err) {
    console.error(err)
    errors.deletingFolder = true
  }
  loading.deletingFolder = false
}

const clearSelection = () => {
  store.dispatch('clearSelectedConcepts')
  store.dispatch('clearSelectedTasks')
}

const reset = () => {
  clearSelection()
  refreshConcepts()
}

const onFileDrop = async event => {
  pauseEvent(event)
  const droppedFiles = event.dataTransfer.files
  isDraggingFile.value = false
  if (isUploading.value) return
  openAddConceptModal()
  await nextTick()
  addPreviewModalRef.value.setFiles(droppedFiles)
}

const onFileDragover = event => {
  if (draggedConceptIds.value.length) return
  pauseEvent(event)
  isDraggingFile.value = true
}

// A card outside the selection goes alone, and becomes the selection.
const onConceptDragStart = (concept, event) => {
  draggedConceptIds.value = isSelected(concept)
    ? [...selectedConcepts.value.keys()]
    : [concept.id]
  if (!isSelected(concept)) onSelectConcept(concept)
  event.dataTransfer.effectAllowed = 'move'
  // Firefox starts no drag without data.
  event.dataTransfer.setData('text/plain', draggedConceptIds.value.join(','))
}

const onConceptDragEnd = () => {
  draggedConceptIds.value = []
  dropTargetId.value = null
}

const onFolderDragOver = (folderId, event) => {
  if (!draggedConceptIds.value.length) return
  pauseEvent(event)
  event.dataTransfer.dropEffect = 'move'
  dropTargetId.value = folderId ?? ROOT
}

const onFolderDragLeave = event => {
  // Entering a child of the target fires a leave on the target itself.
  if (!event.currentTarget.contains(event.relatedTarget)) {
    dropTargetId.value = null
  }
}

const onFolderDrop = async (folderId, event) => {
  const conceptIds = draggedConceptIds.value
  if (!conceptIds.length) return
  pauseEvent(event)
  onConceptDragEnd()
  if (folderId === (currentFolder.value?.id ?? null)) return
  try {
    await store.dispatch('moveConcepts', { conceptIds, folderId })
    clearSelection()
  } catch (err) {
    console.error(err)
  }
}

const onFileDragLeave = () => {
  isDraggingFile.value = false
}

const onTaskStatusChanged = eventData => {
  const concept = concepts.value.find(
    concept => concept.tasks[0]?.id === eventData.task_id
  )
  if (concept) {
    store.commit('UPDATE_TASK', {
      task: concept.tasks[0],
      taskStatusId: eventData.new_task_status_id
    })
  }
}

const refreshConceptPreview = concept => {
  store.dispatch('refreshConceptPreview', concept).catch(console.error)
}

const onPreviewFileUpdate = eventData => {
  const concept = concepts.value.find(
    concept =>
      concept.preview_file_id === eventData.preview_file_id &&
      concept.preview_file_status === 'processing'
  )
  if (concept && isPreviewFileStatus(eventData.status)) {
    store.commit('UPDATE_CONCEPT_PREVIEW_STATUS', {
      conceptId: concept.id,
      previewFileId: eventData.preview_file_id,
      status: eventData.status
    })
  }
}

// Zou does not send again the events emitted while the socket was down.
const onSocketConnect = () => {
  concepts.value
    .filter(concept => concept.preview_file_status === 'processing')
    .forEach(refreshConceptPreview)
}

// Watchers
// --------------------------------------------------------------------------
watch(
  currentProduction,
  () => {
    // HACK: the store init a wrong current production by default
    if (currentProduction.value?.id === route.params.production_id) reset()
  },
  { immediate: true }
)

// The selection of a folder is out of sight in another one.
watch(() => currentFolder.value?.id, clearSelection)

watch(
  filters,
  () =>
    setQuery({
      asset: filters.assetId,
      'asset-type': filters.assetTypeId,
      publisher: filters.publisher?.id,
      sort: filters.sortBy === DEFAULT_SORT ? '' : filters.sortBy,
      status: filters.taskStatusId
    }),
  { deep: true }
)

// A saved search, or the back button, sets a query the page did not write.
// Its own writes land late, behind its filters: reading them back would undo
// the changes made since. The watcher also sees the query of the next page,
// before this one unmounts.
watch(
  () => route.query,
  query => {
    if (
      route.name === 'concepts' &&
      toSortedQueryString(query) !== writtenQuery
    ) {
      Object.assign(filters, filtersFromQuery(query))
    }
  }
)

// Declared after the folder watcher: opening the folder of a linked concept
// clears the selection first, then selects the concept.
watch(
  [
    () => route.query['concept-id'],
    () => route.query['concept-preview'],
    () => currentFolder.value?.id,
    () => loading.loadingConcepts
  ],
  applyConceptQuery
)

// The store forgets the bytes of a file once it is sent, before the concept
// is counted as done: only a higher value moves the bar, never a lower one.
watch(
  () => uploadProgress.value?.[upload.fileName] ?? 0,
  percent => {
    upload.filePercent = Math.max(upload.filePercent, percent)
  }
)

// Only a selection that ends removes its parameter: an empty selection must
// leave the concept of a link alone until the concepts are loaded.
watch(singleSelectedId, (selectedId, previousId) => {
  if (selectedId || previousId) setQuery({ 'concept-id': selectedId })
})

watch(previewFileIdToShow, (previewFileId, previousId) => {
  const previewed = concepts.value.find(
    concept => previewFileId && concept.preview_file_id === previewFileId
  )
  if (previewed || previousId) setQuery({ 'concept-preview': previewed?.id })
})

// A filter whose value is no longer offered would hide every concept.
// Not while loading: the options are empty then, and the filters of a link
// would be dropped before the concepts that offer them arrive.
watch(assetTypeOptions, options => {
  if (
    !loading.loadingConcepts &&
    !options.some(option => option.value === filters.assetTypeId)
  ) {
    filters.assetTypeId = ''
  }
})

watch(assetOptions, options => {
  if (
    !loading.loadingConcepts &&
    !options.some(option => option.id === filters.assetId)
  ) {
    filters.assetId = ''
  }
})

// The full screen preview modal walks through the shown pictures with the
// arrow keys.
watch(
  () =>
    filteredConcepts.value
      .filter(hasBrowsablePicture)
      .map(concept => concept.preview_file_id),
  previewFileIds => store.commit('SET_PREVIEW_FILES_TO_BROWSE', previewFileIds),
  { immediate: true }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  socket.on('task:status-changed', onTaskStatusChanged)
  socket.on('preview-file:update', onPreviewFileUpdate)
  socket.on('connect', onSocketConnect)
})

onBeforeUnmount(() => {
  socket.off('task:status-changed', onTaskStatusChanged)
  socket.off('preview-file:update', onPreviewFileUpdate)
  socket.off('connect', onSocketConnect)
  store.commit('SET_PREVIEW_FILES_TO_BROWSE', [])
})

// Head
// --------------------------------------------------------------------------
useHead({
  title: computed(
    () => `${currentProduction.value?.name} | ${t('concepts.title')} - Kitsu`
  )
})
useHelpPage('guides/production/manage-concepts/')
</script>

<style lang="scss" scoped>
.filters {
  display: flex;
  align-items: flex-end;
  // beside the task panel the row is too long for a laptop screen
  flex-wrap: wrap;
  gap: 1em 20px;

  // the gap and the panel padding space the fields
  .field {
    margin-bottom: 0;
  }

  :deep(.label) {
    margin-bottom: 5px;
    padding-top: 0;
  }

  .filters-buttons {
    margin-left: auto;
  }

  // every filter fits on one row on desktop: the toggle only serves the
  // wrapping layouts below
  :deep(.filters-toggle) {
    display: none;
  }

  // inline-block leaves a 1px line gap under the status box, which lifts
  // its label above the other labels of the row (measured 2026-10-06)
  :deep(.status-combo) {
    display: block;
  }
}

.asset-filter {
  width: 200px;
}

.add-concepts {
  // the --purple token is a pale lavender in light theme, which reads
  // badly under dark text: the button keeps a saturated purple with white
  // text in both themes
  background: $dark-purple;
  border: 0;
  border-radius: 10px;
  color: $white;
  transition: background 150ms ease-out;

  &:hover {
    background: $purple-strong;
    color: $white;
  }
}

.concept-panel {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
  position: relative;
}

.concept-list {
  flex: 1;
  // The lists below keep 4px of ring room: pulled back by as much, the
  // cards and the folders line up on the panel padding with the path above.
  // On the right the list runs to the panel edge, where its scrollbar goes.
  margin: 0 -14px 0 -4px;
  overflow-y: auto;
  padding-right: 10px;
}

.items {
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  list-style: none;
  margin: 0;
  // room for the selection ring and the hover lift of the cards
  padding: 4px;
}

.folder-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-bottom: 10px;
}

.folder-path {
  align-items: baseline;
  color: var(--text-alt);
  display: flex;
  font-size: 1.1em;
  gap: 0.5em;

  a {
    color: var(--text-alt);

    &:hover {
      color: var(--text);
      text-decoration: underline;
    }
  }

  .current-folder {
    color: var(--text-strong);
    font-size: 1.25em;
    font-weight: 600;
  }

  .drop-target {
    color: var(--text-selected);
    text-decoration: underline;
  }
}

.upload-status {
  align-items: center;
  background: var(--background-alt-2);
  border-radius: 10px;
  color: var(--text);
  display: flex;
  gap: 12px;
  margin-bottom: 10px;
  padding: 8px 12px;

  // same bar as the previews of the comment form
  .upload-bar {
    background: rgba(var(--border-rgb), 0.5);
    border-radius: 5px;
    flex: 1;
    height: 5px;
    min-width: 60px;
    overflow: hidden;
  }

  .fill {
    background: $light-green;
    height: 100%;
    transition: width 200ms linear;
  }

  // also the file that failed, when the upload stops on an error
  .upload-file {
    color: var(--text-strong);
    font-weight: 600;
    max-width: 30%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .upload-count {
    color: var(--text-alt);
    font-variant-numeric: tabular-nums;
  }

  &.is-error {
    color: $red;

    .fill {
      background: $red;
    }
  }
}

.folders {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  list-style: none;
  margin: 0 0 20px;
  padding: 0 4px;
}

.selected-concepts {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  list-style: none;
  margin: 1em 0 0;
  padding: 4px;
}

.drop-mask {
  // the mask paints over the panels, so a plain page color + opacity
  // keeps the layout readable underneath
  background: rgba(var(--selectable-accent-rgb), 0.6);
  border: 3px dashed var(--background-selected);
  border-radius: 12px;
  color: var(--text-strong);
  font-size: 1.5em;
  font-weight: 600;
  position: absolute;
  // out to the edges of the panel, whose padding the list sits in
  top: -6px;
  left: -14px;
  right: -14px;
  bottom: -14px;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 100;
}

.empty-concepts {
  align-items: center;
  border: 2px dashed var(--border-alt);
  border-radius: 12px;
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0.5em;
  justify-content: center;
  outline: none;
  padding: 2em;
  text-align: center;
  transition:
    background 150ms ease-out,
    border-color 150ms ease-out;

  strong {
    color: var(--text);
  }

  // background-hover jumps too far from the panel in dark mode: a faint
  // border wash and the stronger dashes are enough
  &:hover,
  &:focus-visible {
    background: rgba(var(--border-rgb), 0.15);
    border-color: var(--text-alt);
  }
}

.drawer-backdrop {
  display: none;
}

@media (max-width: 1024px) {
  .filters {
    gap: 1em 12px;

    :deep(.filters-toggle) {
      display: inline-flex;
    }

    &.folded .extra-filter {
      display: none;
    }
  }

  // Under 1024px the side panel slides in from the right over the page,
  // like the Asset page drawers. The backdrop catches outside taps.
  .concepts.panel-layout :deep(.side-column) {
    background: var(--background-page);
    bottom: 0;
    display: flex;
    flex-direction: column;
    margin-top: 0 !important;
    max-width: min(100vw, 420px) !important;
    // TaskInfo writes its resizable panel width inline on the side column.
    min-width: 0 !important;
    overflow-y: auto;
    position: fixed;
    right: 0;
    top: 60px;
    transform: translateX(100%);
    transition: transform 0.25s ease;
    width: min(100vw, 420px) !important;
    z-index: 250;
  }

  // shut, the drawer would cast its shadow over the edge of the page
  .concepts.panel-layout.drawer-open :deep(.side-column) {
    box-shadow: -8px 0 24px rgba(0, 0, 0, 0.2);
    transform: translateX(0);
  }

  .drawer-backdrop {
    background: rgba(0, 0, 0, 0.4);
    bottom: 0;
    display: block;
    left: 0;
    opacity: 0;
    pointer-events: none;
    position: fixed;
    right: 0;
    top: 0;
    transition: opacity 0.25s ease;
    z-index: 249;

    &.is-open {
      opacity: 1;
      pointer-events: auto;
    }
  }
}

// On a tablet the funnel ends the first line, as on a phone: what it
// unfolds goes under it, and it stays where it was tapped. (the line break is
// an empty item: a row gap would count it as a line)
@media (min-width: 769px) and (max-width: 1024px) {
  .filters {
    row-gap: 0;

    &::after {
      content: '';
      flex: 0 0 100%;
    }

    .extra-filter {
      margin-top: 1em;
      order: 1;
    }
  }
}

// Mobile is read-only: no upload, no folder management, no drag.
@media (max-width: 768px) {
  .add-concepts,
  .new-folder,
  .rename-folder,
  .delete-folder {
    display: none;
  }

  .items {
    gap: 10px;
    grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  }

  // no scrollbar lane to reach on a phone
  .concept-list {
    margin: 0 -4px;
    padding-right: 0;
  }

  .empty-concepts {
    cursor: default;
    pointer-events: none;

    span {
      display: none;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .concepts :deep(.side-column),
  .drawer-backdrop {
    transition: none;
  }
}
</style>
