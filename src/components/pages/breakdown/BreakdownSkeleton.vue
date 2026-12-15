<template>
  <div
    class="picker-skeleton"
    :class="{ 'big-mode': bigMode, 'text-mode': textMode }"
    aria-hidden="true"
    v-if="variant === 'picker'"
  >
    <div
      class="skeleton-group skeleton-enter"
      :style="{ '--row-index': index }"
      :key="`skeleton-group-${index}`"
      v-for="(tiles, index) in PICKER_GROUPS"
    >
      <div class="skeleton-type">
        <span class="skeleton-block" />
      </div>
      <div class="skeleton-tiles">
        <span
          class="skeleton-block skeleton-tile"
          :key="i"
          v-for="i in tiles"
        />
      </div>
    </div>
  </div>
  <div
    class="casting-skeleton skeleton-fade"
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
      class="skeleton-row skeleton-enter"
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

.skeleton-block {
  width: 60px;
}

.skeleton-header {
  border-bottom: 2px solid $light-grey;
  display: flex;
  font-size: var(--font-size-sm);
  min-height: 40px;

  .skeleton-name {
    align-items: center;
  }

  .skeleton-cell {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    justify-content: center;
  }

  .total {
    height: 10px;
    width: 100px;
  }
}

.skeleton-row {
  border-bottom: 1px solid $light-grey;
  display: flex;
  font-size: var(--font-size-lg);
}

.skeleton-name {
  border-right: 1px solid $light-grey;
  display: flex;
  padding: var(--space-2);
}

.thumbnail {
  border-radius: var(--radius-sm);
  height: var(--thumbnail-height);
  // the margins of the thumbnail and of the name of a line
  margin-right: calc(var(--space-4) + var(--space-2));
  width: var(--thumbnail-width);
}

.skeleton-lines {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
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
  padding: var(--space-2) 0 var(--space-2) var(--space-4);

  &:last-child {
    border-right: 1px solid $light-grey;
  }
}

// as tall as the line of text it stands for, and its margin
.count {
  margin: var(--space-1) 0 var(--space-3);
}

.skeleton-tiles {
  display: flex;
  flex-wrap: wrap;
}

.tile {
  border-radius: var(--radius-sm);
  height: var(--tile-size);
  // a cast asset and its label, set on its right side
  margin: 0 var(--space-6) var(--space-1) 0;
  width: var(--tile-size);
}

.text-mode .tile {
  height: 10px;
  margin: var(--space-1) var(--space-6) var(--space-2) 0;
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
  font-size: var(--font-size-lg);
  height: 1.5em;
  margin: var(--space-4) 0 var(--space-2);

  .skeleton-block {
    width: 90px;
  }
}

// a tile of the page color, set on the grey panel of the picker: the one an
// available asset draws its picture on
.skeleton-tile {
  background: var(--background);
  border-radius: var(--radius-md);
  height: var(--tile-size);
  margin: 0 var(--space-3) var(--space-3) 0;
  width: var(--tile-size);

  .dark & {
    background: $dark-grey-lightest;
  }
}

.picker-skeleton.text-mode .skeleton-tile {
  background: rgba(var(--skeleton-rgb), 0.45);
  height: 10px;
  margin: var(--space-1) var(--space-4) var(--space-3) 0;
  width: 90px;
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
    border-radius: var(--radius-md);
    flex-direction: column;
    margin-bottom: var(--space-2);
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
    padding: var(--space-2);

    &:last-child {
      border-right: 0;
    }

    .dark & {
      background: transparent;
    }
  }
}
</style>
