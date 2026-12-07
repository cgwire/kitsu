<template>
  <panel-layout
    class="my-checks"
    :class="{ collapsed: !showFilters }"
    :side="nbSelectedTasks === 1"
    side-drawer
    :side-focused="nbSelectedTasks === 1"
  >
    <template #filters>
      <div class="filters flexrow">
        <combobox-production
          class="combobox-production flexrow-item"
          :label="$t('main.production')"
          :production-list="productionList"
          v-model="filters.productionId"
        />

        <combobox
          class="flexrow-item collapsible"
          :label="$t('shots.fields.episode')"
          :options="episodeOptions"
          v-model="filters.episodeId"
          v-if="isTVShow && episodes.length > 0"
        />

        <combobox-task-type
          class="flexrow-item selector collapsible tablet-keep"
          :label="$t('news.task_type')"
          :task-type-list="taskTypeList"
          v-model="filters.taskTypeId"
        />

        <combobox-status
          class="flexrow-item selector collapsible tablet-keep"
          :label="$t('news.task_status')"
          :task-status-list="taskStatusList"
          v-model="filters.taskStatusId"
        />

        <people-field
          class="flexrow-item selector collapsible"
          :label="$t('main.person')"
          :people="personList"
          small
          v-model="filters.person"
        />

        <combobox
          class="flexrow-item collapsible"
          :label="$t('main.show')"
          :options="filterOptions"
          locale-key-prefix="tasks."
          v-model="filters.currentFilter"
        />

        <combobox
          class="flexrow-item collapsible"
          :label="$t('main.sorted_by')"
          :options="sortOptions"
          locale-key-prefix="tasks.fields."
          v-model="filters.currentSort"
        />

        <span class="filler"></span>

        <filters-toggle
          class="flexrow-item"
          :count="secondRowFilterCount"
          :resettable="hasFilters"
          v-model="showFilters"
          @reset="resetFilters"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        :groups="myChecksSearchFilterGroups"
        :is-group-enabled="true"
        :queries="myChecksSearchQueries"
        type="myChecks"
        with-route-query
      />

      <div class="title-row flexrow">
        <h1 class="title flexrow-item filler">
          {{ stats.total }}
          {{ $t('my_checks.title', { count: stats.total }) }}
        </h1>
        <button-simple
          class="flexrow-item playlist-button"
          @click="isPlaylist = true"
          :text="buildPlaylistText"
          :title="isMore ? $t('my_checks.build_playlist_loaded_only') : ''"
        />
      </div>

      <to-check-list
        :tasks="tasks"
        :stats="stats"
        :is-loading="isLoading"
        :is-error="isLoadingError"
        :is-more="isMore"
        :is-more-loading="isMoreLoading"
        @more-clicked="loadMore"
      />
    </template>
    <template #side>
      <side-panel-close @click="store.dispatch('clearSelectedTasks')" />
      <task-info :task="selectedTasks.values().next().value" />
    </template>

    <view-playlist-modal
      active
      :task-ids="tasks.map(task => task.id)"
      @cancel="isPlaylist = false"
      v-if="isPlaylist"
    />
  </panel-layout>
</template>

