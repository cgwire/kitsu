<template>
  <div class="grid-loading-skeleton">
    <div
      class="skeleton-row"
      :style="{
        '--row-index': i - 1,
        '--peak-opacity': peakOpacity(i)
      }"
      :key="`skeleton-row-${i}`"
      v-for="i in rows"
    >
      <div class="row-header">
        <span class="skeleton-block avatar" v-if="withAvatar" />
        <span class="skeleton-block name" />
      </div>
      <span
        class="skeleton-block daytime"
        :key="`d-${i}-${j}`"
        v-for="j in cells"
      />
      <span class="skeleton-block actions" v-if="withActions" />
    </div>
  </div>
</template>

<script setup>
const props = defineProps({
  rows: { type: Number, default: 8 },
  cells: { type: Number, default: 7 },
  withAvatar: { type: Boolean, default: true },
  withActions: { type: Boolean, default: true }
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
.grid-loading-skeleton {
  display: flex;
  flex-direction: column;
}

.skeleton-row {
  display: flex;
  align-items: center;
  gap: 8px;
  // the blocks keep their size: a narrow list cuts the row short
  overflow: hidden;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(var(--border-rgb), 0.4);
  opacity: 0;
  animation: skeleton-row-in 0.4s ease-out forwards;
  animation-delay: calc(var(--row-index) * 150ms);
}

.row-header {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 220px;
  flex-shrink: 0;
}

.skeleton-block {
  display: inline-block;
  height: 12px;
  border-radius: 8px;
  background: rgba(var(--skeleton-rgb), 0.45);
  animation: skeleton-pulse 1.6s ease-in-out infinite;
  animation-delay: calc(var(--row-index) * 150ms);

  &.avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
    flex-shrink: 0;
  }

  &.name {
    flex: 1;
  }

  &.daytime {
    width: 36px;
    height: 28px;
    border-radius: 6px;
    flex-shrink: 0;
  }

  &.actions {
    width: 60px;
    margin-left: auto;
    flex-shrink: 0;
  }
}

// Where the grids turn into cards (the query of datatable--cards in
// app.scss), so does their skeleton: a head, then the chips of a week.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .skeleton-row {
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: 10px;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 0.5em;
    padding: 0.75em;

    .dark & {
      background: var(--background-alt);
    }

    // three cards are about as tall as the eight rows they replace
    &:nth-child(n + 4) {
      display: none;
    }
  }

  .row-header {
    margin-bottom: 0.5em;
    width: 100%;
  }

  .skeleton-block {
    &.daytime {
      flex: 1 1 calc((100% - 24px) / 7);
      height: 40px;
      width: auto;
    }

    &.daytime
      ~ .daytime
      ~ .daytime
      ~ .daytime
      ~ .daytime
      ~ .daytime
      ~ .daytime
      ~ .daytime,
    &.actions {
      display: none;
    }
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

@media (prefers-reduced-motion: reduce) {
  .skeleton-row,
  .skeleton-block {
    animation: none;
    opacity: 1;
  }
}
</style>
