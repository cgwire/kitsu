<template>
  <panel-layout
    class="main-schedule"
    :filters-shown="showMoreFilters"
    phone-fold
    tablet-fold
  >
    <template #filters>
      <div class="schedule-toolbar">
        <div class="toolbar-row phone-row">
          <div class="flexrow-item phone-lead start-date">
            <date-field
              :label="$t('main.start_date')"
              week-days-disabled
              v-model="selectedStartDate"
              @update:model-value="onUpdateSelectedStartDate"
            />
          </div>
          <div class="flexrow-item phone-lead">
            <date-field
              :label="$t('main.end_date')"
              week-days-disabled
              v-model="selectedEndDate"
              @update:model-value="onUpdateSelectedEndDate"
            />
          </div>
          <combobox-number
            class="flexrow-item zoom-level nowrap"
            :label="$t('schedule.zoom_level')"
            :options="zoomOptions"
            v-model="zoomLevel"
          />
          <div class="filler"></div>
          <button-simple
            class="flexrow-item"
            icon="clock"
            :text="$t('schedule.today')"
            @click="scrollScheduleToToday"
          />
          <div class="flexrow-item period-stepper">
            <button-simple
              class="previous-period"
              icon="left"
              :title="$t(periodTitleKeys.previous)"
              @click="scrollScheduleByPeriod(-1)"
            />
            <combobox
              class="period-unit"
              :aria-label="$t('schedule.period_unit')"
              :title="$t('schedule.period_unit')"
              locale-key-prefix="schedule."
              :options="periodUnitOptions"
              :with-margin="false"
              v-model="periodUnit"
            />
            <button-simple
              class="next-period"
              icon="right"
              :title="$t(periodTitleKeys.next)"
              @click="scrollScheduleByPeriod(1)"
            />
          </div>
          <button-simple
            class="flexrow-item add-closure"
            icon="plus"
            :text="$t('closures.add')"
            @click="openClosureModal({})"
            v-if="canEditClosures"
          />
          <filters-toggle
            class="flexrow-item"
            :count="activeFilterCount"
            :resettable="Boolean(activeFilterCount)"
            v-model="showMoreFilters"
            @reset="resetFilters"
          />
        </div>
        <div class="toolbar-row phone-row" v-show="showMoreFilters">
          <div class="flexrow-item">
            <label class="label">{{ $t('productions.title') }}</label>
            <combobox-options
              :aria-label="$t('productions.title')"
              :title="productionFilterTitle"
              :options="productionFilterOptions"
              :model-value="productionVisibilityMap"
              @change="onProductionVisibilityChanged"
            />
          </div>
          <div class="flexrow-item">
            <label class="label">{{ $t('task_types.title') }}</label>
            <combobox-options
              :aria-label="$t('task_types.title')"
              :title="taskTypeFilterTitle"
              :options="taskTypeFilterOptions"
              :model-value="taskTypeVisibilityMap"
              @change="onTaskTypeVisibilityChanged"
            />
          </div>
        </div>
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        :groups="mainScheduleSearchFilterGroups"
        :is-group-enabled="true"
        :queries="mainScheduleSearchQueries"
        type="mainSchedule"
        with-route-query
      />
      <schedule
        ref="schedule"
        :closures-editable="canEditClosures"
        :end-date="endDate"
        :hierarchy="filteredScheduleItems"
        :is-loading="false"
        :milestones="shownMilestones"
        :start-date="startDate"
        :zoom-level="zoomLevel"
        hide-man-days
        readonly
        @add-closure="date => openClosureModal({ date })"
        @edit-closure="openClosureModal"
        @root-element-expanded="expandProductionElement"
        v-if="!isScheduleEmpty"
      />
      <empty-section
        :hint="openProductions.length ? $t('main.no_results_hint') : ''"
        :icon="CalendarIcon"
        :text="
          openProductions.length
            ? $t('main.no_results')
            : $t('library.no_open_productions')
        "
        v-else
      />
      <edit-closure-modal
        :active="isClosureModalShown"
        :closure-to-edit="closureToEdit"
        deletable
        :is-delete-error="closureRequest.isDeleteError"
        :is-error="closureRequest.isError"
        :is-loading="closureRequest.isLoading"
        @cancel="isClosureModalShown = false"
        @confirm="confirmClosure"
        @delete="deleteClosure"
      />
    </template>
  </panel-layout>
