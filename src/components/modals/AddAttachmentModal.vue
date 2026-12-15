<template>
  <div
    :class="{
      modal: true,
      'is-active': active
    }"
  >
    <div class="modal-background" @click="$emit('cancel')"></div>

    <div
      class="modal-content"
      @dragover="onFileDragover"
      @dragleave="onFileDragLeave"
    >
      <div class="box content attachment-modal-box">
        <div
          ref="dropMask"
          id="drop-mask"
          class="drop-mask"
          @drop="onDrop"
          v-if="isDraggingFile"
        >
          {{ $t('main.drop_files_here') }}
        </div>
        <h2 class="subtitle">{{ title }}</h2>
        <h2 class="title">
          {{ $t('tasks.comment_image') }}
        </h2>

        <file-upload-zone
          ref="fileField"
          :label="$t('main.select_file')"
          :accept="extensions"
          :multiple="true"
          @fileselected="onFileSelected"
        />

        <div class="snapshot-actions" v-if="isMovie || isPicture">
          <button
            :class="{
              button: true,
              'snapshot-button': true,
              'is-loading': snapshotLoading === 'standard'
            }"
            :disabled="snapshotLoading && snapshotLoading !== 'standard'"
            @click="addSnapshots('add-snapshots')"
          >
            {{ $t('main.attach_snapshots') }}
          </button>
          <button
            :class="{
              button: true,
              'snapshot-button': true,
              'is-loading': snapshotLoading === 'label'
            }"
            :disabled="snapshotLoading && snapshotLoading !== 'label'"
            @click="addSnapshots('add-snapshots-with-label')"
          >
            {{ $t('main.attach_snapshots_with_label') }}
          </button>
        </div>

        <div class="record-actions" v-if="allowRecording && !recordingMode">
          <button class="button record-audio" @click="startRecording('audio')">
            <mic-icon :size="16" />
            <span>{{ $t('main.record_audio') }}</span>
          </button>
          <button class="button record-video" @click="startRecording('video')">
            <video-icon :size="16" />
            <span>{{ $t('main.record_video') }}</span>
          </button>
        </div>

        <media-recorder-panel
          :mode="recordingMode"
          v-if="recordingMode"
          @recorded="onRecorded"
          @cancel="recordingMode = null"
        />

        <h3 class="subtitle has-text-centered" v-if="forms.length > 0">
          {{ $t('comments.selected_files') }}
        </h3>
        <div class="upload-attachments" v-if="forms.length > 0">
          <template v-for="(form, index) in forms" :key="`attachment-${index}`">
            <p class="attachment-name">
              {{ form.get('file').name }}
              <span
                role="button"
                tabindex="0"
                @click="removeAttachment(form)"
                @keydown.enter.prevent="removeAttachment(form)"
                @keydown.space.prevent="removeAttachment(form)"
                >x</span
              >
            </p>
            <img alt="uploaded file" :src="getURL(form)" v-if="isImage(form)" />
            <attachment-video-player
              :src="getURL(form)"
              :name="form.get('file').name"
              :download-href="getURL(form)"
              :show-name="false"
              v-else-if="isVideo(form)"
            />
            <attachment-audio-player
              :src="getURL(form)"
              :name="form.get('file').name"
              :download-href="getURL(form)"
              :show-name="false"
              v-else-if="isAudio(form)"
            />
            <iframe
              class="is-fullwidth"
              frameborder="0"
              :src="getURL(form)"
              v-else-if="isPdf(form)"
            />
            <hr />
          </template>
        </div>
        <p class="has-text-right mt2">
          <a
            :class="{
              button: true,
              'is-primary': true,
              'is-loading': isLoading,
              'is-disabled': forms.length === 0
            }"
            role="button"
            :aria-disabled="forms.length === 0"
            :tabindex="forms.length === 0 ? -1 : 0"
            @click="confirm()"
            @keydown.enter.prevent="confirm()"
            @keydown.space.prevent="confirm()"
          >
            {{ $t('tasks.confirm_attachments') }}
          </a>
          <button @click="$emit('cancel')" class="button is-link">
            {{ $t('main.cancel') }}
          </button>
        </p>
      </div>
    </div>
  </div>
</template>

<script setup>
import { MicIcon, VideoIcon } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'

import { useModal } from '@/composables/modal'
import files from '@/lib/files'

import AttachmentAudioPlayer from '@/components/players/viewers/AttachmentAudioPlayer.vue'
import AttachmentVideoPlayer from '@/components/players/viewers/AttachmentVideoPlayer.vue'
import FileUploadZone from '@/components/widgets/FileUploadZone.vue'
import MediaRecorderPanel from '@/components/widgets/MediaRecorderPanel.vue'

