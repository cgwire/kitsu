<template>
  <panel-layout
    class="task-type-page"
    :class="{
      collapsed: !showFilters,
      'schedule-tab': isActiveTab('schedule')
    }"
    :filters-shown="showFilters"
    phone-fold
    :side="nbSelectedTasks >= 1"
    side-beside-tabs
    side-drawer
    :side-focused="nbSelectedTasks >= 1"
  >
    <template #tabs>
      <div class="tabs">
        <ul>
          <li :class="{ 'is-active': isActiveTab('tasks') }">
            <router-link :to="tasksPath">
              {{ $t('tasks.tasks') }}
            </router-link>
          </li>
          <li :class="{ 'is-active': isActiveTab('schedule') }">
            <router-link :to="schedulePath">
              {{ $t('schedule.title') }}
            </router-link>
          </li>
          <li :class="{ 'is-active': isActiveTab('estimation') }">
            <router-link :to="estimationPath">
              {{ $t('estimation.title') }}
            </router-link>
          </li>
        </ul>
      </div>
    </template>

    <template #filters>
      <div class="filters flexrow">
        <router-link
          class="back-link flexrow-item phone-keep"
          :title="$t('main.back')"
          :to="backPath"
        >
          <corner-left-up-icon />
        </router-link>
        <task-type-name
          class="task-type-name flexrow-item phone-keep"
          :task-type="currentTaskType"
        />
        <search-field
          ref="task-search-field"
          class="search-field flexrow-item phone-lead"
          :focus-options="{ preventScroll: true }"
          @change="onSearchChange"
          :placeholder="$t('main.search_example', { example: 'retake chara' })"
        />
        <filters-toggle
          class="flexrow-item"
          :count="setFilterNames.length"
          :resettable="hasFilters"
          v-model="showFilters"
          @reset="resetFilters"
        />
        <div class="actions flexrow phone-row">
          <button-simple
            class="flexrow-item"
            icon="clock"
            :text="$t('schedule.today')"
            @click="scrollScheduleToToday"
            v-if="
              isActiveTab('schedule') ||
              (isActiveTab('tasks') && isScheduleVisible)
            "
          />
          <combobox-display-options
            class="flexrow-item"
            :has-linked-assets="isTVShow"
            :is-all-episodes="currentEpisode?.id === 'all'"
            :type="displayTaskType"
            v-model="displaySettings"
            v-if="isActiveTab('tasks')"
          />
          <template
            v-if="
              isActiveTab('schedule') ||
              (isActiveTab('tasks') && isScheduleVisible)
            "
          >
            <div class="flexrow-item">
              <label class="label" v-if="isActiveTab('tasks')">
                {{ $t('schedule.title') }}
              </label>
              <combobox-options
                class="display-options"
                :options="dataDisplayOptions"
                :title="$t('tasks.data_display')"
                v-model="dataDisplay"
                @change="onDataDisplayChange"
              />
            </div>
            <template v-if="dataDisplay.beforeAfterTasks">
              <combobox-task-type
                class="flexrow-item"
                :disabled="taskTypeListBeforeFilter.length < 2"
                :label="$t('tasks.fields.tasks_before')"
                :task-type-list="taskTypeListBeforeFilter"
                :with-margin="false"
                v-model="schedule.taskTypeBefore"
                @change="resetScheduleItems()"
              />
              <combobox-task-type
                class="flexrow-item"
                :disabled="taskTypeListAfterFilter.length < 2"
                :label="$t('tasks.fields.tasks_after')"
                :task-type-list="taskTypeListAfterFilter"
                :with-margin="false"
                v-model="schedule.taskTypeAfter"
                @change="resetScheduleItems()"
              />
            </template>
          </template>
          <template v-if="isActiveTab('schedule')">
            <combobox-styled
              class="flexrow-item"
              :label="$t('tasks.colors.title')"
              :options="schedule.colorOptions"
              locale-key-prefix="tasks.colors."
              v-model="schedule.currentColor"
            />
            <combobox-styled
              class="flexrow-item"
              :label="$t('schedule.zoom_level')"
              open-left
              :options="zoomOptions"
              v-model="schedule.zoomLevel"
            />
          </template>
          <button-simple
            :active="isScheduleVisible"
            class="flexrow-item"
            icon="calendar"
            :title="$t('schedule.title')"
            @click="toggleSchedule()"
            v-if="isActiveTab('tasks') && !displaySettings.contactSheetMode"
          />
          <button-simple
            class="edit-action flexrow-item"
            icon="plus"
            :title="$t('productions.metadata.title')"
            @click="onAddMetadataClicked"
            v-if="isActiveTab('tasks') && isSupervisorInDepartment"
          />
          <button-simple
            class="edit-action flexrow-item"
            icon="import"
            :title="$t('main.csv.import_file')"
            @click="showImportModal"
            v-if="
              isActiveTab('tasks') &&
              isSupervisorInDepartment &&
              !isEstimationsImportHidden
            "
          />
          <button-simple
            class="edit-action flexrow-item"
            icon="export"
            :title="$t('main.csv.export_file')"
            @click="onExportClick"
            v-if="currentProduction && isActiveTab('tasks')"
          />
        </div>
      </div>
      <div class="filters flexrow collapsible">
        <template
          v-if="isActiveTab('schedule') && isCurrentUserProductionManager"
        >
          <date-field
            class="edit-action flexrow-item"
            :can-delete="false"
            :min-date="disabledDates.to"
            :max-date="disabledDates.from"
            :label="$t('main.start_date')"
            utc
            week-days-disabled
            :with-margin="false"
            v-model="schedule.taskTypeStartDate"
          />
          <date-field
            class="edit-action flexrow-item"
            :can-delete="false"
            :min-date="disabledDates.to"
            :max-date="disabledDates.from"
            :label="$t('main.end_date')"
            utc
            week-days-disabled
            :with-margin="false"
            v-model="schedule.taskTypeEndDate"
          />
        </template>
        <combobox-status-multiple
          class="flexrow-item"
          :label="$t('news.task_status')"
          :task-status-list="taskStatusList"
          v-model="taskStatusIdsFilter"
        />
        <combobox-multiple
          class="flexrow-item"
          :label="$t('entities.build_filter.asset_type')"
          :options="assetTypeOptions"
          v-model="assetTypeIdsFilter"
          v-if="entityType === 'Asset'"
        />
        <combobox-styled
          class="flexrow-item"
          :label="$t('tasks.fields.difficulty')"
          :options="difficultyOptions"
          locale-key-prefix="tasks."
          v-model="difficultyFilter"
        />
        <combobox-styled
          class="flexrow-item"
          :label="$t('tasks.due_date')"
          :options="dueDateOptions"
          locale-key-prefix="tasks."
          v-model="dueDateFilter"
        />
        <combobox-styled
          class="flexrow-item"
          :label="$t('tasks.late')"
          :options="estimationOptions"
          locale-key-prefix="tasks."
          v-model="estimationFilter"
        />
        <combobox-styled
          class="flexrow-item"
          :label="$t('task_types.fields.priority')"
          :options="priorityOptions"
          locale-key-prefix="tasks."
          v-model="priorityFilter"
        />
        <combobox-styled
          class="flexrow-item"
          :label="$t('tasks.fields.retake_count')"
          :options="retakeCountOptions"
          locale-key-prefix="tasks."
          v-model="retakeCountFilter"
        />
        <combobox-styled
          class="flexrow-item"
          :label="$t('main.sorted_by')"
          :options="sortOptions"
          locale-key-prefix="tasks.fields."
          v-model="currentSort"
          v-if="isActiveTab('tasks')"
        />
      </div>
    </template>

    <template #list>
      <search-query-list
        class="query-list"
        :entity-type="currentTaskType.id"
        :kept-query-keys="KEPT_QUERY_KEYS"
        :production-id="currentProduction?.id"
        :queries="searchQueries"
        type="taskType"
        with-route-query
        v-if="!loading.entities"
      />

      <error-text :text="taskListSaveErrorText" v-if="taskListSaveErrorText" />
      <error-text
        class="has-text-centered"
        :text="scheduleSaveErrorText"
        v-if="
          scheduleSaveErrorText &&
          (isActiveTab('schedule') ||
            (isActiveTab('tasks') && isScheduleVisible))
        "
      />
      <task-list
        ref="task-list"
        :disabled-dates="disabledDates"
        :entity-type="entityType"
        :is-contact-sheet="displaySettings.contactSheetMode"
        :is-error="errors.entities"
        :is-grouped="currentSort === 'entity_name'"
        :is-loading="loading.entities"
        :is-metadata-add-allowed="isSupervisorInDepartment"
        :metadata-descriptors="taskMetadataDescriptors"
        :tasks="tasks"
        :with-schedule="isScheduleVisible"
        @add-metadata="onAddMetadataClicked"
        @delete-metadata="onDeleteMetadataClicked"
        @edit-metadata="onEditMetadataClicked"
        @sort-metadata="onSortByMetadata"
        @task-selected="updateTaskInQuery"
        @scroll="onTaskListScroll"
        v-if="isActiveTab('tasks')"
      >
        <schedule
          ref="schedule-widget"
          class="task-schedule"
          :start-date="productionStartDate"
          :end-date="productionEndDate"
          :sub-start-date="taskTypeStartDate"
          :sub-end-date="taskTypeEndDate"
          hide-entities
          hide-root
          :hierarchy="schedule.scheduleItems"
          :zoom-level="schedule.zoomLevel"
          :is-loading="loading.entities"
          invert-lines-color
          is-estimation-linked
          :with-estimations="dataDisplay.estimations"
          :with-ghosts="dataDisplay.beforeAfterTasks"
          :with-statuses="dataDisplay.statuses"
          :with-timesheets="dataDisplay.timesheets"
          @item-changed="saveTaskScheduleItem"
          @root-element-expanded="expandPersonElement"
          @estimation-changed="updateEstimation"
          @scroll="onScheduleScroll"
          v-if="
            currentProduction &&
            isScheduleVisible &&
            !displaySettings.contactSheetMode
          "
        />
      </task-list>

      <div class="task-type-schedule" v-if="isActiveTab('schedule')">
        <schedule
          ref="schedule-widget"
          :start-date="productionStartDate"
          :end-date="productionEndDate"
          :sub-start-date="taskTypeStartDate"
          :sub-end-date="taskTypeEndDate"
          :hierarchy="schedule.scheduleItems"
          :zoom-level="schedule.zoomLevel"
          :is-loading="loading.entities"
          is-estimation-linked
          :with-estimations="dataDisplay.estimations"
          :with-ghosts="dataDisplay.beforeAfterTasks"
          :with-statuses="dataDisplay.statuses"
          :with-timesheets="dataDisplay.timesheets"
          @item-changed="saveTaskScheduleItem"
          @root-element-expanded="expandPersonElement"
          @estimation-changed="updateEstimation"
          v-if="currentProduction"
        />

        <task-list-numbers
          :is-shots="entityType === 'Shot'"
          :tasks="tasks"
          v-if="!loading.entities"
        />
      </div>

      <error-text
        :text="cellSaveErrorText"
        v-if="isActiveTab('estimation') && cellSaveErrorText"
      />
      <div class="task-type-estimation" v-if="isActiveTab('estimation')">
        <estimation-helper
          :entity-type="entityType"
          :tasks="tasks"
          @estimation-changed="onEstimationCellChanged"
        />
      </div>
    </template>

    <template #side>
      <side-panel-close @click="store.dispatch('clearSelectedTasks')" />
      <task-info :task="selectedTasks.values().next().value" with-actions />
    </template>

    <import-render-modal
      :active="modals.isImportRenderDisplayed"
      :is-loading="loading.importing"
      :is-error="errors.importing"
      :import-error="errors.importingError"
      :imported-rows="importedRows"
      :parsed-csv="parsedCSV"
      :file-headers="importFileHeaders"
      :columns="[...dataMatchers, ...optionalColumns]"
      :data-matchers="dataMatchers"
      :optional-matchers="optionalMatchers"
      :required-values="dataMatchers"
      block-missing-columns
      :database="{}"
      disable-update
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
      :columns="dataMatchers"
      :optional-columns="optionalColumns"
      :generic-columns="genericColumns"
      :pasted-data="importPastedData"
      @cancel="hideImportModal"
      @confirm="renderImport"
    />

    <add-metadata-modal
      :active="modals.isAddMetadataDisplayed"
      :is-loading="loading.addMetadata"
      :is-error="errors.addMetadata"
      :taken-name="errors.takenMetadataName"
      :descriptor-to-edit="descriptorToEdit"
      :descriptors="taskMetadataDescriptors"
      entity-type="Task"
      @confirm="confirmAddMetadata"
      @cancel="modals.isAddMetadataDisplayed = false"
    />

    <delete-modal
      :active="modals.isDeleteMetadataDisplayed"
      :is-loading="loading.deleteMetadata"
      :is-error="errors.deleteMetadata"
      :text="$t('productions.metadata.delete_task_text')"
      :error-text="$t('productions.metadata.delete_error')"
      @confirm="confirmDeleteMetadata"
      @cancel="modals.isDeleteMetadataDisplayed = false"
    />
  </panel-layout>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { CornerLeftUpIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import moment from 'moment'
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
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useCellSave } from '@/composables/cellSave'
import { getEntityMap } from '@/composables/entity'
import { getBarOrigin, useScheduleSave } from '@/composables/scheduleSave'
import { useIntroTour } from '@/composables/tours/intro'
import csv, {
  ESTIMATIONS_REAL_DATES,
  getEstimationsCsvLabelKeys
} from '@/lib/csv'
import {
  isSupervisorInDepartments,
  isTakenDescriptorNameError
} from '@/lib/descriptors'
import func from '@/lib/func'
import {
  applyFilters,
  getDescFilters,
  getExcludingKeyWords,
  getKeyWords,
  getTaskFilters
} from '@/lib/filtering'
import { buildSupervisorTaskIndex, indexSearch } from '@/lib/indexing'
import {
  episodifyRoute,
  getPersonPath,
  getProductionSchedulePath,
  pluralizeEntityType
} from '@/lib/path'
import preferences from '@/lib/preferences'
import { getZoomOptions } from '@/lib/productionSchedule'
import { sortByMetadata, sortByName, sortPeople } from '@/lib/sorting'
import stringHelpers from '@/lib/string'
import {
  addBusinessDays,
  formatSimpleDate,
  getDatesFromStartDate,
  getNextWorkingDay,
  minutesToDays,
  parseDate
} from '@/lib/time'
import { getStartOfWeek, isDayInWeek } from '@/lib/week'
import taskStatusStore from '@/store/modules/taskstatus.js'
import taskTypeStore from '@/store/modules/tasktypes.js'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import TaskList from '@/components/lists/TaskList.vue'
import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import EstimationHelper from '@/components/pages/tasktype/EstimationHelper.vue'
import Schedule from '@/components/schedule/Schedule.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxDisplayOptions from '@/components/widgets/ComboboxDisplayOptions.vue'
import ComboboxMultiple from '@/components/widgets/ComboboxMultiple.vue'
import ComboboxOptions from '@/components/widgets/ComboboxOptions.vue'
import ComboboxStatusMultiple from '@/components/widgets/ComboboxStatusMultiple.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import DateField from '@/components/widgets/DateField.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import FiltersToggle from '@/components/widgets/FiltersToggle.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'
import TaskListNumbers from '@/components/widgets/TaskListNumbers.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

