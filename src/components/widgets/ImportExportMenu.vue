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
.dark {
  .button.menu-toggle,
  .menu-list {
    background: $dark-grey-light;
    border-color: $dark-grey;
  }

  .menu-list :deep(.button) {
    border-color: $dark-grey;

    &:hover {
      background: $dark-purple;
    }
  }
}

.button.menu-toggle {
  background: $white;
  border: 1px solid $light-grey-light;
  border-radius: var(--radius-md);
  color: var(--text);
  gap: var(--icon-gap);
  padding: 0 var(--space-1) 0 10px;

  &:hover {
    border-color: $green;
  }

  &.open {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }
}

.chevron {
  color: $green;
}

// The list of the comboboxes beside it: hung on the toggle, which it runs
// past on the left.
.menu-list {
  background: var(--background);
  border: 1px solid $light-grey-light;
  border-radius: var(--radius-lg) 0 var(--radius-lg) var(--radius-lg);
  display: flex;
  flex-direction: column;
  min-width: 100%;
  overflow: hidden;
  position: absolute;
  right: 0;
  top: calc(100% - 1px);
  z-index: $z-sidebar;

  :deep(.button) {
    background: transparent;
    border: 0;
    border-bottom: 1px solid $light-grey-light;
    border-radius: 0;
    color: var(--text);
    gap: var(--icon-gap);
    height: auto;
    justify-content: flex-start;
    margin: 0;
    padding: var(--space-3);
    white-space: nowrap;

    &:last-child {
      border-bottom: 0;
    }

    &:hover {
      background: $purple;
    }

    .icon {
      margin: 0;
    }
  }
}
</style>
