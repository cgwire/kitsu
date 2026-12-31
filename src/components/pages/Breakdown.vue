<template>
  <panel-layout
    class="breakdown"
    phone-fold
    :phone-fold-count="foldedFilterCount"
    :side="isCurrentUserManager"
    side-drawer
    tablet-fold
  >
    <template #filters>
      <div class="flexrow casting-toolbar">
        <combobox-styled
          class="mr1 phone-keep"
          :label="$t('main.for')"
          :options="castingTypeOptions"
          v-model="castingType"
          v-if="!isEpisodeCasting"
        />
        <combobox-styled
          class="phone-lead"
          :label="$t('shots.fields.sequence')"
          :options="castingSequencesOptions"
          v-model="sequenceId"
          v-if="isShotCasting"
        />
        <combobox-styled
          class="phone-lead"
          :label="$t('tasks.fields.asset_type')"
          :options="castingAssetTypesOptions"
          v-model="assetTypeId"
          v-if="isAssetCasting"
        />
        <combobox-styled
          class="ml1"
          :class="{ 'phone-lead': isEpisodeCasting }"
          :label="$t('breakdown.filters.label')"
          :options="lineFilterOptions"
          v-model="lineFilter"
        />
        <combobox-task-type
          class="ml1 desktop-only tablet-keep"
          :label="$t('assets.fields.ready_for')"
          :task-type-list="readyForTaskTypes"
          :with-margin="false"
          v-model="readyTaskTypeId"
          v-if="isShotCasting"
        />
        <input
          class="input casted-asset-search ml1 desktop-only"
          type="search"
          :aria-label="$t('breakdown.filters.asset')"
          :placeholder="$t('breakdown.filters.asset')"
          v-model="castedAssetSearch"
        />
        <span class="filler"></span>
        <button-simple
          class="flexrow-item desktop-only phone-keep"
          icon="undo"
          :disabled="!canUndo"
          :title="$t('breakdown.undo')"
          @click="undoCasting"
          v-if="isCurrentUserManager"
        />
        <show-infos-button class="flexrow-item desktop-only tablet-keep" />
        <button-simple
          class="flexrow-item tablet-keep"
          :title="
            isTextMode
              ? $t('breakdown.picture_mode')
              : $t('breakdown.text_mode')
          "
          icon="type"
          :is-on="isTextMode"
          :is-responsive="true"
          @click="toggleTextMode"
        />
        <button-simple
          class="flexrow-item tablet-keep"
          icon="big-thumbnail"
          :is-on="isBigMode"
          :title="$t('tasks.big_thumbnails')"
          @click="isBigMode = !isBigMode"
        />
        <button-simple
          class="flexrow-item desktop-only"
          :title="$t('main.csv.import_file')"
          icon="import"
          :is-responsive="true"
          @click="showImportModal"
          v-if="isCurrentUserManager"
        />
        <button-simple
          class="flexrow-item desktop-only"
          icon="export"
          :is-responsive="true"
          :title="$t('main.csv.export_current_view')"
          @click="exportViewToCsv"
        />
        <button-href-link
          class="flexrow-item desktop-only"
          :title="$t('main.csv.export_file')"
          icon="export-lines"
          :path="exportUrlPath"
          v-if="isCurrentUserManager"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        :groups="breakdownFiltersSearchFilterGroups"
        is-group-enabled
        :kept-query-keys="KEPT_QUERY_KEYS"
        :production-id="currentProduction?.id"
        :queries="breakdownFiltersSearchQueries"
        type="breakdownFilters"
        with-route-query
      />
      <error-text :text="cellSaveErrorText" v-if="cellSaveErrorText" />

      <div class="flexrow list-options" v-if="isShowInfosBreakdown">
        <table-metadata-selector-menu
          namespace="breakdown"
          :descriptors="metadataDescriptors"
          :exclude="{
            fps: true,
            estimation: true,
            resolution: true,
            maxRetakes: true,
            timeSpent: true
          }"
          :production-id="currentProduction?.id"
          v-model="metadataDisplayHeaders"
          v-model:is-open="columnSelectorDisplayed"
          v-if="isShowInfosBreakdown"
        />
        <span class="filler"></span>

        <button-simple
          class="is-small mr05"
          :title="$t('main.column_visibility')"
          :aria-expanded="columnSelectorDisplayed"
          aria-haspopup="dialog"
          icon="down"
          @click="toggleColumnSelector"
          v-if="isShowInfosBreakdown"
        />
      </div>

      <div class="casting-list" :class="{ 'is-loading': isListLoading }">
        <breakdown-skeleton
          :big-mode="isBigMode"
          :columns="castingAssetTypes.length || undefined"
          :name-width="columnWidth.name"
          :text-mode="isTextMode"
          v-if="isListLoading"
        />
        <table-info is-error v-else-if="isLoadingError" />
        <div class="shot-lines" data-tour="breakdown-list" v-else>
          <div class="casting-header flexrow">
            <div
              class="entity-header"
              :style="{ 'min-width': nameHeaderMinWidth }"
            >
              <div>
                {{ $t('shots.fields.name') }}
              </div>
              <div class="filler"></div>
              <div
                class="resizable-knob"
                @mousedown.prevent="initResize($event)"
              ></div>
            </div>
            <div class="standby-header" v-if="isShowInfosBreakdown">
              {{ $t('breakdown.fields.standby') }}
            </div>
            <div
              class="description-header"
              v-if="isShowInfosBreakdown && isDescription"
            >
              {{ $t('shots.fields.description') }}
            </div>
            <div
              class="frames-header"
              v-if="
                isShotCasting &&
                isFrames &&
                isShowInfosBreakdown &&
                metadataDisplayHeaders.frames
              "
            >
              {{ $t('shots.fields.nb_frames') }}
            </div>
            <div
              class="frames-header"
              v-if="
                isShotCasting &&
                isFrameIn &&
                isShowInfosBreakdown &&
                metadataDisplayHeaders.frameIn
              "
            >
              {{ $t('shots.fields.frame_in') }}
            </div>
            <div
              class="frames-header"
              v-if="
                isShotCasting &&
                isFrameOut &&
                isShowInfosBreakdown &&
                metadataDisplayHeaders.frameOut
              "
            >
              {{ $t('shots.fields.frame_out') }}
            </div>
            <div
              class="descriptor-header"
              :key="'descriptor-header-' + descriptor.id"
              :style="{
                'min-width': columnWidth[descriptor.id]
                  ? columnWidth[descriptor.id] + 'px'
                  : '110px'
              }"
              v-for="descriptor in visibleMetadataDescriptors"
              v-show="isShowInfosBreakdown"
            >
              <span
                class="descriptor-departments mr05"
                v-if="descriptorCurrentDepartments(descriptor).length"
              >
                <department-name
                  :key="department.id"
                  :department="department"
                  no-padding
                  only-dot
                  v-for="department in descriptorCurrentDepartments(descriptor)"
                />
              </span>
              <span
                class="ellipsis nowrap descriptor-name filler"
                :title="descriptor.name"
              >
                {{ descriptor.name }}
              </span>
              <div
                class="resizable-knob"
                @mousedown.prevent="initResize($event, descriptor.id)"
              ></div>
            </div>
            <div
              :key="assetType"
              class="asset-type-header"
              v-for="assetType in castingAssetTypes"
            >
              <span class="ellipsis nowrap" :title="assetType">
                {{ assetType }}
              </span>
              <casting-type-total
                :asset-type="assetType"
                :entities="displayedEntities"
              />
            </div>

            <div class="actions filler"></div>
          </div>
          <shot-line
            :key="`${entity.id}-${lineRedraws[entity.id] || 0}`"
            :entity="entity"
            :preview-file-id="entity.preview_file_id"
            :selection="selection"
            :name="getEntityName(entity)"
            :asset-types="castingAssetTypes"
            :read-only="!isCurrentUserManager"
            :ready-task-type-id="isShotCasting ? readyTaskTypeId : ''"
            :text-mode="isTextMode"
            :metadata-descriptors="metadataDescriptors"
            :metadata-display-headers="metadataDisplayHeaders"
            :big-mode="isBigMode"
            :is-description="isDescription"
            :is-save-error="saveErrors[entity.id]"
            :column-width="columnWidth"
            @add-one="addOneAsset"
            @click="selectEntity"
            @copy-casting="copyEntityCasting"
            @drop-asset="onAssetDropped"
            @edit-label="onEditLabelClicked"
            @field-changed="onFieldChanged"
            @metadata-changed="onMetadataChanged"
            @remove-one="removeOneAssetFromSelection"
            v-for="entity in displayedEntities"
          />
        </div>
      </div>
    </template>
    <template #side>
      <div
        ref="asset-list"
        @scroll.passive="onAssetListScroll"
        class="assets-column"
        data-tour="breakdown-assets"
      >
        <h2 class="subtitle">
          {{ $t('breakdown.link_assets') }}
        </h2>
        <div class="flexrow mt1 mb1">
          <button-simple
            class="flexrow-item"
            :title="$t('assets.new_asset')"
            icon="plus"
            @click="showNewModal"
            v-if="!isOnlyCurrentEpisode"
          />
          <span class="filler"></span>

          <button-simple
            class="flexrow-item"
            :text="$t('breakdown.show_library')"
            icon="assets"
            :is-on="libraryDisplayed"
            @click="libraryDisplayed = !libraryDisplayed"
            v-if="!isOnlyCurrentEpisode"
          />
          <button-simple
            class="flexrow-item"
            :text="$t('assets.only_current_episode')"
            :is-on="isOnlyCurrentEpisode"
            @click="isOnlyCurrentEpisode = !isOnlyCurrentEpisode"
            v-if="isTVShow && !isEpisodeCasting"
          />
        </div>

        <div class="filters-area flexrow">
          <search-field
            class="flexrow-item"
            ref="search-field"
            :can-save="true"
            @save="saveSearchQuery"
            @change="onSearchChange"
          />
          <button-simple
            class="flexrow-item"
            :title="$t('entities.build_filter.title')"
            icon="funnel"
            @click="modals.isBuildFilterDisplayed = true"
          />
        </div>
        <div class="query-list">
          <search-query-list
            ref="search-query-list"
            :groups="breakdownSearchFilterGroups"
            :is-group-enabled="true"
            :queries="breakdownSearchQueries"
            type="breakdown"
            :production-id="currentProduction?.id"
          />
        </div>

        <breakdown-skeleton
          variant="picker"
          :big-mode="isBigMode"
          :text-mode="isTextMode"
          v-if="isLoading || isAssetsLoading"
        />
        <template v-else>
          <div
            class="type-assets"
            :key="typeAssets.length > 0 ? typeAssets[0].asset_type_name : ''"
            v-for="typeAssets in availableAssetsByType"
          >
            <div class="asset-type">
              {{ typeAssets.length > 0 ? typeAssets[0].asset_type_name : '' }}
            </div>
            <div class="asset-list">
              <available-asset-block
                :key="asset.id"
                :asset="asset"
                :active="hasSelection"
                :text-mode="isTextMode"
                :big-mode="isBigMode"
                @add-one="addOneAsset"
                @add-ten="addTenAssets"
                v-for="asset in typeAssets"
              />
            </div>
          </div>
        </template>
      </div>
    </template>

    <import-render-modal
      :active="modals.isImportRenderDisplayed"
      :is-loading="loading.importing"
      :is-error="errors.importing"
      :import-error="errors.importingError"
      :parsed-csv="parsedCSV"
      :columns="renderColumns"
      :data-matchers="dataMatchers"
      :required-columns="csvColumns"
      :database="filteredCasting"
      :disable-update="true"
      :is-pasted="Boolean(importPastedData)"
      @reupload="resetImport"
      @cancel="hideImportRenderModal"
      @confirm="uploadImportFile"
    />

    <import-modal
      ref="import-modal"
      :active="modals.importing"
      :is-loading="loading.importing"
      :is-error="errors.importing"
      :columns="csvColumns"
      :optional-columns="optionalCsvColumns"
      :pasted-data="importPastedData"
      @cancel="hideImportModal"
      @confirm="renderImport"
    />

    <edit-label-modal
      :active="modals.isEditLabelDisplayed"
      :is-loading="loading.editLabel"
      :is-error="errors.editLabel"
      :label="editedAssetLinkLabel"
      @cancel="modals.isEditLabelDisplayed = false"
      @confirm="confirmEditLabel"
    />

    <build-filter-modal
      :active="modals.isBuildFilterDisplayed"
      @confirm="confirmBuildFilter"
      @cancel="modals.isBuildFilterDisplayed = false"
    />

    <edit-asset-modal
      ref="edit-asset-modal"
      :active="modals.isNewDisplayed"
      :asset-to-edit="assetToEdit"
      :is-error="errors.edit"
      :is-loading="loading.edit"
      :is-loading-stay="loading.stay"
      :is-success="success.edit"
      @confirm="confirmNewAsset"
      @confirm-and-stay="confirmNewAssetStay"
      @cancel="modals.isNewDisplayed = false"
    />

    <delete-modal
      :active="modals.isRemoveConfirmationDisplayed"
      :delete-button-text="$t('breakdown.remove.confirm')"
      :error-text="$t('breakdown.remove.error')"
      :is-loading="loading.remove"
      :is-error="errors.remove"
      :text="$t('breakdown.remove.text')"
      @confirm="confirmAssetRemoval"
      @cancel="modals.isRemoveConfirmationDisplayed = false"
    />
  </panel-layout>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import moment from 'moment'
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
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useBreakdownLoader } from '@/composables/breakdownLoader'
import { useCellSave } from '@/composables/cellSave'
import { useHelpPage } from '@/composables/helpPage'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useBreakdownTour } from '@/composables/tours/breakdown'
import clipboard from '@/lib/clipboard'
import csv from '@/lib/csv'
import { getOwnValue } from '@/lib/models'
import preferences from '@/lib/preferences'
import stringHelpers from '@/lib/string'
import { range } from '@/lib/time'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import BuildFilterModal from '@/components/modals/BuildFilterModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditAssetModal from '@/components/modals/EditAssetModal.vue'
import EditLabelModal from '@/components/modals/EditLabelModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import AvailableAssetBlock from '@/components/pages/breakdown/AvailableAssetBlock.vue'
import BreakdownSkeleton from '@/components/pages/breakdown/BreakdownSkeleton.vue'
import CastingTypeTotal from '@/components/pages/breakdown/CastingTypeTotal.vue'
import ShotLine from '@/components/pages/breakdown/ShotLine.vue'
import ButtonHrefLink from '@/components/widgets/ButtonHrefLink.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import DepartmentName from '@/components/widgets/DepartmentName.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import ShowInfosButton from '@/components/widgets/ShowInfosButton.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'
import TableMetadataSelectorMenu from '@/components/widgets/TableMetadataSelectorMenu.vue'

