<template>
  <div class="people-timesheet-info">
    <div class="close">
      <router-link
        class="close-button"
        :title="$t('main.close')"
        :to="closeTarget"
      >
        <x-icon :size="16" />
      </router-link>
    </div>

    <div class="flexrow" v-if="withPerson">
      <people-avatar class="flexrow-item" :person="person" :is-lazy="false" />
      <page-title class="flexrow-item" :text="person.full_name" />
    </div>

    <div class="info-date">
      <template v-if="currentLevel === 'year'">{{ year }}</template>
      <template v-else-if="currentLevel === 'month'">
        {{ monthString }} {{ year }}
      </template>
      <template v-else-if="currentLevel === 'week'">
        {{ $t('main.week') }} {{ week }}
      </template>
      <template v-else>{{ day }} {{ monthString }} {{ year }}</template>
    </div>
    <div class="info-range" v-if="currentLevel === 'week'">
      {{ weekDays }} {{ year }}
    </div>

    <div class="info-stats">
      <div class="info-stat" :title="expectedTitle" v-if="!isLoadingError">
        <span
          class="info-stat-value"
          :class="{ 'skeleton skeleton-block': isLoading }"
        >
          <template v-if="!isLoading">
            <span :class="{ warning: total > expected }">{{
              format(total)
            }}</span>
            <span class="info-stat-expected">/ {{ format(expected) }}</span>
          </template>
        </span>
        <span class="info-stat-label">{{
          $t(totalKey, { count: total })
        }}</span>
      </div>
      <div
        class="info-stat"
        v-if="withDaysOff && !isLoadingError && currentLevel !== 'day'"
      >
        <span
          class="info-stat-value"
          :class="{ 'skeleton skeleton-block': isLoading }"
        >
          <template v-if="!isLoading">{{ dayOffCount }}</template>
        </span>
        <span class="info-stat-label">
          {{ $t('days_off.nb_days_off', { count: dayOffCount }) }}
        </span>
      </div>
    </div>

    <time-spent-task-list
      class="time-spent-list"
      :tasks="tasks"
      :is-loading="isLoading"
      :is-error="isLoadingError"
      :unit="unit"
      :daily-rate="dailyRate"
    />
  </div>
</template>

<script setup>
// Imports
import { XIcon } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { isFreeEscape } from '@/lib/keyboard'
import { getBusinessDays, monthToString } from '@/lib/time'
import {
  convertHours,
  formatTimesheetValue,
  getTimesheetPeriod
} from '@/lib/timesheet'

import TimeSpentTaskList from '@/components/lists/TimeSpentTaskList.vue'
import PageTitle from '@/components/widgets/PageTitle.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'

// Composables
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()

// Props
const props = defineProps({
  withPerson: { type: Boolean, default: true },
  withDaysOff: { type: Boolean, default: true },
  person: { type: Object, default: () => ({}) },
  year: { type: Number, default: 0 },
  month: { type: Number, default: 0 },
  week: { type: Number, default: 0 },
  day: { type: Number, default: 0 },
  isLoading: { type: Boolean, default: false },
  isLoadingError: { type: Boolean, default: false },
  tasks: { type: Array, default: () => [] },
  dayOffs: { type: Array, default: () => [] },
  unit: { type: String, default: 'hour' },
  dailyRate: { type: Number, default: 0 },
  level: { type: String, default: '' },
  closeRoute: { type: Object, default: null }
})

// Computed
// --------------------------------------------------------------------------
const organisation = computed(() => store.getters.organisation)
const use12HourClock = computed(() => store.getters.use12HourClock)

// the panel only shows on the `timesheets-<level>-person` routes
const currentLevel = computed(() => props.level || route.name.split('-')[1])

const convert = hours =>
  convertHours(hours, props.unit, organisation.value, props.dailyRate)

const format = value =>
  formatTimesheetValue(value, props.unit, use12HourClock.value)

const total = computed(() =>
  convert(props.tasks.reduce((sum, task) => sum + task.duration, 0) / 60)
)

