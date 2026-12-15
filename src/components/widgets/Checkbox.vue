<template>
  <div class="field">
    <div class="checkbox-field" :class="{ toggle }">
      <input
        class="hidden"
        type="checkbox"
        :id="id"
        :checked="modelValue || null"
        :disabled="disabled"
        @change="onChange"
      />
      <label :for="id">{{ label }}</label>
    </div>
  </div>
</template>

<script setup>
import { ref, getCurrentInstance, onMounted } from 'vue'

defineProps({
  disabled: {
    default: false,
    type: Boolean
  },
  label: {
    default: '',
    type: String
  },
  modelValue: {
    default: false,
    type: Boolean
  },
  toggle: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['change', 'update:model-value'])

const id = ref(null)

onMounted(() => {
  id.value = getCurrentInstance().uid
})

const onChange = event => {
  emit('update:model-value', event.target.checked)
  emit('change', event.target.checked)
}
</script>

<style lang="scss" scoped>
.dark {
  .checkbox-field label {
    &:before {
      border-color: $dark-grey-lightest;
    }
    &:after {
      color: $light-grey;
    }
  }
  .toggle label {
    &:before {
      background-color: $mid-grey;
    }
  }
}
.checkbox-field {
  display: inline-flex;
  align-items: center;

  label {
    position: relative;
    padding-left: var(--space-5);
    cursor: pointer;

    &:before,
    &:after {
      position: absolute;
      top: 50%;
      left: 0;
      transform: translateY(-50%);
      content: '';
      display: block;
      width: 1rem;
      height: 1rem;
      border: 1px solid $light-grey;
      border-radius: var(--radius-xs);
      background-color: transparent;
    }
    &:after {
      border-color: transparent;
      color: $dark-grey-lightest;
      line-height: 0.8rem;
    }
  }
  input[type='checkbox'] {
    &[disabled] + label {
      opacity: 0.5;
      cursor: default;
    }
    &:checked + label:after {
      content: '✔';
    }
  }
}
.toggle {
  label {
    padding-left: var(--space-12);

    &:before {
      border-radius: var(--radius-md);
      width: 2.6rem;
      height: 1.5rem;
      background-color: $light-grey;
      transition: background-color var(--duration-fast) ease-in;
    }
    &:after {
      left: 0.15rem;
      width: 1.2rem;
      height: 1.2rem;
      background-color: $white;
      border-radius: 50%;
      transition: left var(--duration-fast) ease-in;
    }
  }
  input[type='checkbox']:checked + label {
    &:before {
      background-color: $green;
    }
    &:after {
      content: '';
      left: 1.25rem;
    }
  }
}
</style>
