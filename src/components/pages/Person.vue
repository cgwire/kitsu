<template>
  <div
    class="columns fixed-page"
    :class="{ 'is-productivity': isActiveTab('productivity') }"
  >
    <div class="column main-column">
      <div class="person page task-page" v-if="person">
        <div class="flexrow page-header">
          <div class="flexrow-item">
            <people-avatar :person="person" :size="80" />
          </div>
          <div class="flexrow-item entity-title">
            {{ person.name }}
          </div>
        </div>

        <template v-if="!person.is_bot && isCurrentUserAllowed">
          <route-section-tabs
            class="section-tabs mt1"
            :active-tab="activeTab"
            :route="$route"
            :tabs="todoTabs"
          />

          <div
            class="todos-filters"
            :class="{
              'is-attached':
                isTimelogShown ||
                isActiveTab('calendar') ||
                isActiveTab('productivity'),
              collapsed:
                isTabletWidth &&
                areFiltersFolded &&
                !isActiveTab('productivity')
            }"
          >
            <div class="flexrow">
              <div
                class="field flexrow-item search-field-column"
                v-show="!isActiveTab('productivity')"
              >
                <label class="label">{{ $t('main.search_query') }}</label>
                <search-field
                  ref="person-tasks-search-field"
                  class="search-field"
                  can-save
                  :focus-options="{ preventScroll: true }"
                  @change="onSearchChange"
                  @save="saveSearchQuery"
                />
              </div>

              <button-simple
                class="flexrow-item filters-toggle"
                icon="funnel"
                :aria-expanded="`${!areFiltersFolded}`"
                :is-on="!areFiltersFolded"
                :title="
                  $t(
                    areFiltersFolded ? 'main.more_filters' : 'main.less_filters'
                  )
                "
                @click="areFiltersFolded = !areFiltersFolded"
                v-if="!isActiveTab('productivity')"
              />

              <combobox-production
                class="flexrow-item production-field collapsible"
                :label="$t('main.production')"
                :production-list="productionList"
                v-model="productionId"
              />

              <combobox-task-type
                class="flexrow-item task-type-field collapsible"
                :label="$t('tasks.fields.task_type')"
                :task-type-list="taskTypeList"
                v-model="taskTypeId"
              />

              <combobox-styled
                class="flexrow-item collapsible"
                :label="$t('tasks.fields.due_date')"
                :options="filterOptions"
                locale-key-prefix="tasks."
                v-model="currentFilter"
                v-show="!isActiveTab('productivity')"
              />

              <span class="filler"></span>

              <button-simple
                class="flexrow-item today-button collapsible"
                icon="clock"
                :text="$t('schedule.today')"
                @click="scrollScheduleToToday"
                v-if="isActiveTab('schedule') && scheduleItems.length > 0"
              />
              <combobox-number
                class="flexrow-item zoom-level collapsible"
                :label="$t('schedule.zoom_level')"
                :options="zoomOptions"
                v-model="zoomLevel"
                v-if="isActiveTab('schedule')"
              />

              <combobox-styled
                class="flexrow-item collapsible"
                open-left
                :label="$t('main.sorted_by')"
                :options="sortOptions"
                locale-key-prefix="tasks.fields."
                v-model="currentSort"
                v-show="!isActiveTab('productivity')"
              />
            </div>
            <div
              class="query-list collapsible"
              v-show="!isActiveTab('productivity')"
            >
              <search-query-list
                ref="person-search-query-list"
                :queries="personTaskSearchQueries"
                type="person"
              />
            </div>
          </div>

          <todos-list
            ref="task-list"
            class="todos-panel"
            :empty-text="$t('people.no_task_assigned')"
            :is-loading="isTasksLoading"
            :is-error="isTasksLoadingError"
            :tasks="sortedTasks"
            @scroll="setPersonTasksScrollPosition"
            v-if="isActiveTab('todos')"
          />

          <todos-list
            ref="done-list"
            class="done-list todos-panel"
            done
            :empty-text="$t('people.no_task_assigned')"
            :is-loading="isDoneTasksLoading"
            :is-error="isDoneTasksLoadingError"
            :tasks="sortedDoneTasks"
            v-else-if="isActiveTab('done')"
          />

          <div class="todos-panel board-panel" v-else-if="isActiveTab('board')">
            <kanban-board
              :is-loading="isTasksLoading"
              :is-error="isAllTasksLoadingError"
              :production="selectedProduction"
              :statuses="boardStatuses"
              :tasks="sortedAllTasks"
              :user="user"
            />
          </div>

          <div class="calendar-panel" v-else-if="isActiveTab('calendar')">
            <user-calendar
              :is-error="isAllTasksLoadingError"
              :is-loading="isTasksLoading"
              :days-off="daysOff"
              :tasks="sortedAllTasks"
              :time-spents="calendarTimeSpents"
              :with-day-links="canSeeTimelog"
              @dates-changed="onCalendarDatesChanged"
              @time-clicked="onCalendarTimeClicked"
            />
          </div>

          <productivity-chart
            class="productivity-panel"
            :count-mode="productivityCountMode"
            :is-error="isProductivityLoadingError"
            :is-loading="isProductivityLoading"
            :is-paper="isPaper"
            :level="productivityLevel"
            :metric="productivityMetric"
            :month="productivityMonth"
            :production-id="productionId"
            :quota-mode="productivityQuotaMode"
            :quotas="productivityQuotas"
            :selected-index="productivityPeriod"
            :task-type-id="taskTypeId"
            :time-spents="productivityTimeSpents"
            :year="productivityYear"
            @column-selected="onProductivityColumnSelected"
            @count-mode-changed="onProductivityCountModeChanged"
            @level-changed="onProductivityLevelChanged"
            @metric-changed="onProductivityMetricChanged"
            @period-changed="onProductivityPeriodChanged"
            @quota-mode-changed="onProductivityQuotaModeChanged"
            v-else-if="isActiveTab('productivity')"
          />

          <timesheet-list
            ref="timesheet-list"
            :initial-date="selectedDate"
            :person-id="person?.id"
            :tasks="loggablePersonTasks"
            :done-tasks="loggableDoneTasks"
            :is-loading="isTasksLoading || isTimeSpentsLoading"
            :is-error="isAllTasksLoadingError || isTimeSpentsLoadingError"
            :days-off="daysOff"
            v-model:day-off-error="dayOffError"
            v-model:is-day-off-saving="isDayOffSaving"
            :time-spent-map="personTimeSpentMap"
            :time-spent-total="personTimeSpentTotal"
            :hide-day-off="!(isCurrentUserAdmin || user.id === person.id)"
            @date-changed="onDateChanged"
            @time-spent-change="onTimeSpentChange"
            @set-day-off="onSetDayOff"
            @unset-day-off="onUnsetDayOff"
            v-else-if="isTimelogShown"
          />

          <div
            class="todos-panel schedule-panel"
            v-else-if="isActiveTab('schedule')"
          >
            <error-text
              class="has-text-centered"
              :text="$t('main.loading_error')"
              v-if="isAllTasksLoadingError"
            />
            <error-text
              class="has-text-centered"
              :text="scheduleSaveErrorText"
              v-if="scheduleSaveErrorText"
            />
            <schedule
              ref="schedule-widget"
              :days-off="daysOff"
              :start-date="scheduleStartDate"
              :end-date="scheduleEndDate"
              :hierarchy="scheduleItems"
              :zoom-level="zoomLevel"
              :is-loading="isTasksLoading"
              :is-estimation-linked="true"
              :with-milestones="false"
              @item-changed="saveTaskScheduleItem"
              @estimation-changed="event => saveTaskScheduleItem(event.item)"
              v-if="scheduleItems.length > 0"
            />
            <schedule-loading-skeleton v-else-if="isTasksLoading" />
            <empty-section
              :icon="CalendarIcon"
              :text="$t('main.empty_schedule')"
              v-else-if="!isAllTasksLoadingError"
            />
          </div>
        </template>
      </div>
    </div>

    <div class="column side-column" v-if="nbSelectedTasks === 1">
      <side-panel-close @click="store.dispatch('clearSelectedTasks')" />
      <task-info :task="selectedTasks.values().next().value" />
    </div>

    <div
      ref="productivity-side-column"
      class="column side-column productivity-side-column"
      v-if="isActiveTab('productivity') && productivityPeriod"
    >
      <people-quota-info
        :with-person="false"
        :close-route="productivityCloseRoute"
        :count-mode="productivityCountMode"
        :is-loading="isProductivityInfoLoading"
        :is-loading-error="isProductivityInfoLoadingError"
        :level="productivityLevel"
        :person="person"
        :shots="productivityQuotaShots"
        v-bind="productivityPeriodParams"
        v-if="isQuotasMetric"
      />
      <people-timesheet-info
        :with-person="false"
        :with-days-off="productivityWithDaysOff"
        :close-route="productivityCloseRoute"
        :day-offs="productivityDaysOff"
        :is-loading="isProductivityInfoLoading"
        :is-loading-error="isProductivityInfoLoadingError"
        :level="productivityLevel"
        :person="person"
        :tasks="productivityTasks"
        v-bind="productivityPeriodParams"
        v-else
      />
    </div>
  </div>
