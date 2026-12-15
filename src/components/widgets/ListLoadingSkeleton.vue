<template>
  <div
    class="list-loading-skeleton skeleton-fade"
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
          :class="{ big: column.big }"
          :style="{ width: `${column.width}px` }"
          :key="`c-${i}-${j}`"
          v-for="(column, j) in columns"
        >
          <span class="skeleton-block thumbnail" v-if="withThumbnail && !j" />
          <span
            class="skeleton-block bar"
            :class="column.shape && `is-${column.shape}`"
            :style="barStyle(i, j, column)"
            v-if="column.shape !== 'none'"
          />
        </span>
      </template>
      <template v-else>
        <span class="skeleton-block thumbnail" v-if="withThumbnail" />
        <span class="skeleton-block name" />
        <span
          class="skeleton-block cell"
          :class="{ big: bigCells }"
          :key="`c-${i}-${j}`"
          v-for="j in cells"
        />
        <span class="skeleton-block actions" v-if="withActions" />
      </template>
    </div>
  </div>
</template>

<script setup>
import { computed, useTemplateRef } from 'vue'

import { useHeaderColumns } from '@/composables/skeletonColumns'

// A status tag and its assignees.
const BIG_COLUMN_WIDTH = 150
// No two neighbour bars of the same length: the rows read as text.
const BAR_WIDTHS = [70, 45, 85, 60]
// The stylesheet sizes them: a dot, a pie, a preview and a status tag have
// one size.
const SIZED_SHAPES = ['color', 'stats', 'status', 'thumbnail']

// Composables
// --------------------------------------------------------------------------

const headerColumns = useHeaderColumns(useTemplateRef('root'))

// Props / Emits
// --------------------------------------------------------------------------

const props = defineProps({
  rows: { type: Number, default: 8 },
  cells: { type: Number, default: 6 },
  withThumbnail: { type: Boolean, default: true },
  withActions: { type: Boolean, default: true },
  bigCells: { type: Boolean, default: false },
  // shape of the `cells` columns a header lacks while its list loads
  extraShape: { type: String, default: '' }
})

// Computed
// --------------------------------------------------------------------------

const columns = computed(() => {
  const measured = headerColumns.value
  const isExtended = props.bigCells || props.extraShape
  if (!isExtended || !measured.length) return measured
  // The header of an entity list or of a stats list has no task type column
  // while it loads: they come back before the actions, as wide as the
  // column of the same shape when the header has one.
  const { extraShape: shape } = props
  const like = shape && measured.find(column => column.shape === shape)
  const taskTypes = Array.from({ length: props.cells }, () => ({
    big: props.bigCells,
    shape,
    width: like?.width ?? BIG_COLUMN_WIDTH
  }))
  return [...measured.slice(0, -1), ...taskTypes, ...measured.slice(-1)]
})

// Functions
// --------------------------------------------------------------------------

const barStyle = (row, column, { big, shape }) =>
  big || SIZED_SHAPES.includes(shape)
    ? null
    : { width: `${BAR_WIDTHS[(row + column) % BAR_WIDTHS.length]}%` }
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
  // the blocks keep their size: a narrow list cuts the row short
  overflow: hidden;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(var(--border-rgb), 0.4);

  // the columns of the header, with the padding of its cells
  &.is-measured {
    gap: 0;
    padding: 12px 0;
  }
}

.skeleton-column {
  align-items: center;
  display: flex;
  flex-shrink: 0;
  gap: var(--space-1);
  padding: 0 var(--space-3);
}

.skeleton-block {
  &.thumbnail {
    width: 32px;
    height: 32px;
  }

  &.bar {
    flex-shrink: 1;
    max-width: 160px;

    // the dot of a color, in the middle of its column
    &.is-color {
      border-radius: 50%;
      height: 20px;
      margin: 0 auto;
      width: 20px;
    }

    // a name over the count of what it holds
    &.is-name-count {
      height: 14px;
      margin-bottom: 18px;
      position: relative;

      &::after {
        background: inherit;
        border-radius: inherit;
        content: '';
        height: 8px;
        left: 0;
        position: absolute;
        top: 22px;
        width: 60%;
      }
    }

    // the pie of a stats cell, in the middle of its 70px canvas
    &.is-stats {
      border-radius: 50%;
      height: 50px;
      margin-left: 10px;
      width: 50px;
    }

    // a preview, as the lists draw it
    &.is-thumbnail {
      height: 33px;
      width: 50px;
    }

    // the square tag of a task type
    &.is-task-type {
      border-radius: 0;
      height: 24px;
    }

    // the pill of a status
    &.is-status {
      border-radius: var(--radius-lg);
      height: 24px;
      width: 64px;
    }
  }

  .big > &.bar {
    height: 22px;
    width: 100px;
  }

  &.name {
    width: 220px;
  }

  &.cell {
    width: 100px;

    &.big {
      width: 130px;
      height: 22px;
    }
  }

  &.actions {
    width: 60px;
    margin-left: auto;
  }
}

// Where the lists turn into cards (the query of datatable--cards in app.scss),
// so does their skeleton: a head and three lines, as wide as the phone.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .skeleton-row {
    background: var(--background);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    flex-wrap: wrap;
    margin-bottom: var(--space-2);
    padding: var(--space-4);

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
</style>
