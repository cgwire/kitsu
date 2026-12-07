<template>
  <div
    :class="{
      modal: true,
      'is-active': active
    }"
  >
    <div class="modal-background" @click="onBackgroundClicked"></div>

    <div
      ref="contentRef"
      class="modal-content"
      role="dialog"
      aria-modal="true"
      :aria-label="title"
    >
      <div class="box">
        <h2 class="title" v-if="title">
          {{ title }}
        </h2>
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, toRef } from 'vue'

import { useModal } from '@/composables/modal'

const props = defineProps({
  active: {
    type: Boolean,
    default: false
  },
  title: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['cancel'])

const contentRef = ref(null)

useModal(toRef(props, 'active'), emit, contentRef)

const onBackgroundClicked = () => {
  emit('cancel')
}
</script>

<style lang="scss" scoped>
.modal {
  display: none;

  &.is-active {
    display: flex;
  }
}
</style>