const SHOT_DISPLAY_HEADERS = {
  stdby: true,
  fps: false,
  frameIn: true,
  frameOut: true,
  frames: true,
  estimation: false,
  maxRetakes: false,
  resolution: false,
  timeSpent: false
}

const ASSET_DISPLAY_HEADERS = {
  estimation: false,
  readyFor: false,
  timeSpent: false
}

const optionalCsvColumns = ['Label']

// the search of the asset picker has its own saved searches
const KEPT_QUERY_KEYS = ['search']

// The line filters a query holds: a link, or a saved search, sets them.
const readLineFilters = query => ({
  asset: query.asset || '',
  lines: ['empty', 'standby'].includes(query.lines) ? query.lines : 'all'
})

const CASTING_LOAD_DELAY = 300
const MAX_ENTITY_CASTING_LOADS = 5
const MAX_UNDO_STEPS = 20

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
const socket = getCurrentInstance().appContext.config.globalProperties.$socket
const { episodeId, isLoading, isLoadingError, load } = useBreakdownLoader(
  store,
  () => onEntitiesLoaded()
)
const { cellSaveErrorText, saveCell } = useCellSave()
const { isPhoneWidth, isTabletWidth } = usePhoneLayout()

// State
// --------------------------------------------------------------------------

const assetListRef = useTemplateRef('asset-list')
const editAssetModalRef = useTemplateRef('edit-asset-modal')
const importModalRef = useTemplateRef('import-modal')
const searchFieldRef = useTemplateRef('search-field')
const searchQueryListRef = useTemplateRef('search-query-list')

