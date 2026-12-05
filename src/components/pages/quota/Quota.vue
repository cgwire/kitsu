<template>
  <div class="data-list">
    <div class="datatable-wrapper" ref="body">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th
              scope="col"
              class="name datatable-row-header"
              ref="row-header-name"
            >
              {{ $t('quota.name') }}
            </th>
            <th
              scope="col"
              class="average datatable-row-header"
              :style="{ left: averageColumnX }"
            >
              {{ $t('quota.average') }}
            </th>
            <template v-if="detailLevel === 'month'">
              <th
                scope="col"
                :key="'month-' + month"
                v-for="month in monthRange"
              >
                {{ monthToString(month) }}
              </th>
            </template>
            <template v-else-if="detailLevel === 'week'">
              <th scope="col" :key="'week-' + week" v-for="week in weekRange">
                {{ week }}
              </th>
            </template>
            <template v-else-if="detailLevel === 'day'">
              <th scope="col" :key="'day-' + day" v-for="day in dayRange">
                {{ day }}
              </th>
            </template>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="quotaLength > 0 && !isLoading">
          <tr
            :key="'name-' + key"
            class="datatable-row"
            v-for="key in entryIds"
          >
            <th scope="row" class="name datatable-row-header">
              <div class="flexrow" v-if="taskTypeId && key !== 'total'">
                <people-avatar :size="30" :person="personMap.get(key)" />
                {{ personMap.get(key)?.full_name }}
              </div>
              <div class="flexrow" v-else-if="taskTypeId && key === 'total'">
                {{ $t('main.total') }}
              </div>
              <div class="flexrow" v-else-if="personId && key !== 'total'">
                {{ taskTypeMap.get(key)?.name }}
              </div>
              <div class="flexrow" v-else-if="personId && key === 'total'">
                {{ $t('main.total') }}
              </div>
            </th>
            <td
              class="average datatable-row-header"
              :data-label="$t('quota.average')"
              :style="{ left: averageColumnX }"
            >
              <template
                v-if="detailLevel === 'month' || detailLevel === 'week'"
              >
                {{ getQuotaAverage(key, { year }) }}
              </template>
              <template v-else-if="detailLevel === 'day'">
                {{ getQuotaAverage(key, { year, month }) }}
              </template>
            </td>
            <template v-if="detailLevel === 'month'">
              <td
                :class="{
                  selected: isMonthSelected(key, year, month),
                  'quota-low': isMonthQuotaLow(key, year, month)
                }"
                :data-label="monthToString(month)"
                :key="'month-' + month"
                v-for="month in monthRange"
              >
                <router-link
                  class="quota-button"
                  :to="
                    episodifyRoute({
                      name: 'quota-month-person',
                      params: {
                        person_id: personId ?? key,
                        year,
                        month
                      },
                      query: {
                        ...$route.query,
                        taskTypeId: personId ? key : null
                      }
                    })
                  "
                  v-if="key !== 'total' && getQuota(key, { year, month })"
                >
                  {{ getQuota(key, { year, month }) }}
                </router-link>
                <span v-else-if="key === 'total'">
                  {{ getQuota(key, { year, month }) }}
                </span>
                <span v-else>-</span>
              </td>
            </template>
            <template v-else-if="detailLevel === 'week'">
              <td
                :class="{
                  selected: isWeekSelected(key, year, week),
                  'quota-low': isWeekQuotaLow(key, year, week)
                }"
                :data-label="week"
                :key="'week-' + week"
                v-for="week in weekRange"
              >
                <router-link
                  class="quota-button"
                  :to="
                    episodifyRoute({
                      name: 'quota-week-person',
                      params: {
                        person_id: personId ?? key,
                        year,
                        week
                      },
                      query: {
                        ...$route.query,
                        taskTypeId: personId ? key : null
                      }
                    })
                  "
                  v-if="key !== 'total' && getQuota(key, { year, week })"
                >
                  {{ getQuota(key, { year, week }) }}
                </router-link>
                <span v-else-if="key === 'total'">
                  {{ getQuota(key, { year, week }) }}
                </span>
                <span v-else> - </span>
              </td>
            </template>
            <template v-else-if="detailLevel === 'day'">
              <td
                :class="{
                  weekend: isWeekend(year, month, day),
                  selected: isDaySelected(key, year, month, day),
                  'quota-low': isDayQuotaLow(key, year, month, day)
                }"
                :data-label="day"
                :key="'day-' + day"
                v-for="day in dayRange"
              >
                <router-link
                  class="quota-button"
                  :to="
                    episodifyRoute({
                      name: 'quota-day-person',
                      params: {
                        person_id: personId ?? key,
                        year,
                        month,
                        day
                      },
                      query: {
                        ...$route.query,
                        taskTypeId: personId ? key : null
                      }
                    })
                  "
                  v-if="key !== 'total' && getQuota(key, { year, month, day })"
                >
                  {{ getQuota(key, { year, month, day }) }}
                </router-link>
                <span v-else-if="key === 'total'">
                  {{ getQuota(key, { year, month, day }) }}
                </span>
                <span v-else> - </span>
              </td>
            </template>
          </tr>
        </tbody>
      </table>
    </div>
    <div
      class="has-text-centered empty-quota"
      v-if="quotaLength === 0 && !isLoading"
    >
      <p class="info">{{ $t('quota.no_quota') }}</p>
    </div>

    <table-info :is-loading="isLoading" />
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import moment from 'moment-timezone'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { buildNameIndex, indexSearch } from '@/lib/indexing'
import { episodifyRoute as addEpisodeToRoute } from '@/lib/path'
import { filterPeople } from '@/lib/people'
import { sortTaskTypes } from '@/lib/sorting'
import {
  getDayRange,
  getMonthRange,
  getWeekRange,
  isWorkingDay,
  monthToString
} from '@/lib/time'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const route = useRoute()
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  computeMode: { type: String, required: true },
  countMode: { type: String, required: true },
  departmentId: { type: String, default: '' },
  detailLevel: { type: String, required: true },
  maxQuota: { type: [Number, String], default: 0 },
  month: { type: Number, default: 0 },
  personId: { type: String, default: null },
  role: { type: String, default: 'all' },
  searchText: { type: String, default: '' },
  taskTypeId: { type: String, default: null },
  year: { type: Number, default: 0 }
})

