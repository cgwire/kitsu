<template>
  <div class="data-list">
    <table-metadata-header-menu
      ref="header-metadata-menu"
      :is-edit-allowed="isMetadataMenuEditAllowed"
      :show-stick="false"
      @edit-clicked="onEditMetadataClicked"
      @delete-clicked="onDeleteMetadataClicked"
      @sort-by-clicked="onSortByMetadataClicked"
    />
    <div
      ref="body"
      class="datatable-wrapper"
      :class="{
        'with-schedule': withSchedule
      }"
      @scroll.passive="onBodyScroll"
      v-if="!isContactSheet"
    >
      <table class="datatable" :class="{ 'datatable--cards': !withSchedule }">
        <thead class="datatable-head">
          <tr class="row-header">
            <th class="thumbnail"></th>
            <th
              class="asset-type"
              :title="$t('tasks.fields.asset_type')"
              v-if="isAssets"
            >
              {{ $t('tasks.fields.asset_type') }}
            </th>
            <th
              :title="$t('tasks.fields.sequence')"
              class="sequence"
              v-else-if="!isEpisodes && !isSequences && !isEdits"
            >
              {{ $t('tasks.fields.sequence') }}
            </th>
            <th class="name" :title="$t('tasks.fields.entity_name')">
              {{ $t('tasks.fields.entity_name') }}
            </th>
            <th class="status" :title="$t('tasks.fields.task_status')">
              {{ $t('tasks.fields.task_status') }}
            </th>
            <th class="assignees" :title="$t('tasks.fields.assignees')">
              {{ $t('tasks.fields.assignees') }}
            </th>
            <th
              :title="$t('tasks.fields.frames')"
              class="frames number-cell"
              v-if="isShots && !isPaperProduction && isColumnVisible('frames')"
            >
              {{ $t('tasks.fields.frames') }}
            </th>
            <th
              :title="$t('tasks.fields.drawings')"
              class="drawings number-cell"
              v-if="isShots && isPaperProduction"
            >
              {{ $t('tasks.fields.drawings') }}
            </th>
            <th
              :title="$t('tasks.fields.difficulty')"
              class="difficulty number-cell"
              v-if="isColumnVisible('difficulty')"
            >
              {{ $t('tasks.fields.difficulty') }}
            </th>
            <th
              class="estimation number-cell"
              :title="$t('main.estimation')"
              v-if="isColumnVisible('estimation')"
            >
              {{ $t('tasks.fields.estimation').substring(0, 3) }}.
            </th>
            <th
              class="duration number-cell"
              :title="$t('tasks.fields.duration')"
              v-if="isColumnVisible('duration')"
            >
              {{ $t('tasks.fields.duration').substring(0, 3) }}.
            </th>
            <th
              :title="$t('tasks.fields.retake_count')"
              class="retake-count number-cell"
              v-if="isColumnVisible('retakeCount')"
            >
              {{ $t('tasks.fields.retake_count') }}
            </th>
            <metadata-header
              :key="descriptor.id"
              :descriptor="descriptor"
              resizable
              :width="metadataColumnWidths[descriptor.id]"
              @resize="width => onMetadataColumnResize(descriptor.id, width)"
              @resize-end="persistMetadataColumnWidths"
              @show-metadata-header-menu="
                event => showMetadataHeaderMenu(descriptor.id, event)
              "
              v-for="descriptor in visibleMetadataDescriptors"
            />
            <th
              :title="$t('tasks.fields.start_date')"
              class="start-date"
              v-if="!withSchedule && isColumnVisible('startDate')"
            >
              {{ $t('tasks.fields.start_date') }}
            </th>
            <th
              :title="$t('tasks.fields.due_date')"
              class="due-date"
              v-if="!withSchedule && isColumnVisible('dueDate')"
            >
              {{ $t('tasks.fields.due_date') }}
            </th>
            <th
              :title="$t('tasks.fields.real_start_date')"
              class="real-start-date"
              v-if="!withSchedule && isColumnVisible('realStartDate')"
            >
              {{ $t('tasks.fields.real_start_date') }}
            </th>
            <th
              :title="$t('tasks.fields.real_end_date')"
              class="real-end-date"
              v-if="!withSchedule && isColumnVisible('realEndDate')"
            >
              {{ $t('tasks.fields.real_end_date') }}
            </th>
            <th
              :title="$t('tasks.fields.done_date')"
              class="done-date"
              v-if="!withSchedule && isColumnVisible('doneDate')"
            >
              {{ $t('tasks.fields.done_date') }}
            </th>
            <th
              :title="$t('tasks.fields.last_comment_date')"
              class="last-comment-date"
              v-if="!withSchedule && isColumnVisible('lastCommentDate')"
            >
              {{ $t('tasks.fields.last_comment_date') }}
            </th>
            <th class="column-selector">
              <button-simple
                class="is-small"
                :title="$t('main.column_visibility')"
                :aria-expanded="columnSelectorDisplayed"
                aria-haspopup="dialog"
                icon="down"
                @click="toggleColumnSelector"
              />
              <table-metadata-selector-menu
                :descriptors="metadataDescriptors"
                :exclude="{ frames: !isShots }"
                namespace="task-type"
                :production-id="currentProduction?.id"
                :is-add-allowed="isMetadataAddAllowed"
                v-model="metadataDisplayHeaders"
                v-model:is-open="columnSelectorDisplayed"
                @add-metadata="$emit('add-metadata')"
              />
            </th>
          </tr>
        </thead>

        <tbody
          class="datatable-body"
          @mousedown="startBrowsing"
          @touchstart="startBrowsing"
        >
          <tr
            :ref="el => setTaskRow(task.id, el)"
            :key="task.id"
            :class="{
              'task-line': true,
              'datatable-row': true,
              selected: selectionGrid[task.id]
            }"
            role="button"
            tabindex="0"
            @click="selectTask($event, task)"
            @keydown.enter.prevent="selectTask($event, task)"
            v-for="task in tasks"
          >
            <td class="thumbnail flexrow">
              <entity-thumbnail
                class="flexrow-item"
                :entity="getEntity(task.entity.id)"
                :width="50"
                :height="33"
                :empty-width="50"
                :empty-height="33"
                v-if="task.entity"
              />
            </td>
            <td class="asset-type card-head" v-if="isAssets">
              {{ getEntity(task.entity.id).asset_type_name }}
            </td>
            <td
              class="sequence card-head"
              v-else-if="!isEpisodes && !isSequences && !isEdits"
            >
              {{ getEntity(task.entity.id).sequence_name }}
            </td>
            <td class="name card-head">
              <div
                class="ellipsis nowrap"
                :title="getEntity(task.entity.id).name"
              >
                {{ getEntity(task.entity.id).name }}
              </div>
            </td>
            <validation-cell
              class="status unselectable"
              :data-label="$t('tasks.fields.task_status')"
              :task-href="taskHref(task)"
              :task-test="task"
              :is-border="false"
              :is-assignees="false"
              :selectable="false"
            />
            <td
              class="assignees"
              :data-label="
                task.assignees.length ? $t('tasks.fields.assignees') : null
              "
            >
              <div class="flexrow">
                <people-avatar-with-menu
                  class="flexrow-item"
                  :key="`${task.id}-${personId}`"
                  :person="personMap.get(personId)"
                  :size="30"
                  @unassign="person => onUnassign(task, person)"
                  v-for="personId in task.assignees"
                />
              </div>
            </td>
            <td
              class="frames number-cell"
              :data-label="
                getEntity(task.entity.id).nb_frames
                  ? $t('tasks.fields.frames')
                  : null
              "
              v-if="isShots && !isPaperProduction && isColumnVisible('frames')"
            >
              {{ getEntity(task.entity.id).nb_frames }}
            </td>
            <td
              class="drawings number-cell"
              :class="{ editing: isEditing(task) }"
              :data-label="$t('tasks.fields.drawings')"
              v-if="isShots && isPaperProduction"
            >
              <input
                class="input editor"
                min="0"
                step="1"
                type="number"
                :value="task.nb_drawings"
                @change="updateNbDrawings($event.target.value)"
                v-if="isEditing(task)"
              />
              <span class="value">{{ task.nb_drawings || 0 }}</span>
            </td>
            <td
              class="difficulty number-cell"
              :class="{ editing: isEditing(task) }"
              :data-label="
                task.difficulty ? $t('tasks.fields.difficulty') : null
              "
              v-if="isColumnVisible('difficulty')"
            >
              <combobox
                class="difficulty-combobox editor"
                :options="difficultyOptions"
                :with-margin="false"
                @update:model-value="updateDifficulty($event)"
                v-if="isEditing(task)"
                v-model="task.difficulty"
              />
              <span class="value">
                <span
                  class="difficulty number-cell"
                  v-for="index in task.difficulty"
                  :key="`${task.id}-difficulty-${index}`"
                >
                  &bull;
                </span>
              </span>
            </td>
            <td
              class="estimation number-cell"
              :class="{ editing: isEditing(task) }"
              :data-label="
                task.estimation ? $t('tasks.fields.estimation') : null
              "
              v-if="isColumnVisible('estimation')"
            >
              <input
                class="input editor"
                min="0"
                step="any"
                type="number"
                :value="formatDuration(task.estimation, false)"
                @change="updateEstimation($event.target, task)"
                v-if="isEditing(task)"
              />
              <span class="value">{{ formatDuration(task.estimation) }}</span>
            </td>
            <td
              :class="{
                duration: true,
                'number-cell': true,
                error: isEstimationBurned(task)
              }"
              :data-label="task.duration ? $t('tasks.fields.duration') : null"
              v-if="isColumnVisible('duration')"
            >
              {{ formatDuration(task.duration) }}
            </td>
            <td
              class="retake-count number-cell"
              :data-label="
                task.retake_count ? $t('tasks.fields.retake_count') : null
              "
              v-if="isColumnVisible('retakeCount')"
            >
              <template v-for="index in task.retake_count" :key="index">
                &bull;
              </template>
            </td>
            <td
              class="metadata-descriptor"
              :key="`${task.id}-${descriptor.id}`"
              :style="
                metadataColumnWidths[descriptor.id]
                  ? {
                      width: `${metadataColumnWidths[descriptor.id]}px`,
                      minWidth: `${metadataColumnWidths[descriptor.id]}px`
                    }
                  : undefined
              "
              v-for="descriptor in visibleMetadataDescriptors"
            >
              <metadata-input
                :entity="task"
                :descriptor="descriptor"
                :selected="Boolean(selectionGrid[task.id])"
                @metadata-changed="onMetadataChanged"
              />
            </td>
            <td
              class="start-date"
              :class="{ editing: isEditing(task) }"
              :data-label="
                task.start_date ? $t('tasks.fields.start_date') : null
              "
              v-if="!withSchedule && isColumnVisible('startDate')"
            >
              <date-field
                class="flexrow-item editor"
                lazy
                :with-margin="false"
                :min-date="disabledDates.to"
                :model-value="getDate(task.start_date)"
                @update:model-value="updateStartDate"
                v-if="isEditing(task)"
              />
              <span class="value">{{
                formatDisplayDate(task.start_date)
              }}</span>
            </td>
            <td
              class="due-date"
              :class="{ editing: isEditing(task) }"
              :data-label="task.due_date ? $t('tasks.fields.due_date') : null"
              v-if="!withSchedule && isColumnVisible('dueDate')"
            >
              <date-field
                class="flexrow-item editor"
                lazy
                :with-margin="false"
                :model-value="getDate(task.due_date)"
                :max-date="disabledDates.from"
                @update:model-value="updateDueDate"
                v-if="isEditing(task)"
              />
              <span class="value">{{ formatDisplayDate(task.due_date) }}</span>
            </td>
            <td
              class="real-start-date"
              :class="{ editing: isRealDateEditable(task, 'real_start_date') }"
              :data-label="
                task.real_start_date ? $t('tasks.fields.real_start_date') : null
              "
              v-if="!withSchedule && isColumnVisible('realStartDate')"
            >
              <date-field
                class="flexrow-item editor"
                lazy
                :with-margin="false"
                :min-date="getRealDateBounds(task, 'real_start_date').min"
                :max-date="getRealDateBounds(task, 'real_start_date').max"
                :model-value="getDate(task.real_start_date)"
                @update:model-value="
                  date => updateRealDate('real_start_date', date)
                "
                v-if="isRealDateEditable(task, 'real_start_date')"
              />
              <span class="value">{{
                formatDisplayDate(task.real_start_date)
              }}</span>
            </td>
            <td
              class="real-end-date"
              :class="{ editing: isRealDateEditable(task, 'end_date') }"
              :data-label="
                task.end_date ? $t('tasks.fields.real_end_date') : null
              "
              v-if="!withSchedule && isColumnVisible('realEndDate')"
            >
              <date-field
                class="flexrow-item editor"
                lazy
                :with-margin="false"
                :min-date="getRealDateBounds(task, 'end_date').min"
                :max-date="getRealDateBounds(task, 'end_date').max"
                :model-value="getDate(task.end_date)"
                @update:model-value="date => updateRealDate('end_date', date)"
                v-if="isRealDateEditable(task, 'end_date')"
              />
              <span class="value">{{ formatDisplayDate(task.end_date) }}</span>
            </td>
            <td
              class="done-date"
              :class="{ editing: isRealDateEditable(task, 'done_date') }"
              :data-label="task.done_date ? $t('tasks.fields.done_date') : null"
              v-if="!withSchedule && isColumnVisible('doneDate')"
            >
              <date-field
                class="flexrow-item editor"
                lazy
                :with-margin="false"
                :min-date="getRealDateBounds(task, 'done_date').min"
                :max-date="getRealDateBounds(task, 'done_date').max"
                :model-value="getDate(task.done_date)"
                @update:model-value="date => updateRealDate('done_date', date)"
                v-if="isRealDateEditable(task, 'done_date')"
              />
              <span class="value">{{ formatDisplayDate(task.done_date) }}</span>
            </td>
            <td
              class="last-comment-date"
              :data-label="
                task.last_comment_date
                  ? $t('tasks.fields.last_comment_date')
                  : null
              "
              v-if="!withSchedule && isColumnVisible('lastCommentDate')"
            >
              {{ formatDisplayDate(task.last_comment_date) }}
            </td>
            <td class="column-selector"></td>
          </tr>
        </tbody>
      </table>
      <table-info
        :is-empty="!tasks.length"
        is-search
        :is-loading="isLoading"
        :is-error="isError"
        :cells="9"
        :with-actions="false"
      />
    </div>
    <div class="list-wrapper" v-else>
      <div :key="`task-section-${i}`" v-for="(taskGroup, i) in cardGroups">
        <h2 v-if="taskGroup.name">
          {{ taskGroup.name }}
        </h2>
        <div class="task-grid">
          <div
            :class="{
              'task-card': true,
              selected: selectionGrid[task.id]
            }"
            :key="task.id"
            role="button"
            tabindex="0"
            @click="selectTaskFromCard($event, task)"
            @keydown.enter.prevent="selectTaskFromCard($event, task)"
            v-for="task in taskGroup.tasks"
          >
            <entity-preview
              class="flexrow-item"
              :entity="getEntity(task.entity.id)"
              :preview-file-id="task.last_preview_file_id"
              :height="133"
              :width="200"
              :empty-width="200"
              :empty-height="133"
              :show-movie="false"
              is-rounded-top-border
              no-preview
              v-if="task.entity"
            />
            <span class="task-name">
              {{ getTaskName(task) }}
            </span>
            <div class="flexrow task-data">
              <validation-tag class="flexrow-item" :task="task" thin />
              <div class="filler"></div>
              <people-avatar-with-menu
                class="flexrow-item"
                :key="`${task.id}-${personId}`"
                :person="personMap.get(personId)"
                :size="20"
                @unassign="person => onUnassign(task, person)"
                v-for="personId in task.assignees"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
    <slot></slot>
  </div>
  <task-list-numbers :is-shots="isShots" :tasks="tasks" v-if="!isLoading" />
