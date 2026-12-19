<template>
  <panel-layout
    class="episode-stats"
    phone-fold
    :phone-fold-count="foldedFilterCount"
    tablet-fold
  >
    <template #filters>
      <div class="episode-list-header flexrow">
        <search-field
          class="flexrow-item search-field phone-lead"
          ref="episode-search-field"
          placeholder="ex: e01"
          @change="onSearchChange"
          v-if="!isCurrentUserClient"
        />
        <combobox-visible-options
          class="flexrow-item options-filter"
          :class="{ 'phone-lead': isCurrentUserClient }"
          :label="$t('episodes.title')"
          :options="episodeOptions"
          v-model:hidden="hiddenEpisodeIds"
        />
        <combobox-task-type-options
          class="flexrow-item options-filter"
          :label="$t('task_types.title')"
          :task-types="columnTaskTypes"
          v-model:hidden="hiddenTaskTypeIds"
        />
        <combobox-department
          class="flexrow-item"
          :label="$t('main.department')"
          :selectable-departments="selectableDepartments"
          :width="200"
          display-all-and-my-departments
          v-model="selectedDepartment"
          v-if="selectableDepartments.length > 0 && !isCurrentUserClient"
        />
        <combobox
          class="mb0 flexrow-item"
          locale-key-prefix="statistics."
          :label="$t('statistics.data_mode')"
          :options="dataModeOptions"
          v-model="dataMode"
          v-if="!isCurrentUserClient"
        />
        <combobox
          class="mb0 flexrow-item"
          locale-key-prefix="statistics."
          :label="$t('statistics.display_mode')"
          :options="STATS_DISPLAY_MODE_OPTIONS"
          v-model="displayMode"
        />
        <combobox
          class="mb0 flexrow-item"
          :label="$t('statistics.count_mode')"
          locale-key-prefix="statistics."
          :options="countModeOptions"
          v-model="countMode"
        />
        <combobox
          class="mb0 flexrow-item"
          :label="$t('statistics.episode_status')"
          locale-key-prefix="statistics."
          :options="statusModeOptions"
          v-model="statusMode"
        />

        <span class="filler"></span>
        <button-simple
          class="flexrow-item phone-keep"
          icon="refresh"
          :title="$t('main.reload')"
          @click="reset"
        />
        <button-simple
          class="flexrow-item export-button phone-keep"
          :disabled="isLoading"
          icon="download"
          :title="$t('main.csv.export_file')"
          @click="exportStatisticsToCsv"
        />
        <button-simple
          class="flexrow-item reset-filters"
          icon="remove"
          :title="$t('main.clear_filters')"
          @click="resetFilters"
          v-if="hasFilters"
        />
      </div>
    </template>
    <template #list>
      <search-query-list
        class="query-list"
        :groups="episodeStatsSearchFilterGroups"
        :is-group-enabled="true"
        :production-id="currentProduction?.id"
        :queries="episodeStatsSearchQueries"
        type="episodeStats"
        with-route-query
        v-if="!isCurrentUserClient"
      />

      <episode-stats-list
        :count-mode="countMode"
        :data-mode="displayedDataMode"
        :display-mode="displayMode"
        :entries="displayedEpisodeEntries"
        :episode-retake-stats="displayedRetakeStats"
        :episode-stats="displayedStats"
        :is-loading="isLoading"
        :is-error="isLoadingError"
        :is-filtered="isFiltered"
        :validation-columns="displayedColumns"
      />
    </template>
  </panel-layout>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { useHead } from '@unhead/vue'
import moment from 'moment'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import {
  STATS_DISPLAY_MODE_OPTIONS,
  useStatsPage
} from '@/composables/statsPage'
import { useIntroTour } from '@/composables/tours/intro'
import csv from '@/lib/csv'
import { logRequestFailure } from '@/lib/errors'
import preferences from '@/lib/preferences'
import { sortByName } from '@/lib/sorting'
import { aggregateRetakeStats, omitRetakeStatsColumns } from '@/lib/stats'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import EpisodeStatsList from '@/components/lists/EpisodeStatsList.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxTaskTypeOptions from '@/components/widgets/ComboboxTaskTypeOptions.vue'
import ComboboxVisibleOptions from '@/components/widgets/ComboboxVisibleOptions.vue'
import SearchField from '@/components/widgets/SearchField.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()