</template>

<script setup>
// Imports
import { CalendarIcon } from '@lucide/vue'
import { useHead } from '@unhead/vue'
import moment from 'moment-timezone'
import { computed, onMounted, reactive, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useIntroTour } from '@/composables/tours/intro'
import colors from '@/lib/colors'
import { episodifyRoute, getProductionSchedulePath } from '@/lib/path'
import {
  formatHiddenIds,
  getFilterTitle,
  getVisibilityMap,
  getZoomOptions,
  ZOOM_WEEKS,
  parseHiddenIds,
  setVisibility
} from '@/lib/productionSchedule'
import { sortByName } from '@/lib/sorting'
import {
  getEndDateFromString,
  getFirstStartDate,
  getLastEndDate,
  getStartDateFromString,
  parseSimpleDate
} from '@/lib/time'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import EditClosureModal from '@/components/modals/EditClosureModal.vue'
import Schedule from '@/components/schedule/Schedule.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxNumber from '@/components/widgets/ComboboxNumber.vue'
import ComboboxOptions from '@/components/widgets/ComboboxOptions.vue'
import DateField from '@/components/widgets/DateField.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import FiltersToggle from '@/components/widgets/FiltersToggle.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'

// Constants
// --------------------------------------------------------------------------
// The entities Zou plans, in the order of the Task Types page tabs: a concept
// task type never gets a row.
const SCHEDULE_ENTITIES = [
  { entity: 'Asset', labelKey: 'assets.title' },
  { entity: 'Shot', labelKey: 'shots.title' },
  { entity: 'Sequence', labelKey: 'sequences.title' },
  { entity: 'Episode', labelKey: 'episodes.title' },
  { entity: 'Edit', labelKey: 'edits.title' }
]

// a whole title per unit: "next" agrees with it in other languages
const PERIOD_TITLE_KEYS = {
  days: { previous: 'schedule.previous_day', next: 'schedule.next_day' },
  weeks: { previous: 'schedule.previous_week', next: 'schedule.next_week' },
  months: { previous: 'schedule.previous_month', next: 'schedule.next_month' }
}

// Composables
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
const { isPhone } = usePhoneLayout()

// State
// --------------------------------------------------------------------------
// Each opening of the closure modal takes a number: a request only touches
// the opening it was sent from, not one opened since Cancel.
const closureRequest = reactive({
  isDeleteError: false,
  isError: false,
  isLoading: false,
  opening: 0
})
const closureToEdit = ref({})
const endDate = ref(moment().add(6, 'months'))
const hiddenProductionIds = ref([])
const hiddenTaskTypeIds = ref([])
const isClosureModalShown = ref(false)
const periodUnit = ref('weeks')
const milestones = ref([])
const scheduleItems = ref([])
const selectedEndDate = ref(null)
const selectedStartDate = ref(null)
const showMoreFilters = ref(false)
const startDate = ref(moment())
const zoomLevel = ref(ZOOM_WEEKS)

const scheduleRef = useTemplateRef('schedule')

// The route watcher sees the query of the next page too, before this one
// unmounts.
const pagePath = route.path

// Computed
// --------------------------------------------------------------------------
// Zou lets only an admin write the closures; a phone only reads the schedule
const canEditClosures = computed(
  () => store.getters.isCurrentUserAdmin && !isPhone.value
)
const mainScheduleSearchFilterGroups = computed(
  () => store.getters.mainScheduleSearchFilterGroups
)
const mainScheduleSearchQueries = computed(
  () => store.getters.mainScheduleSearchQueries
)
const openProductions = computed(() => store.getters.openProductions)
const archivedTaskTypes = computed(() => store.getters.archivedTaskTypes)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const taskTypes = computed(() => store.getters.taskTypes)

const productionFilterOptions = computed(() =>
  openProductions.value.map(production => ({
    label: production.name,
    value: production.id
  }))
)

const productionVisibilityMap = computed(() =>
  getVisibilityMap(productionFilterOptions.value, hiddenProductionIds.value)
)