// State
// --------------------------------------------------------------------------
const bodyRef = useTemplateRef('body')
const rowHeaderNameRef = useTemplateRef('row-header-name')

const averageColumnX = ref('12rem')
const isLoading = ref(true)
const personIds = ref([])
const quotaLength = ref(0)
const quotaMap = ref({})

const currentMonth = moment().month() + 1
const currentYear = moment().year()

// The selection can change before an answer: only the latest load fills
// the list.
let latestLoad = 0

// Computed
// --------------------------------------------------------------------------
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const personMap = computed(() => store.getters.personMap)
const productionTeamRoles = computed(() => store.getters.productionTeamRoles)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

const monthRange = computed(() =>
  getMonthRange(props.year, currentYear, currentMonth)
)

const dayRange = computed(() =>
  getDayRange(props.year, props.month, currentYear, currentMonth)
)

const weekRange = computed(() => getWeekRange(props.year, currentYear))

// Search results come in index order: build it from the sorted ids.
const personIndex = computed(() =>
  buildNameIndex(personIds.value.map(personId => personMap.value.get(personId)))
)

// The total row goes with the first filter: it sums everybody.
const filteredPersonIds = computed(() => {
  const isFiltered =
    props.searchText.length > 0 || props.departmentId || props.role !== 'all'
  if (!isFiltered) return personIds.value
  const searched = props.searchText.length
    ? indexSearch(personIndex.value, props.searchText.split(' ')) || []
    : personIds.value.map(personId => personMap.value.get(personId))
  return filterPeople(searched.filter(Boolean), {
    departmentId: props.departmentId,
    role: props.role,
    projectRoles: productionTeamRoles.value
  }).map(person => person.id)
})

const entryIds = computed(() => {
  if (!props.personId) return filteredPersonIds.value
  const taskTypes = Object.keys(quotaMap.value)
    .filter(key => key !== 'total')
    .map(taskTypeId => taskTypeMap.value.get(taskTypeId))
    .filter(Boolean)
  return [
    ...sortTaskTypes(taskTypes, currentProduction.value).map(
      taskType => taskType.id
    ),
    'total'
  ]
})