</template>

<script setup>
import { CalendarIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import moment from 'moment-timezone'
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  onUnmounted,
  reactive,
  ref,
  toRaw,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useBoardStatuses } from '@/composables/board'
import { useHelpPage } from '@/composables/helpPage'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useProductivity } from '@/composables/productivity'
import { getBarOrigin, useScheduleSave } from '@/composables/scheduleSave'
import { useTaskFilters } from '@/composables/taskFilters'
import { useIntroTour } from '@/composables/tours/intro'
import colors from '@/lib/colors'
import { logRequestFailure } from '@/lib/errors'
import preferences from '@/lib/preferences'
import { getZoomOptions } from '@/lib/productionSchedule'
import {
  addBusinessDays,
  getFirstStartDate,
  getLastEndDate,
  minutesToDays,
  parseDate
} from '@/lib/time'

import KanbanBoard from '@/components/lists/KanbanBoard.vue'
import TimesheetList from '@/components/lists/TimesheetList.vue'
import TodosList from '@/components/lists/TodosList.vue'
import Schedule from '@/components/schedule/Schedule.vue'
import PeopleQuotaInfo from '@/components/sides/PeopleQuotaInfo.vue'
import PeopleTimesheetInfo from '@/components/sides/PeopleTimesheetInfo.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxNumber from '@/components/widgets/ComboboxNumber.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import ProductivityChart from '@/components/widgets/ProductivityChart.vue'
import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import ScheduleLoadingSkeleton from '@/components/widgets/ScheduleLoadingSkeleton.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'
import UserCalendar from '@/components/widgets/UserCalendar.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
// phones and tablets fold the filters behind a funnel
const { isPhoneWidth, isTabletWidth } = usePhoneLayout()
const socket = getCurrentInstance().appContext.config.globalProperties.$socket
const { saveBar, scheduleSaveErrorText } = useScheduleSave(bar => bar.name)

