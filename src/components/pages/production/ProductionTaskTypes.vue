<template>
  <div class="production-task-types">
    <div>
      <p class="explanation mb1">
        {{ $t('task_types.production_description') }}
      </p>
      <route-section-tabs
        class="section-tabs"
        :active-tab="activeTab"
        :route="$route"
        :tabs="taskTypeTabs"
      />
      <div class="columns">
        <div class="column">
          <div
            class="flexrow mt1 mb1 add-task-type"
            v-if="remainingTaskTypesForEntity.length || isCurrentUserAdmin"
          >
            <template v-if="remainingTaskTypesForEntity.length">
              <combobox-task-type
                class="flexrow-item selector"
                :task-type-list="remainingTaskTypesForEntity"
                v-model="taskTypeId"
              />
              <button
                class="button flexrow-item"
                :disabled="loading.scheduleTimeDelete"
                @click="addSelectedTaskType"
              >
                {{ $t('main.add') }}
              </button>
            </template>
            <button
              class="button flexrow-item"
              @click="openCreation"
              v-if="isCurrentUserAdmin"
            >
              {{ $t('task_types.create') }}
            </button>
          </div>

          <p
            v-if="errors.delete || errors.scheduleTimeUpdate"
            class="error mt1 mb1"
          >
            {{ $t('productions.edit_error') }}
          </p>
          <empty-section
            :text="$t('settings.production.empty_list')"
            v-if="isEmpty(currentProduction.task_types)"
          />

          <div
            v-else
            :key="index"
            v-for="(taskListObject, index) in taskTypeGroups"
          >
            <table
              class="datatable list"
              v-if="
                taskListObject.list.length > 0 &&
                taskListObject.entity === activeTab
              "
            >
              <thead>
                <tr>
                  <th class="th-grab"></th>
                  <th>{{ $t('task_types.fields.name') }}</th>
                  <th>{{ $t('task_types.fields.short_name') }}</th>
                  <th class="th-bitrate">
                    <span class="th-bitrate-label">
                      {{ $t('productions.fields.hd_bitrate_short') }}
                      <info-question-mark
                        position="left"
                        :text="bitrateHelp.hd"
                      />
                    </span>
                  </th>
                  <th class="th-bitrate">
                    <span class="th-bitrate-label">
                      {{ $t('productions.fields.ld_bitrate_short') }}
                      <info-question-mark
                        position="left"
                        :text="bitrateHelp.ld"
                      />
                    </span>
                  </th>
                  <th class="th-task-statuses">
                    <span class="th-bitrate-label">
                      {{ $t('task_types.fields.task_statuses') }}
                      <info-question-mark
                        position="left"
                        :text="$t('task_types.task_statuses_help')"
                      />
                    </span>
                  </th>
                  <th></th>
                </tr>
              </thead>
              <!-- A held button must not arm a drag: a reload that shifted
                   the rows before the release made vuedraggable throw. -->
              <draggable
                class="datatable-body"
                filter="button"
                :item-key="item => item.taskType.id"
                :prevent-on-filter="false"
                tag="tbody"
                @choose="onRowHeld"
                @end="updatePriorities(taskListObject.list)"
                @start="onRowDragged"
                @unchoose="onRowReleased"
                v-model="taskListObject.list"
              >
                <template #item="{ element: taskTypeData }">
                  <production-task-type
                    class="task-type"
                    :task-type="taskTypeData.taskType"
                    :schedule-item="taskTypeData.scheduleItem"
                    :task-statuses="productionTaskStatuses"
                    @bitrates-changed="onBitratesChanged"
                    @remove="removeTaskType"
                    @task-statuses-changed="onTaskStatusesChanged"
                  />
                </template>
              </draggable>
            </table>
            <p
              class="empty-text"
              v-if="
                taskListObject.list.length === 0 &&
                taskListObject.entity === activeTab
              "
            >
              {{ $t('task_types.no_task_types') }}
            </p>
          </div>
        </div>
        <div class="column">
          <setting-importer
            :items="remainingTaskTypesForEntity"
            :loading-import="loading.import"
            @import-from-production="importTaskTypesFromProduction"
            @import-item="addTaskType"
          >
            <template #item-line="{ item }">
              <task-type-name :task-type="item" />
            </template>
          </setting-importer>
        </div>
      </div>
    </div>

    <edit-task-type-modal
      :active="creation.isOpen"
      :for-entity="forEntity"
      is-entity-fixed
      :is-error="creation.isError"
      :is-loading="creation.isLoading"
      @cancel="creation.isOpen = false"
      @confirm="confirmCreation"
      v-if="isCurrentUserAdmin"
    />

    <remove-task-type-modal
      active
      :is-error="taskTypeRemoval.isError"
      :is-loading="taskTypeRemoval.isLoading"
      :nb-tasks="taskTypeRemoval.nbTasks"
      :task-type="taskTypeRemoval.taskType"
      @cancel="cancelTaskTypeRemoval"
      @confirm="confirmTaskTypeRemoval"
      v-if="taskTypeRemoval.taskType"
    />
  </div>
