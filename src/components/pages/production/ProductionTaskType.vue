<template>
  <tr class="datatable-row" :key="taskType.id">
    <td class="grab">
      <grip-vertical-icon class="grab" />
    </td>
    <task-type-cell :task-type="taskType" />
    <td class="short-name">
      {{ taskType.short_name }}
    </td>
    <td class="bitrate" v-for="key in BITRATE_KEYS" :key="key">
      <input
        class="input"
        type="number"
        min="1"
        :max="bitrateCeiling(key)"
        :placeholder="inheritedBitrate(key)"
        :title="$t(`productions.fields.${key}`)"
        :value="link[key] ?? ''"
        @change="onBitrateChange(key, $event.target)"
      />
    </td>
    <td class="task-statuses">
      <combobox-status-multiple
        :aria-label="$t('task_types.fields.task_statuses')"
        :model-value="link.task_status_ids || []"
        :task-status-list="taskStatuses"
        teleported
        @update:model-value="
          $emit('task-statuses-changed', {
            taskType,
            taskStatusIds: $event
          })
        "
      />
    </td>
    <td class="remove">
      <button
        class="button"
        @click="$emit('remove', { scheduleItem, taskType })"
      >
        {{ $t('main.remove') }}
      </button>
    </td>
  </tr>
</template>

<script setup>
import { GripVerticalIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useStore } from 'vuex'

import { clampBitrates } from '@/lib/productions'

import TaskTypeCell from '@/components/cells/TaskTypeCell.vue'
import ComboboxStatusMultiple from '@/components/widgets/ComboboxStatusMultiple.vue'

const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  taskType: { required: true, type: Object },
  taskStatuses: { type: Array, default: () => [] },
  scheduleItem: { required: true, type: Object }
})

const emit = defineEmits([
  'bitrates-changed',
  'remove',
  'task-statuses-changed'
])

// State
// --------------------------------------------------------------------------
const BITRATE_KEYS = ['hd_bitrate_compression', 'ld_bitrate_compression']

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const bitrateDefaults = computed(() => store.getters.movieBitrateDefaults)
const link = computed(
  () => currentProduction.value.task_type_links?.[props.taskType.id] || {}
)

// Functions
// --------------------------------------------------------------------------
const bitrateCeiling = key =>
  key === 'hd_bitrate_compression'
    ? bitrateDefaults.value.hd_bitrate_compression
    : link.value.hd_bitrate_compression ||
      currentProduction.value.hd_bitrate_compression ||
      bitrateDefaults.value.hd_bitrate_compression

// The bitrate the task type gets while its own is empty: Zou encodes the low
// definition version within the high definition bitrate.
const inheritedBitrate = key =>
  Math.min(
    currentProduction.value[key] || bitrateDefaults.value[key],
    bitrateCeiling(key)
  )

const onBitrateChange = (key, input) => {
  const bitrates = clampBitrates(
    { ...link.value, [key]: input.value },
    {
      inheritedHd: currentProduction.value.hd_bitrate_compression,
      max: bitrateDefaults.value.hd_bitrate_compression
    }
  )
  // A change event skips the checks of the browser: show what is saved.
  input.value = bitrates[key] ?? ''
  emit('bitrates-changed', { taskType: props.taskType, ...bitrates })
}
</script>

<style lang="scss" scoped>
.bitrate {
  min-width: 120px;
  width: 120px;

  input {
    width: 100px;
  }
}

.grab {
  cursor: grab;
  margin: 0;
  width: 30px;
  color: $grey;
  margin-top: var(--space-1);
}
</style>