const productionFilterTitle = computed(() =>
  getFilterTitle(
    filteredScheduleItems.value.length,
    productionFilterOptions.value.length,
    t('main.all')
  )
)

// Every task type a row can have, or the filter could not hide it: an
// archived one keeps its rows, and Zou sends all the task types with tasks
// for a production whose settings list none.
const taskTypeFilterOptions = computed(() => {
  const isEveryTaskTypeUsed = openProductions.value.some(
    production => !production.task_types?.length
  )
  const usedIds = new Set(
    openProductions.value.flatMap(production => production.task_types || [])
  )
  const toOptions = (list, labelKey) =>
    sortByName(
      list.filter(taskType => isEveryTaskTypeUsed || usedIds.has(taskType.id))
    ).map(taskType => ({
      label: taskType.name,
      value: taskType.id,
      group: t(labelKey)
    }))
  const isPlanned = taskType =>
    SCHEDULE_ENTITIES.some(({ entity }) => entity === taskType.for_entity)
  return [
    ...SCHEDULE_ENTITIES.flatMap(({ entity, labelKey }) =>
      toOptions(
        taskTypes.value.filter(taskType => taskType.for_entity === entity),
        labelKey
      )
    ),
    ...toOptions(archivedTaskTypes.value.filter(isPlanned), 'main.archived')
  ]
})

const taskTypeVisibilityMap = computed(() =>
  getVisibilityMap(taskTypeFilterOptions.value, hiddenTaskTypeIds.value)
)

const taskTypeFilterTitle = computed(() => {
  const nbOptions = taskTypeFilterOptions.value.length
  return getFilterTitle(
    nbOptions - hiddenTaskTypeIds.value.length,
    nbOptions,
    t('main.all')
  )
})

const activeFilterCount = computed(
  () =>
    [hiddenProductionIds.value, hiddenTaskTypeIds.value].filter(
      ids => ids.length
    ).length
)

const filteredScheduleItems = computed(() =>
  scheduleItems.value.filter(
    item => !hiddenProductionIds.value.includes(item.id)
  )
)

// (the rows are built on mount: before that, the page is not empty yet)
const isScheduleEmpty = computed(
  () =>
    !openProductions.value.length ||
    (scheduleItems.value.length > 0 && !filteredScheduleItems.value.length)
)

// prefixed with their production: the studio schedule mixes them all
const shownMilestones = computed(() => {
  const productionMap = new Map(
    filteredScheduleItems.value.map(item => [item.id, item])
  )
  return milestones.value
    .filter(milestone => productionMap.has(milestone.project_id))
    .map(milestone => ({
      ...milestone,
      name: `${productionMap.get(milestone.project_id).name}: ${milestone.name}`
    }))
})

// a day stays in the same column on the week zoom: its arrows would not move
const periodUnitOptions = computed(() =>
  [
    { label: 'step_day', value: 'days' },
    { label: 'step_week', value: 'weeks' },
    { label: 'step_month', value: 'months' }
  ].filter(option => zoomLevel.value > ZOOM_WEEKS || option.value !== 'days')
)

const periodTitleKeys = computed(() => PERIOD_TITLE_KEYS[periodUnit.value])

const zoomOptions = computed(() => getZoomOptions(t, [1, 2, 3, 4]))

// Functions
// --------------------------------------------------------------------------
const toScheduleItem = (item, extra) => {
  const start = getStartDateFromString(item.start_date)
  return {
    ...item,
    startDate: start,
    endDate: getEndDateFromString(start, item.end_date),
    expanded: false,
    loading: false,
    editable: true,
    children: [],
    ...extra
  }
}

const convertScheduleItems = items =>
  items.map(item =>
    toScheduleItem(item, {
      avatar: item.type === 'Project',
      color: item.color || colors.fromString(item.name, true),
      // Without an episode, the schedule of a TV show has no episode selector.
      route: episodifyRoute(
        getProductionSchedulePath(item.id),
        item.production_type === 'tvshow' ? 'all' : null
      )
    })
  )

const convertTaskTypeScheduleItems = items =>
  items
    .filter(item => taskTypeMap.value.get(item.task_type_id))
    .map(item => {
      const taskType = taskTypeMap.value.get(item.task_type_id)
      return toScheduleItem(item, {
        name: taskType.name,
        color: taskType.color
      })
    })