const assetToEdit = ref({})
const assetTypeId = ref('')
const castedAssetSearch = ref(readLineFilters(route.query).asset)
const castingType = ref('shot')
const columnSelectorDisplayed = ref(false)
const columnWidth = ref({})
const editedAsset = ref(null)
const editedAssetLinkLabel = ref(null)
const editedEntityId = ref(null)
const isBigMode = ref(false)
const isCastingLoading = ref(false)
const isOnlyCurrentEpisode = ref(false)
const isTextMode = ref(false)
// The data of the import preview, when pasted: they come back to the import
// modal from the preview, to be edited.
const importPastedData = ref('')
const libraryDisplayed = ref(false)
const lineFilter = ref(readLineFilters(route.query).lines)
// Part of the key of each line, to draw it again.
const lineRedraws = ref({})
const metadataDisplayHeaders = ref({ ...SHOT_DISPLAY_HEADERS })
const parsedCSV = ref([])
const readyTaskTypeId = ref('')
const removalData = ref({})
const saveErrors = ref({})
const selection = ref(new Set())
const sequenceId = ref('all')
const undoSteps = ref([])

const errors = reactive({
  edit: false,
  editLabel: false,
  importing: false,
  importingError: null,
  remove: false
})

const loading = reactive({
  edit: false,
  editLabel: false,
  importing: false,
  remove: false,
  stay: false
})

const modals = reactive({
  isBuildFilterDisplayed: false,
  isEditLabelDisplayed: false,
  isNewDisplayed: false,
  isImportRenderDisplayed: false,
  isRemoveConfirmationDisplayed: false,
  importing: false
})

const success = reactive({
  edit: false
})

let appliedSearch = ''
let castingLoadTimer = null
let previousEntityId = null
let resizing = null
let wasDisconnected = false
const pendingCastingLoads = new Map()

// Computed
// --------------------------------------------------------------------------

const isListLoading = computed(() => isLoading.value || isCastingLoading.value)

const assetMetadataDescriptors = computed(
  () => store.getters.assetMetadataDescriptors
)
const assetTypeMap = computed(() => store.getters.assetTypeMap)
const assetsByType = computed(() => store.getters.assetsByType)
const breakdownFiltersSearchFilterGroups = computed(
  () => store.getters.breakdownFiltersSearchFilterGroups
)
const breakdownFiltersSearchQueries = computed(
  () => store.getters.breakdownFiltersSearchQueries
)
const breakdownSearchFilterGroups = computed(
  () => store.getters.breakdownSearchFilterGroups
)
const breakdownSearchQueries = computed(
  () => store.getters.breakdownSearchQueries
)
const casting = computed(() => store.getters.casting)
const castingAssetTypeAssets = computed(
  () => store.getters.castingAssetTypeAssets
)
const castingAssetTypesOptions = computed(
  () => store.getters.castingAssetTypesOptions
)
const castingByType = computed(() => store.getters.castingByType)
const castingEpisodes = computed(() => store.getters.castingEpisodes)
const castingSequenceShots = computed(() => store.getters.castingSequenceShots)
const castingSequencesOptions = computed(
  () => store.getters.castingSequencesOptions
)
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const departmentMap = computed(() => store.getters.departmentMap)
const displayedAssets = computed(() => store.getters.displayedAssets)
const displayedSequences = computed(() => store.getters.displayedSequences)
const episodes = computed(() => store.getters.episodes)
const isAssetsLoading = computed(() => store.getters.isAssetsLoading)
const isCurrentUserManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isFrameIn = computed(() => store.getters.isFrameIn)
const isFrameOut = computed(() => store.getters.isFrameOut)
const isFrames = computed(() => store.getters.isFrames)
const isShowInfosBreakdown = computed(() => store.getters.isShowInfosBreakdown)
const isTVShow = computed(() => store.getters.isTVShow)
const sequenceMap = computed(() => store.getters.sequenceMap)
const shotMetadataDescriptors = computed(
  () => store.getters.shotMetadataDescriptors
)

const isEpisodeCasting = computed(() => currentEpisode.value?.id === 'all')

// the line filter leads the header of an episode casting: a phone folds it
// on the other ones. A tablet folds the asset search too, which a phone
// does not show.
const foldedFilterCount = computed(
  () =>
    Number(!isEpisodeCasting.value && lineFilter.value !== 'all') +
    Number(
      isTabletWidth.value &&
        !isPhoneWidth.value &&
        Boolean(castedAssetSearch.value.trim())
    )
)

const isAssetCasting = computed(
  () => !isEpisodeCasting.value && castingType.value === 'asset'
)

const isShotCasting = computed(
  () => !isEpisodeCasting.value && castingType.value === 'shot'
)

const castingTypeOptions = computed(() => {
  const productionType = currentProduction.value.production_type
  const hasShots =
    productionType !== 'assets' &&
    (!isTVShow.value ||
      (currentEpisode.value && currentEpisode.value.id !== 'main'))
  return [
    ...(hasShots ? [{ label: t('shots.title'), value: 'shot' }] : []),
    ...(productionType !== 'shots'
      ? [{ label: t('assets.title'), value: 'asset' }]
      : [])
  ]
})

const isInCurrentEpisode = asset =>
  asset.episode_id === currentEpisode.value.id ||
  asset.casting_episode_ids?.includes(currentEpisode.value.id)

const availableAssetsByType = computed(() =>
  assetsByType.value
    .map(typeGroup =>
      isTVShow.value && isOnlyCurrentEpisode.value
        ? typeGroup.filter(isInCurrentEpisode)
        : typeGroup.filter(
            asset =>
              !asset.canceled && (!asset.shared || libraryDisplayed.value)
          )
    )
    .filter(typeGroup => typeGroup.length > 0)
)

const exportUrlPath = computed(() => {
  const params = [
    currentEpisode.value && `episode_id=${currentEpisode.value.id}`,
    isShotCasting.value && 'is_shot_casting=true'
  ].filter(Boolean)
  const path = `/api/export/csv/projects/${currentProduction.value.id}/casting.csv`
  return params.length > 0 ? `${path}?${params.join('&')}` : path
})

const castingEntities = computed(() => {
  if (isEpisodeCasting.value) return castingEpisodes.value
  if (isShotCasting.value) return castingSequenceShots.value
  if (!isTVShow.value) return castingAssetTypeAssets.value
  if (currentEpisode.value && currentEpisode.value.id !== 'main') {
    return castingAssetTypeAssets.value.filter(isInCurrentEpisode)
  }
  if (currentEpisode.value?.id === 'main') {
    return castingAssetTypeAssets.value.filter(asset => !asset.episode_id)
  }
  return castingAssetTypeAssets.value
})

