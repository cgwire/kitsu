<template>
  <div
    class="revision-tabs"
    role="group"
    :aria-label="$t('entities.preview_files.revision')"
  >
    <div class="revision-tab-list">
      <button
        class="revision-tab"
        type="button"
        :aria-pressed="option.value === modelValue"
        :key="option.value"
        @click="emit('update:model-value', option.value)"
        v-for="option in tabs"
      >
        <span
          class="validated-mark"
          :title="$t('tasks.validated')"
          v-if="option.validation_status === 'validated'"
        ></span>
        {{ option.label }}
      </button>
    </div>
    <combobox-styled
      class="revision-menu"
      :aria-label="$t('entities.preview_files.revision')"
      :options="options"
      is-compact
      is-preview
      open-left
      :model-value="modelValue"
      @update:model-value="emit('update:model-value', $event)"
      v-if="options.length > MAX_TABS"
    >
      <template #toggle>
        <ellipsis-icon :size="16" />
      </template>
    </combobox-styled>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { EllipsisIcon } from '@lucide/vue'
import { computed } from 'vue'

import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'

const MAX_TABS = 4

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  modelValue: { type: String, default: null },
  // Latest revision first
  options: { type: Array, default: () => [] }
})

const emit = defineEmits(['update:model-value'])

// Computed
// --------------------------------------------------------------------------
// The latest revisions. An older one takes the last tab when it is shown: a
// tab more would wrap in the task panel. The "…" menu lists them all.
const tabs = computed(() => {
  const latest = props.options.slice(0, MAX_TABS)
  const shown = props.options.find(({ value }) => value === props.modelValue)
  return !shown || latest.includes(shown)
    ? latest
    : [...latest.slice(0, -1), shown]
})
</script>

<style lang="scss" scoped>
// The menu stays out of the tabs that wrap: at the start of a second line,
// its list would open out of the screen.
.revision-tabs {
  align-items: flex-start;
  display: flex;
  gap: var(--space-1);
}

.revision-tab-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.revision-tab {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--radius-md);
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: var(--font-size-md);
  font-weight: 500;
  gap: var(--space-2);
  height: 28px;
  padding: 0 var(--space-3);
  transition:
    background-color var(--duration-fast) ease,
    color var(--duration-fast) ease;

  &:hover {
    background: var(--background-hover);
    color: var(--text);
  }

  &[aria-pressed='true'] {
    background: var(--background-selectable);
    color: var(--text-strong);
  }
}

// Both classes: the dark theme of the combobox weighs as much as one.
.revision-tabs .revision-menu {
  :deep(.combo) {
    align-items: center;
    background: none;
    border: 0;
    border-radius: var(--radius-md);
    color: var(--text-alt);
    display: flex;
    height: 28px;
    margin: 0;
    padding: 0 var(--space-2);
    transition: background-color var(--duration-fast) ease;

    &:hover,
    &.open {
      background: var(--background-hover);
      color: var(--text);
    }
  }

  :deep(.select-input) {
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    top: calc(100% + var(--space-2));
  }

  // The tab of the revision shown has its mark already.
  :deep(.combo > .flexrow > .preview-status) {
    display: none;
  }
}

.validated-mark {
  background: $light-green;
  border-radius: 50%;
  height: 8px;
  width: 8px;
}

@media (pointer: coarse) {
  .revision-tab,
  .revision-tabs .revision-menu :deep(.combo) {
    height: 32px;
  }
}
</style>
