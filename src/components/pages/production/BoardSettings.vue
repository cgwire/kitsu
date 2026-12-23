<template>
  <div class="board-settings">
    <empty-section
      :text="$t('settings.production.empty_board')"
      v-if="!taskStatuses?.length"
    />
    <table class="datatable" v-else>
      <thead>
        <tr>
          <th class="th-name">{{ $t('task_status.fields.name') }}</th>
          <th class="th-short-name">
            {{ $t('task_status.fields.short_name') }}
          </th>
          <th class="th-roles">
            {{ $t('board.settings.visible') }}
          </th>
        </tr>
      </thead>
      <tbody class="datatable-body">
        <template v-for="taskStatus in taskStatuses">
          <tr
            class="datatable-row task-status"
            :key="taskStatus.id"
            v-if="taskStatus"
          >
            <td class="name-full">{{ taskStatus.name }}</td>
            <td class="name">
              <validation-tag
                :is-static="true"
                :task="{ task_status_id: taskStatus.id }"
              />
            </td>
            <td class="roles">
              <boolean-field
                class="role-field"
                :key="`${taskStatus.id}-${role}`"
                :label="$t(`people.role.${role}`)"
                :model-value="String(isActiveRole(taskStatus.id, role))"
                @click="
                  value => onToggleRole(taskStatus.id, role, value === 'true')
                "
                v-for="role in availableRoles"
              />
              <button
                class="button"
                @click="onSelectAll(taskStatus.id)"
                v-if="
                  getActiveRoles(taskStatus.id).length < availableRoles.length
                "
              >
                {{ $t('board.settings.select_all') }}
              </button>
              <button
                class="button"
                @click="onUnselectAll(taskStatus.id)"
                v-else
              >
                {{ $t('board.settings.unselect_all') }}
              </button>
            </td>
          </tr>
        </template>
      </tbody>
    </table>
  </div>
</template>

<script setup>
import BooleanField from '@/components/widgets/BooleanField.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  taskStatuses: { type: Array, default: () => [] },
  rolesMap: { type: Object, default: () => ({}) }
})

const emit = defineEmits(['update-roles'])

// State
// --------------------------------------------------------------------------
const availableRoles = ['user', 'vendor', 'supervisor', 'manager', 'admin']

// Functions
// --------------------------------------------------------------------------
const getActiveRoles = taskStatusId => props.rolesMap[taskStatusId] || []

const isActiveRole = (taskStatusId, role) =>
  getActiveRoles(taskStatusId).includes(role)

const onToggleRole = (taskStatusId, role, active) => {
  const roles = getActiveRoles(taskStatusId)
  emit('update-roles', {
    taskStatusId,
    roles: active
      ? [...new Set([...roles, role])]
      : roles.filter(activeRole => activeRole !== role)
  })
}

const onSelectAll = taskStatusId => {
  emit('update-roles', { taskStatusId, roles: [...availableRoles] })
}

const onUnselectAll = taskStatusId => {
  emit('update-roles', { taskStatusId, roles: [] })
}
</script>

<style lang="scss" scoped>
.datatable th {
  color: var(--text);
  padding-left: 10px;
  padding-bottom: 5px;
}

.th-name {
  width: 200px;
}

.th-short-name {
  width: 120px;
}

.roles {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2);
  align-items: center;

  .role-field {
    margin: 0;
  }

  .button {
    border: 2px dashed transparent;
    border-radius: var(--radius-pill);
    color: var(--text-alt);
    background: none;
    font-size: var(--font-size-sm);
    font-weight: 500;
    height: 100%;
    padding: var(--space-2) var(--space-4);
    transition: var(--duration-slow) ease all;

    &:hover {
      color: $light-green;
      border-color: $light-green;
    }
  }
}
</style>
