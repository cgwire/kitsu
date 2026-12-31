<template>
  <div class="new-production page">
    <div class="columns">
      <div class="column is-offset-one-quarter is-half">
        <section class="hero">
          <div class="hero-body">
            <h1 class="title">
              {{ $t('productions.creation.create_production') }}
            </h1>
          </div>
        </section>
        <timeline-item
          :title="$t('productions.creation.give_a_name')"
          :subtitle="$t('productions.creation.give_a_name_description')"
          :step="1"
          :is-completed="hasValidName"
        >
          <text-field
            ref="nameField"
            class="name-field"
            :placeholder="$t('productions.creation.placeholder_name')"
            v-model.trim="productionToCreate.name"
          />
        </timeline-item>
        <timeline-item
          :title="$t('productions.creation.choose_template')"
          :subtitle="$t('productions.creation.choose_template_description')"
          :step="2"
          :is-completed="!!productionToCreate.project_template_id"
          :optional="true"
        >
          <combobox-styled
            :options="projectTemplateOptions"
            :label="$t('project_templates.title')"
            v-model="productionToCreate.project_template_id"
            thin
          />
        </timeline-item>
        <template v-if="!productionToCreate.project_template_id">
          <timeline-item
            :title="$t('productions.creation.production_settings')"
            :subtitle="
              $t('productions.creation.production_settings_description')
            "
            :step="3"
            :is-completed="hasValidSettings"
          >
            <div class="flexrow">
              <combobox-styled
                class="flexrow-item"
                :options="productionTypeOptions"
                :label="$t('productions.fields.type')"
                locale-key-prefix="productions.type."
                v-model="productionToCreate.settings.type"
                thin
              />
              <combobox-styled
                class="flexrow-item"
                :options="productionStyleOptions"
                :label="$t('productions.fields.style')"
                locale-key-prefix="productions.style."
                v-model="productionToCreate.settings.style"
                thin
              />
            </div>
            <div class="mb1 explanation">
              {{ $t('productions.creation.explanation_type') }}
            </div>
            <div class="flexrow">
              <text-field
                class="flexrow-item"
                input-class=" is-small is-size-4"
                :label="$t('productions.fields.fps')"
                type="number"
                :max="60"
                :step="0.001"
                :placeholder="$t('productions.creation.placeholder_fps')"
                :errored="!hasValidFPS"
                v-model="productionToCreate.settings.fps"
              />
              <span class="input-separator flexrow-item mr1"></span>
              <text-field
                class="flexrow-item mr0"
                input-class=" is-small is-size-3"
                :label="$t('productions.fields.ratio')"
                type="number"
                :step="0.01"
                :placeholder="$t('productions.creation.placeholder_ratio1')"
                v-model="productionToCreate.settings.ratio[0]"
              />
              <span class="input-separator flexrow-item mt15 mr0">:</span>
              <text-field
                class="flexrow-item"
                input-class=" is-small is-size-2"
                type="number"
                :step="1"
                :placeholder="$t('productions.creation.placeholder_ratio2')"
                :empty-label="true"
                v-model="productionToCreate.settings.ratio[1]"
              />
              <span class="input-separator flexrow-item mr1"></span>
              <text-field
                class="flexrow-item mr0 ml2"
                input-class=" is-small is-size-4"
                :label="$t('productions.fields.resolution')"
                type="number"
                :step="1"
                :placeholder="
                  $t('productions.creation.placeholder_resolution1')
                "
                v-model="productionToCreate.settings.resolution[0]"
              />
              <span class="input-separator flexrow-item mt15 mr05">x</span>
              <text-field
                class="flexrow-item"
                input-class=" is-small is-size-4"
                type="number"
                :placeholder="
                  $t('productions.creation.placeholder_resolution2')
                "
                :step="1"
                :empty-label="true"
                v-model="productionToCreate.settings.resolution[1]"
              />
            </div>
            <div class="mb1 explanation">
              {{ $t('productions.creation.explanation_video') }}
            </div>
            <div>
              <label class="label">
                {{ $t('productions.creation.start_and_end_dates') }}
              </label>
              <div class="date-picker-wrapper">
                <date-field
                  :can-delete="false"
                  :label="$t('main.start_date')"
                  :max-date="productionToCreate.settings.dateEnd"
                  :placeholder="startDatePlaceholder"
                  v-model="productionToCreate.settings.dateStart"
                />
                <span class="input-separator">-</span>
                <date-field
                  :can-delete="false"
                  :label="$t('main.end_date')"
                  :min-date="productionToCreate.settings.dateStart"
                  :placeholder="endDatePlaceholder"
                  v-model="productionToCreate.settings.dateEnd"
                />
              </div>
            </div>
            <div class="mb1 explanation">
              {{ $t('productions.creation.explanation_date') }}
            </div>
          </timeline-item>
          <timeline-item
            :title="$t('productions.creation.select_asset_task_type')"
            :subtitle="
              $t('productions.creation.select_asset_task_type_description')
            "
            :step="4"
            :is-completed="hasValidAssetTaskTypes"
            v-if="!isShotsOnly"
          >
            <draggable
              item-key="id"
              v-model="productionToCreate.assetTaskTypes"
            >
              <template #item="{ element: taskType }">
                <task-type-name
                  class="task-type"
                  deletable
                  :task-type="taskType"
                  @delete="deleteFromList(taskType, 'assetTaskTypes')"
                />
              </template>
              <template #header>
                <div class="flexrow mb1">
                  <combobox-task-type
                    class="is-inline inline-task-type-combo flexrow-item mb0"
                    :task-type-list="availableAssetTaskTypes"
                    add-placeholder
                    @update:model-value="
                      id =>
                        productionToCreate.assetTaskTypes.push(
                          taskTypeMap.get(id)
                        )
                    "
                    v-if="availableAssetTaskTypes.length"
                  />
                  <button
                    class="button is-link flexrow-item"
                    @click="onAddLibraryAssetTaskTypeClicked"
                  >
                    {{ $t('task_types.add_task_type_to_library') }}
                  </button>
                </div>
              </template>
            </draggable>
          </timeline-item>
          <timeline-item
            :title="$t('productions.creation.select_shot_task_type')"
            :subtitle="
              $t('productions.creation.select_shot_task_type_description')
            "
            :step="isShotsOnly ? 4 : 5"
            :is-completed="hasValidShotTaskTypes"
            v-if="!isAssetsOnly"
          >
            <draggable item-key="id" v-model="productionToCreate.shotTaskTypes">
              <template #item="{ element: taskType }">
                <task-type-name
                  class="task-type"
                  deletable
                  :task-type="taskType"
                  @delete="deleteFromList(taskType, 'shotTaskTypes')"
                />
              </template>
              <template #header>
                <div class="flexrow mb1">
                  <combobox-task-type
                    class="is-inline inline-task-type-combo flexrow-item mb0"
                    :task-type-list="availableShotTaskTypes"
                    add-placeholder
                    @update:model-value="
                      id =>
                        productionToCreate.shotTaskTypes.push(
                          taskTypeMap.get(id)
                        )
                    "
                    v-if="availableShotTaskTypes.length"
                  />
                  <button
                    class="button is-link flexrow-item"
                    @click="onAddLibraryShotTaskTypeClicked"
                  >
                    {{ $t('task_types.add_task_type_to_library') }}
                  </button>
                </div>
              </template>
            </draggable>
          </timeline-item>
          <timeline-item
            :title="$t('productions.creation.select_task_status')"
            :subtitle="
              $t('productions.creation.select_task_status_description')
            "
            :step="isShotsOnly || isAssetsOnly ? 5 : 6"
            :is-completed="hasValidTaskStatuses"
          >
            <div class="flexrow">
              <combobox-status
                class="flexrow-item"
                :task-status-list="availableTaskStatuses"
                :with-margin="false"
                add-placeholder
                @update:model-value="
                  id =>
                    productionToCreate.taskStatuses.push(taskStatusMap.get(id))
                "
                v-if="availableTaskStatuses.length > 0"
              />
              <button
                class="button is-link flexrow-item"
                @click="onAddLibraryTaskStatusClicked"
              >
                {{ $t('task_status.add_task_status_to_library') }}
              </button>
            </div>
            <div class="flexrow mt1">
              <validation-tag
                class="task-status flexrow-item"
                :task="{ task_status_id: taskStatus.id }"
                :key="taskStatus.id"
                pointer
                is-static
                @click="deleteFromList(taskStatus, 'taskStatuses')"
                v-for="taskStatus in productionToCreate.taskStatuses"
              />
            </div>
          </timeline-item>
          <timeline-item
            :title="$t('productions.creation.add_asset_types')"
            :subtitle="$t('productions.creation.add_asset_types_description')"
            :step="isAssetsOnly ? 6 : 7"
            :is-completed="hasValidAssetTypes"
            v-if="!isShotsOnly"
          >
            <div class="flexrow asset-types mb1">
              <combobox
                class="flexrow-item"
                :options="availableAssetTypes"
                :with-margin="false"
                @update:model-value="
                  id => {
                    assetTypeMap.get(id) &&
                      productionToCreate.assetTypes.push(assetTypeMap.get(id))
                  }
                "
                v-if="availableAssetTypes.length > 1"
              />
              <button
                class="button is-link flexrow-item"
                @click="onAddLibraryAssetTypeClicked"
              >
                {{ $t('asset_types.add_asset_type_to_library') }}
              </button>
            </div>
            <div class="flexrow mt1">
              <span
                :key="assetType.id"
                class="asset-type-name flexrow-item"
                role="button"
                tabindex="0"
                @click="deleteFromList(assetType, 'assetTypes')"
                @keydown.enter.prevent="deleteFromList(assetType, 'assetTypes')"
                @keydown.space.prevent="deleteFromList(assetType, 'assetTypes')"
                v-for="assetType in productionToCreate.assetTypes"
              >
                {{ assetType.name }}
              </span>
            </div>
          </timeline-item>
        </template>
        <timeline-item
          :title="$t('productions.creation.add_assets')"
          :subtitle="$t('productions.creation.add_assets_description')"
          :step="
            productionToCreate.project_template_id ? 3 : isAssetsOnly ? 7 : 8
          "
          :is-completed="hasValidAssets"
          :optional="true"
          :is-last="isAssetsOnly"
          v-if="!isShotsOnly"
        >
          <div class="import-content">
            <span class="tag mr1" v-if="nbAssetsToImport > 0">
              {{ nbAssetsToImport }}
              {{ $t('productions.creation.assets_to_import') }}
            </span>
            <button
              class="button import-button"
              :disabled="createdProduction !== null"
              @click="showAssetsImportModal"
            >
              {{ $t('productions.creation.import_assets_button') }}
            </button>
          </div>
        </timeline-item>
        <timeline-item
          :title="$t('productions.creation.add_shots')"
          :subtitle="$t('productions.creation.add_shots_description')"
          :step="shotsImportStep"
          :is-completed="hasValidShots"
          :optional="true"
          is-last
          v-if="!isAssetsOnly"
        >
          <div class="import-content">
            <span class="tag mr1" v-if="nbShotsToImport > 0">
              {{ nbShotsToImport }}
              {{ $t('productions.creation.shots_to_import') }}
            </span>
            <button
              class="button import-button"
              :disabled="createdProduction !== null"
              @click="showShotsImportModal"
            >
              {{ $t('productions.creation.import_shots_button') }}
            </button>
          </div>
        </timeline-item>
        <section class="has-text-centered mt2">
          <p v-if="errors.importingAssets" class="error">
            {{ $t('productions.creation.errorImportingAssets') }}
            <template
              :key="detail"
              v-for="detail in getImportErrorDetails(
                errors.importingAssetsError
              )"
            >
              <br />
              {{ detail }}
            </template>
          </p>
          <p v-if="errors.importingShots" class="error">
            {{ $t('productions.creation.errorImportingShots') }}
            <template
              :key="detail"
              v-for="detail in getImportErrorDetails(
                errors.importingShotsError
              )"
            >
              <br />
              {{ detail }}
            </template>
          </p>
          <p v-if="errors.creatingProduction" class="error">
            {{ creationErrorText }}
            {{ errors.creatingProductionError }}
          </p>
          <button
            class="button big-button"
            v-if="createdProduction && !loading.createProduction"
            @click="openCreatedProduction"
          >
            {{ $t('productions.creation.open_production') }}
          </button>
          <button
            class="button big-button"
            v-else-if="hasAllDataCorrect"
            @click="createProduction"
          >
            <spinner
              class="mr05 mt05"
              :size="20"
              is-white
              v-if="loading.createProduction"
            />
            {{ $t('productions.creation.create_button') }}
          </button>
          <button class="button big-button" v-else>
            {{ $t('productions.creation.create_button_disabled') }}
          </button>
        </section>
      </div>
    </div>

    <edit-task-type-modal
      :active="modals.isAddTaskTypeDisplayed"
      :is-loading="loading.creatingTaskType"
      :is-error="errors.creatingTaskType"
      :for-entity="taskTypeForEntity"
      @cancel="modals.isAddTaskTypeDisplayed = false"
      @confirm="createTaskType"
    />

    <edit-task-status-modal
      :active="modals.isAddTaskStatusDisplayed"
      :is-loading="loading.creatingTaskStatus"
      :is-error="errors.creatingTaskStatus"
      @cancel="modals.isAddTaskStatusDisplayed = false"
      @confirm="createTaskStatus"
    />

    <edit-asset-type-modal
      :active="modals.isAddAssetTypeDisplayed"
      :is-loading="loading.creatingAssetType"
      :is-error="errors.creatingAssetType"
      @cancel="modals.isAddAssetTypeDisplayed = false"
      @confirm="createAssetType"
    />

    <import-render-modal
      :active="modals.isAssetsImportRenderDisplayed"
      :is-loading="loading.importingAssets"
      :is-error="errors.importingAssets"
      :import-error="errors.importingAssetsError"
      :parsed-csv="parsedAssetsCSV"
      :columns="assetsRenderColumns"
      :data-matchers="assetsDataMatchers"
      :database="{}"
      :disable-update="true"
      :is-pasted="Boolean(pastedAssetsData)"
      @reupload="resetAssetsImport"
      @confirm="uploadAssetsImportFile"
      @cancel="toggleModal('isAssetsImportRenderDisplayed')"
    />

    <import-modal
      ref="import-assets-modal"
      :active="modals.isAssetsImportDisplayed"
      :is-loading="loading.importingAssets"
      :is-error="errors.readingAssetsCsv"
      :columns="assetsDataMatchers"
      :optional-columns="assetsOptionalColumns"
      :generic-columns="genericColumns"
      :pasted-data="pastedAssetsData"
      @confirm="renderAssetsImport"
      @cancel="toggleModal('isAssetsImportDisplayed')"
    />

    <import-render-modal
      :active="modals.isShotsImportRenderDisplayed"
      :is-loading="loading.importingShots"
      :is-error="errors.importingShots"
      :import-error="errors.importingShotsError"
      :parsed-csv="parsedShotsCSV"
      :columns="shotsRenderColumns"
      :data-matchers="shotsDataMatchers"
      :database="{}"
      :disable-update="true"
      :required-values="shotsDataMatchers"
      :is-pasted="Boolean(pastedShotsData)"
      @reupload="resetShotsImport"
      @confirm="uploadShotsImportFile"
      @cancel="toggleModal('isShotsImportRenderDisplayed')"
    />

    <import-modal
      ref="import-shots-modal"
      :active="modals.isShotsImportDisplayed"
      :is-loading="loading.importingShots"
      :is-error="errors.readingShotsCsv"
      :columns="shotsDataMatchers"
      :optional-columns="shotsOptionalColumns"
      :generic-columns="genericColumns"
      :pasted-data="pastedShotsData"
      @confirm="renderShotsImport"
      @cancel="toggleModal('isShotsImportDisplayed')"
    />
  </div>
