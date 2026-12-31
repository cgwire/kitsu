<template>
  <div class="day-off-list data-list">
    <div class="flexrow header">
      <span class="day-off-total" v-if="!isLoading && !isError">
        {{ sortedDaysOff.length }}
        {{ $t('days_off.nb_days_off', { count: sortedDaysOff.length }) }}
      </span>
      <div class="filler"></div>
      <button-simple
        class="flexrow-item"
        :text="$t('days_off.add')"
        icon="plus"
        @click="openSetDayOffModal()"
      />
    </div>
    <section
      :class="`day-off-group day-off-group--${group.key}`"
      :key="group.key"
      v-for="group in groups"
    >
      <h3 class="day-off-group-title">
        {{ $t(`days_off.${group.key}`) }}
        <span class="day-off-group-count">{{ group.daysOff.length }}</span>
      </h3>
      <ul class="day-off-cards">
        <li
          class="day-off-card"
          :data-id="dayOff.id"
          :key="dayOff.id"
          v-for="dayOff in group.daysOff"
        >
          <div class="day-off-tile">
            <span class="day-off-tile-month">{{ dayOff.month }}</span>
            <span class="day-off-tile-day">{{ dayOff.day }}</span>
          </div>
          <div class="day-off-main">
            <p class="day-off-period" dir="auto">
              {{
                dayOff.lastDay
                  ? $t('main.date_range', {
                      start: dayOff.firstDay,
                      end: dayOff.lastDay
                    })
                  : dayOff.firstDay
              }}
              <span class="day-off-count">
                {{ $t('days_off.nb_days', { count: dayOff.nbDays }) }}
              </span>
            </p>
            <p class="day-off-description" v-if="dayOff.description">
              {{ dayOff.description }}
            </p>
          </div>
          <div class="actions">
            <button-simple
              @click="openSetDayOffModal(dayOff)"
              :title="$t('days_off.edit')"
              icon="edit"
            />
            <button-simple
              @click="openUnsetDayOffModal(dayOff)"
              :title="$t('days_off.delete')"
              icon="trash"
            />
          </div>
        </li>
      </ul>
    </section>

    <empty-section
      :icon="CalendarOffIcon"
      :text="$t('days_off.no_days_off')"
      v-if="sortedDaysOff.length === 0 && !isLoading && !isError"
    />

    <table-info
      :is-loading="isLoading"
      :is-error="isError"
      :cells="1"
      :with-thumbnail="false"
    />

    <day-off-modal
      :active="modals.setDayOff"
      :day-off-to-edit="dayOffToEdit"
      :is-error="isDayOffError"
      :is-loading="isDayOffSaving"
      :error-text="dayOffTextError"
      @confirm="$emit('set-day-off', $event)"
      @cancel="closeSetDayOffModal"
    />

    <delete-modal
      :active="modals.unsetDayOff"
      :delete-button-text="$t('main.remove')"
      :text="
        $t('days_off.confirm_unset_day_offs', {
          start: formatUtcDay(dayOffToEdit?.date),
          end: formatUtcDay(dayOffToEdit?.end_date)
        })
      "
      :is-error="isDayOffError"
      :error-text="dayOffTextError"
      @confirm="$emit('unset-day-off', dayOffToEdit)"
      @cancel="closeUnsetDayOffModal"
    />
  </div>
</template>

<script setup>
import { CalendarOffIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import { computed, reactive, ref } from 'vue'
import { useStore } from 'vuex'

import { formatDisplayDate, getBusinessDays, getUserDay } from '@/lib/time'

import DayOffModal from '@/components/modals/DayOffModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  daysOff: {
    default: () => [],
    type: Array
  },
  isLoading: {
    default: false,
    type: Boolean
  },
  isError: {
    default: false,
    type: Boolean
  },
  dayOffError: {
    default: false,
    type: [String, Boolean]
  },
  isDayOffSaving: {
    default: false,
    type: Boolean
  }
})

const emit = defineEmits([
  'set-day-off',
  'unset-day-off',
  'update:day-off-error',
  'update:is-day-off-saving'
])

// State
// --------------------------------------------------------------------------
const dayOffToEdit = ref(null)
const modals = reactive({
  setDayOff: false,
  unsetDayOff: false
})

// Computed
// --------------------------------------------------------------------------
const isDayOffError = computed(() => Boolean(props.dayOffError))

const dayOffTextError = computed(() =>
  props.dayOffError?.length ? props.dayOffError : null
)

const sortedDaysOff = computed(() =>
  [...props.daysOff]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map(dayOff => {
      const start = moment.utc(dayOff.date)
      const end = moment.utc(dayOff.end_date || dayOff.date)
      return {
        ...dayOff,
        date: start.toDate(),
        end_date: end.toDate()
      }
    })
)

