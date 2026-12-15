<template>
  <div class="left flexrow">
    <button-simple
      class="flexrow-item"
      icon="left"
      :title="$t('playlists.actions.files_previous')"
      @click="$emit('previous-clicked')"
      v-if="isBigDisplay || !isTimed"
    />

    <span
      class="flexrow-item bar-element current-index"
      :title="$t('playlists.actions.files_position')"
      @click="$emit('current-index-clicked')"
      v-if="isBigDisplay || !isTimed"
    >
      {{ currentIndex }}
      <template v-if="fullScreen || !isTimed">/ {{ previews.length }}</template>
    </span>

    <button-simple
      class="flexrow-item"
      icon="right"
      :title="$t('playlists.actions.files_next')"
      @click="$emit('next-clicked')"
      v-if="isBigDisplay || !isTimed"
    />

    <button-simple
      class="flexrow-item add-preview-button"
      icon="plus"
      :title="$t('playlists.actions.files_add')"
      @click="$emit('add-preview-clicked')"
      v-if="(isAssigned || !readOnly) && allowExtraPreview && !isClient"
    />

    <button-simple
      class="flexrow-item"
      icon="trash"
      :title="$t('playlists.actions.files_delete')"
      @click="$emit('remove-preview-clicked')"
      v-if="!readOnly && !isClient && (!light || fullScreen)"
    />

    <div class="separator" v-if="isBigDisplay"></div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

import { isSoundPreview } from '@/lib/preview'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'

const props = defineProps({
  allowExtraPreview: {
    type: Boolean,
    default: true
  },
  currentIndex: {
    type: Number,
    default: 0
  },
  fullScreen: {
    type: Boolean,
    default: false
  },
  isAssigned: {
    type: Boolean,
    default: false
  },
  // A client annotates, but Zou lets them neither add nor delete a preview
  // file.
  isClient: {
    type: Boolean,
    default: false
  },
  light: {
    type: Boolean,
    default: false
  },
  previews: {
    type: Array,
    default: () => []
  },
  readOnly: {
    type: Boolean,
    default: false
  }
})

defineEmits([
  'add-preview-clicked',
  'current-index-clicked',
  'next-clicked',
  'previous-clicked',
  'remove-preview-clicked'
])

const isBigDisplay = computed(
  () => (!props.light || props.fullScreen) && props.previews.length > 1
)

// A movie or a sound gives the room of a light bar to its playback controls.
const isTimed = computed(() => {
  const extension = props.previews[props.currentIndex - 1]?.extension
  return extension === 'mp4' || isSoundPreview(extension)
})
</script>

<style lang="scss" scoped>
.bar-element {
  color: $light-grey;
  padding-left: var(--space-4);
}

.current-index {
  cursor: pointer;
  white-space: nowrap;
}
</style>