</template>

<script setup>
import draggable from 'vuedraggable'
import moment from 'moment'
import { computed, onMounted, reactive, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useIntroTour } from '@/composables/tours/intro'
import csv from '@/lib/csv'
import { isBuiltInDescriptorName } from '@/lib/descriptors'
import { logRequestFailure } from '@/lib/errors'
import { removeModelFromList } from '@/lib/models'
import { formatDisplayDate } from '@/lib/time'
import { sortByName } from '@/lib/sorting'
import {
  PRODUCTION_STYLE_OPTIONS,
  PRODUCTION_TYPE_OPTIONS
} from '@/lib/productions'

import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import DateField from '@/components/widgets/DateField.vue'
import EditAssetTypeModal from '@/components/modals/EditAssetTypeModal.vue'
import EditTaskStatusModal from '@/components/modals/EditTaskStatusModal.vue'
import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import Spinner from '@/components/widgets/Spinner.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'
import TextField from '@/components/widgets/TextField.vue'
import TimelineItem from '@/components/pages/production/TimelineItem.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

import assetTypeStore from '@/store/modules/assettypes'
import taskStatusStore from '@/store/modules/taskstatus.js'
import taskTypeStore from '@/store/modules/tasktypes'

const { t } = useI18n()
const router = useRouter()
const store = useStore()

