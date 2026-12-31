<template>
  <div
    class="columns fixed-page"
    :class="{ 'is-productivity': isActiveTab('productivity') }"
  >
    <div class="column main-column">
      <div class="todos page task-page">
        <route-section-tabs
          class="section-tabs mt05"
          :active-tab="currentSection"
          :route="$route"
          :tabs="todoTabs"
        />

        <div
          class="todos-filters"
          :class="{
            'is-attached':
              isActiveTab('timesheets') ||
              isActiveTab('calendar') ||
              isActiveTab('productivity'),
            collapsed: isTabletWidth && areFiltersFolded
          }"
          v-show="!isActiveTab('daysoff')"
        >
          <div class="flexrow">
            <div
              class="field flexrow-item search-field-column"
              v-show="!isActiveTab('productivity')"
            >
              <label class="label">{{ $t('main.search_query') }}</label>
              <search-field
                ref="todos-search-field"
                class="search-field"
                :can-save="true"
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
                $t(areFiltersFolded ? 'main.more_filters' : 'main.less_filters')
              "
              @click="areFiltersFolded = !areFiltersFolded"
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
              ref="todo-search-query-list"
              :queries="todoSearchQueries"
              type="todo"
            />
          </div>
        </div>

        <todos-list
          :editable="false"
          ref="todo-list"
          class="todos-panel"
          :empty-text="$t('people.no_task_assigned')"
          :is-loading="isTodosLoading"
          :is-error="isTodosLoadingError"
          :tasks="notPendingTasks"
          @scroll="setTodoListScrollPosition"
          v-if="isActiveTab('todos')"
        />

        <todos-list
          :editable="false"
          class="todos-panel"
          :empty-text="$t('people.no_task_pending')"
          :with-illustration="false"
          :is-loading="isTodosLoading"
          :is-error="isTodosLoadingError"
          :tasks="pendingTasks"
          @scroll="setTodoListScrollPosition"
          v-if="isActiveTab('pending')"
        />

        <todos-list
          :editable="false"
          ref="done-list"
          class="done-list todos-panel"
          done
          :empty-text="$t('people.no_task_done')"
          :with-illustration="false"
          :is-loading="loading.doneTasks || isTodosLoading"
          :is-error="isTodosLoadingError"
          :tasks="sortedDoneTasks"
          v-if="isActiveTab('done')"
        />

        <div class="todos-panel board-panel" v-if="isActiveTab('board')">
          <kanban-board
            :is-loading="isTodosLoading"
            :is-error="isTodosLoadingError"
            :production="selectedProduction"
            :statuses="boardStatuses"
            :tasks="boardTasks"
            :user="user"
          />
        </div>

        <div class="calendar-panel" v-if="isActiveTab('calendar')">
          <user-calendar
            :days-off="daysOff"
            :is-loading="isTodosLoading"
            :tasks="sortedTasks"
            :time-spents="calendarTimeSpents"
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
          v-if="isActiveTab('productivity')"
        />

        <timesheet-list
          ref="timesheet-list"
          :initial-date="selectedDate"
          :person-id="user.id"
          :tasks="loggableTodos"
          :done-tasks="loggableDoneTasks"
          :is-loading="isTimeSpentsLoading || isTodosLoading"
          :is-error="isTodosLoadingError || isTimeSpentsLoadingError"
          :days-off="daysOff"
          v-model:day-off-error="dayOffError"
          v-model:is-day-off-saving="isDayOffSaving"
          :time-spent-map="timeSpentMap"
          :time-spent-total="timeSpentTotal"
          :hide-done="loggableDoneTasks.length === 0"
          :hide-day-off="false"
          @date-changed="onDateChanged"
          @time-spent-change="onTimeSpentChange"
          @set-day-off="onSetDayOff"
          @unset-day-off="onUnsetDayOff"
          v-if="isActiveTab('timesheets')"
        />

        <day-off-list
          ref="day-off-list"
          :days-off="daysOff"
          v-model:day-off-error="dayOffError"
          v-model:is-day-off-saving="isDayOffSaving"
          :is-error="isDaysOffLoadingError"
          @set-day-off="onSetDayOff"
          @unset-day-off="onUnsetDayOff"
          v-if="isActiveTab('daysoff')"
        />
      </div>
    </div>

    <div class="column side-column" v-if="nbSelectedTasks > 0">
      <side-panel-close @click="store.dispatch('clearSelectedTasks')" />
      <task-info :task="selectedTasks.values().next().value" with-actions />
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
        :person="user"
        :shots="productivityQuotaShots"
        v-bind="productivityPeriodParams"
        v-if="isQuotasMetric"
      />
      <people-timesheet-info
        :with-person="false"
        :close-route="productivityCloseRoute"
        :day-offs="productivityDaysOff"
        :is-loading="isProductivityInfoLoading"
        :is-loading-error="isProductivityInfoLoadingError"
        :level="productivityLevel"
        :person="user"
        :tasks="productivityTasks"
        v-bind="productivityPeriodParams"
        v-else
      />
    </div>
  </div>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import moment from 'moment-timezone'