// Steps of the shots in pipeline order: an asset is ready for a step and for
// the ones before it.
const readyForTaskTypes = computed(() => [
  { id: '', color: '#999', name: t('main.none') },
  ...[...store.getters.productionShotTaskTypes].sort(
    (a, b) =>
      store.getters.getTaskTypePriority(a.id) -
      store.getters.getTaskTypePriority(b.id)
  )
])

const lineFilterOptions = computed(() => [
  { label: t('breakdown.filters.all'), value: 'all' },
  { label: t('breakdown.filters.empty'), value: 'empty' },
  { label: t('breakdown.filters.standby'), value: 'standby' }
])

const isLineDisplayed = (entity, search) => {
  const links = casting.value[entity.id] || []
  if (lineFilter.value === 'empty' && links.length > 0) return false
  if (lineFilter.value === 'standby' && !entity.is_casting_standby) return false
  return (
    !search ||
    links.some(link => link.asset_name?.toLowerCase().includes(search))
  )
}

// Without filter the list itself is handed over: reading the casting here
// would render the page on every casting change.
const displayedEntities = computed(() => {
  const search = castedAssetSearch.value.trim().toLowerCase()
  return lineFilter.value === 'all' && !search
    ? castingEntities.value
    : castingEntities.value.filter(entity => isLineDisplayed(entity, search))
})

// Asset lists of the entities of the scope, one per asset type and entity.
const castingEntityTypeGroups = computed(() =>
  castingEntities.value.flatMap(entity => castingByType.value[entity.id] || [])
)

// Every line takes this list as a prop: hand back the previous array while
// the types are the same, or casting one asset renders all the lines again.
const castingAssetTypes = computed(previousTypes => {
  const types = [
    ...new Set(
      castingEntityTypeGroups.value
        .filter(typeGroup => typeGroup[0])
        .map(typeGroup => typeGroup[0].asset_type_name)
    )
  ].sort()
  const isUnchanged =
    previousTypes?.length === types.length &&
    types.every((type, index) => type === previousTypes[index])
  return isUnchanged ? previousTypes : types
})

// Only the import preview reads it: while it is closed, a casting change must
// not rebuild the index of every cast asset of the page.
const filteredCasting = computed(() =>
  modals.isImportRenderDisplayed
    ? Object.fromEntries(
        castingEntityTypeGroups.value
          .flat()
          .map(item => [
            `${item.asset_name}${item.asset_type_name}${item.name}`,
            true
          ])
      )
    : {}
)

const isDescription = computed(() =>
  castingEntities.value.some(e => e.description && e.description.length > 0)
)

const csvColumns = computed(() =>
  isTVShow.value && currentEpisode.value?.id !== 'all'
    ? ['Episode', 'Parent', 'Name', 'Asset Type', 'Asset', 'Occurences']
    : ['Parent', 'Name', 'Asset Type', 'Asset', 'Occurences']
)

const renderColumns = computed(() => [
  ...csvColumns.value,
  ...optionalCsvColumns
])

// Two sequences can each have a shot of the same name: the parent tells them
// apart. Zou refuses a file without it.
const dataMatchers = computed(() =>
  isTVShow.value
    ? ['Episode', 'Parent', 'Name', 'Asset Type', 'Asset']
    : ['Parent', 'Name', 'Asset Type', 'Asset']
)

const metadataDescriptors = computed(() => {
  if (isEpisodeCasting.value) return []
  return isShotCasting.value
    ? shotMetadataDescriptors.value
    : assetMetadataDescriptors.value
})

const visibleMetadataDescriptors = computed(() =>
  metadataDescriptors.value.filter(descriptor => {
    const header = metadataDisplayHeaders.value[descriptor.field_name]
    return header === undefined || header
  })
)

const nameHeaderMinWidth = computed(() =>
  columnWidth.value.name ? columnWidth.value.name + 'px' : '250px'
)

const selectedEntityIds = computed(() => [...selection.value])

const canUndo = computed(() => undoSteps.value.length > 0)

// The template reads this flag, not the list: the page must not render again
// on every click, only the lines whose selection changed do.
const hasSelection = computed(() => selection.value.size > 0)

// Functions
// --------------------------------------------------------------------------

// A production without episodes has no episode route: a link kept from a TV
// show would carry its episode along.
const leaveEpisodeRoute = () => {
  if (!isTVShow.value && route.params?.episode_id) {
    router.push({
      name: 'breakdown',
      params: { production_id: route.params.production_id },
      query: route.query
    })
  }
}

// The lines are known before their casting: they stay under the skeleton
// until it is there, and no longer come up empty.
const waitForFirstCasting = casting => {
  isCastingLoading.value = true
  casting.finally(() => {
    isCastingLoading.value = false
  })
}

const onEntitiesLoaded = () => {
  store.dispatch('displayMoreAssets')
  fillAssetList()
  store.dispatch('setCastingAssetTypes')
  if (assetTypeId.value) {
    waitForFirstCasting(
      store.dispatch('setCastingAssetType', assetTypeId.value)
    )
  } else if (
    !isTVShow.value ||
    (episodeId.value && !['main', 'all'].includes(episodeId.value))
  ) {
    waitForFirstCasting(
      store.dispatch('setCastingSequence', sequenceId.value || 'all')
    )
  }
  resetSequenceOption()
  resetSelection()
  if (
    currentEpisode.value?.id === 'main' ||
    currentProduction.value.production_type === 'assets'
  ) {
    castingType.value = 'asset'
  }
}

const resetSequenceOption = () => {
  if (
    currentProduction.value?.production_style === 'nft' &&
    castingSequencesOptions.value[1]
  ) {
    sequenceId.value = castingSequencesOptions.value[1].value
  }
}

// Runs when the lines displayed change: the castings to undo belong to lines
// that may not be there anymore, and undoing them blind would rewrite
// castings nobody is looking at.
const resetSelection = () => {
  selection.value = new Set()
  undoSteps.value = []
}

const setSearchInUrl = query => {
  const searchQuery = query || searchFieldRef.value?.getValue()
  router.push({ query: { ...route.query, search: searchQuery || undefined } })
}

// Each search starts from one page: after a long scroll, every keystroke would
// render all the tiles loaded so far. fillAssetList tops it up when the result
// does not overflow the column.
const onSearchChange = searchQuery => {
  appliedSearch = searchQuery || ''
  store.dispatch('setAssetSearch', {
    assetSearch: searchQuery,
    isPageReset: true
  })
  setSearchInUrl(searchQuery)
  fillAssetList()
}

const confirmBuildFilter = query => {
  modals.isBuildFilterDisplayed = false
  searchFieldRef.value.setValue(query)
  onSearchChange(query)
}

const selectRange = (fromEntityId, toEntityId) => {
  const entityIds = displayedEntities.value.map(entity => entity.id)
  const fromIndex = entityIds.indexOf(fromEntityId)
  const toIndex = entityIds.indexOf(toEntityId)
  if (fromIndex >= 0 && toIndex >= 0) {
    range(Math.min(fromIndex, toIndex), Math.max(fromIndex, toIndex)).forEach(
      index => selection.value.add(entityIds[index])
    )
  }
}

const selectEntity = (entityId, event) => {
  const isMultiSelect = event.ctrlKey || event.metaKey
  const wasSelected = selection.value.has(entityId)
  const nbElementsSelected = selection.value.size
  if (!isMultiSelect) selection.value.clear()
  if (previousEntityId && event.shiftKey) {
    selectRange(previousEntityId, entityId)
  }
  if (!previousEntityId || !event.shiftKey) previousEntityId = entityId
  if (!wasSelected || (nbElementsSelected > 1 && !isMultiSelect)) {
    selection.value.add(entityId)
  } else if (isMultiSelect) {
    selection.value.delete(entityId)
  }
}

const reloadCasting = () => {
  if (isEpisodeCasting.value) {
    store.dispatch('setCastingForProductionEpisodes')
  } else if (assetTypeId.value) {
    store.dispatch('setCastingAssetType', assetTypeId.value)
  } else {
    store.dispatch('setCastingSequence', sequenceId.value || 'all')
  }
}

