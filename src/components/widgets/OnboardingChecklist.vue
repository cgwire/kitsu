<template>
  <section
    class="onboarding-checklist"
    :aria-label="$t('onboarding.title')"
    v-if="isAlertVisible"
  >
    <div class="onboarding-content" :style="{ '--nb-steps': steps.length }">
      <div class="onboarding-header">
        <h2 class="onboarding-title">{{ $t('onboarding.title') }}</h2>
        <p class="onboarding-progress">
          {{
            isComplete
              ? $t('onboarding.complete')
              : $t('onboarding.progress', {
                  count: nbDoneSteps,
                  total: steps.length
                })
          }}
        </p>
        <progress-bar class="onboarding-bar" :progress="progress" />
        <button
          class="onboarding-close"
          type="button"
          :aria-label="$t('onboarding.close')"
          :title="$t('onboarding.close')"
          @click="dismiss"
        >
          <x-icon :size="18" aria-hidden="true" />
        </button>
      </div>

      <ol class="onboarding-steps">
        <li
          :class="{
            'onboarding-step': true,
            done: step.isDone,
            current: step.id === currentStepId
          }"
          :aria-current="step.id === currentStepId ? 'step' : null"
          :key="step.id"
          v-for="(step, index) in steps"
        >
          <button
            :class="{
              'step-marker': true,
              'just-toggled': step.id === justToggledStepId
            }"
            type="button"
            role="checkbox"
            :aria-checked="String(step.isDone)"
            :aria-label="$t(step.labelKey)"
            :title="
              step.isDone
                ? $t('onboarding.mark_pending')
                : $t('onboarding.mark_done')
            "
            @click="onMarkerClick($event, step.id)"
            @mouseleave="justToggledStepId = null"
            v-if="!step.isDone || step.isCheckedByHand"
          >
            <span class="marker-idle">
              <check-icon :size="14" :stroke-width="2" v-if="step.isDone" />
              <template v-else>{{ index + 1 }}</template>
            </span>
            <span class="marker-hover">
              <template v-if="step.isDone">{{ index + 1 }}</template>
              <check-icon :size="14" :stroke-width="2" v-else />
            </span>
          </button>
          <span class="step-marker" aria-hidden="true" v-else>
            <check-icon :size="14" :stroke-width="2" />
          </span>
          <router-link class="step-link" :to="step.route">
            <span class="step-label">
              <span class="visuallyhidden">
                {{
                  step.isDone
                    ? $t('onboarding.step_done')
                    : $t('onboarding.step_pending')
                }}
              </span>
              {{ $t(step.labelKey) }}
            </span>
          </router-link>
          <a
            class="step-guide"
            :href="getGuideUrl(step)"
            :title="$t('onboarding.read_guide')"
            rel="noopener"
            target="_blank"
            v-if="!step.isDone"
          >
            <help-circle-icon :size="16" aria-hidden="true" />
            <span class="visuallyhidden">
              {{ $t('onboarding.read_guide') }}: {{ $t(step.labelKey) }}
            </span>
          </a>
        </li>
      </ol>
    </div>
  </section>
</template>

<script setup>
import { CheckIcon, HelpCircleIcon, XIcon } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { buildDocumentationUrl } from '@/composables/helpPage'
import { useOnboarding } from '@/composables/onboarding'

import ProgressBar from '@/components/widgets/ProgressBar.vue'

// Composables
// --------------------------------------------------------------------------

const { locale } = useI18n()
const route = useRoute()
const store = useStore()

const {
  steps,
  nbDoneSteps,
  isComplete,
  progress,
  isAlertVisible,
  refresh,
  toggleStep,
  dismiss
} = useOnboarding(store)

// State
// --------------------------------------------------------------------------

// The marker clicked last, while the pointer is still on it
const justToggledStepId = ref(null)

// Computed
// --------------------------------------------------------------------------

const userId = computed(() => store.getters.user?.id)

const currentStepId = computed(() => steps.value.find(step => !step.isDone)?.id)

// Functions
// --------------------------------------------------------------------------

const getGuideUrl = step => buildDocumentationUrl(step.docPath, locale.value)

// A key press clicks too, with no press of the pointer.
const onMarkerClick = (event, stepId) => {
  toggleStep(stepId)
  if (event.detail > 0) {
    justToggledStepId.value = stepId
  }
}

// Watchers
// --------------------------------------------------------------------------

// A step is mostly done on another page: each navigation checks the pending
// ones again.
watch(
  () => route.fullPath,
  () => refresh()
)

watch(userId, () => refresh({ isForced: true }))

// The avatar is uploaded on the profile page, with no navigation after it.
watch(
  () => store.getters.user?.has_avatar,
  () => refresh({ isForced: true })
)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => refresh({ isForced: true }))
</script>

<style lang="scss" scoped>
// In the flow of Main.vue, between the topbar and the page: see .main there
.onboarding-checklist {
  background: var(--background);
  border-bottom: 1px solid var(--border);
  color: var(--text);
  flex: none;
  padding: var(--space-4) var(--space-7) var(--space-4);
}

// Centered: the cards of the steps, each as wide as one of the five of an
// admin, then the room the header needs beyond them
.onboarding-content {
  --step-gap: 0.75em;

  display: grid;
  grid-template-columns:
    calc(var(--nb-steps) * (100% + var(--step-gap)) / 5 - var(--step-gap))
    minmax(0, max-content);
  justify-content: center;
  margin: 0 auto;
  max-width: 1280px;
}

.onboarding-header {
  align-items: center;
  display: flex;
  gap: var(--space-4);
  grid-column: 1 / -1;
  margin-bottom: var(--space-3);
}