// State
// --------------------------------------------------------------------------
const SECTION_STORAGE_KEY = 'person:section'
const activeTab = ref('todos')
const calendarTimeSpents = ref([])
const daysOff = ref([])
const dayOffError = ref(false)
const failedTimeSpentKey = ref(null)
const init = ref(false)
const isDayOffSaving = ref(false)
const isDoneTasksLoading = ref(false)
const isDoneTasksLoadingError = ref(false)
const isTasksLoading = ref(false)
const isTasksLoadingError = ref(false)
const person = ref(null)
const areFiltersFolded = ref(true)
const productionId = ref(undefined)
const selectedDate = ref(moment().format('YYYY-MM-DD'))
const zoomLevel = ref(2)

// The end of a load left since, for another person, an earlier load of the
// same one, or a page left, says nothing of the person shown.
let personLoad = 0
let isPageLeft = false
const shownLoad = ref(0)

const searchFieldRef = useTemplateRef('person-tasks-search-field')
const searchQueryListRef = useTemplateRef('person-search-query-list')
const taskListRef = useTemplateRef('task-list')
const doneListRef = useTemplateRef('done-list')
const timesheetListRef = useTemplateRef('timesheet-list')
const scheduleWidgetRef = useTemplateRef('schedule-widget')

// Computed
// --------------------------------------------------------------------------
const displayedPersonTasks = computed(() => store.getters.displayedPersonTasks)
const displayedPersonDoneTasks = computed(
  () => store.getters.displayedPersonDoneTasks
)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserManager = computed(() => store.getters.isCurrentUserManager)
const isCurrentUserSupervisor = computed(
  () => store.getters.isCurrentUserSupervisor
)
const isCurrentUserVendor = computed(() => store.getters.isCurrentUserVendor)
const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
const openProductions = computed(() => store.getters.openProductions)
const organisation = computed(() => store.getters.organisation)
const personMap = computed(() => store.getters.personMap)
const personTaskSearchQueries = computed(
  () => store.getters.personTaskSearchQueries
)
const personTimeSpentKey = computed(() => store.getters.personTimeSpentKey)
const personTimeSpentMap = computed(() => store.getters.personTimeSpentMap)
const personTimeSpentTotal = computed(() => store.getters.personTimeSpentTotal)
const productionMap = computed(() => store.getters.productionMap)
const selectedTasks = computed(() => store.getters.selectedTasks)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const user = computed(() => store.getters.user)

const {
  currentFilter,
  currentSort,
  filterAndSortTasks,
  filterOptions,
  saveFilters,
  sortOptions,
  storedFilters,
  taskTypeId,
  taskTypeList
} = useTaskFilters({
  storageKey: 'person:filters',
  productionId,
  tasks: computed(() =>
    displayedPersonTasks.value.concat(displayedPersonDoneTasks.value)
  ),
  defaultSort: 'entity_name'
})

const zoomOptions = computed(() => getZoomOptions(t, [1, 2, 3, 4]))

const isCurrentUserAllowed = computed(
  () =>
    user.value.id === person.value.id ||
    !(isCurrentUserClient.value || isCurrentUserVendor.value)
)

