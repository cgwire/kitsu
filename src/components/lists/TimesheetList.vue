<template>
  <div class="user-timesheet data-list">
    <div class="timesheet-header">
      <div class="day-stepper">
        <button-simple
          class="previous-day"
          icon="left"
          :disabled="isFirstDay"
          :title="$t('schedule.previous_day')"
          @click="shiftSelectedDate(-1)"
        />
        <date-field
          class="day-field"
          :can-delete="false"
          :min-date="minDate"
          :max-date="maxDate"
          :with-margin="false"
          v-model="selectedDate"
        />
        <button-simple
          class="next-day"
          icon="right"
          :disabled="isLastDay"
          :title="$t('schedule.next_day')"
          @click="shiftSelectedDate(1)"
        />
      </div>
      <button-simple
        class="today-button"
        icon="clock"
        :disabled="isToday"
        :text="$t('schedule.today')"
        @click="selectToday"
      />
      <div class="time-spent-total" v-if="!isError">
        <template v-if="personIsDayOff">
          {{ $t('timesheets.day_total_off', { day: dayName }) }}
        </template>
        <template v-else>
          <template
            :key="index"
            v-for="(text, index) in splitAtHours(
              $t('timesheets.day_total', {
                count: roundHours(timeSpentTotal),
                day: dayName,
                hours: HOURS_MARK
              })
            )"
          >
            <span
              class="hours"
              :class="{ 'is-loading': !isDayRead }"
              v-if="index > 0"
              >{{ formatHours(timeSpentTotal) }}</span>{{ text }}
          </template>
        </template>
      </div>
      <div class="filler"></div>
      <div
        class="week-time-spent-total"
        v-if="shownWeekTotal !== null && !isError"
      >
        <template
          :key="index"
          v-for="(text, index) in splitAtHours(
            $t('timesheets.week_total', {
              count: roundHours(shownWeekTotal),
              hours: HOURS_MARK
            })
          )"
        >
          <span
            class="hours"
            :class="{ 'is-loading': weekTimeSpentTotal === null }"
            v-if="index > 0"
            >{{ formatHours(shownWeekTotal) }}</span>{{ text }}
        </template>
      </div>
      <button-simple
        class="day-off-button"
        :class="{ 'is-day-off': personIsDayOff }"
        icon="briefcase"
        :text="$t('timesheets.day_off')"
        :active="personIsDayOff"
        @click="toggleDayOff"
        v-if="!hideDayOff"
      />
      <info-question-mark
        class="day-off-info"
        position="right"
        :text="dayOffInfo"
        v-if="personIsDayOff"
      />
    </div>

    <!-- Screen readers announce the text that comes into a live region
    already on the page, not a region added with its text -->
    <div role="status">
      <p class="closure-banner" v-if="closureDescriptions.length">
        <calendar-off-icon class="closure-icon" :size="18" />
        <span class="closure-names">
          <span
            class="closure-name"
            :key="description"
            v-for="description in closureDescriptions"
          >
            {{
              description
                ? $t('closures.closed_day', { description })
                : $t('closures.default_description')
            }}
          </span>
        </span>
      </p>
    </div>

    <div class="timesheet-panel">
      <div class="datatable-wrapper" ref="body" @scroll.passive="onBodyScroll">
        <table class="datatable datatable--cards">
          <thead class="datatable-head">
            <tr>
              <th
                scope="col"
                class="datatable-row-header datatable-row-header--nobd production"
                ref="th-prod"
              >
                {{ $t('tasks.fields.production') }}
              </th>
              <th
                scope="col"
                class="type datatable-row-header datatable-row-header--nobd"
                ref="th-type"
                :style="{ left: colTypePosX }"
              >
                {{ $t('tasks.fields.task_type') }}
              </th>
              <th
                scope="col"
                class="name datatable-row-header"
                :style="{ left: colNamePosX }"
              >
                {{ $t('tasks.fields.entity') }}
              </th>
              <th scope="col" class="time-spent datatable-row-header">
                {{ $t('timesheets.time_spents') }}
              </th>
            </tr>
          </thead>
          <tbody class="datatable-body" v-if="tasks.length > 0 && !isLoading">
            <tr
              class="datatable-row"
              :key="`${task.id}-${i}`"
              v-for="(task, i) in displayedTasks"
            >
              <th
                class="production datatable-row-header datatable-row-header--nobd"
                scope="row"
                :data-label="$t('main.production')"
              >
                <production-name-cell
                  :entry="productionMap.get(task.project_id)"
                  :only-avatar="true"
                />
              </th>
              <task-type-cell
                class="type datatable-row-header datatable-row-header--nobd"
                :production-id="task.project_id"
                :task-type="taskTypeMap.get(task.task_type_id)"
                :style="{ left: colTypePosX }"
                :data-label="$t('tasks.fields.task_type')"
              />

              <th
                class="name datatable-row-header card-head"
                :style="{ left: colNamePosX }"
              >
                <router-link :to="entityPath(task)">
                  <div class="flexrow">
                    <entity-thumbnail
                      :empty-width="60"
                      :empty-height="40"
                      :entity="{ preview_file_id: task.entity_preview_file_id }"
                    />
                    <span>
                      {{ task.full_entity_name }}
                    </span>
                  </div>
                </router-link>
              </th>
              <time-slider-cell
                class="time-spent"
                :duration="
                  timeSpentMap[task.id]
                    ? timeSpentMap[task.id].duration / 60
                    : 0
                "
                :task-id="task.id"
                :data-label="$t('timesheets.time_spents')"
                @change="onSliderChange"
                v-if="!personIsDayOff"
              />
              <td class="time-spent day-off-cell" v-else>
                {{ $t('timesheets.day_off_no_logging') }}
              </td>
            </tr>
          </tbody>
          <tbody class="datatable-body" v-if="!isLoading && !hideDone">
            <tr class="datatable-type-header">
              <th colspan="4" scope="rowgroup">
                <div class="datatable-row-header">
                  <page-subtitle :text="$t('timesheets.done_tasks')" />
                </div>
              </th>
            </tr>
            <tr
              class="datatable-row"
              :key="`${task}-${i}`"
              v-for="(task, i) in doneTasks"
            >
              <th
                class="production datatable-row-header datatable-row-header--nobd"
                scope="row"
                :data-label="$t('main.production')"
              >
                <production-name-cell
                  :entry="productionMap.get(task.project_id)"
                  :only-avatar="true"
                />
              </th>
              <task-type-cell
                class="type datatable-row-header datatable-row-header--nobd"
                :production-id="task.project_id"
                :task-type="{
                  id: task.task_type_id,
                  name: task.task_type_name,
                  color: task.task_type_color,
                  for_entity: ['Shot', 'Edit'].includes(task.entity_type_name)
                    ? task.entity_type_name
                    : 'Asset'
                }"
                :style="{ left: colTypePosX }"
                :data-label="$t('tasks.fields.task_type')"
              />

              <th
                class="name datatable-row-header card-head"
                :style="{ left: colNamePosX }"
              >
                <router-link :to="entityPath(task)">
                  {{ task.full_entity_name }}
                </router-link>
              </th>
              <time-slider-cell
                class="time-spent"
                :duration="
                  timeSpentMap[task.id]
                    ? timeSpentMap[task.id].duration / 60
                    : 0
                "
                :task-id="task.id"
                :data-label="$t('timesheets.time_spents')"
                @change="onSliderChange"
                v-if="!personIsDayOff"
              />
              <td class="time-spent day-off-cell" v-else>
                {{ $t('timesheets.day_off_no_logging') }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <table-info
        :is-empty="!tasks.length && (hideDone || !doneTasks.length)"
        :is-loading="isLoading"
        :is-error="isError"
        :cells="2"
        :with-thumbnail="false"
        :with-actions="false"
      />

      <p class="has-text-centered footer-info" v-if="!isLoading">
        {{ tasks.length }} {{ $t('tasks.number', { count: tasks.length }) }}
      </p>
    </div>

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
          start: formatDayOffDate(personDayOff?.date),
          end: formatDayOffDate(personDayOff?.end_date)
        })
      "
      :is-error="isDayOffError"
      :error-text="dayOffTextError"
      @confirm="$emit('unset-day-off', personDayOff)"
      @cancel="closeUnsetDayOffModal"
    />
  </div>