const nameField = useTemplateRef('nameField')
const importAssetsModal = useTemplateRef('import-assets-modal')
const importShotsModal = useTemplateRef('import-shots-modal')

const errors = reactive({
  creatingProduction: false,
  creatingProductionError: '',
  creatingTaskType: false,
  creatingTaskStatus: false,
  creatingAssetType: false,
  importingAssets: false,
  importingAssetsError: null,
  importingShots: false,
  importingShotsError: null,
  readingAssetsCsv: false,
  readingShotsCsv: false
})
const loading = reactive({
  createProduction: false,
  importingAssets: false,
  importingShots: false,
  creatingTaskType: false,
  creatingTaskStatus: false,
  creatingAssetType: false
})
const modals = reactive({
  isAddAssetTypeDisplayed: false,
  isAddTaskStatusDisplayed: false,
  isAddTaskTypeDisplayed: false,
  isAssetsImportDisplayed: false,
  isAssetsImportRenderDisplayed: false,
  isShotsImportDisplayed: false,
  isShotsImportRenderDisplayed: false
})
// Once Zou has created the production, the page can only open it.
const createdProduction = ref(null)
const parsedAssetsCSV = ref([])
const parsedShotsCSV = ref([])
// The data of each import preview, when pasted: they come back to the import
// modal from the preview, to be edited.
const pastedAssetsData = ref('')
const pastedShotsData = ref('')
const productionToCreate = reactive({
  assetsToAdd: null,
  assetTypes: [],
  assetTaskTypes: [],
  name: null,
  project_template_id: null,
  settings: {
    dateStart: null,
    dateEnd: null,
    fps: 25,
    ratio: [16, 9],
    resolution: [1920, 1080],
    style: PRODUCTION_STYLE_OPTIONS[0].value,
    type: PRODUCTION_TYPE_OPTIONS[0].value
  },
  shotsToAdd: null,
  shotTaskTypes: [],
  taskStatuses: []
})
const assetsOptionalColumns = ['Description', 'Ready for', 'Resolution']
const shotsOptionalColumns = [
  'Description',
  'Frames',
  'Frame In',
  'Frame Out',
  'FPS',
  'Resolution'
]
const taskTypeForEntity = ref('Asset')
const genericColumns = [
  'metadata_column_name => text value',
  'task_type_name => task_status_name',
  'task_type_name comment => comment text',
  'task_type_name assignations => full names or emails, separated by commas',
  'task_type_name priority => 0 (normal) to 3 (emergency)'
]
const productionStyleOptions = PRODUCTION_STYLE_OPTIONS
const productionTypeOptions = PRODUCTION_TYPE_OPTIONS