const groups = computed(() => {
  const today = getUserDay().toDate()
  const cards = sortedDaysOff.value.map(dayOff => ({
    ...dayOff,
    day: moment.utc(dayOff.date).format('D'),
    month: moment.utc(dayOff.date).format('MMM'),
    nbDays: getBusinessDays(
      moment.utc(dayOff.date),
      moment.utc(dayOff.end_date)
    ),
    firstDay: formatCardDay(dayOff.date),
    lastDay:
      dayOff.date.getTime() === dayOff.end_date.getTime()
        ? ''
        : formatCardDay(dayOff.end_date)
  }))
  return [
    {
      key: 'upcoming',
      daysOff: cards.filter(dayOff => dayOff.end_date >= today).reverse()
    },
    { key: 'past', daysOff: cards.filter(dayOff => dayOff.end_date < today) }
  ].filter(group => group.daysOff.length > 0)
})

// Functions
// --------------------------------------------------------------------------
// The rows hold their days at UTC midnight, as the utc date fields of the
// form do: the user time zone would name the day before west of UTC.
const formatUtcDay = date =>
  date ? formatDisplayDate(moment.utc(date), store.getters.dateFormat) : ''

const formatCardDay = date => {
  const day = moment.utc(date)
  return day.format(day.year() === moment().year() ? 'ddd D MMM' : 'll')
}

// The page keeps the error of a refused confirm, and may still be saving a
// canceled form: each form opens without them.
const openSetDayOffModal = (dayOff = null) => {
  emit('update:day-off-error', false)
  emit('update:is-day-off-saving', false)
  dayOffToEdit.value = dayOff || { date: getUserDay().toDate() }
  modals.setDayOff = true
}

const openUnsetDayOffModal = dayOff => {
  emit('update:day-off-error', false)
  dayOffToEdit.value = dayOff
  modals.unsetDayOff = true
}

const closeSetDayOffModal = () => {
  modals.setDayOff = false
}

const closeUnsetDayOffModal = () => {
  modals.unsetDayOff = false
}

// The parent pages close the modals from their day-off event handlers.
defineExpose({ closeSetDayOffModal, closeUnsetDayOffModal })
</script>

<style lang="scss" scoped>
.header {
  align-items: center;
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  margin: var(--space-2) 0 var(--space-4);
  padding: var(--space-4);
}

.day-off-total {
  color: var(--text-strong);
  font-weight: 600;
}

.day-off-group {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  margin-bottom: var(--space-4);
  padding: var(--space-4);
}

.day-off-group-title {
  align-items: center;
  color: var(--text-strong);
  display: flex;
  font-size: var(--font-size-sm);
  font-weight: 600;
  gap: var(--space-2);
  padding: 0 0 var(--space-2);
}

.day-off-group-count {
  color: var(--text);
  font-size: var(--font-size-2xs);
  opacity: 0.6;
}

.day-off-cards {
  display: grid;
  gap: var(--space-3);
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  // the global list margin pushed the cards right of their title
  margin: 0;
}

.day-off-card {
  align-items: center;
  // background-alt-2 is white in light theme: the cards must stand out
  // from the panel, which sits close to background-alt there
  background: var(--background-alt-2);
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  box-shadow:
    0 1px 2px rgba(0, 0, 0, 0.12),
    0 2px 8px rgba(0, 0, 0, 0.06);
  display: flex;
  gap: var(--space-4);
  min-width: 0;
  padding: var(--space-3) var(--space-4);

  .day-off-group--past & {
    opacity: 0.6;
  }

  .actions {
    opacity: 0;
    transition: opacity var(--duration-fast) ease-out;
  }

  &:hover .actions,
  &:focus-within .actions {
    opacity: 1;
  }
}

// background-alt-2 is a flat light grey in dark theme: one step above the
// panel reads better
.dark .day-off-card {
  background: var(--background);
}

.day-off-tile {
  align-items: center;
  background: rgba($purple-strong, 0.15);
  border-radius: var(--radius-md);
  color: var(--text-strong);
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  justify-content: center;
  height: 52px;
  line-height: 1.1;
  width: 52px;
}

.day-off-tile-month {
  font-size: var(--font-size-3xs);
  font-weight: 600;
  opacity: 0.7;
  text-transform: uppercase;
}

.day-off-tile-day {
  font-size: var(--font-size-xl);
  font-weight: 600;
}

.day-off-main {
  flex: 1;
  min-width: 0;
}

// dir auto makes a Persian period right to left: keep it left, beside the tile
.day-off-period {
  color: var(--text-strong);
  font-weight: 600;
  text-align: left;
}

.day-off-description {
  color: var(--text);
  opacity: 0.7;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.day-off-count {
  background: rgba(var(--skeleton-rgb), 0.25);
  border-radius: var(--radius-pill);
  color: var(--text-strong);
  font-size: var(--font-size-2xs);
  font-weight: 600;
  // On the side of the days, whichever way the period reads
  margin-inline-start: var(--space-1);
  padding: 0.15em var(--space-2);
  white-space: nowrap;
}

.actions {
  display: flex;
  flex-shrink: 0;
  gap: var(--space-2);
}

@media (hover: none) {
  .day-off-card .actions {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .day-off-card .actions {
    transition: none;
  }
}

@media (max-width: 768px) {
  // no hover on a phone: the actions show at once
  .day-off-card .actions {
    opacity: 1;
  }

  .header,
  .day-off-group {
    padding: var(--space-2);
  }

  .day-off-cards {
    grid-template-columns: 1fr;
  }

  .day-off-card {
    gap: var(--space-3);
    padding: var(--space-2) var(--space-3);
  }
}
</style>