</template>

<script setup>
import { CalendarOffIcon } from '@lucide/vue'
import moment from 'moment-timezone'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { localeCode } from '@/lib/lang'
import { PAGE_SIZE } from '@/lib/pagination'
import { getTaskEntityPath } from '@/lib/path'
import {
  formatDayOffLabel,
  formatDisplayDate,
  getClosuresOfDay,
  getUserDay
} from '@/lib/time'

import ProductionNameCell from '@/components/cells/ProductionNameCell.vue'
import TaskTypeCell from '@/components/cells/TaskTypeCell.vue'
import TimeSliderCell from '@/components/cells/TimeSliderCell.vue'
import DayOffModal from '@/components/modals/DayOffModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import DateField from '@/components/widgets/DateField.vue'
import EntityThumbnail from '@/components/widgets/EntityThumbnail.vue'
import InfoQuestionMark from '@/components/widgets/InfoQuestionMark.vue'
import PageSubtitle from '@/components/widgets/PageSubtitle.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const { t } = useI18n()
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  tasks: {
    default: () => [],
    type: Array
  },
  doneTasks: {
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
  daysOff: {
    default: () => [],
    type: Array
  },
  dayOffError: {
    default: false,
    type: [String, Boolean]
  },
  isDayOffSaving: {
    default: false,
    type: Boolean
  },
  timeSpentMap: {
    default: () => ({}),
    type: Object
  },
  timeSpentTotal: {
    default: 0,
    type: Number
  },
  hideDone: {
    default: false,
    type: Boolean
  },
  hideDayOff: {
    default: true,
    type: Boolean
  },
  initialDate: {
    default: null,
    type: String
  },
  personId: {
    default: null,
    type: String
  }
})

