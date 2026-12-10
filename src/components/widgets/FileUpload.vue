<template>
  <div ref="wrapperRef" @drop="onDrop">
    <form enctype="multipart/form-data" novalidate>
      <div class="dropbox">
        <label
          :class="{
            button: true,
            'is-primary': isPrimary
          }"
        >
          {{ label }}
          <input
            ref="uploadInputRef"
            class="visuallyhidden"
            type="file"
            :accept="accept"
            :name="uploadFieldName"
            :disabled="disabled"
            :multiple="multiple"
            @change="selectFiles($event.target.files)"
          />
        </label>
        <span
          class="file-upload-status"
          v-if="uploadedFiles.length > 1 && !hideFileNames"
        >
          {{ $t('main.files_selected', { count: uploadedFiles.length }) }}
        </span>
        <span
          class="file-upload-status"
          v-if="uploadedFiles.length === 1 && !hideFileNames"
        >
          {{ uploadedFiles[0] }}
        </span>
      </div>
    </form>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'

import { matchesAccept } from '@/lib/files'

const props = defineProps({
  accept: {
    default: '.csv',
    type: String
  },
  isPrimary: {
    default: true,
    type: Boolean
  },
  label: {
    type: String,
    required: true
  },
  multiple: {
    default: false,
    type: Boolean
  },
  uploadFieldName: {
    default: 'file',
    type: String
  },
  disabled: {
    type: Boolean,
    default: false
  },
  hideFileNames: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['fileselected'])

const uploadedFiles = ref([])
const wrapperRef = ref(null)
const uploadInputRef = ref(null)

// Chromium before 150 empties the input when its picker is cancelled, then
// fires a change without any file: the files chosen before stay selected.
const selectFiles = files => {
  if (!files.length) return
  // A drop or a paste can bring several files, of any type, to a single
  // input: it keeps the first one the input accepts, else the first one.
  const chosenFiles = props.multiple
    ? Array.from(files)
    : [
        Array.from(files).find(file => matchesAccept(file, props.accept)) ??
          files[0]
      ]
  const forms = chosenFiles.map(file => {
    const formData = new FormData()
    formData.append(props.uploadFieldName, file, file.name)
    return formData
  })
  uploadedFiles.value = chosenFiles.map(file => file.name)
  emit('fileselected', props.multiple ? forms : forms[0])
}

// The picker fires no change when it chooses the file the input holds: empty
// it, so that the file chosen before a drop or a paste can be chosen again.
const filesChange = files => {
  selectFiles(files)
  // A paste of text brings no file: the input keeps the one it holds.
  if (files.length && uploadInputRef.value) {
    uploadInputRef.value.value = ''
  }
}

const reset = () => {
  uploadedFiles.value = []
  if (uploadInputRef.value) {
    uploadInputRef.value.value = ''
  }
}

// A drop of text or of a link holds no file.
const onDrop = event => {
  if (event.dataTransfer.files?.length) {
    filesChange(event.dataTransfer.files)
  }
}

onMounted(() => {
  reset()
  const events = [
    'drag',
    'dragstart',
    'dragend',
    'dragover',
    'dragenter',
    'dragleave',
    'drop'
  ]
  events.forEach(evt => {
    wrapperRef.value.addEventListener(evt, e => {
      e.preventDefault()
      e.stopPropagation()
    })
  })
})

defineExpose({ filesChange, onDrop, reset })
</script>

<style lang="scss" scoped>
.dropbox {
  display: flex;
  align-items: center;
}

.file-upload-status {
  margin-left: var(--space-2);
  font-style: italic;
}
</style>
