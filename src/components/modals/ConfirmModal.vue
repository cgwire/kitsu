<template>
  <base-modal :active="active" @cancel="$emit('cancel')">
    <p class="text">{{ text }}</p>
    <progress-bar
      class="progress-bar"
      :progress="progress"
      v-if="progress !== null"
    />
    <p class="is-danger has-text-right" v-if="isError">{{ errorText }}</p>
    <p class="has-text-right">
      <a
        :class="{
          button: true,
          'is-primary': !isDanger,
          'is-danger': isDanger,
          'is-loading': isLoading
        }"
        role="button"
        tabindex="0"
        @click="confirm"
        @keydown.enter.prevent="confirm"
        @keydown.space.prevent="confirm"
      >
        {{ confirmButtonText }}
      </a>
      <button class="button is-link" @click="$emit('cancel')">
        {{ $t('main.cancel') }}
      </button>
    </p>
  </base-modal>
</template>

<script setup>
import BaseModal from '@/components/modals/BaseModal.vue'
import ProgressBar from '@/components/widgets/ProgressBar.vue'

const props = defineProps({
  active: { type: Boolean, default: false },
  confirmButtonText: { type: String, required: true },
  errorText: { type: String, default: '' },
  isDanger: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  // percentage of a long confirmation, null for none
  progress: { type: Number, default: null },
  text: { type: String, required: true }
})

const emit = defineEmits(['cancel', 'confirm'])

// the loading look only stops the mouse (pointer-events: none): Enter and
// Space still reach the button
const confirm = () => {
  if (!props.isLoading) emit('confirm')
}
</script>

<style lang="scss" scoped>
:deep(.box) {
  padding: var(--space-7);
}

@media screen and (max-width: 768px) {
  :deep(.box) {
    padding: var(--space-4);
  }
}

.text {
  margin-bottom: var(--space-4);
}

.progress-bar {
  margin-bottom: var(--space-4);
}
</style>