const setSaveErrors = (entityIds, isError) => {
  entityIds.forEach(entityId => {
    if (isError) saveErrors.value[entityId] = true
    else delete saveErrors.value[entityId]
  })
}

const addOneAsset = (assetId, amount = 1) =>
  castAssetOnEntities(selectedEntityIds.value, assetId, amount)

// Dropped on a selected line, the asset goes to the whole selection, as "+1"
// does; anywhere else, to that line only.
const onAssetDropped = (entityId, assetId) =>
  castAssetOnEntities(
    selection.value.has(entityId) ? selectedEntityIds.value : [entityId],
    assetId
  )

// Keeps the castings about to change. Copies: the store adds and removes
// occurrences in place.
const rememberCastings = entityIds => {
  const castings = Object.fromEntries(
    entityIds.map(entityId => [
      entityId,
      (casting.value[entityId] || []).map(link => ({ ...link }))
    ])
  )
  undoSteps.value = [...undoSteps.value, castings].slice(-MAX_UNDO_STEPS)
}

const undoCasting = async () => {
  const castings = undoSteps.value[undoSteps.value.length - 1]
  if (!castings) return
  undoSteps.value = undoSteps.value.slice(0, -1)
  const entityIds = Object.keys(castings)
  entityIds.forEach(entityId => {
    store.dispatch('setEntityCasting', {
      entityId,
      casting: castings[entityId]
    })
  })
  setSaveErrors(entityIds, false)
  try {
    await store.dispatch('saveCastings', entityIds)
  } catch (err) {
    setSaveErrors(entityIds, true)
    console.error(err)
  }
}

const castAssetOnEntities = async (entityIds, assetId, amount = 1) => {
  rememberCastings(entityIds)
  entityIds.forEach(entityId => {
    store.dispatch('addAssetToCasting', {
      entityId,
      assetId,
      nbOccurences: amount,
      label: castingType.value === 'shot' ? 'animate' : 'fixed'
    })
  })
  setSaveErrors(entityIds, false)
  try {
    await store.dispatch('castAsset', { entityIds, assetId })
  } catch (err) {
    setSaveErrors(entityIds, true)
    console.error(err)
  }
}

const addTenAssets = assetId => addOneAsset(assetId, 10)

// Returns whether the removal was saved.
const saveAssetRemovals = async (entityIds, assetId, nbOccurences) => {
  rememberCastings(entityIds)
  loading.remove = true
  errors.remove = false
  entityIds.forEach(entityId => {
    store.dispatch('removeAssetFromCasting', {
      entityId,
      assetId,
      nbOccurences
    })
  })
  setSaveErrors(entityIds, false)
  try {
    await store.dispatch('castAsset', { entityIds, assetId })
    return true
  } catch (err) {
    setSaveErrors(entityIds, true)
    errors.remove = true
    console.error(err)
    return false
  } finally {
    loading.remove = false
  }
}

const confirmAssetRemoval = async () => {
  const { entityId, assetId, nbOccurences } = removalData.value
  const isSaved = await saveAssetRemovals([entityId], assetId, nbOccurences)
  if (isSaved) modals.isRemoveConfirmationDisplayed = false
}

const removeOneAssetFromSelection = async assetId => {
  const castings = selectedEntityIds.value
    .map(entityId => ({
      entityId,
      asset: casting.value[entityId]?.find(a => a.asset_id === assetId)
    }))
    .filter(({ asset }) => asset)
  // The last occurence on an episode asks for a confirmation: the modal flow
  // handles that entity on its own.
  const isToConfirm = ({ asset }) =>
    isEpisodeCasting.value && asset.nb_occurences === 1
  const toConfirm = castings.filter(isToConfirm).pop()
  if (toConfirm) {
    removalData.value = {
      assetId,
      entityId: toConfirm.entityId,
      nbOccurences: 1
    }
    errors.remove = false
    modals.isRemoveConfirmationDisplayed = true
  }
  const removals = castings
    .filter(item => !isToConfirm(item))
    .map(({ entityId }) => entityId)
  if (removals.length > 0) await saveAssetRemovals(removals, assetId, 1)
}

const onAssetListScroll = event => {
  const assetList = assetListRef.value
  if (!assetList) return
  const maxHeight = assetList.scrollHeight - assetList.offsetHeight
  if (maxHeight < event.target.scrollTop + 100) {
    store.dispatch('displayMoreAssets')
  }
}

// On tall screens the first pages may not overflow the container, so
// scrolling can never trigger the next page: keep loading until the
// scrollbar shows up or every asset is displayed.
const fillAssetList = async () => {
  await nextTick()
  const assetList = assetListRef.value
  if (assetList && assetList.scrollHeight <= assetList.clientHeight) {
    const displayedCountBefore = displayedAssets.value.length
    store.dispatch('displayMoreAssets')
    await nextTick()
    if (displayedAssets.value.length > displayedCountBefore) fillAssetList()
  }
}

const showImportModal = () => {
  errors.importing = false
  importPastedData.value = ''
  modals.importing = true
}

const hideImportModal = () => {
  modals.importing = false
}

const hideImportRenderModal = () => {
  modals.isImportRenderDisplayed = false
}

const renderImport = async (data, mode) => {
  loading.importing = true
  errors.importing = false
  try {
    parsedCSV.value = await csv.processCSV(
      mode === 'file' ? data.get('file') : data
    )
    importPastedData.value = mode === 'text' ? data : ''
    hideImportModal()
    modals.isImportRenderDisplayed = true
  } catch (err) {
    errors.importing = true
    csv.logReadFailure(err)
  } finally {
    loading.importing = false
  }
}

const uploadImportFile = async data => {
  const formData = new FormData()
  const csvContent = csv.turnEntriesToCsvString(data)
  formData.append(
    'file',
    new File([csvContent], 'import.csv', { type: 'text/csv' })
  )
  loading.importing = true
  errors.importing = false
  errors.importingError = null
  try {
    await store.dispatch('uploadCastingFile', formData)
    hideImportRenderModal()
    if (sequenceId.value) {
      store.dispatch('setCastingSequence', sequenceId.value)
    }
  } catch (err) {
    errors.importingError = err
    errors.importing = true
  }
  loading.importing = false
}

const resetImport = () => {
  errors.importing = false
  errors.importingError = null
  hideImportRenderModal()
  importModalRef.value?.reset()
  modals.importing = true
}

// Route of the scope the page shows, null when the URL already names it.
const getScopeRoute = () => {
  const productionId = currentProduction.value.id
  if (isEpisodeCasting.value) {
    return route.params.episode_id !== episodeId.value
      ? {
          name: 'breakdown-episode',
          params: { production_id: productionId, episode_id: episodeId.value }
        }
      : null
  }
  if (isAssetCasting.value) {
    return (route.params.asset_type_id || '') !== assetTypeId.value
      ? {
          name: 'breakdown-asset-type',
          params: {
            production_id: productionId,
            asset_type_id: assetTypeId.value
          }
        }
      : null
  }
  return (route.params.sequence_id || 'all') !== sequenceId.value
    ? {
        name: 'breakdown-sequence',
        params: {
          production_id: productionId,
          sequence_id: sequenceId.value || 'all'
        }
      }
    : null
}

const updateUrl = () => {
  const scopeRoute = getScopeRoute()
  if (scopeRoute) {
    const routeEpisodeId = route.params.episode_id || currentEpisode.value?.id
    // the filters of the page outlive its scope
    router.push({
      ...scopeRoute,
      ...(routeEpisodeId && {
        name: `episode-${scopeRoute.name}`,
        params: {
          ...scopeRoute.params,
          episode_id: routeEpisodeId,
          ...(routeEpisodeId === 'all' ? { sequence_id: 'all' } : {})
        }
      }),
      query: route.query
    })
  }
}

