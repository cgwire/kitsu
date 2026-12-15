<template>
  <div
    class="cards-loading-skeleton"
    :class="{ 'is-fluid': fluid }"
    :style="{
      '--card-width': `${cardWidth}px`,
      '--preview-height': `${previewHeight}px`
    }"
    aria-hidden="true"
  >
    <div
      class="skeleton-group skeleton-enter"
      :style="{ '--row-index': g - 1 }"
      :key="`skeleton-group-${g}`"
      v-for="g in groups"
    >
      <div class="skeleton-title" v-if="withTitle">
        <span class="skeleton-block" />
      </div>
      <div class="skeleton-cards">
        <div class="skeleton-card" :key="c" v-for="c in cards">
          <span class="skeleton-block preview" />
          <span class="skeleton-block line" :key="l" v-for="l in lines" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  groups: { type: Number, default: 1 },
  cards: { type: Number, default: 6 },
  // text lines under the picture
  lines: { type: Number, default: 2 },
  withTitle: { type: Boolean, default: true },
  cardWidth: { type: Number, default: 200 },
  previewHeight: { type: Number, default: 112 },
  // the cards share the width of the row, cardWidth is their minimum
  fluid: { type: Boolean, default: false }
})
</script>

<style lang="scss" scoped>
.cards-loading-skeleton {
  // the cards keep their size: a short panel cuts the last ones
  overflow: hidden;
}

.skeleton-group {
  margin-bottom: var(--space-7);
}

.skeleton-title {
  border-bottom: 1px solid var(--border);
  margin-bottom: var(--space-4);
  padding: var(--space-2) 0;

  .skeleton-block {
    height: 14px;
    width: 120px;
  }
}

.skeleton-cards {
  display: grid;
  gap: 20px;
  grid-template-columns: repeat(auto-fill, var(--card-width));

  .is-fluid & {
    grid-template-columns: repeat(auto-fill, minmax(var(--card-width), 1fr));
  }
}

.skeleton-card {
  background: rgba(var(--border-rgb), 0.2);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding-bottom: var(--space-3);
}

.preview {
  border-radius: var(--radius-lg) var(--radius-lg) 0 0;
  height: var(--preview-height);
  margin-bottom: var(--space-1);
}

.line {
  height: 10px;
  margin: 0 var(--space-3);
  width: 60%;

  & + & {
    width: 40%;
  }
}
</style>
