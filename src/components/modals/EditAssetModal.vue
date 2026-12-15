<template>
  <base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
    <form @submit.prevent>
      <combobox
        :label="$t('assets.fields.type')"
        :options="assetTypeOptions"
        v-model="form.entity_type_id"
      />
      <combobox
        ref="episodeField"
        :label="$t('assets.fields.episode')"
        :options="episodeOptions"
        required
        v-model="form.source_id"
        v-if="isTVShow"
      />
      <text-field
        ref="nameField"
        :label="$t('assets.fields.name')"
        :maxlength="160"
        v-model.trim="form.name"
        @enter="runConfirmation"
        v-focus
      />
      <textarea-field
        :label="$t('assets.fields.description')"
        v-model="form.description"
        @keydown.enter="onDescriptionEnter"
      />
      <text-field
        :label="$t('shots.fields.resolution')"
        :placeholder="currentProduction?.resolution"
        v-model.trim="form.data.resolution"
        @enter="runConfirmation"
      />
      <template v-if="assetToEdit">
        <metadata-field
          :key="descriptor.id"
          :descriptor="descriptor"
          :entity="assetToEdit"
          @enter="runConfirmation"
          :model-value="getOwnValue(form.data, descriptor.field_name)"
          @update:model-value="form.data[descriptor.field_name] = $event"
          v-for="descriptor in assetMetadataDescriptors"
        />
      </template>
      <combobox-boolean
        :label="$t('assets.fields.shared')"
        v-model="form.is_shared"
        @enter="runConfirmation"
      />
    </form>

    <div class="has-text-right">
      <a
        :class="{
          button: true,
          'is-primary': true,
          'is-loading': isLoadingStay
        }"
        role="button"
        tabindex="0"
        @click="confirmAndStayClicked"
        @keydown.enter.prevent="confirmAndStayClicked"
        @keydown.space.prevent="confirmAndStayClicked"
        v-if="!assetToEdit?.id"
      >
        {{ $t('main.create_and_add_another') }}
      </a>
      <a
        :class="{
          button: true,
          'is-primary': true,
          'is-loading': isLoading
        }"
        role="button"
        tabindex="0"
        @click="confirmClicked"
        @keydown.enter.prevent="confirmClicked"
        @keydown.space.prevent="confirmClicked"
      >
        {{ isEditing ? $t('main.save_changes') : $t('assets.create') }}
      </a>
      <button class="button is-link" @click="$emit('cancel')">
        {{ $t('main.close') }}
      </button>
      <p class="error has-text-right info-message" v-if="isError">
        {{
          isDeleted && assetToEdit?.id
            ? $t('main.edit_deleted_error', { name: assetToEdit.name })
            : $t('assets.edit_fail')
        }}
      </p>
      <p class="success has-text-right info-message" v-if="isSuccess">
        {{ assetSuccessText }}
      </p>
    </div>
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
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxBoolean from '@/components/widgets/ComboboxBoolean.vue'
import MetadataField from '@/components/widgets/MetadataField.vue'
import TextField from '@/components/widgets/TextField.vue'
import TextareaField from '@/components/widgets/TextareaField.vue'

const { t } = useI18n()
const store = useStore()

const props = defineProps({
  active: { type: Boolean, default: false },
  assetToEdit: { type: Object, default: () => ({}) },
  isDeleted: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  isLoadingStay: { type: Boolean, default: false },
  isSuccess: { type: Boolean, default: false }
})

const emit = defineEmits(['cancel', 'confirm', 'confirm-and-stay'])

const form = ref({
  name: '',
  description: '',
  source_id: 'null',
  data: { resolution: '' },
  is_shared: 'false'
})
const assetSuccessText = ref('')
const episodeField = ref(null)
const nameField = ref(null)
// Keys of the asset data the form was filled with: a column deleted or
// renamed by someone else meanwhile took its key out of that data.
let openedDataKeys = []

const assetCreated = computed(() => store.getters.assetCreated)
const assetMetadataDescriptors = computed(
  () => store.getters.assetMetadataDescriptors
)
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const episodes = computed(() => store.getters.episodes)
const isTVShow = computed(() => store.getters.isTVShow)
const openProductions = computed(() => store.getters.openProductions)
const productionAssetTypeOptions = computed(
  () => store.getters.productionAssetTypeOptions
)

const isEditing = computed(() => Boolean(props.assetToEdit?.id))
const isSaving = computed(() => props.isLoading || props.isLoadingStay)

