<template>
  <panel-layout
    class="timesheets"
    :class="{ collapsed: !showFilters }"
    :filters-shown="showFilters"
    phone-fold
    :side="showInfo"
    side-drawer
    :side-focused="showInfo"
  >
    <template #filters>
      <div class="filters flexrow">
        <combobox
          class="flexrow-item nowrap phone-lead"
          :label="$t('timesheets.detail_level')"
          :options="detailOptions"
          v-model="detailLevel"
        />
        <period-stepper
          class="flexrow-item phone-lead"
          :first-year="firstYear"
          id="timesheets-period"
          :label="$t(isDayLevel ? 'timesheets.month' : 'timesheets.year')"
          :month="currentMonth"
          :picker="isDayLevel ? 'month' : 'year'"
          :year="currentYear"
          @change="onPeriodChange"
          v-if="detailLevel !== 'year'"
        />
        <combobox
          class="flexrow-item phone-lead"
          :label="$t('timesheets.unit')"
          :options="unitOptions"
          v-model="unit"
        />
        <combobox
          class="flexrow-item"
          :label="$t('main.people')"
          :options="peopleOptions"
          v-model="peopleFilter"
        />
        <div class="filler"></div>
        <button-simple
          class="flexrow-item"
          icon="chart-column"
          :active="showChart"
          :title="$t('timesheets.chart')"
          @click="showChart = !showChart"
        />
        <button-simple
          class="flexrow-item"
          :title="$t('timesheets.export_timesheet')"
          icon="export"
          @click="exportTimesheet"
        />
        <button-href-link
          class="flexrow-item"
          :title="$t('timesheets.export_timespents')"
          path="/api/export/csv/time-spents.csv"
          icon="export-lines"
          v-if="isCurrentUserAdmin"
        />
        <filters-toggle
          class="flexrow-item"
          :count="secondRowFilterCount"
          :resettable="hasFilters"
          v-model="showFilters"
          @reset="resetFilters"
        />
      </div>
      <div class="filters flexrow collapsible">
        <combobox-production
          class="flexrow-item"
          :label="$t('main.production')"
          :production-list="productionList"
          v-model="productionId"
        />
        <combobox-studio
          class="flexrow-item field"
          all-studios-label
          :label="$t('main.studio')"
          :width="230"
          v-model="studioId"
        />
        <combobox-department
          class="flexrow-item field"
          all-departments-label
          :label="$t('main.department')"
          :width="230"
          v-model="departmentId"
        />
        <people-field
          class="flexrow-item"
          :label="$t('main.person')"
          :people="selectablePeople"
          v-model="selectedPerson"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        :groups="timesheetsSearchFilterGroups"
        is-group-enabled
        :queries="timesheetsSearchQueries"
        type="timesheets"
        with-route-query
      />
      <timesheet-chart
        class="data-list"
        :people="filteredPeople"
        :timesheet="timesheet"
        :detail-level="detailLevel"
        :month="currentMonth"
        :year="currentYear"
        :unit="unit"
        :daily-rates="dailyRates"
        :is-loading="isLoading"
        :is-error="isLoadingError"
        v-if="showChart"
      />
      <people-timesheet-list
        class="data-list"
        :people="filteredPeople"
        :timesheet="timesheet"
        :detail-level="detailLevel"
        :month="currentMonth"
        :year="currentYear"
        :unit="unit"
        :daily-rates="dailyRates"
        :is-loading="isLoading"
        :is-error="isLoadingError"
        v-else
      />
    </template>
    <template #side>
      <people-timesheet-info
        :person="currentPerson"
        :year="currentYear"
        :month="currentMonth"
        :week="currentWeek"
        :day="currentDay"
        :unit="unit"
        :daily-rate="dailyRates[currentPerson.id] || 0"
        :is-loading="isInfoLoading"
        :is-loading-error="isInfoLoadingError"
        :tasks="tasks"
        :day-offs="dayOffs"
        :with-days-off="infoWithDaysOff"
      />
    </template>
  </panel-layout>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { useHead } from '@unhead/vue'
