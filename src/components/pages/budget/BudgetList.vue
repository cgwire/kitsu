<template>
  <div class="budget-data">
    <div class="flexrow mt2" v-if="isError">
      <p class="list-error">
        {{ $t('budget.budget_entries_error') }}
      </p>
    </div>

    <empty-section
      :icon="WalletIcon"
      :text="$t('budget.no_budget_entries_found')"
      v-else-if="!isLoading && budgetDepartments.length === 0"
    >
      <button-simple
        class="is-hidden-mobile"
        data-tour="new-budget-entry"
        :text="$t('budget.add_entry')"
        @click="$emit('add-budget-entry')"
      />
    </empty-section>

    <div class="data-list filler" v-else>
      <div ref="body" class="datatable-wrapper flexcolumn filler">
        <table class="datatable datatable--cards">
          <budget-list-header
            :is-showing-expenses="isShowingExpenses"
            :months-between-start-and-now="monthsBetweenStartAndNow"
            :months-between-now-and-end="monthsBetweenNowAndEnd"
            :months-between-production-dates="monthsBetweenProductionDates"
            @add-budget-entry="$emit('add-budget-entry')"
          />
          <tbody aria-hidden="true" class="datatable-body" v-if="isLoading">
            <tr
              class="datatable-row skeleton-enter"
              :class="`is-${kind}`"
              :key="index"
              :style="{ '--row-index': index }"
              v-for="(kind, index) in SKELETON_ROWS"
            >
              <template v-if="kind === 'person'">
                <td><span class="skeleton-block post" /></td>
                <td><span class="skeleton-block post" /></td>
                <td class="card-head">
                  <div class="flexrow">
                    <span class="skeleton-block avatar" />
                    <span class="skeleton-block name" />
                  </div>
                </td>
                <td><span class="skeleton-block amount" /></td>
                <td><span class="skeleton-block amount" /></td>
              </template>
              <template v-else>
                <td class="card-head" colspan="3">
                  <span class="skeleton-block title" />
                </td>
                <td></td>
                <td></td>
              </template>
              <td :key="column" v-for="column in skeletonAmounts">
                <span class="skeleton-block amount" />
              </td>
              <td></td>
            </tr>
          </tbody>
          <tbody
            class="datatable-body"
            @mousedown="startBrowsing"
            @touchstart="startBrowsing"
            v-else
          >
            <budget-total-row
              v-bind="commonRowProps"
              :total-entry="totalEntry"
            />

            <template
              v-for="departmentEntry in extendedBudgetDepartments"
              :key="departmentEntry.id"
            >
              <budget-department-row
                v-bind="commonRowProps"
                :class="{ 'group-end': isGroupEnd(departmentEntry) }"
                :department-entry="departmentEntry"
                :is-showing-items="isShowingItems"
                :is-collapsed="!!collapsedDepartments[departmentEntry.id]"
                :hardware-items-costs="hardwareItemsCosts"
                :software-licenses-costs="softwareLicensesCosts"
                @toggle-department="toggleDepartment"
              />

              <template v-if="!collapsedDepartments[departmentEntry.id]">
                <budget-hardware-item-row
                  v-bind="commonRowProps"
                  :department-entry="departmentEntry"
                  :hardware-items-costs="hardwareItemsCosts"
                  v-if="isShowingItems"
                />

                <budget-software-license-row
                  v-bind="commonRowProps"
                  :class="{ 'group-end': !departmentEntry.persons.length }"
                  :department-entry="departmentEntry"
                  :software-licenses-costs="softwareLicensesCosts"
                  v-if="isShowingItems"
                />

                <budget-person-row
                  :key="personEntry.budget_entry_id || personEntry.person_id"
                  v-bind="commonRowProps"
                  :class="{
                    'group-end': index === departmentEntry.persons.length - 1
                  }"
                  :department-entry="departmentEntry"
                  :person-entry="personEntry"
                  @add-person-exception="$emit('add-person-exception', $event)"
                  @delete-budget-entry="$emit('delete-budget-entry', $event)"
                  @edit-budget-entry="$emit('edit-budget-entry', $event)"
                  v-for="(personEntry, index) in departmentEntry.persons"
                />
              </template>
            </template>
          </tbody>
        </table>
      </div>
    </div>
  </div>
