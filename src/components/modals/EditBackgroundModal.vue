<template>
  <base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
    <form @submit.prevent>
      <div class="field" v-if="!isEditing">
        <label class="label">{{ $t('backgrounds.fields.file') }}</label>
        <file-upload
          ref="fileUpload"
          :label="$t('main.select_file')"
          accept=".hdr"
          :is-primary="false"
          @fileselected="onFileSelected"
        />
        <p class="error file-error" role="alert" v-if="wrongFileName">
          {{ $t('backgrounds.wrong_file_format', { name: wrongFileName }) }}
        </p>
      </div>
      <text-field
        ref="nameField"
        input-class="task-status-name"
        :label="$t('backgrounds.fields.name')"
        :maxlength="NAME_MAX_LENGTH"
        @enter="confirmClicked"
        v-model.trim="form.name"
      />
      <boolean-field
        is-field
        :label="$t('backgrounds.fields.is_default')"
        @enter="confirmClicked"
        v-model="form.is_default"
      />
      <combobox-boolean
        :label="$t('main.archived')"
        @enter="confirmClicked"
        v-model="form.archived"
        v-if="isEditing"
      />
    </form>

    <modal-footer
      :confirm-label="
        isEditing ? $t('main.save_changes') : $t('backgrounds.new_background')
      "
      :error-text="errorText"
      :is-disabled="!isFormFilled"
      :is-error="isError"
      :is-loading="isLoading"
      @confirm="confirmClicked"
      @cancel="$emit('cancel')"
    />
  </base-modal>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import BooleanField from '@/components/widgets/BooleanField.vue'
import ComboboxBoolean from '@/components/widgets/ComboboxBoolean.vue'
import FileUpload from '@/components/widgets/FileUpload.vue'
import TextField from '@/components/widgets/TextField.vue'

// The length of the Zou column.
const NAME_MAX_LENGTH = 40

// Composables
// --------------------------------------------------------------------------
const { t } = useI18n()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  active: { type: Boolean, default: false },
  backgroundToEdit: { type: Object, default: () => ({}) },
  errorText: { type: String, default: '' },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

const emit = defineEmits(['cancel', 'confirm'])

// State
// --------------------------------------------------------------------------
const form = ref({
  file: null,
  name: '',
  is_default: 'false',
  archived: 'false'
})
const nameField = ref(null)
const fileUpload = ref(null)
const wrongFileName = ref('')

// Computed
// --------------------------------------------------------------------------
const isEditing = computed(() => Boolean(props.backgroundToEdit?.id))

const isFormFilled = computed(
  () =>
    Boolean(form.value.name) && (isEditing.value || Boolean(form.value.file))
)

const modalTitle = computed(() =>
  isEditing.value
    ? `${t('backgrounds.edit_background')} ${props.backgroundToEdit.name}`
    : t('backgrounds.new_background')
)

// Functions
// --------------------------------------------------------------------------
const confirmClicked = () => {
  if (props.isLoading) return
  if (!isEditing.value && !form.value.file) return
  if (!form.value.name) {
    nameField.value?.focus()
    return
  }
  emit('confirm', {
    ...form.value,
    is_default: form.value.is_default === 'true',
    archived: form.value.archived === 'true'
  })
}

// The file picker can show all files, and a drop skips its filter.
const onFileSelected = formData => {
  const file = formData.get('file')
  if (!/\.hdr$/i.test(file.name)) {
    wrongFileName.value = file.name
    form.value.file = null
    return
  }
  wrongFileName.value = ''
  form.value.file = formData
  if (!form.value.name.length) {
    form.value.name = file.name.slice(0, -4).slice(0, NAME_MAX_LENGTH).trim()
  }
  nextTick(() => {
    nameField.value?.focus()
  })
}

const resetForm = () => {
  if (!props.backgroundToEdit) return
  form.value = {
    file: null,
    name: props.backgroundToEdit.name || '',
    is_default: String(props.backgroundToEdit.is_default || false),
    archived: String(props.backgroundToEdit.archived || false)
  }
  wrongFileName.value = ''
  fileUpload.value?.reset()
}

// Watchers
// --------------------------------------------------------------------------
watch(() => props.backgroundToEdit, resetForm)

watch(
  () => props.active,
  active => {
    if (active) resetForm()
  }
)
</script>
