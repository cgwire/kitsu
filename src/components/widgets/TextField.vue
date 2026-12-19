<template>
  <div class="field" :class="{ 'is-inline': isInline }">
    <label class="label" :for="fieldId" v-if="label">{{ label }}</label>
    <label class="visuallyhidden" :for="fieldId" v-else-if="placeholder">
      {{ placeholder }}
    </label>
    <label class="label empty-label" v-if="emptyLabel">&nbsp;</label>
    <p
      class="control"
      :class="{
        'is-inline': isInline,
        flexrow: !isInline
      }"
    >
      <input
        :id="fieldId"
        ref="inputRef"
        :class="['input', 'flexrow-item', { errored }, inputClass]"
        :autocomplete="autocomplete"
        :aria-describedby="describedBy"
        :aria-invalid="errored"
        :disabled="disabled"
        :maxlength="maxlength"
        :min="type === 'number' ? min || 0 : undefined"
        :max="max || undefined"
        :placeholder="placeholder"
        :readonly="readonly"
        :required="required"
        :step="type === 'number' ? step || 'any' : undefined"
        :type="type"
        :value="getFieldValue()"
        @change="trimField()"
        @input="updateValue()"
        @keydown.enter="onEnterDown"
        @keyup.enter="onEnterUp"
      />
      <button
        class="button flexrow-item"
        @click="emitEnter()"
        v-if="buttonLabel"
      >
        {{ buttonLabel }}
      </button>
      <span class="unit flexrow-item" v-if="unitLabel">
        {{ unitLabel }}
      </span>
    </p>
    <p class="help" :id="descriptionId" v-if="description">
      {{ description }}
    </p>
    <p class="error" :id="errorId" v-if="errored">
      {{ errorText }}
    </p>
  </div>
</template>

<script setup>
import { computed, ref, useId } from 'vue'

import { isSendingEnter } from '@/lib/keyboard'
import { isNumberTyped } from '@/lib/number'

const props = defineProps({
  autocomplete: {
    type: String
  },
  description: {
    default: '',
    type: String
  },
  disabled: {
    default: false,
    type: Boolean
  },
  label: {
    type: String
  },
  modelModifiers: {
    default: () => ({})
  },
  modelValue: {
    type: [String, Number]
  },
  placeholder: {
    type: [String, Number]
  },
  type: {
    type: String
  },
  inputClass: {
    default: '',
    type: String
  },
  buttonLabel: {
    type: String
  },
  min: {
    default: 0,
    type: Number
  },
  max: {
    type: Number
  },
  maxlength: {
    type: Number
  },
  step: {
    type: Number
  },
  isInline: {
    default: false,
    type: Boolean
  },
  errored: {
    default: false,
    type: Boolean
  },
  errorText: {
    default: '',
    type: String
  },
  emptyLabel: {
    default: false,
    type: Boolean
  },
  readonly: {
    default: false,
    type: Boolean
  },
  required: {
    default: false,
    type: Boolean
  },
  unitLabel: {
    type: String
  }
})

const emit = defineEmits(['enter', 'update:model-value'])

const fieldId = useId()
const descriptionId = `${fieldId}-description`
const errorId = `${fieldId}-error`
const inputRef = ref(null)
let isEnterPressed = false

const describedBy = computed(
  () =>
    [props.description && descriptionId, props.errored && errorId]
      .filter(Boolean)
      .join(' ') || undefined
)

const getInputValue = () => {
  const input = inputRef.value
  if (props.type === 'number') {
    return !isNaN(input.valueAsNumber) ? input.valueAsNumber : null
  } else {
    if (props.modelModifiers.trim && typeof input.value === 'string') {
      return input.value.trim()
    }
    return input.value
  }
}

// A number field keeps the text typed while it reads as the model value,
// as v-model does: written back from the number, "2.0" turned into "2", and
// typing 5 next gave 25. A leading zero is still dropped. A trimmed field
// being typed in keeps the spaces at its ends, as v-model.trim does: written
// back, "Layout 2D" with its "2D" deleted lost the space before it.
const getFieldValue = () => {
  const input = inputRef.value
  const isTyped =
    props.type === 'number'
      ? input && isNumberTyped(input, props.modelValue)
      : props.modelModifiers.trim &&
        input === document.activeElement &&
        input.value.trim() === props.modelValue
  return isTyped ? input.value : props.modelValue
}

const emitEnter = () => {
  emit('enter', getInputValue())
}

// Only a press made in the field counts: the key that opens a modal comes up
// in the field the modal focuses, and can repeat there while held. The Enter
// that confirms a word typed with an input method does not count either.
const onEnterDown = event => {
  if (isSendingEnter(event)) isEnterPressed = true
}

const onEnterUp = () => {
  if (isEnterPressed) emitEnter()
  isEnterPressed = false
}

// Leaving the field drops the spaces at its ends, as v-model.trim does: the
// page holds the value without them, and nothing redraws the field.
const trimField = () => {
  if (props.modelModifiers.trim) {
    inputRef.value.value = inputRef.value.value.trim()
  }
}

const updateValue = () => {
  emit('update:model-value', getInputValue())
}

const focus = () => {
  inputRef.value.focus()
}

const select = () => {
  inputRef.value.select()
}

const checkValidity = () => {
  return inputRef.value.checkValidity()
}

defineExpose({ focus, select, checkValidity })
</script>
<style lang="scss" scoped>
.input.is-size-2 {
  width: 3rem;
}

.input.is-size-3 {
  width: 3.5rem;
}

.input.is-size-4 {
  width: 5rem;
}

.input.is-small {
  height: 2rem;
  font-size: var(--font-size-md);
  padding: 0 var(--space-2);
}

input.input {
  font-size: var(--font-size-lg);
  border-radius: var(--radius-md);
}
input.input.thin {
  height: 2.4em;
}

.flexrow-item {
  margin: 0;
}

.button {
  font-size: var(--font-size-lg);
  margin-left: var(--space-2);
}

.unit {
  margin-left: var(--space-2);
}

.help {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  margin-top: var(--space-1);
}

.input:invalid,
.input.errored {
  border-color: $red;
}

input[type='number']::-webkit-outer-spin-button,
input[type='number']::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
input[type='number'] {
  -moz-appearance: textfield;
}

// A date keeps the width of its value, not the one of the form.
input[type='date'] {
  width: auto;
}

.empty-label {
  opacity: 0;
}
</style>