</template>

<script setup>
import { WalletIcon } from '@lucide/vue'
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useStore } from 'vuex'

import { useGrabList } from '@/composables/grabList'
import preferences from '@/lib/preferences'

import BudgetDepartmentRow from '@/components/pages/budget/BudgetDepartmentRow.vue'
import BudgetHardwareItemRow from '@/components/pages/budget/BudgetHardwareItemRow.vue'
import BudgetListHeader from '@/components/pages/budget/BudgetListHeader.vue'
import BudgetPersonRow from '@/components/pages/budget/BudgetPersonRow.vue'
import BudgetSoftwareLicenseRow from '@/components/pages/budget/BudgetSoftwareLicenseRow.vue'
import BudgetTotalRow from '@/components/pages/budget/BudgetTotalRow.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'

// Composables
const store = useStore()
const bodyRef = useTemplateRef('body')
const { startBrowsing } = useGrabList(bodyRef)

// Props / Emits
const props = defineProps({
  budgetDepartments: { type: Array, default: () => [] },
  convertedExpenses: { type: Object, default: () => ({}) },
  donePrevisional: { type: Object, default: () => ({}) },
  extendedBudgetDepartments: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  isShowingExpenses: { type: Boolean, default: false },
  isShowingItems: { type: Boolean, default: false },
  hardwareItemsCosts: { type: Object, required: true },
  softwareLicensesCosts: { type: Object, required: true },
  monthsBetweenStartAndNow: { type: Array, default: () => [] },
  monthsBetweenNowAndEnd: { type: Array, default: () => [] },
  monthsBetweenProductionDates: { type: Array, default: () => [] },
  remainingPrevisional: { type: Object, default: () => ({}) },
  totalEntry: { type: Object, default: () => ({}) }
})
defineEmits([
  'add-budget-entry',
  'add-person-exception',
  'delete-budget-entry',
  'edit-budget-entry'
])

// The skeleton draws the total, then two departments and their people.
const SKELETON_ROWS = [
  'total',
  'department',
  'person',
  'person',
  'person',
  'department',
  'person',
  'person'
]

// State
// --------------------------------------------------------------------------
const collapsedDepartments = ref({})

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)

const preferenceKey = computed(
  () => `budget:collapsed-departments-${currentProduction.value.id}`
)

// The amount columns of the header, after the salary and the duration:
// the months and their totals (three after the past months and four at the
// end with the expenses, one without).
const skeletonAmounts = computed(() =>
  props.isShowingExpenses
    ? props.monthsBetweenStartAndNow.length +
      props.monthsBetweenNowAndEnd.length +
      7
    : props.monthsBetweenProductionDates.length + 1
)

const commonRowProps = computed(() => ({
  isShowingExpenses: props.isShowingExpenses,
  monthsBetweenStartAndNow: props.monthsBetweenStartAndNow,
  monthsBetweenNowAndEnd: props.monthsBetweenNowAndEnd,
  monthsBetweenProductionDates: props.monthsBetweenProductionDates,
  convertedExpenses: props.convertedExpenses,
  donePrevisional: props.donePrevisional,
  remainingPrevisional: props.remainingPrevisional
}))

// Functions
// --------------------------------------------------------------------------
// On a phone a department and its rows make one card: the last row shown
// closes it, the department itself when nothing shows under it.
const isGroupEnd = departmentEntry =>
  Boolean(collapsedDepartments.value[departmentEntry.id]) ||
  (!props.isShowingItems && !departmentEntry.persons.length)

const toggleDepartment = departmentId => {
  collapsedDepartments.value[departmentId] =
    !collapsedDepartments.value[departmentId]
  preferences.setObjectPreference(
    preferenceKey.value,
    collapsedDepartments.value
  )
}

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  collapsedDepartments.value =
    preferences.getObjectPreference(preferenceKey.value) || {}
})
</script>

