<template>
  <div class="toggle-container">
    <button
      type="button"
      role="switch"
      class="toggle-button"
      :class="{ 'is-active': modelValue }"
      @click="toggle"
      :aria-checked="modelValue"
      :aria-labelledby="label ? labelId : undefined"
    >
      <span class="toggle-slider"></span>
    </button>
    <span
      :id="labelId"
      aria-hidden="true"
      class="toggle-label"
      @click="toggle"
      v-if="label"
    >
      {{ label }}
    </span>
  </div>
</template>

<script setup>
import { useId } from 'vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true
  },
  label: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['update:model-value'])

// State
// --------------------------------------------------------------------------
const labelId = useId()

// Functions
// --------------------------------------------------------------------------
// The label names the switch and toggles it, like the label of a checkbox.
// The switch alone reads it, so that a menu option holding it says it once.
// (no <label> around both: inside a clickable row, the click a label hands
// to its button would reach the row twice)
const toggle = () => emit('update:model-value', !props.modelValue)
</script>

<style lang="scss" scoped>
.toggle-container {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.toggle-label {
  cursor: pointer;
  font-size: var(--font-size-md);
  user-select: none;
}

.toggle-button {
  position: relative;
  width: 32px;
  height: 18px;
  padding: 0;
  border: none;
  border-radius: var(--radius-md);
  background-color: #e4e4e4;
  cursor: pointer;
  transition: background-color var(--duration-slow) ease;
  outline: none;

  .dark & {
    background-color: #666;
  }
}

.toggle-button.is-active {
  background-color: #4caf50;
}

.toggle-slider {
  position: absolute;
  top: 2.5px;
  left: 2px;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  background-color: white;
  transition: transform var(--duration-slow) ease;
}

.toggle-button.is-active .toggle-slider {
  transform: translateX(15px);
}

.toggle-button:hover {
  opacity: 0.9;
}

.toggle-button:focus {
  box-shadow: 0 0 0 2px rgba(76, 175, 80, 0.3);
}
</style>