</template>

<script setup>
import moment from 'moment'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import draggable from 'vuedraggable'
import { useStore } from 'vuex'

import { useDraggableRebuild } from '@/composables/draggableRebuild'
import { useTaskTypeCreation } from '@/composables/taskTypeCreation'
import { logRequestFailure } from '@/lib/errors'
import func from '@/lib/func'
import { getNextTaskTypePriority } from '@/lib/productions'
import { sortByName, sortTaskTypes } from '@/lib/sorting'
import stringHelpers from '@/lib/string'
import { formatFullDate } from '@/lib/time'

import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import RemoveTaskTypeModal from '@/components/modals/RemoveTaskTypeModal.vue'
import ProductionTaskType from '@/components/pages/production/ProductionTaskType.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import InfoQuestionMark from '@/components/widgets/InfoQuestionMark.vue'
import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import SettingImporter from '@/components/widgets/SettingImporter.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

// State
// --------------------------------------------------------------------------
const activeTab = ref('assets')
const assetTaskTypes = ref({ list: [] })
const editTaskTypes = ref({ list: [] })
const episodeTaskTypes = ref({ list: [] })
const sequenceTaskTypes = ref({ list: [] })
const shotTaskTypes = ref({ list: [] })
const taskTypeId = ref('')
let isAddingTaskType = false
const loading = reactive({
  import: false,
  scheduleTimeDelete: false
})
// A removed task type keeps its tasks, hidden from the lists and the
// schedule: when some remain, the modal lets the user delete them first.
const taskTypeRemoval = reactive({
  isError: false,
  isLoading: false,
  nbTasks: 0,
  production: null,
  scheduleItem: null,
  taskType: null
})
const errors = reactive({
  scheduleTimeUpdate: false,
  delete: false
})

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const currentScheduleItems = computed(() => store.getters.currentScheduleItems)
const getProductionTaskTypes = computed(
  () => store.getters.getProductionTaskTypes
)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const productionAssetTaskTypes = computed(
  () => store.getters.productionAssetTaskTypes
)
const productionShotTaskTypes = computed(
  () => store.getters.productionShotTaskTypes
)
const productionEditTaskTypes = computed(
  () => store.getters.productionEditTaskTypes
)
const productionSequenceTaskTypes = computed(
  () => store.getters.productionSequenceTaskTypes
)
const productionEpisodeTaskTypes = computed(
  () => store.getters.productionEpisodeTaskTypes
)
const productionTaskStatuses = computed(
  () => store.getters.productionTaskStatuses
)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const taskTypes = computed(() => store.getters.taskTypes)
const isTVShow = computed(() => store.getters.isTVShow)
const bitrateDefaults = computed(() => store.getters.movieBitrateDefaults)

const groupByType = {
  Asset: { ref: assetTaskTypes, getter: productionAssetTaskTypes },
  Shot: { ref: shotTaskTypes, getter: productionShotTaskTypes },
  Sequence: { ref: sequenceTaskTypes, getter: productionSequenceTaskTypes },
  Episode: { ref: episodeTaskTypes, getter: productionEpisodeTaskTypes },
  Edit: { ref: editTaskTypes, getter: productionEditTaskTypes }
}

