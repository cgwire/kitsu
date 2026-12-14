<template>
  <div class="stats-bar" v-if="segments.length > 0">
    <div class="bar" role="img" :aria-label="summary">
      <span
        class="segment"
        :class="{ empty: segment.isEmpty }"
        :key="index"
        :style="{
          flexGrow: segment.value,
          backgroundColor: segment.isEmpty ? null : segment.color
        }"
        :title="segment.title"
        v-for="(segment, index) in segments"
      ></span>
    </div>
    <span class="done-share" v-if="!compact">
      <span class="done-value">{{ donePercent }}%</span>
      {{ $t('statistics.validated') }}
    </span>
  </div>
</template>

<script setup>
/**
 * Status split of a statistics cell as a 100% stacked bar, with the share of
 * done statuses written under it as the validated share.
 * Data format: [['name', value, 'color', isDone], ...]
 */
// Imports
// --------------------------------------------------------------------------
import { computed } from 'vue'

import { DEFAULT_STATUS_COLOR, getDoneRatio, roundPercent } from '@/lib/stats'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  // the bar alone, where a column is all the room there is
  compact: { type: Boolean, default: false },
  data: { type: Array, default: () => [] }
})

// Computed
// --------------------------------------------------------------------------
const total = computed(() =>
  props.data.reduce((sum, row) => sum + (row[1] || 0), 0)
)

// The grey of the default status: what has not started is drawn as the
// empty track.
const isEmpty = color =>
  `${color}`.toLowerCase() === DEFAULT_STATUS_COLOR.toLowerCase()

const getRank = row => (row[3] ? 0 : isEmpty(row[2]) ? 2 : 1)

const segments = computed(() =>
  props.data
    .filter(row => row[1] > 0)
    .sort((a, b) => getRank(a) - getRank(b))
    .map(([name, value, color]) => ({
      value,
      color,
      isEmpty: isEmpty(color),
      title: `${name}: ${value} (${roundPercent(value / total.value)}%)`
    }))
)

const summary = computed(() =>
  segments.value.map(segment => segment.title).join(', ')
)

const donePercent = computed(() => roundPercent(getDoneRatio(props.data)))
</script>

<style lang="scss" scoped>
// The share takes a line of its own: the bar spans the whole cell.
.stats-bar {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.bar {
  display: flex;
  height: 6px;
  border-radius: var(--radius-xs);
  overflow: hidden;
}

.segment {
  flex-basis: 0;
  min-width: 2px;

  // The track is this segment and not a background of the bar: on a scaled
  // display, the two layers would not round to the same pixels.
  &.empty {
    background: rgba(128, 128, 128, 0.25);
  }
}

.done-share {
  color: var(--text);
  font-size: var(--font-size-2xs);
  text-align: right;
}

// Right-aligned shares line up from row to row.
.done-value {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
</style>
