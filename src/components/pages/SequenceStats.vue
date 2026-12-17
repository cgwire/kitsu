<template>
  <panel-layout
    class="sequence-stats"
    phone-fold
    :phone-fold-count="foldedFilterCount"
    tablet-fold
  >
    <template #filters>
      <div class="sequence-list-header flexrow">
        <search-field
          class="flexrow-item search-field phone-lead"
          ref="sequence-search-field"
          @change="onSearchChange"
          placeholder="ex: e01 s01"
          v-if="!isCurrentUserClient"
        />
        <combobox-visible-options
          class="flexrow-item options-filter"
          :class="{ 'phone-lead': isCurrentUserClient }"
          :label="$t('sequences.title')"
          :options="sequenceOptions"
          v-model:hidden="hiddenSequenceIds"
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
          :label="$t('statistics.display_mode')"
          locale-key-prefix="statistics."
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
        <span class="filler"></span>
        <button-simple
          class="flexrow-item phone-keep"
          icon="refresh"
          :title="$t('main.reload')"
          @click="reloadData"
        />
        <button-simple
          class="flexrow-item export-button phone-keep"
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
        :groups="sequenceStatsSearchFilterGroups"
        :is-group-enabled="true"
        :production-id="currentProduction?.id"
        :queries="sequenceStatsSearchQueries"
        type="sequenceStats"
        with-route-query
        v-if="!isCurrentUserClient"
      />

      <sequence-stats-list
        :count-mode="countMode"
        :display-mode="displayMode"
        :entries="displayedSequences"
        :is-loading="isShotsLoading || initialLoading"
        :is-error="isShotsLoadingError"
        :is-filtered="isFiltered"
        :validation-columns="displayedColumns"
        :sequence-stats="displayedStats"
        :shot-counts="sequenceShotCounts"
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
import { sortByName } from '@/lib/sorting'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import SequenceStatsList from '@/components/lists/SequenceStatsList.vue'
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
const searchFieldRef = useTemplateRef('sequence-search-field')

const countMode = ref('count')
const initialLoading = ref(true)
let isUnmounted = false

// Computed
// --------------------------------------------------------------------------
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isPaperProduction = computed(() => store.getters.isPaperProduction)
const isShotsLoading = computed(() => store.getters.isShotsLoading)
const isShotsLoadingError = computed(() => store.getters.isShotsLoadingError)
const isTVShow = computed(() => store.getters.isTVShow)
// displayedSequences carries the sort of the Sequences page, not shown here.
const searchedSequences = computed(() =>
  sortByName([...store.getters.displayedSequences])
)
const searchSequenceFilters = computed(
  () => store.getters.searchSequenceFilters
)
const sequenceMap = computed(() => store.getters.sequenceMap)
const sequenceStatsSearchFilterGroups = computed(
  () => store.getters.sequenceStatsSearchFilterGroups
)
const sequenceStatsSearchQueries = computed(
  () => store.getters.sequenceStatsSearchQueries
)
const sequenceShotCounts = computed(() => store.getters.sequenceShotCounts)
const sequenceStats = computed(() => store.getters.sequenceStats)
const shotValidationColumns = computed(
  () => store.getters.shotValidationColumns
)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

const countModeOptions = computed(() => [
  { label: 'shots', value: 'count' },
  isPaperProduction.value
    ? { label: 'drawings', value: 'drawings' }
    : { label: 'frames', value: 'frames' }
])

// The selector works on the result of the search: both narrow the table.
const {
  columnTaskTypes,
  displayMode,
  displayedColumns,
  displayedRows: displayedSequences,
  getDisplayedStats,
  hasFilters,
  hiddenColumnIds: hiddenTaskTypeIds,
  hiddenRowIds: hiddenSequenceIds,
  isFiltered,
  resetFilters,
  rowOptions: sequenceOptions,
  selectableDepartments,
  selectedDepartment
} = useStatsPage({
  preferenceKey: 'stats:sequence-display-mode',
  rowsParam: 'hiddenSequences',
  rows: searchedSequences,
  columnIds: shotValidationColumns
})

// the filters a phone folds behind its funnel: the rows lead the header of a
// client, who has no search
const foldedFilterCount = computed(
  () =>
    [
      !isCurrentUserClient.value && hiddenSequenceIds.value.length,
      hiddenTaskTypeIds.value.length,
      selectedDepartment.value !== 'ALL'
    ].filter(Boolean).length
)

const displayedStats = computed(() => getDisplayedStats(sequenceStats.value))

// Functions
// --------------------------------------------------------------------------
const loadSequences = async () => {
  try {
    await store.dispatch('loadShots')
    if (!isUnmounted) await store.dispatch('initSequences')
  } catch (err) {
    logRequestFailure(err)
  }
}

// A load lists every sequence again. The stats follow: the search renews the
// filters, whose watcher computes them. The other pages read the same list:
// once this one is left, their search holds.
const applySearch = () => {
  if (!isUnmounted) {
    store.dispatch('setSequenceStatsSearch', searchFieldRef.value?.getValue())
  }
}

const reloadData = async () => {
  initialLoading.value = true
  try {
    await store.dispatch('loadShots')
    applySearch()
  } catch (err) {
    logRequestFailure(err)
  } finally {
    initialLoading.value = false
  }
}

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
  applySearch()
}

const exportStatisticsToCsv = () => {
  const nameData = [
    moment().format('YYYYMMDD'),
    currentProduction.value.name,
    ...(currentEpisode.value ? [currentEpisode.value.name] : []),
    'sequences',
    'statistics'
  ]
  const name = stringHelpers.slugify(nameData.join('_'))
  csv.generateStatReports(
    name,
    displayedStats.value,
    taskTypeMap.value,
    taskStatusMap.value,
    sequenceMap.value,
    countMode.value,
    currentProduction.value
  )
}

// Watchers
// --------------------------------------------------------------------------
// The topbar links another production without a search, while a production
// set after the first load keeps the search of the link.
watch(currentProduction, () => {
  searchFieldRef.value?.setValue(route.query.search ?? '')
  countMode.value = 'count'
  if (!isTVShow.value) loadSequences().then(applySearch)
})

watch(currentEpisode, async () => {
  if (isTVShow.value && currentEpisode.value) {
    try {
      await loadSequences()
    } finally {
      initialLoading.value = false
    }
    applySearch()
  }
})

watch(
  searchSequenceFilters,
  () => {
    store.dispatch('computeSequenceStats')
  },
  { deep: true }
)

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
  try {
    await loadSequences()
  } finally {
    initialLoading.value = false
  }
  if (!isUnmounted) {
    setSearchFromUrl()
    onSearchChange()
  }
})

onBeforeUnmount(() => {
  isUnmounted = true
})

// Head
// --------------------------------------------------------------------------
useHead({
  title: computed(() => {
    const production = currentProduction.value?.name || ''
    const episode = isTVShow.value
      ? ` - ${currentEpisode.value?.name || ''}`
      : ''
    return `${production}${episode} | ${t('sequences.title')} - Kitsu`
  })
})
useIntroTour('sequence-stats')
</script>

<style lang="scss" scoped>
@use '@/styles/stats.scss' as stats;

.sequence-list-header {
  @include stats.page-header($with-search: true);
}

@media screen and (max-width: 768px) {
  // Mobile is read-only.
  .export-button {
    display: none;
  }
}
</style>
