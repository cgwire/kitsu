<template>
  <div class="wrapper">
    <div class="timeline">
      <check-icon class="check" v-if="isCompleted" />
      <span
        :class="{
          step: true,
          optional
        }"
        v-else
      >
        {{ step }}
      </span>
      <div v-if="!isLast" class="dots"></div>
    </div>
    <div class="timeline-content">
      <h3 class="title" :class="{ optional }">
        {{ title }}
      </h3>
      <p class="subtitle">{{ subtitle }}</p>
      <slot></slot>
      <hr v-if="!isLast" />
    </div>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { CheckIcon } from '@lucide/vue'

// Props
// --------------------------------------------------------------------------
defineProps({
  title: { type: String, default: '' },
  subtitle: { type: String, default: '' },
  isLast: { type: Boolean, default: false },
  step: { type: Number, default: null },
  isCompleted: { type: Boolean, default: false },
  optional: { type: Boolean, default: false }
})
</script>

<style lang="scss" scoped>
.dark {
  .timeline-content {
    p.subtitle {
      color: $white;
    }
  }
  hr {
    background-color: $grey-strong;
  }
}

.wrapper {
  display: flex;
}

.check {
  color: $white;
  background-color: $green;
  border-radius: 50%;
  height: 36px;
  width: 36px;
  padding: 9px;
  stroke-width: 2;
}

.step {
  border-radius: 50%;
  border: 3px solid $green;
  color: $green;
  height: 36px;
  font-size: var(--font-size-lg);
  font-weight: 600;
  padding-top: var(--space-1);
  text-align: center;
  width: 36px;

  &.optional {
    border: 3px solid var(--text);
    color: var(--text);
  }
}

.timeline {
  margin-right: var(--space-7);
  display: flex;
  flex-direction: column;
}

.dots {
  border-right: 2px dotted $light-grey;
  width: 0;
  margin: 3px auto;
  display: flex;
  flex: 1;
}

.timeline-content {
  padding-top: 3px;
  flex: 1;

  h3.title {
    color: $green;
    font-size: var(--font-size-xl);
    font-weight: 600;
    line-height: 1.125;
    padding-top: var(--space-1);
  }

  h3.title.optional {
    color: var(--text) !important;
  }

  p.subtitle {
    color: $dark-grey;
    font-size: var(--font-size-md);
    font-weight: 400;
    font-variant: normal;
    letter-spacing: 0;
    text-transform: none;
  }
}
</style>
