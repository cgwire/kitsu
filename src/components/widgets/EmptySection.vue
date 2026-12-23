<template>
  <div class="empty-placeholder">
    <img
      class="empty-placeholder-illustration"
      :src="illustration"
      alt=""
      v-if="illustration"
    />
    <span class="empty-placeholder-icon" v-else>
      <component :is="icon" :size="32" />
    </span>
    <p class="empty-placeholder-text">{{ text }}</p>
    <p class="empty-placeholder-hint" v-if="hint">{{ hint }}</p>
    <slot />
  </div>
</template>

<script setup>
import { InboxIcon } from '@lucide/vue'

defineProps({
  hint: { type: String, default: '' },
  // Vue calls a function default as a factory, and an icon is a function
  icon: { type: [Object, Function], default: () => InboxIcon },
  // a picture in the place of the icon (see EmptyList)
  illustration: { type: String, default: '' },
  text: { type: String, default: '' }
})
</script>

<style lang="scss" scoped>
.empty-placeholder {
  align-items: center;
  color: var(--text);
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-12) var(--space-4);
  text-align: center;

  p {
    margin: 0;
    max-width: 44ch;
    text-wrap: balance;
  }

  // the action stands apart from the message
  :slotted(*) {
    margin-top: var(--space-3);
  }
}

.empty-placeholder-icon {
  align-items: center;
  background: rgba(var(--skeleton-rgb), 0.2);
  border-radius: 50%;
  display: flex;
  height: 72px;
  justify-content: center;
  margin-bottom: var(--space-2);
  width: 72px;
}

.empty-placeholder-illustration {
  max-width: min(80vh, 100%);
}

.empty-placeholder-text {
  font-size: var(--font-size-lg);
  font-weight: 500;
}

.empty-placeholder-hint {
  color: var(--text-alt);
}

@media screen and (max-width: 768px) {
  .empty-placeholder {
    padding: var(--space-7) var(--space-4);
  }
}
</style>