// Zou sends a due date as a day at midnight UTC: compare the month of that
// day, as isDayInWeek does for the week.
const dueInMonth = offset => tasks => {
  const month = moment().add(offset, 'months').format('YYYY-MM')
  return tasks.filter(t => t.due_date?.slice(0, 7) === month)
}

const dueInWeek = offset => (tasks, firstDay) => {
  const start = getStartOfWeek(moment(), firstDay).add(offset, 'weeks')
  return tasks.filter(t => isDayInWeek(t.due_date, start))
}

const filters = {
  all: tasks => tasks,
  dueweek: dueInWeek(0),
  duepreviousweek: dueInWeek(-1),
  duenextweek: dueInWeek(1),
  duemonth: dueInMonth(0),
  duepreviousmonth: dueInMonth(-1),
  duenextmonth: dueInMonth(1),

  duebeforetoday: tasks => {
    const today = moment()
    return tasks.filter(t => parseDate(t.due_date).isBefore(today))
  },

  dueaftertoday: tasks => {
    const today = moment()
    return tasks.filter(t => parseDate(t.due_date).isAfter(today))
  },

  overestimation: tasks =>
    tasks.filter(t => t.estimation && t.duration > t.estimation),

  approvallate: (tasks, taskStatusMap) => {
    const today = moment()
    return tasks.filter(t => {
      const status = taskStatusMap.get(t.task_status_id)
      return (
        parseDate(t.due_date).isBefore(today) &&
        !(status?.is_feedback_request || status?.is_done)
      )
    })
  },

  donelate: (tasks, taskStatusMap) => {
    const today = moment()
    return tasks.filter(
      t =>
        parseDate(t.due_date).isBefore(today) &&
        !taskStatusMap.get(t.task_status_id)?.is_done
    )
  }
}

// Composables
// --------------------------------------------------------------------------
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
// The cells of the estimation tab save at once.
const { cellSaveErrorText, saveCell } = useCellSave(task => task.entity_name, {
  rowsAreTasks: true
})
// The bars of the schedules, and the dates of the task type.
const { saveBar, saveTracked, scheduleSaveErrorText } = useScheduleSave(
  bar => bar.name
)

const instance = getCurrentInstance()
const socket = instance.appContext.config.globalProperties.$socket

// State
// --------------------------------------------------------------------------
const activeTab = ref('tasks')
const currentScheduleItem = ref(null)
const currentSort = ref('entity_name')
const daysOffByPerson = ref({})
// not refs: only read inside the schedule data loads, never rendered
let daysOffRangeKey = null
let timeSpentsRangeKey = null
let timeSpentsCache = {}
// Schedule rebuilds load side by side: the one asked last sets its rows,
// with the scroll reset an earlier one asked for.
let lastRebuildId = 0
let isScrollResetAsked = false
// The store getters follow the route: a load still running when the page
// is left stops at its next step instead of acting on the next page.
let isUnmounted = false
// The topbar corrects the episode of a link once its own request for the
// episodes answers, before the first entity load of the page, during a load,
// or after it.
let entitiesLoadCount = 0
let episodeCorrectionCount = 0
// Two loads may run at once: only the last one asked shows its error.
let lastEntitiesLoadId = 0
// The first load reads the episode of the store: a correction before it
// needs no load of its own.
let isFirstLoadAsked = false
// The query of a navigation still on its way: route.query only changes
// once it lands, and a write of one key meanwhile builds on this one.
let pendingQuery = null
const timesheetByPerson = ref({})
const displaySettings = ref({
  contactSheetMode: false,
  showLinkedAssets: true
})
const dataDisplay = ref({
  estimations: true,
  statuses: true,
  timesheets: false,
  beforeAfterTasks: false
})
const descriptorIdToDelete = ref(null)
const descriptorToEdit = ref({})
const difficultyFilter = ref('-1')
const dueDateFilter = ref('all')
const routeEntityType = ref('Asset')
const estimationFilter = ref('all')
const importCsvFormData = ref({})
// The data of the import preview, when pasted: they come back to the import
// modal from the preview, to be edited.
const importPastedData = ref('')
const isScheduleVisible = ref(false)
const parsedCSV = ref([])
// The headers of the imported file, before the page renames them.
const importFileHeaders = ref([])
const importedRows = ref(null)
const priorityFilter = ref('-1')
const retakeCountFilter = ref('all')
const showFilters = ref(false)
const tasks = ref([])
const assetTypeIdsFilter = ref([])
const taskStatusIdsFilter = ref([])
// the fields of the filters, under their name in the view of a query
const filterFields = {
  dueDate: dueDateFilter,
  late: estimationFilter,
  priority: priorityFilter,
  difficulty: difficultyFilter,
  retakeCount: retakeCountFilter,
  assetTypeIds: assetTypeIdsFilter,
  taskStatusIds: taskStatusIdsFilter
}
// The task type the page loaded: the route of another page has none, or
// another one.
let loadedTaskTypeId = null

// Search index for the supervisor filters, non-reactive by design
let taskIndex = null

