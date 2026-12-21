<template>
  <button
    type="button"
    class="checklist-order-toggle"
    :class="{ active: isFrameOrder }"
    :aria-pressed="isFrameOrder"
    @click="toggleFrameOrder"
    v-if="hasFrameNotes(checklist)"
  >
    <arrow-down-narrow-wide-icon :size="14" />
    {{ $t('comments.frame_order') }}
  </button>
</template>

<script setup>
import { ArrowDownNarrowWideIcon } from '@lucide/vue'

import { useChecklistOrder } from '@/composables/checklistOrder'
import { hasFrameNotes } from '@/lib/comments'

const { isFrameOrder, toggleFrameOrder } = useChecklistOrder()

// Props
// --------------------------------------------------------------------------
defineProps({
  checklist: { type: Array, default: () => [] }
})
</script>

<style lang="scss" scoped>
.checklist-order-toggle {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: var(--font-size-xs);
  font-weight: 500;
  gap: var(--space-1);
  padding: var(--space-1) 0;
  transition: color var(--duration-fast) ease;

  &:hover {
    color: var(--text-strong);
  }

  &.active {
    color: var(--text-selected);
  }
}
</style>
