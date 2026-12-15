<template>
  <div class="onboarding-button" v-if="isButtonVisible">
    <button type="button" :aria-label="label" :title="label" @click="reopen">
      <list-checks-icon class="align-middle" />
      <span class="number" aria-hidden="true">
        {{ nbDoneSteps }}/{{ steps.length }}
      </span>
    </button>
  </div>
</template>

<script setup>
import { ListChecksIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { useOnboarding } from '@/composables/onboarding'

// Composables
// --------------------------------------------------------------------------

const { t } = useI18n()

const { steps, nbDoneSteps, isButtonVisible, reopen } = useOnboarding()

// Computed
// --------------------------------------------------------------------------

const label = computed(() =>
  t('onboarding.open', { count: nbDoneSteps.value, total: steps.value.length })
)
</script>

<style lang="scss" scoped>
// The number hangs from the icon: the topbar stretches its items to its
// whole height.
button {
  background: none;
  border: none;
  color: $light-grey;
  cursor: pointer;
  display: flex;
  padding: 0;
  position: relative;

  &:hover {
    color: var(--text);
  }

  .dark & {
    color: $grey;

    &:hover {
      color: $white;
    }
  }
}

.number {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  bottom: -6px;
  color: var(--text-alt);
  font-size: var(--font-size-3xs);
  line-height: 1.4;
  padding: 0 var(--space-1);
  position: absolute;
  right: -10px;
}

// The phone is read-only: no step can be done there.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .onboarding-button {
    display: none;
  }
}
</style>
