<template>
  <section class="card">
    <h2 class="card-title" v-if="title">{{ title }}</h2>
    <slot />
    <div
      class="card-actions"
      v-if="$slots.actions || error || success || saveLabel"
    >
      <p class="error" v-if="error">{{ error }}</p>
      <p class="success" v-else-if="success">{{ success }}</p>
      <slot name="actions" />
      <button
        class="button save-button"
        :class="{ 'is-loading': loading }"
        :disabled="disabled || loading"
        type="button"
        @click="$emit('save')"
        v-if="saveLabel"
      >
        {{ saveLabel }}
      </button>
    </div>
  </section>
</template>

<script setup>
defineProps({
  title: { type: String, default: '' },
  error: { type: String, default: '' },
  success: { type: String, default: '' },
  saveLabel: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  disabled: { type: Boolean, default: false }
})

defineEmits(['save'])
</script>

<style lang="scss" scoped>
.card {
  background-color: var(--background);
  box-shadow:
    0 2px 3px rgba(10, 10, 10, 0.1),
    0 0 0 1px rgba(10, 10, 10, 0.1);
  color: var(--text-panel);
  max-width: 100%;
  position: relative;
}

.card {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.04),
    0 6px 16px rgba(0, 0, 0, 0.06);
  color: var(--text);
  padding: var(--space-6) var(--space-7);

  :deep(label.label) {
    color: var(--text);
  }
}

.dark .card {
  background: var(--background-alt);
}

.card-title {
  border-bottom: none;
  color: var(--text);
  font-size: var(--font-size-lg);
  font-weight: 600;
  letter-spacing: 0.06em;
  margin: 0 0 var(--space-8);
  text-transform: uppercase;
}

.card-actions {
  align-items: center;
  display: flex;
  gap: var(--space-4);
  justify-content: flex-end;
  margin-top: var(--space-5);

  .error,
  .success {
    flex: 1;
    margin: 0;
  }

  .success {
    color: $green;
  }
}

.save-button {
  background: $green;
  border-color: $green;
  color: $white;
  min-width: 8rem;

  &:hover:not([disabled]) {
    background: $light-green;
    border-color: $light-green;
  }
}

@media screen and (max-width: 768px) {
  .card {
    padding: var(--space-4);
  }
}
</style>