const genericColumns = ['Metadata column name (text value)']
// the task picked is no filter: a saved search leaves it alone
const KEPT_QUERY_KEYS = ['task_id']
const FILTER_QUERY_KEYS = [
  'search',
  'duedate',
  'late',
  'priority',
  'difficulty',
  'retake_count',
  'task_status_id',
  'asset_type_id'
]
const pageEntityTypes = ['Asset', 'Shot', 'Sequence', 'Edit', 'Episode']
const realDateColumns = Object.keys(ESTIMATIONS_REAL_DATES)
const allEpisodesLabelKeys = {
  Asset: 'main.all_assets',
  Edit: 'main.all_edits',
  Sequence: 'sequences.all_sequences',
  Shot: 'main.all_shots'
}
const difficultyOptions = [
  { label: 'all_tasks', value: '-1' },
  { label: 'difficulty.very_easy', value: '1' },
  { label: 'difficulty.easy', value: '2' },
  { label: 'difficulty.medium', value: '3' },
  { label: 'difficulty.hard', value: '4' },
  { label: 'difficulty.very_hard', value: '5' }
]
const dueDateOptions = [
  { label: 'all_tasks', value: 'all' },
  { label: 'due_this_week', value: 'dueweek' },
  { label: 'due_previous_week', value: 'duepreviousweek' },
  { label: 'due_next_week', value: 'duenextweek' },
  { label: 'due_this_month', value: 'duemonth' },
  { label: 'due_previous_month', value: 'duepreviousmonth' },
  { label: 'due_next_month', value: 'duenextmonth' },
  { label: 'due_before_today', value: 'duebeforetoday' },
  { label: 'due_after_today', value: 'dueaftertoday' }
]
const estimationOptions = [
  { label: 'all_tasks', value: 'all' },
  { label: 'estimation_over', value: 'overestimation' },
  { label: 'estimation_approval_late', value: 'approvallate' },
  { label: 'estimation_done_late', value: 'donelate' }
]
const priorityOptions = [
  { label: 'all_tasks', value: '-1' },
  { label: 'priority.normal', value: '0' },
  { label: 'priority.high', value: '1' },
  { label: 'priority.very_high', value: '2' },
  { label: 'priority.emergency', value: '3' }
]
const retakeCountOptions = [
  { label: 'all_tasks', value: 'all' },
  { label: 'retake_filter_none', value: 'none' },
  { label: 'retake_filter_with_retakes', value: 'with_retakes' }
]
const METADATA_SORT_PREFIX = 'metadata.'
const staticSortOptions = [
  'entity_name',
  'task_status_short_name',
  'priority',
  'nb_frames',
  'difficulty',
  'estimation',
  'duration',
  'retake_count',
  'start_date',
  'due_date',
  'real_start_date',
  'end_date',
  'last_comment_date'
].map(name => ({ label: name, value: name }))

const errors = reactive({
  addMetadata: false,
  deleteMetadata: false,
  entities: false,
  importing: false,
  importingError: null,
  takenMetadataName: ''
})

const loading = reactive({
  addMetadata: false,
  deleteMetadata: false,
  entities: false,
  importing: false
})

const modals = reactive({
  isAddMetadataDisplayed: false,
  isDeleteMetadataDisplayed: false,
  isImportRenderDisplayed: false,
  importing: false
})

const schedule = reactive({
  currentColor: 'status',
  scheduleItems: [],
  taskTypeAfter: null,
  taskTypeBefore: null,
  taskTypeEndDate: null,
  taskTypeStartDate: null,
  zoomLevel: 2,
  colorOptions: [
    { label: 'Neutral', value: 'neutral' },
    { label: 'Status', value: 'status' },
    { label: 'Late', value: 'late' }
  ]
})

const importModalRef = useTemplateRef('import-modal')
const scheduleWidgetRef = useTemplateRef('schedule-widget')
const searchFieldRef = useTemplateRef('task-search-field')
const taskListRef = useTemplateRef('task-list')

// Computed
// --------------------------------------------------------------------------
const currentEpisode = computed(() => store.getters.currentEpisode)
// Shown above the list, whose row holds the schedule beside the rows.
const taskListSaveErrorText = computed(
  () => taskListRef.value?.cellSaveErrorText
)
const canEditRealDates = computed(() => store.getters.canEditRealDates)
const currentTaskTypeEpisode = computed(
  () => store.getters.currentTaskTypeEpisode
)
const currentProduction = computed(() => store.getters.currentProduction)
const currentTaskType = computed(() => store.getters.currentTaskType)
const isCurrentUserProductionManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isCurrentUserProductionSupervisor = computed(
  () => store.getters.isCurrentUserProductionSupervisor
)
const isCurrentUserVendor = computed(() => store.getters.isCurrentUserVendor)
const isPaperProduction = computed(() => store.getters.isPaperProduction)
const isTVShow = computed(() => store.getters.isTVShow)
const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
const organisation = computed(() => store.getters.organisation)
const personMap = computed(() => store.getters.personMap)
const productionAssetTypes = computed(() => store.getters.productionAssetTypes)
const productionTaskStatuses = computed(
  () => store.getters.productionTaskStatuses
)
const selectedTasks = computed(() => store.getters.selectedTasks)
const taskMap = computed(() => store.getters.taskMap)
const taskSearchQueries = computed(() => store.getters.taskSearchQueries)
const user = computed(() => store.getters.user)

const taskStatusMap = computed(() => taskStatusStore.cache.taskStatusMap)
const taskTypeMap = computed(() => taskTypeStore.cache.taskTypeMap)

// Old links of the episode stats open shot task types on the episodes route,
// which names no entity type.
const entityType = computed(() =>
  pageEntityTypes.includes(currentTaskType.value?.for_entity)
    ? currentTaskType.value.for_entity
    : routeEntityType.value
)

const entityMap = computed(() => getEntityMap(entityType.value))

const isEpisodesSection = computed(() => route.meta.section === 'episodes')

const assetTypeOptions = computed(() =>
  productionAssetTypes.value.map(assetType => ({
    label: assetType.name,
    value: assetType.id
  }))
)

const taskStatusList = computed(() =>
  sortByName([...productionTaskStatuses.value])
)

const displayTaskType = computed(
  () => 'tasktype-' + entityType.value.toLowerCase()
)

const taskTypeList = computed(() => {
  const validationColumns =
    store.getters[`${entityType.value.toLowerCase()}ValidationColumns`]
  return validationColumns
    .map(taskTypeId => taskTypeMap.value.get(taskTypeId))
    .filter(Boolean)
})

const taskTypeListBeforeFilter = computed(() => {
  const currentIndex = taskTypeList.value.findIndex(
    taskType => taskType.id === currentTaskType.value.id
  )
  const results = [{ id: null, name: t('tasks.fields.no_task_type') }]
  if (currentIndex !== -1) {
    results.push(...taskTypeList.value.slice(0, currentIndex).reverse())
  }
  return results
})

const taskTypeListAfterFilter = computed(() => {
  const currentIndex = taskTypeList.value.findIndex(
    taskType => taskType.id === currentTaskType.value.id
  )
  const results = [{ id: null, name: t('tasks.fields.no_task_type') }]
  if (currentIndex !== -1) {
    results.push(...taskTypeList.value.slice(currentIndex + 1))
  }
  return results
})

const currentTaskTypeBefore = computed(() =>
  taskTypeList.value.find(taskType => taskType.id === schedule.taskTypeBefore)
)

const currentTaskTypeAfter = computed(() =>
  taskTypeList.value.find(taskType => taskType.id === schedule.taskTypeAfter)
)

const taskTypeStartDate = computed(() =>
  moment(schedule.taskTypeStartDate).utc()
)

const taskTypeEndDate = computed(() => moment(schedule.taskTypeEndDate).utc())

const isSupervisorInDepartment = computed(
  () =>
    isCurrentUserProductionManager.value ||
    isSupervisorInDepartments(
      user.value,
      isCurrentUserProductionSupervisor.value,
      currentTaskType.value?.department_id
    )
)

// Read the episode the import is posted with, not the route: a route without
// episode keeps the one of the store. Under All shots and All assets, the rows
// of two episodes can share their sequence or asset type, and their name.
// Main pack only holds assets: another task type kept there by a link without
// episode lists nothing.
const isEstimationsImportHidden = computed(() => {
  const episodeId = currentTaskTypeEpisode.value?.id
  const forEntity = currentTaskType.value?.for_entity
  if (episodeId === 'all') return ['Asset', 'Shot'].includes(forEntity)
  if (episodeId === 'main') return forEntity !== 'Asset'
  return false
})

const taskMetadataDescriptors = computed(() =>
  store.getters.taskMetadataDescriptors.filter(
    descriptor => descriptor.task_type_id === currentTaskType.value?.id
  )
)

// Metadata columns come right after the default sort so they stay above
// the fold of the scrollable option list.
const sortOptions = computed(() => [
  staticSortOptions[0],
  ...taskMetadataDescriptors.value.map(descriptor => ({
    label: descriptor.name,
    value: METADATA_SORT_PREFIX + descriptor.field_name,
    raw: true
  })),
  ...staticSortOptions.slice(1)
])

// Zou ignores the parent of an episode row, and takes an empty one of a
// sequence or edit row as any episode.
const dataMatchers = computed(() =>
  ['Episode', 'Sequence', 'Edit'].includes(currentTaskType.value?.for_entity)
    ? ['Entity']
    : ['Parent', 'Entity']
)

const optionalColumns = computed(() => {
  const columns = [
    'Estimation',
    'Start date',
    'Due date',
    ...(canEditRealDates.value ? realDateColumns : []),
    'Difficulty'
  ]
  if (isPaperProduction.value) columns.unshift('Drawings')
  if (['Sequence', 'Edit'].includes(currentTaskType.value?.for_entity)) {
    columns.unshift('Parent')
  }
  return columns
})

// Two episodes can each have a sequence or an edit of the same name.
const optionalMatchers = computed(() =>
  optionalColumns.value.filter(column => column === 'Parent')
)

const productionStartDate = computed(() =>
  parseDate(currentProduction.value.start_date)
)

const productionEndDate = computed(() =>
  parseDate(currentProduction.value.end_date)
)

// Until the production loads (see initData), no date is out of its range.
const disabledDates = computed(() =>
  currentProduction.value
    ? {
        to: parseDate(currentProduction.value.start_date).toDate(),
        from: parseDate(currentProduction.value.end_date).toDate()
      }
    : {}
)

// The pseudo-episodes have no name: they get the label of the entity type.
const currentTaskTypeEpisodeLabel = computed(() => {
  const episode = currentTaskTypeEpisode.value
  if (episode?.id === 'all') {
    return t(allEpisodesLabelKeys[entityType.value] ?? 'episodes.all_episodes')
  }
  if (episode?.id === 'main') return t('main.main_pack')
  return episode?.name
})

const title = computed(() => {
  if (currentProduction.value) {
    if (isTVShow.value && currentTaskTypeEpisode.value) {
      return (
        `${currentProduction.value.name} / ` +
        `${currentTaskTypeEpisodeLabel.value} / ` +
        `${currentTaskType.value.name}`
      )
    }
    return `${currentProduction.value.name} / ${currentTaskType.value.name}`
  }
  return t('main.loading')
})

