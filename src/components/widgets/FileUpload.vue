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
            @change="filesChange($event.target.files)"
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
const filesChange = files => {
  if (!files.length) return
  uploadedFiles.value = []
  const forms = []
  // A drop can bring several files to a single input: it keeps the first.
  const numFiles = props.multiple ? files.length : 1
  for (let i = 0; i < numFiles; i++) {
    const file = files[i]
    const formData = new FormData()
    formData.append(props.uploadFieldName, file, file.name)
    forms.push(formData)
    if (props.multiple) {
      uploadedFiles.value.push(file.name)
    } else {
      uploadedFiles.value = [file.name]
    }
  }
  if (props.multiple) {
    emit('fileselected', forms)
  } else {
    emit('fileselected', forms[0])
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
