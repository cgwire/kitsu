<template>
  <panel-layout
    class="asset-type-stats"
    phone-fold
    :phone-fold-count="foldedFilterCount"
  >
    <template #filters>
      <div class="asset-type-list-header flexrow">
        <combobox-visible-options
          class="flexrow-item options-filter phone-lead"
          :label="$t('asset_types.title')"
          :options="assetTypeOptions"
          v-model:hidden="hiddenAssetTypeIds"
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
        <span class="filler"></span>
        <button-simple
          class="flexrow-item phone-keep"
          icon="refresh"
          :title="$t('main.reload')"
          @click="reset"
        />
        <button-simple
          class="flexrow-item export-button"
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
        :groups="assetTypeStatsSearchFilterGroups"
        :is-group-enabled="true"
        :production-id="currentProduction?.id"
        :queries="assetTypeStatsSearchQueries"
        type="assetTypeStats"
        with-route-query
      />

      <production-asset-type-list
        :entries="displayedAssetTypes"
        :is-loading="isAssetsLoading || initialLoading"
        :is-error="isAssetsLoadingError"
        :is-filtered="isFiltered"
        :validation-columns="displayedColumns"
        :asset-type-stats="displayedStats"
        :asset-counts="assetTypeAssetCounts"
        :display-mode="displayMode"
      />
    </template>
  </panel-layout>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { useHead } from '@unhead/vue'
import moment from 'moment'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import {
  STATS_DISPLAY_MODE_OPTIONS,
  useStatsPage
} from '@/composables/statsPage'
import { useIntroTour } from '@/composables/tours/intro'
import csv from '@/lib/csv'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ProductionAssetTypeList from '@/components/lists/ProductionAssetTypeList.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import ComboboxTaskTypeOptions from '@/components/widgets/ComboboxTaskTypeOptions.vue'
import ComboboxVisibleOptions from '@/components/widgets/ComboboxVisibleOptions.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'

const { t } = useI18n()
const store = useStore()

// State
// --------------------------------------------------------------------------
const initialLoading = ref(true)

// Computed
// --------------------------------------------------------------------------
const assetTypeAssetCounts = computed(() => store.getters.assetTypeAssetCounts)
const assetTypeMap = computed(() => store.getters.assetTypeMap)
const assetTypeStats = computed(() => store.getters.assetTypeStats)
const assetTypeStatsSearchFilterGroups = computed(
  () => store.getters.assetTypeStatsSearchFilterGroups
)
const assetTypeStatsSearchQueries = computed(
  () => store.getters.assetTypeStatsSearchQueries
)
const assetValidationColumns = computed(
  () => store.getters.assetValidationColumns
)
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const isAssetsLoading = computed(() => store.getters.isAssetsLoading)
const isAssetsLoadingError = computed(() => store.getters.isAssetsLoadingError)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isTVShow = computed(() => store.getters.isTVShow)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const usedAssetTypes = computed(() => store.getters.usedAssetTypes)

const {
  columnTaskTypes,
  displayMode,
  displayedColumns,
  displayedRows: displayedAssetTypes,
  getDisplayedStats,
  hasFilters,
  hiddenColumnIds: hiddenTaskTypeIds,
  hiddenRowIds: hiddenAssetTypeIds,
  isFiltered,
  resetFilters,
  rowOptions: assetTypeOptions,
  selectableDepartments,
  selectedDepartment
} = useStatsPage({
  preferenceKey: 'stats:asset-type-display-mode',
  rowsParam: 'hiddenAssetTypes',
  rows: usedAssetTypes,
  columnIds: assetValidationColumns
})

// the filters a phone folds behind its funnel
const foldedFilterCount = computed(
  () =>
    [hiddenTaskTypeIds.value.length, selectedDepartment.value !== 'ALL'].filter(
      Boolean
    ).length
)

const displayedStats = computed(() => getDisplayedStats(assetTypeStats.value))

// Functions
// --------------------------------------------------------------------------
const exportStatisticsToCsv = () => {
  const nameData = [
    moment().format('YYYYMMDD'),
    currentProduction.value.name,
    ...(currentEpisode.value ? [currentEpisode.value.name] : []),
    'asset_types',
    'statistics'
  ]
  const name = stringHelpers.slugify(nameData.join('_'))
  csv.generateStatReports(
    name,
    displayedStats.value,
    taskTypeMap.value,
    taskStatusMap.value,
    assetTypeMap.value,
    'count',
    currentProduction.value
  )
}

const reset = async () => {
  initialLoading.value = true
  await store.dispatch('loadAssets')
  store.dispatch('computeAssetTypeStats')
  initialLoading.value = false
}

// Watchers
// --------------------------------------------------------------------------
watch(currentProduction, () => {
  if (!isTVShow.value) reset()
})

watch(currentEpisode, () => {
  if (isTVShow.value) reset()
})

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  store.dispatch('setLastProductionScreen', 'production-asset-types')
  reset()
})

// Head
// --------------------------------------------------------------------------
const episodeName = computed(() => {
  if (!isTVShow.value || !currentEpisode.value) return ''
  if (currentEpisode.value.id === 'all') return t('main.all')
  if (currentEpisode.value.id === 'main') return t('main.main_pack')
  return currentEpisode.value.name
})

useHead({
  title: computed(() => {
    const production = currentProduction.value?.name || ''
    const episode = episodeName.value ? ` - ${episodeName.value}` : ''
    return `${production}${episode} | ${t('asset_types.production_title')} - Kitsu`
  })
})
useHelpPage('guides/production/managing-asset-types/')
useIntroTour('production-asset-types')
</script>

<style lang="scss" scoped>
@use '@/styles/stats.scss' as stats;

.asset-type-list-header {
  @include stats.page-header;
}

@media screen and (max-width: 768px) {
  // Mobile is read-only.
  .export-button {
    display: none;
  }
}
</style>