</template>

<script setup>
// Imports
import moment from 'moment-timezone'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useCellSave } from '@/composables/cellSave'
import { getEntityMap } from '@/composables/entity'
import { useFormat } from '@/composables/format'
import { useGrabList } from '@/composables/grabList'
import { useTaskListSelection } from '@/composables/taskSelection'
import {
  getEstimationsCsvLabelKeys,
  getEstimationsParentField
} from '@/lib/csv'
import {
  getMetadataFieldValue,
  isSupervisorInDepartments
} from '@/lib/descriptors'
import { logRequestFailure } from '@/lib/errors'
import { getTaskHref } from '@/lib/path'
import {
  durationToMinutes,
  formatSimpleDate,
  getTaskDueDateEdit,
  getTaskEstimationEdit,
  getTaskStartDateEdit
} from '@/lib/time'

import MetadataHeader from '@/components/cells/MetadataHeader.vue'
import MetadataInput from '@/components/cells/MetadataInput.vue'
import ValidationCell from '@/components/cells/ValidationCell.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import DateField from '@/components/widgets/DateField.vue'
import EntityPreview from '@/components/widgets/EntityPreview.vue'
import EntityThumbnail from '@/components/widgets/EntityThumbnail.vue'
import PeopleAvatarWithMenu from '@/components/widgets/PeopleAvatarWithMenu.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'
import TableMetadataHeaderMenu from '@/components/widgets/TableMetadataHeaderMenu.vue'
import TableMetadataSelectorMenu from '@/components/widgets/TableMetadataSelectorMenu.vue'
import TaskListNumbers from '@/components/widgets/TaskListNumbers.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

