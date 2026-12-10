<template>
  <div class="import-export-menu" @keydown.esc="isOpen = false">
    <button
      class="button menu-toggle"
      :class="{ open: isOpen }"
      type="button"
      aria-haspopup="menu"
      :aria-expanded="isOpen"
      :title="$t('main.import_export')"
      @click="isOpen = !isOpen"
    >
      <arrow-down-up-icon :size="16" :stroke-width="1.5" aria-hidden="true" />
      <span class="menu-label">{{ $t('main.import_export') }}</span>
      <chevron-down-icon class="chevron" :size="15" aria-hidden="true" />
    </button>
    <!-- v-show: the entries stay mounted, a click on one closes the menu -->
    <div class="menu-list" role="menu" @click="isOpen = false" v-show="isOpen">
      <slot />
    </div>
    <div class="c-mask is-active" @click="isOpen = false" v-if="isOpen"></div>
  </div>
</template>

<script setup>
/*
 * The imports and the exports of a list page, folded behind one button. The
 * slot takes one button-simple per entry, with its icon and its text.
 */
import { ArrowDownUpIcon, ChevronDownIcon } from '@lucide/vue'
import { ref } from 'vue'

const isOpen = ref(false)
</script>

<style lang="scss" scoped>
.import-export-menu {
  position: relative;
}

// Drawn like the comboboxes it sits beside.
// (the dark colors first: a hover overrides their border)
.dark .button.menu-toggle {
  background: $dark-grey-light;
  border-color: $dark-grey;
}

// (.button: production builds load this CSS before the .button rules)
.button.menu-toggle {
  background: $white;
  border: 1px solid $light-grey-light;
  border-radius: 10px;
  color: var(--text);
  gap: 0.5em;
  padding: 0 0.4em 0 10px;

  &:hover,
  &.open {
    border-color: $green;
  }
}

.chevron {
  color: $green;
}

.menu-list {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: 0 2px 6px var(--box-shadow);
  display: flex;
  flex-direction: column;
  min-width: 100%;
  overflow: hidden;
  padding: 0.3em 0;
  position: absolute;
  right: 0;
  top: calc(100% + 4px);
  // above the mask that closes the menu
  z-index: 205;

  :deep(.button) {
    background: transparent;
    border: 0;
    border-radius: 0;
    color: var(--text);
    gap: 0.6em;
    height: auto;
    justify-content: flex-start;
    margin: 0;
    padding: 0.5em 0.9em;
    white-space: nowrap;

    &:hover {
      background: var(--background-selectable);
      border: 0;
    }

    .icon {
      margin: 0;
    }
  }
}
</style>