// the route param, not the person: the tabs are picked before the person
// loads
const canSeeTimelog = computed(
  () => isCurrentUserManager.value || user.value.id === route.params.person_id
)

const canSeeProductivity = computed(
  () =>
    isCurrentUserAdmin.value ||
    isCurrentUserManager.value ||
    isCurrentUserSupervisor.value ||
    user.value.id === route.params.person_id
)

const canReadDaysOff = computed(() =>
  store.getters.canReadDaysOff(route.params.person_id)
)

const isTimelogShown = computed(
  () => isActiveTab('timesheets') && canSeeTimelog.value
)

// The store holds the time spents of the person and day read last, which can
// be a day or a person left since
const shownTimeSpentKey = computed(
  () => `${person.value?.id}/${selectedDate.value}`
)

const isTimeSpentsLoading = computed(
  () => personTimeSpentKey.value !== shownTimeSpentKey.value
)

const isTimeSpentsLoadingError = computed(
  () =>
    isTimeSpentsLoading.value &&
    failedTimeSpentKey.value === shownTimeSpentKey.value
)

const sortedTasks = computed(() =>
  filterAndSortTasks(displayedPersonTasks.value)
)

const sortedDoneTasks = computed(() =>
  filterAndSortTasks(displayedPersonDoneTasks.value)
)

const sortedAllTasks = computed(() =>
  filterAndSortTasks(
    displayedPersonTasks.value.concat(displayedPersonDoneTasks.value)
  )
)

const isAllTasksLoadingError = computed(
  () => isTasksLoadingError.value || isDoneTasksLoadingError.value
)

const loggablePersonTasks = computed(() => sortedTasks.value.filter(isLoggable))

const loggableDoneTasks = computed(() =>
  sortedDoneTasks.value.filter(isLoggable)
)

const tasksStartDate = computed(() =>
  scheduleTasks.value.length ? getFirstStartDate(scheduleTasks.value) : moment()
)

const tasksEndDate = computed(() =>
  scheduleTasks.value.length
    ? getLastEndDate(scheduleTasks.value)
    : moment().add(15, 'days')
)

// The schedule shows three months around the tasks. Until the tasks load
// again or the filters or the search change, that range only grows. Days
// added at the end leave the bars in place, so the end follows the tasks; a
// new start shifts the timeline under them, and a dropped bar would seem to
// go back, so the start waits for a task to leave the range.
const scheduleRange = computed(previous => {
  const key = [
    shownLoad.value,
    productionId.value,
    taskTypeId.value,
    currentFilter.value,
    store.getters.personTasksSearchText
  ].join('/')
  const isEmpty = scheduleTasks.value.length === 0
  const range = {
    key,
    isEmpty,
    start: tasksStartDate.value.clone().add(-3, 'months'),
    end: tasksEndDate.value.clone().add(3, 'months')
  }
  if (isEmpty || previous?.key !== key || previous.isEmpty) return range
  const isStartIn = tasksStartDate.value.isSameOrAfter(previous.start)
  const isEndKept = range.end.isSameOrBefore(previous.end)
  if (isStartIn && isEndKept) return previous
  return {
    ...range,
    start: isStartIn ? previous.start : range.start,
    end: isEndKept ? previous.end : range.end
  }
})

// Copies for the widget, made once per range: a copy made in the template
// changed on each render of the page, and the widget laid its days out again.
const scheduleStartDate = computed(() => scheduleRange.value.start.clone())
const scheduleEndDate = computed(() => scheduleRange.value.end.clone())

// read raw: a drag changes the dates of the rows, and the range would
// slide the timeline under the mouse
const scheduleTasks = computed(() =>
  toRaw(scheduleItems.value).flatMap(item => item.children)
)

// a task reloads on each task:update event, and the bar a drag moves has to
// stay in the rows until the drop
const scheduleItems = computed(previous =>
  previous && scheduleWidgetRef.value?.isEditingDates
    ? previous
    : storeScheduleItems.value
)

// apart from scheduleItems: built there, after its read of the flag, the rows
// would be rebuilt at each release, a plain click included
const storeScheduleItems = computed(() => {
  const rootMap = new Map()
  sortedAllTasks.value.forEach(task => {
    if (!rootMap.get(task.project_id)) {
      const project = productionMap.value.get(task.project_id)
      rootMap.set(task.project_id, buildProjectScheduleItem(project))
    }
    const rootElement = rootMap.get(task.project_id)
    const taskItem = buildTaskScheduleItem(rootElement, task)
    if (taskItem) rootElement.children.push(taskItem)
  })

  const rootElements = Array.from(rootMap.values())
  rootElements.forEach(rootElement => {
    let rootStartDate = moment()
    let rootEndDate = moment().add(1, 'days')
    if (rootElement.children.length > 0) {
      rootStartDate = getFirstStartDate(rootElement.children)
      rootEndDate = getLastEndDate(rootElement.children)
    }
    const manDays = rootElement.children.reduce(
      (days, task) => days + (task.estimation || 0),
      0
    )
    Object.assign(rootElement, {
      startDate: rootStartDate,
      endDate: rootEndDate,
      man_days: manDays,
      daysOff: daysOff.value
    })
  })
  // reactive, so that a bar follows the mouse while the widget drags it
  return reactive(rootElements)
})