const assetTaskTypes = computed(() => store.getters.assetTaskTypes)
const assetTypes = computed(() => store.getters.assetTypes)
const productionStatus = computed(() => store.getters.productionStatus)
const projectTemplates = computed(() => store.getters.projectTemplates)
const shotTaskTypes = computed(() => store.getters.shotTaskTypes)
const taskStatus = computed(() => store.getters.taskStatus)

const projectTemplateOptions = computed(() => [
  { label: t('productions.creation.no_template'), value: null },
  ...projectTemplates.value.map(template => ({
    label: template.name,
    value: template.id
  }))
])

const assetTypeMap = computed(() => assetTypeStore.cache.assetTypeMap)
const taskStatusMap = computed(() => taskStatusStore.cache.taskStatusMap)
const taskTypeMap = computed(() => taskTypeStore.cache.taskTypeMap)

// A template hides the settings steps: the production takes its type, its task
// types, and its metadata columns from it, whatever these steps hold.
const pickedTemplate = computed(() =>
  projectTemplates.value.find(
    ({ id }) => id === productionToCreate.project_template_id
  )
)
const productionType = computed(() =>
  pickedTemplate.value
    ? pickedTemplate.value.production_type
    : productionToCreate.settings.type
)
const isTVShow = computed(() => productionType.value === 'tvshow')
const isAssetsOnly = computed(() => productionType.value === 'assets')
const isShotsOnly = computed(() => productionType.value === 'shots')

