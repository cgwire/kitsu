<template>
  <span class="folder" :class="{ highlighted }">
    <component :is="highlighted ? FolderOpenIcon : FolderIcon" :size="20" />
    <span class="folder-name">{{ name }}</span>
    <span class="folder-count" v-if="count !== null">{{ count }}</span>
  </span>
</template>

<script setup>
import { FolderIcon, FolderOpenIcon } from '@lucide/vue'

defineProps({
  count: { type: Number, default: null },
  highlighted: { type: Boolean, default: false },
  name: { type: String, required: true }
})
</script>

<style lang="scss" scoped>
.folder {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  // alt-2 is white in light: the tile must stand out from the panel
  background: var(--background-alt-2);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-sm);
  color: var(--text);
  cursor: pointer;
  padding: var(--space-2) var(--space-4);
  transition:
    background var(--duration-fast) ease-out,
    border-color var(--duration-fast) ease-out;

  &:hover {
    background: var(--background-hover);
    border-color: var(--text-alt);
  }

  // same soft wash as the hover, the ring carries the drop target
  &.highlighted {
    background: rgba(var(--selectable-accent-rgb), 0.35);
    border-color: var(--background-selected);
    box-shadow: 0 0 0 2px var(--background-selected);
  }
}

.folder-name {
  font-weight: 600;
}

.folder-count {
  background: var(--background-tag);
  border-radius: var(--radius-pill);
  color: var(--text-alt);
  font-size: var(--font-size-xs);
  font-weight: 600;
  line-height: 1;
  min-width: 1.6em;
  padding: var(--space-1) var(--space-2);
  text-align: center;
}
</style>