const productionList = computed(() => [
  { name: t('main.all') },
  ...userOpenProductions.value
])

const selectedProduction = computed(() =>
  productionMap.value.get(productionId.value)
)

const userOpenProductions = computed(() => {
  if (!person.value) {
    return []
  }
  return openProductions.value.filter(production =>
    production.team.includes(person.value.id)
  )
})

const { boardStatuses, getBoardStatusesByProduction } = useBoardStatuses(
  userOpenProductions,
  selectedProduction
)

const {
  isPaper,
  isProductivityInfoLoading,
  isProductivityInfoLoadingError,
  isProductivityLoading,
  isProductivityLoadingError,
  isQuotasMetric,
  onProductivityColumnSelected,
  onProductivityCountModeChanged,
  onProductivityLevelChanged,
  onProductivityMetricChanged,
  onProductivityPeriodChanged,
  onProductivityQuotaModeChanged,
  productivityCloseRoute,
  productivityCountMode,
  productivityDaysOff,
  productivityLevel,
  productivityMetric,
  productivityMonth,
  productivityPeriod,
  productivityPeriodParams,
  productivityQuotaMode,
  productivityQuotas,
  productivityQuotaShots,
  productivityTasks,
  productivityTimeSpents,
  productivityWithDaysOff,
  productivityYear
} = useProductivity({
  personId: computed(() => person.value?.id),
  productionId,
  taskTypeId,
  openProductions: userOpenProductions,
  isActive: computed(
    () =>
      init.value &&
      activeTab.value === 'productivity' &&
      !person.value?.is_bot &&
      isCurrentUserAllowed.value
  ),
  canReadDaysOff,
  sideColumn: useTemplateRef('productivity-side-column'),
  loadTimeSpents: ({ startDate, endDate }) =>
    store.dispatch('loadPersonTimeSpentsByPeriod', {
      personId: person.value.id,
      startDate,
      endDate
    })
})

const todoTabs = computed(() => {
  const hasAvailableBoard = openProductions.value.some(
    production => getBoardStatusesByProduction(production).length
  )
  return [
    {
      label: t('main.tasks'),
      name: 'todos'
    },
    hasAvailableBoard
      ? {
          label: t('board.title'),
          name: 'board'
        }
      : undefined,
    {
      label: t('tasks.calendar'),
      name: 'calendar'
    },
    canSeeProductivity.value
      ? {
          label: t('main.productivity'),
          name: 'productivity'
        }
      : undefined,
    {
      label: t('schedule.title'),
      name: 'schedule'
    },
    isPhoneWidth.value
      ? undefined
      : {
          label: `${t('tasks.validated')} (${
            isDoneTasksLoading.value
              ? '…'
              : displayedPersonDoneTasks.value.length
          })`,
          name: 'done'
        },
    canSeeTimelog.value
      ? {
          label: t('timesheets.timelog_title'),
          name: 'timesheets'
        }
      : undefined
  ].filter(Boolean)
})

// Functions
// --------------------------------------------------------------------------
const isActiveTab = tab => init.value && activeTab.value === tab

// The stored filters are shared by every person page. When the done tasks
// fail, the to-do tasks alone decide: a type kept for the done tasks would
// empty the to-do list.
const dropUnknownTaskType = () => {
  const areTasksLoaded =
    person.value &&
    !person.value.is_bot &&
    isCurrentUserAllowed.value &&
    !isTasksLoadingError.value
  if (
    areTasksLoaded &&
    !taskTypeList.value.some(({ id }) => id === taskTypeId.value)
  ) {
    taskTypeId.value = ''
  }
}

const isLoggable = task =>
  taskTypeMap.value.get(task.task_type_id)?.allow_timelog

const buildProjectScheduleItem = project => ({
  ...project,
  avatar: true,
  color: colors.fromString(project.name, true),
  priority: 1,
  expanded: true,
  loading: false,
  children: [],
  editable: false
})