// The low definition bitrate of a row stays within its high definition one.
const bitrateHelp = computed(() => {
  const help = maximum =>
    [
      t('productions.video.task_type_bitrates'),
      maximum,
      t('productions.video.next_uploads_only')
    ].join('\n\n')
  return {
    hd: help(
      t('productions.video.bitrate_max', {
        value: bitrateDefaults.value.hd_bitrate_compression
      })
    ),
    ld: help(t('productions.video.task_type_ld_bitrate_max'))
  }
})

const remainingTaskTypes = computed(() =>
  sortByName(
    taskTypes.value.filter(
      tt => !currentProduction.value.task_types.includes(tt.id)
    )
  )
)

const remainingTaskTypesForEntity = computed(() =>
  sortByName(
    remainingTaskTypes.value.filter(
      tt => `${tt.for_entity.toLowerCase()}s` === activeTab.value
    )
  )
)

const forEntity = computed(() =>
  stringHelpers.capitalize(activeTab.value.slice(0, -1))
)

const isAssetsOnly = computed(
  () => currentProduction.value.production_type === 'assets'
)

const isShotsOnly = computed(
  () => currentProduction.value.production_type === 'shots'
)

const visibleEntities = computed(() =>
  [
    !isShotsOnly.value && 'assets',
    !isAssetsOnly.value && 'shots',
    !isAssetsOnly.value && 'sequences',
    isTVShow.value && 'episodes',
    !isAssetsOnly.value && 'edits'
  ].filter(Boolean)
)

const taskTypeGroups = computed(() =>
  Object.values(groupByType)
    .map(({ ref: stateRef }) => stateRef.value)
    .filter(group => visibleEntities.value.includes(group.entity))
)

const taskTypeTabs = computed(() =>
  visibleEntities.value.map(entity => ({
    label: t(`${entity}.title`),
    name: entity
  }))
)

// Functions
// --------------------------------------------------------------------------
const isEmpty = list => !list || list.length === 0

// The loaded items also hold the entity bars of each task type: keep the
// task type bar, the one attached to no entity. Until the bars of a production
// load, they are the ones of the production left.
const getScheduleItemForTaskType = taskType =>
  currentScheduleItems.value.find(
    scheduleItem =>
      scheduleItem.project_id === currentProduction.value.id &&
      scheduleItem.task_type_id === taskType.id &&
      !scheduleItem.object_id
  ) || {
    start_date: formatFullDate(moment()),
    end_date: formatFullDate(moment())
  }

const buildDisplayedTaskTypes = () => {
  Object.entries(groupByType).forEach(([type, { ref: stateRef, getter }]) => {
    stateRef.value = {
      entity: `${type.toLowerCase()}s`,
      list: sortTaskTypes([...getter.value], currentProduction.value).map(
        taskType => ({
          taskType,
          scheduleItem: getScheduleItemForTaskType(taskType)
        })
      )
    }
  })
}

const {
  rebuild: resetDisplayedTaskTypes,
  onRowHeld,
  onRowDragged,
  onRowReleased
} = useDraggableRebuild(buildDisplayedTaskTypes)

// The top bar can open another production before Zou answers.
const addTaskType = async (taskType, production = currentProduction.value) => {
  const id = taskType?.id || taskTypeId.value
  const taskTypeToAdd = taskTypeMap.value.get(id)
  if (!taskTypeToAdd) return
  await store.dispatch('addTaskTypeToProduction', {
    production,
    taskTypeId: id,
    priority: getNextTaskTypePriority(
      taskTypeToAdd.for_entity,
      production,
      taskTypeMap.value
    )
  })
  try {
    await store.dispatch('createScheduleItem', {
      startDate: moment(),
      endDate: moment(),
      project_id: production.id,
      task_type_id: id
    })
  } catch (err) {
    console.error(err)
  }
  resetDisplayedTaskTypes()
}

const { confirmCreation, creation, openCreation } = useTaskTypeCreation(
  async (taskType, production) => {
    errors.delete = false
    try {
      await addTaskType(taskType, production)
    } catch (err) {
      console.error(err)
      errors.delete = true
    }
  }
)

