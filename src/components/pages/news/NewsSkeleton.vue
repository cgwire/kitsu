<template>
  <div class="loading-skeleton" aria-hidden="true">
    <div
      class="skeleton-card"
      :style="{ '--row-index': i - 1 }"
      :key="`skeleton-${i}`"
      v-for="i in rows"
    >
      <span class="dot"></span>
    </div>
  </div>
</template>

<script setup>
defineProps({
  rows: { type: Number, default: 6 }
})
</script>

<style lang="scss" scoped>
.loading-skeleton {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  margin-top: var(--space-7);
  padding-top: var(--space-4);
}

.skeleton-card {
  // The pulse animates the same opacity as the entry animation, so it
  // only starts once the 0.3s fade-in is over (its 0% frame matches the
  // fade-in end value): no visible jump between the two.
  animation:
    skeleton-in 0.3s ease-out forwards,
    skeleton-pulse 1.6s ease-in-out infinite;
  animation-delay:
    calc(var(--row-index) * 60ms), calc(var(--row-index) * 60ms + 0.3s);
  background: rgba(var(--skeleton-rgb), 0.45);
  border-radius: var(--radius-md);
  height: 48px;
  opacity: 0;
  position: relative;
}

.skeleton-card .dot {
  background: $blue-light;
  border-radius: var(--radius-sm);
  height: 9px;
  left: -34px;
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 9px;
}

.dark .skeleton-card {
  background: rgba(var(--skeleton-rgb), 0.15);
}

.dark .skeleton-card .dot {
  background: $blue;
}

@media (prefers-reduced-motion: reduce) {
  .skeleton-card {
    animation: none;
    opacity: 1;
  }
}
</style>
