<template>
  <div class="modal-footer">
    <p class="has-text-right">
      <a
        :class="{
          button: true,
          'is-primary': true,
          'is-loading': isLoading,
          'is-disabled': isDisabled
        }"
        role="button"
        :aria-disabled="isDisabled"
        :tabindex="isDisabled ? -1 : 0"
        @click="confirm"
        @keydown.enter.prevent="confirm"
        @keydown.space.prevent="confirm"
      >
        {{ confirmLabel }}
      </a>
      <button @click="$emit('cancel')" class="button is-link">
        {{ cancelLabel || $t('main.cancel') }}
      </button>
    </p>
    <div role="alert" v-if="isError">
      <p class="error mt1 has-text-left">
        {{ errorText }}
      </p>
      <p class="error-details has-text-left" v-if="errorDetails">
        (<strong>{{ $t('main.technical_details') }}</strong> {{ errorDetails }})
      </p>
    </div>
    <p class="success mt1 has-text-left" v-if="isSuccess">
      {{ successText }}
    </p>
  </div>
</template>

<script setup>
const props = defineProps({
  cancelLabel: { type: String, default: '' },
  confirmLabel: { type: String, required: true },
  errorDetails: { type: String, default: '' },
  errorText: { type: String, default: '' },
  isDisabled: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  isSuccess: { type: Boolean, default: false },
  successText: { type: String, default: '' }
})

const emit = defineEmits(['cancel', 'confirm'])

// The disabled and loading looks only stop the mouse (pointer-events: none):
// Enter and Space still reach the button.
const confirm = () => {
  if (!props.isDisabled && !props.isLoading) emit('confirm')
}
</script>

<style lang="scss" scoped>
.modal-footer {
  margin-top: var(--space-10);
}

.button {
  border-radius: var(--radius-sm);
}

.error {
  margin-top: var(--space-4);
}

// As in the delete modal.
.error-details {
  color: var(--text-alt);
  font-family: monospace;
  font-size: var(--font-size-xs);
  margin-top: var(--space-2);
}

.success {
  margin-top: var(--space-4);
  color: $green;
}
</style>
