<template>
  <base-modal :active="active" :title="modalTitle" @cancel="$emit('cancel')">
    <p class="explanation" v-if="!isEditing">
      {{ $t('closures.explanation') }}
    </p>
    <form @submit.prevent="confirm">
      <div class="closure-dates">
        <div class="field">
          <label class="label">
            {{ $t('main.start_date') }}
          </label>
          <date-field
            utc
            :can-delete="false"
            :with-margin="false"
            :model-value="form.startDate"
            @update:model-value="onStartDateChange"
          />
        </div>
        <arrow-right-icon class="closure-arrow" />
        <div class="field">
          <label class="label">
            {{ $t('main.end_date') }}
          </label>
          <date-field
            utc
            :can-delete="false"
            :with-margin="false"
            :model-value="form.endDate"
            @update:model-value="onEndDateChange"
          />
        </div>
        <span class="closure-count" v-if="nbWorkingDays !== null">
          {{ $t('closures.nb_working_days', { count: nbWorkingDays }) }}
        </span>
      </div>
      <text-field
        :label="`${$t('main.description')} (${$t('main.optional')})`"
        :placeholder="$t('closures.description_placeholder')"
        :required="false"
        v-model.trim="form.description"
        @enter="confirm"
      />
    </form>
    <button-simple
      class="button is-link error delete-closure"
      :disabled="isLoading"
      :text="$t('closures.delete')"
      @click="remove"
      v-if="deletable && isEditing"
    />
    <modal-footer
      :confirm-label="isEditing ? $t('main.save_changes') : $t('closures.add')"
      :error-text="
        isDeleteError
          ? $t('closures.delete_error')
          : isTooLong
            ? $t('closures.too_long', { count: MAX_DAYS })
            : $t('closures.edit_error')
      "
      :is-disabled="isTooLong"
      :is-error="isError || isDeleteError || isTooLong"
      :is-loading="isLoading"
      @confirm="confirm"
      @cancel="$emit('cancel')"
    />
  </base-modal>
</template>

<script setup>
import { ArrowRightIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { countWeekWorkingDays, getUserDay, utcDayToLocalDate } from '@/lib/time'

import BaseModal from '@/components/modals/BaseModal.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import DateField from '@/components/widgets/DateField.vue'
import TextField from '@/components/widgets/TextField.vue'

// Zou refuses a closure of more than 366 days: it lists its days one by one
const MAX_DAYS = 366

const { t } = useI18n()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  active: { type: Boolean, default: false },
  closureToEdit: { type: Object, default: () => ({}) },
  // shows a delete button when it edits a closure
  deletable: { type: Boolean, default: false },
  isDeleteError: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

const emit = defineEmits(['cancel', 'confirm', 'delete'])

// State
// --------------------------------------------------------------------------
const form = ref({
  startDate: null,
  endDate: null,
  description: null
})

// Computed
// --------------------------------------------------------------------------
const isEditing = computed(() => Boolean(props.closureToEdit?.id))

const modalTitle = computed(() =>
  isEditing.value ? t('closures.edit_title') : t('closures.add')
)

const isTooLong = computed(
  () =>
    Boolean(form.value.startDate && form.value.endDate) &&
    moment
      .utc(form.value.endDate)
      .diff(moment.utc(form.value.startDate), 'days') >= MAX_DAYS
)

// The other closures stay counted: an edit does not count its own days out
const nbWorkingDays = computed(() =>
  form.value.startDate && form.value.endDate && !isTooLong.value
    ? countWeekWorkingDays(
        moment.utc(form.value.startDate),
        moment.utc(form.value.endDate)
      )
    : null
)

// Functions
// --------------------------------------------------------------------------
const confirm = () => {
  if (props.isLoading || isTooLong.value) return
  emit('confirm', {
    date: form.value.startDate,
    end_date: form.value.endDate,
    description: form.value.description
  })
}

const remove = () => {
  if (props.isLoading) return
  emit('delete', props.closureToEdit)
}

// The utc date fields hold a day as the Date at its UTC midnight
const toUtcDay = date => (date ? moment.utc(date).toDate() : null)

const resetForm = () => {
  const today = getUserDay().toDate()
  const closure = props.closureToEdit || {}
  form.value = {
    startDate: toUtcDay(closure.date) || today,
    endDate: toUtcDay(closure.end_date || closure.date) || today,
    description: closure.description || null
  }
}

// Compare the days the utc fields show, whatever the time or the type (Date
// or 'YYYY-MM-DD' string) of their values.
const isBeforeDay = (date, otherDate) =>
  utcDayToLocalDate(date) < utcDayToLocalDate(otherDate)

// The picked date wins and the other one follows, as in the day off form:
// Zou refuses a closure that ends before it starts.
const onStartDateChange = date => {
  form.value.startDate = date
  if (date && form.value.endDate && isBeforeDay(form.value.endDate, date)) {
    form.value.endDate = date
  }
}

const onEndDateChange = date => {
  form.value.endDate = date
  if (date && form.value.startDate && isBeforeDay(date, form.value.startDate)) {
    form.value.startDate = date
  }
}

// Watchers
// --------------------------------------------------------------------------
// Reset on each opening, and when another closure comes in while open
watch(
  [() => props.active, () => props.closureToEdit],
  ([isActive]) => {
    if (isActive) resetForm()
  },
  { immediate: true }
)
</script>

<style lang="scss" scoped>
.explanation {
  color: var(--text-alt);
  margin-bottom: var(--space-4);
}

.closure-dates {
  align-items: flex-end;
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin-bottom: var(--space-5);

  .field {
    margin-bottom: 0;
  }
}

.closure-arrow {
  color: var(--text);
  height: 18px;
  margin-bottom: 10px;
  opacity: 0.6;
  width: 18px;
}

.closure-count {
  background: rgba(var(--skeleton-rgb), 0.25);
  border-radius: var(--radius-pill);
  color: var(--text-strong);
  font-size: var(--font-size-2xs);
  font-weight: 600;
  margin-bottom: 8px;
  padding: 2px var(--space-2);
}
</style>
