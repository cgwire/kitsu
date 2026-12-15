<template>
  <div
    class="public-page-settings"
    :style="{ right: `calc(var(--space-3) + ${scrollbarWidth}px)` }"
  >
    <label class="language" :title="$t('profile.language')">
      <select
        class="language-select"
        :aria-label="$t('profile.language')"
        :value="currentLanguage.value"
        @change="onLanguageChange"
      >
        <option
          :key="language.value"
          :value="language.value"
          v-for="language in sortedLanguages"
        >
          {{ language.native }}
        </option>
      </select>
      <span class="setting">
        <languages-icon :size="16" />
        <chevron-down-icon class="chevron" :size="14" />
      </span>
    </label>
    <button
      class="theme-button"
      type="button"
      role="switch"
      :aria-checked="isDarkTheme"
      :aria-label="$t('main.dark_theme')"
      :title="$t('main.dark_theme')"
      @click="toggleDarkTheme"
    >
      <span class="theme-knob">
        <moon-icon :size="12" v-if="isDarkTheme" />
        <sun-icon :size="12" v-else />
      </span>
    </button>
  </div>
</template>

<script setup>
import { ChevronDownIcon, LanguagesIcon, MoonIcon, SunIcon } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useStore } from 'vuex'

import lang, { currentLanguage, languages } from '@/lib/lang'

// Only the native names show here. A fixed collation keeps one order whatever
// the language of the browser.
const sortedLanguages = [...languages].sort((a, b) =>
  a.native.localeCompare(b.native, 'en')
)

// Composables
// --------------------------------------------------------------------------

const store = useStore()

// State
// --------------------------------------------------------------------------

// The body scrolls the public pages, under these fixed settings: they keep
// clear of its scrollbar.
const scrollbarWidth = ref(0)
let bodyObserver = null

// Computed
// --------------------------------------------------------------------------

const isDarkTheme = computed(() => store.getters.isDarkTheme)

// Functions
// --------------------------------------------------------------------------

const onLanguageChange = event => lang.pickLocale(event.target.value)

const toggleDarkTheme = () => store.dispatch('toggleDarkTheme')

const updateScrollbarWidth = () => {
  scrollbarWidth.value = document.body.offsetWidth - document.body.clientWidth
}

// Lifecycle
// --------------------------------------------------------------------------

// The content box of the body narrows when its scrollbar shows.
onMounted(() => {
  updateScrollbarWidth()
  bodyObserver = new ResizeObserver(updateScrollbarWidth)
  bodyObserver.observe(document.body)
})

onBeforeUnmount(() => bodyObserver?.disconnect())
</script>

<style lang="scss" scoped>
.public-page-settings {
  align-items: center;
  display: flex;
  gap: var(--space-2);
  position: fixed;
  top: var(--space-3);
  z-index: 10;
}

.setting {
  align-items: center;
  border-radius: var(--radius-sm);
  color: var(--text-strong);
  cursor: pointer;
  display: flex;
  font-size: var(--font-size-xs);
  gap: 4px;
  height: 2.2em;
  padding: 0 var(--space-2);
}

.language:hover .setting {
  background: var(--background-hover);
}

// Green on hover, as the chevrons of the comboboxes and the border of the
// theme switch.
.chevron {
  transition: color var(--duration-fast) ease;
}

.language:hover .chevron {
  color: $green;
}

.theme-button {
  background: var(--background-hover);
  border: 1px solid var(--border-alt);
  border-radius: var(--radius-lg);
  cursor: pointer;
  height: 22px;
  padding: 0;
  position: relative;
  transition: border-color var(--duration-slow);
  width: 40px;

  &:hover {
    border-color: $green;
  }

  &:focus-visible {
    outline: 2px solid var(--text-selected);
    outline-offset: 1px;
  }
}

.theme-knob {
  align-items: center;
  background: var(--background);
  border-radius: 50%;
  box-shadow: var(--shadow-sm);
  color: var(--text);
  display: flex;
  height: 18px;
  justify-content: center;
  left: 1px;
  position: absolute;
  top: 1px;
  transition: transform var(--duration-slow);
  width: 18px;

  .dark & {
    transform: translateX(18px);
  }
}

.language {
  display: block;
  position: relative;
}

// The native list opens from the whole control, so it works with a keyboard,
// on a phone, and with a screen reader, in the colors of the theme. iOS zooms
// in on a focused field under 16px.
.language-select {
  background: var(--background);
  cursor: pointer;
  font-size: var(--font-size-lg);
  height: 100%;
  inset: 0;
  opacity: 0;
  position: absolute;
  width: 100%;

  &:focus-visible + .setting {
    outline: 2px solid var(--text-selected);
    outline-offset: 1px;
  }
}
</style>
