<template>
  <div class="flexcolumn analytics-container">
    <h3 class="has-text-centered strong mt1">
      {{ $t('budget.analytics') }}
    </h3>

    <div v-if="budgets.length > 0 && budgetDepartments.length > 0">
      <p class="has-text-centered mt1 strong total">
        {{ amount.toLocaleString(localeCode) }} {{ currency || 'USD' }}
      </p>
      <p class="has-text-centered mt1">
        {{ budgetDepartments.length }} {{ $t('budget.departments') }} -
        {{ budgetEntries.length }} {{ $t('budget.entries') }} -
        {{ monthsBetweenProductionDates.length }} {{ $t('budget.months') }}
      </p>
    </div>
    <empty-section
      :icon="ChartPieIcon"
      :text="$t('budget.no_analytics_to_show')"
      v-if="budgets.length === 0 || budgetDepartments.length === 0"
    />
    <div class="mt1 flexcolumn" v-else>
      <h4>
        {{ $t('budget.cash_repartition') }}
      </h4>
      <pie-chart
        class="mb1"
        :legend="false"
        :data="pieChartData"
        :colors="pieChartColors"
        height="200px"
      ></pie-chart>
      <h4>
        {{ $t('budget.cash_evolution') }}
      </h4>
      <column-chart
        :legend="false"
        :data="columnChartData"
        height="240px"
      ></column-chart>
    </div>
  </div>
</template>

<script setup>
import { ChartPieIcon } from '@lucide/vue'

import { localeCode } from '@/lib/lang'

import EmptySection from '@/components/widgets/EmptySection.vue'

defineProps({
  amount: {
    type: Number,
    default: 0
  },
  currency: {
    type: String,
    default: 'USD'
  },
  budgets: {
    type: Array,
    required: true
  },
  budgetDepartments: {
    type: Array,
    required: true
  },
  budgetEntries: {
    type: Array,
    required: true
  },
  monthsBetweenProductionDates: {
    type: Array,
    required: true
  },
  pieChartData: {
    type: Array,
    required: true
  },
  pieChartColors: {
    type: Array,
    required: true
  },
  columnChartData: {
    type: Array,
    required: true
  }
})
</script>

<style lang="scss" scoped>
.analytics-container {
  background-color: var(--background-panel);
  border-radius: var(--radius-md);
  margin-top: var(--space-4);
  margin-right: var(--space-4);
  padding: var(--space-4) var(--space-4) var(--space-7) var(--space-4);

  h3 {
    font-size: var(--font-size-lg);
    font-weight: 600;
  }

  h4 {
    font-weight: 600;
    font-size: var(--font-size-sm);
    margin-top: var(--space-7);
    margin-bottom: var(--space-3);
    text-align: center;
    text-transform: uppercase;
  }

  .total {
    font-size: var(--font-size-xl);
  }
}
</style>