<script setup>
// Imports
import { useHead } from '@unhead/vue'
import moment from 'moment-timezone'
import {
  computed,
  defineAsyncComponent,
  onMounted,
  reactive,
  ref,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { usePhoneLayout } from '@/composables/phoneLayout'
import { toSortedQueryString } from '@/lib/query'
import { sortPeople } from '@/lib/sorting'
import { getStartOfWeek } from '@/lib/week'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ToCheckList from '@/components/lists/ToCheckList.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxProduction from '@/components/widgets/ComboboxProduction.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import FiltersToggle from '@/components/widgets/FiltersToggle.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'

const ViewPlaylistModal = defineAsyncComponent(
  () => import('@/components/modals/ViewPlaylistModal.vue')
)

// Composables
const { t } = useI18n()
const { isPhone, isTabletWidth } = usePhoneLayout()
const route = useRoute()
const router = useRouter()
const store = useStore()

// State
// --------------------------------------------------------------------------
const episodes = ref([])
const filterValues = ref(null)
const isLoading = ref(false)
const isLoadingError = ref(false)
const isMore = ref(false)
const isMoreLoading = ref(false)
const isPlaylist = ref(false)
const page = ref(1)
const showFilters = ref(false)
const stats = ref({ total: 0 })
const tasks = ref([])

const DEFAULT_FILTER = 'all_tasks'
const DEFAULT_SORT = 'priority'

const filtersFromQuery = query => ({
  currentFilter: query.filter || DEFAULT_FILTER,
  currentSort: query.sort || DEFAULT_SORT,
  episodeId: query.episode_id || '',
  person:
    store.getters.activePeopleWithoutBot.find(
      person => person.id === query.person_id
    ) || null,
  productionId: query.project_id || '',
  taskStatusId: query.task_status_id || '',
  taskTypeId: query.task_type_id || ''
})

const filters = reactive(filtersFromQuery(route.query))

const filterOptions = ['all_tasks', 'due_this_week'].map(name => ({
  label: name,
  value: name
}))
const sortOptions = ['entity_name', 'priority', 'due_date', 'estimation'].map(
  name => ({ label: name, value: name })
)

// requests raced by quick filter changes are dropped when stale
let reloadToken = 0

// the query the page wrote last: the one it must not read back
let writtenQuery = null

// Computed
// --------------------------------------------------------------------------
const activePeopleWithoutBot = computed(
  () => store.getters.activePeopleWithoutBot
)
const getProductionTaskStatuses = computed(
  () => store.getters.getProductionTaskStatuses
)
const getProductionTaskTypes = computed(
  () => store.getters.getProductionTaskTypes
)
const myChecksSearchFilterGroups = computed(
  () => store.getters.myChecksSearchFilterGroups
)
const myChecksSearchQueries = computed(
  () => store.getters.myChecksSearchQueries
)
const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
const openProductions = computed(() => store.getters.openProductions)
const personMap = computed(() => store.getters.personMap)
const productionMap = computed(() => store.getters.productionMap)
const selectedTasks = computed(() => store.getters.selectedTasks)

const addAllValue = list => [
  { id: '', color: '#999', name: t('main.all'), short_name: t('main.all') },
  ...list
]

// while the first filter-values request is in flight, combos fall back to
// the full store lists
const isAvailable = (key, id) =>
  !filterValues.value || filterValues.value[key].has(id)

const productionList = computed(() =>
  addAllValue(
    openProductions.value.filter(production =>
      isAvailable('projectIds', production.id)
    )
  )
)

const taskTypeList = computed(() =>
  addAllValue(
    getProductionTaskTypes
      .value(filters.productionId || null)
      .filter(
        taskType =>
          taskType.for_entity !== 'Concept' &&
          isAvailable('taskTypeIds', taskType.id)
      )
  )
)

const taskStatusList = computed(() =>
  addAllValue(
    getProductionTaskStatuses
      .value(filters.productionId || null)
      .filter(
        status =>
          status.is_feedback_request && isAvailable('taskStatusIds', status.id)
      )
  )
)

const personList = computed(() => {
  const production = productionMap.value.get(filters.productionId)
  const people = production
    ? sortPeople(
        production.team
          .map(personId => personMap.value.get(personId))
          .filter(person => person && !person.is_bot)
      )
    : activePeopleWithoutBot.value
  return people.filter(person => isAvailable('personIds', person.id))
})

const isTVShow = computed(
  () =>
    productionMap.value.get(filters.productionId)?.production_type === 'tvshow'
)

const episodeOptions = computed(() => [
  { label: t('main.all'), value: '' },
  ...episodes.value
    .filter(episode => isAvailable('episodeIds', episode.id))
    .map(episode => ({
      label: episode.name,
      value: episode.id
    }))
])

// The toggle shows how many settings it folds: its second row and, on a
// phone or a tablet, every filter but the production. A tablet keeps the
// task type and the status next to the production (see tablet-keep).
const secondRowFilterCount = computed(
  () =>
    [
      isTabletWidth.value && filters.episodeId,
      isPhone.value && filters.taskTypeId,
      isPhone.value && filters.taskStatusId,
      isTabletWidth.value && filters.person,
      filters.currentFilter !== DEFAULT_FILTER,
      filters.currentSort !== DEFAULT_SORT
    ].filter(Boolean).length
)

const hasFilters = computed(
  () =>
    secondRowFilterCount.value > 0 ||
    Boolean(
      filters.productionId ||
      filters.episodeId ||
      filters.taskTypeId ||
      filters.taskStatusId ||
      filters.person
    )
)

const buildPlaylistText = computed(() =>
  isMore.value
    ? `${t('tasks.build_playlist')} (${tasks.value.length}/${stats.value.total})`
    : t('tasks.build_playlist')
)

const params = computed(() => {
  const dueThisWeek = filters.currentFilter === 'due_this_week'
  const weekStart = dueThisWeek
    ? getStartOfWeek(moment(), store.getters.firstDayOfWeek)
    : null
  return {
    project_id: filters.productionId,
    episode_id: filters.episodeId,
    task_type_id: filters.taskTypeId,
    task_status_id: filters.taskStatusId,
    person_id: filters.person?.id,
    due_date_since: weekStart?.format('YYYY-MM-DD') ?? null,
    due_date_until:
      weekStart?.clone().add(6, 'days').format('YYYY-MM-DD') ?? null,
    order_by: filters.currentSort
  }
})

// Functions
// --------------------------------------------------------------------------
const syncRouteQuery = () => {
  const query = {}
  if (filters.productionId) query.project_id = filters.productionId
  if (filters.episodeId) query.episode_id = filters.episodeId
  if (filters.taskTypeId) query.task_type_id = filters.taskTypeId
  if (filters.taskStatusId) query.task_status_id = filters.taskStatusId
  if (filters.person?.id) query.person_id = filters.person.id
  if (filters.currentFilter !== DEFAULT_FILTER) {
    query.filter = filters.currentFilter
  }
  if (filters.currentSort !== DEFAULT_SORT) query.sort = filters.currentSort
  writtenQuery = toSortedQueryString(query)
  router.push({ query })
}

const resetFilters = () => {
  Object.assign(filters, filtersFromQuery({}))
}

const reload = async () => {
  const token = ++reloadToken
  isLoading.value = true
  isLoadingError.value = false
  page.value = 1
  tasks.value = []
  store.dispatch('clearSelectedTasks')
  syncRouteQuery()
  try {
    const result = await store.dispatch('loadTasksToCheck', params.value)
    if (token !== reloadToken) return
    tasks.value = result.data
    stats.value = result.stats
    isMore.value = result.is_more
    isLoading.value = false
  } catch (error) {
    console.error(error)
    if (token === reloadToken) {
      isLoading.value = false
      isLoadingError.value = true
    }
  }
}

const loadMore = async () => {
  const token = reloadToken
  isMoreLoading.value = true
  try {
    const result = await store.dispatch('loadTasksToCheck', {
      ...params.value,
      page: page.value + 1
    })
    if (token !== reloadToken) return
    page.value += 1
    tasks.value = tasks.value.concat(result.data)
    isMore.value = result.is_more
  } catch (error) {
    console.error(error)
  }
  isMoreLoading.value = false
}

const loadFilterValues = async () => {
  try {
    const result = await store.dispatch('loadTasksToCheckFilterValues')
    filterValues.value = {
      episodeIds: new Set(result.episode_ids),
      personIds: new Set(result.person_ids),
      projectIds: new Set(result.project_ids),
      taskStatusIds: new Set(result.task_status_ids),
      taskTypeIds: new Set(result.task_type_ids)
    }
  } catch (error) {
    console.error(error)
  }
}

const loadEpisodesForProduction = async productionId => {
  episodes.value = []
  const production = productionMap.value.get(productionId)
  if (production?.production_type === 'tvshow') {
    episodes.value = await store.dispatch('loadProductionEpisodes', production)
  }
}

// Watchers
// --------------------------------------------------------------------------
// registered before the deep filters watcher so the episode reset lands in
// the same flush and reload runs once with clean params
watch(
  () => filters.productionId,
  productionId => {
    // a production read from the URL comes with its episode
    filters.episodeId =
      route.query.project_id === productionId
        ? route.query.episode_id || ''
        : ''
    loadEpisodesForProduction(productionId)
  }
)

// A saved search, or the back button, sets a query the page did not write.
watch(
  () => route.query,
  query => {
    if (
      route.name === 'checks' &&
      toSortedQueryString(query) !== writtenQuery
    ) {
      Object.assign(filters, filtersFromQuery(query))
    }
  }
)

watch(filters, () => {
  reload()
})

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  loadFilterValues()
  if (filters.productionId) {
    loadEpisodesForProduction(filters.productionId)
  }
  reload()
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${t('tasks.my_checks')} - Kitsu`) })
</script>

<style lang="scss" scoped>
.field {
  margin-bottom: 0;
}

// measured on the live row: the Bulma selects are 42px tall while the
// vue-multiselect control stops at 40.6px, and the task-type / status
// combos pad their labels 5px more (status adds a 1px margin on top).
// Pin all three metrics to the same values.
.filters {
  align-items: flex-start;
  flex-wrap: wrap;
  row-gap: 1em;

  > .flexrow-item {
    margin-bottom: 0;
  }

  > :last-child {
    margin-right: 0;
  }

  :deep(.label) {
    margin-bottom: 5px;
    padding-top: 0;
  }

  :deep(.status-combo) {
    margin-top: 0;
  }

  :deep(.people-field),
  :deep(.multiselect),
  :deep(.multiselect__tags) {
    height: 42px;
    min-height: 42px;
  }
}

// every filter shows on a desktop: the toggle only folds them on phones
.filters :deep(.filters-toggle) {
  display: none;
}

.title-row {
  align-items: center;

  .title {
    margin: 0;
  }
}

// Phones and tablets fold the filters behind the toggle: the production and
// the toggle on a line, the others under it once unfolded. A tablet keeps
// the task type and the status on that line (tablet-keep).
@media screen and (max-width: 1024px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .filters {
    // (the lines stand apart by a margin of the folded filters: the break
    // under the toggle is a line too, a gap would count twice)
    row-gap: 0;

    .filler,
    :deep(.reset-filters) {
      display: none;
    }

    :deep(.filters-toggle) {
      display: inline-flex;
    }

    // ends the line of the toggle
    &::after {
      content: '';
      flex: 0 0 100%;
    }
  }

  .combobox-production {
    flex: 1;
    min-width: 0;

    :deep(.production-combo),
    :deep(.select-input) {
      min-width: 0;
      width: 100%;
    }
  }

  .collapsed .collapsible:not(.tablet-keep) {
    display: none;
  }

  .filters > .collapsible:not(.tablet-keep) {
    margin-top: 0.5em;
    order: 1;
  }
}

@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .collapsed .collapsible {
    display: none;
  }

  // unfolded, each filter takes a line under the production one
  .filters > .collapsible {
    flex: 0 0 100%;
    margin-right: 0;
    margin-top: 0.5em;
    order: 1;
  }

  .title-row {
    flex-wrap: wrap;

    .title {
      flex: 0 0 100%;
      margin-bottom: 0.5em;
    }

    // its label and its count are wider than a 320px phone
    .playlist-button {
      height: auto;
      max-width: 100%;
      min-height: 2.25em;
      white-space: normal;
    }
  }
}

// a landscape phone is too short to share its height with the list: the
// whole page scrolls instead of the list alone
@media screen and (max-height: 500px) and (orientation: landscape) {
  .my-checks :deep(.main-column) {
    overflow-y: auto;
  }

  .my-checks :deep(.panels) {
    height: auto;
  }

  // the title and the playlist button share one line
  .title-row {
    flex-wrap: nowrap;

    .title {
      flex: 1 1 auto;
      font-size: 1.4em;
      margin-bottom: 0;
    }
  }

  .my-checks :deep(.data-list),
  .my-checks :deep(.datatable-wrapper) {
    height: auto;
    max-height: none;
    overflow: visible;
  }

  // TaskInfo edits the task: phones stay read-only
  .my-checks :deep(.side-column) {
    display: none;
  }
}
</style>
