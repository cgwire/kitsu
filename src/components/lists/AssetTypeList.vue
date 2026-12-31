<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards datatable--tablet-name">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name">
              {{ $t('asset_types.fields.name') }}
            </th>
            <th scope="col" class="short-name">
              {{ $t('asset_types.fields.short_name') }}
            </th>
            <th scope="col" class="task-types">
              {{ $t('asset_types.fields.task_types') }}
            </th>
            <th scope="col" class="has-text-centered">
              {{ $t('productions.title') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading && entries.length">
          <tr class="datatable-row" v-for="entry in entries" :key="entry.id">
            <td class="name card-head">
              {{ entry.name }}
              <span :title="entry.description" v-if="entry.description">
                <help-circle-icon class="icon is-small" />
              </span>
            </td>
            <td
              class="short-name"
              :data-label="
                entry.short_name ? $t('asset_types.fields.short_name') : null
              "
            >
              {{ entry.short_name }}
            </td>
            <td
              class="task-types"
              :data-label="$t('asset_types.fields.task_types')"
              v-if="entry.task_types?.length"
            >
              <div>
                <span
                  :key="taskType.id"
                  class="task-type-name flexrow-item"
                  v-for="taskType in sortedTaskTypes(entry.task_types)"
                >
                  <task-type-name :task-type="taskType" v-if="taskType.id" />
                </span>
              </div>
            </td>
            <td
              class="task-types"
              :data-label="$t('asset_types.fields.task_types')"
              v-else
            >
              {{ $t('asset_types.include_all') }}
            </td>
            <linked-productions-cell
              :entry-id="entry.id"
              :links="links"
              :title="$t('productions.usage.title', { name: entry.name })"
              @productions-clicked="$emit('productions-clicked', entry)"
            />
            <row-actions-cell
              class="datatable-row-footer"
              @edit-clicked="$emit('edit-clicked', entry)"
              @delete-clicked="$emit('delete-clicked', entry)"
            />
          </tr>
        </tbody>
      </table>

      <table-info
        :is-empty="!entries.length"
        :is-loading="isLoading"
        :is-error="isError"
        :cells="2"
        :with-thumbnail="false"
      />
    </div>

    <p
      class="has-text-centered nb-asset-types"
      v-if="!isLoading && entries.length > 0"
    >
      {{ entries.length }}
      {{ $t('asset_types.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import { HelpCircleIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useStore } from 'vuex'

import { sortTaskTypes } from '@/lib/sorting'

import LinkedProductionsCell from '@/components/cells/LinkedProductionsCell.vue'
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const store = useStore()

defineProps({
  entries: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  // The productions and templates of each row, see useLinkedProductions
  links: { type: Map, default: null }
})

defineEmits(['delete-clicked', 'edit-clicked', 'productions-clicked'])

// Computed

const taskTypeMap = computed(() => store.getters.taskTypeMap)

// Functions

const sortedTaskTypes = taskTypeIds => {
  const taskTypes =
    taskTypeIds
      ?.map(taskTypeId => taskTypeMap.value.get(taskTypeId))
      .filter(Boolean) ?? []
  return sortTaskTypes(taskTypes)
}
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  width: 300px;
  padding: var(--space-4);
}

@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  // right-aligned on a card: the gap moves to the left of each task type
  .task-type-name {
    display: inline-block;
    margin: 0 0 var(--space-1) var(--space-2);
  }
}
</style>
