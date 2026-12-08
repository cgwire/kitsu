<template>
  <div
    class="picker-skeleton"
    :class="{ 'big-mode': bigMode, 'text-mode': textMode }"
    aria-hidden="true"
    v-if="variant === 'picker'"
  >
    <div
      class="skeleton-group"
      :style="{ '--row-index': index }"
      :key="`skeleton-group-${index}`"
      v-for="(tiles, index) in PICKER_GROUPS"
    >
      <div class="skeleton-type">
        <span class="skeleton-block" />
      </div>
      <div class="skeleton-tiles">
        <span class="skeleton-tile" :key="i" v-for="i in tiles" />
      </div>
    </div>
  </div>
  <div
    class="casting-skeleton"
    :class="{ 'big-mode': bigMode, 'text-mode': textMode }"
    aria-hidden="true"
    v-else
  >
    <div class="skeleton-header">
      <div class="skeleton-name" :style="nameStyle">
        <span class="skeleton-block" />
      </div>
      <div class="skeleton-cell" :key="`h-${c}`" v-for="c in columns">
        <span class="skeleton-block" />
        <span class="skeleton-block total" />
      </div>
    </div>
    <div
      class="skeleton-row"
      :style="{ '--row-index': i - 1 }"
      :key="`skeleton-row-${i}`"
      v-for="i in rows"
    >
      <div class="skeleton-name" :style="nameStyle">
        <span class="skeleton-block thumbnail" />
        <span class="skeleton-lines">
          <span class="skeleton-block" />
          <span class="skeleton-block" />
        </span>
      </div>
      <div
        class="skeleton-cell"
        :class="{ 'is-empty': tileCount(i, c) === 0 }"
        :key="`c-${i}-${c}`"
        v-for="c in columns"
      >
        <span class="skeleton-block count" />
        <span class="skeleton-tiles">
          <span
            class="skeleton-block tile"
            :key="n"
            v-for="n in tileCount(i, c)"
          />
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

// Tiles of each asset type of the picker: about six fit in a row.
const PICKER_GROUPS = [9, 4, 7]

// Props / Emits
// --------------------------------------------------------------------------

const props = defineProps({
  variant: {
    type: String,
    default: 'casting',
    validator: v => ['casting', 'picker'].includes(v)
  },
  rows: { type: Number, default: 6 },
  columns: { type: Number, default: 4 },
  nameWidth: { type: [Number, String], default: 250 },
  bigMode: { type: Boolean, default: false },
  textMode: { type: Boolean, default: false }
})

// Computed
// --------------------------------------------------------------------------

const nameStyle = computed(() => ({
  'min-width': `${props.nameWidth}px`,
  'max-width': `${props.nameWidth}px`
}))

// Functions
// --------------------------------------------------------------------------

// None, one or two cast assets, never the same on two neighbour cells.
const tileCount = (row, column) => (row + 2 * column) % 3
</script>

<style lang="scss" scoped>
// The sizes, paddings and borders below are the ones of ShotLine, AssetBlock,
// AvailableAssetBlock and of the header of the page: the loaded casting takes
// the place of its skeleton without moving.
.casting-skeleton {
  --thumbnail-height: 60px;
  --thumbnail-width: 90px;
  --tile-size: 40px;
  // the columns keep their width: a narrow list cuts the lines short
  overflow: hidden;

  &.big-mode {
    --thumbnail-height: 100px;
    --thumbnail-width: 150px;
    --tile-size: 100px;
  }
}

.skeleton-block,
.skeleton-tile {
  // Compositor-driven so the skeleton keeps breathing even while the
  // main thread parses the incoming payload (issue #2123).
  animation: skeleton-pulse 1.6s ease-in-out infinite;
  animation-delay: calc(var(--row-index, 0) * 150ms);
}

.skeleton-block {
  background: rgba(var(--skeleton-rgb), 0.45);
  border-radius: 8px;
  display: block;
  flex-shrink: 0;
  height: 12px;
  width: 60px;
}

