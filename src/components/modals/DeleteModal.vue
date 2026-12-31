<template>
  <div
    :class="{
      modal: true,
      'delete-modal': true,
      'is-active': active
    }"
  >
    <div class="modal-background" @click="$emit('cancel')"></div>
    <div class="modal-content">
      <div class="box">
        <p class="text">{{ text }}</p>
        <slot />
        <div role="alert" v-if="isError">
          <p class="is-danger has-text-right">{{ errorText }}</p>
          <p class="error-details has-text-right" v-if="errorDetails">
            (<strong>{{ $t('main.technical_details') }}</strong>
            {{ errorDetails }})
          </p>
        </div>
        <p class="has-text-right">
          <a
            :class="{
              button: true,
              'is-danger': true,
              'is-loading': isLoading
            }"
            role="button"
            tabindex="0"
            @click="$emit('confirm')"
            @keydown.enter.prevent="$emit('confirm')"
            @keydown.space.prevent="$emit('confirm')"
            v-if="!isBlocked"
          >
            {{ deleteButtonText || $t('main.delete') }}
          </a>
          <button class="button is-link" @click="$emit('cancel')">
            {{ isBlocked ? $t('main.close') : $t('main.cancel') }}
          </button>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { toRef } from 'vue'

import { useModal } from '@/composables/modal'

const props = defineProps({
  text: { required: true, type: String },
  active: { default: false, type: Boolean },
  // The deletion is known to be refused: the text says why.
  isBlocked: { default: false, type: Boolean },
  isLoading: { default: false, type: Boolean },
  isError: { default: false, type: Boolean },
  errorText: { default: '', type: String },
  errorDetails: { default: '', type: String },
  deleteButtonText: { default: '', type: String }
})

const emit = defineEmits(['cancel', 'confirm'])

useModal(toRef(props, 'active'), emit)
</script>

<style lang="scss" scoped>
.modal-content .box {
  padding: var(--space-7);
}

@media screen and (max-width: 768px) {
  .modal-content .box {
    padding: var(--space-4);
  }
}

.modal-content .box p.text {
  margin-bottom: var(--space-4);
}
.error-details {
  color: var(--text-alt);
  font-family: monospace;
  font-size: var(--font-size-xs);
  margin-bottom: var(--space-3);
}
</style>
