<template>
  <div class="data-list">
    <table class="details table" v-if="!isLoading">
      <thead>
        <tr>
          <th>{{ $t('quota.details_name') }}</th>
          <th>
            {{
              $t(
                countMode === 'seconds'
                  ? 'quota.details_seconds'
                  : 'quota.details_frames'
              )
            }}
          </th>
          <th>{{ $t('quota.weight') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr :key="`shot-quota-${shot.id}`" v-for="shot in shots">
          <td>{{ shot.full_name }}</td>
          <td>{{ getQuota(shot) }}</td>
          <td>{{ getWeight(shot) }}</td>
        </tr>
      </tbody>
    </table>

    <table-info
      :is-empty="!shots.length"
      :is-loading="isLoading"
      :is-error="isLoadingError"
      :cells="2"
      :with-thumbnail="false"
      :with-actions="false"
    />
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import { computed } from 'vue'
import { useStore } from 'vuex'

import { frameToSeconds } from '@/lib/video'

import TableInfo from '@/components/widgets/TableInfo.vue'

const store = useStore()

// Props
// --------------------------------------------------------------------------
const props = defineProps({
  shots: { type: Array, default: () => [] },
  isLoading: { type: Boolean, default: false },
  isLoadingError: { type: Boolean, default: false },
  countMode: { type: String, default: 'frames' }
})

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const productionMap = computed(() => store.getters.productionMap)

// Functions
// --------------------------------------------------------------------------

// On My tasks the shots span several productions, and the current one is
// whichever was opened last.
const getShotProduction = shot =>
  productionMap.value?.get(shot.project_id) || currentProduction.value

const getQuota = shot =>
  props.countMode === 'seconds'
    ? frameToSeconds(shot.nb_frames, getShotProduction(shot), shot)
    : shot.nb_frames

// the weights add up float errors, such as 1.1800000000000002
const getWeight = shot =>
  shot.weight == null ? '' : Math.round(shot.weight * 100) / 100
</script>

<style lang="scss" scoped>
.dark {
  .table {
    thead,
    tbody tr:nth-child(odd) {
      color: $white-grey;
      background: var(--background);
    }

    tbody tr:nth-child(even) {
      color: $white-grey;
      background: var(--background-alt);
    }

    thead th,
    thead:hover {
      color: $white-grey;
      background: var(--background);
      border-color: var(--border-alt);
    }

    tbody td {
      border-color: var(--border);
    }

    tbody tr:hover {
      color: $white-grey;
      background: $dark-grey-lightest;
    }
  }
}

tbody {
  tr:nth-child(even) {
    background: var(--background-alt);
  }

  tr:hover {
    background: $light-green-lightest;
  }
}
</style>
