<template>
  <div ref="rootRef">
    <div
      class="fold-area"
      :class="{ 'is-folded': !isUnfolded, 'is-long': isLong }"
      :id="contentId"
    >
      <div ref="contentRef" class="fold-content">
        <slot></slot>
      </div>
    </div>
    <button
      type="button"
      class="fold-button"
      :aria-controls="contentId"
      :aria-expanded="isUnfolded"
      @click="toggle"
      v-if="isLong"
    >
      <chevron-up-icon :size="14" v-if="isUnfolded" />
      <chevron-down-icon :size="14" v-else />
      {{ isUnfolded ? $t('comments.show_less') : $t('comments.show_more') }}
    </button>
  </div>
</template>

<script setup>
import { ChevronDownIcon, ChevronUpIcon } from '@lucide/vue'
import { nextTick, onBeforeUnmount, onMounted, ref, useId } from 'vue'

// The max-height of .is-folded
const FOLDED_HEIGHT = 200

// State
// --------------------------------------------------------------------------
const contentId = useId()
const contentRef = ref(null)
const isLong = ref(false)
const isUnfolded = ref(false)
const rootRef = ref(null)

let observer = null

// Functions
// --------------------------------------------------------------------------
const toggle = async () => {
  isUnfolded.value = !isUnfolded.value
  if (isUnfolded.value) return
  await nextTick()
  // Its end was on screen: once folded, it may be far above.
  rootRef.value?.scrollIntoView({ block: 'nearest' })
}

const updateIsLong = () => {
  isLong.value = contentRef.value?.offsetHeight > FOLDED_HEIGHT
}

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  updateIsLong()
  // An edit, a picture that loads or a resized panel changes the height.
  if (typeof ResizeObserver !== 'undefined') {
    observer = new ResizeObserver(updateIsLong)
    observer.observe(contentRef.value)
  }
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<style lang="scss" scoped>
.is-folded {
  max-height: 200px;
  overflow: hidden;

  &.is-long {
    -webkit-mask-image: linear-gradient(#000 60%, transparent);
    mask-image: linear-gradient(#000 60%, transparent);
  }
}

// holds the margins of the text, which count in the height
.fold-content {
  display: flow-root;
}

.fold-button {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--text-alt);
  cursor: pointer;
  display: inline-flex;
  font-family: inherit;
  font-size: var(--font-size-xs);
  font-weight: 500;
  gap: var(--space-1);
  margin-top: var(--space-1);
  padding: var(--space-1) 0;
  transition: color var(--duration-fast) ease;

  &:hover {
    color: var(--text-strong);
  }
}
</style>