// The store adds the task type before Zou answers, and the next one is then
// selected: a second click would add it too. Disabling the button would drop
// the keyboard focus.
const addSelectedTaskType = async () => {
  if (isAddingTaskType) return
  isAddingTaskType = true
  try {
    await addTaskType()
  } finally {
    isAddingTaskType = false
  }
}

const applyTaskTypeRemoval = async ({ production, scheduleItem, taskType }) => {
  errors.delete = false
  try {
    await store.dispatch('removeTaskTypeFromProduction', {
      production,
      taskTypeId: taskType.id
    })
    // A task type without a bar of its own gets a placeholder with no id.
    if (scheduleItem?.id) {
      loading.scheduleTimeDelete = true
      await store.dispatch('deleteScheduleItem', scheduleItem)
      loading.scheduleTimeDelete = false
    }
  } catch {
    errors.delete = true
    loading.scheduleTimeDelete = false
    return
  }
  await nextTick()
  resetDisplayedTaskTypes()
}

const removeTaskType = async ({ taskType, scheduleItem }) => {
  errors.delete = false
  const production = currentProduction.value
  let nbTasks
  try {
    nbTasks = await store.dispatch('countTasks', {
      project_id: production.id,
      task_type_id: taskType.id
    })
  } catch (err) {
    console.error(err)
    errors.delete = true
    return
  }
  if (nbTasks > 0) {
    if (currentProduction.value?.id === production.id) {
      Object.assign(taskTypeRemoval, {
        isError: false,
        nbTasks,
        production,
        scheduleItem,
        taskType
      })
    }
  } else {
    await applyTaskTypeRemoval({ production, scheduleItem, taskType })
  }
}

const confirmTaskTypeRemoval = async isDeletingTasks => {
  const { production, scheduleItem, taskType } = taskTypeRemoval
  taskTypeRemoval.isError = false
  taskTypeRemoval.isLoading = true
  try {
    if (isDeletingTasks) {
      await store.dispatch('deleteAllTasks', {
        projectId: production.id,
        taskTypeId: taskType.id
      })
    }
  } catch (err) {
    console.error(err)
    taskTypeRemoval.isError = true
    return
  } finally {
    taskTypeRemoval.isLoading = false
  }
  taskTypeRemoval.taskType = null
  await applyTaskTypeRemoval({ production, scheduleItem, taskType })
}

// A deletion of the tasks cannot be stopped once sent: the modal stays open
// until it ends.
const cancelTaskTypeRemoval = () => {
  if (!taskTypeRemoval.isLoading) taskTypeRemoval.taskType = null
}

const onBitratesChanged = async ({ taskType, ...bitrates }) => {
  errors.scheduleTimeUpdate = false
  try {
    await store.dispatch('addTaskTypeToProduction', {
      production: currentProduction.value,
      taskTypeId: taskType.id,
      ...bitrates
    })
  } catch (err) {
    console.error(err)
    errors.scheduleTimeUpdate = true
  }
}

const onTaskStatusesChanged = async ({ taskType, taskStatusIds }) => {
  errors.scheduleTimeUpdate = false
  try {
    await store.dispatch('setTaskTypeTaskStatuses', {
      taskTypeId: taskType.id,
      taskStatusIds
    })
  } catch (err) {
    console.error(err)
    errors.scheduleTimeUpdate = true
  }
}

// The saves of a list never cross on the server, and each drop reloads the
// context once every order of its list is saved. A list holds the task types
// of an entity in a production.
const priorityQueues = new Map()

const savePriorities = order => {
  const listKey = `${order.projectId}-${activeTab.value}`
  if (!priorityQueues.has(listKey)) {
    priorityQueues.set(
      listKey,
      func.queueLatest(value => store.dispatch('reorderTaskTypeLinks', value))
    )
  }
  return priorityQueues.get(listKey)(order)
}