const shotsImportStep = computed(() => {
  if (productionToCreate.project_template_id) return isShotsOnly.value ? 3 : 4
  return isShotsOnly.value ? 6 : 9
})

const assetsDataMatchers = computed(() =>
  isTVShow.value ? ['Episode', 'Type', 'Name'] : ['Type', 'Name']
)

const shotsDataMatchers = computed(() =>
  isTVShow.value ? ['Episode', 'Sequence', 'Name'] : ['Sequence', 'Name']
)

const getTaskTypeColumns = ({ name }) => [
  name,
  `${name} comment`,
  `${name} assignations`,
  `${name} priority`
]

// A template just created has no task types in the store until this page
// reloads the list. Zou does not create a metadata column without a name, or
// with the name of a built-in field, but a template can hold one.
const getTemplateColumns = (entityType, taskTypes) => {
  const { metadata_descriptors, task_types } = pickedTemplate.value
  return [
    ...(metadata_descriptors ?? [])
      .filter(
        ({ entity_type, name }) =>
          entity_type === entityType &&
          name &&
          !isBuiltInDescriptorName(entityType, name)
      )
      .map(({ name }) => name),
    ...taskTypes
      .filter(({ id }) => task_types?.includes(id))
      .flatMap(getTaskTypeColumns)
  ]
}

// The metadata and task columns of the production.
const assetsProductionColumns = computed(() =>
  pickedTemplate.value
    ? getTemplateColumns('Asset', assetTaskTypes.value)
    : productionToCreate.assetTaskTypes.flatMap(getTaskTypeColumns)
)

const shotsProductionColumns = computed(() =>
  pickedTemplate.value
    ? getTemplateColumns('Shot', shotTaskTypes.value)
    : productionToCreate.shotTaskTypes.flatMap(getTaskTypeColumns)
)

// A metadata column of a template can have the name of another column.
const assetsRenderColumns = computed(() => [
  ...new Set([
    ...assetsDataMatchers.value,
    ...assetsOptionalColumns,
    ...assetsProductionColumns.value
  ])
])

const shotsRenderColumns = computed(() => [
  ...new Set([
    ...shotsDataMatchers.value,
    ...shotsOptionalColumns,
    ...shotsProductionColumns.value
  ])
])

const allowedProductionTypes = computed(() =>
  PRODUCTION_TYPE_OPTIONS.map(option => option.value)
)

const isEmpty = value => value === null || value === undefined || value === ''

const isFloat = value => !isEmpty(value) && /^[(\d)*,(\d)+]|(\d)+$/.test(value)

const isInteger = value => !isEmpty(value) && /^\d+$/.test(value)

const hasValidName = computed(() => !isEmpty(productionToCreate.name))
const hasValidStartDate = computed(
  () => !isEmpty(productionToCreate.settings.dateStart)
)
const hasValidEndDate = computed(
  () => !isEmpty(productionToCreate.settings.dateEnd)
)
const hasValidAssets = computed(() => nbAssetsToImport.value > 0)
const hasValidAssetTypes = computed(
  () => productionToCreate.assetTypes.length > 0
)
const hasValidShots = computed(() => nbShotsToImport.value > 0)

const hasValidFPS = computed(() => {
  const fps = parseFloat(productionToCreate.settings.fps)
  return fps > 0 && fps <= 60
})

const hasValidRatio = computed(() => {
  if (isEmpty(productionToCreate.settings.ratio)) return false
  return (
    productionToCreate.settings.ratio.length === 2 &&
    isFloat(productionToCreate.settings.ratio[0]) &&
    isInteger(productionToCreate.settings.ratio[1])
  )
})

const hasValidResolution = computed(() => {
  if (isEmpty(productionToCreate.settings.resolution)) return false
  return (
    productionToCreate.settings.resolution.length === 2 &&
    isInteger(productionToCreate.settings.resolution[0]) &&
    isInteger(productionToCreate.settings.resolution[1])
  )
})

const hasValidType = computed(() =>
  allowedProductionTypes.value.includes(productionToCreate.settings.type)
)

const hasValidSettings = computed(
  () =>
    hasValidType.value &&
    hasValidFPS.value &&
    hasValidRatio.value &&
    hasValidResolution.value &&
    hasValidStartDate.value &&
    hasValidEndDate.value
)

const hasValidAssetTaskTypes = computed(
  () => productionToCreate.assetTaskTypes.length > 0
)
const hasValidShotTaskTypes = computed(
  () => productionToCreate.shotTaskTypes.length > 0
)
const hasValidTaskStatuses = computed(
  () => productionToCreate.taskStatuses.length > 0
)

const hasAllDataCorrect = computed(() => {
  if (productionToCreate.project_template_id) return hasValidName.value
  return (
    hasValidName.value &&
    hasValidSettings.value &&
    (hasValidAssetTaskTypes.value || isShotsOnly.value) &&
    (hasValidShotTaskTypes.value || isAssetsOnly.value) &&
    hasValidTaskStatuses.value &&
    (hasValidAssetTypes.value || isShotsOnly.value)
  )
})