const emit = defineEmits([
  'date-changed',
  'set-day-off',
  'time-spent-change',
  'unset-day-off',
  'update:day-off-error',
  'update:is-day-off-saving'
])

// State
// --------------------------------------------------------------------------
const colNamePosX = ref('')
const colTypePosX = ref('')
const dayOffToEdit = ref(null)
const filledTaskIds = ref(new Set())
const otherDaysDuration = ref(null)
// The week total read last, shown faded while the next one is read
const shownWeekTotal = ref(null)
const page = ref(1)
const selectedDate = ref(
  props.initialDate
    ? moment(props.initialDate, 'YYYY-MM-DD').toDate()
    : new Date()
)
const modals = reactive({
  setDayOff: false,
  unsetDayOff: false
})
// Moved on each new day, so a page left open overnight reaches today
const now = ref(new Date())
let clock = null

const bodyRef = useTemplateRef('body')
const thProdRef = useTemplateRef('th-prod')
const thTypeRef = useTemplateRef('th-type')

// Computed
// --------------------------------------------------------------------------
const isCurrentUserArtist = computed(() => store.getters.isCurrentUserArtist)
const organisation = computed(() => store.getters.organisation)
const productionMap = computed(() => store.getters.productionMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

// A studio can lock the timesheets of the artists older than one week
const minDate = computed(() =>
  isCurrentUserArtist.value && organisation.value.timesheets_locked
    ? moment(now.value).subtract(1, 'weeks').toDate()
    : undefined
)
const maxDate = computed(() => now.value)

// Today and yesterday by their names, the days before by their weekday
const dayName = computed(() => {
  const day = moment(selectedDate.value).startOf('day')
  const daysAgo = moment(now.value).startOf('day').diff(day, 'days')
  const name =
    daysAgo === 0 || daysAgo === 1
      ? new Intl.RelativeTimeFormat(localeCode.value, {
          numeric: 'auto'
        }).format(-daysAgo, 'day')
      : day.locale(localeCode.value).format('dddd')
  return name.charAt(0).toLocaleUpperCase(localeCode.value) + name.slice(1)
})

const isFirstDay = computed(
  () =>
    Boolean(minDate.value) &&
    moment(selectedDate.value).isSameOrBefore(minDate.value, 'day')
)
const isLastDay = computed(() =>
  moment(selectedDate.value).isSameOrAfter(maxDate.value, 'day')
)

// The day links of the calendar and the URL open days to come too
const isToday = computed(() =>
  moment(selectedDate.value).isSame(now.value, 'day')
)

const personDayOff = computed(() => {
  const date = moment(selectedDate.value).format('YYYY-MM-DD')
  return props.daysOff.find(
    dayOff => date >= dayOff.date && date <= (dayOff.end_date || dayOff.date)
  )
})

const personIsDayOff = computed(() => Boolean(personDayOff.value))

// The banner names the closures of the day, and the cells stay editable:
// some people work on such a day. Two closures that read the same get one
// line.
const closureDescriptions = computed(() => [
  ...new Set(
    getClosuresOfDay(moment(selectedDate.value).format('YYYY-MM-DD')).map(
      ({ description }) => description || ''
    )
  )
])

const sortedTasks = computed(() =>
  [...props.tasks].sort(
    (a, b) => filledTaskIds.value.has(b.id) - filledTaskIds.value.has(a.id)
  )
)

const displayedTasks = computed(() =>
  sortedTasks.value.slice(0, page.value * (PAGE_SIZE / 2))
)

// Until the day shown is read, the day total of the page is the one of the
// day left.
const isDayRead = computed(() => !props.isLoading && !props.isError)

// The selected day comes from the live total, so the edits show at once.
const weekTimeSpentTotal = computed(() =>
  otherDaysDuration.value === null || !isDayRead.value
    ? null
    : otherDaysDuration.value / 60 + props.timeSpentTotal
)

const dayOffInfo = computed(() =>
  formatDayOffLabel(
    personDayOff.value,
    t('timesheets.day_off'),
    store.getters.dateFormat
  )
)

const isDayOffError = computed(() => Boolean(props.dayOffError))

const dayOffTextError = computed(() =>
  props.dayOffError?.length ? props.dayOffError : null
)

// Functions
// --------------------------------------------------------------------------
// Stands for the hours in the total sentences, so that they get their own
// element to fade
const HOURS_MARK = '\u0000'

const splitAtHours = text => text.split(HOURS_MARK)

const formatDayOffDate = date =>
  formatDisplayDate(date, store.getters.dateFormat)

// Two decimals at most: the rounded hours also pick the singular or plural
const roundHours = hours => Math.round(hours * 100) / 100

// The digits stay Latin, as everywhere else in the app, Persian included
const formatHours = hours =>
  roundHours(hours).toLocaleString(`${localeCode.value}-u-nu-latn`, {
    maximumFractionDigits: 2
  })

const onBodyScroll = event => {
  if (!bodyRef.value) return
  const maxHeight = bodyRef.value.scrollHeight - bodyRef.value.offsetHeight
  if (maxHeight < event.target.scrollTop + 100) {
    page.value++
  }
}

const onSliderChange = valueInfo => {
  emit('time-spent-change', valueInfo)
}

const shiftSelectedDate = days => {
  selectedDate.value = moment(selectedDate.value).add(days, 'days').toDate()
}

const selectToday = () => {
  selectedDate.value = new Date(now.value)
}

const loadWeekTimeSpents = async () => {
  otherDaysDuration.value = null
  if (props.personId) {
    const personId = props.personId
    const day = moment(selectedDate.value).format('YYYY-MM-DD')
    // A quicker answer for a later day, or for the next person of the
    // person page, may have landed first.
    const isStale = () =>
      day !== moment(selectedDate.value).format('YYYY-MM-DD') ||
      personId !== props.personId
    const timeSpents = await store
      .dispatch('loadPersonTimeSpentsByPeriod', {
        personId,
        startDate: moment(day).startOf('isoWeek').format('YYYY-MM-DD'),
        endDate: moment(day).endOf('isoWeek').format('YYYY-MM-DD')
      })
      .catch(err => {
        // The total of the week read before would stand for this one
        if (!isStale()) shownWeekTotal.value = null
        throw err
      })
    if (isStale()) return
    otherDaysDuration.value = (timeSpents || [])
      .filter(timeSpent => timeSpent.date.slice(0, 10) !== day)
      .reduce((total, timeSpent) => total + timeSpent.duration, 0)
  }
}

const entityPath = entity => getTaskEntityPath(entity, entity.episode_id)

// The page keeps the error of a refused confirm, and may still be saving a
// canceled form: each form opens without them.
const toggleDayOff = () => {
  emit('update:day-off-error', false)
  emit('update:is-day-off-saving', false)
  if (personIsDayOff.value) {
    modals.unsetDayOff = true
  } else {
    dayOffToEdit.value = { date: getUserDay(selectedDate.value).toDate() }
    modals.setDayOff = true
  }
}

const closeSetDayOffModal = () => {
  modals.setDayOff = false
}

const closeUnsetDayOffModal = () => {
  modals.unsetDayOff = false
}

// The parent pages close the modals from their day-off event handlers.
defineExpose({ closeSetDayOffModal, closeUnsetDayOffModal })

// Watchers
// --------------------------------------------------------------------------
watch(weekTimeSpentTotal, total => {
  if (total !== null) shownWeekTotal.value = total
})

// The stores replace the map on each load and mutate it on each edit: the
// filled rows move up on a load only, never under the cursor.
watch(
  () => props.timeSpentMap,
  timeSpentMap => {
    filledTaskIds.value = new Set(
      Object.keys(timeSpentMap || {}).filter(
        taskId => timeSpentMap[taskId].duration > 0
      )
    )
  },
  { immediate: true }
)

watch(selectedDate, () => {
  emit('date-changed', selectedDate.value)
})

watch(
  [selectedDate, () => props.personId],
  () => loadWeekTimeSpents().catch(console.error),
  { immediate: true }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  colTypePosX.value = `${thProdRef.value.offsetWidth}px`
  colNamePosX.value = `${
    thProdRef.value.offsetWidth + thTypeRef.value.offsetWidth
  }px`
  clock = setInterval(() => {
    if (!moment().isSame(now.value, 'day')) {
      now.value = new Date()
    }
  }, 60 * 1000)
})

