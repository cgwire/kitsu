<template>
  <span
    class="bool-field flexrow"
    :class="{
      field: isField,
      'is-true': localValue,
      small: isSmall
    }"
    :aria-disabled="disabled || null"
    :aria-pressed="localValue ? 'true' : 'false'"
    :disabled="disabled || null"
    role="button"
    :tabindex="disabled ? -1 : 0"
    @click="onClick"
    @keydown.enter.prevent="onClick"
    @keydown.space.prevent="onClick"
  >
    <span class="icon-wrapper flexrow-item">
      <check-icon
        class="true"
        aria-hidden="true"
        :size="12"
        :stroke-width="3"
        v-if="localValue"
      />
      <x-icon
        class="false"
        aria-hidden="true"
        :size="12"
        :stroke-width="3"
        v-else
      />
    </span>
    <span class="flexrow-item">
      {{ label }}
    </span>
  </span>
</template>

<script setup>
import { CheckIcon, XIcon } from '@lucide/vue'
import { ref, watch } from 'vue'

const props = defineProps({
  label: {
    default: '',
    type: String
  },
  modelValue: {
    default: 'false',
    type: String
  },
  disabled: {
    default: false,
    type: Boolean
  },
  isField: {
    default: false,
    type: Boolean
  },
  isSmall: {
    default: false,
    type: Boolean
  }
})

const emit = defineEmits(['click', 'update:model-value'])

const localValue = ref(false)

const emitValue = () => {
  emit('update:model-value', localValue.value ? 'true' : 'false')
}

const onClick = () => {
  if (props.disabled) return
  localValue.value = !localValue.value
  emit('click', localValue.value ? 'true' : 'false')
  emitValue()
}

watch(
  () => props.modelValue,
  () => {
    localValue.value = props.modelValue === 'true'
  },
  { immediate: true }
)

watch(localValue, () => {
  // this.emitValue()
})
</script>

<style lang="scss" scoped>
.true {
  color: $light-green;
}

.icon-wrapper {
  margin-right: 5px;
}

.field {
  margin-right: 0.5em;
}

.bool-field {
  align-items: center;
  border: 2px solid var(--border);
  border-radius: var(--radius-pill);
  color: var(--text-alt);
  cursor: pointer;
  display: inline-block;
  font-size: var(--font-size-sm);
  font-weight: 500;
  padding: 0.5em 1.2em;
  text-transform: uppercase;
  transition: var(--duration-slow) ease all;

  &[disabled] {
    opacity: 0.5;
    pointer-events: none;
  }

  &.is-true {
    color: $light-green;
    border: 2px solid $light-green;
  }
}

.bool-field.flexrow-item:first-child {
  margin-right: 0;
}

.small {
  font-size: var(--font-size-2xs);
  padding: 0.2em 0.8em 0.2em 1.8em;
  position: relative;

  .icon-wrapper {
    position: absolute;
    top: 4px;
    left: 6px;
  }
}
</style>