const updatePriorities = async items => {
  try {
    // An order can wait for a save past a switch to another production.
    await savePriorities({
      projectId: currentProduction.value.id,
      taskTypeIds: items.map(item => item.taskType.id)
    })
    setTimeout(() => {
      store.commit('SORT_VALIDATION_COLUMNS', taskTypeMap.value)
    }, 100)
    await store.dispatch('loadContext')
  } catch (err) {
    // After a drop, the lists wait for a reload, which a failure needs too:
    // Zou may hold an order saved after the failed one.
    await store.dispatch('loadContext').catch(logRequestFailure)
    resetDisplayedTaskTypes()
    throw err
  }
}

const importTaskTypesFromProduction = async productionId => {
  loading.import = true
  errors.delete = false
  const production = currentProduction.value
  const imported = getProductionTaskTypes
    .value(productionId)
    .filter(tt => `${tt.for_entity.toLowerCase()}s` === activeTab.value)
  // The imported list replaces the task types of the active tab only: the
  // other tabs' task types are sent along so the replace keeps them.
  const kept = production.task_types.filter(id => {
    const taskType = taskTypeMap.value.get(id)
    return (
      taskType && `${taskType.for_entity.toLowerCase()}s` !== activeTab.value
    )
  })
  try {
    await store.dispatch('addSettingsToProduction', {
      production,
      taskTypes: kept
        .map(id => ({ taskTypeId: id }))
        .concat(
          imported.map((taskType, index) => ({
            taskTypeId: taskType.id,
            priority: index + 1
          }))
        ),
      replaceTaskTypes: true
    })
    // The task-types route creates missing items and leaves out stale ones,
    // which Zou keeps: one reload replaces per-task-type calls. The bars of
    // the whole production load last, stale ones included, so that a task
    // type added back finds its bar instead of asking Zou for another one.
    await store.dispatch('loadScheduleItems', production)
    await store.dispatch('loadAllScheduleItems', currentProduction.value)
  } catch (err) {
    console.error(err)
    errors.delete = true
  }
  resetDisplayedTaskTypes()
  loading.import = false
}

// Watchers
// --------------------------------------------------------------------------
watch(
  currentProduction,
  (production, previous) => {
    const loading = store.dispatch('loadAllScheduleItems', production)
    resetDisplayedTaskTypes()
    if (production?.id !== previous?.id) loading.then(resetDisplayedTaskTypes)
  },
  { deep: true }
)

// The removal modal counts the tasks of the production left.
watch(() => currentProduction.value?.id, cancelTaskTypeRemoval)

// The top bar switches the production under the mounted tab, and keeps the
// section of the URL, which another type of production may lack.
watch(
  [() => route.query.section, visibleEntities],
  ([section, entities]) => {
    activeTab.value = [section, activeTab.value, entities[0]].find(entity =>
      entities.includes(entity)
    )
  },
  { immediate: true }
)

// The production or the section may change, and an addition selects the next.
watch(
  remainingTaskTypesForEntity,
  remaining => {
    if (!remaining.some(({ id }) => id === taskTypeId.value)) {
      taskTypeId.value = remaining[0]?.id || null
    }
  },
  { immediate: true }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  resetDisplayedTaskTypes()
  if (currentProduction.value) {
    store.dispatch('loadAllScheduleItems', currentProduction.value).then(() => {
      resetDisplayedTaskTypes()
    })
  }
})
</script>

<style lang="scss" scoped>
.column {
  flex-basis: 400px;
  flex-grow: 0;
  overflow-y: initial;

  // The importer keeps its width: shrunk by the wide list, it got narrow
  // as soon as the import from production field was hidden
  &:last-child {
    flex: 0 0 360px;
    padding: var(--space-4);
  }
}

.datatable th {
  color: var(--text);
  padding-bottom: 5px;
  padding-left: 10px;
  padding-top: var(--space-4);
}

.th-grab {
  width: 30px;
}

.th-bitrate {
  min-width: 120px;
  white-space: nowrap;
}

.th-task-statuses {
  white-space: nowrap;
}

.th-bitrate-label {
  align-items: center;
  display: flex;
  gap: var(--space-1);
}

table {
  margin-bottom: var(--space-5);
}

.field {
  margin-bottom: 0;
}

.task-type {
  cursor: grab;
}

.task-type[draggable='true'] {
  cursor: grabbing;
}
</style>