import {
  computed,
  defineAsyncComponent,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useBoardStatuses } from '@/composables/board'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useProductivity } from '@/composables/productivity'
import { useTaskFilters } from '@/composables/taskFilters'
import { useIntroTour } from '@/composables/tours/intro'
import { logRequestFailure } from '@/lib/errors'
import func from '@/lib/func'
import preferences from '@/lib/preferences'

import DayOffList from '@/components/lists/DayOffList.vue'
import KanbanBoard from '@/components/lists/KanbanBoard.vue'
import TimesheetList from '@/components/lists/TimesheetList.vue'
import TodosList from '@/components/lists/TodosList.vue'
import PeopleQuotaInfo from '@/components/sides/PeopleQuotaInfo.vue'
import PeopleTimesheetInfo from '@/components/sides/PeopleTimesheetInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import ProductivityChart from '@/components/widgets/ProductivityChart.vue'
import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'
import UserCalendar from '@/components/widgets/UserCalendar.vue'

// The task panel weighs more than the rest of the page: it loads once the
// list is shown.
const loadTaskInfo = () => import('@/components/sides/TaskInfo.vue')
const TaskInfo = defineAsyncComponent(loadTaskInfo)

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
// phones and tablets fold the filters behind a funnel
const { isPhoneWidth, isTabletWidth } = usePhoneLayout()
const socket = getCurrentInstance().appContext.config.globalProperties.$socket

// Props
// --------------------------------------------------------------------------
const props = defineProps({
  // ponytail: the productivity tab stays hidden until studios ask for it,
  // its code is kept to bring it back by flipping this default
  withProductivity: { type: Boolean, default: false }
})

// State
// --------------------------------------------------------------------------
const SECTION_STORAGE_KEY = 'todos:section'
const currentSection = ref('todos')
const daysOff = ref([])
const isDaysOffLoadingError = ref(false)
const dayOffError = ref(false)
const isDayOffSaving = ref(false)
const areFiltersFolded = ref(true)
const productionId = ref(undefined)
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
  storageKey: 'todos:filters',
  productionId,
  tasks: computed(() =>
    store.getters.displayedTodos.concat(store.getters.displayedDoneTasks)
  )
})
const calendarTimeSpents = ref([])
const failedTimeSpentDate = ref(null)
const selectedDate = ref(moment().format('YYYY-MM-DD'))
const loading = reactive({
  doneTasks: false
})

const searchFieldRef = useTemplateRef('todos-search-field')
const searchQueryListRef = useTemplateRef('todo-search-query-list')
const todoListRef = useTemplateRef('todo-list')
const doneListRef = useTemplateRef('done-list')
const timesheetListRef = useTemplateRef('timesheet-list')
const dayOffListRef = useTemplateRef('day-off-list')

// Computed
// --------------------------------------------------------------------------
const displayedDoneTasks = computed(() => store.getters.displayedDoneTasks)
const displayedTodos = computed(() => store.getters.displayedTodos)
const isTodosLoading = computed(() => store.getters.isTodosLoading)
const isTodosLoadingError = computed(() => store.getters.isTodosLoadingError)
const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
const openProductions = computed(() => store.getters.openProductions)
const productionMap = computed(() => store.getters.productionMap)
const selectedTasks = computed(() => store.getters.selectedTasks)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const timeSpentDate = computed(() => store.getters.timeSpentDate)
const timeSpentMap = computed(() => store.getters.timeSpentMap)
const timeSpentTotal = computed(() => store.getters.timeSpentTotal)
const todoSearchQueries = computed(() => store.getters.todoSearchQueries)
const user = computed(() => store.getters.user)

const sortedTasks = computed(() => filterAndSortTasks(displayedTodos.value))

const sortedDoneTasks = computed(() =>
  filterAndSortTasks(displayedDoneTasks.value)
)

const pendingTasks = computed(() => sortedTasks.value.filter(isPending))

const notPendingTasks = computed(() =>
  sortedTasks.value.filter(task => !isPending(task))
)

const boardTasks = computed(() =>
  sortedTasks.value.concat(sortedDoneTasks.value)
)