const buildTaskScheduleItem = (parentElement, task) => {
  if (
    !task.start_date &&
    !task.real_start_date &&
    !task.due_date &&
    !task.end_date
  ) {
    return null
  }

  let startDate = moment()
  if (task.start_date) {
    startDate = parseDate(task.start_date)
  } else if (task.real_start_date) {
    startDate = parseDate(task.real_start_date)
  }

  const estimation = task.estimation
  let endDate
  if (task.due_date) {
    endDate = parseDate(task.due_date)
  } else if (task.end_date) {
    endDate = parseDate(task.end_date)
  } else if (task.estimation) {
    endDate = addBusinessDays(
      startDate,
      Math.ceil(minutesToDays(organisation.value, estimation)) - 1
    )
  }
  if (!endDate || endDate.isBefore(startDate)) {
    endDate = startDate.clone().add(1, 'days')
  }

  const taskType = taskTypeMap.value.get(task.task_type_id)
  if (!taskType) {
    return null
  }
  return {
    ...task,
    name: `${task.full_entity_name} / ${taskType.name}`,
    startDate,
    endDate,
    expanded: false,
    loading: false,
    man_days: estimation,
    editable: canEditTaskDates(taskType),
    unresizable: false,
    parentElement,
    color: taskType.color,
    children: []
  }
}

const canEditTaskDates = taskType => {
  const departments = user.value.departments || []
  return (
    isCurrentUserManager.value ||
    (isCurrentUserSupervisor.value &&
      (!departments.length || departments.includes(taskType.department_id)))
  )
}

const scrollScheduleToToday = () => {
  scheduleWidgetRef.value?.scrollToToday()
}

// A bar whose save Zou refuses goes back where the widget found it.
const saveTaskScheduleItem = async item => {
  const origin = getBarOrigin(item)
  if (item.estimation) {
    item.endDate = addBusinessDays(
      item.startDate,
      Math.ceil(minutesToDays(organisation.value, item.estimation)) - 1,
      item.parentElement.daysOff
    )
  }
  item.man_days = item.estimation || 0

  if (item.startDate && item.endDate) {
    await saveBar(
      item,
      () =>
        store.dispatch('updateTask', {
          taskId: item.id,
          data: {
            estimation: item.estimation,
            start_date: item.startDate.format('YYYY-MM-DD'),
            due_date: item.endDate.format('YYYY-MM-DD')
          }
        }),
      { origin, onPutBack: redrawBar }
    )
  }
}

// a bar put back, and the man-days of its row
const redrawBar = bar => {
  scheduleWidgetRef.value?.refreshItemPositions(bar.parentElement ?? bar)
  scheduleWidgetRef.value?.refreshManDays(bar.parentElement)
}

// A failed request is logged; a bug stays unhandled for Sentry, without
// stopping the load of the page.
const reportLoadFailure = error =>
  Promise.reject(error).catch(logRequestFailure)

// Ends on false for a load left since.
const loadPerson = async personId => {
  const load = ++personLoad
  const isLoadLeft = () => isPageLeft || load !== personLoad
  shownLoad.value = load
  person.value = personMap.value.get(personId)

  if (!person.value) {
    router.push({ name: 'not-found' })
    return false
  }

  if (person.value.is_bot || !isCurrentUserAllowed.value) return true

  isTasksLoading.value = true
  isDoneTasksLoading.value = true
  isTasksLoadingError.value = false
  isDoneTasksLoadingError.value = false

  const date = selectedDate.value
  const key = `${personId}/${date}`
  if (failedTimeSpentKey.value === key) {
    failedTimeSpentKey.value = null
  }
  try {
    const { timeSpentsError } = await store.dispatch('loadPersonTasks', {
      personId,
      date,
      withTimeSpents: canSeeTimelog.value
    })
    if (timeSpentsError) {
      reportLoadFailure(timeSpentsError)
    }
    if (isLoadLeft()) return false
    if (timeSpentsError && shownTimeSpentKey.value === key) {
      failedTimeSpentKey.value = key
    }
    setTimeout(() => {
      nextTick(() => {
        taskListRef.value?.setScrollPosition(
          store.getters.personTasksScrollPosition
        )
      })
      resizeHeaders()
    }, 0)

    isTasksLoading.value = false
  } catch (error) {
    const isLeft = isLoadLeft()
    if (!isLeft) {
      isTasksLoading.value = false
      isTasksLoadingError.value = true
    }
    reportLoadFailure(error)
    if (isLeft) return false
  }

  // The done tasks have their own list: they load when the tasks fail too.
  try {
    await store.dispatch('loadPersonDoneTasks', personId)
    if (isLoadLeft()) return false
    isDoneTasksLoading.value = false
  } catch (error) {
    const isLeft = isLoadLeft()
    if (!isLeft) {
      isDoneTasksLoadingError.value = true
      isDoneTasksLoading.value = false
    }
    reportLoadFailure(error)
    if (isLeft) return false
  }

  loadDaysOff()
  return true
}

