<template>
  <base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
    <text-field
      ref="nameField"
      :label="$t('schedule.milestone.name')"
      :maxlength="40"
      v-model.trim="form.name"
      @enter="confirm"
      v-focus
    />
    <combobox-simple
      class="field"
      :label="$t('schedule.milestone.type')"
      locale-key-prefix="schedule.milestone.types."
      :options="typeOptions"
      v-model="form.milestone_type"
    />
    <combobox-department
      class="field"
      :label="$t('main.department')"
      v-model="form.department_id"
    />
    <color-field
      class="mt2"
      :label="$t('schedule.milestone.color')"
      :model-value="displayedColor"
      @update:model-value="color => (form.color = color)"
    />
    <button-simple
      class="button is-link error"
      :text="$t('schedule.milestone.delete_milestone')"
      @click="$emit('remove-milestone', milestoneToEdit)"
      v-if="isEdit"
    />
    <modal-footer
      :confirm-label="
        isEdit ? $t('main.save_changes') : $t('schedule.milestone.add')
      "
      :error-text="$t('schedule.milestone.error')"
      :is-error="isError"
      :is-loading="isLoading"
      :is-disabled="!isFormFilled"
      @confirm="confirm"
      @cancel="$emit('cancel')"
    />
  </base-modal>
</template>

<script setup>
/*
 * Modal used to edit and create milestones.
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormat } from '@/composables/format'
import {
  DEFAULT_MILESTONE_TYPE,
  MILESTONE_TYPE_COLORS,
  MILESTONE_TYPES
} from '@/lib/milestones'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ColorField from '@/components/widgets/ColorField.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxSimple from '@/components/widgets/ComboboxSimple.vue'
import TextField from '@/components/widgets/TextField.vue'

const { t } = useI18n()
const { formatDisplayDate } = useFormat()

// Props / Emits
// --------------------------------------------------------------------------

const props = defineProps({
  active: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  milestoneToEdit: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['cancel', 'confirm', 'remove-milestone'])

// State
// --------------------------------------------------------------------------

// form.color stays null until picked by hand, so the milestone keeps
// following its type color.
const form = ref({ name: '' })
const nameField = ref(null)

const typeOptions = MILESTONE_TYPES.map(value => ({ label: value, value }))

// Computed
// --------------------------------------------------------------------------

const isEdit = computed(() => props.milestoneToEdit.id !== undefined)

const isFormFilled = computed(() => form.value.name.length > 0)

const displayedColor = computed(
  () => form.value.color || MILESTONE_TYPE_COLORS[form.value.milestone_type]
)

const modalTitle = computed(() =>
  t(
    isEdit.value
      ? 'schedule.milestone.edit_milestone'
      : 'schedule.milestone.add_milestone',
    { date: formatDisplayDate(props.milestoneToEdit.date) }
  )
)

// Functions
// --------------------------------------------------------------------------

const confirm = () => {
  // Enter in a field lands here too, past the grayed or loading confirm
  // button.
  if (props.isLoading || !isFormFilled.value) return
  emit('confirm', form.value)
}

const reset = () => {
  const milestone = props.milestoneToEdit
  form.value = {
    id: milestone.id || undefined,
    name: milestone.name || '',
    date: milestone.date,
    milestone_type: milestone.milestone_type || DEFAULT_MILESTONE_TYPE,
    color: milestone.color || null,
    department_id: milestone.department_id || null
  }
}

// Watchers
// --------------------------------------------------------------------------

watch(
  () => props.active,
  active => {
    if (active) {
      reset()
      setTimeout(() => {
        nameField.value?.focus()
      }, 1000)
    }
  }
)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  reset()
  nextTick(() => {
    nameField.value?.focus()
  })
})
</script>