const backPath = computed(() => {
  let pathRoute
  if (isActiveTab('schedule')) {
    // Without its episode, the production schedule of a TV show has no
    // episode selector. Until the production and its episodes load, only the
    // route tells it.
    let episodeId = route.params.episode_id ?? null
    if (currentProduction.value) {
      episodeId = isTVShow.value
        ? (currentEpisode.value?.id ?? route.params.episode_id ?? 'all')
        : null
    }
    pathRoute = episodifyRoute(
      getProductionSchedulePath(route.params.production_id),
      episodeId
    )
  } else {
    const pathsByEntity = {
      Shot: store.getters.shotsPath,
      Asset: store.getters.assetsPath,
      Edit: store.getters.editsPath,
      Episode: store.getters.episodesPath,
      Sequence: store.getters.sequencesPath
    }
    pathRoute = pathsByEntity[currentTaskType.value.for_entity] || {}
  }
  return {
    ...pathRoute,
    query: { search: '' }
  }
})

const tasksPath = computed(() => getRoute('task-type'))
const schedulePath = computed(() => getRoute('task-type-schedule'))
const estimationPath = computed(() => getRoute('task-type-estimation'))

// A search is filed under its task type, in the field Zou names entity type:
// those saved before hold the entity type itself, and stay on every task type
// of that entity.
// Before the filters went to the URL, a saved search held the text of the
// search field, where modeling=wip names a status.
const searchQueries = computed(() =>
  taskSearchQueries.value
    .filter(query =>
      [currentTaskType.value.id, entityType.value].includes(query.entity_type)
    )
    .map(query => {
      const isRouteQuery = [...new URLSearchParams(query.search_query)].every(
        ([key]) => FILTER_QUERY_KEYS.includes(key)
      )
      return isRouteQuery
        ? query
        : {
            ...query,
            search_query: `${new URLSearchParams({ search: query.search_query })}`
          }
    })
)

const setFilterNames = computed(() => {
  const defaults = readQueryView({})
  return Object.keys(filterFields).filter(
    name => `${filterFields[name].value}` !== `${defaults[name]}`
  )
})

const hasFilters = computed(
  () => setFilterNames.value.length > 0 || Boolean(route.query.search)
)

const team = computed(() =>
  sortPeople(
    currentProduction.value?.team
      .map(personId => personMap.value.get(personId))
      .filter(person => person && !person.is_bot) ?? []
  )
)

const dataDisplayOptions = computed(() => [
  {
    label: t('tasks.fields.estimation'),
    value: 'estimations'
  },
  {
    label: t('tasks.fields.task_status'),
    value: 'statuses'
  },
  {
    label: t('tasks.fields.timesheets'),
    value: 'timesheets'
  },
  {
    label: t('tasks.fields.before_after_tasks'),
    value: 'beforeAfterTasks'
  }
])

const zoomOptions = computed(() => getZoomOptions(t, [1, 2, 3, 4]))

// Functions
// --------------------------------------------------------------------------
const initData = force => {
  resetTasks()
  focusSearchField({ preventScroll: true })
  // A link to a closed production mounts the page before the topbar loads it,
  // over the production shown before or the first open one, if any: the
  // currentProduction watcher loads the page once it does, and a production
  // that fails to load leaves the page.
  if (currentProduction.value?.id !== route.params.production_id) {
    loading.entities = true
    return
  }
  // The store knows the production and the episode of the entities it
  // holds, the page does not: unless a production change forces the load,
  // the store decides whether they need one.
  isFirstLoadAsked = true
  loadEntities(force)
}

const loadEntities = force => {
  entitiesLoadCount += 1
  lastEntitiesLoadId += 1
  const loadId = lastEntitiesLoadId
  let seenCorrectionCount = episodeCorrectionCount
  // Asked again after a correction, the store loads the entities of the
  // corrected episode when it holds those of another one.
  const loadEpisodeEntities = isForced => {
    seenCorrectionCount = episodeCorrectionCount
    return store
      .dispatch('initTaskType', isForced)
      .then(() =>
        isUnmounted || seenCorrectionCount === episodeCorrectionCount
          ? null
          : loadEpisodeEntities(false)
      )
  }
  loading.entities = true
  errors.entities = false
  loadEpisodeEntities(force)
    .then(() => (isUnmounted ? null : setCurrentScheduleItem()))
    .then(() => {
      // Corrected meanwhile, the episode is loaded again below: the task of
      // the URL may be one of its tasks.
      if (isUnmounted || seenCorrectionCount !== episodeCorrectionCount) return
      loading.entities = false
      resetTasks()
      focusSearchField({ preventScroll: true })
      applySearchAndScheduleState()
      setTimeout(() => {
        setSearchFromUrl()
        resetTaskTypeDates()
      }, 200)

      applyQueryView()
    })
    .catch(err => {
      console.error(err)
      if (loadId !== lastEntitiesLoadId) return
      loading.entities = false
      errors.entities = true
    })
    .finally(() => {
      entitiesLoadCount -= 1
      if (!isUnmounted && seenCorrectionCount !== episodeCorrectionCount) {
        loadEntities(false)
      }
    })
}

const applyQueryView = () => {
  if (!setFilters(readQueryView(route.query))) applyTaskFilters()

  const taskId = route.query.task_id
  const task = taskMap.value.get(taskId)
  if (task) {
    nextTick(() => {
      taskListRef.value?.selectTask({}, task)
    })
  }
}

const applySearchAndScheduleState = () => {
  const searchQuery = route.query.search || searchFieldRef.value?.getValue()
  if (searchQuery) onSearchChange(searchQuery)
  if (dataDisplay.value.beforeAfterTasks) {
    setDefaultBeforeAfterTaskTypes()
  }
  resetScheduleItems(true)
}

const setCurrentScheduleItem = () => {
  // Zou refuses a vendor the schedule items: the page lists the tasks
  // without them, as for a task type with no schedule item.
  if (isCurrentUserVendor.value) {
    currentScheduleItem.value = null
    return null
  }
  const episodeId = currentEpisode.value?.id
  if (isTVShow.value && episodeId && !['all', 'main'].includes(episodeId)) {
    return store
      .dispatch('loadEpisodeScheduleItems', {
        production: currentProduction.value,
        taskType: currentTaskType.value
      })
      .then(items => {
        currentScheduleItem.value = items.find(
          item =>
            item.task_type_id === currentTaskType.value.id &&
            item.object_id === episodeId
        )
        return currentScheduleItem.value
      })
  }
  return store
    .dispatch('loadScheduleItems', currentProduction.value)
    .then(items => {
      currentScheduleItem.value = items.find(
        item => item.task_type_id === currentTaskType.value.id
      )
      return currentScheduleItem.value
    })
}

// Functions (tabs)
// --------------------------------------------------------------------------
const isActiveTab = tab => activeTab.value === tab

const updateActiveTab = () => {
  if (route.path.indexOf('schedule') > 0) {
    activeTab.value = 'schedule'
  } else if (route.path.indexOf('estimation') > 0) {
    activeTab.value = 'estimation'
  } else {
    activeTab.value = 'tasks'
  }
}

const getRoute = section => {
  // A task type missing from the map is an empty object, and the production
  // may not be loaded yet (see initData): only the route knows their ids.
  const taskTypeId = currentTaskType.value?.id || route.params.task_type_id
  const sectionRoute = {
    name: section,
    params: {
      production_id: route.params.production_id,
      task_type_id: taskTypeId
    },
    // the filters apply to every section
    query: route.query
  }
  // The episodes route has no type to inherit, and old links of the episode
  // stats open shot task types there. The route's own type comes first: it
  // is the only one known for a task type missing from the map.
  const type =
    route.params.type || pluralizeEntityType(currentTaskType.value.for_entity)
  if (currentTaskType.value.for_entity === 'Episode' || !type) {
    sectionRoute.name = `episodes-${sectionRoute.name}`
  } else {
    sectionRoute.params.type = type
    // Until the production and its episodes load, only the route tells the
    // episode.
    const episodeId = currentProduction.value
      ? isTVShow.value && (currentEpisode.value?.id ?? route.params.episode_id)
      : route.params.episode_id
    if (episodeId) {
      sectionRoute.name = `episode-${sectionRoute.name}`
      sectionRoute.params.episode_id = episodeId
    }
  }

  return sectionRoute
}

// URL

// What a query opens the page on: a value left out reads as its default,
// and a task id the page cannot find as no task.
const readQueryView = query => ({
  search: query.search || '',
  dueDate: query.duedate || 'all',
  late: query.late || 'all',
  priority: query.priority || '-1',
  difficulty: query.difficulty || '-1',
  retakeCount: query.retake_count || 'all',
  assetTypeIds: query.asset_type_id?.split(',').filter(Boolean) || [],
  taskStatusIds: query.task_status_id?.split(',').filter(Boolean) || [],
  taskId: taskMap.value.has(query.task_id) ? query.task_id : ''
})

// A write whose URL opens the page as the landed one does replaces the
// history entry instead of adding one. On a link to a task, the load's push
// of the filters, which drops the task id, is canceled by the replace of the
// selection that follows. The pending URL stays out of the comparison: a
// filter or a task picked can come with a second write, which would turn
// its push into a replace.
const pushQuery = query => {
  pendingQuery = query
  const isSameView =
    JSON.stringify(readQueryView(query)) ===
    JSON.stringify(readQueryView(route.query))
  router[isSameView ? 'replace' : 'push']({ query }).finally(() => {
    if (pendingQuery === query) {
      pendingQuery = null
    }
  })
}

// Functions (search)
// --------------------------------------------------------------------------
const focusSearchField = options => {
  searchFieldRef.value?.focus(options)
}

const setSearchFromUrl = () => {
  const searchQuery = searchFieldRef.value?.getValue()
  const searchFromUrl = route.query.search
  if (!searchQuery && searchFromUrl) {
    searchFieldRef.value?.setValue(searchFromUrl)
  }
}

const setSearchInUrl = query => {
  const searchQuery = query || searchFieldRef.value?.getValue()
  pushQuery({
    ...(pendingQuery || route.query),
    search: searchQuery || undefined
  })
}