.skeleton-header {
  border-bottom: 2px solid $light-grey;
  display: flex;
  font-size: 0.9em;
  min-height: 40px;

  .skeleton-name {
    align-items: center;
  }

  .skeleton-cell {
    display: flex;
    flex-direction: column;
    gap: 0.5em;
    justify-content: center;
  }

  .total {
    height: 10px;
    width: 100px;
  }
}

.skeleton-row {
  animation: skeleton-row-in 0.4s ease-out forwards;
  animation-delay: calc(var(--row-index) * 150ms);
  border-bottom: 1px solid $light-grey;
  display: flex;
  font-size: 1.1em;
  opacity: 0;

  &:nth-last-child(3) {
    --peak-opacity: 0.75;
  }

  &:nth-last-child(2) {
    --peak-opacity: 0.5;
  }

  &:last-child {
    --peak-opacity: 0.25;
  }
}

.skeleton-name {
  border-right: 1px solid $light-grey;
  display: flex;
  padding: 0.5em;
}

.thumbnail {
  border-radius: 4px;
  height: var(--thumbnail-height);
  // the margins of the thumbnail and of the name of a line
  margin-right: calc(1rem + 0.5em);
  width: var(--thumbnail-width);
}

.skeleton-lines {
  display: flex;
  flex-direction: column;
  gap: 0.6em;
  height: var(--thumbnail-height);
  justify-content: center;

  .skeleton-block:first-child {
    width: 100px;
  }
}

.skeleton-cell {
  border-left: 1px solid $light-grey;
  max-width: 150px;
  min-width: 150px;
  padding: 0.5em 0 0.5em 1em;

  &:last-child {
    border-right: 1px solid $light-grey;
  }
}

// as tall as the line of text it stands for, and its margin
.count {
  margin: 0.36em 0 0.86em;
}

.skeleton-tiles {
  display: flex;
  flex-wrap: wrap;
}

.tile {
  border-radius: 5px;
  height: var(--tile-size);
  // a cast asset and its label, set on its right side
  margin: 0 1.6em 0.4em 0;
  width: var(--tile-size);
}

.text-mode .tile {
  height: 10px;
  margin: 0.4em 1.6em 0.6em 0;
  width: 100px;
}

.picker-skeleton {
  --tile-size: 60px;

  &.big-mode {
    --tile-size: 100px;
  }
}

.skeleton-type {
  align-items: center;
  border-bottom: 1px solid $light-grey;
  display: flex;
  font-size: 1.2em;
  height: 1.5em;
  margin: 1em 0 0.5em;

  .skeleton-block {
    width: 90px;
  }
}

// a tile of the page color, set on the grey panel of the picker: the one an
// available asset draws its picture on
.skeleton-tile {
  background: var(--background);
  border-radius: 8px;
  height: var(--tile-size);
  margin: 0 0.8em 0.8em 0;
  width: var(--tile-size);

  .dark & {
    background: $dark-grey-lightest;
  }
}

.picker-skeleton.text-mode .skeleton-tile {
  background: rgba(var(--skeleton-rgb), 0.45);
  height: 10px;
  margin: 0.4em 1rem 0.9em 0;
  width: 90px;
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

// One card per entity, as the lines: a head, then one section per asset type
// with a casting.
@media screen and (max-width: 768px) {
  .skeleton-header,
  .skeleton-cell.is-empty {
    display: none;
  }

  .skeleton-row {
    border: 1px solid var(--border);
    border-radius: 10px;
    flex-direction: column;
    margin-bottom: 0.5em;
    overflow: hidden;

    // three cards are about as tall as the six lines they replace
    &:nth-child(n + 5) {
      display: none;
    }
  }

  // The width is set inline from the column resizing preference.
  .skeleton-name {
    border-right: 0;
    max-width: 100% !important;
    min-width: 100% !important;
  }

  .skeleton-cell {
    background: var(--background-alt);
    border-left: 0;
    border-top: 1px solid var(--border);
    max-width: none;
    min-width: 0;
    padding: 0.5em;

    &:last-child {
      border-right: 0;
    }

    .dark & {
      background: transparent;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-row,
  .skeleton-block,
  .skeleton-tile {
    animation: none;
    opacity: 1;
  }
}
</style>