const onEditLabelClicked = (asset, label, entityId) => {
  editedAsset.value = asset
  editedEntityId.value = entityId
  editedAssetLinkLabel.value = label
  errors.editLabel = false
  modals.isEditLabelDisplayed = true
}

const confirmEditLabel = async (form = {}) => {
  loading.editLabel = true
  errors.editLabel = false
  try {
    await store.dispatch('setAssetLinkLabel', {
      label: form.label,
      asset: editedAsset.value,
      targetEntityId: editedEntityId.value
    })
    modals.isEditLabelDisplayed = false
  } catch (err) {
    console.error(err)
    errors.editLabel = true
  }
  loading.editLabel = false
}

const toggleTextMode = () => {
  isTextMode.value = !isTextMode.value
  preferences.setBoolPreference('breakdown:text-mode', isTextMode.value)
}

const toggleColumnSelector = () => {
  columnSelectorDisplayed.value = !columnSelectorDisplayed.value
}

// Close leaves the messages of the last creation: opening drops them.
const showNewModal = () => {
  errors.edit = false
  success.edit = false
  modals.isNewDisplayed = true
}

const confirmNewAssetStay = async form => {
  loading.stay = true
  success.edit = false
  errors.edit = false
  try {
    await store.dispatch('newAsset', form)
    // The modal stays open: a new object resets its form for the next asset.
    assetToEdit.value = {}
    editAssetModalRef.value.focusName()
    success.edit = true
  } catch (err) {
    console.error(err)
    errors.edit = true
  }
  loading.stay = false
  loading.edit = false
}

const confirmNewAsset = async form => {
  loading.edit = true
  success.edit = false
  errors.edit = false
  try {
    await store.dispatch('newAsset', form)
    modals.isNewDisplayed = false
  } catch (err) {
    console.error(err)
    errors.edit = true
  }
  loading.edit = false
}

// The first selected line of the list, whatever the order of the clicks.
const copyCasting = () => {
  const entity = displayedEntities.value.find(({ id }) =>
    selection.value.has(id)
  )
  clipboard.copyCasting(casting.value[entity?.id])
}

// Same as ctrl + C on a selected line, one click away: in a sequence most of
// the casting repeats from one shot to the next.
const copyEntityCasting = entityId => {
  clipboard.copyCasting(casting.value[entityId])
}

const pasteCasting = async () => {
  if (clipboard.pasteCasting().length === 0) return
  const entityIds = selectedEntityIds.value
  rememberCastings(entityIds)
  // One paste per line: each gets a casting of its own.
  entityIds.forEach(entityId => {
    store.dispatch('setEntityCasting', {
      entityId,
      casting: clipboard.pasteCasting()
    })
  })
  setSaveErrors(entityIds, false)
  try {
    await store.dispatch('saveCastings', entityIds)
  } catch (err) {
    setSaveErrors(entityIds, true)
    console.error(err)
  }
}

const onKeyDown = event => {
  const isShortcut =
    (event.ctrlKey || event.metaKey) &&
    !['INPUT', 'TEXTAREA'].includes(event.target.tagName)
  if (isShortcut && event.keyCode === 67) {
    copyCasting() // ctrl + c
  } else if (isShortcut && event.keyCode === 86) {
    pasteCasting() // ctrl + v
  } else if (isShortcut && event.keyCode === 90 && !event.shiftKey) {
    undoCasting() // ctrl + z
  }
}

const editEntity = data => {
  if (isEpisodeCasting.value) return store.dispatch('editEpisode', data)
  if (isShotCasting.value) return store.dispatch('editShot', data)
  return store.dispatch('editAsset', data)
}

const getLineFields = id => {
  const line = document.getElementById(id)
  return line ? [...line.querySelectorAll('input, select, textarea')] : []
}

// The store puts back the former value of a refused cell save out of sight
// of Vue: drawn again, the line shows it. Its field typed in gets the focus
// back, else the rest of the typing would go nowhere.
const saveLine = async (entry, data) => {
  const isSaved = await saveCell(entry, () => editEntity(data))
  if (!isSaved) {
    const field = document.activeElement
    const index = getLineFields(entry.id).indexOf(field)
    const { selectionStart, selectionEnd } = field || {}
    lineRedraws.value[entry.id] = (lineRedraws.value[entry.id] || 0) + 1
    if (index !== -1) {
      await nextTick()
      const newField = getLineFields(entry.id)[index]
      newField?.focus()
      // A number field has no selection.
      if (typeof selectionStart === 'number') {
        newField?.setSelectionRange(selectionStart, selectionEnd)
      }
    }
  }
}

const onFieldChanged = ({ entry, fieldName, value }) =>
  saveLine(entry, { id: entry.id, [fieldName]: value })

const onMetadataChanged = ({ entry, descriptor, value }) =>
  saveLine(entry, { id: entry.id, data: { [descriptor.field_name]: value } })

const descriptorCurrentDepartments = descriptor =>
  (descriptor.departments || []).map(departmentId =>
    departmentMap.value.get(departmentId)
  )

const getEntityName = entity =>
  sequenceId.value === 'all' &&
  (!isTVShow.value || currentEpisode.value?.id !== 'all')
    ? entity.sequence_name + ' / ' + entity.name
    : entity.name

const getCsvFileName = () => {
  const head = [
    moment().format('YYYY-MM-DD'),
    'kitsu',
    castingType.value + 's',
    currentProduction.value.name
  ]
  const title = t('breakdown.title')
  const sequenceName =
    castingType.value === 'shot' && sequenceId.value !== 'all'
      ? [sequenceMap.value.get(sequenceId.value)?.name || '']
      : []
  const assetTypeName =
    castingType.value === 'asset' && assetTypeId.value !== 'all'
      ? [assetTypeMap.value.get(assetTypeId.value)?.name || '']
      : []
  const episode = isTVShow.value ? currentEpisode.value : null
  const episodeName = { all: 'all', main: 'main pack' }[episode?.id]
  const hasScope = isTVShow.value ? episode && episode.id !== 'all' : true
  const nameData = [
    ...head,
    ...(episode ? [episodeName || episode.name] : []),
    ...(hasScope ? [...sequenceName, ...assetTypeName] : []),
    title
  ]
  return stringHelpers.slugify(nameData.join('_'))
}

const getCsvFileHeaders = () => [
  t('shots.fields.name'),
  t('breakdown.fields.standby'),
  ...(isFrames.value ? [t('main.frames')] : []),
  ...(isFrameIn.value ? [t('main.frame_in')] : []),
  ...(isFrameOut.value ? [t('main.frame_out')] : []),
  ...metadataDescriptors.value.map(descriptor => descriptor.name),
  ...castingAssetTypes.value
]

const getCsvCastingCell = typeAssets => {
  const nbAssets = typeAssets.reduce((acc, a) => acc + a.nb_occurences, 0)
  if (nbAssets === 0) return ''
  const assetNames = typeAssets
    .map(asset => `${asset.asset_name} (${asset.nb_occurences})`)
    .join(', ')
  return `${nbAssets} assets: ${assetNames}`
}

const getCsvEntries = () =>
  displayedEntities.value.map(entity => {
    const typeGroups = castingByType.value[entity.id] || []
    return [
      entity.name,
      entity.is_casting_standby ? 'X' : '',
      ...(isFrames.value ? [entity.nb_frames] : []),
      ...(isFrameIn.value ? [entity.data.frame_in] : []),
      ...(isFrameOut.value ? [entity.data.frame_out] : []),
      ...metadataDescriptors.value.map(
        descriptor => getOwnValue(entity.data, descriptor.field_name) || ''
      ),
      ...castingAssetTypes.value.map(assetTypeName =>
        getCsvCastingCell(
          typeGroups.find(
            typeAssets => typeAssets[0]?.asset_type_name === assetTypeName
          ) || []
        )
      )
    ]
  })

