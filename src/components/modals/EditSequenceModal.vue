<template>
  <base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
    <form @submit.prevent>
      <text-field
        ref="nameField"
        :label="$t('sequences.fields.name')"
        :maxlength="160"
        v-model.trim="form.name"
        @enter="runConfirmation"
        v-focus
      />
      <textarea-field
        :label="$t('sequences.fields.description')"
        @keydown.enter="onDescriptionEnter"
        v-model="form.description"
      />
      <text-field
        :label="$t('shots.fields.resolution')"
        :placeholder="currentProduction?.resolution"
        v-model.trim="form.data.resolution"
        @enter="runConfirmation"
      />
      <template v-if="sequenceToEdit">
        <metadata-field
          :key="descriptor.id"
          :descriptor="descriptor"
          :entity="sequenceToEdit"
          @enter="runConfirmation"
          :model-value="getOwnValue(form.data, descriptor.field_name)"
          @update:model-value="form.data[descriptor.field_name] = $event"
          v-for="descriptor in sequenceMetadataDescriptors"
        />
      </template>
    </form>

    <modal-footer
      :confirm-label="
        isEditing ? $t('main.save_changes') : $t('sequences.create')
      "
      :error-text="
        isDeleted && sequenceToEdit?.id
          ? $t('main.edit_deleted_error', { name: sequenceToEdit.name })
          : $t('sequences.edit_error')
      "
      :is-loading="isLoading"
      :is-error="isError"
      @confirm="runConfirmation"
      @cancel="$emit('cancel')"
    />
  </base-modal>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { dropRemovedDataKeys } from '@/lib/descriptors'
import { isSendShortcut } from '@/lib/keyboard'
import { getOwnValue } from '@/lib/models'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import MetadataField from '@/components/widgets/MetadataField.vue'
import TextField from '@/components/widgets/TextField.vue'
import TextareaField from '@/components/widgets/TextareaField.vue'

const { t } = useI18n()
const store = useStore()

// Props / Emits

const props = defineProps({
  active: { type: Boolean, default: false },
  isDeleted: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  sequenceToEdit: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['cancel', 'confirm'])

// State

const form = ref({
  id: '',
  name: '',
  description: '',
  data: { resolution: '' }
})
const nameField = ref(null)
// Keys of the sequence data the form was filled with: a column deleted or
// renamed by someone else meanwhile took its key out of that data.
let openedDataKeys = []

// Computed

const currentProduction = computed(() => store.getters.currentProduction)
const sequenceMetadataDescriptors = computed(
  () => store.getters.sequenceMetadataDescriptors
)

const isEditing = computed(() => Boolean(props.sequenceToEdit?.id))

const modalTitle = computed(() =>
  isEditing.value
    ? `${t('sequences.edit_title')} ${props.sequenceToEdit.name}`
    : t('sequences.new_sequence')
)

// Functions

// The store changes its own sequence: a page can hand over a copy of it.
const storedEntity = () =>
  store.getters.sequenceMap?.get(props.sequenceToEdit?.id) ??
  props.sequenceToEdit

const formToSend = () => ({
  ...form.value,
  data: dropRemovedDataKeys(
    form.value.data,
    openedDataKeys,
    storedEntity()?.data,
    sequenceMetadataDescriptors.value.map(d => d.field_name)
  )
})

const runConfirmation = () => {
  if (props.isLoading) return
  if (!form.value.name) {
    nameField.value?.focus()
    return
  }
  emit('confirm', formToSend())
}

// Ctrl+Enter, or Cmd+Enter on a Mac. A single listener, so that a press with
// both keys held sends the form once.
const onDescriptionEnter = event => {
  if (isSendShortcut(event)) {
    runConfirmation()
  }
}

const resetForm = () => {
  if (isEditing.value) {
    openedDataKeys = Object.keys(props.sequenceToEdit.data || {})
    form.value = {
      id: props.sequenceToEdit.id,
      name: props.sequenceToEdit.name,
      description: props.sequenceToEdit.description,
      data: {
        ...props.sequenceToEdit.data,
        resolution: props.sequenceToEdit.data.resolution || ''
      }
    }
  } else {
    openedDataKeys = []
    form.value.id = null
    form.value.name = ''
    form.value.description = ''
    form.value.data = { resolution: '' }
  }
}

// Watchers

watch(() => props.active, resetForm)

// A copy of the same sequence, read again by the page, keeps what was typed.
watch(
  () => props.sequenceToEdit,
  (sequence, previousSequence) => {
    if (!sequence?.id || sequence.id !== previousSequence?.id) resetForm()
  }
)

// Lifecycle

onMounted(() => {
  if (props.active) resetForm()
})
</script>
