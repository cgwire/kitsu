<template>
  <div
    class="lines-loading-skeleton skeleton-fade"
    :class="{ 'is-card': isCard }"
    aria-hidden="true"
  >
    <div
      class="skeleton-row skeleton-enter"
      :style="{ '--row-index': i - 1 }"
      :key="`skeleton-row-${i}`"
      v-for="i in rows"
    >
      <span class="skeleton-block lead" :class="lead" v-if="lead" />
      <span class="skeleton-lines">
        <span
          class="skeleton-block"
          :style="{ width: lineWidth(i, l) }"
          :key="l"
          v-for="l in lines"
        />
      </span>
    </div>
  </div>
</template>

<script setup>
// No two neighbour rows of the same length: the lines read as text.
const LINE_WIDTHS = [90, 65, 80, 50]

defineProps({
  rows: { type: Number, default: 5 },
  lines: { type: Number, default: 2 },
  // what a row starts with: nothing, the avatar of a person or a thumbnail
  lead: {
    type: String,
    default: '',
    validator: v => ['', 'avatar', 'thumbnail'].includes(v)
  },
  isCard: { type: Boolean, default: false }
})

// the first line is a name or a title: short
const lineWidth = (row, line) =>
  line === 1 ? '35%' : `${LINE_WIDTHS[(row + line) % LINE_WIDTHS.length]}%`
</script>

<style lang="scss" scoped>
.lines-loading-skeleton {
  display: flex;
  flex-direction: column;
}

.skeleton-row {
  align-items: flex-start;
  display: flex;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-2);

  .is-card & {
    background: rgba(var(--border-rgb), 0.2);
    border-radius: var(--radius-md);
    margin: var(--space-2) 0;
    padding: var(--space-3);
  }
}

.lead {
  &.avatar {
    border-radius: 50%;
    height: 32px;
    width: 32px;
  }

  &.thumbnail {
    border-radius: var(--radius-sm);
    height: 40px;
    width: 60px;
  }
}

.skeleton-lines {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: var(--space-2);
  min-width: 0;
  padding-top: var(--space-1);

  .skeleton-block {
    height: 10px;
  }
}
</style>