// Functions
// --------------------------------------------------------------------------
const episodifyRoute = targetRoute => {
  if (currentEpisode.value) {
    addEpisodeToRoute(targetRoute, currentEpisode.value.id)
  }
  return targetRoute
}

const dateDigit = date => date.toString().padStart(2, '0')

const isWeekend = (year, month, day) => {
  const date = moment(`${year}-${month}-${dateDigit(day)}`, 'YYYY-MM-DD')
  return !isWorkingDay(date)
}

const calcAverageColumnX = () => {
  if (quotaLength.value > 0) {
    averageColumnX.value = `${rowHeaderNameRef.value.offsetWidth}px`
  }
}

const loadData = async () => {
  const load = ++latestLoad
  let quotas = {}
  if (props.taskTypeId || props.personId) {
    isLoading.value = true
    try {
      quotas = await store.dispatch('computeQuota', {
        taskTypeId: props.taskTypeId,
        personId: props.personId,
        detailLevel: props.detailLevel,
        countMode: props.countMode,
        computeMode: props.computeMode
      })
    } catch (err) {
      console.error(err)
    }
    if (load !== latestLoad) return
  }
  quotaMap.value = quotas
  quotaLength.value = Object.keys(quotas).length
  calcAverageColumnX()
  await nextTick()
  if (load === latestLoad) isLoading.value = false
}

const getQuota = (personId, opt = {}) => {
  if (!personId) return '-'
  const periods = quotaMap.value[personId]
  let quota
  if (opt.day) {
    const dayKey = `${opt.year}-${dateDigit(opt.month)}-${dateDigit(opt.day)}`
    quota = periods.day[props.countMode][dayKey]
  } else if (opt.week) {
    quota = periods.week[props.countMode][`${opt.year}-${opt.week}`]
  } else {
    const monthKey = `${opt.year}-${dateDigit(opt.month)}`
    quota = periods.month[props.countMode][monthKey]
  }
  if (props.countMode === 'seconds') return quota ? quota.toFixed(2) : '-'
  return quota || '-'
}

const getQuotaAverage = (personId, opt = {}) => {
  if (!personId) return '-'
  const periods = quotaMap.value[personId]
  let total = 0
  let nbEntries
  if (props.detailLevel === 'day') {
    const monthKey = `${opt.year}-${dateDigit(opt.month)}`
    total = periods.month[props.countMode][monthKey]
    nbEntries = periods.day.entries[monthKey]
  } else if (props.detailLevel === 'week') {
    total = periods.year[props.countMode][opt.year]
    nbEntries = periods.week.entries[opt.year]
  } else if (props.detailLevel === 'month') {
    total = periods.year[props.countMode][opt.year]
    nbEntries = periods.month.entries[opt.year]
  }
  const average = total / nbEntries
  return average ? average.toFixed(2) : '-'
}

const isPeriodSelected = (personId, params) =>
  Boolean(route.params.person_id) &&
  route.params.person_id === personId &&
  Object.entries(params).every(
    ([key, value]) => `${route.params[key]}` === `${value}`
  )

const isDaySelected = (personId, year, month, day) =>
  isPeriodSelected(personId, { year, month, day })

const isWeekSelected = (personId, year, week) =>
  isPeriodSelected(personId, { year, week })

const isMonthSelected = (personId, year, month) =>
  isPeriodSelected(personId, { year, month })

const isDayQuotaLow = (personId, year, month, day) =>
  props.maxQuota > getQuota(personId, { year, month, day })

const isWeekQuotaLow = (personId, year, week) =>
  props.maxQuota > getQuota(personId, { year, week })

const isMonthQuotaLow = (personId, year, month) =>
  props.maxQuota > getQuota(personId, { year, month })

const resetPersonIds = () => {
  const fullName = personId => personMap.value.get(personId)?.full_name || ''
  const ids = Object.keys(quotaMap.value).filter(
    personId => personId !== 'total'
  )
  personIds.value = [
    ...ids.sort((a, b) => fullName(a).localeCompare(fullName(b))),
    'total'
  ]
}

// Watchers
// --------------------------------------------------------------------------
watch(
  () => route.fullPath,
  () => {
    // Bring a selected cell hidden on the right into view.
    if (document.getElementsByClassName('selected').length === 0) {
      setTimeout(() => {
        // The page can be left in between.
        if (!bodyRef.value) return
        bodyRef.value.scrollLeft += 380
      }, 100)
    }
  }
)