// (the global h2 rule underlines it and pushes it down)
.onboarding-title {
  border: 0;
  color: var(--text-strong);
  font-size: var(--font-size-lg);
  font-weight: 600;
  margin: 0;
  padding: 0;
}

.onboarding-progress {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  white-space: nowrap;
}

// (the track of ProgressBar fades into the background of the band; a width,
// not a flex basis, counts in the width of the header)
.onboarding-header .onboarding-bar {
  background: var(--border);
  width: 200px;
}

.onboarding-close {
  background: none;
  border: none;
  border-radius: 50%;
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  margin-left: auto;
  padding: var(--space-1);

  &:hover {
    background: var(--background-hover);
    color: var(--text);
  }
}

// One row of steps, in their order: as many columns as steps
.onboarding-steps {
  display: grid;
  gap: var(--step-gap);
  grid-auto-columns: minmax(0, 1fr);
  grid-auto-flow: column;
  grid-column: 1;
  list-style: none;
  margin: 0;
  padding: 0;
}

.onboarding-step {
  align-items: flex-start;
  background: var(--background-alt);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  display: flex;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3);
  position: relative;
  transition: background var(--duration-fast) ease;

  &:hover {
    background: var(--background-hover);
  }
}

.step-marker {
  align-items: center;
  border: 2px solid var(--border-alt);
  border-radius: 50%;
  color: var(--text);
  display: flex;
  flex-shrink: 0;
  font-size: var(--font-size-xs);
  font-weight: 600;
  height: 24px;
  justify-content: center;
  width: 24px;
}

// The number of a pending step checks it, the check of a step checked by
// hand unchecks it: over the link of the card, a bigger target than the
// circle.
button.step-marker {
  background: none;
  cursor: pointer;
  font-family: inherit;
  padding: 0;
  position: relative;
  z-index: 1;

  &::before {
    border-radius: 50%;
    content: '';
    inset: -6px;
    position: absolute;
  }

  &:focus-visible {
    outline: 2px solid $green;
    outline-offset: 2px;
  }
}

// On hover, the marker shows what a click would give: a check on a pending
// step, its number on a step checked by hand.
.marker-idle {
  display: flex;
}

.marker-hover {
  display: none;
}

// A finger keeps the hover after its tap: a mouse only. Right after a click,
// the marker shows the state it gave until the pointer leaves.
@media (hover: hover) {
  button.step-marker:not(.just-toggled):hover {
    border-color: $green;
    color: $green;

    .marker-idle {
      display: none;
    }

    .marker-hover {
      display: flex;
    }
  }
}

.step-link {
  color: inherit;
  flex: 1;
  min-width: 0;
  // centred on the marker while the label holds one line
  padding-top: 2px;

  // the whole card opens the page
  &::after {
    border-radius: var(--radius-md);
    bottom: 0;
    content: '';
    left: 0;
    position: absolute;
    right: 0;
    top: 0;
  }

  &:focus-visible {
    outline: none;

    &::after {
      outline: 2px solid $green;
      outline-offset: 2px;
    }
  }
}

.step-label {
  color: var(--text-panel);
  font-size: var(--font-size-sm);
  font-weight: 500;
  line-height: 1.3;
}

// over the link of the card
.step-guide {
  border-radius: 50%;
  color: var(--text-alt);
  display: flex;
  flex-shrink: 0;
  padding: 4px;
  position: relative;
  z-index: 1;

  &:hover {
    background: var(--background);
    color: $green;
  }
}

// the next step to do
.onboarding-step.current {
  border-color: $green;
  box-shadow: inset 0 0 0 1px $green;

  .step-marker {
    border-color: $green;
    color: $green;
  }

  .step-label {
    color: var(--text-strong);
  }
}

.onboarding-step.done {
  background: transparent;

  &:hover {
    background: var(--background-hover);
  }

  .step-marker {
    background: $green;
    border-color: $green;
    color: $white;
  }

  // a click would take the check away
  @media (hover: hover) {
    button.step-marker:not(.just-toggled):hover {
      background: transparent;
      color: $green;
    }
  }

  .step-label {
    color: var(--text);
    font-weight: 400;
  }
}

// Tablets and small laptops: narrower margins, for longer lines in the cards
@media screen and (min-width: 769px) and (max-width: 1366px) {
  .onboarding-checklist {
    padding: var(--space-3) var(--space-4) var(--space-4);
  }

  .onboarding-content {
    --step-gap: 0.5em;
  }

  .onboarding-step {
    padding: var(--space-2) var(--space-1) var(--space-2) var(--space-2);
  }
}

// A portrait tablet: too narrow for every step on one row, three steps a row
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .onboarding-content {
    grid-template-columns:
      calc(
        min(var(--nb-steps), 3) * (100% + var(--step-gap)) / 3 - var(--step-gap)
      )
      minmax(0, max-content);
  }

  // As many columns as fit at a quarter of the width, three, the empty ones
  // folded
  .onboarding-steps {
    grid-auto-flow: row;
    grid-template-columns: repeat(
      auto-fit,
      minmax(calc((100% - 2 * var(--step-gap)) / 4), 1fr)
    );
  }
}

// A finger needs bigger targets than the icons
@media (pointer: coarse) {
  .onboarding-close,
  .step-guide {
    padding: 10px;
  }

  button.step-marker::before {
    inset: -10px;
  }

  .onboarding-step {
    align-items: center;
  }
}

// The phone is read-only: no step can be done there.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .onboarding-checklist {
    display: none;
  }
}
</style>