// Composables
const { t } = useI18n()
const router = useRouter()
const store = useStore()
const { formatDuration, formatDisplayDate, organisation } = useFormat()
const { cellSaveErrorText, saveCell } = useCellSave(task => task.entity_name, {
  rowsAreTasks: true
})

// Props / Emits
const props = defineProps({
  disabledDates: {
    type: Object,
    default: () => {}
  },
  entityType: {
    type: String,
    default: 'Asset'
  },
  isContactSheet: {
    type: Boolean,
    default: false
  },
  isError: {
    type: Boolean,
    default: false
  },
  isGrouped: {
    type: Boolean,
    default: false
  },
  isLoading: {
    type: Boolean,
    default: false
  },
  // The page decides who may add a metadata column.
  isMetadataAddAllowed: {
    type: Boolean,
    default: false
  },
  metadataDescriptors: {
    type: Array,
    default: () => []
  },
  tasks: {
    type: Array,
    default: () => []
  },
  withSchedule: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits([
  'add-metadata',
  'delete-metadata',
  'edit-metadata',
  'scroll',
  'sort-metadata',
  'task-selected'
])

// State
const difficultyOptions = [
  { label: '•', value: 1 },
  { label: '••', value: 2 },
  { label: '•••', value: 3 },
  { label: '••••', value: 4 },
  { label: '•••••', value: 5 }
]

// As the import of Zou: a mistyped year would spread a task over decades of
// quota days.
const realDateMin = new Date(2000, 0, 1)
const realDateMax = new Date(2100, 11, 31)

const page = ref(1)

// Column show/hide, mirroring the assets/shots lists' selector menu. Keys
// are the fixed task columns; metadata columns are keyed by field_name and
// merged in by TableMetadataSelectorMenu (localStorage-backed).
const columnSelectorDisplayed = ref(false)
const metadataDisplayHeaders = ref({
  difficulty: true,
  estimation: true,
  duration: true,
  retakeCount: true,
  frames: true,
  startDate: true,
  dueDate: true,
  realStartDate: true,
  realEndDate: true,
  doneDate: true,
  lastCommentDate: true
})

const visibleMetadataDescriptors = computed(() =>
  props.metadataDescriptors.filter(descriptor => {
    const header = metadataDisplayHeaders.value[descriptor.field_name]
    return header === undefined || header
  })
)

const isColumnVisible = name => metadataDisplayHeaders.value[name] !== false

const toggleColumnSelector = () => {
  columnSelectorDisplayed.value = !columnSelectorDisplayed.value
}

// Metadata column widths (keyed by descriptor id), drag-resized and persisted.
const METADATA_WIDTHS_KEY = 'metadataColumnWidths:task-type'
const readMetadataColumnWidths = () => {
  try {
    return JSON.parse(localStorage.getItem(METADATA_WIDTHS_KEY)) || {}
  } catch {
    return {}
  }
}
const metadataColumnWidths = ref(readMetadataColumnWidths())

const onMetadataColumnResize = (descriptorId, width) => {
  metadataColumnWidths.value = {
    ...metadataColumnWidths.value,
    [descriptorId]: width
  }
}

const persistMetadataColumnWidths = () => {
  localStorage.setItem(
    METADATA_WIDTHS_KEY,
    JSON.stringify(metadataColumnWidths.value)
  )
}

const bodyRef = useTemplateRef('body')
const headerMetadataMenuRef = useTemplateRef('header-metadata-menu')
const lastMetadataHeaderMenuDisplayed = ref(null)
// Row elements for scrollToLine, no reactivity needed
const taskRows = new Map()

const { startBrowsing } = useGrabList(bodyRef)

const { applySelection, resetSelection, selectionGrid } = useTaskListSelection({
  tasks: () => props.tasks,
  body: bodyRef,
  emit,
  onSelect: task => scrollToLine(task.id)
})

// Computed
const canEditRealDates = computed(() => store.getters.canEditRealDates)
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const isTVShow = computed(() => store.getters.isTVShow)
const isCurrentUserProductionManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isCurrentUserProductionSupervisor = computed(
  () => store.getters.isCurrentUserProductionSupervisor
)
const isPaperProduction = computed(() => store.getters.isPaperProduction)
const personMap = computed(() => store.getters.personMap)
const selectedTasks = computed(() => store.getters.selectedTasks)
const taskMap = computed(() => store.getters.taskMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const user = computed(() => store.getters.user)

const isAssets = computed(() => props.entityType === 'Asset')
const isEdits = computed(() => props.entityType === 'Edit')
const isEpisodes = computed(() => props.entityType === 'Episode')
const isSequences = computed(() => props.entityType === 'Sequence')
const isShots = computed(() => props.entityType === 'Shot')

const entityMap = computed(() => getEntityMap(props.entityType))

const exportLabelKeys = computed(() =>
  getEstimationsCsvLabelKeys(props.entityType, {
    isPaperProduction: isPaperProduction.value,
    isTVShow: isTVShow.value
  })
)

const displayedTasks = computed(() => props.tasks.slice(0, 60 * page.value))

const cardGroups = computed(() =>
  props.isGrouped && tasksByParent.value.length > 0
    ? tasksByParent.value
    : [{ name: null, tasks: displayedTasks.value }]
)

const tasksByParent = computed(() => {
  if (props.tasks.length === 0) return []
  if (isShots.value) {
    return groupTasks(getEntityMap('Shot'), 'sequence_id', 'sequence_name')
  }
  if (isAssets.value) {
    return groupTasks(
      getEntityMap('Asset'),
      'asset_type_id',
      'entity_type_name'
    )
  }
  return []
})

// Functions
const groupTasks = (entityMap, groupKey, nameField) => {
  const result = []
  let currentGroup = {
    name: props.tasks[0][nameField],
    tasks: []
  }
  let previousTask = null
  props.tasks.forEach(task => {
    const entity = entityMap.get(task.entity.id)
    if (previousTask) {
      const previousEntity = entityMap.get(previousTask.entity.id)
      if (previousEntity?.[groupKey] !== entity?.[groupKey]) {
        result.push(currentGroup)
        currentGroup = {
          name: task[nameField],
          tasks: []
        }
      }
    }
    currentGroup.tasks.push(task)
    previousTask = task
  })
  result.push(currentGroup)
  return result
}

const getEntity = entityId => entityMap.value.get(entityId) || {}

const taskHref = task =>
  getTaskHref(
    router,
    task,
    currentProduction.value,
    isTVShow.value,
    currentEpisode.value,
    taskTypeMap.value
  )

const setTaskRow = (taskId, el) => {
  if (el) {
    taskRows.set(taskId, el)
  } else {
    taskRows.delete(taskId)
  }
}

const getTaskName = task => {
  if (props.entityType === 'Shot') {
    return `${task.sequence_name} / ${getEntity(task.entity.id).name}`
  }
  return task.entity_name
}

const isTaskChanged = (task, data) => {
  const taskStart = task.start_date ? task.start_date.substring(0, 10) : ''
  const taskDue = task.due_date ? task.due_date.substring(0, 10) : ''
  return (
    (data.start_date !== undefined && taskStart !== data.start_date) ||
    (data.due_date !== undefined && taskDue !== data.due_date) ||
    (data.estimation !== undefined && task.estimation !== data.estimation) ||
    (data.difficulty !== undefined && task.difficulty !== data.difficulty) ||
    (data.nb_drawings !== undefined && task.nb_drawings !== data.nb_drawings) ||
    ['real_start_date', 'end_date', 'done_date'].some(
      field =>
        data[field] !== undefined &&
        (task[field]?.substring(0, 10) ?? null) !==
          (data[field]?.substring(0, 10) ?? null)
    )
  )
}

const getDate = date => (date ? moment(date, 'YYYY-MM-DD').toDate() : null)

// Dispatch an update built per selected task; a null build skips the task.
const applyToSelection = buildData => {
  Object.keys(selectionGrid.value).forEach(taskId => {
    const task = taskMap.value.get(taskId)
    if (!task) return
    const data = buildData(task)
    if (data && isTaskChanged(task, data)) {
      saveCell(task, () => store.dispatch('updateTask', { taskId, data }))
    }
  })
}

// "1." left in the field is no number and reads as an emptied field, which
// saved an estimation of 0, and a negative number saved a negative one: the
// stored one comes back instead. An emptied field still saves 0.
const updateEstimation = (input, task) => {
  if (input.validity.badInput || input.valueAsNumber < 0) {
    input.value = formatDuration(task.estimation, false)
    return
  }
  const estimation = durationToMinutes(organisation.value, input.value)

  updateTasksEstimation({ estimation })
}

const onUnassign = (task, person) => {
  const tasks = Array.from(selectedTasks.value.values())
  if (!selectedTasks.value.has(task.id)) {
    tasks.push(task)
  }
  store
    .dispatch('unassignPersonFromTasks', { tasks, person })
    .catch(logRequestFailure)
}

const updateStartDate = date => {
  applyToSelection(task => {
    const data = getTaskStartDateEdit(organisation.value, task, date)
    return data && task.difficulty
      ? { ...data, difficulty: task.difficulty }
      : data
  })
}

const updateDueDate = date => {
  applyToSelection(task => getTaskDueDateEdit(organisation.value, task, date))
}

const updateTasksEstimation = ({ estimation }) => {
  applyToSelection(task =>
    getTaskEstimationEdit(organisation.value, task, estimation)
  )
}

// The rules of the import of Zou, which the task PUT does not check: a
// Feedback date needs a feedback or done status, an Approval date a done
// status, and the dates follow the order of these fields.
const REAL_DATE_FIELDS = ['real_start_date', 'end_date', 'done_date']

const isRealDateAllowed = (task, field) => {
  const status = store.getters.taskStatusMap.get(task.task_status_id)
  if (field === 'end_date') {
    return Boolean(status?.is_feedback_request || status?.is_done)
  }
  if (field === 'done_date') return Boolean(status?.is_done)
  return true
}

const getRealDays = (task, field) => {
  const index = REAL_DATE_FIELDS.indexOf(field)
  const daysOf = fields =>
    fields.map(other => task[other]?.substring(0, 10)).filter(Boolean)
  return {
    before: daysOf(REAL_DATE_FIELDS.slice(0, index)),
    after: daysOf(REAL_DATE_FIELDS.slice(index + 1))
  }
}

const getRealDateBounds = (task, field) => {
  const { before, after } = getRealDays(task, field)
  return {
    min: before.length ? getDate(before.sort().reverse()[0]) : realDateMin,
    max: after.length ? getDate(after.sort()[0]) : realDateMax
  }
}

const isRealDateEditable = (task, field) =>
  canEditRealDates.value &&
  Boolean(selectionGrid.value[task.id]) &&
  isRealDateAllowed(task, field)

// Zou counts a real date on the calendar day of each user: 10:00 UTC is the
// same day from UTC-10 to UTC+13, where midnight is the day before west of
// UTC.
const updateRealDate = (field, date) => {
  if (!date) {
    updateTasksData({ [field]: null })
    return
  }
  const day = formatSimpleDate(date)
  applyToSelection(task => {
    const { before, after } = getRealDays(task, field)
    const isInOrder =
      before.every(other => other <= day) && after.every(other => other >= day)
    return isRealDateAllowed(task, field) && isInOrder
      ? { [field]: `${day}T10:00:00` }
      : null
  })
}

const updateDifficulty = difficulty => {
  updateTasksData({ difficulty })
}

const updateNbDrawings = nbDrawings => {
  updateTasksData({ nb_drawings: nbDrawings })
}

const updateTasksData = data => {
  applyToSelection(() => data)
}

const isEstimationBurned = task =>
  task.estimation && task.estimation > 0 && task.duration > task.estimation

const onBodyScroll = event => {
  if (!bodyRef.value) return
  const position = event.target
  const maxHeight = bodyRef.value.scrollHeight - bodyRef.value.offsetHeight
  if (maxHeight < position.scrollTop + 100) {
    page.value++
  }

  emit('scroll', { top: position.scrollTop })
}

const selectTask = (event, task) => {
  if (
    event &&
    event.target &&
    // Dirty hack needed to make date picker and inputs work properly
    (['INPUT', 'LABEL', 'SELECT', 'TEXTAREA'].includes(event.target.nodeName) ||
      // Icons should not trigger selection (an SVG className is no string)
      event.target instanceof SVGElement ||
      // Combo box should not trigger selection
      event.target.className.indexOf('selected-line') >= 0 ||
      event.target.className.indexOf('flexrow') >= 0 ||
      event.target.className.indexOf('c-mask') >= 0 ||
      event.target.className.indexOf('option-line') >= 0 ||
      event.target.className.indexOf('combobox') >= 0 ||
      event.target.className === '' ||
      (event.target.parentNode &&
        ['difficulty'].includes(event.target.className)) ||
      (event.target.parentNode &&
        ['HEADER'].includes(event.target.parentNode.nodeName)) ||
      ['cell day selected'].includes(event.target.className))
  )
    return
  applySelection(event, task)
}

// Card clicks skip the table-oriented guard above (it swallows most of
// the card surface); only the avatar and its unassign menu must not
// select.
const selectTaskFromCard = (event, task) => {
  if (event.target?.closest?.('.avatar-wrapper')) return
  applySelection(event, task)
}

const setScrollPosition = top => {
  if (bodyRef.value) {
    bodyRef.value.scrollTop = top
  }
}

const scrollToLine = taskId => {
  const taskLine = taskRows.get(taskId)
  if (taskLine && bodyRef.value) {
    const margin = 30
    const rect = taskLine.getBoundingClientRect()
    const listRect = bodyRef.value.getBoundingClientRect()
    const isBelow = rect.bottom > listRect.bottom - margin
    const isAbove = rect.top < listRect.top + margin

    if (isBelow) {
      const scrollingRequired = rect.bottom - listRect.bottom + margin
      setScrollPosition(bodyRef.value.scrollTop + scrollingRequired)
    } else if (isAbove) {
      const scrollingRequired = listRect.top - rect.top + margin
      setScrollPosition(bodyRef.value.scrollTop - scrollingRequired)
    }
  }
}

const isInDepartment = task =>
  isCurrentUserProductionManager.value ||
  isSupervisorInDepartments(
    user.value,
    isCurrentUserProductionSupervisor.value,
    taskTypeMap.value.get(task.task_type_id)?.department_id
  )

const isEditing = task =>
  isInDepartment(task) && Boolean(selectionGrid.value[task.id])

const isMetadataMenuEditAllowed = computed(() => {
  const descriptor = props.metadataDescriptors.find(
    d => d.id === lastMetadataHeaderMenuDisplayed.value
  )
  return (
    isCurrentUserProductionManager.value ||
    isSupervisorInDepartments(
      user.value,
      isCurrentUserProductionSupervisor.value,
      descriptor?.departments
    )
  )
})

const showMetadataHeaderMenu = (descriptorId, event) => {
  const menuEl = headerMetadataMenuRef.value?.$el
  if (!menuEl) return
  const isHidden = menuEl.classList.contains('hidden')
  if (
    !event ||
    (!isHidden && descriptorId === lastMetadataHeaderMenuDisplayed.value)
  ) {
    menuEl.classList.add('hidden')
    return
  }
  menuEl.classList.remove('hidden')
  let headerElement = event.srcElement.parentNode.parentNode
  if (headerElement.tagName !== 'TH') {
    headerElement = headerElement.parentNode
  }
  const headerBox = headerElement.getBoundingClientRect()
  menuEl.style.left = `${headerBox.left - 3}px`
  menuEl.style.top = `${headerBox.bottom + 4}px`
  menuEl.style.width = `${Math.max(100, headerBox.width - 1)}px`
  lastMetadataHeaderMenuDisplayed.value = descriptorId
}

const onEditMetadataClicked = () => {
  emit('edit-metadata', lastMetadataHeaderMenuDisplayed.value)
  showMetadataHeaderMenu()
}

const onDeleteMetadataClicked = () => {
  emit('delete-metadata', lastMetadataHeaderMenuDisplayed.value)
  showMetadataHeaderMenu()
}

const onSortByMetadataClicked = () => {
  emit('sort-metadata', lastMetadataHeaderMenuDisplayed.value)
  showMetadataHeaderMenu()
}

const onClickOutsideMenu = event => {
  const menuEl = headerMetadataMenuRef.value?.$el
  if (!menuEl || menuEl.classList.contains('hidden')) return
  // The chevron buttons drive the menu themselves (toggle or reposition).
  if (menuEl.contains(event.target)) return
  if (event.target.closest?.('.metadata-menu-button')) return
  menuEl.classList.add('hidden')
}

const onMetadataChanged = ({ entry, descriptor, value }) =>
  saveCell(entry, () =>
    store.dispatch('updateTask', {
      taskId: entry.id,
      data: { data: { [descriptor.field_name]: value } }
    })
  )

const getTableData = () => {
  const labelKeys = exportLabelKeys.value
  const headers = [
    ...(labelKeys.Parent ? [t(labelKeys.Parent)] : []),
    t(labelKeys.Entity),
    t('tasks.fields.task_status'),
    t('tasks.fields.assignees'),
    t(labelKeys.Difficulty),
    t(labelKeys.Estimation),
    t('tasks.fields.duration'),
    t('tasks.fields.retake_count'),
    ...props.metadataDescriptors.map(descriptor => descriptor.name),
    t(labelKeys['Start date']),
    t(labelKeys['Due date']),
    t('tasks.fields.real_start_date'),
    t('tasks.fields.real_end_date'),
    t('tasks.fields.done_date'),
    t('tasks.fields.last_comment_date')
  ]
  if (isShots.value) {
    const value = !isPaperProduction.value
      ? t('tasks.fields.frames')
      : t(labelKeys.Drawings)
    headers.splice(4, 0, value)
  }
  const taskLines = [headers]
  props.tasks.forEach(task => {
    if (!task) return
    const entity = getEntity(task.entity.id)
    const assignees = task.assignees
      .map(personId => personMap.value.get(personId)?.name || '')
      .join(', ')

    const line = [
      ...(labelKeys.Parent
        ? [entity[getEstimationsParentField(props.entityType)]]
        : []),
      entity.name,
      task.task_status_short_name,
      assignees,
      task.difficulty,
      formatDuration(task.estimation, false),
      formatDuration(task.duration, false),
      task.retake_count,
      ...props.metadataDescriptors.map(descriptor =>
        getMetadataFieldValue(descriptor, task)
      ),
      formatSimpleDate(task.start_date),
      formatSimpleDate(task.due_date),
      formatSimpleDate(task.real_start_date),
      formatSimpleDate(task.end_date),
      formatSimpleDate(task.done_date),
      formatSimpleDate(task.last_comment_date)
    ]
    if (isShots.value) {
      const value = !isPaperProduction.value
        ? entity.nb_frames
        : task.nb_drawings || 0
      line.splice(4, 0, value)
    }
    taskLines.push(line)
  })
  return taskLines
}

// Watchers
watch(
  () => props.tasks,
  () => {
    page.value = 1
  }
)

// Lifecycle
onMounted(() => {
  window.addEventListener('mousedown', onClickOutsideMenu)
})

onBeforeUnmount(() => {
  window.removeEventListener('mousedown', onClickOutsideMenu)
})

// The task type page shows the message of a refused cell save above the
// list: the list sets the schedule beside its rows.
defineExpose({
  cellSaveErrorText,
  getTableData,
  resetSelection,
  selectTask,
  setScrollPosition
})
</script>

<style lang="scss" scoped>
.thumbnail {
  min-width: 63px;
  max-width: 63px;
  width: 63px;
}

.asset-type {
  min-width: 120px;
  width: 120px;
}

.sequence {
  min-width: 120px;
  width: 120px;
}

.name {
  min-width: 120px;
  max-width: 300px;
  font-weight: 600;
}

.status {
  min-width: 140px;
  width: 140px;
  padding: 0;
}

.assignees {
  min-width: 100px;
  width: 100px;
}

.frames,
.duration,
.estimation {
  min-width: 60px;
  width: 60px;
}

.selected {
  .estimation {
    padding: 0;
  }
}

// In edit mode the difficulty picker covers its cell, square like the
// estimation field beside it. The cards of a phone show the value instead
// (app.scss).
@media screen and (min-width: 769px) and (min-height: 501px),
  screen and (min-width: 769px) and (orientation: portrait) {
  td.difficulty.editing {
    padding: 0;
    position: relative;

    .editor {
      inset: 0;
      margin: 0;
      position: absolute;

      :deep(.control),
      :deep(.select) {
        display: flex;
        height: 100%;
        width: 100%;
      }

      :deep(select) {
        border-radius: 0;
        height: 100%;
        width: 100%;
      }
    }
  }
}

.last-comment-date,
.real-start-date,
.real-end-date,
.done-date {
  min-width: 110px;
  max-width: 110px;
  width: 110px;
}

th.start-date,
th.due-date {
  min-width: 106px;
  max-width: 106px;
  width: 106px;
}

td.start-date,
td.due-date,
td.real-start-date,
td.real-end-date,
td.done-date {
  text-align: center;
  margin: 0;
  padding: 0;
}

.retake-count {
  min-width: 90px;
  width: 90px;
}

td.metadata-descriptor {
  height: 3.1rem;
  padding: 0;
}

td.retake-count {
  line-height: 0.5em;
  color: $red;
  font-weight: 600;
  font-size: var(--font-size-xl);
  padding-left: 2px;
  white-space: nowrap;
}

.column-selector {
  text-align: right;
  width: 100%;
}

.nb-tasks {
  padding: var(--space-2);
}

// A label longer than its column ends on an ellipsis, its title gives it in
// full. The column selector keeps room for its menu, a metadata header its
// own layout.
.datatable-head th:not(.column-selector):not(.metadata-descriptor) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.datatable-head {
  th {
    padding-left: 5px;

    &.retake-count {
      padding-right: var(--space-4);
    }

    &.status {
      padding-left: var(--space-4);
      padding-right: var(--space-4);
    }
  }
}

.input {
  padding: var(--space-2);
}

.data-list {
  display: flex;
  flex-direction: row;
  margin-top: var(--space-2);
  min-height: 150px;
  max-height: fit-content;
}

.datatable-wrapper {
  min-height: calc(100% - 50px);
  transition: margin-top var(--duration-slow) ease;

  // Without the schedule beside it, the wrapper is the only child of
  // the flex row and must claim the remaining page width itself.
  &:not(.with-schedule) {
    flex: 1;
  }

  &.with-schedule {
    margin-top: 54px;
    margin-bottom: 0;
    padding-bottom: 25px; // hack due to custom scrollbar
    scrollbar-width: thin;

    .datatable .datatable-row:last-child td:last-child {
      border-bottom-right-radius: 0;
    }

    td {
      height: 40px;
    }
  }
}

.list-wrapper {
  // Same flex-row constraint as the datatable wrapper: without a flex
  // basis the auto-fill grid shrinks to a single column.
  flex: 1;
  overflow-x: auto;
  overflow-y: auto;
}

.list-wrapper div:first-child h2 {
  margin-top: 0;
}

.task-grid {
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(auto-fill, 204px);

  .task-card {
    border: 2px solid transparent;
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-sm);
    background: var(--background-alt);
    cursor: pointer;
    display: flex;
    font-weight: 600;
    flex-direction: column;
    padding: 0;
    padding-bottom: var(--space-1);
    transition:
      border var(--duration-slow) ease,
      box-shadow var(--duration-fast) ease,
      transform var(--duration-fast) ease;

    &:hover {
      box-shadow: var(--shadow-md);
      transform: translateY(-2px);
    }

    &.selected {
      border: 2px solid $dark-purple;
    }

    .task-name {
      font-size: var(--font-size-sm);
      margin-bottom: var(--space-2);
      margin-top: var(--space-1);
      padding: 0 var(--space-2);
      word-break: break-word;
    }
    .task-data {
      padding: 0 var(--space-1) 0 var(--space-2);

      .avatar-wrapper:last-child {
        margin-right: 0;
      }
    }
  }
}

.datatable-body {
  overflow-x: auto;
  overflow-y: scroll;
  min-height: 100%;

  td,
  tr {
    padding-bottom: 0;
    padding-top: 0;

    &.thumbnail {
      padding: 6px;

      .with-schedule & {
        padding: 3px 6px;
      }
    }
  }

  td.retake-count {
    padding-right: var(--space-2);
  }

  td.name {
    border-right: 1px solid var(--border);
  }

  tr.task-line {
    cursor: pointer;
  }
}

.error {
  color: $red;
}

input[type='number']::-webkit-outer-spin-button,
input[type='number']::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type='number'] {
  -moz-appearance: textfield;
}

.datatable-row:hover {
  background: var(--background-selectable);
}

.frames {
  padding-right: 10px;
}

@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .datatable-wrapper:not(.with-schedule) {
    min-height: 0;
  }

  // (.datatable: one class more than the shared rules these ones override)
  .datatable.datatable--cards {
    .datatable-body {
      min-height: 0;
      overflow: visible;
    }

    // the parent reads as a kicker right above the entity name
    .datatable-body td.asset-type,
    .datatable-body td.sequence {
      color: var(--text-alt);
      font-size: var(--font-size-xs);
      padding-bottom: 0;
    }

    .datatable-body td.name {
      border-right: 0;
      font-size: var(--font-size-md);
      font-weight: 600;
      padding-bottom: var(--space-2);
      padding-top: 0;
    }

    // one height for every line, whatever the widget it holds
    .datatable-body td[data-label] {
      min-height: 2.25em;
      padding: 0.15em 0;
    }

    // PeopleAvatarWithMenu keeps a right margin on its last avatar
    td.assignees :deep(.flexrow-item:last-child) {
      margin-right: 0;
    }

    // the bullets of the desktop rows are 1.6em tall: the label is not
    .datatable-body td.retake-count {
      line-height: 1;

      &::before {
        font-size: var(--font-size-2xs);
      }
    }
  }
}
</style>