// Once Zou has created the production, what fails is its setup.
const creationErrorText = computed(() =>
  createdProduction.value
    ? t('productions.creation.error_setup')
    : t('productions.creation.error')
)

const availableAssetTaskTypes = computed(() =>
  assetTaskTypes.value.filter(
    att => !productionToCreate.assetTaskTypes.includes(att) && !att.archived
  )
)

const availableAssetTypes = computed(() => {
  const sorted = sortByName(
    assetTypes.value.filter(at => !productionToCreate.assetTypes.includes(at))
  )
  return [
    { name: t('asset_types.add_asset_type_placeholder'), id: '-' },
    ...sorted
  ].map(at => ({ label: at.name, value: at.id }))
})

const availableShotTaskTypes = computed(() =>
  shotTaskTypes.value.filter(
    stt => !productionToCreate.shotTaskTypes.includes(stt) && !stt.archived
  )
)

const availableTaskStatuses = computed(() =>
  taskStatus.value.filter(
    status =>
      !productionToCreate.taskStatuses.includes(status) &&
      !status.is_default &&
      !status.for_concept
  )
)

const nbAssetsToImport = computed(() => {
  if (productionToCreate.assetsToAdd) {
    const lines = productionToCreate.assetsToAdd.filter(l => l.length > 1)
    return lines.length - 1
  }
  return 0
})

const nbShotsToImport = computed(() => {
  if (productionToCreate.shotsToAdd) {
    const lines = productionToCreate.shotsToAdd.filter(l => l.length > 1)
    return lines.length - 1
  }
  return 0
})

const startDatePlaceholder = computed(() =>
  formatDisplayDate(moment(), store.getters.dateFormat)
)
const endDatePlaceholder = computed(() =>
  formatDisplayDate(moment().add(3, 'month'), store.getters.dateFormat)
)

const deleteFromList = (object, listName) => {
  productionToCreate[listName] = removeModelFromList(
    productionToCreate[listName],
    object
  )
}

const createProductionSettings = async ({ hasAssets, hasShots }) => {
  const { assetTaskTypes, assetTypes, shotTaskTypes, taskStatuses } =
    productionToCreate
  // The priority restarts at 1 for each entity kind.
  const taskTypes = [
    hasAssets ? assetTaskTypes : [],
    hasShots ? shotTaskTypes : []
  ].flatMap(entityTaskTypes =>
    entityTaskTypes.map(({ id }, index) => ({
      taskTypeId: id,
      priority: index + 1
    }))
  )
  await store.dispatch('addSettingsToProduction', {
    production: createdProduction.value,
    taskTypes,
    taskStatusIds: taskStatuses.map(status => status.id),
    assetTypeIds: hasAssets ? assetTypes.map(assetType => assetType.id) : []
  })
}

// Stored right before its upload: the store keeps one file per entity type,
// and another page may import its own during the creation.
const storeImportFile = (mutation, data) => {
  const formData = new FormData()
  const file = new File([csv.turnEntriesToCsvString(data)], 'import.csv', {
    type: 'text/csv'
  })
  formData.append('file', file)
  store.commit(mutation, formData)
}

const createAssets = async () => {
  if (productionToCreate.assetsToAdd !== null) {
    loading.importingAssets = true
    errors.importingAssets = false
    try {
      storeImportFile('ASSET_CSV_FILE_SELECTED', productionToCreate.assetsToAdd)
      await store.dispatch('uploadAssetFile', {
        production: createdProduction.value
      })
    } catch (err) {
      errors.importingAssets = true
      errors.importingAssetsError = err
      logRequestFailure(err)
    } finally {
      loading.importingAssets = false
    }
  }
}

const createShots = async () => {
  if (productionToCreate.shotsToAdd !== null) {
    loading.importingShots = true
    errors.importingShots = false
    try {
      storeImportFile('SHOT_CSV_FILE_SELECTED', productionToCreate.shotsToAdd)
      await store.dispatch('uploadShotFile', {
        production: createdProduction.value
      })
    } catch (err) {
      errors.importingShots = true
      errors.importingShotsError = err
      logRequestFailure(err)
    } finally {
      loading.importingShots = false
    }
  }
}

// What Zou said of an import it refused, as the import preview shows it, or
// that a timed out import goes on in the background.
const getImportErrorDetails = err => {
  if (err?.isTimeout) return [t('main.csv.error_timeout')]
  if (err?.status !== 400) return []
  const body = err.body || {}
  return [
    body.message,
    body.imported_rows > 0
      ? t('main.csv.error_imported_rows', { count: body.imported_rows })
      : null
  ].filter(Boolean)
}

const createTaskType = taskType => {
  loading.creatingTaskType = true
  errors.creatingTaskType = false
  store
    .dispatch('newTaskType', taskType)
    .then(() => {
      loading.creatingTaskType = false
      modals.isAddTaskTypeDisplayed = false
    })
    .catch(err => {
      console.error(err)
      loading.creatingTaskType = false
      errors.creatingTaskType = true
    })
}