// An asset can have a type its production does not offer: the form keeps it,
// or a save would move the asset to the first type offered.
const assetTypeOptions = computed(() => {
  const options = productionAssetTypeOptions.value
  const typeId = props.assetToEdit?.asset_type_id
  if (!typeId || options.some(option => option.value === typeId)) {
    return options
  }
  return [
    ...options,
    { label: props.assetToEdit.asset_type_name, value: typeId }
  ]
})

const modalTitle = computed(() =>
  isEditing.value
    ? `${t('assets.edit_title')} ${props.assetToEdit.name}`
    : t('assets.new_asset')
)

const episodeOptions = computed(() => {
  const options = episodes.value.map(episode => ({
    label: episode.name,
    value: episode.id
  }))
  if (currentProduction.value?.production_style !== 'video-game') {
    options.unshift({ label: t('main.main_pack'), value: 'null' })
  }
  return options
})

const focusName = () => {
  nameField.value?.focus()
}

const validateForm = () => {
  if (isTVShow.value && !episodeField.value?.isValid) {
    episodeField.value?.focus()
    return false
  }
  if (!form.value.name) {
    focusName()
    return false
  }
  return true
}

// The store changes its own asset: a page can hand over a copy of it.
const storedEntity = () =>
  store.getters.assetMap?.get(props.assetToEdit?.id) ?? props.assetToEdit

const buildPayload = () => ({
  ...form.value,
  data: dropRemovedDataKeys(
    form.value.data,
    openedDataKeys,
    storedEntity()?.data,
    assetMetadataDescriptors.value.map(d => d.field_name)
  ),
  is_shared: form.value.is_shared === 'true'
})

const confirmClicked = () => {
  if (isSaving.value || !validateForm()) return
  emit('confirm', buildPayload())
}

const confirmAndStayClicked = () => {
  if (isSaving.value || !validateForm()) return
  emit('confirm-and-stay', buildPayload())
}

const runConfirmation = () => {
  if (isEditing.value) confirmClicked()
  else confirmAndStayClicked()
}

// Ctrl+Enter, or Cmd+Enter on a Mac. A single listener, so that a press with
// both keys held sends the form once.
const onDescriptionEnter = event => {
  if (isSendShortcut(event)) {
    runConfirmation()
  }
}

const getEntityTypeIdDefaultValue = () =>
  props.assetToEdit.asset_type_id || assetTypeOptions.value[0]?.value

const resetForm = () => {
  if (isEditing.value) {
    openedDataKeys = Object.keys(props.assetToEdit.data || {})
    form.value = {
      entity_type_id: getEntityTypeIdDefaultValue(),
      project_id: props.assetToEdit.project_id,
      name: props.assetToEdit.name,
      description: props.assetToEdit.description,
      source_id:
        props.assetToEdit.source_id || props.assetToEdit.episode_id || 'null',
      data: {
        ...props.assetToEdit.data,
        resolution: props.assetToEdit.data?.resolution || ''
      },
      is_shared: String(props.assetToEdit.is_shared === true)
    }
  } else {
    openedDataKeys = []
    const options = productionAssetTypeOptions.value
    // The type of the previous form stays when the production offers it.
    if (!options.some(option => option.value === form.value.entity_type_id)) {
      form.value.entity_type_id = options[0]?.value
    }
    if (openProductions.value.length > 0) {
      form.value.project_id = currentProduction.value?.id || ''
    }
    form.value.name = ''
    form.value.description = ''
    form.value.source_id = ['all', 'main'].includes(currentEpisode.value?.id)
      ? 'null'
      : currentEpisode.value?.id || 'null'
    form.value.data = {}
    form.value.is_shared = 'false'
  }
}

// A copy of the same asset, read again by the page, keeps what was typed.
watch(
  () => props.assetToEdit,
  (asset, previousAsset) => {
    if (!asset?.id || asset.id !== previousAsset?.id) resetForm()
  }
)

watch(assetCreated, value => {
  assetSuccessText.value = isEditing.value
    ? t('assets.edit_success', { name: value })
    : t('assets.new_success', { name: value })
})

watch(
  () => props.active,
  active => {
    assetSuccessText.value = ''
    resetForm()
    if (active) {
      setTimeout(() => {
        focusName()
      }, 100)
    }
  }
)

watch(currentProduction, () => {
  form.value.entity_type_id = null
  resetForm()
})

onMounted(() => {
  resetForm()
  assetSuccessText.value = ''
})

defineExpose({ focusName })
</script>

<style lang="scss" scoped>
.info-message {
  margin-top: var(--space-4);
}
</style>