import moment from 'moment-timezone'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useIntroTour } from '@/composables/tours/intro'
import csv from '@/lib/csv'
import { sortByName } from '@/lib/sorting'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import PeopleTimesheetList from '@/components/lists/PeopleTimesheetList.vue'
import PeopleTimesheetInfo from '@/components/sides/PeopleTimesheetInfo.vue'
import ButtonHrefLink from '@/components/widgets/ButtonHrefLink.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import ComboboxStudio from '@/components/widgets/ComboboxStudio.vue'
import FiltersToggle from '@/components/widgets/FiltersToggle.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import PeriodStepper from '@/components/widgets/PeriodStepper.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import TimesheetChart from '@/components/widgets/TimesheetChart.vue'

// Composables
// --------------------------------------------------------------------------
const { t } = useI18n()
const { isPhoneWidth } = usePhoneLayout()
const route = useRoute()
const router = useRouter()
const store = useStore()

// State
// --------------------------------------------------------------------------
const dayOffs = ref([])
const salaryScale = ref(null)
const showFilters = ref(false)
const isInfoLoading = ref(false)
const isInfoLoadingError = ref(false)
// whether the load of the panel read the days off: the rule can change while
// the panel is open
const infoWithDaysOff = ref(false)
const isLoading = ref(false)
const isLoadingError = ref(false)
const tasks = ref([])

// Computed
// --------------------------------------------------------------------------
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const organisation = computed(() => store.getters.organisation)
const people = computed(() => store.getters.people)
const personMap = computed(() => store.getters.personMap)
const productions = computed(() => store.getters.productions)
const timesheet = computed(() => store.getters.timesheet)
const firstYear = computed(() => store.getters.firstTimesheetYear)
const timesheetsSearchFilterGroups = computed(
  () => store.getters.timesheetsSearchFilterGroups
)
const timesheetsSearchQueries = computed(
  () => store.getters.timesheetsSearchQueries
)

// The route holds the whole selection: every filter reads it back and writes
// to it, so there is no local copy to keep in sync.
const detailLevel = computed({
  get: () => route.name?.split('-')[1] ?? 'day',
  set: level => {
    const params = { year: currentYear.value }
    if (level === 'day') params.month = currentMonth.value
    pushLevelRoute(level, params)
  }
})

const currentYear = computed(() => Number(route.params.year) || moment().year())

const currentMonth = computed(
  () => Number(route.params.month) || moment().month() + 1
)

// The days of a month go by month, the months and weeks of a year by year.
const isDayLevel = computed(() => detailLevel.value === 'day')

const currentWeek = computed(
  () => Number(route.params.week) || moment().isoWeek()
)

const currentDay = computed(() => Number(route.params.day) || moment().date())

const productionId = computed({
  get: () => route.query.productionId ?? '',
  set: value => pushQuery('productionId', value)
})

const studioId = computed({
  get: () => route.query.studioId ?? '',
  set: value => pushQuery('studioId', value)
})

// the remaining filters live in the query too, so a reload or a shared
// link keeps them; defaults are left out of the URL
const unit = computed({
  get: () => {
    const known = unitOptions.value.map(option => option.value)
    return known.includes(route.query.unit) ? route.query.unit : 'hour'
  },
  set: value => pushQuery('unit', value === 'hour' ? '' : value)
})

const departmentId = computed({
  get: () => route.query.departmentId ?? '',
  set: value => pushQuery('departmentId', value)
})

const peopleFilter = computed({
  get: () => route.query.people ?? 'logged',
  set: value => pushQuery('people', value === 'logged' ? '' : value)
})

const selectedPerson = computed({
  get: () => personMap.value.get(route.query.personId) ?? null,
  set: person => pushQuery('personId', person?.id ?? '')
})

const showChart = computed({
  get: () => route.query.view === 'chart',
  set: value => pushQuery('view', value ? 'chart' : '')
})

const showInfo = computed(() => Boolean(route.params.person_id))

// The toggle shows how many filters it folds: its second row and, on a
// phone, the choice of people.
const secondRowFilterCount = computed(
  () =>
    [
      isPhoneWidth.value && peopleFilter.value !== 'logged',
      productionId.value,
      studioId.value,
      departmentId.value,
      selectedPerson.value
    ].filter(Boolean).length
)

// the unit and the chart are how the page shows the time, not filters
const hasFilters = computed(
  () => secondRowFilterCount.value > 0 || peopleFilter.value !== 'logged'
)