<style lang="scss" scoped>
.skeleton-block {
  &.post {
    width: 50px;
  }

  &.avatar {
    border-radius: 50%;
    height: 20px;
    margin-right: var(--space-2);
    width: 20px;
  }

  &.name {
    width: 110px;
  }

  &.title {
    height: 14px;
    margin: var(--space-2);
    width: 130px;
  }

  // the figures are on the right of their column
  &.amount {
    margin-left: auto;
    width: 40px;
  }
}

// the header closes the last column with a line, the rows do the same
// (app.scss leaves the actions cell without one)
.datatable-body :deep(.datatable-row td.actions) {
  border-left-color: var(--border);
}

.is-department .skeleton-block.title {
  height: 18px;
  width: 160px;
}

// A phone reads the budget as a summary: a card for the total, then one per
// department, its rows as lines of two floors (name and total, then the
// post, the seniority and the salary times the months). The shared cards of
// app.scss hide every cell without a hook: the months, the projection.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .datatable.datatable--cards .datatable-body {
    // the rows of a department join in one card
    .datatable-row,
    .datatable-row:last-child,
    .datatable-row:hover {
      align-items: baseline;
      border-radius: 0;
      border-top-width: 0;
      flex-flow: row wrap;
      margin-bottom: 0;
      padding: var(--space-2) var(--space-3);
    }

    .datatable-row:first-child,
    .datatable-row.department-row {
      border-radius: var(--radius-md) var(--radius-md) 0 0;
      border-top-width: 1px;
    }

    .datatable-row.group-end {
      border-radius: 0 0 var(--radius-md) var(--radius-md);
      margin-bottom: var(--space-2);
    }

    .datatable-row:first-child,
    .datatable-row.department-row.group-end {
      border-radius: var(--radius-md);
      margin-bottom: var(--space-2);
    }

    .datatable-row.department-row {
      // (the chevron is taller than the text: no shared baseline)
      align-items: center;
      background: var(--department-color, var(--background)) !important;

      :deep(td),
      :deep(td[data-label]::before) {
        color: var(--text-strong);
      }

      // the desktop paints and sizes the name alone
      :deep(.department-header-content) {
        background: none !important;
        max-width: none;
        min-width: 0;
        padding: 0;
      }
    }

    // first floor: the two cells fill it, what follows goes under
    :deep(td.card-head) {
      flex: 1 0 calc(100% - 7em);
      order: -3;
      padding: 0;
    }

    :deep(td.card-total) {
      display: block;
      flex: 0 0 7em;
      order: -2;
      padding: 0;
      text-align: right;
    }

    .datatable-row:first-child :deep(td.card-head) {
      font-weight: 600;

      .pa05 {
        padding: 0;
      }
    }

    // second floor of a person: post · seniority · salary × months
    :deep(td.card-meta) {
      color: var(--text-alt);
      display: block;
      flex: none;
      font-size: var(--font-size-sm);
      order: -1;
      padding: var(--space-1) 0 0;
      text-align: left;
    }

    :deep(td.seniority::before),
    :deep(td.base-salary-header::before) {
      content: '·';
      margin: 0 var(--space-1);
    }

    :deep(td.duration-header::before) {
      content: '×';
      margin: 0 var(--space-1);
    }

    // ends the second floor, so that the expenses start a new one: a flex
    // line takes the next cell as long as its base width fits
    .datatable-row::after {
      content: '';
      flex-basis: 100%;
      order: -1;
    }

    // the expenses: three figures side by side, each under its label
    :deep(td[data-label]) {
      align-items: flex-start;
      flex: 1 0 30%;
      flex-direction: column;
      gap: 0;
      padding: var(--space-2) 0 0;
      text-align: left;

      &::before {
        font-size: var(--font-size-3xs);
      }
    }
  }
}
</style>
