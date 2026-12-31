<template>
  <tr class="datatable-row" :key="personEntry.id">
    <td class="position datatable-row-header card-meta">
      {{ $t('budget.positions.' + (personEntry.position || 'artist')) }}
    </td>
    <td class="seniority datatable-row-header card-meta">
      {{ $t('budget.seniorities.' + (personEntry.seniority || 'junior')) }}
    </td>
    <td class="name datatable-row-header card-head">
      <div class="flexrow">
        <people-avatar
          class="flexrow-item"
          :person="personMap.get(personEntry.person_id)"
          :is-link="false"
          :size="20"
          v-if="personEntry.person_id"
        />
        <people-name
          :person="personMap.get(personEntry.person_id)"
          v-if="personEntry.person_id"
        />
        <span class="new-hiring" v-else>
          {{ $t('budget.new_hiring') }}
        </span>
      </div>
    </td>
    <td class="base-salary-header text-right entry-data card-meta">
      {{ (personEntry.monthly_salary || 0).toLocaleString(localeCode) }}
    </td>
    <td class="duration-header text-right entry-data card-meta">
      {{ personEntry.months_duration }}
    </td>

    <template v-if="isShowingExpenses">
      <td
        :key="personEntry.id + '-' + month"
        class="costs"
        :class="{ negative: isOverEstimate(month) }"
        v-for="month in monthsBetweenStartAndNow"
      >
        {{
          personExpense?.[month.format('YYYY-MM')]?.toLocaleString(localeCode)
        }}
      </td>
      <td
        class="total-cost remaining-previsional"
        :data-label="$t('budget.costs')"
        v-if="isShowingExpenses"
      >
        {{ personExpense.total.toLocaleString(localeCode) }}
      </td>
      <td
        class="total-cost"
        :data-label="$t('budget.previsional_costs')"
        v-if="isShowingExpenses"
      >
        {{ personDonePrevisional.toLocaleString(localeCode) }}
      </td>
      <td
        class="total-cost gap"
        :class="{
          positive: personDonePrevisional > personExpense.total,
          negative: personDonePrevisional < personExpense.total
        }"
        :data-label="$t('budget.difference')"
        v-if="isShowingExpenses"
      >
        {{
          (personDonePrevisional - personExpense.total).toLocaleString(
            localeCode
          )
        }}
      </td>
    </template>
    <td
      :key="personEntry.id + '-' + month"
      class="month value-cell"
      v-for="month in isShowingExpenses
        ? monthsBetweenNowAndEnd
        : monthsBetweenProductionDates"
    >
      <div
        class="cell-editor"
        v-if="personEntry.monthCosts[month.format('YYYY-MM')]"
      >
        <button
          class="clear-exception"
          type="button"
          :title="$t('budget.clear_exception')"
          @click="
            $emit('add-person-exception', { personEntry, month, value: null })
          "
          v-if="hasException(personEntry, month)"
        >
          <x-icon :size="12" />
        </button>
        <input
          class="input-editor"
          :class="{ 'has-exception': hasException(personEntry, month) }"
          type="number"
          min="0"
          step="1"
          :value="getShownAmount(month)"
          @blur="onAmountBlur"
          @change="onAmountChange(month, $event.target.value)"
          @input="onAmountInput(month, $event.target.value)"
        />
      </div>
      <span v-else>&nbsp;</span>
    </td>
    <td class="total-cost remaining-previsional" v-if="isShowingExpenses">
      {{ personRemainingPrevisional.toLocaleString(localeCode) }}
    </td>
    <td class="total-cost expense-and-remaining" v-if="isShowingExpenses">
      {{
        (personExpense.total + personRemainingPrevisional).toLocaleString(
          localeCode
        )
      }}
    </td>
    <td class="total-cost card-total">
      {{ personEntry.total.toLocaleString(localeCode) }}
    </td>
    <td
      class="total-cost gap"
      :class="{
        positive: personTotalGap > 0,
        negative: personTotalGap < 0
      }"
      v-if="isShowingExpenses"
    >
      {{ personTotalGap.toLocaleString(localeCode) }}
    </td>
    <row-actions-cell
      @delete-clicked="$emit('delete-budget-entry', personEntry)"
      @edit-clicked="$emit('edit-budget-entry', personEntry)"
    />
  </tr>