const currentPerson = computed(
  () => personMap.value.get(route.params.person_id) ?? {}
)

const canReadDaysOff = computed(() =>
  store.getters.canReadDaysOff(route.params.person_id)
)

const detailOptions = computed(() => [
  { label: t('main.day'), value: 'day' },
  { label: t('main.week'), value: 'week' },
  { label: t('main.month'), value: 'month' },
  { label: t('main.year'), value: 'year' }
])

const peopleOptions = computed(() => [
  { label: t('timesheets.with_time_logged'), value: 'logged' },
  { label: t('main.all'), value: 'all' }
])

// the salary unit reads the salary data, which only admins may
const unitOptions = computed(() => [
  { label: t('main.hour'), value: 'hour' },
  { label: t('main.day'), value: 'day' },
  ...(isCurrentUserAdmin.value
    ? [{ label: t('timesheets.salary'), value: 'salary' }]
    : [])
])

// the rate set on the person, else the salary scale entry of the first of
// their departments that has one for their position and seniority
const dailyRates = computed(() =>
  Object.fromEntries(
    people.value.map(person => [
      person.id,
      person.daily_salary ||
        (person.departments ?? [])
          .map(
            id =>
              salaryScale.value?.[id]?.[person.position]?.[person.seniority]
                ?.salary
          )
          .find(Boolean) ||
        0
    ])
  )
)

const productionList = computed(() => {
  const productionOptions = sortByName([...productions.value]).map(
    production =>
      production.project_status_name === 'Closed'
        ? {
            ...production,
            name: t('productions.closed_name', { name: production.name })
          }
        : production
  )
  return [{ id: '', name: t('main.all') }, ...productionOptions]
})

// everyone the grid could show, and what the person field offers
const selectablePeople = computed(() => {
  const hasLoggedTime = person =>
    Object.values(timesheet.value).some(
      entry => entry?.[person.id] !== undefined
    )
  return people.value.filter(
    person =>
      (hasLoggedTime(person) ||
        (peopleFilter.value === 'all' && person.active && !person.is_bot)) &&
      (!departmentId.value || person.departments?.includes(departmentId.value))
  )
})

const filteredPeople = computed(() =>
  selectedPerson.value
    ? selectablePeople.value.filter(({ id }) => id === selectedPerson.value.id)
    : selectablePeople.value
)

// Functions
// --------------------------------------------------------------------------
const pushLevelRoute = (level, params) =>
  router.push({ name: `timesheets-${level}`, params, query: route.query })

const pushQuery = (key, value) => {
  if ((route.query[key] ?? '') === value) return
  router.push({ query: { ...route.query, [key]: value || undefined } })
}

const onPeriodChange = ({ year, month }) => {
  if (isDayLevel.value) {
    pushLevelRoute('day', { year, month })
  } else {
    pushLevelRoute(detailLevel.value, { year })
  }
}

const resetFilters = () => {
  router.push({
    query: {
      ...route.query,
      departmentId: undefined,
      people: undefined,
      personId: undefined,
      productionId: undefined,
      studioId: undefined
    }
  })
}

// The read of the period shown: the arrows step faster than Zou answers, and
// a read left since neither ends the loading nor reports its failure.
let timesheetRead = null

const reloadTimesheet = async () => {
  const read = {}
  timesheetRead = read
  isLoading.value = true
  isLoadingError.value = false
  try {
    await store.dispatch('loadTimesheets', {
      detailLevel: detailLevel.value,
      year: currentYear.value,
      month: currentMonth.value,
      productionId: productionId.value,
      studioId: studioId.value
    })
  } catch (error) {
    console.error(error)
    if (read === timesheetRead) isLoadingError.value = true
  }
  if (read === timesheetRead) isLoading.value = false
}

// The inputs of the panel, as its watcher reads them: a load whose inputs
// changed meanwhile drops its answers, which would show under the next one.
const getAggregateKey = () =>
  JSON.stringify([route.path, productionId.value, studioId.value])

