<template>
  <button
    class="side-panel-close"
    type="button"
    :aria-label="$t('main.close')"
    :title="$t('main.close')"
  >
    <x-icon :size="20" />
  </button>
</template>

<script setup>
/*
 * The cross that closes a side panel on a phone, where the panel takes the
 * whole screen. It floats at the top right of the side column, which has to
 * be positioned, in the place of the cross of the action bar when the panel
 * has one. Put it first in the column: the click goes to the page.
 */
import { XIcon } from '@lucide/vue'
</script>

<style lang="scss" scoped>
// Hidden where the panel sits beside the page. A page whose panel is a
// drawer on wider screens shows it there: display: flex.
.side-panel-close {
  align-items: center;
  background: var(--background);
  border: 0;
  border-radius: 50%;
  box-shadow: var(--shadow-sm);
  color: var(--text);
  cursor: pointer;
  display: none;
  flex: none;
  height: 36px;
  justify-content: center;
  padding: 6px;
  position: absolute;
  right: 8px;
  top: 10px;
  width: 36px;
  // over the pinned head of the task panel, at 102
  z-index: 103;

  &:hover {
    background: var(--background-hover);
  }
}

// In an action bar it is one of its icons, without the disc of a floating
// button. Browsers older than :has() (Safari 15.3, Firefox 120) keep the disc.
.side-panel-close:has(~ .side-wrapper .action-topbar) {
  background: transparent;
  border-radius: var(--radius-md);
  box-shadow: none;
  right: var(--space-1);
  top: 4px;
  transition: background-color var(--duration-fast) ease;

  &:hover {
    background: var(--background-hover);
  }

  svg {
    height: 24px;
    width: 24px;
  }
}

@media screen and (max-width: 768px) {
  .side-panel-close {
    display: flex;
  }

  // one cross per panel: the one of the action bar keeps its place, as wide
  // as this one over it
  .side-panel-close ~ :deep(.side-wrapper .clear-selection) {
    min-width: 36px;
    visibility: hidden;
  }

  // Without the bar of the actions, the title of the panel is beside the cross
  .side-panel-close
    ~ :deep(.side-wrapper .task-info > :first-child .header-title) {
    padding-right: 40px;
  }
}
</style>
