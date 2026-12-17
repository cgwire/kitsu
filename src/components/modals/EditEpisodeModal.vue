<template>
  <base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
    <form @submit.prevent>
      <text-field
        ref="nameField"
        :label="$t('episodes.fields.name')"
        :maxlength="160"
        v-model.trim="form.name"
        @enter="runConfirmation"
        v-focus
      />

      <combobox-styled
        class="field"
        :label="$t('main.status')"
        :options="episodeStatusOptions"
        v-model="form.status"
      />

      <textarea-field
        :label="$t('episodes.fields.description')"
        @keydown.enter="onDescriptionEnter"
        v-model="form.description"
      />

      <text-field
        :label="$t('shots.fields.resolution')"
        :placeholder="currentProduction?.resolution"
        v-model.trim="form.data.resolution"
        @enter="runConfirmation"
      />

      <template v-if="episodeToEdit">
        <metadata-field
          :key="descriptor.id"
          :descriptor="descriptor"
          :entity="episodeToEdit"
          @enter="runConfirmation"
          :model-value="getOwnValue(form.data, descriptor.field_name)"
          @update:model-value="form.data[descriptor.field_name] = $event"
          v-for="descriptor in episodeMetadataDescriptors"
        />
      </template>
    </form>

    <modal-footer
      :confirm-label="
        isEditing ? $t('main.save_changes') : $t('episodes.create')
      "
      :error-text="
        isDeleted && episodeToEdit?.id
          ? $t('main.edit_deleted_error', { name: episodeToEdit.name })
          : $t('episodes.edit_error')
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
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import MetadataField from '@/components/widgets/MetadataField.vue'
import TextField from '@/components/widgets/TextField.vue'
import TextareaField from '@/components/widgets/TextareaField.vue'

const { t } = useI18n()
const store = useStore()

// Props / Emits

const props = defineProps({
  active: { type: Boolean, default: false },
  episodeToEdit: { type: Object, default: () => ({}) },
  isDeleted: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

const emit = defineEmits(['cancel', 'confirm'])

// State

const form = ref({
  id: '',
  name: '',
  description: '',
  fps: '',
  data: { resolution: '' }
})
const nameField = ref(null)
// Keys of the episode data the form was filled with: a column deleted or
// renamed by someone else meanwhile took its key out of that data.
let openedDataKeys = []

const episodeStatusOptions = [
  { label: 'canceled', value: 'canceled' },
  { label: 'complete', value: 'complete' },
  { label: 'running', value: 'running' },
  { label: 'standby', value: 'standby' }
]

// Computed

const currentProduction = computed(() => store.getters.currentProduction)
const episodeMetadataDescriptors = computed(
  () => store.getters.episodeMetadataDescriptors
)

const isEditing = computed(() => Boolean(props.episodeToEdit?.id))

const modalTitle = computed(() =>
  isEditing.value
    ? `${t('episodes.edit_title')} ${props.episodeToEdit.name}`
    : t('episodes.new_episode')
)

// Functions

// The store changes its own episode: a page can hand over a copy of it.
const storedEntity = () =>
  store.getters.episodeMap?.get(props.episodeToEdit?.id) ?? props.episodeToEdit

const formToSend = () => ({
  ...form.value,
  data: dropRemovedDataKeys(
    form.value.data,
    openedDataKeys,
    storedEntity()?.data,
    episodeMetadataDescriptors.value.map(d => d.field_name)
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
    openedDataKeys = Object.keys(props.episodeToEdit.data || {})
    form.value = {
      id: props.episodeToEdit.id,
      name: props.episodeToEdit.name,
      status: props.episodeToEdit.status,
      description: props.episodeToEdit.description,
      data: {
        ...props.episodeToEdit.data,
        resolution: props.episodeToEdit.data.resolution || ''
      }
    }
  } else {
    openedDataKeys = []
    form.value.id = null
    form.value.name = ''
    form.value.status = 'running'
    form.value.description = ''
    form.value.data = {}
  }
}

// Watchers

watch(
  () => props.active,
  active => {
    if (active) resetForm()
  }
)

// A copy of the same episode, read again by the page, keeps what was typed.
watch(
  () => props.episodeToEdit,
  (episode, previousEpisode) => {
    if (!episode?.id || episode.id !== previousEpisode?.id) resetForm()
  }
)

// Lifecycle

onMounted(resetForm)
</script>