</template>

<script setup>
import { XIcon } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useStore } from 'vuex'

import { getMonthCost } from '@/lib/budget'
import { localeCode } from '@/lib/lang'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import RowActionsCell from '@/components/cells/RowActionsCell.vue'

const emit = defineEmits([
  'delete-budget-entry',
  'edit-budget-entry',
  'add-person-exception'
])

const store = useStore()

const props = defineProps({
  personEntry: {
    type: Object,
    required: true
  },
  departmentEntry: {
    type: Object,
    required: true
  },
  isShowingExpenses: {
    type: Boolean,
    required: true
  },
  monthsBetweenStartAndNow: {
    type: Array,
    required: true
  },
  monthsBetweenNowAndEnd: {
    type: Array,
    required: true
  },
  monthsBetweenProductionDates: {
    type: Array,
    required: true
  },
  convertedExpenses: {
    type: Object,
    required: true
  },
  donePrevisional: {
    type: Object,
    required: true
  },
  remainingPrevisional: {
    type: Object,
    required: true
  }
})

// The amount of the cell being typed in. The event that follows the save of
// another one often comes meanwhile and draws every row again: the cell would
// take its former amount back under the keys.
const typedAmount = ref(null)

const personMap = computed(() => store.getters.personMap)

const personDonePrevisional = computed(() => {
  return (
    props.donePrevisional[props.departmentEntry.id]?.[
      props.personEntry.budget_entry_id
    ] || 0
  )
})

const personRemainingPrevisional = computed(() => {
  return (
    props.remainingPrevisional[props.departmentEntry.id]?.[
      props.personEntry.budget_entry_id
    ] || 0
  )
})

const personExpense = computed(() => {
  return (
    props.convertedExpenses[props.personEntry.department_id]?.[
      props.personEntry.person_id
    ] || { total: 0 }
  )
})

const personTotalGap = computed(() => {
  return props.isShowingExpenses
    ? props.personEntry.total -
        (personExpense.value.total + personRemainingPrevisional.value)
    : 0
})

/* It tells whether the person has an explicit salary override for the given
 * month, as opposed to the salary computed from the daily rate.
 */
const hasException = (personEntry, month) => {
  const monthKey = typeof month === 'string' ? month : month.format('YYYY-MM')
  return personEntry.exceptions?.[monthKey] != null
}

const getShownAmount = month =>
  typedAmount.value?.monthKey === month.format('YYYY-MM')
    ? typedAmount.value.amount
    : getMonthCost(props.personEntry, month)

// A switch to another window leaves the cell its focus. Safari sends a blur
// then, without the change that saves the amount.
const onAmountBlur = ({ target }) => {
  if (document.activeElement !== target) typedAmount.value = null
}

const onAmountInput = (month, amount) => {
  typedAmount.value = { amount, monthKey: month.format('YYYY-MM') }
}

const onAmountChange = (month, value) => {
  typedAmount.value = null
  emit('add-person-exception', {
    personEntry: props.personEntry,
    month,
    value
  })
}

/* It tells whether the real cost spent for the given month went over the
 * estimated cost, so the cell can be flagged when showing real costs.
 */
const isOverEstimate = month => {
  const monthKey = typeof month === 'string' ? month : month.format('YYYY-MM')
  const realCost = personExpense.value?.[monthKey]
  if (realCost == null) return false
  return realCost > getMonthCost(props.personEntry, monthKey)
}
</script>

<style lang="scss" scoped>
@use '@/components/pages/budget/budget.scss';
</style>