const onSearchChange = query => {
  if (query && query.length !== 1) {
    query = query.toLowerCase().trim()
    const descriptors = (currentProduction.value?.descriptors || []).filter(
      d =>
        d.entity_type === entityType.value ||
        (d.entity_type === 'Task' &&
          d.task_type_id === currentTaskType.value.id)
    )
    const keywords = getKeyWords(query) || []
    const excludingKeyWords = getExcludingKeyWords(query) || []
    const descFilters = getDescFilters(descriptors, [], query)
    const taskFilters = getTaskFilters(taskIndex, query)
    if (
      keywords.length > 0 ||
      excludingKeyWords.length > 0 ||
      descFilters.length > 0 ||
      taskFilters.length > 0
    ) {
      let filteredTasks
      const searchFilters = taskFilters.concat(descFilters)
      if (keywords.length > 0) {
        filteredTasks = indexSearch(taskIndex, keywords)
      } else {
        resetTasks()
        filteredTasks = tasks.value
      }
      filteredTasks = applyFilters(filteredTasks, searchFilters, taskMap.value)
      tasks.value = sortTasks(filteredTasks)
    } else {
      resetTasks()
    }
  } else {
    resetTasks()
  }

  resetScheduleItems()
  setSearchInUrl()
  store.dispatch('clearSelectedTasks')

  if (filters[dueDateFilter.value]) {
    tasks.value = filters[dueDateFilter.value](
      tasks.value,
      store.getters.firstDayOfWeek
    )
  }
  if (filters[estimationFilter.value]) {
    tasks.value = filters[estimationFilter.value](
      tasks.value,
      taskStatusMap.value
    )
  }
  if (priorityFilter.value !== '-1') {
    tasks.value = tasks.value.filter(
      t => t.priority === parseInt(priorityFilter.value)
    )
  }
  if (difficultyFilter.value !== '-1') {
    tasks.value = tasks.value.filter(
      t => t.difficulty === parseInt(difficultyFilter.value)
    )
  }
  if (retakeCountFilter.value === 'none') {
    tasks.value = tasks.value.filter(t => !(t.retake_count > 0))
  } else if (retakeCountFilter.value === 'with_retakes') {
    tasks.value = tasks.value.filter(t => t.retake_count > 0)
  }
  if (assetTypeIdsFilter.value.length) {
    tasks.value = tasks.value.filter(t =>
      assetTypeIdsFilter.value.includes(getEntity(t.entity_id).asset_type_id)
    )
  }
  if (taskStatusIdsFilter.value.length) {
    tasks.value = tasks.value.filter(t =>
      taskStatusIdsFilter.value.includes(t.task_status_id)
    )
  }
}

// The URL holds the filters that are set, and no other: a saved search
// compares its query to that one.
const updateUrlParams = () => {
  const unlessDefault = (value, defaultValue) =>
    value === defaultValue ? undefined : value
  pushQuery({
    search: searchFieldRef.value.getValue() || undefined,
    duedate: unlessDefault(dueDateFilter.value, 'all'),
    late: unlessDefault(estimationFilter.value, 'all'),
    priority: unlessDefault(priorityFilter.value, '-1'),
    difficulty: unlessDefault(difficultyFilter.value, '-1'),
    retake_count: unlessDefault(retakeCountFilter.value, 'all'),
    task_status_id: taskStatusIdsFilter.value.join(',') || undefined,
    asset_type_id: assetTypeIdsFilter.value.join(',') || undefined
  })
}

// The fields take the filters of a view, and their watcher applies them:
// true when one of them changed.
const setFilters = view => {
  const changed = Object.entries(filterFields).filter(
    ([name, field]) => `${field.value}` !== `${view[name]}`
  )
  changed.forEach(([name, field]) => {
    field.value = view[name]
  })
  return changed.length > 0
}

const resetFilters = () => {
  searchFieldRef.value.setValue('')
  if (!setFilters(readQueryView({}))) applyTaskFilters()
}

// Functions (tasks)
// --------------------------------------------------------------------------
// onSearchChange leaves tasks sorted on every path, no extra sort needed.
const applyTaskFilters = () => {
  onSearchChange(searchFieldRef.value.getValue())
  taskListRef.value?.resetSelection()
  updateUrlParams()
  store.dispatch('clearSelectedTasks')
}

const onTaskListScroll = ({ top }) => {
  scheduleWidgetRef.value?.setScrollPosition(top)
}

const onScheduleScroll = ({ top }) => {
  taskListRef.value?.setScrollPosition(top)
}

const toggleSchedule = () => {
  isScheduleVisible.value = !isScheduleVisible.value
  resetScheduleItems(true)
}

const updateTaskInQuery = () => {
  if (nbSelectedTasks.value === 1) {
    const selectedTaskIds = Array.from(selectedTasks.value.keys())
    pushQuery({
      ...(pendingQuery || route.query),
      task_id: selectedTaskIds[0]
    })
  } else {
    pushQuery({
      ...(pendingQuery || route.query),
      task_id: undefined
    })
  }
}

// Read at call time, not through a computed: the entity caches are
// non-reactive Maps that start empty on a hard refresh, so a computed
// evaluated before they fill never reads an invalidating dependency
// and latches the empty result forever.
const getEntityTasks = () => getTasks(Array.from(entityMap.value.values()))

const resetTasks = () => {
  const entityTasks = getEntityTasks()
  tasks.value = sortTasks(entityTasks)
  resetTaskIndex(entityTasks)
}

const resetTaskIndex = (entityTasks = getEntityTasks()) => {
  taskIndex = buildSupervisorTaskIndex(
    entityTasks,
    personMap.value,
    taskStatusMap.value
  )
  taskIndex.me = indexSearch(taskIndex, user.value.full_name.split(' '))
}

const getTasks = entities => {
  const result = []
  entities.forEach(entity => {
    if (
      entity.canceled ||
      // Episodes carry their cancellation in status, not in the
      // entity-level canceled boolean.
      entity.status === 'canceled' ||
      !entity.tasks?.length ||
      (entityType.value === 'Asset' &&
        !store.getters.isInAssetTypeWorkflow(
          entity.asset_type_id,
          currentTaskType.value.id
        )) ||
      (isTVShow.value &&
        !displaySettings.value.showLinkedAssets &&
        !isEpisodesSection.value &&
        !['all', entity.episode_id || 'main'].includes(
          currentEpisode.value?.id
        ))
    ) {
      return
    }
    entity.tasks.forEach(taskId => {
      const task = taskMap.value.get(taskId.id || taskId)
      if (task) {
        // Hack to allow filtering on linked entity metadata. Guarded so
        // the repeated resets do not commit the same reference again.
        if (task.entity_data !== entity.data) {
          store.commit('SET_TASK_EXTRA_DATA', {
            task,
            data: entity.data
          })
        }
        if (task.task_type_id === currentTaskType.value.id) {
          result.push(task)
        }
      }
    })
  })
  return result
}

const sortTasks = (list = tasks.value) => {
  if (currentSort.value.startsWith(METADATA_SORT_PREFIX)) {
    const fieldName = currentSort.value.slice(METADATA_SORT_PREFIX.length)
    const descriptor = taskMetadataDescriptors.value.find(
      d => d.field_name === fieldName
    )
    return list.sort(
      firstBy(
        sortByMetadata({
          column: fieldName,
          data_type: descriptor?.data_type
        })
      ).thenBy('entity_name')
    )
  }
  if (currentSort.value === 'nb_frames') {
    return list.sort((ta, tb) => {
      const nbFramesA = getEntity(ta.entity.id)?.nb_frames || 0
      const nbFramesB = getEntity(tb.entity.id)?.nb_frames || 0
      return nbFramesB - nbFramesA
    })
  }
  const isDesc = ['task_status_short_name', 'entity_name', 'due_date'].includes(
    currentSort.value
  )
  return list.sort(
    firstBy(currentSort.value, isDesc ? 1 : -1).thenBy('entity_name')
  )
}

const getEntity = entityId => entityMap.value.get(entityId) || {}

const onExportClick = () => {
  const taskLines = taskListRef.value.getTableData()
  const nameData = [
    formatSimpleDate(moment()),
    currentProduction.value.name,
    currentTaskType.value.name,
    'tasks'
  ]
  if (currentTaskTypeEpisode.value) {
    nameData.splice(1, 0, currentTaskTypeEpisodeLabel.value)
  }
  const name = stringHelpers.slugify(nameData.join('_'))
  csv.buildCsvFile(name, taskLines)
}

const saveEstimation = (task, { estimation, item, daysOff }) => {
  let data = { estimation }
  if (task.start_date) {
    const startDate = parseDate(task.start_date)
    const dueDate = task.due_date ? parseDate(task.due_date) : null
    data = {
      ...data,
      ...getDatesFromStartDate(
        organisation.value,
        startDate,
        dueDate,
        minutesToDays(organisation.value, estimation),
        daysOff
      )
    }
    if (item) {
      item.startDate = parseDate(data.start_date)
      item.endDate = parseDate(data.due_date)

      if (item.startDate && item.endDate) {
        item.parentElement.startDate = getMinDate(item.parentElement)
        item.parentElement.endDate = getMaxDate(item.parentElement)
      }
    }
  }
  return store.dispatch('updateTask', { taskId: task.id, data })
}

// typed in a schedule, which applied it to the bar
const updateEstimation = async ({ taskId, ...change }) => {
  const task = taskMap.value.get(taskId)
  if (!task) return
  await saveBar(change.item, () => saveEstimation(task, change), {
    onPutBack: putBackRow
  })
}

const onEstimationCellChanged = ({ taskId, ...change }) => {
  const task = taskMap.value.get(taskId)
  if (task) saveCell(task, () => saveEstimation(task, change))
}

// Functions (schedule)
// --------------------------------------------------------------------------
const onDataDisplayChange = item => {
  if (item.key === 'timesheets' && item.value) {
    resetScheduleItems()
    return
  }

  if (item.key === 'beforeAfterTasks' && item.value) {
    setDefaultBeforeAfterTaskTypes()
    resetScheduleItems()
  }
}

const setDefaultBeforeAfterTaskTypes = () => {
  if (!schedule.taskTypeBefore) {
    schedule.taskTypeBefore = taskTypeListBeforeFilter.value[1]?.id
  }
  if (!schedule.taskTypeAfter) {
    schedule.taskTypeAfter = taskTypeListAfterFilter.value[1]?.id
  }
}

// from the press on a schedule bar to its drop
const isEditingBarDates = () => scheduleWidgetRef.value?.isEditingDates