const productionList = computed(() => [
  { name: t('main.all') },
  ...openProductions.value
])

const selectedProduction = computed(() =>
  productionMap.value.get(productionId.value)
)

const { boardStatuses, getBoardStatusesByProduction } = useBoardStatuses(
  openProductions,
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
  productivityYear
} = useProductivity({
  personId: computed(() => user.value.id),
  productionId,
  taskTypeId,
  openProductions,
  isActive: computed(() => currentSection.value === 'productivity'),
  sideColumn: useTemplateRef('productivity-side-column'),
  loadTimeSpents: range => store.dispatch('loadUserTimeSpentsByPeriod', range)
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
    props.withProductivity
      ? {
          label: t('main.productivity'),
          name: 'productivity'
        }
      : undefined,
    isPhoneWidth.value
      ? undefined
      : {
          label: `${t('tasks.pending')} (${pendingTasks.value.length})`,
          name: 'pending'
        },
    isPhoneWidth.value
      ? undefined
      : {
          label: `${t('tasks.validated')} (${
            loading.doneTasks ? '…' : sortedDoneTasks.value.length
          })`,
          name: 'done'
        },
    {
      label: t('timesheets.timelog_title'),
      name: 'timesheets'
    },
    {
      label: t('days_off.title'),
      name: 'daysoff'
    }
  ].filter(Boolean)
})

const loggableTodos = computed(() => sortedTasks.value.filter(isLoggable))

const loggableDoneTasks = computed(() =>
  sortedDoneTasks.value.filter(isLoggable)
)

// The store holds the time spents of the day read last, which can be a day
// left since or the day of an earlier visit
const isTimeSpentsLoading = computed(
  () => timeSpentDate.value !== selectedDate.value
)

const isTimeSpentsLoadingError = computed(
  () =>
    isTimeSpentsLoading.value &&
    failedTimeSpentDate.value === selectedDate.value
)

// Functions
// --------------------------------------------------------------------------
const isActiveTab = tab => currentSection.value === tab

const isPending = task =>
  taskStatusMap.value.get(task.task_status_id)?.is_feedback_request

const isLoggable = task =>
  taskTypeMap.value.get(task.task_type_id)?.allow_timelog

const loadData = async (forced = false) => {
  loading.doneTasks = true
  await store.dispatch('loadTodos', { date: selectedDate.value, forced })
  // tasks kept from an earlier visit come without a read of the day
  if (isTimeSpentsLoading.value) {
    loadTimeSpents()
  }
  store
    .dispatch('loadDoneTasks')
    .catch(console.error)
    .finally(() => {
      loading.doneTasks = false
    })
  nextTick(() => {
    todoListRef.value?.setScrollPosition(store.getters.todoListScrollPosition)
  })
  resizeHeaders()

  isDaysOffLoadingError.value = false
  // A failed days off load must not skip the URL search applied on mount.
  daysOff.value = await store
    .dispatch('loadAggregatedPersonDaysOff', { personId: user.value.id })
    .catch(err => {
      console.error(err)
      isDaysOffLoadingError.value = true
      return []
    })
}

const loadTimeSpents = async () => {
  const date = selectedDate.value
  if (failedTimeSpentDate.value === date) {
    failedTimeSpentDate.value = null
  }
  try {
    await store.dispatch('loadUserTimeSpents', { date })
  } catch (err) {
    // a failed read for a day left since says nothing of the day shown
    if (selectedDate.value === date) {
      failedTimeSpentDate.value = date
    }
    logRequestFailure(err)
  }
}

const resizeHeaders = () => {
  nextTick(() => {
    todoListRef.value?.resizeHeaders()
    doneListRef.value?.resizeHeaders()
  })
}

const isAvailableSection = section => {
  const availableSections = [
    'board',
    'calendar',
    'daysoff',
    'done',
    'pending',
    'timesheets'
  ]
  if (props.withProductivity) availableSections.push('productivity')
  const isHiddenOnPhone =
    isPhoneWidth.value && ['pending', 'done'].includes(section)
  return availableSections.includes(section) && !isHiddenOnPhone
}

const updateActiveTab = () => {
  const urlSection = route.query.section
  const storedSection = preferences.getPreference(SECTION_STORAGE_KEY)
  const restoredSection =
    !urlSection && isAvailableSection(storedSection) ? storedSection : null
  const section = urlSection || restoredSection
  currentSection.value = isAvailableSection(section) ? section : 'todos'
  if (urlSection) {
    preferences.setPreference(SECTION_STORAGE_KEY, currentSection.value)
  }

  const day = route.query.day
  if (
    day &&
    day !== selectedDate.value &&
    moment(day, 'YYYY-MM-DD', true).isValid()
  ) {
    selectedDate.value = day
    loadTimeSpents()
  }

  const currentProduction = openProductions.value.find(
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
        section: currentSection.value
      }
    })
  }
}

