<template>
  <div class="list-loading-skeleton">
    <div
      class="skeleton-row"
      :style="{
        '--row-index': i - 1,
        '--peak-opacity': peakOpacity(i)
      }"
      :key="`skeleton-row-${i}`"
      v-for="i in rows"
    >
      <span class="skeleton-block thumbnail" v-if="withThumbnail" />
      <span class="skeleton-block name" />
      <span
        class="skeleton-block cell"
        :class="{ big: bigCells }"
        :key="`c-${i}-${j}`"
        v-for="j in cells"
      />
      <span class="skeleton-block actions" v-if="withActions" />
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  rows: { type: Number, default: 8 },
  cells: { type: Number, default: 6 },
  withThumbnail: { type: Boolean, default: true },
  withActions: { type: Boolean, default: true },
  bigCells: { type: Boolean, default: false }
})

const peakOpacity = i => {
  const fromEnd = props.rows - i
  if (fromEnd === 0) return 0.25
  if (fromEnd === 1) return 0.5
  if (fromEnd === 2) return 0.75
  return 1
}
</script>

<style lang="scss" scoped>
.list-loading-skeleton {
  display: flex;
  flex-direction: column;
}

.skeleton-row {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(var(--border-rgb), 0.4);
  opacity: 0;
  animation: skeleton-row-in 0.4s ease-out forwards;
  animation-delay: calc(var(--row-index) * 150ms);
}

.skeleton-block {
  display: inline-block;
  height: 12px;
  border-radius: 8px;
  background: rgba(var(--skeleton-rgb), 0.45);
  // Compositor-driven so the skeleton keeps breathing even while the
  // main thread parses the incoming payload (issue #2123).
  animation: skeleton-pulse 1.6s ease-in-out infinite;
  animation-delay: calc(var(--row-index) * 150ms);

  &.thumbnail {
    width: 32px;
    height: 32px;
    flex-shrink: 0;
  }

  &.name {
    width: 220px;
    flex-shrink: 0;
  }

  &.cell {
    width: 100px;
    flex-shrink: 0;

    &.big {
      width: 130px;
      height: 22px;
    }
  }

  &.actions {
    width: 60px;
    margin-left: auto;
    flex-shrink: 0;
  }
}

@keyframes skeleton-row-in {
  from {
    opacity: 0;
    transform: translateY(6px);
  }
  to {
    opacity: var(--peak-opacity, 1);
    transform: translateY(0);
  }
}

@keyframes skeleton-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.4;
  }
}

// Where the lists turn into cards (the query of datatable--cards in app.scss),
// so does their skeleton: a head and three lines, as wide as the phone.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .skeleton-row {
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 10px;
    flex-wrap: wrap;
    margin-bottom: 0.5em;
    padding: 1.25em;

    .dark & {
      background: var(--background-alt);
    }

    // three cards are as tall as the eight rows they replace
    &:nth-child(n + 4) {
      display: none;
    }
  }

  .skeleton-block {
    &.name {
      flex: 1;
      min-width: 0;
      width: auto;
    }

    &.cell,
    &.cell.big {
      flex: 0 0 100%;
      height: 10px;
    }

    &.cell ~ .cell ~ .cell ~ .cell,
    &.actions {
      display: none;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-row,
  .skeleton-block {
    animation: none;
    opacity: 1;
  }
}
</style>
