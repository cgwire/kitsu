<template>
  <div class="help-menu-wrapper" @keydown.escape="closeMenu(true)">
    <a
      class="help-button"
      :title="$t('main.documentation')"
      :href="helpPageUrl"
      target="_blank"
      v-if="!tourId"
    >
      <help-circle-icon />
    </a>

    <template v-else>
      <button
        ref="button"
        class="help-button"
        data-tour="help"
        type="button"
        aria-haspopup="menu"
        :aria-expanded="isOpen"
        :title="$t('tours.help')"
        @click="isOpen = !isOpen"
      >
        <help-circle-icon />
      </button>
      <div class="help-menu-mask" @click="closeMenu()" v-if="isOpen"></div>
      <ul class="help-menu" role="menu" v-if="isOpen">
        <li role="none">
          <a
            role="menuitem"
            :href="helpPageUrl"
            target="_blank"
            @click="closeMenu()"
          >
            {{ $t('main.documentation') }}
          </a>
        </li>
        <li role="none" v-if="!isRunning">
          <button role="menuitem" type="button" @click="onTourClicked">
            {{ tourLabel }}
          </button>
        </li>
        <li role="none" v-if="areToursOff">
          <button role="menuitem" type="button" @click="onTurnOnClicked">
            {{ $t('tours.turn_on') }}
          </button>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup>
import { HelpCircleIcon } from '@lucide/vue'
import { computed, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import { useHelpPageUrl } from '@/composables/helpPage'
import { useCurrentTour } from '@/composables/tour'

const { locale, t } = useI18n()

// State
// --------------------------------------------------------------------------

const buttonRef = useTemplateRef('button')
const isOpen = ref(false)

// Computed
// --------------------------------------------------------------------------

const helpPageUrl = useHelpPageUrl(locale)
const { areToursOff, isRunning, startTour, status, tourId, turnOnTours } =
  useCurrentTour()

const tourLabel = computed(() => {
  if (status.value === 'paused') return t('tours.resume')
  if (status.value === 'done') return t('tours.restart')
  return t('tours.start')
})

// Functions
// --------------------------------------------------------------------------

const closeMenu = (isFocusBack = false) => {
  isOpen.value = false
  if (isFocusBack) buttonRef.value?.focus()
}

const onTourClicked = () => {
  closeMenu()
  startTour()
}

const onTurnOnClicked = () => {
  closeMenu()
  turnOnTours()
}
</script>

<style lang="scss" scoped>
.help-menu-wrapper {
  position: relative;

  // (the wrapper outweighs the link color of the items of the topbar)
  .help-button {
    background: none;
    border: 0;
    color: $light-grey;
    cursor: pointer;
    display: flex;
    padding: 0;

    &:hover {
      color: var(--text);
    }

    .dark & {
      color: $grey;

      &:hover {
        color: $white;
      }
    }
  }
}

.help-menu-mask {
  inset: 0;
  position: fixed;
  z-index: 1;
}

.help-menu {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  margin: 0;
  min-width: 220px;
  padding: var(--space-1);
  position: absolute;
  right: 0;
  text-align: left;
  top: calc(100% - var(--space-1));
  z-index: 2;

  li {
    list-style-type: none;
  }

  a,
  button {
    background: none;
    border: 0;
    border-radius: var(--radius-md);
    color: var(--text);
    cursor: pointer;
    display: block;
    font-family: inherit;
    font-size: var(--font-size-md);
    padding: var(--space-2) var(--space-3);
    text-align: left;
    white-space: nowrap;
    width: 100%;

    &:hover {
      background: var(--background-hover);
      color: var(--text-strong);
    }
  }
}
</style>
