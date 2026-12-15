<template>
  <div class="schedule-loading-skeleton skeleton-fade" aria-hidden="true">
    <div
      class="skeleton-row skeleton-enter"
      :style="{ '--row-index': i - 1 }"
      :key="`skeleton-row-${i}`"
      v-for="i in rows"
    >
      <span class="skeleton-block name" v-if="withName" />
      <span class="skeleton-track">
        <span class="skeleton-block" :style="barStyle(i)" />
      </span>
    </div>
  </div>
</template>

<script setup>
// Start and length of the bar of a row, in percent of the timeline.
const BARS = [
  [4, 38],
  [22, 30],
  [10, 55],
  [46, 28],
  [30, 42],
  [16, 24]
]

defineProps({
  rows: { type: Number, default: 6 },
  // the names are in their own column on the left of some timelines
  withName: { type: Boolean, default: true }
})

const barStyle = row => {
  const [start, length] = BARS[(row - 1) % BARS.length]
  return { marginLeft: `${start}%`, width: `${length}%` }
}
</script>

<style lang="scss" scoped>
.skeleton-row {
  align-items: center;
  border-bottom: 1px solid rgba(var(--border-rgb), 0.4);
  display: flex;
  gap: var(--space-4);
  height: 40px;
  padding: 0 var(--space-4);
}

.name {
  width: 160px;
}

.skeleton-track {
  flex: 1;
  min-width: 0;

  .skeleton-block {
    border-radius: var(--radius-sm);
    height: 20px;
  }
}
</style>
