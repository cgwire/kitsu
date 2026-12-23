<template>
  <div class="task-type-settings">
    <div class="section-tabs tabs">
      <ul>
        <li
          v-for="tab in entityTabs"
          :key="tab.name"
          :class="{ 'is-active': entityTab === tab.name }"
        >
          <a
            role="button"
            tabindex="0"
            @click="entityTab = tab.name"
            @keydown.enter.prevent="entityTab = tab.name"
            @keydown.space.prevent="entityTab = tab.name"
            >{{ tab.label }}</a
          >
        </li>
      </ul>
    </div>

    <div class="columns">
      <div class="column">
        <empty-section
          :text="$t('settings.production.empty_list')"
          v-if="taskTypesForEntity.length === 0"
        />
        <table class="datatable list" v-else>
          <thead>
            <tr>
              <th class="th-grab"></th>
              <th>{{ $t('task_types.fields.name') }}</th>
              <th class="th-bitrate">
                <span class="th-bitrate-label">
                  {{ $t('productions.fields.hd_bitrate_short') }}
                  <info-question-mark position="left" :text="bitrateHelp.hd" />
                </span>
              </th>
              <th class="th-bitrate">
                <span class="th-bitrate-label">
                  {{ $t('productions.fields.ld_bitrate_short') }}
                  <info-question-mark position="left" :text="bitrateHelp.ld" />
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
          <!-- A held button must not arm a drag: a reload that shifted the
               rows before the release made vuedraggable throw on the move. -->
          <draggable
            class="datatable-body"
            filter="button"
            item-key="id"
            :prevent-on-filter="false"
            tag="tbody"
            v-model="draggableList"
            @choose="onRowHeld"
            @end="onReorder"
            @start="onRowDragged"
            @unchoose="onRowReleased"
          >
            <template #item="{ element: taskType }">
              <tr class="datatable-row task-type">
                <td class="grab">
                  <grip-vertical-icon />
                </td>
                <task-type-cell :task-type="taskType" />
                <td class="bitrate" v-for="key in BITRATE_KEYS" :key="key">
                  <input
                    class="input"
                    type="number"
                    min="1"
                    :max="bitrateCeiling(taskType, key)"
                    :placeholder="inheritedBitrate(taskType, key)"
                    :title="$t(`productions.fields.${key}`)"
                    :value="taskType[key] ?? ''"
                    @change="onBitrateChange(taskType, key, $event.target)"
                  />
                </td>
                <td class="task-statuses">
                  <combobox-status-multiple
                    :aria-label="$t('task_types.fields.task_statuses')"
                    :model-value="taskType.task_status_ids || []"
                    :task-status-list="taskStatuses"
                    teleported
                    @update:model-value="
                      $emit('task-statuses-changed', {
                        taskTypeId: taskType.id,
                        taskStatusIds: $event
                      })
                    "
                  />
                </td>
                <td class="remove">
                  <button class="button" @click="$emit('remove', taskType.id)">
                    {{ $t('main.remove') }}
                  </button>
                </td>
              </tr>
            </template>
          </draggable>
        </table>
      </div>
      <div class="column">
        <setting-importer
          :items="remainingTaskTypesForEntity"
          :loading-import="loadingImport"
          @import-item="onImportItem"
          @import-from-production="onImportFromProduction"
        >
          <template #item-line="{ item }">
            <task-type-name :task-type="item" />
          </template>
        </setting-importer>
      </div>
    </div>
  </div>
</template>

<script setup>
import { GripVerticalIcon } from '@lucide/vue'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import draggable from 'vuedraggable'
import { useStore } from 'vuex'

import { useDraggableRebuild } from '@/composables/draggableRebuild'
import { clampBitrates } from '@/lib/productions'
import { sortByName } from '@/lib/sorting'

import TaskTypeCell from '@/components/cells/TaskTypeCell.vue'
import ComboboxStatusMultiple from '@/components/widgets/ComboboxStatusMultiple.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import InfoQuestionMark from '@/components/widgets/InfoQuestionMark.vue'
import SettingImporter from '@/components/widgets/SettingImporter.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  taskTypes: { type: Array, default: () => [] },
  allTaskTypes: { type: Array, default: () => [] },
  taskStatuses: { type: Array, default: () => [] },
  // Bitrates shown as placeholders when a task type inherits them.
  defaultBitrates: { type: Object, default: () => ({}) }
})

const emit = defineEmits([
  'add',
  'bitrates-changed',
  'import-items',
  'remove',
  'reorder',
  'task-statuses-changed'
])

// State
// --------------------------------------------------------------------------
const VALID_SECTIONS = ['assets', 'shots', 'sequences', 'episodes', 'edits']
const BITRATE_KEYS = ['hd_bitrate_compression', 'ld_bitrate_compression']

const entityTab = ref(
  VALID_SECTIONS.includes(route.query.section) ? route.query.section : 'assets'
)
const draggableList = ref([])
const loadingImport = ref(false)

// Computed
// --------------------------------------------------------------------------
const entityTabs = computed(() => [
  { label: t('assets.title'), name: 'assets' },
  { label: t('shots.title'), name: 'shots' },
  { label: t('sequences.title'), name: 'sequences' },
  { label: t('episodes.title'), name: 'episodes' },
  { label: t('edits.title'), name: 'edits' }
])

