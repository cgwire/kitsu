<template>
  <tr class="datatable-row">
    <td class="datatable-row-header total-header card-head" colspan="3">
      <div class="pa05">
        {{ $t('main.total') }}
      </div>
    </td>
    <td class="month"></td>
    <td class="month"></td>
    <template v-if="isShowingExpenses">
      <td :key="month" class="month" v-for="month in monthsBetweenStartAndNow">
        {{
          convertedExpenses[month.format('YYYY-MM')]?.toLocaleString(localeCode)
        }}
      </td>
      <td
        class="total-cost costs expenses"
        :data-label="$t('budget.costs')"
        v-if="isShowingExpenses"
      >
        {{ convertedExpenses.total?.toLocaleString(localeCode) }}
      </td>
      <td
        class="total-cost"
        :data-label="$t('budget.previsional_costs')"
        v-if="isShowingExpenses"
      >
        {{ donePrevisional.total?.toLocaleString(localeCode) }}
      </td>
      <td
        class="total-cost gap"
        :class="{
          positive: donePrevisional.total > convertedExpenses.total,
          negative: donePrevisional.total < convertedExpenses.total
        }"
        :data-label="$t('budget.difference')"
        v-if="isShowingExpenses"
      >
        {{
          (donePrevisional.total - convertedExpenses.total).toLocaleString(
            localeCode
          )
        }}
      </td>
    </template>

    <td
      class="month"
      :key="month"
      v-for="month in isShowingExpenses
        ? monthsBetweenNowAndEnd
        : monthsBetweenProductionDates"
    >
      {{ getTotalMonthCost(month) }}
    </td>

    <td class="total-cost remaining-previsional" v-if="isShowingExpenses">
      {{ remainingPrevisional.total?.toLocaleString(localeCode) }}
    </td>
    <td class="total-cost expense-and-remaining" v-if="isShowingExpenses">
      {{
        (convertedExpenses.total + remainingPrevisional.total).toLocaleString(
          localeCode
        )
      }}
    </td>
    <td class="total-cost card-total">
      {{ getTotalMonthCost('total') }}
    </td>
    <td
      class="total-cost gap"
      :class="{
        positive: totalGap > 0,
        negative: totalGap < 0
      }"
      v-if="isShowingExpenses"
    >
      {{ totalGap.toLocaleString(localeCode) }}
    </td>
    <td class="actions"></td>
  </tr>
</template>

<script setup>
import { localeCode } from '@/lib/lang'
import { computed } from 'vue'

const props = defineProps({
  totalEntry: {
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

const totalGap = computed(() => {
  if (!props.isShowingExpenses) return 0

  const totalEntryTotal = Number(props.totalEntry?.total) || 0
  const convertedExpensesTotal = Number(props.convertedExpenses?.total) || 0
  const remainingPrevisionalTotal =
    Number(props.remainingPrevisional?.total) || 0

  return totalEntryTotal - (convertedExpensesTotal + remainingPrevisionalTotal)
})

/*
 * It returns the total cost for a given month: salaries and items.
 * 'total' is a valid key to get the total cost for all the months.
 */
const getTotalMonthCost = month => {
  const monthKey = month === 'total' ? month : month.format('YYYY-MM')
  const rawCost =
    month === 'total'
      ? props.totalEntry?.total
      : props.totalEntry?.monthCosts?.[monthKey]

  const cost = Number(rawCost) || 0
  return cost > 0 ? cost.toLocaleString(localeCode.value) : ''
}
</script>

<style lang="scss" scoped>
th.month {
  text-align: center;
  max-width: 80px;
  min-width: 80px;
  width: 80px;
}

td.month {
  text-align: right;
  max-width: 80px;
  min-width: 80px;
  width: 80px;
}

.total-cost {
  font-weight: bold;
  text-align: right;
  max-width: 100px;
  width: 100px;
}
</style>
