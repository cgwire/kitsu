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
  align-items: center;
  display: flex;
  position: relative;
}

.help-button {
  background: none;
  border: none;
  color: $light-grey;
  cursor: pointer;
  margin-top: 3px;
  padding: 0;

  &:hover,
  &:focus-visible {
    color: var(--text);
  }
}

.dark .help-button {
  color: $grey;

  &:hover,
  &:focus-visible {
    color: $white;
  }
}

.help-menu-mask {
  height: 100%;
  left: 0;
  position: fixed;
  top: 0;
  width: 100%;
  z-index: 1;
}

.help-menu {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 10px;
  box-shadow: 2px 3px 3px rgba(0, 0, 0, 0.2);
  margin: 0;
  min-width: 220px;
  padding: 10px;
  position: absolute;
  right: -8px;
  text-align: left;
  top: calc(100% + 12px);
  z-index: 2;

  li {
    list-style-type: none;
  }

  a,
  button {
    background: none;
    border: none;
    border-radius: 5px;
    color: var(--text-strong);
    cursor: pointer;
    display: block;
    font-size: 1.1em;
    padding: 0.2em 0.4em;
    text-align: left;
    width: 100%;

    &:hover,
    &:focus-visible {
      background: var(--background-hover);
    }
  }
}
</style>