const loadDaysOff = async () => {
  daysOff.value = canReadDaysOff.value
    ? await store
        .dispatch('loadAggregatedPersonDaysOff', { personId: person.value.id })
        .catch(() => [])
    : []
}

const loadTimeSpents = async () => {
  const personId = person.value.id
  const date = selectedDate.value
  const key = `${personId}/${date}`
  if (failedTimeSpentKey.value === key) {
    failedTimeSpentKey.value = null
  }
  try {
    await store.dispatch('loadPersonTimeSpents', { personId, date })
  } catch (err) {
    // a failed read for a day or person left since says nothing of the one
    // shown
    if (shownTimeSpentKey.value === key) {
      failedTimeSpentKey.value = key
    }
    logRequestFailure(err)
  }
}

const resizeHeaders = () => {
  nextTick(() => {
    taskListRef.value?.resizeHeaders()
    doneListRef.value?.resizeHeaders()
  })
}

const setSearchFromUrl = () => {
  const searchQuery = searchFieldRef.value?.getValue()
  const searchFromUrl = route.query.search
  if (!searchQuery && searchFromUrl) {
    searchFieldRef.value?.setValue(searchFromUrl)
  }
}

const setSearchInUrl = query => {
  router.push({
    query: {
      ...route.query,
      search: query || searchFieldRef.value?.getValue() || undefined
    }
  })
}

const onSearchChange = search => {
  const searchQuery = search || searchFieldRef.value?.getValue()
  setSearchInUrl(searchQuery)
  store.dispatch('setPersonTasksSearch', searchQuery)
}

// Folded on a phone, the filters hide the list that holds the modal.
const saveSearchQuery = searchQuery => {
  areFiltersFolded.value = false
  searchQueryListRef.value?.addSearch(searchQuery)
}

const setPersonTasksScrollPosition = position =>
  store.dispatch('setPersonTasksScrollPosition', position)

const isAvailableSection = section => {
  const availableSections = ['board', 'calendar', 'done', 'schedule']
  if (canSeeProductivity.value) availableSections.push('productivity')
  if (canSeeTimelog.value) availableSections.push('timesheets')
  const isHiddenOnPhone = isPhoneWidth.value && section === 'done'
  return availableSections.includes(section) && !isHiddenOnPhone
}

const updateActiveTab = () => {
  const urlSection = route.query.section
  const storedSection = preferences.getPreference(SECTION_STORAGE_KEY)
  const restoredSection =
    !urlSection && isAvailableSection(storedSection) ? storedSection : null
  const section = urlSection || restoredSection
  activeTab.value = isAvailableSection(section) ? section : 'todos'
  if (urlSection) {
    preferences.setPreference(SECTION_STORAGE_KEY, activeTab.value)
  }

  const day = route.query.day
  if (
    day &&
    day !== selectedDate.value &&
    moment(day, 'YYYY-MM-DD', true).isValid()
  ) {
    selectedDate.value = day
    // after a person change, loadPerson reads the day for the next person
    if (person.value?.id === route.params.person_id && canSeeTimelog.value) {
      loadTimeSpents()
    }
  }

  const currentProduction = userOpenProductions.value.find(
    ({ id }) => id === route.query.productionId
  )
  if (currentProduction) {
    productionId.value = currentProduction.id
  }
  store.dispatch('clearSelectedTasks')

  if (!currentProduction || restoredSection) {
    // A restored tab is not a navigation of the user: no history entry
    return router[restoredSection ? 'replace' : 'push']({
      query: {
        ...route.query,
        productionId: productionId.value,
        section: activeTab.value
      }
    })
  }
}

const onCalendarTimeClicked = date => {
  router.push({
    query: { ...route.query, section: 'timesheets', day: date }
  })
}

const onCalendarDatesChanged = async ({ start, end }) => {
  if (!person.value) {
    return
  }
  // Zou shows the time of someone else to the viewers of their productivity
  if (!canSeeProductivity.value) {
    calendarTimeSpents.value = []
    return
  }
  try {
    calendarTimeSpents.value = await store.dispatch(
      'loadPersonTimeSpentsByPeriod',
      {
        personId: person.value.id,
        startDate: start,
        endDate: end
      }
    )
  } catch (err) {
    console.error(err)
    calendarTimeSpents.value = []
  }
}

const onTimeSpentChange = timeSpentInfo => {
  store
    .dispatch('setTimeSpent', {
      ...timeSpentInfo,
      personId: person.value.id,
      date: selectedDate.value
    })
    .catch(console.error)
}

const onDateChanged = async date => {
  selectedDate.value = moment(date).format('YYYY-MM-DD')
  // keep the day shareable in the URL, without stacking history entries
  if (route.query.day !== selectedDate.value) {
    router.replace({
      query: { ...route.query, day: selectedDate.value }
    })
  }
  await loadTimeSpents()
}

