<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="grab"></th>
            <th scope="col" class="short-name" data-skeleton="status">
              {{ $t('task_status.fields.short_name') }}
            </th>
            <th scope="col" class="name">
              {{ $t('task_status.fields.name') }}
            </th>
            <th scope="col" class="is-default">
              {{ $t('task_status.fields.is_default') }}
            </th>
            <th scope="col" class="is-wip">
              {{ $t('task_status.fields.is_wip') }}
            </th>
            <th scope="col" class="is-done">
              {{ $t('task_status.fields.is_done') }}
            </th>
            <th scope="col" class="is-retake">
              {{ $t('task_status.fields.is_retake') }}
            </th>
            <th scope="col" class="is-artist-allowed">
              {{ $t('task_status.fields.is_artist_allowed') }}
            </th>
            <th scope="col" class="is-client-allowed">
              {{ $t('task_status.fields.is_client_allowed') }}
            </th>
            <th scope="col" class="is-feedback-request">
              {{ $t('task_status.fields.is_feedback_request') }}
            </th>
            <th scope="col" class="has-text-centered" v-if="!hideProductions">
              {{ $t('productions.title') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>
        <draggable
          class="datatable-body"
          item-key="id"
          tag="tbody"
          :disabled="isPhone"
          @choose="onRowHeld"
          @end="updateTaskStatusPriorities"
          @start="onRowDragged"
          @unchoose="onRowReleased"
          v-if="!isLoading"
          v-model="taskStatuses"
        >
          <template #item="{ element: status }">
            <tr class="datatable-row task-status">
              <td class="grab">
                <grip-vertical-icon />
              </td>
              <task-status-cell
                class="short-name"
                :entry="status"
                :data-label="$t('task_status.fields.short_name')"
              />
              <td class="name card-head">
                {{ status.name }}
                <span :title="status.description" v-if="status.description">
                  <help-circle-icon class="icon is-small" />
                </span>
              </td>
              <boolean-cell
                class="is-default"
                :value="status.is_default"
                :data-label="$t('task_status.fields.is_default')"
              />
              <boolean-cell
                class="is-wip"
                :value="status.is_wip"
                :data-label="$t('task_status.fields.is_wip')"
              />
              <boolean-cell
                class="is-done"
                :value="status.is_done"
                :data-label="$t('task_status.fields.is_done')"
              />
              <boolean-cell
                class="is-retake"
                :value="status.is_retake"
                :data-label="$t('task_status.fields.is_retake')"
              />
              <boolean-cell
                class="is-artist-allowed"
                :value="status.is_artist_allowed"
                :data-label="$t('task_status.fields.is_artist_allowed')"
              />
              <boolean-cell
                class="is-client-allowed"
                :value="status.is_client_allowed"
                :data-label="$t('task_status.fields.is_client_allowed')"
              />
              <boolean-cell
                class="is-feedback-request"
                :value="status.is_feedback_request"
                :data-label="$t('task_status.fields.is_feedback_request')"
              />
              <linked-productions-cell
                :entry-id="status.id"
                :links="links"
                :title="$t('productions.usage.title', { name: status.name })"
                @productions-clicked="$emit('productions-clicked', status)"
                v-if="!hideProductions"
              />
              <row-actions-cell
                class="datatable-row-footer"
                :hide-delete="status.is_default === true || status.for_concept"
                @edit-clicked="$emit('edit-clicked', status)"
                @delete-clicked="$emit('delete-clicked', status)"
              />
            </tr>
          </template>
        </draggable>
      </table>

      <table-info
        :is-empty="!entries.length"
        :is-loading="isLoading"
        :is-error="isError"
        :cells="8"
        :with-thumbnail="false"
      />
    </div>

    <p
      class="has-text-centered nb-task-status"
      v-if="!isLoading && entries.length > 0"
    >
      {{ entries.length }}
      {{ $t('task_status.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import { GripVerticalIcon, HelpCircleIcon } from '@lucide/vue'
import { ref, watch } from 'vue'
import draggable from 'vuedraggable'

import { useDraggableRebuild } from '@/composables/draggableRebuild'
import { usePhoneLayout } from '@/composables/phoneLayout'

import BooleanCell from '@/components/cells/BooleanCell.vue'
import LinkedProductionsCell from '@/components/cells/LinkedProductionsCell.vue'
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TaskStatusCell from '@/components/cells/TaskStatusCell.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const { isPhone } = usePhoneLayout()

const props = defineProps({
  entries: { type: Array, default: () => [] },
  hideProductions: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  // The productions and templates of each row, see useLinkedProductions
  links: { type: Map, default: null }
})

const emit = defineEmits([
  'delete-clicked',
  'edit-clicked',
  'productions-clicked',
  'update-priorities'
])

// State

const taskStatuses = ref([...props.entries])

// Functions

// The list held during the drag may still show a status deleted meanwhile,
// whose save would fail.
const updateTaskStatusPriorities = () => {
  const entryIds = new Set(props.entries.map(entry => entry.id))
  emit(
    'update-priorities',
    taskStatuses.value
      .filter(status => entryIds.has(status.id))
      .map((status, index) => ({
        id: status.id,
        priority: index + 1
      }))
  )
}

const {
  rebuild: resetTaskStatuses,
  onRowHeld,
  onRowDragged,
  onRowReleased
} = useDraggableRebuild(() => {
  taskStatuses.value = [...props.entries]
})

// Watchers

watch(() => props.entries, resetTaskStatuses)
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  width: 200px;
  min-width: 200px;
}

.short-name {
  width: 150px;
  min-width: 150px;
}

.is-default,
.is-wip,
.is-done,
.is-retake,
.is-artist-allowed,
.is-client-allowed,
.is-feedback-request {
  text-align: center;
  width: 140px;
  min-width: 140px;
}

.task-status {
  cursor: grab;
}

.task-status[draggable='true'] {
  cursor: grabbing;
}

.grab {
  color: $grey;
  width: 30px;
}

@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  // Drag-and-drop is disabled on mobile, so reset the grab cursor.
  .task-status,
  .task-status[draggable='true'] {
    cursor: default;
  }
}
</style>