onBeforeUnmount(() => clearInterval(clock))
</script>

<style lang="scss" scoped>
.datatable-head .datatable-row-header {
  z-index: 8; // sticky <th> must be above all

  &.time-spent {
    z-index: 6; // <th> must be under the sticky <th> on horizontal scroll
  }
}

.datatable-body .datatable-row-header {
  z-index: 7; // <th> must be over the .vue-slider (z-index: 5) and .vue-slider-dot (z-index: 6)
}

:deep(.vue-slider-dot:hover) {
  z-index: 6; // hack to put slider tooltip hover the header
}

.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  width: 230px;
  min-width: 230px;
}

.name a {
  color: inherit;
}

.production {
  width: 70px;
  min-width: 70px;
  max-width: 70px;
}

.type {
  width: 160px;
  min-width: 160px;
}

.time-spent {
  width: 100%;
}

.day-off-cell {
  color: var(--text-alt);
  font-style: italic;
}

.timesheet-header {
  align-items: center;
  background: var(--background-panel-raised);
  border-radius: var(--radius-lg);
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin-bottom: var(--space-4);
  padding: var(--space-4);
}

.closure-banner {
  align-items: center;
  background: var(--closure-header);
  border-radius: var(--radius-lg);
  color: var(--text-strong);
  display: flex;
  font-weight: 600;
  gap: var(--space-2);
  margin-bottom: var(--space-4);
  padding: var(--space-3) var(--space-4);
}

