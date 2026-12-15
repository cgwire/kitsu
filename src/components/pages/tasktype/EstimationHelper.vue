<template>
  <div class="estimation-wrapper">
    <div class="estimation-helper columns">
      <div class="task-list column datatable-wrapper">
        <table class="datatable datatable--cards">
          <thead class="datatable-head">
            <tr>
              <th class="assignees">
                {{ $t('tasks.fields.assignees') }}
              </th>
              <th class="thumbnail"></th>
              <th class="asset-type" v-if="isAssets">
                {{ $t('tasks.fields.asset_type') }}
              </th>
              <th class="sequence" v-else-if="isShots">
                {{ $t('tasks.fields.sequence') }}
              </th>
              <th class="name">
                {{ $t('tasks.fields.entity_name') }}
              </th>
              <th class="frames numeric-cell" v-if="isShots">
                {{ $t('tasks.fields.frames') }}
              </th>
              <th class="seconds numeric-cell" v-if="isShots">
                {{ $t('tasks.fields.seconds').substring(0, 3) }}.
              </th>
              <th class="estimation numeric-cell">
                {{ $t('tasks.fields.estimation').substring(0, 3) }}.
              </th>
            </tr>
          </thead>

          <tbody class="datatable-body">
            <tr
              :key="task.id"
              :class="{
                'datatable-row': true,
                selected: selectionGrid[task.id],
                'task-line': true
              }"
              v-for="(task, index) in tasksByPerson"
            >
              <td
                class="assignees"
                :data-label="
                  task.assignees.length ? $t('tasks.fields.assignees') : null
                "
              >
                <span class="flexrow" v-if="task.assignees.length">
                  <span
                    class="flexrow"
                    :key="`${task.id}-${personId}`"
                    v-for="personId in task.assignees"
                  >
                    <people-avatar
                      class="flexrow-item"
                      :person="personMap.get(personId)"
                      :size="30"
                    />
                    <people-name
                      class="flexrow-item"
                      :person="personMap.get(personId)"
                      v-if="task.assignees.length === 1"
                    />
                  </span>
                </span>
              </td>
              <td class="thumbnail">
                <entity-thumbnail
                  :entity="getEntity(task.entity.id)"
                  :width="50"
                  :height="33"
                  :empty-width="50"
                  :empty-height="31"
                />
              </td>
              <td
                class="asset-type"
                :data-label="$t('tasks.fields.asset_type')"
                v-if="isAssets"
              >
                {{ getEntity(task.entity.id)?.asset_type_name }}
              </td>
              <td
                class="sequence"
                :data-label="$t('tasks.fields.sequence')"
                v-else-if="isShots"
              >
                {{ getEntity(task.entity.id)?.sequence_name }}
              </td>
              <td class="name card-head">
                {{ getEntity(task.entity.id)?.name }}
              </td>
              <td
                class="frames numeric-cell"
                :data-label="$t('tasks.fields.frames')"
                v-if="isShots"
              >
                {{ getEntity(task.entity.id)?.nb_frames }}
              </td>
              <td
                class="frames numeric-cell"
                :data-label="$t('tasks.fields.seconds')"
                v-if="isShots"
              >
                {{ getSeconds(task) }}
              </td>
              <td
                role="button"
                tabindex="0"
                @click="selectTask($event, task, index)"
                @keydown.enter.prevent="selectTask($event, task, index)"
                class="estimation numeric-cell"
                :data-label="$t('tasks.fields.estimation')"
              >
                <input
                  :ref="el => setEstimationInput(task.id, el)"
                  class="input stylehidden"
                  min="0"
                  step="any"
                  type="number"
                  @blur="onInputBlur"
                  @change="estimationUpdated($event, task)"
                  @keydown="onKeyDown"
                  @mouseout="onInputMouseOut"
                  @mouseover="onInputMouseOver"
                  :value="formatDuration(task.estimation, false)"
                  v-if="isInDepartment(task)"
                />
                <span v-else>
                  {{ formatDuration(task.estimation) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="person-list column datatable-wrapper">
        <table class="datatable datatable--cards">
          <thead class="datatable-head">
            <tr>
              <th class="assignees">
                {{ $t('tasks.fields.assignees') }}
              </th>
              <th
                class="numeric-cell"
                :class="column.class"
                :key="column.key"
                v-for="column in personColumns"
              >
                {{ column.head }}
              </th>
            </tr>
          </thead>

          <tbody class="datatable-body">
            <template v-for="person in assignees" :key="person.id">
              <tr class="datatable-row task-line with-remaining">
                <td class="person flexrow card-head">
                  <people-avatar
                    class="flexrow-item"
                    :person="person"
                    :size="30"
                  />
                  <people-name class="flexrow-item" :person="person" />
                </td>
                <td
                  class="numeric-cell"
                  :class="column.class"
                  :data-label="column.label"
                  :key="column.key"
                  v-for="column in personColumns"
                >
                  {{ person.alltasks[column.key] }}
                </td>
              </tr>
              <tr class="datatable-row task-line remaining-row">
                <td class="person flexrow card-head">
                  <corner-down-right-icon class="ml05 mr05" :size="12" />
                  {{ $t('main.remaining') }}
                </td>
                <td
                  class="numeric-cell"
                  :class="column.class"
                  :data-label="column.label"
                  :key="column.key"
                  v-for="column in personColumns"
                >
                  {{ person.remaining[column.key] }}
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
// Imports
import { CornerDownRightIcon } from '@lucide/vue'
import { firstBy } from 'thenby'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import {
  focusInput,
  onInputBlur,
  onInputMouseOut,
  onInputMouseOver,
  pauseEvent
} from '@/composables/dom'
import { getEntityMap } from '@/composables/entity'
import { useFormat } from '@/composables/format'
import { isSupervisorInDepartments } from '@/lib/descriptors'
import { durationToMinutes, minutesToDays, range } from '@/lib/time'
import { frameToSeconds } from '@/lib/video'

import EntityThumbnail from '@/components/widgets/EntityThumbnail.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'

// Composables
const { t } = useI18n()
const store = useStore()
const { formatDuration, organisation } = useFormat()

// Props / Emits
const props = defineProps({
  entityType: {
    type: String,
    default: 'Asset'
  },
  tasks: {
    type: Array,
    default: () => []
  }
})

const emit = defineEmits(['estimation-changed'])

// State
// The tasks the arrows and the Shift+click go on from, none before a click:
// a search, a task update, or a new assignee moves their rows.
const lastSelectedId = ref(null)
const rangeStartId = ref(null)
const selectionGrid = ref({})
// Imperative focus targets only, no reactivity needed
const estimationInputs = new Map()

// Computed
const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserProductionManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isCurrentUserProductionSupervisor = computed(
  () => store.getters.isCurrentUserProductionSupervisor
)
const personMap = computed(() => store.getters.personMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const user = computed(() => store.getters.user)

const isAssets = computed(() => props.entityType === 'Asset')
const isShots = computed(() => props.entityType === 'Shot')

const entityMap = computed(() => getEntityMap(props.entityType))

const tasksByPerson = computed(() =>
  [...props.tasks].sort(compareFirstAssignees)
)

const assignees = computed(() => {
  const allTasksStats = new Map()
  const remainingStats = new Map()
  const assigneeSet = new Set()
  props.tasks.forEach(task => {
    const entity = getEntity(task.entity_id)
    task.assignees.forEach(personId => {
      assigneeSet.add(personId)
      addTaskToStats(allTasksStats, personId, task, entity)
      const status = taskStatusMap.value.get(task.task_status_id)
      if (!status?.is_done && !status?.is_feedback_request) {
        addTaskToStats(remainingStats, personId, task, entity)
      }
    })
  })
  return [...assigneeSet]
    .map(personId => personMap.value.get(personId))
    .filter(Boolean)
    .sort(firstBy('name'))
    .map(person => ({
      ...person,
      alltasks: formatStats(allTasksStats.get(person.id)),
      remaining: formatStats(remainingStats.get(person.id))
    }))
})

// The columns of the people: a short title in the head of the table, the
// whole word on the cards of a phone.
const personColumns = computed(() => {
  const short = key => `${t(`tasks.fields.${key}`).substring(0, 3)}.`
  const quota = unit => `${t('tasks.fields.estimated_quota')} ${unit}`
  const column = (key, label, head = label, className = key) => ({
    class: className,
    head,
    key,
    label
  })
  return [
    column('count', t('tasks.fields.count')),
    column('frames', t('tasks.fields.frames')),
    column('seconds', t('tasks.fields.seconds'), short('seconds')),
    column('estimation', t('tasks.fields.estimation'), short('estimation')),
    column('quota', quota(short('seconds'))),
    column('quotaFrames', quota(short('frames')), undefined, 'quota'),
    column(
      'quotaCount',
      quota(`${t('tasks.fields.count')}.`),
      undefined,
      'quota'
    )
  ]
})

// Functions
const getEntity = entityId => entityMap.value.get(entityId)

const setEstimationInput = (taskId, el) => {
  if (el) {
    estimationInputs.set(taskId, el)
  } else {
    estimationInputs.delete(taskId)
  }
}

const compareFirstAssignees = (a, b) => {
  if (a.assignees.length > 0 && b.assignees.length > 0) {
    const personA = personMap.value.get(a.assignees[0])
    const personB = personMap.value.get(b.assignees[0])
    return (personA?.name || '').localeCompare(personB?.name || '')
  }
  // Equal, so the sort keeps their list order: putting each before the other
  // let the browser reverse them.
  if (a.assignees.length === 0 && b.assignees.length === 0) {
    return 0
  }
  return a.assignees.length > 0 ? -1 : 1
}

const getSeconds = task => {
  const shot = getEntity(task.entity_id)
  if (!shot) return ''
  return frameToSeconds(shot.nb_frames, currentProduction.value, shot)
}

// A negative number is ignored: the stored estimation comes back.
const estimationUpdated = (event, task) => {
  const value = event.target.value
  if (event.target.valueAsNumber < 0) {
    event.target.value = formatDuration(task.estimation, false)
  } else if (value) {
    saveEstimations(
      durationToMinutes(organisation.value, parseFloat(value)),
      task
    )
  }
}

// The rows a search hides stay selected: the estimation goes to the ones
// shown.
const saveEstimations = (estimation, task) => {
  const selection = tasksByPerson.value.filter(
    ({ id }) => selectionGrid.value[id]
  )
  if (selection.length > 1) {
    selection.forEach(({ id }) => {
      emit('estimation-changed', { taskId: id, estimation })
    })
  } else {
    emit('estimation-changed', { taskId: task.id, estimation })
  }
}

const onKeyDown = event => {
  if (event.key === 'Tab') {
    pauseEvent(event)
    if (event.shiftKey) {
      selectPrevious()
    } else {
      selectNext()
    }
  } else if (event.key === 'ArrowDown') {
    pauseEvent(event)
    selectNext(event.shiftKey)
  } else if (event.key === 'ArrowUp') {
    pauseEvent(event)
    selectPrevious(event.shiftKey)
  } else if (event.key === 'Enter') {
    // Kept from the cell, which cancels the key and selects its line: the
    // browser would not commit the typed estimation, and the line drawn
    // again would show the stored one.
    event.stopPropagation()
  }
}

const clearSelection = () => {
  selectionGrid.value = {}
}

const addToSelection = taskId => {
  selectionGrid.value[taskId] = true
}

const selectTask = (event, task, index) => {
  if (!(event.ctrlKey || event.metaKey)) clearSelection()
  if (event.shiftKey) {
    selectTaskRange(index)
  } else {
    selectSingleTask(index)
  }
  if (isInDepartment(task)) {
    focusInput(estimationInputs.get(tasksByPerson.value[index].id))
  }
}

// The first row stands for a task the rows leave out, or for no task.
const findRow = taskId => {
  const index = tasksByPerson.value.findIndex(({ id }) => id === taskId)
  return index >= 0 ? index : 0
}

const selectPrevious = shiftKey => {
  const lastRow = findRow(lastSelectedId.value)
  const index = lastRow - 1 < 0 ? tasksByPerson.value.length - 1 : lastRow - 1
  selectTask({ shiftKey }, tasksByPerson.value[index], index)
}

const selectNext = shiftKey => {
  const lastRow = findRow(lastSelectedId.value)
  const index = lastRow + 1 >= tasksByPerson.value.length ? 0 : lastRow + 1
  selectTask({ shiftKey }, tasksByPerson.value[index], index)
}

const selectSingleTask = index => {
  const taskId = tasksByPerson.value[index].id
  addToSelection(taskId)
  lastSelectedId.value = taskId
  rangeStartId.value = taskId
}

const selectTaskRange = index => {
  lastSelectedId.value = tasksByPerson.value[index].id
  const startRow = findRow(rangeStartId.value)
  const taskIndices =
    startRow > index ? range(index, startRow) : range(startRow, index)
  taskIndices.forEach(i => {
    addToSelection(tasksByPerson.value[i].id)
  })
}

const isInDepartment = task =>
  isCurrentUserProductionManager.value ||
  isSupervisorInDepartments(
    user.value,
    isCurrentUserProductionSupervisor.value,
    taskTypeMap.value.get(task.task_type_id)?.department_id
  )

const addTaskToStats = (statsMap, personId, task, entity) => {
  if (!statsMap.has(personId)) {
    statsMap.set(personId, { count: 0, estimation: 0, frames: 0, seconds: 0 })
  }
  const stats = statsMap.get(personId)
  stats.count += 1
  stats.estimation += task.estimation
  if (!isAssets.value) {
    const frames = entity?.nb_frames || 0
    stats.frames += frames
    stats.seconds += frameToSeconds(frames, currentProduction.value, entity)
  }
}

const formatStats = stats => {
  const { count = 0, estimation = 0, frames = 0, seconds = 0 } = stats || {}
  const estimationDays = minutesToDays(organisation.value, estimation)
  const quota = estimation > 0 ? seconds / estimationDays : 0
  const quotaCount = estimation > 0 ? count / estimationDays : 0
  const quotaFrames = estimation > 0 ? frames / estimationDays : 0

  return {
    count,
    estimation: formatDuration(estimation),
    frames,
    quota: quota.toFixed(2),
    quotaFrames: quotaFrames.toFixed(2),
    quotaCount: quotaCount.toFixed(2),
    seconds: seconds.toFixed(2)
  }
}
</script>

<style lang="scss" scoped>
th {
  padding: var(--space-1) 0;
}

td {
  padding: 0 var(--space-1);

  &.thumbnail {
    padding-top: var(--space-1);
  }

  &.assignees {
    padding-left: var(--space-1);
    padding-top: var(--space-1);
  }
}

.assignees {
  min-width: 200px;
  max-width: 200px;
  width: 200px;

  span {
    margin-top: var(--space-1);
    margin-bottom: var(--space-1);
  }
}

.thumbnail {
  vertical-align: middle;
  min-width: 64px;
  max-width: 64px;
  width: 64px;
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
  width: 100%;
  font-weight: 600;
}

.frames,
.estimation,
.seconds,
.count {
  min-width: 60px;
  width: 60px;
}

.estimation-helper {
  max-height: 100%;
}

.estimation-wrapper {
  flex: 1;
}

.columns {
  margin-top: var(--space-4);
}

.column {
  padding: 0 var(--space-4) var(--space-4) var(--space-4);
}

.task-list .numeric-cell,
.person-list .numeric-cell {
  padding-right: var(--space-1);
  text-align: right;

  input {
    text-align: right;
  }
}
.task-list .numeric-cell input.input {
  padding-right: var(--space-2);
}

.person-list {
  flex: 1;

  td {
    padding: var(--space-1);
  }
}

// Side by side, the tasks take the width of their columns first: the last
// one holds the fields to fill in, and half of the page hid it. The summary
// scrolls sideways in the room left. (two halves again once both fit: 7px is
// half of the gap between them)
@media screen and (min-width: 1280px) {
  .task-list {
    flex: 0 1 auto;
    min-width: calc(50% - 7px);
    width: min-content;
  }

  .person-list {
    min-width: 250px;
  }
}

// On a tablet the two sheets stack, the summary first, and scroll as a
// whole: side by side, the fields or the totals of the summary were out of
// sight.
@media screen and (min-width: 769px) and (max-width: 1279px) {
  .estimation-wrapper {
    overflow-y: auto;
  }

  .estimation-helper {
    display: flex;
    flex-direction: column;
    max-height: none;

    .column.datatable-wrapper {
      flex: none;
      overflow: visible;
    }

    .person-list {
      order: -1;
    }
  }
}

// On a phone the two sheets are one list of cards that scrolls as a whole:
// the people first, they are the summary of the tasks under them.
@media screen and (max-width: 768px) {
  .estimation-wrapper {
    overflow-y: auto;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }
  }

  .estimation-helper {
    display: flex;
    flex-direction: column;
    margin: 0;
    max-height: none;

    .column.datatable-wrapper {
      flex: none;
      overflow: visible;
      padding: 0;
    }

    .person-list {
      margin-bottom: var(--space-2);
      order: -1;
    }
  }
}

// (the query of the shared cards, landscape phones included)
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .datatable.datatable--cards {
    .datatable-body td.person.card-head {
      align-items: center;
      display: flex;
    }

    // what remains closes the card of its person
    .datatable-row.with-remaining {
      border-bottom: 0;
      border-radius: var(--radius-md) var(--radius-md) 0 0;
      margin-bottom: 0;
      padding-bottom: 0;
    }

    .datatable-row.remaining-row {
      border-radius: 0 0 var(--radius-md) var(--radius-md);
      border-top: 0;
      padding-top: 0;

      td.person.card-head {
        border-top: 1px solid var(--border);
        margin-top: var(--space-2);
        padding-bottom: var(--space-1);
      }
    }

    // the last assignee ends on the edge the values share
    td.assignees > .flexrow > .flexrow:last-child > :last-child {
      margin-right: 0;
    }

    // read-only: the estimation shows as a value, and a tap on its cell
    // does not open it
    td.estimation {
      pointer-events: none;
    }

    .estimation input.input {
      max-width: 6em;
      padding-right: 0;
    }
  }
}

input[type='number']::-webkit-outer-spin-button,
input[type='number']::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type='number'] {
  -moz-appearance: textfield;
}
</style>