const linkedIds = computed(() => new Set(props.taskTypes.map(tt => tt.id)))
const bitrateDefaults = computed(() => store.getters.movieBitrateDefaults)

// The low definition bitrate of a row stays within its high definition one.
const bitrateHelp = computed(() => {
  const help = maximum =>
    `${t('productions.video.task_type_bitrates')}\n\n${maximum}`
  return {
    hd: help(
      t('productions.video.bitrate_max', {
        value: bitrateDefaults.value.hd_bitrate_compression
      })
    ),
    ld: help(t('productions.video.task_type_ld_bitrate_max'))
  }
})

const taskTypesForEntity = computed(() =>
  props.taskTypes.filter(tt => sectionOf(tt) === entityTab.value)
)

const remainingTaskTypesForEntity = computed(() =>
  sortByName(
    props.allTaskTypes.filter(
      tt => !linkedIds.value.has(tt.id) && sectionOf(tt) === entityTab.value
    )
  )
)

// Functions
// --------------------------------------------------------------------------
// The tabs are named after the plural of the entity the task types are for
const sectionOf = taskType => `${(taskType.for_entity || '').toLowerCase()}s`

const {
  rebuild: resetDraggableList,
  onRowHeld,
  onRowDragged,
  onRowReleased
} = useDraggableRebuild(() => {
  draggableList.value = [...taskTypesForEntity.value]
})

const onImportItem = item => emit('add', item?.id || item)

const onImportFromProduction = productionId => {
  const sourceProduction = store.getters.productionMap?.get(productionId)
  if (!sourceProduction) return
  const toAdd = (sourceProduction.task_types || []).filter(id => {
    const taskType = props.allTaskTypes.find(tt => tt.id === id)
    return (
      taskType &&
      !linkedIds.value.has(id) &&
      sectionOf(taskType) === entityTab.value
    )
  })
  if (toAdd.length === 0) return
  loadingImport.value = true
  emit('import-items', {
    ids: toAdd,
    done: () => {
      loadingImport.value = false
    }
  })
}

const bitrateCeiling = (taskType, key) =>
  key === 'hd_bitrate_compression'
    ? bitrateDefaults.value.hd_bitrate_compression
    : taskType.hd_bitrate_compression ||
      props.defaultBitrates.hd_bitrate_compression ||
      bitrateDefaults.value.hd_bitrate_compression

// The bitrate a task type gets while its own is empty: Zou encodes the low
// definition version within the high definition bitrate.
const inheritedBitrate = (taskType, key) =>
  Math.min(
    props.defaultBitrates[key] || bitrateDefaults.value[key],
    bitrateCeiling(taskType, key)
  )

const onBitrateChange = (taskType, key, input) => {
  const bitrates = clampBitrates(
    { ...taskType, [key]: input.value },
    {
      inheritedHd: props.defaultBitrates.hd_bitrate_compression,
      max: bitrateDefaults.value.hd_bitrate_compression
    }
  )
  // A change event skips the checks of the browser: show what is saved.
  input.value = bitrates[key] ?? ''
  emit('bitrates-changed', { taskTypeId: taskType.id, ...bitrates })
}

// The list held during the drag may still show a task type removed
// meanwhile, and Zou links again a task type a template reorder names.
const onReorder = () => {
  emit(
    'reorder',
    draggableList.value
      .filter(tt => linkedIds.value.has(tt.id))
      .map((tt, index) => ({
        taskTypeId: tt.id,
        priority: index + 1
      }))
  )
}

// Watchers
// --------------------------------------------------------------------------
watch(entityTab, section => {
  // eslint-disable-next-line no-unused-vars
  const { search, ...rest } = route.query
  router.replace({ query: { ...rest, section } })
})

watch(taskTypesForEntity, resetDraggableList, { immediate: true })
</script>

<style lang="scss" scoped>
.section-tabs {
  margin-bottom: var(--space-2);
}

.section-tabs ul {
  margin-left: 0;
  margin-right: 0;
}

.section-tabs li + li {
  margin: 0;
}

.columns {
  margin-top: var(--space-2);
  justify-content: flex-start;
  gap: var(--space-4);
}

.column {
  overflow-y: initial;
  flex: 0 0 auto;
  max-width: 600px;

  // Sized on its content, the importer was a narrow strip
  & + .column {
    flex: 0 0 360px;
    width: 360px;
  }
}

.list {
  width: 600px;
  min-width: 600px;
  max-width: 600px;

  .name {
    width: 100%;
  }
}

.bitrate {
  min-width: 120px;
  width: 120px;

  input {
    appearance: textfield;
    width: 100px;

    &::-webkit-inner-spin-button,
    &::-webkit-outer-spin-button {
      appearance: none;
      margin: 0;
    }
  }
}

.box {
  max-width: 600px;
}

.datatable th {
  color: var(--text);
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

.task-type {
  cursor: grab;
}

.task-type[draggable='true'] {
  cursor: grabbing;
}

.grab {
  cursor: grab;
  padding-top: var(--space-4);
  width: 30px;
  color: $grey;
}
</style>