.closure-icon {
  color: var(--closure-icon);
  flex-shrink: 0;
}

.closure-names {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.timesheet-panel {
  background: var(--background-panel-raised);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: var(--space-4);

  // the sticky shadow of the last head cell overflows the table by 11px and
  // brings a useless horizontal scrollbar
  .datatable-head th.time-spent::after {
    display: none;
  }

  // overflow: auto clips the rows and the sticky head to the corners
  .datatable-wrapper {
    border-radius: var(--radius-md);
    margin-bottom: 0;
  }

  .footer-info {
    margin: var(--space-3) 0 0;
  }
}

.timesheet-header,
.timesheet-panel {
  --text-strong: var(--text-panel);
}

// as tall as the day steps of the row
.today-button {
  height: 40px;
}

// the dark background of the date field
.dark .timesheet-header :deep(.dp--input) {
  background: $dark-grey-light;
}

.day-stepper {
  display: flex;

  .button,
  :deep(.dp--input) {
    position: relative;

    // the borders overlap: the focused one goes over its neighbors, the
    // hovered one over the focused one
    &:focus {
      z-index: 1;
    }

    &:hover {
      z-index: 2;
    }
  }

  .button {
    height: 40px;
  }

  .previous-day {
    border-bottom-right-radius: 0;
    border-top-right-radius: 0;
  }

  .day-field {
    margin: 0 -1px;

    :deep(.dp--input) {
      // the border of the buttons: in dark mode, the lighter one of the
      // picker made the field look taller than them
      --dp-border-color: var(--border);
      text-align: center;
    }
  }

  .next-day {
    border-bottom-left-radius: 0;
    border-top-left-radius: 0;
  }
}

// #app .dp--input rounds the field; the id outranks the scope
#app .day-stepper :deep(.dp--input) {
  border-radius: 0;
}

// the day total echoes the week one, a size up
.time-spent-total,
.week-time-spent-total {
  background: rgba(var(--skeleton-rgb), 0.25);
  border-radius: var(--radius-pill);
  color: var(--text-strong);
  font-variant-numeric: tabular-nums;
  font-weight: 600;
  padding: var(--space-1) var(--space-3);
  white-space: nowrap;
}