// New rows would no longer hold the bar a drag moves: they wait for the
// drop, checked before their loads and after them, since a press can come
// while they run. The drag placed the timeline, so they keep its scroll.
const resetScheduleItems = async (resetScroll = false) => {
  if (isEditingBarDates()) {
    resetScheduleItemsDebounced()
    return
  }
  const rebuildId = ++lastRebuildId
  if (resetScroll) isScrollResetAsked = true
  let scheduleItems = null
  if (isActiveTab('schedule')) {
    scheduleItems = await buildScheduleTabItems()
  } else if (isActiveTab('tasks') && isScheduleVisible.value) {
    scheduleItems = await buildTasksTabItems()
  }
  if (rebuildId !== lastRebuildId) return
  if (isEditingBarDates()) {
    resetScheduleItemsDebounced()
    return
  }
  if (scheduleItems) schedule.scheduleItems = scheduleItems
  if (isScrollResetAsked) {
    isScrollResetAsked = false
    resetScheduleScroll()
  }
}

// Shared prelude of the two schedule rebuilds: assignation map plus the
// days-off and timesheet loads (independent requests, run in parallel).
const prepareScheduleData = async () => {
  const taskAssignationMap = buildAssignationMap()
  const startDate = currentScheduleItem.value.start_date
  const endDate = currentScheduleItem.value.end_date

  // every task:update socket event rebuilds the schedule, so the days off
  // fetch is cached per range to avoid one HTTP call per event
  const daysOffKey = `${currentProduction.value.id}_${startDate}_${endDate}`
  const daysOffPromise =
    daysOffKey === daysOffRangeKey
      ? Promise.resolve(daysOffByPerson.value)
      : store.dispatch('loadProductionDaysOff', { startDate, endDate }).catch(
          () => ({}) // fallback if not allowed to fetch days off
        )

  if (dataDisplay.value.timesheets) {
    const assignees = Object.keys(taskAssignationMap).filter(
      id => id !== 'unassigned' && taskAssignationMap[id].length > 0
    )
    const [daysOff, timesheets] = await Promise.all([
      daysOffPromise,
      loadTimesheets(assignees, startDate, endDate)
    ])
    daysOffByPerson.value = daysOff
    timesheetByPerson.value = timesheets
  } else {
    daysOffByPerson.value = await daysOffPromise
  }
  daysOffRangeKey = daysOffKey

  return taskAssignationMap
}

const buildScheduleTabItems = async () => {
  if (!currentScheduleItem.value) return null

  const taskAssignationMap = await prepareScheduleData()

  const scheduleItems = team.value
    .map(person =>
      buildPersonElement(
        person,
        taskAssignationMap,
        dataDisplay.value.beforeAfterTasks
      )
    )
    .filter(item => item?.children.length > 0)

  if (taskAssignationMap.unassigned.length > 0) {
    scheduleItems.push(
      buildPersonElement(
        { id: 'unassigned' },
        taskAssignationMap,
        dataDisplay.value.beforeAfterTasks
      )
    )
  }
  return scheduleItems
}

const buildTasksTabItems = async () => {
  if (!currentScheduleItem.value) return null

  await prepareScheduleData()

  const scheduleItems = [
    {
      id: '',
      color: 'transparent',
      children: [],
      timesheet: [],
      expanded: true
    }
  ]
  tasks.value.forEach(task => {
    const person = personMap.value.get(task.assignees[0]) || {
      id: 'unassigned'
    }
    const taskAssignationMap = { [person.id]: [task] }
    const scheduleItem = buildPersonElement(
      person,
      taskAssignationMap,
      dataDisplay.value.beforeAfterTasks
    )
    scheduleItems[0].startDate = scheduleItem.startDate
    scheduleItems[0].endDate = scheduleItem.endDate
    scheduleItems[0].children.push(...scheduleItem.children)
    scheduleItems[0].timesheet.push(...scheduleItem.timesheet)
  })

  return scheduleItems
}

const buildAssignationMap = () => {
  const taskAssignationMap = { unassigned: [] }
  team.value.forEach(person => {
    if (person) taskAssignationMap[person.id] = []
  })
  tasks.value.forEach(task => {
    if (task.assignees.length > 0) {
      task.assignees.forEach(personId => {
        if (!taskAssignationMap[personId]) {
          taskAssignationMap[personId] = []
        }
        taskAssignationMap[personId].push(task)
      })
    } else {
      taskAssignationMap.unassigned.push(task)
    }
  })
  return taskAssignationMap
}

// same trade-off as the days off cache: one fetch per range, so the
// debounced socket rebuilds stop refetching all time spents
const loadTimeSpentsForRange = async (startDate, endDate) => {
  const key = `${currentTaskType.value.id}_${startDate}_${endDate}`
  if (key !== timeSpentsRangeKey) {
    timeSpentsCache = await store
      .dispatch('loadProductionTimeSpents', {
        taskType: currentTaskType.value,
        startDate,
        endDate
      })
      .catch(
        () => ({}) // fallback if not allowed to fetch timesheets
      )
    timeSpentsRangeKey = key
  }
  return timeSpentsCache
}

const loadTimesheets = async (personIds, startDate, endDate) => {
  const timesheets = await loadTimeSpentsForRange(startDate, endDate)

  const taskById = new Map(tasks.value.map(task => [task.id, task]))
  const timesheetByPersonResult = {}
  for (const personId of personIds) {
    const timesheet =
      timesheets[personId]?.sort(firstBy('date').thenBy('task_id')) || []
    timesheet.forEach(entry => {
      entry.task = taskById.get(entry.task_id)
      entry.startDate = parseDate(entry.date)
      entry.endDate = parseDate(entry.date)
    })

    // merge consecutive timesheet entries with duration >= one organisation
    // day, counted in days: 8.3 * 60 makes 498.00000000000006 minutes, over
    // the 498 the timesheet stores for a day of 8.3 hours
    const mergedTimesheet = []
    for (const entry of timesheet) {
      const previous = mergedTimesheet.length
        ? mergedTimesheet[mergedTimesheet.length - 1]
        : null
      if (
        previous &&
        previous.task_id === entry.task_id &&
        (previous.date === entry.date ||
          (minutesToDays(organisation.value, previous.duration) >= 1 &&
            entry.startDate.diff(previous.startDate, 'days') === 1))
      ) {
        // merge with previous
        mergedTimesheet[mergedTimesheet.length - 1] = {
          ...previous,
          duration: previous.duration + entry.duration,
          endDate: entry.endDate
        }
      } else {
        mergedTimesheet.push(entry)
      }
    }

    timesheetByPersonResult[personId] = mergedTimesheet
  }
  return timesheetByPersonResult
}

// Resolve a task's schedule dates: explicit dates first, then the real
// start, then an estimation-based end. Without a default start a task
// with no dates yields undefined dates (callers drop those elements).
const getTaskDates = (task, daysOff, defaultStartDate = undefined) => {
  let startDate = defaultStartDate
  if (task.start_date) {
    startDate = parseDate(task.start_date)
  } else if (task.real_start_date) {
    startDate = parseDate(task.real_start_date)
  }

  let endDate
  if (task.due_date) {
    endDate = parseDate(task.due_date)
  } else if (task.end_date) {
    endDate = parseDate(task.end_date)
  } else {
    endDate = addBusinessDays(
      startDate,
      Math.ceil(minutesToDays(organisation.value, task.estimation)) - 1,
      daysOff
    )
  }
  return { startDate, endDate }
}

const enrichSiblingElement = (element, taskType, daysOff) => {
  if (!element) return null
  const { startDate, endDate } = getTaskDates(element, daysOff)
  if (!startDate || !endDate) return null
  element.name = `[${taskType.name}] ${element.entity_name}`
  element.startDate = startDate
  element.endDate = endDate
  element.color = getTaskElementColor(element, endDate)
  return element
}

const buildPersonElement = (
  person,
  taskAssignationMap,
  withBeforeAfter = false
) => {
  if (!person) return null

  let manDays = 0
  let minStartDate
  let maxEndDate
  const personTasks = taskAssignationMap[person.id]

  let personElement
  if (person.id === 'unassigned') {
    personElement = {
      avatar: false,
      id: person.id,
      name: t('main.unassigned'),
      color: '#888',
      priority: 1,
      expanded: true,
      loading: false,
      children: [],
      editable: false,
      timesheet: []
    }
  } else {
    personElement = {
      avatar: true,
      has_avatar: person.has_avatar,
      avatarPath: person.avatarPath,
      initials: person.initials,
      id: person.id,
      name: person.full_name,
      color: person.color,
      priority: 1,
      expanded: true,
      loading: false,
      children: [],
      editable: false,
      daysOff: daysOffByPerson.value[person.id],
      timesheet: timesheetByPerson.value[person.id] ?? [],
      route: getPersonPath(person.id, 'schedule')
    }
  }

  const children = personTasks.map(task => {
    const estimation = task.estimation
    let { startDate, endDate } = getTaskDates(
      task,
      personElement.daysOff,
      moment(schedule.taskTypeStartDate)
    )

    if (startDate.isAfter(productionEndDate.value)) {
      startDate = productionEndDate.value.clone().add(-1, 'days')
    }
    if (startDate.isBefore(productionStartDate.value)) {
      startDate = productionStartDate.value.clone()
    }

    if (!endDate || endDate.isBefore(startDate)) {
      endDate = getNextWorkingDay(startDate)
    }
    if (endDate.isAfter(productionEndDate.value)) {
      endDate = productionEndDate.value.clone().add(-1, 'days')
      if (startDate.isAfter(endDate)) {
        startDate = endDate.clone().add(-1, 'days')
      }
    }

    if (estimation) manDays += estimation
    if (!minStartDate || minStartDate.isAfter(startDate)) {
      minStartDate = startDate.clone()
    }
    if (!maxEndDate || maxEndDate.isBefore(endDate)) {
      maxEndDate = endDate.clone()
    }

    const data = {
      ...task,
      name: task.entity_name,
      startDate,
      endDate,
      expanded: false,
      loading: false,
      man_days: estimation,
      editable: isSupervisorInDepartment.value,
      unresizable: false,
      parentElement: personElement,
      color: getTaskElementColor(task, endDate),
      children: []
    }

    if (withBeforeAfter) {
      const entity = entityMap.value.get(task.entity_id)
      // copies: the ghost blocks below mutate name, dates and color,
      // which must not leak into the taskMap objects
      const siblingElements = (entity?.tasks ?? [])
        .map(taskId => taskMap.value.get(taskId))
        .filter(Boolean)

      if (schedule.taskTypeBefore) {
        const previousTask = siblingElements.find(
          item => item.task_type_id === schedule.taskTypeBefore
        )
        data.previousElement = previousTask ? { ...previousTask } : null
      }
      if (schedule.taskTypeAfter) {
        const nextTask = siblingElements.find(
          item => item.task_type_id === schedule.taskTypeAfter
        )
        data.nextElement = nextTask ? { ...nextTask } : null
      }
    }

    data.previousElement = enrichSiblingElement(
      data.previousElement,
      currentTaskTypeBefore.value,
      personElement.daysOff
    )
    data.nextElement = enrichSiblingElement(
      data.nextElement,
      currentTaskTypeAfter.value,
      personElement.daysOff
    )

    return data
  })

  // the row its bars point to, which a move re-spans
  return Object.assign(personElement, {
    children,
    startDate: minStartDate,
    endDate: maxEndDate,
    man_days: manDays
  })
}

