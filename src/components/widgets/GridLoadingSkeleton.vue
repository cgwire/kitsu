<template>
  <div
    class="grid-loading-skeleton skeleton-fade"
    aria-hidden="true"
    ref="root"
  >
    <div
      class="skeleton-row skeleton-enter"
      :class="{ 'is-measured': columns.length }"
      :style="{ '--row-index': i - 1 }"
      :key="`skeleton-row-${i}`"
      v-for="i in rows"
    >
      <template v-if="columns.length">
        <span
          class="skeleton-column"
          :style="{ width: `${width}px` }"
          :key="`d-${i}-${j}`"
          v-for="({ width }, j) in columns"
        >
          <template v-if="!j">
            <span class="skeleton-block avatar" v-if="withAvatar" />
            <span class="skeleton-block name" />
          </template>
          <span class="skeleton-block daytime" v-else />
        </span>
      </template>
      <template v-else>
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
      </template>
    </div>
  </div>
</template>

<script setup>
import { useTemplateRef } from 'vue'

import { useHeaderColumns } from '@/composables/skeletonColumns'

// Composables
// --------------------------------------------------------------------------

const columns = useHeaderColumns(useTemplateRef('root'))

// Props / Emits
// --------------------------------------------------------------------------

defineProps({
  rows: { type: Number, default: 8 },
  cells: { type: Number, default: 7 },
  withAvatar: { type: Boolean, default: true },
  withActions: { type: Boolean, default: true }
})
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

  // the columns of the header: a name, then one chip per period
  &.is-measured {
    gap: 0;
    padding: 6px 0;
  }
}

.skeleton-column {
  align-items: center;
  display: flex;
  flex-shrink: 0;
  gap: 12px;
  padding: 0 2px;

  &:first-child {
    padding: 0 var(--space-3);
  }

  .daytime {
    flex: 1;
  }
}

.row-header {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 220px;
  flex-shrink: 0;
}

.skeleton-block {
  &.avatar {
    width: 28px;
    height: 28px;
    border-radius: 50%;
  }

  &.name {
    flex: 1;
  }

  &.daytime {
    width: 36px;
    height: 28px;
    border-radius: var(--radius-sm);
  }

  &.actions {
    width: 60px;
    margin-left: auto;
  }
}

// Where the grids turn into cards (the query of datatable--cards in
// app.scss), so does their skeleton: a head, then the chips of a week.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .skeleton-row {
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: var(--space-2);
    padding: var(--space-3);

    .dark & {
      background: var(--background-alt);
    }

    // three cards are about as tall as the eight rows they replace
    &:nth-child(n + 4) {
      display: none;
    }
  }

  .row-header {
    margin-bottom: var(--space-2);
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
</style>
