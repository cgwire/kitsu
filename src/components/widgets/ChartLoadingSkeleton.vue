<template>
  <div class="chart-loading-skeleton" aria-hidden="true">
    <span
      class="skeleton-block"
      :style="{ height: `${height}%`, '--row-index': index }"
      :key="index"
      v-for="(height, index) in BARS"
    />
  </div>
</template>

<script setup>
// The heights of the bars, in percent of the chart.
const BARS = [35, 55, 45, 70, 60, 85, 50, 65, 40, 75, 55, 30]
</script>

<style lang="scss" scoped>
.chart-loading-skeleton {
  align-items: flex-end;
  display: flex;
  gap: 2%;
  height: 100%;
  min-height: 160px;
  padding: var(--space-4);
}

.skeleton-block {
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  flex: 1;
  // a bar takes its height from the chart, whatever the height of a block
  min-height: 0;
}
</style>