const getTaskElementColor = (task, endDate) => {
  if (schedule.currentColor === 'status') {
    let color = taskStatusMap.value.get(task.task_status_id)?.color
    if (color === '#f5f5f5') color = '#999'
    return color
  } else if (schedule.currentColor === 'late') {
    const isLate =
      !taskStatusMap.value.get(task.task_status_id)?.is_done &&
      endDate.isBefore(moment())
    return isLate ? '#FF3860' : '#999'
  }
  return null
}

// A bar whose save Zou refuses goes back where the widget found it: its
// row spans its bars again, and adds up their man-days.
const putBackRow = item => {
  const row = item.parentElement
  row.startDate = getMinDate(row)
  row.endDate = getMaxDate(row)
  scheduleWidgetRef.value?.refreshManDays(row)
  scheduleWidgetRef.value?.refreshItemPositions(row)
}

const saveTaskScheduleItem = async item => {
  const origin = getBarOrigin(item)
  if (item.estimation) {
    item.endDate = addBusinessDays(
      item.startDate,
      Math.ceil(minutesToDays(organisation.value, item.estimation)) - 1,
      item.parentElement.daysOff
    )
  }
  item.man_days = item.estimation || 0

  if (item.startDate && item.endDate) {
    item.parentElement.startDate = getMinDate(item.parentElement)
    item.parentElement.endDate = getMaxDate(item.parentElement)
    await saveBar(
      item,
      () =>
        store.dispatch('updateTask', {
          taskId: item.id,
          data: {
            estimation: item.estimation,
            start_date: item.startDate.format('YYYY-MM-DD'),
            due_date: item.endDate.format('YYYY-MM-DD')
          }
        }),
      { origin, onPutBack: putBackRow }
    )
  }
}

const getMinDate = personElement => {
  let minDate = productionEndDate.value.clone()
  personElement.children.forEach(item => {
    if (item.startDate && item.startDate.isBefore(minDate)) {
      minDate = item.startDate
    }
  })
  return minDate.clone()
}

const getMaxDate = personElement => {
  let maxDate = productionStartDate.value.clone()
  personElement.children.forEach(item => {
    if (item.endDate && item.endDate.isAfter(maxDate)) {
      maxDate = item.endDate
    }
  })
  return maxDate.clone()
}

const expandPersonElement = personElement => {
  personElement.expanded = !personElement.expanded
}

// Functions (import)
// --------------------------------------------------------------------------
// Close leaves the error of the last save: opening drops it.
const onAddMetadataClicked = () => {
  errors.addMetadata = false
  errors.takenMetadataName = ''
  descriptorToEdit.value = {}
  modals.isAddMetadataDisplayed = true
}

const onEditMetadataClicked = descriptorId => {
  errors.addMetadata = false
  errors.takenMetadataName = ''
  descriptorToEdit.value = currentProduction.value.descriptors.find(
    descriptor => descriptor.id === descriptorId
  )
  modals.isAddMetadataDisplayed = true
}

const onDeleteMetadataClicked = descriptorId => {
  descriptorIdToDelete.value = descriptorId
  modals.isDeleteMetadataDisplayed = true
}

const onSortByMetadata = descriptorId => {
  const descriptor = taskMetadataDescriptors.value.find(
    d => d.id === descriptorId
  )
  if (descriptor) {
    currentSort.value = METADATA_SORT_PREFIX + descriptor.field_name
  }
}

// Zou refuses the name sent, which the modal may have closed on since.
const confirmAddMetadata = form => {
  const { name } = form
  const opening = descriptorToEdit.value
  loading.addMetadata = true
  errors.addMetadata = false
  store
    .dispatch('addMetadataDescriptor', {
      ...form,
      entity_type: 'Task',
      task_type_id: currentTaskType.value.id
    })
    .then(() => {
      loading.addMetadata = false
      modals.isAddMetadataDisplayed = false
    })
    .catch(err => {
      loading.addMetadata = false
      if (isTakenDescriptorNameError(err)) {
        if (descriptorToEdit.value === opening) {
          errors.takenMetadataName = name
        }
      } else {
        console.error(err)
        errors.addMetadata = true
      }
    })
}

const confirmDeleteMetadata = () => {
  loading.deleteMetadata = true
  errors.deleteMetadata = false
  store
    .dispatch('deleteMetadataDescriptor', descriptorIdToDelete.value)
    .then(() => {
      loading.deleteMetadata = false
      modals.isDeleteMetadataDisplayed = false
    })
    .catch(err => {
      console.error(err)
      loading.deleteMetadata = false
      errors.deleteMetadata = true
    })
}

const showImportModal = () => {
  errors.importing = false
  importPastedData.value = ''
  modals.importing = true
}

const hideImportModal = () => {
  modals.importing = false
}

const showImportRenderModal = () => {
  modals.isImportRenderDisplayed = true
}

const hideImportRenderModal = () => {
  modals.isImportRenderDisplayed = false
  importedRows.value = null
}

const resetImport = () => {
  errors.importing = false
  errors.importingError = null
  hideImportRenderModal()
  importCsvFormData.value = undefined
  importModalRef.value?.reset()
  modals.importing = true
}

const uploadImportFile = data => {
  const formData = new FormData()
  const filename = 'import.csv'
  const csvContent = csv.turnEntriesToCsvString(data)
  const file = new File([csvContent], filename, { type: 'text/csv' })

  formData.append('file', file)

  loading.importing = true
  errors.importing = false
  errors.importingError = null
  importCsvFormData.value = formData

  store
    .dispatch('uploadTaskTypeEstimations', importCsvFormData.value)
    .then(rows => {
      // A picked file opens its preview even while an upload runs: the count
      // only goes to the file it was uploaded from. The list needs no
      // reload: Zou sends a task:update for each row.
      if (parsedCSV.value === data) importedRows.value = rows.length
    })
    .catch(err => {
      errors.importingError = err
      errors.importing = true
    })
    .finally(() => {
      loading.importing = false
    })
}

// The labels of the export, in the language of the user, get their name
// back. A descriptor named like a label keeps its column.
const renameExportLabels = headers => {
  const labelKeys = getEstimationsCsvLabelKeys(
    currentTaskType.value?.for_entity,
    {
      isPaperProduction: isPaperProduction.value,
      isTVShow: isTVShow.value,
      withRealDates: canEditRealDates.value
    }
  )
  return csv.renameHeaders(
    headers,
    new Map(Object.entries(labelKeys).map(([name, key]) => [t(key), name])),
    taskMetadataDescriptors.value.map(descriptor => descriptor.name)
  )
}

// A re-imported export would write back the real dates it holds, which
// status changes may have moved since: the preview leaves their columns
// unmatched until the user picks them in the menu of the column. A
// descriptor named like one keeps the first column of that name: the
// export writes the descriptors before the real dates.
const leaveRealDatesUnmatched = headers => {
  if (!canEditRealDates.value) return headers
  const descriptorNames = taskMetadataDescriptors.value.map(
    descriptor => descriptor.name
  )
  return headers.map((header, index) =>
    realDateColumns.includes(header) &&
    !(descriptorNames.includes(header) && headers.indexOf(header) === index)
      ? t('main.csv.unknown')
      : header
  )
}

