<template>
  <div>
    <div
      class="combo"
      :class="{
        open: showList,
        reversed: isReversed || openUp,
        thin
      }"
      ref="select"
    >
      <!-- Chromium names no combobox by a title that repeats its text. -->
      <div
        class="flexrow"
        :title="title"
        role="combobox"
        :aria-label="ariaLabel || title || undefined"
        tabindex="0"
        aria-haspopup="listbox"
        :aria-expanded="showList"
        :aria-activedescendant="
          activeIndex > -1 ? optionId(activeIndex) : undefined
        "
        @click="toggleList()"
        @keydown="onKeydown"
      >
        <slot name="icon" />
        <div class="selected-line mr05 ellipsis nowrap">
          {{ title }}
        </div>
        <chevron-down-icon class="down-icon flexrow-item" />
      </div>
      <!-- Out of the list cells, which clip their overflow. -->
      <teleport to="#theme-popups" :disabled="!teleported">
        <div
          ref="list"
          class="select-input"
          :class="{ 'align-right': alignRight, teleported }"
          :style="listStyle"
          role="listbox"
          aria-multiselectable="true"
          v-if="showList"
        >
          <div
            :key="sectionIndex"
            :role="section.title ? 'group' : 'none'"
            :aria-labelledby="
              section.title ? groupTitleId(sectionIndex) : undefined
            "
            v-for="(section, sectionIndex) in optionSections"
          >
            <div
              :id="groupTitleId(sectionIndex)"
              class="option-group-title"
              role="presentation"
              v-if="section.title"
            >
              {{ section.title }}
            </div>
            <!-- the label of the switch is hidden from assistive
            technologies, read once through the switch: name the option
            itself -->
            <div
              :id="optionId(index)"
              :key="option.value"
              class="option-line flexrow"
              role="option"
              :aria-label="$slots.option ? undefined : option.label"
              :aria-selected="!!modelValue[option.value]"
              @click="onUpdateValue(option.value)"
              v-for="{ option, index } in section.options"
            >
              <toggle-button
                :label="$slots.option ? '' : option.label"
                :model-value="!!modelValue[option.value]"
              />
              <span class="ml05" v-if="$slots.option">
                <slot name="option" :option="option" />
              </span>
            </div>
          </div>
        </div>
      </teleport>
    </div>
    <div
      class="c-mask"
      :class="{
        'is-active': showList
      }"
      @click="toggleList()"
    ></div>
  </div>
</template>

<script setup>
import { ChevronDownIcon } from '@lucide/vue'
import { computed, nextTick, ref, useId } from 'vue'

import { useComboboxKeyboard } from '@/composables/comboboxKeyboard'
import { getPopupStyle } from '@/lib/popup'

import ToggleButton from '@/components/widgets/ToggleButton.vue'

const MAX_VISIBLE_OPTIONS = 7

const emit = defineEmits(['change', 'update:model-value'])

const props = defineProps({
  // Names the combobox in place of a title that sums up the selection.
  ariaLabel: {
    type: String,
    default: ''
  },
  isReversed: {
    type: Boolean,
    default: false
  },
  modelValue: {
    type: Object,
    default: () => ({})
  },
  options: {
    type: Array,
    default: () => []
  },
  teleported: {
    type: Boolean,
    default: false
  },
  thin: {
    type: Boolean,
    default: false
  },
  title: {
    type: String,
    default: ''
  }
})

const lastScrollPosition = ref(0)
const list = ref(null)
const showList = ref(false)
const select = ref(null)
const alignRight = ref(false)
const openUp = ref(false)
const listStyle = ref({})

const optionList = computed(() => {
  return props.isReversed ? props.options.slice().reverse() : props.options
})

// Consecutive options of a group share one title, and each keeps its index
// in the whole list: the keyboard counts the options only.
const optionSections = computed(() =>
  optionList.value.reduce((sections, option, index) => {
    const title = option.group || ''
    const lastSection = sections[sections.length - 1]
    if (lastSection && lastSection.title === title) {
      lastSection.options.push({ option, index })
    } else {
      sections.push({ title, options: [{ option, index }] })
    }
    return sections
  }, [])
)

const groupIdPrefix = useId()
const groupTitleId = sectionIndex => `${groupIdPrefix}-group-${sectionIndex}`

// Placed once rendered: its size depends on its options.
const placeTeleportedList = () => {
  const { width, height } = list.value.getBoundingClientRect()
  const { bottom, left, maxHeight, top } = getPopupStyle(
    select.value.getBoundingClientRect(),
    { width, height },
    { width: window.innerWidth, height: window.innerHeight },
    -1 // drawn attached to the combo, over its border
  )
  listStyle.value = {
    bottom,
    left,
    // Also capped at the list height: it overrides the CSS max height.
    maxHeight: `${Math.min(parseFloat(maxHeight), height)}px`,
    top
  }
}

