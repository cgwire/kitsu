<template>
  <div class="identity-card">
    <div class="identity-header">
      <img class="kitsu-logo" src="@/assets/kitsu.png" alt="Kitsu" />
      <h1 class="title">{{ playlistName }}</h1>
      <p class="description">
        {{ $t('share.identity_description') }}
      </p>
    </div>
    <form class="identity-form" @submit.prevent="onSubmit">
      <text-field
        ref="nameField"
        :label="$t('share.your_name')"
        :placeholder="$t('share.name_placeholder')"
        v-model.trim="guestName"
        required
      />
      <p v-if="errorMessage" class="identity-error" role="alert">
        {{ errorMessage }}
      </p>
      <div class="has-text-centered mt2">
        <button class="button is-primary" type="submit" :disabled="!guestName">
          {{ $t('share.enter_review') }}
        </button>
      </div>
    </form>
  </div>
</template>

<script setup>
import { onMounted, useTemplateRef } from 'vue'

import TextField from '@/components/widgets/TextField.vue'

// Props / Emits
// --------------------------------------------------------------------------

defineProps({
  errorMessage: { type: String, default: '' },
  playlistName: { type: String, required: true }
})

const emit = defineEmits(['submit'])

const guestName = defineModel('guestName', {
  type: String,
  default: ''
})

// State
// --------------------------------------------------------------------------

const nameField = useTemplateRef('nameField')

// Functions
// --------------------------------------------------------------------------

const onSubmit = () => {
  if (!guestName.value) return
  emit('submit')
}

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => nameField.value?.focus())
</script>

<style lang="scss" scoped>
.description {
  color: rgba(244, 245, 250, 0.6);
  font-size: var(--font-size-sm);
  line-height: 1.55;
}

.identity-card {
  backdrop-filter: blur(20px);
  background: rgba(29, 29, 38, 0.7);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
  max-width: 440px;
  padding: var(--space-10) var(--space-8);
  text-align: center;
  width: 100%;
}

.identity-error {
  color: #f56565;
  font-size: var(--font-size-sm);
  line-height: 1.4;
  margin: var(--space-2) 0 0;
}

.identity-form {
  text-align: left;

  .button.is-primary {
    background: #7c5cff;
    border: 0;
    border-radius: var(--radius-pill);
    box-shadow: 0 6px 20px rgba(124, 92, 255, 0.35);
    color: white;
    font-weight: 600;
    padding: var(--space-2) var(--space-7);
    transition: var(--duration-fast) ease;
    transition-property: background-color, box-shadow, opacity, transform;

    &:disabled {
      box-shadow: none;
      opacity: 0.5;
    }

    &:hover:not(:disabled) {
      box-shadow: 0 8px 28px rgba(124, 92, 255, 0.55);
      transform: translateY(-1px);
    }
  }

  :deep(input) {
    background: rgba(14, 14, 19, 0.9);
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: var(--radius-lg);
    color: #f4f5fa;
    padding: var(--space-2) var(--space-3);
    transition:
      border-color var(--duration-fast) ease,
      box-shadow var(--duration-fast) ease;

    &::placeholder {
      color: rgba(244, 245, 250, 0.4);
    }

    &:focus {
      border-color: rgba(124, 92, 255, 0.5);
      box-shadow: 0 0 0 3px rgba(124, 92, 255, 0.16);
      outline: none;
    }
  }

  :deep(label) {
    color: rgba(244, 245, 250, 0.75);
  }
}

.identity-header {
  margin-bottom: var(--space-7);
}

.kitsu-logo {
  margin-bottom: var(--space-4);
  width: 56px;
}

.title {
  color: #f4f5fa;
  font-size: var(--font-size-xl);
  font-weight: 600;
  letter-spacing: -0.01em;
  margin-bottom: var(--space-3);
}

@media screen and (max-width: 768px) {
  .identity-card {
    padding: var(--space-7) var(--space-5);
  }
}

// iOS zooms the page on a field under 16px
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .identity-form :deep(input) {
    font-size: var(--font-size-lg);
  }
}
</style>