const renderImport = async (data, mode) => {
  loading.importing = true
  errors.importing = false
  try {
    const [headers, ...lines] = await csv.processCSV(
      mode === 'file' ? data.get('file') : data
    )
    importFileHeaders.value = headers
    parsedCSV.value = [
      leaveRealDatesUnmatched(renameExportLabels(headers)),
      ...lines
    ]
    importedRows.value = null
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

const resetTaskTypeDates = () => {
  if (currentScheduleItem.value) {
    schedule.taskTypeStartDate = parseDate(
      currentScheduleItem.value.start_date
    ).toDate()
    schedule.taskTypeEndDate = parseDate(
      currentScheduleItem.value.end_date
    ).toDate()
  }
}

const scrollScheduleToToday = () => {
  scheduleWidgetRef.value?.scrollToToday()
}

const resetScheduleScroll = () => {
  if (!scheduleWidgetRef.value) return

  const today = moment()
  if (
    today.isBefore(moment(schedule.taskTypeStartDate)) ||
    today.isAfter(moment(schedule.taskTypeEndDate))
  ) {
    const date = moment(schedule.taskTypeStartDate).add(
      isScheduleVisible.value ? 0 : 20,
      'days'
    )
    scheduleWidgetRef.value.scrollToDate(date)
  } else {
    scheduleWidgetRef.value.scrollToToday()
  }
}

// socket events arrive in bursts (imports, bulk assignments): rebuild the
// schedule once per burst instead of once per event
const resetScheduleItemsDebounced = func.debounce(resetScheduleItems, 400)

// Same bursts, and this is the heavier half: onSearchChange walks every
// entity, re-sorts the tasks and rebuilds the search index. The schedule of
// the tasks tab lines its rows up with the list, which waits for the drop too.
// The selection and the search are checked when it runs: onSearchChange
// clears a selection made since the event.
const refreshTasksDebounced = func.debounce(() => {
  if (isEditingBarDates()) {
    refreshTasksDebounced()
  } else if (
    nbSelectedTasks.value === 0 &&
    searchFieldRef.value?.getValue() === ''
  ) {
    // With an empty search field, onSearchChange falls into resetTasks(),
    // which rebuilds the index from the same data.
    onSearchChange('')
  }
}, 400)

const onRemoteTaskUpdate = eventData => {
  resetScheduleItemsDebounced()
  const task = taskMap.value.get(eventData.task_id)
  if (
    !isActiveTab('schedule') &&
    task &&
    // getTasks only keeps the current task type, so an update on another one
    // cannot change what is displayed.
    task.task_type_id === currentTaskType.value?.id
  ) {
    refreshTasksDebounced()
  }
}

// Equivalent of the Options API created() hook: runs during setup.
if (!currentProduction.value) {
  store.dispatch('setProduction', route.params.production_id)
}

// Watchers
// --------------------------------------------------------------------------
watch(
  () => route.fullPath,
  () => {
    updateActiveTab()
  }
)

watch(
  () => displaySettings.value.contactSheetMode,
  () => {
    isScheduleVisible.value = false
  }
)

watch(
  () => displaySettings.value.showLinkedAssets,
  () => {
    resetTasks()
  }
)

watch(
  displaySettings,
  newSettings => {
    preferences.setObjectPreference('tasktype:display_settings', newSettings)
  },
  { deep: true }
)

watch(
  dataDisplay,
  newSettings => {
    preferences.setObjectPreference('tasktype:data_display', newSettings)
  },
  { deep: true }
)

// A saved search, or Back, changes the query from outside the fields, which
// follow it. The load reads it by itself.
watch(
  () => route.query,
  query => {
    if (loading.entities || route.params.task_type_id !== loadedTaskTypeId) {
      return
    }
    const view = readQueryView(query)
    const isSearchChanged = searchFieldRef.value.getValue() !== view.search
    if (isSearchChanged) searchFieldRef.value.setValue(view.search)
    if (!setFilters(view) && isSearchChanged) onSearchChange(view.search)
  }
)

watch(currentProduction, () => {
  initData(true)
})

// The first episode the store resolves is the one a running load waits for:
// only a later one is a correction.
watch(
  () => currentEpisode.value?.id,
  (episodeId, previousEpisodeId) => {
    if (!episodeId || !previousEpisodeId) return
    episodeCorrectionCount += 1
    if (isFirstLoadAsked && entitiesLoadCount === 0) loadEntities(false)
  }
)

watch(nbSelectedTasks, () => {
  updateTaskInQuery()
})

watch(
  [
    difficultyFilter,
    dueDateFilter,
    estimationFilter,
    priorityFilter,
    taskStatusIdsFilter,
    assetTypeIdsFilter,
    retakeCountFilter
  ],
  () => {
    applyTaskFilters()
  }
)

watch(currentSort, () => {
  sortTasks()
  taskListRef.value.resetSelection()
  resetScheduleItems()
  store.dispatch('clearSelectedTasks')
  updateTaskInQuery()
})

watch(
  () => schedule.currentColor,
  () => {
    resetScheduleItems()
  }
)

watch(activeTab, () => {
  resetScheduleItems(true)
})

// A press on a bar works in the timeline as it is: the rows loading at that
// moment keep its scroll, even when the drop comes before them.
watch(isEditingBarDates, isEditing => {
  if (isEditing) isScrollResetAsked = false
})

watch(currentScheduleItem, () => {
  if (currentScheduleItem.value) {
    resetTaskTypeDates()
  }
})

// The dates of the task type are those of its bar on the production
// schedule: its moments hold the dates set last, its raw dates those of the
// load. Refused, the bar and the fields go back to the dates set before.
watch(
  [() => schedule.taskTypeStartDate, () => schedule.taskTypeEndDate],
  async () => {
    const scheduleItem = currentScheduleItem.value
    if (!scheduleItem) return
    const startDate = moment(schedule.taskTypeStartDate).utc()
    const endDate = moment(schedule.taskTypeEndDate).utc()
    const previous = {
      startDate: (
        scheduleItem.startDate ?? parseDate(scheduleItem.start_date)
      ).clone(),
      endDate: (
        scheduleItem.endDate ?? parseDate(scheduleItem.end_date)
      ).clone()
    }
    const format = date => date.format('YYYY-MM-DD')
    if (
      format(startDate) !== format(previous.startDate) ||
      format(endDate) !== format(previous.endDate)
    ) {
      store.commit('SET_SCHEDULE_ITEM_DATES', {
        scheduleItem,
        dates: { startDate, endDate }
      })
      await saveTracked(
        scheduleItem,
        { id: scheduleItem.id, name: currentTaskType.value?.name },
        {
          origin: previous,
          sent: { startDate, endDate },
          save: () => store.dispatch('saveScheduleItem', scheduleItem),
          putBack: dates => {
            store.commit('SET_SCHEDULE_ITEM_DATES', { scheduleItem, dates })
            if (currentScheduleItem.value === scheduleItem) {
              schedule.taskTypeStartDate = dates.startDate.toDate()
              schedule.taskTypeEndDate = dates.endDate.toDate()
            }
          }
        }
      )
    }
  }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  if (!currentTaskType.value?.id) {
    router.push({ name: 'not-found' })
    return
  }

  displaySettings.value = {
    ...displaySettings.value,
    ...preferences.getObjectPreference('tasktype:display_settings')
  }
  dataDisplay.value = {
    ...dataDisplay.value,
    ...preferences.getObjectPreference('tasktype:data_display')
  }
  searchFieldRef.value?.setValue(route.query.search || '')
  loadedTaskTypeId = route.params.task_type_id
  store.dispatch('clearSelectedTasks')
  const isAssets = route.path.includes('assets')
  const isShots = route.path.includes('shots')
  const isEdits = route.path.includes('edits')
  const isSequences = route.path.includes('sequences')
  routeEntityType.value = isAssets
    ? 'Asset'
    : isShots
      ? 'Shot'
      : isEdits
        ? 'Edit'
        : isSequences
          ? 'Sequence'
          : 'Episode'
  updateActiveTab()
  setTimeout(() => {
    if (isUnmounted) return
    initData(false)
    resetScheduleScroll()
  }, 100)

  socket.on('task:update', onRemoteTaskUpdate)
})

onBeforeUnmount(() => {
  isUnmounted = true
  store.dispatch('clearSelectedTasks')
  socket.off('task:update', onRemoteTaskUpdate)
  resetScheduleItemsDebounced.cancel()
  refreshTasksDebounced.cancel()
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${title.value} - Kitsu`) })
useIntroTour('task-type')
</script>

<style lang="scss" scoped>
.tabs ul {
  margin-left: 0;
}

// One label height and one control height for the whole row, as on the other
// pages: the back link and the name of the task type sit level with the
// controls.
.filters {
  align-items: flex-end;
  flex-wrap: wrap;
  row-gap: var(--space-4);

  > .flexrow-item,
  .actions > .flexrow-item {
    margin-bottom: 0;
  }

  .field {
    margin-bottom: 0;
    padding-bottom: 0;
  }

  :deep(.label) {
    margin-bottom: 5px;
    padding-top: 0;
  }

  // The combos render from 34px to 39px tall against 42px for the buttons.
  // Inline, they keep their width under a label wider than them.
  :deep(.combo) {
    display: inline-flex;
    flex-direction: column;
    height: var(--control-height);
    justify-content: center;
    margin: 0;
    vertical-align: top;
  }

  .button {
    // Bulma's near-black button text outweighs the grey of the filter labels
    color: var(--text);
    height: var(--control-height);
    padding: 0 14px;
  }
}

// #app .dp--input sets the height globally; the id outranks the scope
#app .filters :deep(.dp--input) {
  height: var(--control-height);
}

.back-link,
.task-type-name {
  align-items: center;
  display: flex;
  height: var(--control-height);
}

.task-type-name {
  font-size: var(--font-size-lg);
  margin-right: var(--space-4);
}

// The search field gives its width up before the row wraps.
.search-field {
  flex: 1 1 200px;
  max-width: 325px;
}

// Beside the search, the reset shows after the funnel: before it, it pushed
// the funnel away.
.filters :deep(.reset-filters) {
  margin-left: var(--space-4);
  order: 1;
}

.filters :deep(.reset-filters + .filters-toggle) {
  margin-left: 0;
}

// the view and the actions keep to the right, on a line of their own once
// the row wraps
.actions {
  align-items: flex-end;
  flex-wrap: wrap;
  margin-left: auto;
  row-gap: var(--space-4);

  > :last-child {
    margin-right: 0;
  }
}

// the folded filters stand a little apart, from each other and from the row
// above
.filters.collapsible {
  margin-top: var(--space-2);

  > .flexrow-item:not(:last-child) {
    margin-right: var(--space-5);
  }
}

.collapsed .filters.collapsible {
  display: none;
}

// The sections fill the panel of the list, and scroll what they hold.
.task-type-page :deep(.data-list),
.task-type-schedule,
.task-type-estimation {
  flex: 1;
  min-height: 0;
}

.task-type-page :deep(.data-list) {
  max-height: none;
}

// Beside the schedule, the rows of the list face its lines: the head of the
// list ends where the 85px header of the schedule does, frame included, and
// the list stops at the bottom of the schedule.
.task-type-page :deep(.datatable-wrapper.with-schedule) {
  margin-top: calc(54px - 1px);
  min-height: 0;

  .datatable-head th {
    height: 31px;
    padding-bottom: 3px;
    padding-top: 3px;
    vertical-align: middle;
  }
}

.task-type-page :deep(.nb-tasks) {
  padding-bottom: 0;
}

.task-type-schedule {
  display: flex;
  flex-direction: column;
}

.task-type-estimation {
  display: flex;

  // its two tables scroll in the panel, where they ran past the page
  .estimation-wrapper {
    min-width: 0;
  }

  // two sheets set apart, as tall as the panel
  :deep(.estimation-helper) {
    column-gap: 14px;
    margin-top: 0;

    .column {
      margin-bottom: 0;
    }
  }
}

.task-schedule {
  flex-grow: 1;
  min-width: 200px;
  height: auto;
}

// The schedule paints its month names with the page background and leaves
// the rest of its header transparent: on the panel tone they came out as
// patches.
.task-type-page .schedule-wrapper {
  background: var(--background);
  border-radius: var(--radius-md);
  overflow: hidden;
}

@media screen and (max-width: 768px) {
  // read-only
  .edit-action {
    display: none;
  }

  // The name ends the first line of the header: too wide to follow it, the
  // search takes the second one with the funnel. (one class more than the
  // selectors of the layout)
  .task-type-page.panel-layout :deep(.filters-panel.phone-fold) .filters {
    > .task-type-name {
      flex: 1;
    }

    > .search-field {
      min-width: 60%;
    }

    > .search-field,
    > .filters-buttons {
      margin-top: var(--space-3);
    }
  }

  .search-field {
    max-width: none;
  }
}

// A landscape phone is too short to share its height between the header and
// the schedule, which had no row left: the page scrolls, to a schedule of
// its own height. (shorter than the screen: a finger needs the panel around
// it to scroll back)
@media screen and (max-height: 500px) and (orientation: landscape) {
  .schedule-tab {
    :deep(.main-column) {
      overflow-y: auto;
    }

    :deep(.panels) {
      height: auto;
    }

    .task-type-schedule {
      flex: none;
      height: 60vh;
    }
  }
}
</style>
