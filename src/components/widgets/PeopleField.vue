<template>
  <div>
    <label class="label" v-if="label">
      {{ label }}
    </label>
    <div class="people-field" :class="{ small, wide }">
      <multiselect
        ref="multiselectRef"
        label="name"
        :allow-empty="clearable"
        :disabled="disabled"
        :internal-search="false"
        :max-height="listMaxHeight"
        :options="items"
        :multiple="multiple"
        :open-direction="openDirection"
        :placeholder="placeholder || $t('people.select_person')"
        :show-labels="false"
        :show-no-options="false"
        :show-no-results="false"
        track-by="id"
        @remove="onSelect"
        @search-change="onSearchChange"
        @select="onSelect"
        v-model="item"
      >
        <template #option="props">
          <assignation-item :item="props.option" :search="search" />
        </template>
        <template #noResult></template>
      </multiselect>
      <span
        class="clear-button"
        :title="$t('main.clear_selection')"
        role="button"
        tabindex="0"
        @click="clear"
        @keydown.enter.prevent="clear"
        @keydown.space.prevent="clear"
        v-if="hasSelection && clearable && !disabled"
      >
        <x-icon :size="12" />
      </span>
    </div>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { XIcon } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import Multiselect from 'vue-multiselect'
import 'vue-multiselect/dist/vue-multiselect.min.css'

import { buildNameIndex, buildPeopleIndex, indexSearch } from '@/lib/indexing'

import AssignationItem from '@/components/widgets/AssignationItem.vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  clearable: {
    type: Boolean,
    default: true
  },
  disabled: {
    type: Boolean,
    default: false
  },
  label: {
    type: String,
    default: null
  },
  // Max height of the people list, in px.
  listMaxHeight: {
    type: Number,
    default: 300
  },
  modelValue: {
    type: [Object, Array],
    default: null
  },
  multiple: {
    type: Boolean,
    default: false
  },
  // Side the people list opens on, 'above' or 'below'. Empty: the side with
  // room when the field gets the focus.
  openDirection: {
    type: String,
    default: ''
  },
  people: {
    type: Array,
    default: () => []
  },
  // Also match on the email address, not only on the name.
  searchEmail: {
    type: Boolean,
    default: false
  },
  placeholder: {
    type: String,
    default: ''
  },
  small: {
    type: Boolean,
    default: false
  },
  wide: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['select', 'update:model-value'])

// State
// --------------------------------------------------------------------------
const buildIndex = people =>
  props.searchEmail ? buildPeopleIndex(people) : buildNameIndex(people)

const multiselectRef = ref(null)
const index = ref(buildIndex(props.people))
const item = ref(null)
const items = ref(props.people)
const search = ref('')

// Computed
// --------------------------------------------------------------------------
const hasSelection = computed(() =>
  Array.isArray(item.value) ? item.value.length > 0 : Boolean(item.value)
)

// Functions
// --------------------------------------------------------------------------
const onSearchChange = s => {
  items.value = s?.length ? (indexSearch(index.value, [s]) ?? []) : props.people
  search.value = s
}

const onSelect = () => {
  emit('update:model-value', item.value)
  emit('select', item.value)
}

const clear = () => {
  item.value = props.multiple ? [] : null
  onSelect()
}

const focus = () => {
  multiselectRef.value.$el.focus()
}

// Watchers
// --------------------------------------------------------------------------
watch(
  () => props.people,
  () => {
    const findAgain = person => props.people.find(({ id }) => id === person.id)
    if (Array.isArray(item.value)) {
      item.value = item.value.map(findAgain).filter(Boolean)
    } else {
      item.value = item.value ? findAgain(item.value) : null
    }
    items.value = props.people
    index.value = buildIndex(props.people)
  }
)

watch(
  () => props.modelValue,
  () => {
    item.value = props.modelValue
  }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  items.value = props.people
  item.value = props.modelValue
  setTimeout(() => {
    item.value = props.modelValue
  }, 10)
})

defineExpose({ clear, focus })
</script>

<style lang="scss" scoped>
.people-field {
  max-width: 100%;
  position: relative;

  &:not(.wide) {
    width: 300px;
  }

  &.small {
    width: 200px;
  }

  .clear-button {
    color: var(--text);
    cursor: pointer;
    position: absolute;
    right: 4px;
    top: 0;
  }
}
</style>

<style lang="scss">
.multiselect {
  color: var(--text);
  font-size: inherit;

  &--active {
    z-index: 501;
  }

  &--disabled {
    background: none;
  }

  .multiselect__input,
  .multiselect__single {
    background: none;
    padding: 0;
    font-size: inherit;
    color: inherit;
  }

  .multiselect__input::placeholder {
    color: var(--text-placeholder);
  }
  .multiselect__placeholder {
    color: var(--text-placeholder);
    padding-top: 0;
  }

  .multiselect__select {
    display: none;
  }

  .multiselect__tags {
    border-radius: var(--radius-md);
    border: 1px solid var(--border);
    padding-left: var(--space-3);
    padding-right: var(--space-3);
    min-height: var(--control-height);

    &:active,
    &:hover,
    &:focus {
      border: 1px solid $green;
    }
  }

  .multiselect__content-wrapper {
    border: 1px solid var(--border);
    border-bottom-left-radius: var(--radius-md);
    border-bottom-right-radius: var(--radius-md);
  }

  .multiselect__element {
    border-bottom: 1px solid var(--border);
  }

  .multiselect__option--highlight {
    background: var(--background-selectable);
    color: inherit;
  }

  .multiselect__option--selected {
    background: var(--background-selected);
    color: inherit;
    font-weight: inherit;
  }

  .dark & {
    .multiselect__content-wrapper,
    .multiselect__element,
    .multiselect__tags {
      background-color: $dark-grey-light;
    }
  }
}
</style>