// State
// --------------------------------------------------------------------------
const DATA_MODE_PREFERENCE = 'stats:episode-mode'

const searchFieldRef = useTemplateRef('episode-search-field')

const countMode = ref('count')
const dataMode = ref(
  preferences.getPreference(DATA_MODE_PREFERENCE) || 'retakes'
)
const isLoading = ref(true)
const isLoadingError = ref(false)
const statusMode = ref('running')
let isUnmounted = false
// The load of a production left may end after the one shown, which alone
// ends the loading and shows its error.
let loadCount = 0

const dataModeOptions = [
  { label: 'retakes', value: 'retakes' },
  { label: 'status', value: 'status' }
]
const statusModeOptions = [
  { label: 'only_running', value: 'running' },
  { label: 'all', value: 'all' }
]

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const displayedEpisodes = computed(() => store.getters.displayedEpisodes)
const episodeMap = computed(() => store.getters.episodeMap)
const episodeRetakeStats = computed(() => store.getters.episodeRetakeStats)
const episodeStats = computed(() => store.getters.episodeStats)
const episodeStatsSearchFilterGroups = computed(
  () => store.getters.episodeStatsSearchFilterGroups
)
const episodeStatsSearchQueries = computed(
  () => store.getters.episodeStatsSearchQueries
)
const episodeStatColumns = computed(() => store.getters.episodeStatColumns)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isEpisodeListLoaded = computed(() => store.getters.isEpisodeListLoaded)
const isPaperProduction = computed(() => store.getters.isPaperProduction)
const isTVShow = computed(() => store.getters.isTVShow)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

const countModeOptions = computed(() => [
  { label: 'shots', value: 'count' },
  isPaperProduction.value
    ? { label: 'drawings', value: 'drawings' }
    : { label: 'frames', value: 'frames' }
])

// displayedEpisodes carries the sort of the Episodes page, not shown here.
const episodesByName = computed(() => sortByName([...displayedEpisodes.value]))

const episodeEntries = computed(() =>
  statusMode.value === 'running'
    ? episodesByName.value.filter(episode => episode.status === 'running')
    : episodesByName.value
)

// Zou refuses the retake stats to clients: they get the status mode only.
const isRetakeDataMode = computed(
  () => !isCurrentUserClient.value && dataMode.value === 'retakes'
)
const displayedDataMode = computed(() =>
  isRetakeDataMode.value ? 'retakes' : 'status'
)

// The selector works on the result of the search and of the status filter.
const {
  columnTaskTypes,
  displayMode,
  displayedColumns,
  displayedRows: displayedEpisodeEntries,
  getDisplayedStats,
  hasFilters,
  hiddenColumnIds: hiddenTaskTypeIds,
  hiddenRowIds: hiddenEpisodeIds,
  isFiltered,
  resetFilters,
  rowOptions: episodeOptions,
  selectableDepartments,
  selectedDepartment
} = useStatsPage({
  preferenceKey: 'stats:episode-display-mode',
  rowsParam: 'hiddenEpisodes',
  rows: episodeEntries,
  columnIds: episodeStatColumns
})

// the filters a phone folds behind its funnel: the rows lead the header of a
// client, who has no search
const foldedFilterCount = computed(
  () =>
    [
      !isCurrentUserClient.value && hiddenEpisodeIds.value.length,
      hiddenTaskTypeIds.value.length,
      selectedDepartment.value !== 'ALL'
    ].filter(Boolean).length
)

const displayedStats = computed(() => getDisplayedStats(episodeStats.value))

// The list and the export only read the retake stats in the retakes mode.
const displayedRetakeStats = computed(() =>
  isRetakeDataMode.value
    ? getDisplayedStats(episodeRetakeStats.value, {
        omitColumns: omitRetakeStatsColumns,
        aggregate: aggregateRetakeStats
      })
    : {}
)