const createTaskStatus = taskStatus => {
  loading.creatingTaskStatus = true
  errors.creatingTaskStatus = false
  store
    .dispatch('newTaskStatus', taskStatus)
    .then(() => {
      loading.creatingTaskStatus = false
      modals.isAddTaskStatusDisplayed = false
    })
    .catch(err => {
      console.error(err)
      loading.creatingTaskStatus = false
      errors.creatingTaskStatus = true
    })
}

const createAssetType = assetType => {
  loading.creatingAssetType = true
  errors.creatingAssetType = false
  store
    .dispatch('newAssetType', assetType)
    .then(() => {
      loading.creatingAssetType = false
      modals.isAddAssetTypeDisplayed = false
    })
    .catch(err => {
      console.error(err)
      loading.creatingAssetType = false
      errors.creatingAssetType = true
    })
}

// The type of the created production, as Zou set it: a template gives its
// own, and the form stays editable after a refused import.
const createProductionRoute = production => {
  const params = { production_id: production.id }
  let routeName = 'assets'
  if (production.production_type === 'tvshow') {
    params.episode_id = 'all'
    routeName = 'episode-assets'
  } else if (production.production_type === 'shots') {
    routeName = 'shots'
  }
  return { name: routeName, params }
}

const openCreatedProduction = () =>
  router.push(createProductionRoute(createdProduction.value))

const createProduction = async () => {
  if (loading.createProduction) return
  loading.createProduction = true
  errors.creatingProduction = false
  errors.creatingProductionError = ''
  try {
    const hasTemplate = !!productionToCreate.project_template_id
    const payload = {
      name: productionToCreate.name,
      project_status_id: productionStatus.value[0].id
    }
    if (hasTemplate) {
      payload.project_template_id = productionToCreate.project_template_id
    } else {
      Object.assign(payload, {
        fps: productionToCreate.settings.fps,
        ratio: productionToCreate.settings.ratio.join(':'),
        resolution: productionToCreate.settings.resolution.join('x'),
        production_type: productionToCreate.settings.type,
        production_style: productionToCreate.settings.style,
        start_date: productionToCreate.settings.dateStart,
        end_date: productionToCreate.settings.dateEnd
      })
    }
    createdProduction.value = await store.dispatch('newProduction', payload)
    await store.dispatch('setProduction', createdProduction.value.id)
    // What was picked or imported in a step that the type hides stays out.
    // The form stays editable meanwhile: Zou tells the type of the production.
    const { production_type } = createdProduction.value
    const hasAssets = production_type !== 'shots'
    const hasShots = production_type !== 'assets'
    if (!hasTemplate) {
      await createProductionSettings({ hasAssets, hasShots })
    }
    if (hasAssets) {
      await createAssets()
    }
    if (hasShots) {
      await createShots()
    }
    await store.dispatch('loadContext')
    // A refused import stays on screen: the production page would hide it.
    if (!errors.importingAssets && !errors.importingShots) {
      await openCreatedProduction()
    }
  } catch (err) {
    errors.creatingProduction = true
    errors.creatingProductionError = err.body?.message?.substring(0, 165) ?? ''
    logRequestFailure(err)
  } finally {
    loading.createProduction = false
  }
}

const toggleModal = modalName => {
  modals[modalName] = !modals[modalName]
}

const showAssetsImportModal = () => {
  errors.readingAssetsCsv = false
  pastedAssetsData.value = ''
  modals.isAssetsImportDisplayed = true
}

const renderAssetsImport = async (data, mode) => {
  loading.importingAssets = true
  errors.importingAssets = false
  errors.readingAssetsCsv = false
  try {
    const [headers, ...lines] = await csv.processCSV(
      mode === 'file' ? data.get('file') : data
    )
    parsedAssetsCSV.value = [
      csv.renameEntityHeaders(headers, 'asset', {
        kept: assetsProductionColumns.value,
        t
      }),
      ...lines
    ]
    pastedAssetsData.value = mode === 'text' ? data : ''
    toggleModal('isAssetsImportDisplayed')
    toggleModal('isAssetsImportRenderDisplayed')
  } catch (err) {
    errors.readingAssetsCsv = true
    csv.logReadFailure(err)
  } finally {
    loading.importingAssets = false
  }
}

const resetAssetsImport = () => {
  errors.importingAssets = false
  toggleModal('isAssetsImportRenderDisplayed')
  productionToCreate.assetsToAdd = null
  importAssetsModal.value?.reset()
  toggleModal('isAssetsImportDisplayed')
}

const uploadAssetsImportFile = data => {
  productionToCreate.assetsToAdd = data
  toggleModal('isAssetsImportRenderDisplayed')
}

const showShotsImportModal = () => {
  errors.readingShotsCsv = false
  pastedShotsData.value = ''
  modals.isShotsImportDisplayed = true
}

const renderShotsImport = async (data, mode) => {
  loading.importingShots = true
  errors.importingShots = false
  errors.readingShotsCsv = false
  try {
    const [headers, ...lines] = await csv.processCSV(
      mode === 'file' ? data.get('file') : data
    )
    parsedShotsCSV.value = [
      csv.renameEntityHeaders(headers, 'shot', {
        kept: shotsProductionColumns.value,
        t
      }),
      ...lines
    ]
    pastedShotsData.value = mode === 'text' ? data : ''
    toggleModal('isShotsImportDisplayed')
    toggleModal('isShotsImportRenderDisplayed')
  } catch (err) {
    errors.readingShotsCsv = true
    csv.logReadFailure(err)
  } finally {
    loading.importingShots = false
  }
}

