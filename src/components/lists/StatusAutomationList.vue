<template>
  <div class="data-list">
    <div class="datatable-wrapper filler">
      <table class="datatable datatable--cards">
        <thead class="datatable-head">
          <tr>
            <th scope="col" class="name">
              {{ $t('status_automations.fields.entity_type') }}
            </th>
            <th scope="col" class="conditions">
              {{ $t('status_automations.fields.conditions') }}
            </th>
            <th scope="col" class="automation-type">
              {{ $t('status_automations.fields.out_field_type') }}
            </th>
            <th scope="col" class="out-task-type">
              {{ $t('status_automations.fields.out_task_type') }}
            </th>
            <th scope="col" class="out-task-status">
              {{ $t('status_automations.fields.out_task_status') }}
            </th>
            <th scope="col" class="guard">
              {{ $t('status_automations.fields.out_only_if_task_status_ids') }}
            </th>
            <th scope="col" class="import-last-revision">
              {{ $t('status_automations.fields.import_last_revision') }}
            </th>
            <th scope="col" class="has-text-centered" v-if="isEditable">
              {{ $t('productions.title') }}
            </th>
            <th scope="col" class="actions">&nbsp;</th>
          </tr>
        </thead>
        <tbody class="datatable-body" v-if="!isLoading">
          <tr
            class="datatable-row"
            :key="statusAutomation.id"
            v-for="statusAutomation in statusAutomations"
          >
            <td class="name entity-type card-head">
              <div class="flexrow">
                <span
                  class="flexrow-item"
                  :title="$t('status_automations.wrong_automation')"
                  v-if="
                    withPriorityWarnings &&
                    isStatusAutomationDisabled(statusAutomation)
                  "
                >
                  <alert-triangle-icon />
                </span>
                <span class="flexrow-item">
                  {{ statusAutomation.entityType }}
                </span>
              </div>
            </td>
            <td
              class="conditions"
              :data-label="$t('status_automations.fields.conditions')"
            >
              <status-automation-conditions
                :status-automation="statusAutomation"
                :with-priority-warnings="withPriorityWarnings"
              />
            </td>
            <td
              class="input-separator"
              :data-label="$t('status_automations.fields.out_field_type')"
            >
              {{
                statusAutomation.out_field_type === 'ready_for'
                  ? $t('status_automations.change_ready_for')
                  : $t('status_automations.change_status')
              }}
            </td>
            <task-type-cell
              class="out-task-type"
              :data-label="$t('status_automations.fields.out_task_type')"
              :task-type="getTaskType(statusAutomation.out_task_type_id)"
            />
            <task-status-cell
              class="out-task-status"
              :data-label="$t('status_automations.fields.out_task_status')"
              v-if="statusAutomation.out_field_type === 'status'"
              :entry="taskStatusMap.get(statusAutomation.out_task_status_id)"
            />
            <td class="name out-task-status" v-else></td>
            <td
              class="guard"
              :data-label="
                getGuardStatuses(statusAutomation).length > 0
                  ? $t('status_automations.fields.out_only_if_task_status_ids')
                  : null
              "
            >
              <div>
                <span
                  class="tag status-tag"
                  :key="taskStatus.id"
                  :style="{
                    background: backgroundColor(taskStatus),
                    color: color(taskStatus)
                  }"
                  v-for="taskStatus in getGuardStatuses(statusAutomation)"
                >
                  {{ taskStatus.short_name }}
                </span>
              </div>
            </td>
            <td
              class="import-last-revision"
              :data-label="$t('status_automations.fields.import_last_revision')"
            >
              {{ formatBoolean(statusAutomation.import_last_revision) }}
            </td>
            <linked-productions-cell
              :entry-id="statusAutomation.id"
              :links="links"
              :title="$t('status_automations.productions_title')"
              @productions-clicked="
                $emit('productions-clicked', statusAutomation)
              "
              v-if="isEditable"
            />
            <row-actions-cell
              class="datatable-row-footer"
              @edit-clicked="$emit('edit-clicked', statusAutomation)"
              @delete-clicked="$emit('delete-clicked', statusAutomation)"
              v-if="isEditable"
            />
            <td class="actions has-text-right" v-else>
              <button
                class="button"
                @click="$emit('remove-clicked', statusAutomation.id)"
              >
                {{ $t('main.remove') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>

      <table-info
        :is-empty="!entries.length"
        :is-loading="isLoading"
        :is-error="isError"
        :with-thumbnail="false"
      />
    </div>

    <p
      class="has-text-centered nb-status-automations"
      v-if="!isLoading && entries.length > 0"
    >
      {{ entries.length }}
      {{ $t('status_automations.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import { AlertTriangleIcon } from '@lucide/vue'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useTaskStatusStyle } from '@/composables/taskStatus'
import { getEntityTypeName, getGuardStatusIds } from '@/lib/statusautomations'

import LinkedProductionsCell from '@/components/cells/LinkedProductionsCell.vue'
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TaskStatusCell from '@/components/cells/TaskStatusCell.vue'
import TaskTypeCell from '@/components/cells/TaskTypeCell.vue'
import StatusAutomationConditions from '@/components/widgets/StatusAutomationConditions.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const { t, te } = useI18n()
const store = useStore()
const { backgroundColor, color } = useTaskStatusStyle()

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  entries: { type: Array, default: () => [] },
  isEditable: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  // The productions and templates of each row, see useLinkedProductions
  links: { type: Map, default: null },
  // The priorities of the current production: the production settings set
  // it, the admin page and the templates have no current production.
  withPriorityWarnings: { type: Boolean, default: false }
})

defineEmits([
  'delete-clicked',
  'edit-clicked',
  'productions-clicked',
  'remove-clicked'
])

// Computed
// --------------------------------------------------------------------------
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const getTaskType = computed(() => store.getters.getTaskType)
const isStatusAutomationDisabled = computed(
  () => store.getters.isStatusAutomationDisabled
)

const statusAutomations = computed(() =>
  props.entries.map(statusAutomation => ({
    ...statusAutomation,
    entityType: getEntityTypeName(statusAutomation.entity_type, { t, te })
  }))
)

// Functions
// --------------------------------------------------------------------------
const formatBoolean = value => (value ? t('main.yes') : t('main.no'))

// Called from the template: the task status map is filled in place, so a
// computed over it would keep its first read.
const getGuardStatuses = statusAutomation =>
  statusAutomation.out_field_type === 'status'
    ? getGuardStatusIds(statusAutomation)
        .map(taskStatusId => taskStatusMap.value.get(taskStatusId))
        .filter(Boolean)
    : []
</script>

<style lang="scss" scoped>
.datatable-body tr:first-child th,
.datatable-body tr:first-child td {
  border-top: 0;
}

.name {
  width: 120px;
  min-width: 120px;
}

td.name::first-letter {
  text-transform: uppercase;
}

.conditions {
  min-width: 260px;
}

.guard {
  min-width: 150px;
}

.guard .tag {
  margin: 0.2em;
}

.out-task-type {
  width: 150px;
  min-width: 150px;
}

.out-task-status {
  width: 150px;
  min-width: 150px;
}

.nb-status-automations {
  color: var(--text);
}

@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  // the cards zero the side margins of a tag: these ones come in a row
  .guard div {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    justify-content: flex-end;
  }
}
</style>
