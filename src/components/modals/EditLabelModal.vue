<template>
  <base-modal
    :active="active"
    :title="$t('breakdown.edit_label')"
    @cancel="$emit('cancel')"
  >
    <form @submit.prevent>
      <combobox
        :label="$t('breakdown.label')"
        :options="typeOptions"
        @enter="confirm"
        v-model="form.label"
        v-focus
      />
    </form>

    <modal-footer
      :confirm-label="$t('breakdown.change_label')"
      :error-text="$t('breakdown.save_error')"
      :is-error="isError"
      :is-loading="isLoading"
      @confirm="confirm"
      @cancel="$emit('cancel')"
    />
  </base-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import Combobox from '@/components/widgets/Combobox.vue'

const { t } = useI18n()

// Props / Emits

const props = defineProps({
  active: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  label: { type: String, default: 'animate' }
})

const emit = defineEmits(['cancel', 'confirm'])

// State

const form = ref({ label: 'animate' })

// Computed

const typeOptions = computed(() => [
  { label: t('breakdown.options.animate'), value: 'animate' },
  { label: t('breakdown.options.fixed'), value: 'fixed' }
])

// Functions

const confirm = () => {
  if (!props.isLoading) emit('confirm', form.value)
}

// Watchers

// Each opening drops a choice that was not saved
watch(
  () => props.active,
  isActive => {
    if (isActive) form.value.label = props.label
  }
)
</script>
