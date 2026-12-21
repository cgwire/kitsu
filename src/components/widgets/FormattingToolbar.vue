<template>
  <!-- The field keeps the focus, and its selection, during a click. -->
  <div
    class="formatting-toolbar"
    role="toolbar"
    :aria-label="$t('comments.formatting.title')"
    @mousedown.prevent
  >
    <button
      :key="name"
      class="button"
      type="button"
      :aria-label="$t(`comments.formatting.${name}`)"
      :data-test="`format-${name}`"
      :title="$t(`comments.formatting.${name}`)"
      @click="$emit('select', name)"
      v-for="{ name, icon } in FORMATS"
    >
      <component :is="icon" class="icon" />
    </button>
    <button
      class="button source-button"
      :class="{ active: isSource }"
      type="button"
      :aria-label="$t('comments.formatting.source')"
      :aria-pressed="isSource"
      data-test="format-source"
      :title="$t('comments.formatting.source')"
      @click="$emit('toggle-source')"
    >
      <file-code-icon class="icon" />
    </button>
  </div>
</template>

<script setup>
import {
  BoldIcon,
  CodeIcon,
  FileCodeIcon,
  ItalicIcon,
  ListIcon,
  ListOrderedIcon,
  StrikethroughIcon,
  TextQuoteIcon
} from '@lucide/vue'

const FORMATS = [
  { name: 'bold', icon: BoldIcon },
  { name: 'italic', icon: ItalicIcon },
  { name: 'strikethrough', icon: StrikethroughIcon },
  { name: 'code', icon: CodeIcon },
  { name: 'quote', icon: TextQuoteIcon },
  { name: 'bulleted_list', icon: ListIcon },
  { name: 'ordered_list', icon: ListOrderedIcon }
]

defineProps({
  isSource: { type: Boolean, default: false }
})

defineEmits(['select', 'toggle-source'])
</script>

<style lang="scss" scoped>
.formatting-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  padding: var(--space-1) var(--space-2) 0;
}

.button {
  background: none;
  border: 0;
  color: var(--text-alt);
  // in line with the icons of the comment form
  margin: 0;
  padding: 0 var(--space-2);
  transition:
    background-color var(--duration-fast) ease,
    color var(--duration-fast) ease;

  &:hover {
    background: var(--background-hover);
    border: 0;
    color: var(--text);
  }

  &.active {
    color: var(--text-selected);
  }
}

.source-button {
  margin-left: auto;
}
</style>