// Functions
// --------------------------------------------------------------------------
const setSearchFromUrl = () => {
  const searchFromUrl = route.query.search
  if (!searchFieldRef.value?.getValue() && searchFromUrl) {
    searchFieldRef.value?.setValue(searchFromUrl)
  }
}

const onSearchChange = () => {
  const searchQuery = searchFieldRef.value?.getValue()
  router.replace({
    query: { ...route.query, search: searchQuery || undefined }
  })
  store.dispatch('setEpisodeSearch', searchQuery)
}

const exportStatisticsToCsv = () => {
  const nameData = [
    moment().format('YYYYMMDD'),
    currentProduction.value.name,
    'episodes',
    ...(isRetakeDataMode.value ? ['retake'] : []),
    'statistics'
  ]
  const name = stringHelpers.slugify(nameData.join('_'))
  const generateReports = isRetakeDataMode.value
    ? csv.generateRetakeStatReports
    : csv.generateStatReports
  generateReports(
    name,
    isRetakeDataMode.value ? displayedRetakeStats.value : displayedStats.value,
    taskTypeMap.value,
    taskStatusMap.value,
    episodeMap.value,
    countMode.value,
    currentProduction.value
  )
}

// A page left keeps its loads running: the page opened next sends its own.
const trackLoad = () => {
  const count = ++loadCount
  return () => count === loadCount && !isUnmounted
}

const loadStats = async isLastLoad => {
  const productionId = currentProduction.value.id
  await store.dispatch('loadEpisodeStats', productionId)
  // A later load sends its own: this one would empty them.
  if (isLastLoad()) {
    await store.dispatch('loadEpisodeRetakeStats', productionId)
  }
}

const reset = async () => {
  const isLastLoad = trackLoad()
  isLoading.value = true
  isLoadingError.value = false
  countMode.value = 'count'
  try {
    await loadStats(isLastLoad)
  } catch (err) {
    if (isLastLoad()) isLoadingError.value = true
    logRequestFailure(err)
  } finally {
    if (isLastLoad()) isLoading.value = false
  }
}

// Watchers
// --------------------------------------------------------------------------
// The topbar links another production without a search, while a production
// set after the first load keeps the search of the link. The topbar then
// lists its episodes again, unsearched: the search applies once they are in.
watch(currentProduction, () => {
  searchFieldRef.value?.setValue(route.query.search ?? '')
  reset()
})

watch(isEpisodeListLoaded, isLoaded => {
  if (isLoaded) {
    store.dispatch('setEpisodeSearch', searchFieldRef.value?.getValue())
  }
})

// A saved search, or the back button, sets a search the page did not write.
watch(
  () => route.query.search,
  search => {
    searchFieldRef.value?.setValue(search)
    onSearchChange()
  }
)

watch(dataMode, () => {
  preferences.setPreference(DATA_MODE_PREFERENCE, dataMode.value)
})

// Lifecycle
// --------------------------------------------------------------------------
onMounted(async () => {
  const isLastLoad = trackLoad()
  setSearchFromUrl()
  try {
    await store.dispatch('initEpisodeStats')
    // A reload or a production switch during the episode load sent its own.
    if (isTVShow.value && isLastLoad()) await loadStats(isLastLoad)
    // The episode search and the URL belong to the next page once this one
    // is left.
    if (!isUnmounted) onSearchChange()
  } catch (err) {
    if (isLastLoad()) isLoadingError.value = true
    logRequestFailure(err)
  } finally {
    if (isLastLoad()) isLoading.value = false
  }
})

onBeforeUnmount(() => {
  isUnmounted = true
})

// Head
// --------------------------------------------------------------------------
useHead({
  title: computed(
    () =>
      `${currentProduction.value?.name || ''} ${t('episodes.title')} - Kitsu`
  )
})
useIntroTour('episode-stats')
</script>

<style lang="scss" scoped>
@use '@/styles/stats.scss' as stats;

.episode-list-header {
  @include stats.page-header($with-search: true);
}

@media screen and (max-width: 768px) {
  // Mobile is read-only.
  .export-button {
    display: none;
  }
}
</style>