const getVisibleTaskTypeItems = items =>
  items.filter(item => !hiddenTaskTypeIds.value.includes(item.task_type_id))

// replace: one history entry per checkbox would take as many Back presses
const updateFilterQuery = () => {
  router.replace({
    query: {
      ...route.query,
      hiddenProductions:
        formatHiddenIds(hiddenProductionIds.value) ?? undefined,
      hiddenTypes: formatHiddenIds(hiddenTaskTypeIds.value) ?? undefined
    }
  })
}

const onProductionVisibilityChanged = ({ key, value }) => {
  hiddenProductionIds.value = setVisibility(
    hiddenProductionIds.value,
    key,
    value
  )
  updateFilterQuery()
}

// The rows of a production are loaded when it unfolds: the filter applies
// to the ones already loaded and to the next ones.
const filterLoadedTaskTypeRows = () => {
  scheduleItems.value.forEach(item => {
    if (item.allChildren) {
      item.children = getVisibleTaskTypeItems(item.allChildren)
    }
  })
}

const onTaskTypeVisibilityChanged = ({ key, value }) => {
  hiddenTaskTypeIds.value = setVisibility(hiddenTaskTypeIds.value, key, value)
  filterLoadedTaskTypeRows()
  updateFilterQuery()
}

// The route watcher shows again what the query no longer hides.
const resetFilters = () => {
  router.push({
    query: {
      ...route.query,
      hiddenProductions: undefined,
      hiddenTypes: undefined
    }
  })
}

const applyRouteQuery = () => {
  const zoom = parseInt(route.query.zoom)
  zoomLevel.value = Math.min(Math.max(isNaN(zoom) ? 2 : zoom, 1), 4)
  const knownIds = options => new Set(options.map(option => option.value))
  hiddenProductionIds.value = parseHiddenIds(
    route.query.hiddenProductions,
    knownIds(productionFilterOptions.value)
  )
  hiddenTaskTypeIds.value = parseHiddenIds(
    route.query.hiddenTypes,
    knownIds(taskTypeFilterOptions.value)
  )
  filterLoadedTaskTypeRows()
}

const expandProductionElement = async productionElement => {
  if (productionElement.expanded) {
    productionElement.expanded = false
    return
  }
  productionElement.loading = true
  productionElement.expanded = true
  try {
    const items = await store.dispatch('loadScheduleItems', productionElement)
    productionElement.allChildren = convertTaskTypeScheduleItems(items)
    productionElement.children = getVisibleTaskTypeItems(
      productionElement.allChildren
    )
  } catch (err) {
    console.error(err)
    productionElement.expanded = false
  }
  productionElement.loading = false
}

const onUpdateSelectedStartDate = date => {
  startDate.value = parseSimpleDate(date)
}

const onUpdateSelectedEndDate = date => {
  endDate.value = parseSimpleDate(date)
}

const loadMilestones = async () => {
  try {
    milestones.value = await store.dispatch('loadAllMilestones')
  } catch (err) {
    console.error(err)
  }
}

const openClosureModal = closure => {
  closureToEdit.value = closure
  Object.assign(closureRequest, {
    isDeleteError: false,
    isError: false,
    isLoading: false,
    opening: closureRequest.opening + 1
  })
  isClosureModalShown.value = true
}

const sendClosureRequest = async (request, errorFlag) => {
  const opening = closureRequest.opening
  const isSameOpening = () => opening === closureRequest.opening
  Object.assign(closureRequest, {
    isDeleteError: false,
    isError: false,
    isLoading: true
  })
  try {
    await request()
    if (isSameOpening()) isClosureModalShown.value = false
  } catch (err) {
    console.error(err)
    if (isSameOpening()) closureRequest[errorFlag] = true
  }
  if (isSameOpening()) closureRequest.isLoading = false
}

const confirmClosure = form => {
  const id = closureToEdit.value.id
  return sendClosureRequest(
    () =>
      id
        ? store.dispatch('editClosure', { ...form, id })
        : store.dispatch('newClosure', form),
    'isError'
  )
}

const deleteClosure = closure =>
  sendClosureRequest(
    () => store.dispatch('deleteClosure', closure),
    'isDeleteError'
  )

