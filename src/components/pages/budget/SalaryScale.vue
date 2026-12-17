<template>
  <panel-layout class="salary-scale">
    <template #list>
      <div class="data-list desktop-only">
        <div class="datatable-wrapper">
          <table class="datatable">
            <thead class="datatable-head">
              <tr>
                <th>{{ $t('budget.fields.department') }}</th>
                <th>{{ $t('budget.fields.seniority') }}</th>
                <th>{{ $t('budget.fields.position') }}</th>
                <th>{{ $t('budget.fields.base_salary') }}</th>
              </tr>
            </thead>

            <tbody aria-hidden="true" class="datatable-body" v-if="isLoading">
              <tr
                class="datatable-row skeleton-enter"
                :key="row"
                :style="{ '--row-index': row - 1 }"
                v-for="row in SKELETON_ROWS"
              >
                <td :rowspan="SKELETON_ROWS" v-if="row === 1">
                  <span class="skeleton-block department" />
                </td>
                <td
                  :rowspan="seniorities.length"
                  v-if="row % seniorities.length === 1"
                >
                  <span class="skeleton-block position" />
                </td>
                <td><span class="skeleton-block seniority" /></td>
                <td class="skeleton-salary">
                  <span class="skeleton-block" />
                </td>
              </tr>
            </tbody>
            <tbody class="datatable-body" v-else>
              <template :key="department.id" v-for="department in departments">
                <template :key="position" v-for="(position, pIdx) in positions">
                  <tr
                    class="datatable-row"
                    :key="seniority"
                    v-for="(seniority, sIdx) in seniorities"
                  >
                    <td v-if="pIdx === 0 && sIdx === 0" rowspan="9">
                      <department-name :department="department" />
                    </td>
                    <td v-if="sIdx === 0" rowspan="3">
                      {{ $t(`budget.positions.${position}`) }}
                    </td>
                    <td>{{ $t(`budget.seniorities.${seniority}`) }}</td>
                    <td>
                      <input
                        type="number"
                        class="input-editor"
                        @input="
                          event =>
                            modifySalaryScale(
                              department.id,
                              position,
                              seniority,
                              event
                            )
                        "
                        v-number-value="
                          salaryScale[department.id]?.[position]?.[seniority]
                            ?.salary || 0
                        "
                      />
                    </td>
                  </tr>
                </template>
              </template>
            </tbody>
          </table>
        </div>
      </div>

      <list-loading-skeleton
        class="mobile-list"
        :cells="3"
        :with-actions="false"
        :with-thumbnail="false"
        v-if="isLoading"
      />
      <div class="mobile-list" v-else>
        <div
          class="department-card"
          v-for="department in departments"
          :key="department.id"
        >
          <h3 class="department-header">
            <department-name :department="department" no-padding />
          </h3>
          <div
            class="position-block"
            v-for="position in positions"
            :key="position"
          >
            <h4 class="position-header">
              {{ $t(`budget.positions.${position}`) }}
            </h4>
            <div
              class="seniority-row"
              v-for="seniority in seniorities"
              :key="seniority"
            >
              <label class="seniority-label">
                {{ $t(`budget.seniorities.${seniority}`) }}
              </label>
              <input
                type="number"
                class="input-editor"
                @input="
                  event =>
                    modifySalaryScale(department.id, position, seniority, event)
                "
                v-number-value="
                  salaryScale[department.id]?.[position][seniority].salary || 0
                "
              />
            </div>
          </div>
        </div>
      </div>
    </template>
  </panel-layout>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useStore } from 'vuex'

import { useIntroTour } from '@/composables/tours/intro'
import vNumberValue from '@/directives/number-value'
import { readNumberInput } from '@/lib/number'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import DepartmentName from '@/components/widgets/DepartmentName.vue'
import ListLoadingSkeleton from '@/components/widgets/ListLoadingSkeleton.vue'

const store = useStore()

const positions = ['supervisor', 'lead', 'artist']
const seniorities = ['senior', 'mid', 'junior']
// The skeleton draws the rows of one department.
const SKELETON_ROWS = positions.length * seniorities.length

// State

const isLoading = ref(false)
const salaryScale = ref({})

// Computed

const departments = computed(() => store.getters.departments)

// Functions

const setSalaryScale = async () => {
  isLoading.value = true
  salaryScale.value = await store.dispatch('loadSalaryScale')
  isLoading.value = false
}

// "120." or 120.5 is no salary: it is not saved. An emptied field saves 0.
const modifySalaryScale = (departmentId, position, seniority, event) => {
  const salary = readNumberInput(event.target)
  if (salary === undefined) return
  const scaleEntry = salaryScale.value[departmentId][position][seniority]
  scaleEntry.salary = salary ?? 0
  store.dispatch('updateSalaryScale', scaleEntry)
}

// Lifecycle

onMounted(setSalaryScale)
useIntroTour('salary-scale')
</script>

<style lang="scss" scoped>
input[type='number']::-webkit-outer-spin-button,
input[type='number']::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
input[type='number'] {
  -moz-appearance: textfield;
}

.skeleton-block {
  &.department {
    width: 110px;
  }

  &.position {
    width: 80px;
  }

  &.seniority {
    width: 60px;
  }
}

// the box of the salary field: the rows keep their height
.skeleton-salary {
  height: 36px;
  padding: 0 var(--space-2);

  .skeleton-block {
    width: 48px;
  }
}

// Make the desktop table fill the full content width — the global
// `.datatable` rule is `width: auto`, which leaves big empty space on
// the right with this narrow column set.
.desktop-only :deep(.datatable) {
  width: 100%;
}

.mobile-list {
  display: none;
}

.department-card {
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  margin-bottom: var(--space-4);
  padding: var(--space-4);
}

.dark .department-card {
  background: var(--background-alt);
}

.department-header {
  font-size: var(--font-size-md);
  font-weight: 600;
  margin: 0 0 var(--space-4);
}

.position-block + .position-block {
  margin-top: var(--space-3);
  padding-top: var(--space-3);
  border-top: 1px solid var(--border);
}

.position-header {
  color: var(--text-alt);
  font-size: var(--font-size-xs);
  font-weight: 600;
  letter-spacing: 0.04em;
  margin: 0 0 var(--space-1);
  text-transform: uppercase;
}

.seniority-row {
  align-items: center;
  display: flex;
  gap: var(--space-3);
  margin-bottom: var(--space-1);
}

// the field has the fixed share: a label longer than the others took its
// width from its own field only
.seniority-label {
  color: var(--text);
  flex: 1;
  font-size: var(--font-size-sm);
  min-width: 0;
}

// Match the global `td .input-editor` styling — the mobile rendering
// places inputs inside divs, not table cells, so those rules don't reach.
.seniority-row .input-editor {
  background: transparent;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text);
  flex: 0 0 60%;
  height: 2.25em;
  min-width: 0;
  padding: var(--space-1) var(--space-2);
  text-align: right;

  &:hover {
    border-color: $light-green;
  }

  &:active,
  &:focus {
    border-color: $green;
    outline: none;
  }

  &:invalid {
    color: $red;
  }
}

@media screen and (max-width: 768px) {
  .desktop-only {
    display: none;
  }

  .mobile-list {
    display: block;
  }
}
</style>
