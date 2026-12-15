<template>
  <base-modal
    :active="active"
    :title="$t('comments.move_modal.title')"
    @cancel="$emit('cancel')"
  >
    <p class="explanation">
      {{ $t('comments.move_modal.intro') }}
    </p>

    <p class="no-target" v-if="targetTaskTypes.length === 0">
      <em>{{ $t('comments.move_modal.no_target') }}</em>
    </p>

    <form @submit.prevent v-else>
      <combobox-task-type
        :label="$t('comments.move_modal.target_label')"
        :task-type-list="targetTaskTypes"
        v-model="targetTaskTypeId"
      />
    </form>

    <modal-footer
      :confirm-label="$t('comments.move_modal.confirm')"
      :error-text="$t('comments.move_modal.error')"
      :is-disabled="!targetTaskTypeId"
      :is-error="isError"
      :is-loading="isLoading"
      @cancel="$emit('cancel')"
      @confirm="onConfirm"
    />
  </base-modal>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useStore } from 'vuex'

import BaseModal from '@/components/modals/BaseModal.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import ModalFooter from '@/components/modals/ModalFooter.vue'

const store = useStore()

const props = defineProps({
  active: { type: Boolean, default: false },
  sourceTask: { type: Object, default: null },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false }
})

const emit = defineEmits(['cancel', 'confirm'])

const targetTaskTypeId = ref('')

const taskMap = computed(() => store.getters.taskMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

const targetTasksByTypeId = computed(() => {
  const byType = new Map()
  // Closed, the modal still gets each task selected in the lists: reading
  // every task of the production there made each cell click slow.
  if (!props.active || !props.sourceTask) return byType
  for (const task of taskMap.value.values()) {
    if (
      task.entity_id === props.sourceTask.entity_id &&
      task.id !== props.sourceTask.id &&
      !byType.has(task.task_type_id)
    ) {
      byType.set(task.task_type_id, task)
    }
  }
  return byType
})

const targetTaskTypes = computed(() => {
  return [...targetTasksByTypeId.value.keys()]
    .map(id => taskTypeMap.value.get(id))
    .filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name))
})

const onConfirm = () => {
  const task = targetTasksByTypeId.value.get(targetTaskTypeId.value)
  if (!task) return
  emit('confirm', task.id)
}

watch(
  () => props.active,
  () => {
    targetTaskTypeId.value = targetTaskTypes.value[0]?.id || ''
  }
)
</script>

<style lang="scss" scoped>
.explanation {
  color: var(--text-alt);
  margin-bottom: var(--space-4);
}

.no-target {
  color: var(--text-alt);
  margin-bottom: var(--space-4);
  text-align: center;
}
</style>
