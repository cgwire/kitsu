<template>
  <div class="period-stepper">
    <label class="label" :for="id" v-if="label">{{ label }}</label>
    <div class="stepper">
      <button-simple
        class="previous-period"
        icon="left"
        :disabled="isFirstPeriod"
        :title="$t(titleKeys.previous)"
        @click="shift(-1)"
      />
      <date-field
        class="period-field"
        :class="{ year: isYearPicker }"
        :can-delete="false"
        :id="id"
        :max-date="maxDate"
        :min-date="minDate"
        :picker="picker"
        :with-margin="false"
        v-model="period"
      />
      <button-simple
        class="next-period"
        icon="right"
        :disabled="isLastPeriod"
        :title="$t(titleKeys.next)"
        @click="shift(1)"
      />
    </div>
  </div>
</template>

<script setup>
/*
 * The period of a page, a month or a year, from the first year of the page up
 * to now: arrows step to the period before or after, the field picks one.
 */
import moment from 'moment-timezone'
import { computed } from 'vue'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import DateField from '@/components/widgets/DateField.vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  firstYear: { type: Number, default: () => moment().year() },
  // the id of the field, for its label
  id: { type: String, default: 'period' },
  label: { type: String, default: '' },
  // from 1 to 12; a year picker keeps it as it is
  month: { type: Number, default: () => moment().month() + 1 },
  picker: {
    type: String,
    default: 'month',
    validator: value => ['month', 'year'].includes(value)
  },
  year: { type: Number, default: () => moment().year() }
})

// change: { year, month }, the month from 1 to 12
const emit = defineEmits(['change'])

// Computed
// --------------------------------------------------------------------------
const isFirstPeriod = computed(() => {
  if (props.year !== props.firstYear) return props.year < props.firstYear
  return isYearPicker.value || props.month === 1
})

const isLastPeriod = computed(() => {
  const now = moment()
  if (props.year !== now.year()) return props.year > now.year()
  return isYearPicker.value || props.month >= now.month() + 1
})

const isYearPicker = computed(() => props.picker === 'year')

const maxDate = computed(() => moment().toDate())
const minDate = computed(() => new Date(props.firstYear, 0, 1))

// The month picker counts its months from 0.
const period = computed({
  get: () =>
    isYearPicker.value
      ? props.year
      : { month: props.month - 1, year: props.year },
  set: value => {
    if (isYearPicker.value) {
      emit('change', { year: value, month: props.month })
    } else {
      emit('change', { year: value.year, month: value.month + 1 })
    }
  }
})

const titleKeys = computed(() =>
  isYearPicker.value
    ? { previous: 'schedule.previous_year', next: 'schedule.next_year' }
    : { previous: 'schedule.previous_month', next: 'schedule.next_month' }
)

// Functions
// --------------------------------------------------------------------------
const shift = step => {
  if (isYearPicker.value) {
    emit('change', { year: props.year + step, month: props.month })
  } else {
    const month = moment({ year: props.year, month: props.month - 1 }).add(
      step,
      'months'
    )
    emit('change', { year: month.year(), month: month.month() + 1 })
  }
}
</script>

<style lang="scss" scoped>
.stepper {
  display: flex;

  .button,
  :deep(.dp--input) {
    position: relative;

    // the borders overlap: the focused one goes over its neighbors, the
    // hovered one over the focused one
    &:focus {
      z-index: 1;
    }

    &:hover {
      z-index: 2;
    }
  }

  .button {
    height: var(--control-height);
  }

  .previous-period {
    border-bottom-right-radius: 0;
    border-top-right-radius: 0;
  }

  .period-field {
    margin: 0 -1px;
  }

  .next-period {
    border-bottom-left-radius: 0;
    border-top-left-radius: 0;
  }
}

// #app .dp--input sets the size globally; the id outranks the scope
#app .period-field :deep(.dp--input) {
  // the border of the buttons: in dark mode, the lighter one of the picker
  // made the field look taller than them
  --dp-border-color: var(--border);
  // the dark one of the picker vanished on the panel: the one of the selects
  background: var(--background);
  border-radius: 0;
  height: var(--control-height);
  text-align: center;
  // the longest month of the locales, "2026. szeptember"
  width: 150px;
}

#app .period-field.year :deep(.dp--input) {
  width: 90px;
}

// a phone header stretches the period over its line
@media screen and (max-width: 768px) {
  .period-stepper.phone-lead {
    .period-field {
      flex: 1;
      min-width: 0;

      :deep(.datepicker) {
        max-width: none;
      }

      :deep(.datepicker > *) {
        flex: 1;
      }
    }
  }

  #app .period-stepper.phone-lead .period-field :deep(.dp--input) {
    width: 100%;
  }
}
</style>
