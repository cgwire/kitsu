<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="dates">
              {{ $t('closures.fields.dates') }}
            </th>
            <th scope="col" class="nb-days">
              {{ $t('closures.fields.nb_days') }}
            </th>
            <th scope="col" class="description">
              {{ $t('main.description') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading && rows.length > 0">
          <tr class="datatable-row" :key="row.id" v-for="row in rows">
            <td class="dates card-head">
              {{ row.period }}
            </td>
            <td class="nb-days" :data-label="$t('closures.fields.nb_days')">
              {{ row.nbDays }}
            </td>
            <td class="description" :data-label="$t('main.description')">
              {{
                row.closure.description || $t('closures.default_description')
              }}
            </td>
            <row-actions-cell
              @edit-clicked="$emit('edit-clicked', row.closure)"
              @delete-clicked="$emit('delete-clicked', row.closure)"
            />
          </tr>
        </tbody>
      </table>

      <empty-section
        :icon="CalendarOffIcon"
        :text="emptyText"
        v-if="rows.length === 0 && !isLoading && !isError"
      />
      <table-info
        :is-loading="isLoading"
        :is-error="isError"
        :cells="1"
        :with-thumbnail="false"
      />
    </div>

    <p
      class="has-text-centered nb-closures"
      v-if="!isLoading && rows.length > 0"
    >
      {{ $t('closures.nb_closures', { count: rows.length }) }}
    </p>
  </div>
</template>

<script setup>
import { CalendarOffIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { localeCode } from '@/lib/lang'
import { countWeekWorkingDays, formatDisplayDate } from '@/lib/time'

import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const { t } = useI18n()
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  emptyText: { type: String, default: '' },
  entries: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

defineEmits(['delete-clicked', 'edit-clicked'])

// Computed
// --------------------------------------------------------------------------
const rows = computed(() => {
  const locale = localeCode.value
  const dateFormat = store.getters.dateFormat
  const formatDay = day =>
    `${day.clone().locale(locale).format('ddd')} ` +
    formatDisplayDate(day, dateFormat)
  return props.entries.map(closure => {
    const start = moment.utc(closure.date)
    const end = moment.utc(closure.end_date || closure.date)
    const nbDays = end.diff(start, 'days') + 1
    const nbWorkingDays = countWeekWorkingDays(start, end)
    return {
      id: closure.id,
      closure,
      // The calendar days, then the working days they take off the week
      nbDays:
        nbDays === nbWorkingDays
          ? `${nbDays}`
          : t('closures.nb_days_detail', {
              count: nbWorkingDays,
              nbDays
            }),
      // A translated range: Persian, read right to left, points its arrow left
      period:
        nbDays === 1
          ? formatDay(start)
          : t('main.date_range', {
              start: formatDay(start),
              end: formatDay(end)
            })
    }
  })
})
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.dates {
  font-weight: 600;
  min-width: 260px;
  padding: var(--space-4);
  white-space: nowrap;
}

.nb-days {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.description {
  min-width: 240px;
  width: 100%;
}

@media screen and (max-width: 768px) {
  .datatable-wrapper {
    background: transparent;
    border: 0;
    overflow-x: visible;
  }

  .dates {
    min-width: auto;
  }
}
</style>