const scrollScheduleByPeriod = direction => {
  scheduleRef.value?.scrollByPeriod(direction, periodUnit.value)
}

const scrollScheduleToToday = () => {
  scheduleRef.value?.scrollToToday()
}

// Watchers
// --------------------------------------------------------------------------
watch(zoomLevel, zoom => {
  if (zoom === ZOOM_WEEKS && periodUnit.value === 'days')
    periodUnit.value = 'weeks'
  const query = { ...route.query, zoom: String(zoom) }
  if (JSON.stringify(query) !== JSON.stringify(route.query)) {
    // A query without zoom is completed in place: going back to it would
    // otherwise push a new entry over the next ones.
    const navigate = route.query.zoom ? router.push : router.replace
    navigate({ query })
  }
})

// the timeline comes back at its start
watch(
  isScheduleEmpty,
  isEmpty => {
    if (!isEmpty) scrollScheduleToToday()
  },
  { flush: 'post' }
)

// A saved search, or the back button, sets a query the page did not write.
watch(
  () => route.query,
  () => {
    if (route.path === pagePath) applyRouteQuery()
  }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  applyRouteQuery()
  if (openProductions.value.length) {
    scheduleItems.value = convertScheduleItems(openProductions.value)
    startDate.value = getFirstStartDate(scheduleItems.value)
    endDate.value = getLastEndDate(scheduleItems.value)
    selectedStartDate.value = startDate.value.toDate()
    selectedEndDate.value = endDate.value.toDate()
  }
  scrollScheduleToToday()
  loadMilestones()
})

// Head
// --------------------------------------------------------------------------
useHead({
  title: computed(() => `${t('schedule.title_main')} - Kitsu`)
})
useHelpPage('guides/scheduling/schedules/')
useIntroTour('main-schedule')
</script>

<style lang="scss" scoped>
.dark .schedule-toolbar {
  color: var(--text);
}

.schedule-toolbar {
  .field {
    padding-bottom: 0;
    margin-bottom: 0;
  }

  // Every control sits on the row bottom at the select height, as in the
  // production schedule toolbar
  :deep(.label) {
    margin-bottom: 5px;
    padding-top: 0;
  }

  :deep(.combo) {
    align-items: center;
    display: inline-flex;
    height: var(--control-height);
    margin-top: 0;
  }

  :deep(.button) {
    height: var(--control-height);
  }

  .zoom-level :deep(.control),
  .zoom-level :deep(.select) {
    height: var(--control-height);
  }
}

.period-stepper {
  display: flex;

  .button,
  :deep(select) {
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

  .previous-period {
    border-bottom-right-radius: 0;
    border-top-right-radius: 0;
  }

  .period-unit {
    margin: 0 -1px;

    :deep(select) {
      border-radius: 0;
      height: var(--control-height);
    }
  }

  .next-period {
    border-bottom-left-radius: 0;
    border-top-left-radius: 0;
  }
}

// #app .dp--input sets the height globally; the id outranks the scope
#app .schedule-toolbar :deep(.dp--input) {
  height: var(--control-height);
}

// the picker's dark input vanishes on the panel
.dark .schedule-toolbar :deep(.dp--input) {
  background: var(--background);
}

.toolbar-row {
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
  row-gap: var(--space-2);

  & + & {
    margin-top: var(--space-3);
  }

  > :last-child {
    margin-right: 0;
  }
}

// Folded on a phone or a tablet, the two dates share the first line up to the
// funnel, half each. A date field keeps its own width there: the box of the
// start date grows no wider than its field, so the end date follows it.
// (one class more than the selectors of the layout)
@media screen and (max-width: 1024px) {
  .main-schedule.panel-layout
    :deep(.panels .filters-panel.phone-fold.tablet-fold)
    .start-date {
    max-width: max-content;
  }
}

// The schedule paints its corner and its month names with the page
// background and leaves the rest of its headers transparent: on the panel
// tone they came out as patches.
.main-schedule .schedule-wrapper {
  background: var(--background);
  border-radius: var(--radius-md);
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

// its names sit 5px from its left edge, made for a page margin beside them
.main-schedule .schedule-wrapper :deep(.schedule) {
  padding-left: 10px;
}
</style>
