<template>
  <div class="data-list">
    <div class="datatable-wrapper">
      <table class="datatable datatable--cards">
        <thead class="datatable-head" v-if="entries.length > 0">
          <tr>
            <th scope="col" class="grab"></th>
            <th scope="col" class="department">
              {{ $t('task_types.fields.department') }}
            </th>
            <th scope="col" class="name">
              {{ $t('task_types.fields.name') }}
            </th>
            <th scope="col" class="short_name">
              {{ $t('task_types.fields.short_name') }}
            </th>
            <th scope="col" class="allow-timelog">
              {{ $t('task_types.fields.allow_timelog') }}
            </th>
            <th scope="col" class="description">
              {{ $t('task_types.fields.description') }}
            </th>
            <th scope="col" class="actions"></th>
          </tr>
        </thead>

        <draggable
          class="datatable-body"
          item-key="id"
          tag="tbody"
          :disabled="isMobile"
          @choose="onRowHeld"
          @end="updatePriority"
          @start="onRowDragged"
          @unchoose="onRowReleased"
          v-model="items"
        >
          <template #item="{ element: taskType }">
            <tr class="datatable-row tasktype-item">
              <td class="grab">
                <grip-vertical-icon />
              </td>
              <td
                class="department"
                :data-label="
                  isEmpty(taskType.department_id)
                    ? null
                    : $t('task_types.fields.department')
                "
              >
                <department-name
                  :department="getDepartment(taskType.department_id)"
                  v-if="!isEmpty(taskType.department_id)"
                />
              </td>
              <task-type-cell class="name card-head" :task-type="taskType" />
              <td
                class="short_name"
                :data-label="
                  taskType.short_name
                    ? $t('task_types.fields.short_name')
                    : null
                "
              >
                {{ taskType.short_name }}
              </td>
              <boolean-cell
                class="allow-timelog"
                :value="taskType.allow_timelog"
                :data-label="$t('task_types.fields.allow_timelog')"
              />
              <td
                :data-label="
                  taskType.description
                    ? $t('task_types.fields.description')
                    : null
                "
              >
                {{ taskType.description }}
              </td>
              <row-actions-cell
                class="datatable-row-footer"
                @delete-clicked="$emit('delete-clicked', taskType)"
                @edit-clicked="$emit('edit-clicked', taskType)"
              />
            </tr>
          </template>
          <template #footer v-if="!entries.length">
            <tr class="empty">
              <th scope="rowgroup" colspan="7">
                <span class="text">
                  {{ $t('task_types.no_task_types') }}
                </span>
              </th>
            </tr>
          </template>
        </draggable>
      </table>
    </div>

    <table-info
      :is-loading="isLoading"
      :is-error="isError"
      :cells="4"
      :with-thumbnail="false"
    />

    <p class="has-text-centered nb-task-types" v-if="entries.length > 0">
      {{ entries.length }}
      {{ $t('task_types.number', { count: entries.length }) }}
    </p>
  </div>
</template>

<script setup>
import { GripVerticalIcon } from '@lucide/vue'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import draggable from 'vuedraggable'
import { useStore } from 'vuex'

import { useDraggableRebuild } from '@/composables/draggableRebuild'

import BooleanCell from '@/components/cells/BooleanCell.vue'
import RowActionsCell from '@/components/cells/RowActionsCell.vue'
import TaskTypeCell from '@/components/cells/TaskTypeCell.vue'
import DepartmentName from '@/components/widgets/DepartmentName.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const store = useStore()

// Props / Emits

const props = defineProps({
  entries: { type: Array, default: () => [] },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

const emit = defineEmits([
  'delete-clicked',
  'edit-clicked',
  'update-priorities'
])

// State

const isMobile = ref(false)
const items = ref([])

// Functions

const getDepartment = id => store.getters.getDepartment(id)

const isEmpty = value => value === undefined || value === null || value === ''

// The list held during the drag may still show a task type deleted
// meanwhile, which the page would put back in the store.
const updatePriority = () => {
  const entryIds = new Set(props.entries.map(entry => entry.id))
  const forms = items.value
    .filter(item => entryIds.has(item.id))
    .map((item, index) => {
      const priority = index + 1
      item.priority = priority
      return { id: item.id, name: item.name, priority: String(priority) }
    })
  emit('update-priorities', forms)
}

const {
  rebuild: resetItems,
  onRowHeld,
  onRowDragged,
  onRowReleased
} = useDraggableRebuild(() => {
  items.value = JSON.parse(JSON.stringify(props.entries))
})

// Watchers

watch(() => props.entries, resetItems, { deep: true, immediate: true })

// Lifecycle

const updateIsMobile = () => {
  isMobile.value = window.innerWidth <= 768
}

onMounted(() => {
  updateIsMobile()
  window.addEventListener('resize', updateIsMobile)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateIsMobile)
})
</script>

<style lang="scss" scoped>
.department {
  width: 200px;
  min-width: 200px;
}

.name {
  width: 300px;
  min-width: 300px;
}

.short_name {
  width: 200px;
  min-width: 200px;
}

.allow-timelog {
  width: 100px;
  min-width: 100px;
  text-align: center;
}

.actions {
  min-width: 100px;
}

.tasktype-item {
  cursor: grab;
}

.tasktype-item[draggable='true'] {
  cursor: grabbing;
}

.grab {
  color: $grey;
  width: 30px;
}

.empty {
  th {
    font-size: 1.2rem;
    padding-top: 30px;
    text-align: center;
  }
  span {
    color: var(--text);
    font-weight: normal;
    font-style: italic;
  }
}

.data-list {
  margin-top: 0;
}

// a tablet has no room for the first column of the desktop
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .name {
    min-width: 200px;
    width: 200px;
  }
}

@media screen and (max-width: 768px) {
  .datatable-wrapper {
    background: transparent;
    border: 0;
    overflow-x: visible;
  }

  // a header cell does not wrap: the message ran from edge to edge. As
  // blocks, the row and its cell take the width of the cards.
  .empty,
  .empty th {
    display: block;
  }

  .empty th {
    font-size: 1rem;
    white-space: normal;
  }

  // Drag-and-drop is disabled on mobile, so reset the grab cursor.
  .tasktype-item,
  .tasktype-item[draggable='true'] {
    cursor: default;
  }
}
</style>
