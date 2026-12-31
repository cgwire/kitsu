<template>
  <div class="month-field flexcolumn">
    <label class="label" v-if="label.length > 0">
      {{ label }}
    </label>
    <div class="date-selector">
      <combobox-number :options="availableYears" v-model="selectedYear" />
      <combobox-number :options="availableMonths" v-model="selectedMonth" />
    </div>
  </div>
</template>
<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import moment from 'moment'
import { getMonthsBetween, range } from '@/lib/time'

import ComboboxNumber from '@/components/widgets/ComboboxNumber.vue'

// The dates are days, as YYYY-MM-DD: a Date can fall in another month from one
// time zone to another.
const props = defineProps({
  label: {
    type: String,
    default: ''
  },
  minDate: {
    type: String,
    required: true
  },
  maxDate: {
    type: String,
    required: true
  },
  modelValue: {
    type: String,
    default: null
  }
})

const emit = defineEmits(['update:model-value'])

const selectedMonth = ref(null)
const selectedYear = ref(null)
const months = ref([])
const silent = ref(false)

const getYearAndMonth = day => day.split('-').map(Number)

const emitMonth = (year, month) => {
  emit('update:model-value', `${year}-${String(month).padStart(2, '0')}-01`)
}

const selectModelValue = () => {
  if (props.modelValue) {
    const [year, month] = getYearAndMonth(props.modelValue)
    selectedMonth.value = month
    selectedYear.value = year
  }
}

selectModelValue()

onMounted(() => {
  months.value = range(1, 12).map(month => ({
    value: month,
    label: moment()
      .month(month - 1)
      .format('MMMM')
  }))
})

// The month the field holds is offered even out of the bounds: the lists would
// show another one. The first month is too, when the last one comes before it.
const availableDates = computed(() => {
  const { maxDate, minDate, modelValue } = props
  const [year, month] = getYearAndMonth(modelValue || minDate)
  const lastDate = maxDate > minDate ? maxDate : minDate
  return [{ year, month }, ...getMonthsBetween(minDate, lastDate)]
})

const availableYears = computed(() => {
  const years = new Set(availableDates.value.map(({ year }) => year))
  return [...years]
    .sort((a, b) => a - b)
    .map(year => ({
      value: year,
      label: year
    }))
})

const availableMonths = computed(() => {
  const currentYear = selectedYear.value || availableYears.value[0].value
  return months.value.filter(({ value }) =>
    availableDates.value.some(
      ({ year, month }) => year === currentYear && month === value
    )
  )
})

watch(
  () => props.modelValue,
  () => {
    silent.value = true
    selectModelValue()
    nextTick(() => {
      silent.value = false
    })
  }
)

watch(selectedMonth, newMonth => {
  if (silent.value) return
  emitMonth(selectedYear.value, newMonth)
})

watch(selectedYear, newYear => {
  if (silent.value) return
  nextTick(() => {
    selectedMonth.value = availableMonths.value[0].value
    emitMonth(newYear, selectedMonth.value)
  })
})
</script>

<style lang="scss" scoped>
.date-selector {
  display: flex;
  gap: var(--space-4);
}
</style>
