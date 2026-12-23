<template>
  <base-modal
    :active="active"
    :title="$t('shots.history')"
    @cancel="$emit('cancel')"
  >
    <table class="table">
      <thead class="table-header">
        <tr>
          <th class="date">{{ $t('main.date') }}</th>
          <th class="name">{{ $t('shots.fields.name') }}</th>
          <th class="frame-in">{{ $t('shots.fields.frame_in') }}</th>
          <th class="frame-out">{{ $t('shots.fields.frame_out') }}</th>
          <th class="person table-filler">
            {{ $t('shots.fields.person') }}
          </th>
        </tr>
      </thead>
    </table>

    <div class="table-body" v-if="!isLoading">
      <table class="table">
        <tbody class="table-body">
          <tr
            class="shot-version"
            :key="version.id"
            v-for="version in versions"
          >
            <td class="date">
              {{ formatDate(version.created_at) }}
            </td>
            <td class="name">
              {{ version.name }}
            </td>
            <td class="frame-in">
              {{ version.data.frame_in }}
            </td>
            <td class="frame-out">
              {{ version.data.frame_out }}
            </td>
            <td class="person table-filler">
              {{ getPersonFullName(version.person_id) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <table-info :is-loading="isLoading" :is-error="isError" />
    <p class="empty-text" v-if="!isLoading && !isError && !versions.length">
      {{ $t('main.empty_list') }}
    </p>

    <div class="has-text-right modal-footer">
      <button @click="$emit('cancel')" class="button is-link">
        {{ $t('main.cancel') }}
      </button>
    </div>
  </base-modal>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useStore } from 'vuex'

import { formatDate as formatDateBase } from '@/lib/time'

import BaseModal from '@/components/modals/BaseModal.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const store = useStore()

// Props / Emits

const props = defineProps({
  active: { type: Boolean, default: false },
  shot: { type: Object, default: () => ({}) }
})

defineEmits(['cancel'])

// State

const isError = ref(false)
const isLoading = ref(false)
const versions = ref([])

// Computed

const personMap = computed(() => store.getters.personMap)
const dateFormat = computed(() => store.getters.dateFormat)
const use12HourClock = computed(() => store.getters.use12HourClock)

// Functions

const formatDate = date =>
  formatDateBase(date, dateFormat.value, use12HourClock.value)

const getPersonFullName = personId =>
  personMap.value.get(personId)?.full_name || ''

const reset = () => {
  versions.value = []
  isError.value = false
  isLoading.value = false
}

const loadData = async () => {
  isError.value = false
  isLoading.value = true
  try {
    versions.value = await store.dispatch('loadShotHistory', props.shot.id)
  } catch (err) {
    console.error(err)
    isError.value = true
  }
  isLoading.value = false
}

// Watchers

watch(
  () => props.active,
  active => {
    if (active) {
      reset()
      loadData()
    }
  }
)

// Lifecycle

onMounted(reset)
</script>

<style lang="scss" scoped>
.dark {
  .table {
    th {
      color: $white;
    }
  }

  .table tr:nth-child(odd) {
    color: $white-grey;
    background: $dark-grey-2;
  }

  .table tr:nth-child(even) {
    color: $white-grey;
    background: $dark-grey-lightmore;
  }
}

.modal .table {
  margin-bottom: 0;
}

.modal-footer {
  margin-top: var(--space-4);
}

.table tr .date {
  min-width: 160px;
  max-width: 160px;
  width: 160px;
}

.name {
  min-width: 160px;
  width: 160px;
}

.frame-out,
.frame-in {
  min-width: 80px;
  width: 80px;
}

td.person {
  font-size: var(--font-size-2xs);
  padding-top: var(--space-2);
}

.table-filler {
  width: 100%;
}
</style>