const resetShotsImport = () => {
  errors.importingShots = false
  toggleModal('isShotsImportRenderDisplayed')
  productionToCreate.shotsToAdd = null
  importShotsModal.value?.reset()
  toggleModal('isShotsImportDisplayed')
}

const uploadShotsImportFile = data => {
  productionToCreate.shotsToAdd = data
  toggleModal('isShotsImportRenderDisplayed')
}

// A save can still fail after Cancel: its error is cleared on opening, not
// on closing.
const onAddLibraryAssetTaskTypeClicked = () => {
  taskTypeForEntity.value = 'Asset'
  errors.creatingTaskType = false
  modals.isAddTaskTypeDisplayed = true
}

const onAddLibraryShotTaskTypeClicked = () => {
  taskTypeForEntity.value = 'Shot'
  errors.creatingTaskType = false
  modals.isAddTaskTypeDisplayed = true
}

const onAddLibraryTaskStatusClicked = () => {
  errors.creatingTaskStatus = false
  modals.isAddTaskStatusDisplayed = true
}

const onAddLibraryAssetTypeClicked = () => {
  errors.creatingAssetType = false
  modals.isAddAssetTypeDisplayed = true
}

onMounted(() => {
  nameField.value?.focus()
  store.dispatch('loadProjectTemplates')
})
useIntroTour('new-production')
</script>

<style lang="scss" scoped>
@media screen and (min-width: 769px) {
  .column.is-half {
    flex: none;
    width: 50%;
  }

  .column.is-offset-one-quarter {
    margin-left: 25%;
  }
}

.hero-body {
  flex-grow: 1;
  flex-shrink: 0;
  padding: var(--space-10) var(--space-5);

  @media screen and (min-width: 1192px) {
    padding-left: 0;
    padding-right: 0;
  }
}

.hero {
  background-color: inherit;
}

h1.title {
  color: var(--text);
  font-weight: 600;
  font-size: var(--font-size-3xl);
  line-height: 56px;

  &::first-letter {
    text-transform: uppercase;
  }
}

.new-production > .columns {
  padding-bottom: var(--space-10);
}

span.input-separator {
  display: inline-block;
  padding: 3px;

  &.mr0 {
    margin-right: 0;
  }
}

// Wide enough for the placeholder in every language, and for a long name.
.name-field :deep(.input) {
  max-width: 400px;
  width: 100%;
}

.date-picker-wrapper {
  margin-top: var(--space-2);
  display: flex;
  align-items: center;
}

.task-type {
  margin-top: 4px;
}

.task-type.task-type-name:hover {
  cursor: grab;
}

.task-type.task-type-name {
  margin-right: 5px;
  margin-bottom: 5px;
  height: 2.3rem;
}

.inline-task-type-combo {
  display: inline-flex;
  width: auto;
  min-width: auto;
  border: 0;
}

.import-content {
  display: flex;
  align-items: center;
}

.w600 {
  max-width: 600px;
}

.flexrow-item {
  margin-right: var(--space-4);
}

.flexrow-item.mr0 {
  margin-right: 0;
}

.flexrow-item.mr05 {
  margin-right: var(--space-1);
}

.asset-type-name {
  border: 1px solid var(--text);
  border-radius: var(--radius-sm);
  padding: 10px;
}

.asset-types {
  align-items: center;
}

.explanation {
  font-style: italic;
  margin-top: var(--space-1);
}

.big-button {
  max-width: 100%;
  padding-left: var(--space-8);
  padding-right: var(--space-8);

  &:active,
  &:focus {
    color: white;
  }
}

// the task type and the link to the library: under the first when the
// column, half of the page, is too narrow for both
.flexrow.mb1 {
  flex-wrap: wrap;
  row-gap: var(--space-2);
}

@media screen and (max-width: 1000px) {
  .new-production.page {
    padding: var(--space-2) var(--space-5);
    padding-top: 60px;
  }

  .column.is-offset-one-quarter.is-half {
    margin-left: 0;
    width: 100%;
    max-width: 100%;
    flex: 1 1 100%;
  }

  h1.title {
    font-size: var(--font-size-2xl);
    line-height: 40px;
  }
}

@media screen and (max-width: 768px) {
  .new-production.page {
    padding: var(--space-2);
    padding-top: 50px;
  }

  .hero .hero-body {
    padding: var(--space-4) 0;
  }

  h1.title {
    font-size: var(--font-size-2xl);
    line-height: 32px;
  }

  .flexrow {
    flex-wrap: wrap;
  }

  .flexrow-item {
    margin-right: var(--space-2);
  }

  .date-picker-wrapper {
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);

    .input-separator {
      display: none;
    }
  }

  .import-content {
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  /* Deep: shrink the timeline bubble gap on mobile */
  :deep(.wrapper .timeline) {
    margin-right: var(--space-4);
  }

  :deep(.wrapper .step),
  :deep(.wrapper .check) {
    height: 28px;
    width: 28px;
    font-size: var(--font-size-md);
    padding: 7px;
    padding-top: 0.1rem;
  }

  :deep(.wrapper h3.title) {
    font-size: var(--font-size-lg);
  }
}
</style>