const exportViewToCsv = () => {
  csv.buildCsvFile(getCsvFileName(), [getCsvFileHeaders(), ...getCsvEntries()])
}

const saveSearchQuery = searchQuery => {
  searchQueryListRef.value?.addSearch(searchQuery)
}

// The knob is a direct child of the header it resizes.
const initResize = (event, descriptorId) => {
  const knob = event.currentTarget
  resizing = { knob, header: knob.parentElement, descriptorId }
  window.addEventListener('mousemove', onResizing)
  window.addEventListener('mouseup', stopResizing)
}

const onResizing = event => {
  const { knob, header, descriptorId } = resizing
  const diff = event.clientX - knob.getBoundingClientRect().left
  const width = header.getBoundingClientRect().width + diff
  if (descriptorId) {
    const newWidth = Math.max(width, 110)
    columnWidth.value = { ...columnWidth.value, [descriptorId]: newWidth }
    preferences.setPreference(
      `breakdown:column-width-descriptor-${descriptorId}`,
      newWidth
    )
  } else {
    const newWidth = Math.max(width, 160)
    columnWidth.value = { ...columnWidth.value, name: newWidth }
    preferences.setPreference(getNameWidthPreferenceKey(), newWidth)
  }
}

const stopResizing = () => {
  window.removeEventListener('mousemove', onResizing)
  window.removeEventListener('mouseup', stopResizing)
  resizing = null
}

const getReadyForPreferenceKey = () =>
  `breakdown:ready-for-${currentProduction.value?.id}`

const resetReadyTaskType = () => {
  readyTaskTypeId.value =
    preferences.getPreference(getReadyForPreferenceKey()) || ''
}

const getNameWidthPreferenceKey = () =>
  'breakdown:column-width-name-' +
  `${castingType.value}-${currentProduction.value.id}`

const resetDisplayHeaders = () => {
  if (isEpisodeCasting.value) {
    metadataDisplayHeaders.value = {}
  } else if (isShotCasting.value) {
    metadataDisplayHeaders.value = { ...SHOT_DISPLAY_HEADERS }
  } else {
    metadataDisplayHeaders.value = { ...ASSET_DISPLAY_HEADERS }
  }
}

const resetColumnWidth = () => {
  const nameWidth = preferences.getPreference(getNameWidthPreferenceKey())
  const descriptorWidths = metadataDescriptors.value
    .map(descriptor => [
      descriptor.id,
      preferences.getPreference(
        `breakdown:column-width-descriptor-${descriptor.id}`
      )
    ])
    .filter(([, width]) => width)
  columnWidth.value = {
    ...columnWidth.value,
    ...(nameWidth ? { name: nameWidth } : {}),
    ...Object.fromEntries(descriptorWidths)
  }
}

// Another user pasting a casting on 50 shots sends 50 events: they are
// gathered over a short window, and past a few entities one request for the
// whole scope replaces one request per entity.
const queueCastingLoad = (entityId, loadEntityCasting) => {
  pendingCastingLoads.set(entityId, loadEntityCasting)
  if (!castingLoadTimer) {
    castingLoadTimer = setTimeout(flushCastingLoads, CASTING_LOAD_DELAY)
  }
}

const flushCastingLoads = () => {
  const loads = [...pendingCastingLoads.values()]
  pendingCastingLoads.clear()
  castingLoadTimer = null
  if (loads.length > MAX_ENTITY_CASTING_LOADS) reloadCasting()
  else loads.forEach(loadEntityCasting => loadEntityCasting())
}

const onEpisodeCastingUpdate = eventData => {
  const episode = store.getters.episodeMap.get(eventData.episode_id)
  if (episode) {
    queueCastingLoad(episode.id, () =>
      store.dispatch('loadEpisodeCasting', episode)
    )
  }
}

const onShotCastingUpdate = eventData => {
  const shot = store.getters.shotMap.get(eventData.shot_id)
  // "all" displays the shots of every sequence.
  const isDisplayed =
    shot && ['all', shot.sequence_id].includes(sequenceId.value)
  if (isDisplayed) {
    queueCastingLoad(shot.id, () => store.dispatch('loadShotCasting', shot))
  }
}

const onAssetCastingUpdate = eventData => {
  const asset = store.getters.assetMap.get(eventData.asset_id)
  if (asset && asset.asset_type_id === assetTypeId.value) {
    queueCastingLoad(asset.id, () => store.dispatch('loadAssetCasting', asset))
  }
}

// socket.io replays nothing emitted while the connection was down,
// so the casting on screen may miss changes made in the meantime:
// reload it once the connection is back, and only then (the first
// connect of the page brings nothing new).
const onSocketDisconnect = () => {
  wasDisconnected = true
}

const onSocketConnect = () => {
  if (wasDisconnected) {
    wasDisconnected = false
    reloadCasting()
  }
}

const SOCKET_EVENTS = {
  'episode:casting-update': onEpisodeCastingUpdate,
  'shot:casting-update': onShotCastingUpdate,
  'asset:casting-update': onAssetCastingUpdate,
  disconnect: onSocketDisconnect,
  connect: onSocketConnect
}

// Watchers
// --------------------------------------------------------------------------

watch(castingType, () => {
  if (isShotCasting.value && displayedSequences.value.length > 0) {
    sequenceId.value = displayedSequences.value[0].id
    assetTypeId.value = ''
  }
  if (isAssetCasting.value && castingAssetTypesOptions.value.length > 0) {
    sequenceId.value = 'all'
    assetTypeId.value =
      route.params.asset_type_id || castingAssetTypesOptions.value[0].value
  }
  resetDisplayHeaders()
  resetColumnWidth()
})

watch(sequenceId, () => {
  if (
    sequenceId.value &&
    displayedSequences.value?.length > 0 &&
    !isAssetCasting.value
  ) {
    store.dispatch('setCastingSequence', sequenceId.value)
    updateUrl()
    resetSelection()
  }
})

watch(assetTypeId, () => {
  if (assetTypeId.value && castingAssetTypesOptions.value.length > 0) {
    store.dispatch('setCastingAssetType', assetTypeId.value)
    updateUrl()
    resetSelection()
  }
})

watch(episodeId, () => {
  if (episodeId.value && episodes.value?.length > 0) {
    if (episodeId.value === 'all') {
      store.dispatch('setCastingForProductionEpisodes')
    }
    resetSelection()
  }
})

watch(castingSequencesOptions, () => {
  if (route.path.indexOf('asset-type') < 0) {
    const routeSequenceId = route.params.sequence_id || 'all'
    sequenceId.value = sequenceMap.value.get(routeSequenceId)
      ? routeSequenceId
      : castingSequencesOptions.value[0]?.value || 'all'
  }
})

watch(castingAssetTypesOptions, () => {
  if (route.path.indexOf('asset-type') > 0) {
    castingType.value = 'asset'
    assetTypeId.value =
      route.params.asset_type_id ||
      castingAssetTypesOptions.value[0]?.value ||
      ''
  }
})

watch(currentProduction, () => {
  leaveEpisodeRoute()
  resetColumnWidth()
  resetReadyTaskType()
})

watch(readyTaskTypeId, () => {
  preferences.setPreference(getReadyForPreferenceKey(), readyTaskTypeId.value)
})

watch(displayedSequences, () => {
  store.commit('CASTING_SET_SEQUENCES', displayedSequences.value)
})

// The URL holds the line filters that are set, for the searches saved from
// it. It replaces its entry of the history: a push would stack one per letter
// typed.
watch([lineFilter, castedAssetSearch], () => {
  router.replace({
    query: {
      ...route.query,
      asset: castedAssetSearch.value.trim() || undefined,
      lines: lineFilter.value === 'all' ? undefined : lineFilter.value
    }
  })
})