watch(quotaMap, () => {
  if (props.taskTypeId) resetPersonIds()
})

// Productions share their task types: a switch can keep the selected one.
// Changes made together, like the params of a production, load once.
watch(
  [
    () => currentProduction.value?.id,
    () => props.taskTypeId,
    () => props.personId,
    () => props.computeMode
  ],
  () => loadData()
)

// Lifecycle
// --------------------------------------------------------------------------
// The page sets its params once the list is mounted, and the watcher loads
// them: only a list mounted with a selection loads now.
onMounted(() => {
  if (props.taskTypeId || props.personId) loadData()
})

// The page exports the quotas displayed by this list.
defineExpose({ quotaMap })
</script>

<style lang="scss" scoped>
.data-list {
  margin-top: 0;
}

.datatable-wrapper {
  overflow: auto;
  margin-bottom: 1rem;
}

.datatable {
  min-width: auto;
  .name {
    min-width: 12rem;
    text-align: left;
    justify-content: flex-start;
    .avatar {
      margin-right: 0.5rem;
    }
  }
  .average {
    width: 8rem;
  }
  th,
  td {
    text-align: center;
  }
}

.datatable-head th {
  min-width: 4rem;
}

.datatable-body th {
  padding: 1rem;
}

.datatable-body {
  th,
  td {
    border: 0;
  }
}

.info {
  color: var(--text);
}

.quota-low {
  color: $red;
}

.quota-button {
  border-radius: 0.5rem;
  padding: 0.5rem;
  background: transparent;
  border: 0;
  cursor: pointer;
  color: inherit;
  font-size: inherit;
  &:focus,
  &:hover {
    background-color: var(--background-hover);
  }
}

.empty-quota {
  width: 100%;
}

.selected .quota-button {
  background: var(--purple);
  color: var(--text-strong);
}

.weekend {
  background-color: var(--background-panel);
}

// One card per entry with a chip per column, seven chips a line, as the
// people timesheets (PeopleTimesheetList). Same query as the shared cards of
// App.vue, which a phone held in landscape gets too.
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  // the message has the size of the text
  .empty-quota .info {
    font-size: 1rem;
  }

  .datatable-wrapper {
    background: transparent;
    border: 0;
    margin-bottom: 0;
    overflow: visible;
  }

  .datatable.datatable--cards {
    .datatable-row {
      flex-direction: row;
      flex-wrap: wrap;
      gap: 0.25em;
      padding: 0.75em;
    }

    // the name is a th, out of the shared td rules
    .datatable-row th.name {
      background: transparent !important;
      border: 0;
      min-width: 0;
      padding: 0 0 0.5em;
      position: static;
      width: 100%;

      // the sticky column shadow would stick out of the card
      &::after {
        display: none;
      }
    }

    .datatable-body td[data-label] {
      border-radius: 8px;
      flex-direction: column;
      gap: 0;
      justify-content: flex-start;
      padding: 0.4em 0;
      width: calc((100% - 6 * 0.25em) / 7);

      &::before {
        font-size: 0.7em;
        letter-spacing: 0;
        line-height: 1;
        margin-bottom: 0.2em;
        text-transform: none;
      }

      // One box for a link and a dash, so every chip line has one height.
      // No side padding: a chip of a 320px phone is 37px wide, and a value
      // that wrapped made its line taller.
      > span,
      .quota-button {
        padding: 0.5rem 0;
        white-space: nowrap;
      }

      // the selection tints the whole chip width
      .quota-button {
        align-self: stretch;
        text-align: center;
      }
    }

    // the tint, restated over the transparent cells of the shared cards
    .datatable-body td.weekend {
      background-color: rgba(0, 0, 0, 0.045) !important;
    }

    // the average closes the card as a full line
    .datatable-body td.average {
      flex-direction: row;
      justify-content: space-between;
      margin-top: 0.5em;
      order: 1;
      padding: 0.75em 0.25em 0.25em;
      position: static;
      width: 100%;

      &::before {
        font-size: 0.8em;
        letter-spacing: 0.06em;
        margin-bottom: 0;
        text-transform: uppercase;
      }
    }
  }

  .dark .datatable.datatable--cards .datatable-body td.weekend {
    background-color: rgba(0, 0, 0, 0.16) !important;
  }
}
</style>