const totalKey = computed(
  () =>
    ({
      hour: 'main.hours_spent',
      day: 'main.days_spent',
      salary: 'timesheets.in_salary'
    })[props.unit]
)

const monthString = computed(() => monthToString(props.month))

const period = computed(() => getTimesheetPeriod(currentLevel.value, props))

const weekDays = computed(() => {
  const { start, end } = period.value
  return `${start.date()} - ${end.date()} ${start.format('MMM')}`
})

const businessDays = computed(() =>
  getBusinessDays(period.value.start, period.value.end)
)

const workingDays = computed(() =>
  getBusinessDays(period.value.start, period.value.end, props.dayOffs)
)

const dayOffCount = computed(() => businessDays.value - workingDays.value)

// what a full-time person logs over the working days of the period, in
// the selected unit
const expected = computed(() =>
  convert(workingDays.value * organisation.value.hours_by_day)
)

const expectedTitle = computed(() => {
  const key = {
    hour: 'main.hours_expected',
    day: 'main.days_expected',
    salary: 'timesheets.expected'
  }[props.unit]
  return `${format(expected.value)} ${t(key, { count: expected.value })}`
})

const timesheetsCloseRoute = computed(() => {
  const { year, month, week, day } = props
  const params = {
    year: { year },
    month: { year, month },
    week: { year, week },
    day: { year, month, day }
  }[currentLevel.value]
  return {
    name: `timesheets-${currentLevel.value}`,
    params,
    query: route.query
  }
})

const closeTarget = computed(
  () => props.closeRoute || timesheetsCloseRoute.value
)

// Functions
// --------------------------------------------------------------------------
const onKeyDown = event => {
  if (isFreeEscape(event)) router.push(closeTarget.value)
}

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  window.addEventListener('keydown', onKeyDown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
})
</script>

<style lang="scss" scoped>
.data-list {
  padding-bottom: 5em;
}

.people-timesheet-info {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  color: var(--text);
  min-height: 100%;
  padding: var(--space-5) var(--space-5) var(--space-4);
  position: relative;

  // keep the name clear of the floating close button: it overhangs the
  // padding by about 1em
  > .flexrow {
    margin-right: var(--space-4);
  }

  // the page title is sized for a full-width header: at 2rem uppercase
  // a two-word name already wraps in the 400px column
  :deep(.title) {
    font-size: var(--font-size-xl);
  }
}

.info-date {
  font-size: var(--font-size-xl);
  margin-top: var(--space-5);

  &::first-letter {
    text-transform: uppercase;
  }
}

.info-range {
  color: var(--text-alt);
  margin-top: var(--space-1);
}

.info-stats {
  display: flex;
  gap: var(--space-3);
  margin: var(--space-4) 0 var(--space-8);
}

// figure above its label, on the page surface so the tiles stand out
// of the panel in both themes
.info-stat {
  background: var(--background);
  border-radius: var(--radius-md);
  flex: 1;
  padding: var(--space-3) var(--space-4);
}

.info-stat-value {
  display: block;
  font-size: var(--font-size-xl);
  font-weight: 600;
  line-height: 1.2;

  // holds the line while the figures load, so the tile does not jump
  &.skeleton {
    background: rgba(var(--skeleton-rgb), 0.3);
    border-radius: var(--radius-sm);
    height: 1.2em;
    width: 3em;
  }

  .warning {
    color: $red;
  }
}

.info-stat-expected {
  color: var(--text-alt);
  font-size: var(--font-size-3xs);
  font-weight: 400;
  // the template whitespace between the two spans is condensed away
  margin-left: var(--space-1);
}

.info-stat-label {
  display: block;
  font-size: var(--font-size-2xs);
  letter-spacing: 0.5px;
  margin-top: var(--space-1);
  text-transform: uppercase;
}

// out of the flow: a full line for one icon was too much
.close {
  position: absolute;
  right: 0.75em;
  top: 0.75em;
}

.close-button {
  height: 26px;
  padding-top: 5px;
  width: 26px;

  &:hover {
    background: rgba(var(--skeleton-rgb), 0.25);
  }
}
</style>