const toggleList = () => {
  if (showList.value) {
    lastScrollPosition.value = list.value?.scrollTop || 0
  }
  showList.value = !showList.value
  if (showList.value) {
    // Reset before measuring: a list already flipped always fits.
    alignRight.value = false
    openUp.value = false
    listStyle.value = {}
    nextTick(() => {
      // Measured after the first default-position paint: the list size is
      // only known once its options are rendered.
      const rect = list.value?.getBoundingClientRect()
      if (props.teleported) {
        if (rect) placeTeleportedList()
      } else {
        alignRight.value = !!rect && rect.right > window.innerWidth
        if (rect && rect.bottom > window.innerHeight) {
          const comboTop = select.value.getBoundingClientRect().top
          openUp.value = comboTop >= rect.height
        }
      }
      const top =
        lastScrollPosition.value ||
        (props.isReversed && list.value?.scrollHeight) ||
        0
      list.value?.scrollTo?.({ top })
    })
  }
}

const onUpdateValue = key => {
  const value = !props.modelValue[key]
  emit('update:model-value', {
    ...props.modelValue,
    [key]: value
  })
  emit('change', { key, value })
}

const { activeIndex, onKeydown, optionId } = useComboboxKeyboard({
  isOpen: showList,
  toggle: toggleList,
  optionsLength: () => optionList.value.length,
  onSelect: index => onUpdateValue(optionList.value[index].value),
  listRef: list
})
</script>

<style lang="scss" scoped>
.dark {
  .select-input,
  .selected-line,
  .option-line,
  .combo {
    color: var(--text);
    background: $dark-grey-light;
    border-color: $dark-grey;
  }

  .option-line:hover {
    background: $dark-purple;
  }
}

.combo {
  background: $white;
  border: 1px solid $light-grey-light;
  border-radius: var(--radius-md);
  user-select: none;
  cursor: pointer;
  display: inline-block;
  margin: 0;
  margin-top: 1px;
  max-width: 400px;
  padding: var(--space-2);
  position: relative;
  vertical-align: middle;

  &.open {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
  }

  &:hover {
    border: 1px solid $green;
  }
}

.option-line {
  background: $white;
  border-bottom: 1px solid $light-grey-light;
  cursor: pointer;
  margin: 0;
  padding: var(--space-3);
  min-width: 250px;

  &:hover {
    background: $purple;
  }
}

// Like the field labels: a caption, not an option
.option-group-title {
  border-bottom: 1px solid var(--border);
  color: var(--text-alt);
  cursor: default;
  font-size: var(--font-size-2xs);
  font-weight: 600;
  letter-spacing: 1px;
  padding: var(--space-3) var(--space-3) var(--space-1);
  text-transform: uppercase;
  white-space: nowrap;
}

.down-icon {
  width: 15px;
  min-width: 15px;
  margin-right: var(--space-1);
  color: $green;
}

.select-input {
  background: var(--background);
  border: 1px solid $light-grey-light;
  border-bottom-left-radius: var(--radius-lg);
  border-bottom-right-radius: var(--radius-lg);
  border-top-right-radius: var(--radius-lg);
  left: 0;
  margin-left: -1px;
  // Each row: its padding twice + 1.5em line-height + 1px border
  max-height: calc(
    v-bind(MAX_VISIBLE_OPTIONS) * (var(--space-3) * 2 + 1.5em + 1px) + 2px
  );
  overflow-x: hidden;
  overflow-y: auto;
  position: absolute;
  width: inherit;
  top: 38px;
  z-index: $z-over-modal;

  .option-line {
    padding-right: var(--space-1);
    white-space: nowrap;
  }

  &.align-right {
    border-top-left-radius: var(--radius-lg);
    border-top-right-radius: 0;
    left: auto;
    margin-left: 0;
    margin-right: -1px;
    right: 0;
  }

  &.teleported {
    margin-left: 0;
    position: fixed;
    top: auto;
  }
}

.c-mask {
  z-index: $z-mask;
}

.thin {
  height: 34px;
  padding: 4px 0 3px 10px;
  margin-bottom: 3px;

  .select-input {
    top: 30px;
  }
}

.reversed {
  &.open {
    border-top-left-radius: 0;
    border-top-right-radius: 0;
    border-bottom-left-radius: var(--radius-lg);
    border-bottom-right-radius: var(--radius-lg);
  }

  .select-input {
    border-top-left-radius: var(--radius-lg);
    border-top-right-radius: var(--radius-lg);
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
    bottom: 100%;
    top: auto;

    &.align-right {
      border-bottom-left-radius: var(--radius-lg);
    }
  }
}
</style>