const onSetDayOff = async dayOff => {
  dayOffError.value = false
  isDayOffSaving.value = true
  try {
    await store.dispatch('setDayOff', {
      ...dayOff,
      personId: person.value.id
    })
    timesheetListRef.value?.closeSetDayOffModal()
  } catch (error) {
    dayOffError.value = error.body?.message || true
  }
  isDayOffSaving.value = false
  await loadDaysOff()
}

const onUnsetDayOff = async dayOff => {
  dayOffError.value = false
  try {
    await store.dispatch('unsetDayOff', dayOff)
    timesheetListRef.value?.closeUnsetDayOffModal()
  } catch (error) {
    dayOffError.value = error.body?.message || true
  }
  await loadDaysOff()
}

// Listened to from the mount, before the page knows its person.
const onAssignation = eventData => {
  if (person.value?.id === eventData.person_id) {
    loadPerson(person.value.id).then(isShown => {
      if (isShown) dropUnknownTaskType()
    })
  }
}

// Watchers
// --------------------------------------------------------------------------
// phones do not get the done tab
watch(isPhoneWidth, () => updateActiveTab())

watch(
  () => route.params.person_id,
  personId => {
    updateActiveTab()
    if (person.value && person.value.id !== personId) {
      loadPerson(personId).then(isShown => {
        if (isShown) dropUnknownTaskType()
      })
    }
  }
)

watch(
  () => route.query.search,
  search => {
    searchFieldRef.value?.setValue(search)
    onSearchChange(search)
  }
)

watch(() => [route.query.section, route.query.day], updateActiveTab)

watch(activeTab, () => {
  nextTick(() => {
    scheduleWidgetRef.value?.scrollToDate(tasksStartDate.value)
  })
})

watch(productionId, () => {
  saveFilters()
  router.push({
    query: {
      ...route.query,
      productionId: productionId.value
    }
  })
})

watch(zoomLevel, () => {
  scheduleWidgetRef.value?.scrollToDate(tasksStartDate.value)
})

// Lifecycle
// --------------------------------------------------------------------------
onMounted(async () => {
  socket.on('task:assign', onAssignation)
  socket.on('task:unassign', onAssignation)

  productionId.value = route.query.productionId || undefined

  // a later navigation built on the old query would drop the restored tab
  await updateActiveTab()
  const isShown = await loadPerson(route.params.person_id)
  if (isPageLeft) return
  // the stored production only applies when the person works on it
  if (
    !productionId.value &&
    userOpenProductions.value.some(
      ({ id }) => id === storedFilters.productionId
    )
  ) {
    productionId.value = storedFilters.productionId
  }
  // A later load that answered first checked the task type before the
  // stored production came back: check it again.
  if (isShown || !(isTasksLoading.value || isDoneTasksLoading.value)) {
    dropUnknownTaskType()
  }
  setSearchFromUrl()
  onSearchChange()

  scheduleWidgetRef.value?.scrollToDate(tasksStartDate.value)

  init.value = true
})

onBeforeUnmount(() => {
  isPageLeft = true
  socket.off('task:assign', onAssignation)
  socket.off('task:unassign', onAssignation)
})

onUnmounted(() => {
  store.commit('LOAD_PERSON_TASKS_END', {
    tasks: [],
    userFilters: {},
    taskTypeMap: taskTypeMap.value
  })
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${person.value?.name || '...'} - Kitsu`) })
useHelpPage('guides/team-management/managing-teams/')
useIntroTour('person')
</script>

<style lang="scss" scoped>
@use '@/styles/task-panels.scss' as panels;

.columns {
  display: flex;
  flex-direction: row;
  padding: 0;
}

.column {
  padding: 0;
  overflow-y: auto;
}

@include panels.task-panels;

.page-header {
  margin-top: var(--space-2);
}

// the label and control metrics of the styled comboboxes of the row, whose
// box sits 1px under the label margin
.zoom-level {
  :deep(.label) {
    margin-bottom: calc(var(--space-2) + 1px);
    padding-top: 0;
  }

  :deep(.select),
  :deep(.select-input) {
    height: 40px;
  }
}

// at the foot of the row, as tall as the box of the zoom beside it
.today-button {
  align-self: flex-end;
  height: 40px;
}

// The schedule positions its grid absolutely: it takes the panel height
.schedule-panel {
  // the schedule hides the grid scrolling under its total and its month
  // names with the page background, which the panel replaces here
  --background: var(--background-panel-raised);

  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;

  :deep(.schedule-wrapper) {
    flex: 1;
    height: auto;
    min-height: 0;
  }
}

@media screen and (max-width: 768px) {
  .page-header {
    margin-top: 0;
  }

  // the page grows with its content there: a flexible height would be 0
  .schedule-panel {
    flex: none;
    height: 75vh;
  }
}
</style>