const props = defineProps({
  active: { type: Boolean, default: false },
  allowRecording: { type: Boolean, default: true },
  extensions: { type: String, default: files.ALL_EXTENSIONS_STRING },
  isLoading: { type: Boolean, default: false },
  isMovie: { type: Boolean, default: false },
  isPicture: { type: Boolean, default: false },
  namePrefix: { type: String, default: '' },
  title: { type: String, default: '' }
})

const emit = defineEmits([
  'add-snapshots',
  'add-snapshots-with-label',
  'cancel',
  'confirm'
])

useModal(toRef(props, 'active'), emit)

const fileField = ref(null)
const forms = ref([])
// Tracks which snapshot button is currently extracting:
// 'standard', 'label', or null when idle.
const snapshotLoading = ref(null)
const isDraggingFile = ref(false)
const recordingMode = ref(null)

const onFileSelected = newForms => {
  forms.value = forms.value.concat(newForms)
}

const startRecording = mode => {
  recordingMode.value = mode
}

const onRecorded = file => {
  // Recorded files get an entity/task-type prefix so they are identifiable.
  const name = props.namePrefix ? `${props.namePrefix}-${file.name}` : file.name
  const formData = new FormData()
  formData.append('file', file, name)
  forms.value.push(formData)
  recordingMode.value = null
}

// The disabled and loading looks only stop the mouse: Enter and Space still
// reach the button.
const confirm = () => {
  if (forms.value.length > 0 && !props.isLoading) emit('confirm', forms.value)
}

// A second extraction would run alongside the first one.
const addSnapshots = event => {
  if (!snapshotLoading.value) emit(event)
}

const reset = () => {
  fileField.value?.reset()
  forms.value = []
  recordingMode.value = null
}

const addFiles = fileList => {
  fileField.value?.filesChange(fileList)
}

const onPaste = event => {
  if (props.active && event.clipboardData.files) {
    addFiles(event.clipboardData.files)
  }
}

const getURL = form => window.URL.createObjectURL(form.get('file'))

const isImage = form => form.get('file').type.startsWith('image')
const isVideo = form => form.get('file').type.startsWith('video')
const isAudio = form => form.get('file').type.startsWith('audio')
const isPdf = form => form.get('file').type.indexOf('pdf') > 0

const removeAttachment = form => {
  forms.value = forms.value.filter(f => f !== form)
}

const onFileDragover = event => {
  event.preventDefault()
  event.stopPropagation()
  isDraggingFile.value = true
}

const onFileDragLeave = event => {
  event.preventDefault()
  event.stopPropagation()
  if (event.target.id === 'drop-mask') {
    isDraggingFile.value = false
  }
}

const onDrop = event => {
  fileField.value?.onDrop(event)
  isDraggingFile.value = false
  event.preventDefault()
}

watch(() => props.active, reset)

onMounted(() => {
  window.addEventListener('paste', onPaste, false)
})

onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste)
})

defineExpose({
  addFiles,
  showAnnotationLoading: (kind = 'standard') => {
    snapshotLoading.value = kind
  },
  hideAnnotationLoading: () => {
    snapshotLoading.value = null
  }
})
</script>

<style lang="scss" scoped>
.modal-content {
  max-height: calc(100vh - 150px);
}

.modal-content .box p.text {
  margin-bottom: var(--space-4);
}

.error {
  margin-top: var(--space-4);
}

.description {
  margin-bottom: var(--space-4);
}

.is-fullwidth {
  width: 100%;
}

.upload-attachments {
  text-align: center;
}

// The audio player root is block-level; centre it in the preview like the
// (inline-block) video player.
.upload-attachments :deep(.attachment-audio-player) {
  margin-left: auto;
  margin-right: auto;
}

.subtitle {
  color: var(--text-alt);
  font-size: var(--font-size-lg);
  margin: 0;
  padding: 0;
}

.content h2.title {
  margin-bottom: var(--space-3);
  margin-top: var(--space-3);
}

h3 {
  font-weight: 400;
  font-size: var(--font-size-xl);
  margin-top: var(--space-3);
  padding: 0;
}

.attachment-name span {
  cursor: pointer;
  float: right;
}

h3.subtitle {
  margin-top: var(--space-8);
  margin-bottom: var(--space-4);
  font-weight: 400;
}

.buttons {
  flex-wrap: wrap;
}

.snapshot-actions {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.snapshot-button {
  width: 100%;
  margin-left: 0;
}

.record-actions {
  display: flex;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
}

.record-actions .button {
  align-items: center;
  display: inline-flex;
  flex: 1;
  gap: var(--space-1);
  justify-content: center;
  margin-left: 0;
}

.drop-mask {
  align-items: center;
  background: rgba(0.1, 0, 0, 0.5);
  border-radius: var(--radius-sm);
  color: white;
  display: flex;
  font-size: var(--font-size-2xl);
  justify-content: center;
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1000;
}
</style>
