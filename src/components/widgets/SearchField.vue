<template>
  <div class="flexrow search-field-wrapper" :class="{ focused }" @click="focus">
    <div class="flexrow-item">
      <search-icon class="search-icon" />
    </div>

    <div class="flexrow-item search-field">
      <label class="visuallyhidden" :for="fieldId">
        {{ t('main.search_query') }}
      </label>
      <input
        :id="fieldId"
        ref="inputRef"
        class="search-input"
        type="text"
        :placeholder="placeholder"
        @input="onSearchChange"
        @keyup.enter="onEnterPressed"
        @focus="focused = true"
        @blur="focused = false"
        v-model.trim="search"
        v-focus="focusOptions"
      />
    </div>

    <div class="flexrow-item erase-search">
      <span
        class="tag"
        role="button"
        tabindex="0"
        @click="clearSearch"
        @keydown.enter.prevent="clearSearch"
        @keydown.space.prevent="clearSearch"
      >
        x
      </span>
    </div>

    <div class="flexrow-item save-search" v-if="canSave">
      <button
        class="button save-button"
        :title="$t('main.search_query_add')"
        @click="onSaveClicked"
      >
        <save-icon class="icon is-small" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { SaveIcon, SearchIcon } from '@lucide/vue'
import { ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'

import func from '@/lib/func'

const { t } = useI18n()

const props = defineProps({
  placeholder: {
    type: String,
    default: ''
  },
  canSave: {
    type: Boolean,
    default: false
  },
  focusOptions: {
    type: Object
  }
})

const emit = defineEmits(['change', 'enter', 'save'])

const search = ref('')
const focused = ref(false)
const inputRef = ref(null)
const fieldId = useId()

// Debounced: every keystroke otherwise replays the full filter + sort
// pipeline of the list pages.
const emitChange = func.debounce(() => emit('change', search.value), 150)

const onSearchChange = () => {
  emitChange()
}

const onEnterPressed = () => {
  emit('enter', search.value)
}

const onSaveClicked = () => {
  if (search.value && props.canSave) {
    emit('save', search.value)
  }
}

const getValue = () => {
  return search.value
}

const setValue = value => {
  search.value = value
}

const focus = options => {
  inputRef.value?.focus(options)
}

const clearSearch = () => {
  search.value = ''
  // Immediate: clearing must not wait for the typing debounce.
  emit('change', '')
}

defineExpose({ getValue, setValue, focus, clearSearch })
</script>

<style lang="scss" scoped>
.dark {
  .button.save-button:hover {
    color: $white-grey;
  }

  .search-field-wrapper {
    border: 1px solid #666;

    &.focused {
      box-shadow: var(--shadow-md);
    }
  }

  .search-input::placeholder {
    color: $grey;
  }
}

.erase-search {
  cursor: pointer;
  margin: 0;
  padding: 0;
}

.search-field {
  margin-right: var(--space-1);
  // lets the input shrink in a narrow wrapper, instead of pushing the clear
  // button out of it
  min-width: 0;
  width: 100%;
}

.search-input {
  width: 100%;
  background: inherit;
  color: var(--text);
}

// The wrapper's focus-within green border is the focus indicator here;
// the global :focus-visible outline would double it.
.search-input:focus-visible {
  outline: none;
}

.search-icon {
  width: 20px;
  margin-top: 5px;
  color: var(--text);
}

.search-input::placeholder {
  color: $light-grey;
}

.save-search {
  margin-right: 0;
}

.save-search .button {
  margin-left: var(--space-2);
  border: 0;
  color: $grey-strong;
  padding-right: 0;
}

.save-search .button:hover {
  color: $dark-grey-light;
}

.button.save-button {
  background: transparent;
}

.search-field-wrapper {
  max-width: 420px;
  width: 100%;
  border: 1px solid #ddd;
  border-radius: var(--radius-pill);
  padding: var(--space-1) var(--space-4);
  margin-right: var(--space-4);
  transition:
    border 0.5s ease-in-out,
    box-shadow 0.5s ease-in-out;

  &.focused {
    border: 1px solid $green;
    box-shadow: var(--shadow-md);
  }
}

.search-field-wrapper:focus-within,
.search-field-wrapper:hover {
  border-color: $green;
}

@media screen and (max-width: 768px) {
  .search-input {
    width: 200px;
  }
}
</style>