const loadAggregate = async () => {
  const key = getAggregateKey()
  const isStale = () => key !== getAggregateKey()
  const period = {
    personId: route.params.person_id,
    detailLevel: detailLevel.value,
    year: route.params.year,
    month: route.params.month,
    week: route.params.week
  }
  const withDaysOff = canReadDaysOff.value
  isInfoLoading.value = true
  isInfoLoadingError.value = false
  infoWithDaysOff.value = withDaysOff
  tasks.value = []
  dayOffs.value = []
  try {
    const aggregatedTasks = await store.dispatch(
      'loadAggregatedPersonTimeSpents',
      {
        ...period,
        day: route.params.day,
        productionId: productionId.value,
        studioId: studioId.value
      }
    )
    if (isStale()) return
    tasks.value = aggregatedTasks.filter(task => task.duration > 0)
    const periodDayOffs = withDaysOff
      ? await store.dispatch('loadAggregatedPersonDaysOff', period)
      : []
    if (isStale()) return
    dayOffs.value = periodDayOffs
  } catch (error) {
    console.error(error)
    if (isStale()) return
    isInfoLoadingError.value = true
  }
  isInfoLoading.value = false
}

const exportTimesheet = () => {
  const nameData = ['timesheet', detailLevel.value, currentYear.value]
  if (detailLevel.value === 'day') nameData.push(currentMonth.value)
  const name = stringHelpers.slugify(nameData.join('_'))
  csv.generateTimesheet({
    name,
    timesheet: timesheet.value,
    people: filteredPeople.value,
    unit: unit.value,
    dailyRates: dailyRates.value,
    organisation: organisation.value,
    detailLevel: detailLevel.value,
    todayYear: moment().year(),
    todayMonth: moment().month() + 1,
    year: currentYear.value,
    month: currentMonth.value,
    week: currentWeek.value
  })
}

// Watchers
// --------------------------------------------------------------------------
watch(
  [detailLevel, currentYear, currentMonth, productionId, studioId],
  reloadTimesheet
)

// the person field silently drops a selection that leaves its option list,
// which would otherwise leave the grid filtered on nobody
watch(selectablePeople, list => {
  const { id } = selectedPerson.value ?? {}
  if (id && !list.some(person => person.id === id)) {
    selectedPerson.value = null
  }
})

// the query also carries the display filters, which the aggregate does
// not depend on
watch([() => route.path, productionId, studioId], () => {
  if (showInfo.value) loadAggregate()
})

// the salary scale is only needed, and only readable, for the salary unit
watch(
  unit,
  async value => {
    if (value === 'salary' && !salaryScale.value) {
      salaryScale.value = await store.dispatch('loadSalaryScale')
    }
  },
  { immediate: true }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(async () => {
  isLoading.value = true
  store.dispatch('loadProductions')
  if (!people.value.length) {
    await store.dispatch('loadPeople')
  }
  reloadTimesheet()
  if (showInfo.value) loadAggregate()
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${t('timesheets.title')} - Kitsu`) })
useHelpPage('guides/tracking-reporting/timesheets/')
useIntroTour('timesheets')
</script>

<style lang="scss" scoped>
.filters {
  align-items: flex-start;
  flex-wrap: wrap;
  row-gap: var(--space-4);

  > .flexrow-item {
    margin-bottom: 0;
  }

  > :last-child {
    margin-right: 0;
  }

  > .button {
    align-self: flex-end;
    height: var(--control-height);
  }
}

.collapsed .filters.collapsible {
  display: none;
}

.filters :deep(.label) {
  margin-bottom: 5px;
  padding-top: 0;
}

// the four filters of the second row hold on a line of a landscape tablet
.filters :deep(.production-combo),
.filters :deep(.production-combo .select-input) {
  min-width: 0;
  width: 230px;
}

.timesheets .filters :deep(.people-field) {
  width: 230px;
}

.filters :deep(.studio-combo),
.filters :deep(.department-combo) {
  display: flex;
  flex-direction: column;
  height: var(--control-height);
  justify-content: center;
}

@media screen and (max-width: 768px) {
  .filters {
    > .button,
    :deep(.reset-filters) {
      display: none;
    }
  }

  // a narrow phone or a long language: the label follows its column
  .phone-lead :deep(.label) {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  // the period does not fit in the column of a control: it takes the line
  // under the first one, folded or not (one class more than the rule of the
  // first line in PanelLayout)
  .timesheets .panels .filters-panel .filters .period-stepper.phone-lead {
    flex: 1 0 100%;
    margin-top: 14px;
    order: 1;
  }
}
</style>
