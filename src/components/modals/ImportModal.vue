<template>
  <base-modal
    :active="active"
    :title="$t('main.csv.import_title')"
    @cancel="$emit('cancel')"
  >
    <div class="columns-info" v-if="columnGroups.length > 0">
      <div
        class="column-group"
        :key="group.label"
        v-for="group in columnGroups"
      >
        <span class="group-label">{{ group.label }}</span>
        <div class="column-tags">
          <span
            :class="{ 'column-tag': true, required: group.required }"
            :key="column"
            v-for="column in group.columns"
          >
            {{ column }}
          </span>
        </div>
      </div>
    </div>

    <div class="tabs">
      <ul>
        <li
          :class="{ 'is-active': activeTab === tab.id }"
          :key="`tab-${tab.id}`"
          v-for="tab in tabs"
        >
          <a
            role="button"
            tabindex="0"
            @click="activeTab = tab.id"
            @keydown.enter.prevent="activeTab = tab.id"
            @keydown.space.prevent="activeTab = tab.id"
            >{{ tab.name }}</a
          >
        </li>
      </ul>
    </div>
    <div v-show="activeTab === 'file'">
      <p>{{ $t('main.csv.select_file') }}</p>
      <file-upload-zone
        ref="inputFile"
        accept=".csv"
        :label="$t('main.csv.upload_file')"
        @fileselected="onFileSelected"
      />
    </div>
    <div v-show="activeTab === 'text'">
      <p>{{ $t('main.csv.paste_code') }}</p>
      <textarea
        ref="pasteArea"
        class="paste-area input"
        :placeholder="pasteAreaPlaceholder"
        v-model.trim="pastedCode"
        @keydown.enter="onPasteAreaEnter"
      ></textarea>
    </div>

    <modal-footer
      :confirm-label="$t('main.csv.preview')"
      :error-text="errorText"
      :is-loading="isLoading"
      :is-disabled="!isValid"
      :is-error="isError"
      @confirm="onConfirmClicked"
      @cancel="$emit('cancel')"
    />
  </base-modal>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import FileUploadZone from '@/components/widgets/FileUploadZone.vue'

const { t } = useI18n()

// Props / Emits

const props = defineProps({
  active: { type: Boolean, default: false },
  columns: { type: Array, default: () => [] },
  genericColumns: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  optionalColumns: { type: Array, default: () => [] },
  // The data of the last preview, when pasted: the modal opens on them, so
  // that they can be edited.
  pastedData: { type: String, default: '' }
})

const emit = defineEmits(['cancel', 'confirm'])

// State

const activeTab = ref(props.pastedData ? 'text' : 'file')
const formData = ref(null)
const inputFile = ref(null)
const pasteArea = ref(null)
const pastedCode = ref(props.pastedData)

// Computed

const tabs = computed(() => [
  { id: 'file', name: t('main.csv.tab_select_file') },
  { id: 'text', name: t('main.csv.tab_paste_code') }
])

const columnGroups = computed(() =>
  [
    {
      label: t('main.csv.required_fields'),
      columns: props.columns,
      required: true
    },
    { label: t('main.csv.optional_fields'), columns: props.optionalColumns },
    { label: t('main.csv.generic_fields'), columns: props.genericColumns }
  ].filter(group => group.columns.length > 0)
)

// Only a picked file fails to read: a paste cannot be empty. Picked again, an
// empty file would fail the same way.
const errorText = computed(() =>
  formData.value?.get('file')?.size === 0
    ? t('main.csv.error_empty')
    : t('main.csv.error_read')
)

// Read again, a file that failed would fail the same way: another pick
// starts a new import on its own.
const isValid = computed(
  () =>
    (activeTab.value === 'file' && formData.value && !props.isError) ||
    (activeTab.value === 'text' && pastedCode.value)
)

const pasteAreaPlaceholder = computed(() => props.columns.join(';'))

// Functions

const onConfirmClicked = () => {
  const mode = activeTab.value
  const data = mode === 'file' ? formData.value : pastedCode.value
  emit('confirm', data, mode)
}

// Enter alone goes to a new line of the data.
const onPasteAreaEnter = event => {
  if (event.ctrlKey || event.metaKey) {
    event.preventDefault()
    if (isValid.value && !props.isLoading) onConfirmClicked()
  }
}

// The browser fires no change event for the file the picker still holds:
// clear it, so that a file that could not be read can be picked again.
const onFileSelected = data => {
  formData.value = data
  inputFile.value?.reset()
  onConfirmClicked()
}

const reset = () => {
  inputFile.value?.reset()
  activeTab.value = props.pastedData ? 'text' : 'file'
  formData.value = null
  pastedCode.value = props.pastedData
}

// Watchers

watch(() => props.active, reset)

// Once v-show shows it, after the render: focus() skips a hidden element.
watch(
  [activeTab, () => props.active],
  async ([tab, isActive]) => {
    if (tab === 'text' && isActive) {
      await nextTick()
      pasteArea.value?.focus()
    }
  },
  { immediate: true }
)

defineExpose({ reset })
</script>

<style lang="scss" scoped>
:deep(.modal-content) {
  width: 800px;
  max-width: calc(100vw - 4rem);
}

@media screen and (max-width: 768px) {
  // the margins of the other modals on a phone
  :deep(.modal-content) {
    max-width: calc(100vw - 1em);
  }
}

:deep(.modal-content .box h2.title) {
  margin-bottom: var(--space-3);
}

.columns-info {
  background: $white-grey-light;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  margin-bottom: var(--space-6);
  padding: var(--space-4) var(--space-5);
}

.group-label {
  color: var(--text-alt);
  display: block;
  font-size: var(--font-size-sm);
  margin-bottom: var(--space-2);
}

.column-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
}

.column-tag {
  background: var(--background-tag);
  border-radius: var(--radius-sm);
  color: var(--text);
  font-size: var(--font-size-sm);
  padding: var(--space-1) var(--space-2);

  &.required {
    font-weight: 600;
  }
}

.tabs ul {
  margin-left: 0;
}

.dark .columns-info {
  background: var(--background-alt);
}

.paste-area {
  font-family: monospace;
  font-size: var(--font-size-sm);
  height: auto;
  line-height: 1.6;
  margin: var(--space-3) 0;
  min-height: 12rem;
  padding: var(--space-3) var(--space-3);
  resize: vertical;
  white-space: pre;
  width: 100%;
}
</style>
