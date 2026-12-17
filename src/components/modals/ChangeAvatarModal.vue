<template>
  <base-modal :active="active" :title="title" @cancel="$emit('cancel')">
    <p class="explanation">{{ $t('profile.avatar.intro') }}</p>

    <image-cropper
      ref="cropperRef"
      :shape="shape"
      @fileselected="onFileSelected"
    />

    <slot />

    <p class="error" v-if="isError">
      {{ errorText || $t('profile.avatar.error_upload') }}
    </p>

    <modal-footer
      :confirm-label="$t('main.save_picture')"
      :error-text="$t('productions.metadata.error')"
      :is-loading="isLoading"
      :is-disabled="!hasFile"
      @confirm="onConfirmClicked"
      @cancel="$emit('cancel')"
    />
  </base-modal>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import ImageCropper from '@/components/widgets/ImageCropper.vue'

const props = defineProps({
  active: { type: Boolean, default: false },
  errorText: { type: String, default: '' },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  shape: {
    type: String,
    default: 'circle',
    validator: value => ['circle', 'rounded'].includes(value)
  },
  title: { type: String, default: '' }
})

const emit = defineEmits(['cancel', 'confirm', 'fileselected'])

const cropperRef = ref(null)
const hasFile = ref(false)
const lastFormData = ref(null)

const onFileSelected = formData => {
  hasFile.value = true
  lastFormData.value = formData
  emit('fileselected', formData)
}

// A picture copied elsewhere is pasted anywhere in the open modal.
const onPaste = event => {
  const file = event.clipboardData?.files?.[0]
  if (props.active && file) cropperRef.value?.acceptFile(file)
}

const onConfirmClicked = async () => {
  try {
    const cropped = await cropperRef.value?.cropToFormData()
    emit('confirm', cropped ?? lastFormData.value)
  } catch (err) {
    console.error(err)
    emit('confirm', lastFormData.value)
  }
}

watch(
  () => props.active,
  () => {
    cropperRef.value?.reset()
    hasFile.value = false
    lastFormData.value = null
  }
)

onMounted(() => window.addEventListener('paste', onPaste))

onBeforeUnmount(() => window.removeEventListener('paste', onPaste))
</script>

<style lang="scss" scoped>
.explanation {
  color: var(--text-alt);
  margin-bottom: var(--space-4);
  text-align: center;
}

.error {
  color: $red;
  margin-top: var(--space-4);
  text-align: center;
}
</style>
