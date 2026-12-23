<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th
              scope="col"
              class="name datatable-row-header"
              data-skeleton="name-count"
            >
              {{ $t('asset_types.fields.name') }}
            </th>
            <th scope="col" class="validation" data-skeleton="stats">
              {{ $t('main.all') }}
            </th>
            <template v-if="!isLoading">
              <th
                scope="col"
                class="validation validation-cell"
                :key="columnId"
                v-for="columnId in validationColumns"
              >
                <div
                  class="flexrow validation-content"
                  :style="getValidationStyle(columnId)"
                >
                  <department-name
                    :department="columnDepartment(columnId)"
                    no-padding
                    only-dot
                    v-if="columnDepartment(columnId)"
                  />
                  <router-link
                    class="flexrow-item ellipsis"
                    :title="taskTypeMap.get(columnId)?.name"
                    :to="taskTypePath(columnId)"
                    v-if="!isCurrentUserClient"
                  >
                    {{ taskTypeMap.get(columnId)?.name }}
                  </router-link>
                  <span
                    class="flexrow-item ellipsis"
                    :title="taskTypeMap.get(columnId)?.name"
                    v-else
                  >
                    {{ taskTypeMap.get(columnId)?.name }}
                  </span>
                </div>
              </th>
            </template>
            <th scope="col" class="actions" data-skeleton="none"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading">
          <tr class="all-line datatable-row" v-if="entries.length > 0">
            <th scope="row" class="name datatable-row-header card-head">
              {{ $t('asset_types.all_asset_types') }}
              <span class="asset-count">
                {{ totalAssetCount }}
                {{ $t('assets.number', { count: totalAssetCount }) }}
              </span>
            </th>

            <stats-cell
              :data-label="$t('main.all')"
              :colors="chartColors('all', 'all')"
              :data="chartData('all', 'all')"
              :display-mode="displayMode"
            />

            <stats-cell
              :style="getValidationStyle(columnId)"
              :key="'all-' + columnId"
              :data-label="taskTypeMap.get(columnId)?.name"
              :colors="chartColors('all', columnId)"
              :data="chartData('all', columnId)"
              :display-mode="displayMode"
              v-for="columnId in validationColumns"
            />

            <td class="actions"></td>
          </tr>

          <tr class="datatable-row" :key="entry.id" v-for="entry in entries">
            <td class="name datatable-row-header card-head">
              <router-link :to="assetsPath(entry)">
                {{ entry.name }}
              </router-link>
              <span class="asset-count">
                {{ assetCount(entry.id) }}
                {{ $t('assets.number', { count: assetCount(entry.id) }) }}
              </span>
            </td>

            <stats-cell
              :data-label="$t('main.all')"
              :colors="chartColors(entry.id, 'all')"
              :data="chartData(entry.id, 'all')"
              :display-mode="displayMode"
              v-if="isStats(entry.id, 'all')"
            />
            <td v-else></td>

            <template
              :key="entry.id + '-' + columnId"
              v-for="columnId in validationColumns"
            >
              <td
                class="disabled"
                :style="getValidationStyle(columnId)"
                v-if="!isInWorkflow(entry.id, columnId)"
              ></td>
              <stats-cell
                :key="entry.id + columnId"
                :data-label="taskTypeMap.get(columnId)?.name"
                :style="getValidationStyle(columnId)"
                :colors="chartColors(entry.id, columnId)"
                :data="chartData(entry.id, columnId)"
                :display-mode="displayMode"
                v-else-if="isStats(entry.id, columnId)"
              />
              <td :style="getValidationStyle(columnId)" v-else></td>
            </template>

            <td class="actions"></td>
          </tr>
        </tbody>
      </table>

      <table-info
        :is-empty="!isEmptyList && !isAllHidden && !entries.length"
        is-search
        :is-loading="isLoading"
        :is-error="isError"
        :cells="validationColumns.length || 5"
        extra-shape="stats"
        :with-thumbnail="false"
        :with-actions="false"
      />

      <empty-section
        class="all-hidden"
        :icon="EyeOffIcon"
        :text="$t('asset_types.all_hidden')"
        v-if="isAllHidden"
      />

      <empty-list
        :text="$t('assets.empty_list')"
        :read-only-text="$t('assets.empty_list_read_only')"
        :illustration="emptyAssetIllustration"
        v-if="isEmptyList"
      />
    </div>

    <p
      class="has-text-centered nb-asset-types"
      v-if="!isEmptyList && !isAllHidden && !isLoading"
    >
      {{ entries.length }}
      {{ $t('asset_types.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { EyeOffIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useStore } from 'vuex'

import emptyAssetIllustration from '@/assets/illustrations/empty_asset.png'
import colors from '@/lib/colors'
import { getEntitiesPath } from '@/lib/path'
import { getChartColors, getChartData } from '@/lib/stats'

import StatsCell from '@/components/cells/StatsCell.vue'
import DepartmentName from '@/components/widgets/DepartmentName.vue'
import EmptyList from '@/components/widgets/EmptyList.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  assetCounts: { type: Object, default: () => ({}) },
  assetTypeStats: { type: Object, default: () => ({}) },
  displayMode: { type: String, default: 'pie' },
  entries: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isFiltered: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  validationColumns: { type: Array, default: () => [] }
})

// Computed
// --------------------------------------------------------------------------
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isTVShow = computed(() => store.getters.isTVShow)
const departmentMap = computed(() => store.getters.departmentMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

const isEmptyList = computed(
  () =>
    props.entries.length === 0 &&
    !props.isLoading &&
    !props.isError &&
    !props.isFiltered
)

const isAllHidden = computed(
  () =>
    props.isFiltered &&
    props.entries.length === 0 &&
    !props.isLoading &&
    !props.isError
)

const totalAssetCount = computed(() =>
  props.entries.reduce((total, entry) => total + assetCount(entry.id), 0)
)

// Functions
// --------------------------------------------------------------------------
const assetCount = entryId => props.assetCounts[entryId] || 0

const chartColors = (entryId, columnId) =>
  getChartColors(props.assetTypeStats, entryId, columnId)

const chartData = (entryId, columnId) =>
  getChartData(props.assetTypeStats, entryId, columnId)

const isStats = (entryId, columnId) => props.assetTypeStats[entryId]?.[columnId]

const isInWorkflow = (assetTypeId, columnId) =>
  store.getters.isInAssetTypeWorkflow(assetTypeId, columnId)

const columnDepartment = columnId =>
  departmentMap.value.get(taskTypeMap.value.get(columnId)?.department_id)

const getValidationStyle = columnId => {
  const taskType = taskTypeMap.value.get(columnId)
  if (!taskType) return {}
  return {
    'border-left': `1px solid ${taskType.color}`,
    background: colors.hexToRGBa(taskType.color, 0.08)
  }
}

const taskTypePath = taskTypeId => {
  const withEpisode = isTVShow.value && currentEpisode.value
  return {
    name: withEpisode ? 'episode-task-type' : 'task-type',
    params: {
      production_id: currentProduction.value.id,
      task_type_id: taskTypeId,
      type: 'assets',
      ...(withEpisode ? { episode_id: currentEpisode.value.id } : {})
    }
  }
}

const assetsPath = assetType => ({
  ...getEntitiesPath(
    currentProduction.value?.id,
    'assets',
    isTVShow.value ? currentEpisode.value?.id : null
  ),
  query: { search: `type=[${assetType.name}]` }
})
</script>

<style lang="scss" scoped>
@use '@/styles/stats.scss' as stats;

@include stats.list;

.name {
  min-width: 200px;
  width: 200px;
}

.asset-count {
  display: block;
  color: var(--text-alt);
  font-size: var(--font-size-2xs);
  font-weight: 400;
}

// Same gray as the masked cells of the asset list.
.disabled {
  background-color: rgba(0, 0, 0, 0.15) !important;
}

.actions {
  min-width: 100px;
}
</style>