// A saved search, or the back button, sets them from outside. The URL holds
// the asset trimmed: the field keeps the space being typed.
watch([() => route.query.lines, () => route.query.asset], () => {
  const { asset, lines } = readLineFilters(route.query)
  lineFilter.value = lines
  if (asset !== castedAssetSearch.value.trim()) castedAssetSearch.value = asset
})

// Searches coming from elsewhere (saved queries, back button). The page
// writes its own search in the URL too: that one is already applied, running
// it again would filter and sort every asset twice per keystroke.
watch(
  () => route.query.search,
  search => {
    if ((search || '') !== appliedSearch) {
      searchFieldRef.value?.setValue(search)
      onSearchChange(search)
    }
  }
)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  leaveEpisodeRoute()
  load()
  resetSequenceOption()
  store.dispatch('setLastProductionScreen', 'breakdown')
  isTextMode.value = preferences.getBoolPreference('breakdown:text-mode')
  window.addEventListener('keydown', onKeyDown, false)
  Object.entries(SOCKET_EVENTS).forEach(([eventName, handler]) => {
    socket.on(eventName, handler)
  })
  resetDisplayHeaders()
  resetColumnWidth()
  resetReadyTaskType()
  if (!searchFieldRef.value?.getValue() && route.query.search) {
    searchFieldRef.value?.setValue(route.query.search)
  }
})

onBeforeUnmount(() => {
  clearTimeout(castingLoadTimer)
  window.removeEventListener('keydown', onKeyDown)
  Object.entries(SOCKET_EVENTS).forEach(([eventName, handler]) => {
    socket.off(eventName, handler)
  })
})

// Head
// --------------------------------------------------------------------------

useHead({
  title: computed(() =>
    isTVShow.value
      ? `${currentProduction.value?.name || ''}` +
        ` - ${currentEpisode.value?.name || ''}` +
        ` | ${t('breakdown.title')} - Kitsu`
      : `${currentProduction.value.name} | ${t('breakdown.title')} - Kitsu`
  )
})
useHelpPage('guides/production/breakdown-casting/')
useBreakdownTour({
  isReady: computed(() => !isListLoading.value),
  isManager: isCurrentUserManager,
  selection
})
</script>

<style lang="scss" scoped>
// The comboboxes carry a label above their control: the buttons line up with
// the control, not with the middle of label + control.
// Wraps rather than squeezing its controls: the room depends on the asset
// picker next to it as much as on the screen.
.casting-toolbar {
  align-items: flex-end;
  flex-wrap: wrap;
  // The filler fills the first row: only the wrapped buttons move right.
  justify-content: flex-end;
  row-gap: var(--space-2);
}

// The buttons are as tall as the comboboxes and the field next to them.
.casting-toolbar :deep(.button) {
  height: 40px;
  min-width: 40px;
}

// Same height as the other controls of the toolbar, or its label sits higher
// than theirs.
.casting-toolbar :deep(.task-type-combo) {
  align-items: center;
  box-sizing: border-box;
  display: flex;
  height: 40px;

  .selector {
    flex: 1;
    min-height: 0;
  }
}

.casted-asset-search {
  border-radius: var(--radius-md);
  flex: 1 1 140px;
  height: 40px;
  min-width: 140px;
  max-width: 200px;
}

// the asset picker is the side panel: wider than a task panel, for its tiles
.breakdown :deep(.side-column) {
  max-width: 460px;
  width: 460px;
}

.assets-column {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  height: 100%;
  overflow-y: auto;
  padding: 14px;
}

.asset-type,
.sequence {
  text-transform: uppercase;
  color: var(--text-alt);
  border-bottom: 1px solid $light-grey;
  font-size: var(--font-size-lg);
  margin-bottom: var(--space-4);
}

.asset-type {
  margin-top: var(--space-4);
  margin-bottom: var(--space-2);
}

.asset-list {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
}

.subtitle {
  border-bottom: 0;
  margin-top: 0.1em;
  margin-bottom: 0;
}

.filters-area {
  margin-bottom: var(--space-2);

  .search-field-wrapper {
    margin-right: var(--space-2);
  }
}

// Same borders as the cells of the lines (ShotLine), or the separators of
// the header sit one pixel off the ones below.
.entity-header,
.description-header,
.descriptor-header,
.frames-header,
.asset-type-header,
.standby-header {
  border-left: 1px solid $light-grey;
  padding-left: 10px;
  align-self: stretch;
  display: flex;
  align-items: center;
}

.description-header {
  min-width: 250px;
  max-width: 250px;
}

.descriptor-header {
  min-width: 110px;
  max-width: 110px;
}

.descriptor-departments {
  display: inline-flex;
  gap: 2px;
}

.frames-header {
  min-width: 81px;
  max-width: 81px;
  justify-content: right;
  padding-right: var(--space-2);
}

.asset-type-header {
  align-items: flex-start;
  flex-direction: column;
  justify-content: center;
  padding-left: var(--space-4);
  min-width: 150px;
  max-width: 150px;
}

.standby-header {
  max-width: 60px;
  min-width: 60px;
  text-align: center;
  justify-content: center;
  padding-left: 0;
}

.entity-header {
  border-top-left-radius: var(--radius-md);
  border-left: 0;
  border-right: 1px solid $light-grey;
  margin: 0;
  max-width: 301px;
  min-width: 301px;
  padding-left: var(--space-2);
  left: 0;
  position: sticky;
}

.actions {
  border-left: 1px solid $light-grey;
  border-top-right-radius: var(--radius-md);
  height: 45px;
  text-align: right;
}

.casting-header {
  background: white;
  border-bottom: 2px solid $light-grey;
  font-size: var(--font-size-lg);
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  font-weight: 600;
  letter-spacing: 1px;
  min-height: 40px;
  padding: 0;
  position: sticky;
  top: 0;
  text-transform: uppercase;
  z-index: 20;

  div {
    background: var(--background);
    padding-top: var(--space-2);
    padding-bottom: var(--space-2);
  }

  // Closes the last column like the right border of the lines does: as tall
  // as the header, not a centered stub.
  .actions {
    align-self: stretch;
    height: auto;
    padding: 0;
  }

  .dark & {
    background: $dark-grey-light;
  }
}

.list-options {
  position: relative;
}

// Transparent and no taller than the header: an opaque knob hanging below it
// cut the bottom border at each resizable column.
.casting-header div.resizable-knob {
  align-self: stretch;
  background: transparent;
  cursor: col-resize;
  padding: 0;
  width: 5px;

  &:hover {
    background: $grey;
  }
}

.casting-list {
  overflow: auto;

  // the skeleton is cut at the bottom of the panel: nothing to scroll yet
  &.is-loading {
    overflow: hidden;
  }

  // A sticky element never leaves its containing block: the lines must be as
  // tall and as wide as their content (a stretched flex item is as tall as
  // the visible area and lets its content overflow), or the header leaves
  // after one screen and the names after one screen width.
  .shot-lines {
    min-width: max-content;
  }

  .actions {
    width: 100%;
    text-align: right;
  }
}

.query-list {
  margin-bottom: var(--space-2);
}

// the casting is a sheet of the page color, framed like the lists of the
// other pages
.casting-list {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
}

// Mobile is read-only: the casting alone, as one card per entity (see
// ShotLine), without the asset picker, the exports and the info columns.
@media screen and (max-width: 768px) {
  // (the layout folds the toolbar behind a funnel)
  .list-options,
  .desktop-only,
  .casting-header {
    display: none;
  }

  // No selection means no add, remove, label or paste action on the casting.
  // Cards fit the screen: they do not take the width of the desktop columns.
  .shot-lines {
    min-width: 0;
    pointer-events: none;
  }
}
</style>