const setSearchFromUrl = () => {
  const searchQuery = searchFieldRef.value?.getValue()
  const searchFromUrl = route.query.search
  if (!searchQuery && searchFromUrl) {
    searchFieldRef.value?.setValue(searchFromUrl)
  }
}

const setSearchInUrl = () => {
  router.push({
    query: {
      ...route.query,
      search: searchFieldRef.value?.getValue() || undefined
    }
  })
}

const onSearchChange = () => {
  setSearchInUrl()
  if (searchFieldRef.value) {
    store.dispatch('setTodosSearch', searchFieldRef.value.getValue())
  }
}

// Folded on a phone, the filters hide the list that holds the modal.
const saveSearchQuery = searchQuery => {
  areFiltersFolded.value = false
  searchQueryListRef.value?.addSearch(searchQuery)
}

const setTodoListScrollPosition = position =>
  store.dispatch('setTodoListScrollPosition', position)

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

const onCalendarTimeClicked = date => {
  router.push({
    query: { ...route.query, section: 'timesheets', day: date }
  })
}

const onCalendarDatesChanged = async ({ start, end }) => {
  try {
    calendarTimeSpents.value = await store.dispatch(
      'loadUserTimeSpentsByPeriod',
      { startDate: start, endDate: end }
    )
  } catch (err) {
    console.error(err)
    calendarTimeSpents.value = []
  }
}

const onSetDayOff = async dayOff => {
  dayOffError.value = false
  isDayOffSaving.value = true
  try {
    await store.dispatch('setDayOff', { ...dayOff, personId: user.value.id })
    timesheetListRef.value?.closeSetDayOffModal()
    dayOffListRef.value?.closeSetDayOffModal()
  } catch (error) {
    dayOffError.value = error.body?.message || true
  }
  isDayOffSaving.value = false
  await loadData(true)
}

const onUnsetDayOff = async dayOff => {
  dayOffError.value = false
  try {
    await store.dispatch('unsetDayOff', dayOff)
    timesheetListRef.value?.closeUnsetDayOffModal()
    dayOffListRef.value?.closeUnsetDayOffModal()
  } catch (error) {
    dayOffError.value = error.body?.message || true
  }
  await loadData(true)
}

const onTimeSpentChange = timeSpentInfo => {
  store
    .dispatch('setTimeSpent', {
      ...timeSpentInfo,
      personId: user.value.id,
      date: selectedDate.value
    })
    .catch(console.error)
}

// Zou sends one event per assigned task: a bulk assignation reloads the tasks
// once. The production of a new assignation joins the open ones through the
// project:update Zou sends once it adds the user to the team.
const reloadAfterAssignations = func.debounce(() => loadData(true), 500)

const onAssignation = eventData => {
  if (user.value.id === eventData.person_id) reloadAfterAssignations()
}

// Watchers
// --------------------------------------------------------------------------
// phones get neither the pending nor the validated tab
watch(isPhoneWidth, () => updateActiveTab())

watch(productionId, () => {
  saveFilters()
  router.push({
    query: {
      ...route.query,
      productionId: productionId.value,
      section: currentSection.value
    }
  })
})

watch(() => [route.query.section, route.query.day], updateActiveTab)

watch(
  () => route.query.search,
  search => {
    searchFieldRef.value?.setValue(search)
    onSearchChange()
  }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(async () => {
  socket.on('task:assign', onAssignation)
  socket.on('task:unassign', onAssignation)
  if (!route.query.productionId && storedFilters.productionId) {
    await router.replace({
      query: { ...route.query, productionId: storedFilters.productionId }
    })
  }
  // a later navigation built on the old query would drop the restored tab
  await updateActiveTab()
  await nextTick()
  await loadData()
  setSearchFromUrl()
  onSearchChange()
  // Ready for the first task click, and still there if a deploy removes the
  // chunks while the page stays open. Not offline: Chromium keeps a failed
  // import failed until the page reloads.
  if (navigator.onLine) {
    loadTaskInfo().catch(() => {})
  }
})

onBeforeUnmount(() => {
  socket.off('task:assign', onAssignation)
  socket.off('task:unassign', onAssignation)
  reloadAfterAssignations.cancel()
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${t('tasks.my_tasks')} - Kitsu`) })
useIntroTour('todos')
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
</style>