.time-spent-total {
  font-size: var(--font-size-lg);
}

// ButtonSimple marks an active button with a faint inner shadow only
.button.day-off-button.is-day-off {
  &,
  &:hover,
  &:focus {
    background: var(--day-off-background);
    border-color: var(--day-off-border);
    box-shadow: none;
    color: var(--day-off-text);
    font-weight: 600;
  }

  :deep(.icon) {
    color: var(--day-off-icon);
  }
}

// The hours read last fade out while the next ones are read, and keep their
// place: the pill changes its width once. A quick read keeps them as they are.
.hours {
  transition: opacity var(--duration-slow) ease-out;

  &.is-loading {
    opacity: 0;
    transition-delay: 0.15s;
  }
}

// No fade, but the delay stays: a quick read still keeps the hours
@media (prefers-reduced-motion: reduce) {
  .hours {
    transition-duration: 0s;
  }
}

@media screen and (max-width: 768px) {
  // the Day off button takes the place of the week total
  .day-off-info,
  .week-time-spent-total {
    display: none;
  }

  // ButtonSimple sets an icon against its text on a phone: the text goes alone
  .day-off-button :deep(.icon) {
    display: none;
  }

  // the page scrolls on a phone, not the list
  .timesheet-header {
    padding: var(--space-2);
  }

  .timesheet-panel {
    padding: var(--space-2);

    .datatable-wrapper {
      overflow: visible;
    }
  }
}

// (the query of the shared cards, landscape phones included)
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  // The global card rule styles td cells only: these rows open on th ones.
  .datatable--cards .datatable-body th {
    background: transparent !important;
    border: 0;
    left: auto !important;
    max-width: none;
    min-width: 0;
    position: static;
    width: auto;

    &::after {
      display: none;
    }
  }

  .datatable--cards .datatable-body th.card-head {
    display: block;
    flex: 1;
    order: -1;
    padding: var(--space-3) 0 var(--space-4);
  }

  .datatable--cards .datatable-body th[data-label] {
    align-items: center;
    display: flex;
    justify-content: space-between;
    padding: var(--space-1) 0;

    &::before {
      color: var(--text-alt);
      content: attr(data-label);
      font-size: var(--font-size-2xs);
      font-weight: 400;
      letter-spacing: 1px;
      text-transform: uppercase;
    }
  }

  // The production avatar opens the card head, left of the thumbnail: the
  // card wraps as a row, every other line takes the full width.
  // the global card rule also names :hover and :last-child, which a bare
  // row selector loses against: the tapped and the last card stacked again
  .datatable--cards .datatable-row,
  .datatable--cards .datatable-row:last-child,
  .datatable--cards .datatable-row:hover {
    align-items: center;
    flex-direction: row;
    flex-wrap: wrap;
  }

  .datatable--cards .datatable-body td[data-label],
  .datatable--cards .datatable-body th[data-label] {
    flex: 1 0 100%;
  }

  .datatable--cards .datatable-body th.production {
    display: block;
    flex: none;
    order: -2;
    padding-right: var(--space-3);

    &::before {
      display: none;
    }
  }

  .datatable--cards .datatable-type-header {
    display: block;

    th {
      display: block;
      padding: var(--space-4) 0 var(--space-2);
    }
  }

  // Time logging stays possible on a phone: the label faces the field, the
  // slider takes the line below.
  .datatable--cards .datatable-body td.time-spent {
    flex-wrap: wrap;
    row-gap: var(--space-2);

    &::before {
      flex: 1 1 auto;
      text-align: left;
    }

    > :deep(.flexrow) {
      display: contents;
    }

    // no hover on a phone: the field shows its border at once
    // flexrow-item gives it a 1em right margin: flush with the card instead
    :deep(input.value) {
      border-color: var(--border);
      margin-right: 0;
      order: 1;
      // the value ends where the other card values end
      text-align: right;
    }

    // a flex basis too wide for the first line sends the slider to the
    // second one
    // the marks hang under the rail, out of the flow: the bottom padding
    // keeps them inside the card
    :deep(.slider-item) {
      flex: 1 0 100%;
      order: 2;
      // the slider pads itself for its dot: no side padding on top of it
      padding: 0 0 var(--space-5);
    }

    // the slider is 400px wide inline on desktop
    :deep(.slider) {
      width: 100% !important;
    }

    // the slider and the field are enough on a phone
    :deep(.button) {
      display: none;
    }
  }
}
</style>
