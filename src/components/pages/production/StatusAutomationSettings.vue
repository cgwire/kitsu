<template>
  <div class="status-automation-settings">
    <div class="columns">
      <div class="column">
        <div
          class="flexrow mt1 mb1 add-status-automation"
          v-if="remainingAutomations.length > 0"
        >
          <combobox-status-automation
            class="flexrow-item selector"
            :aria-label="$t('status_automations.title')"
            :status-automations-list="remainingAutomations"
            v-model="automationToAdd"
          />
          <button class="button flexrow-item" @click="onAdd">
            {{ $t('main.add') }}
          </button>
        </div>

        <empty-section
          :text="$t('settings.production.empty_automation_list')"
          v-if="statusAutomations.length === 0"
        />

        <status-automation-list
          :entries="statusAutomations"
          :with-priority-warnings="withPriorityWarnings"
          @remove-clicked="onRemove"
          v-else
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'

import StatusAutomationList from '@/components/lists/StatusAutomationList.vue'
import ComboboxStatusAutomation from '@/components/widgets/ComboboxStatusAutomation.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  statusAutomations: { type: Array, default: () => [] },
  allStatusAutomations: { type: Array, default: () => [] },
  withPriorityWarnings: { type: Boolean, default: false }
})

const emit = defineEmits(['add', 'remove'])

// State
// --------------------------------------------------------------------------
const automationToAdd = ref(null)

// Computed
// --------------------------------------------------------------------------
const linkedIds = computed(
  () => new Set(props.statusAutomations.map(a => a.id))
)

const remainingAutomations = computed(() =>
  props.allStatusAutomations.filter(a => !linkedIds.value.has(a.id))
)

// Functions
// --------------------------------------------------------------------------
const resetSelection = () => {
  automationToAdd.value = remainingAutomations.value[0]?.id || null
}

const onAdd = () => {
  if (!automationToAdd.value) return
  emit('add', automationToAdd.value)
  resetSelection()
}

const onRemove = id => emit('remove', id)

// Watchers
// --------------------------------------------------------------------------
watch(remainingAutomations, resetSelection, { immediate: true })
</script>

<style lang="scss" scoped>
.column {
  overflow-y: initial;
}

.field {
  margin-bottom: 0;
}

// The headers are longer than their columns: kept on one line, they would push
// the last columns out of sight. The sentence column then needs its own width.
:deep(.datatable-head th) {
  white-space: normal;
}

:deep(.input-separator) {
  min-width: 170px;
}
</style>
