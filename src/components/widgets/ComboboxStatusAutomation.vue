<template>
  <div
    :class="{
      field: withMargin,
      'field--narrow': narrow
    }"
  >
    <label class="label" :id="labelId" v-if="label.length > 0">
      {{ label }}
    </label>
    <div class="status-automation-combo">
      <div
        class="flexrow"
        role="combobox"
        :aria-labelledby="label.length > 0 ? labelId : undefined"
        :aria-label="ariaLabel || undefined"
        tabindex="0"
        aria-haspopup="listbox"
        :aria-expanded="showStatusAutomationsList"
        :aria-activedescendant="
          activeIndex > -1 ? optionId(activeIndex) : undefined
        "
        @click="toggleStatusAutomationsList"
        @keydown="onKeydown"
      >
        <div class="selected-status-automation-line flexrow-item">
          <status-automation-item
            :status-automation="currentStatusAutomation"
            v-if="currentStatusAutomation"
          />
          <span class="tag ml05 mt05 mb05" v-else-if="addPlaceholder">
            {{ $t('status_automations.add_status_automation_placeholder') }}
          </span>
        </div>
        <chevron-down-icon class="down-icon flexrow-item" />
      </div>
      <div
        class="select-input"
        ref="listRef"
        role="listbox"
        v-if="showStatusAutomationsList"
      >
        <div
          :id="optionId(index)"
          :key="statusAutomation.id"
          class="status-automation-line"
          role="option"
          :aria-selected="statusAutomation.id === currentStatusAutomation?.id"
          @click="selectStatusAutomation(statusAutomation)"
          v-for="(statusAutomation, index) in statusAutomationsList"
        >
          <status-automation-item
            :status-automation="statusAutomation"
            v-if="statusAutomation"
          />
        </div>
      </div>
    </div>
    <combobox-mask
      :displayed="showStatusAutomationsList"
      @click="toggleStatusAutomationsList"
    />
  </div>
</template>

<script setup>
import { ChevronDownIcon } from '@lucide/vue'
import { computed, ref, useId } from 'vue'
import { useStore } from 'vuex'

import { useCombobox } from '@/composables/combobox'
import { useComboboxKeyboard } from '@/composables/comboboxKeyboard'

import ComboboxMask from '@/components/widgets/ComboboxMask.vue'
import StatusAutomationItem from '@/components/widgets/StatusAutomationItem.vue'

const store = useStore()

const props = defineProps({
  label: {
    default: '',
    type: String
  },
  // Names the combobox when it shows no label.
  ariaLabel: {
    default: '',
    type: String
  },
  statusAutomationsList: {
    default: () => [],
    type: Array
  },
  modelValue: {
    default: '',
    type: String
  },
  narrow: {
    default: false,
    type: Boolean
  },
  withMargin: {
    default: true,
    type: Boolean
  },
  addPlaceholder: {
    default: false,
    type: Boolean
  }
})

const emit = defineEmits(['update:model-value'])

const {
  showList: showStatusAutomationsList,
  toggle: toggleStatusAutomationsList,
  select: selectStatusAutomation
} = useCombobox(emit)

const labelId = useId()
const listRef = ref(null)
const { activeIndex, onKeydown, optionId } = useComboboxKeyboard({
  isOpen: showStatusAutomationsList,
  toggle: toggleStatusAutomationsList,
  optionsLength: () => props.statusAutomationsList.length,
  onSelect: index => selectStatusAutomation(props.statusAutomationsList[index]),
  listRef
})

const statusAutomationMap = computed(() => store.getters.statusAutomationMap)

const currentStatusAutomation = computed(() => {
  if (props.modelValue) {
    return statusAutomationMap.value.get(props.modelValue)
  } else {
    return props.statusAutomationsList[0]
  }
})
</script>

<style lang="scss" scoped>
.dark {
  .select-input,
  .status-automation-line,
  .status-automation-combo {
    background: $dark-grey-light;
    border-color: $dark-grey;
  }

  .status-automation-line:hover {
    background: $dark-purple;
  }
}

.status-automation-combo {
  background: $white;
  border: 1px solid $light-grey-light;
  border-radius: var(--radius-lg);
  user-select: none;
  cursor: pointer;
  margin: 0;
  margin-top: 1px;
  vertical-align: middle;
  position: relative;
}

.status-automation-combo:hover {
  border: 1px solid $green;
}

.field--narrow .status-automation-combo {
  padding: 0;
  margin: 0;
}

.selected-status-automation-line {
  text-transform: uppercase;
  flex: 1;
}

.status-automation-line {
  background: $white;
  cursor: pointer;
  margin: 0;
  text-transform: uppercase;

  &:hover {
    background: $purple;
  }
}

.down-icon {
  width: 15px;
  min-width: 15px;
  margin-right: var(--space-1);
  color: $green;
  cursor: pointer;
}

.select-input {
  background: $white;
  position: absolute;
  border: 1px solid $light-grey-light;
  border-bottom-left-radius: var(--radius-lg);
  border-bottom-right-radius: var(--radius-lg);
  // The part extending past the combo needs its own rounding.
  border-top-right-radius: var(--radius-lg);
  z-index: $z-dropdown;
  margin-left: -1px;
  max-height: 180px;
  top: calc(100% + 3px);
  left: 0;
  // As wide as its longest row, up to the settings block, since the .tab of
  // SettingsLayout clips it: the conditions wrap past that.
  width: max-content;
  min-width: calc(100% + 2px);
  max-width: calc(100vw - 349px);
  overflow-y: auto;
}

.field .label {
  padding-top: 5px;
}
</style>
