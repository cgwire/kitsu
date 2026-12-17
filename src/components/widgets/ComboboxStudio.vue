<template>
  <div>
    <label class="label" :id="labelId" v-if="label.length">
      {{ label }}
    </label>
    <div
      class="studio-combo"
      :class="{
        opened: showStudioList,
        rounded
      }"
      :style="{ width: `${width}px` }"
    >
      <div
        class="flexrow"
        role="combobox"
        :aria-labelledby="label.length ? labelId : undefined"
        tabindex="0"
        aria-haspopup="listbox"
        :aria-expanded="showStudioList"
        :aria-activedescendant="
          activeIndex > -1 ? optionId(activeIndex) : undefined
        "
        @click="toggleStudioList"
        @keydown="onKeydown"
      >
        <div class="selected-studio-line flexrow-item">
          <studio-name :studio="currentStudio" v-if="currentStudio" />
        </div>
        <chevron-down-icon class="down-icon flexrow-item" />
      </div>
      <div
        class="select-input"
        ref="listRef"
        role="listbox"
        :style="{
          'max-height': `${maxHeightSelectInput}px`,
          width: `${width}px`,
          top: rounded ? '30px' : '37px'
        }"
        v-if="showStudioList"
      >
        <div
          :id="optionId(index)"
          :key="studio.id"
          class="studio-line"
          role="option"
          :aria-selected="studio.id === currentStudio?.id"
          @click="selectStudio(studio)"
          v-for="(studio, index) in studioList"
        >
          <studio-name :studio="studio" />
        </div>
      </div>
    </div>
    <combobox-mask :displayed="showStudioList" @click="toggleStudioList" />
  </div>
</template>

<script setup>
import { ChevronDownIcon } from '@lucide/vue'
import { computed, ref, useId } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useCombobox } from '@/composables/combobox'
import { useComboboxKeyboard } from '@/composables/comboboxKeyboard'

import ComboboxMask from '@/components/widgets/ComboboxMask.vue'
import StudioName from '@/components/widgets/StudioName.vue'

const { t } = useI18n()
const store = useStore()

const props = defineProps({
  label: {
    default: '',
    type: String
  },
  maxHeightSelectInput: {
    default: 200,
    type: Number
  },
  rounded: {
    default: false,
    type: Boolean
  },
  modelValue: {
    default: '',
    type: String
  },
  width: {
    default: 250,
    type: Number
  },
  withEmptyChoice: {
    default: true,
    type: Boolean
  },
  allStudiosLabel: {
    default: false,
    type: Boolean
  }
})

const emit = defineEmits(['update:model-value'])

const {
  showList: showStudioList,
  toggle: toggleStudioList,
  select: selectStudio
} = useCombobox(emit)

const labelId = useId()
const listRef = ref(null)
const { activeIndex, onKeydown, optionId } = useComboboxKeyboard({
  isOpen: showStudioList,
  toggle: toggleStudioList,
  optionsLength: () => studioList.value.length,
  onSelect: index => selectStudio(studioList.value[index]),
  listRef
})

const studios = computed(() => store.getters.studios)
const studioMap = computed(() => store.getters.studioMap)

const studioList = computed(() => {
  const studiosCopy = [...studios.value]

  if (props.withEmptyChoice) {
    return [
      {
        color: '#aaa',
        id: null,
        name: props.allStudiosLabel
          ? t('studios.all_studios')
          : t('studios.no_studio')
      },
      ...studiosCopy
    ]
  }
  return studiosCopy
})

const currentStudio = computed(() => {
  if (!props.modelValue) {
    return studioList.value[0]
  }
  return (
    studioMap.value.get(props.modelValue) ??
    studioList.value.find(({ id }) => id === props.modelValue)
  )
})
</script>

<style lang="scss" scoped>
.dark {
  .select-input,
  .selected-studio-line,
  .studio-line,
  .studio-combo {
    color: var(--text);
    background: $dark-grey-light;
    border-color: $dark-grey;
  }

  .studio-line:hover {
    background: $dark-purple;
  }
}

.studio-combo {
  background: var(--background);
  border: 1px solid $light-grey-light;
  user-select: none;
  cursor: pointer;
  border-radius: var(--radius-md);
  margin: 0;
  max-width: 100%;
  padding: 0.15em;
  position: relative;

  &:hover {
    border: 1px solid $green;
  }

  &.opened {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }
}

// the gap the other combos leave between a mark and its label
.studio-combo :deep(.studio-name .name) {
  margin-left: var(--icon-gap);
}

.selected-studio-line {
  background: transparent;
  // 38px tall with the combo, the height its list opens under
  padding: 3px var(--space-1);
  flex: 1;
}

.studio-line {
  background: var(--background);
  cursor: pointer;
  padding: var(--space-1);
  margin: 0;

  &:hover {
    background: $purple;
  }
}

.down-icon {
  color: $green;
  cursor: pointer;
  width: 15px;
  min-width: 15px;
  margin-right: var(--space-1);
}

.select-input {
  background: var(--background);
  border-bottom-left-radius: var(--radius-md);
  border-bottom-right-radius: var(--radius-md);
  position: absolute;
  border: 1px solid $light-grey-light;
  z-index: $z-dropdown;
  margin-left: -1px;
  overflow-y: auto;
  left: 0;
}

.field .label {
  padding-top: 5px;
}

.rounded {
  border-radius: var(--radius-md);

  &.opened {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }

  .selected-studio-line {
    padding-top: 0;
    padding-bottom: 0;
    border-radius: var(--radius-pill);
  }
}
</style>
