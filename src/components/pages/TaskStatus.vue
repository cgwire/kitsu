<template>
  <panel-layout class="task-status">
    <template #tabs>
      <list-page-header
        data-tour="task-status-header"
        :active-tab="activeTab"
        :tabs="tabs"
        :new-entry-label="$t('task_status.new_task_status')"
        :is-exportable="isActiveTab"
        @export-clicked="onExportClicked"
        @new-clicked="onNewClicked"
      />
    </template>
    <template #list>
      <route-tabs
        :active-tab="entityTab"
        :tabs="entityTabs"
        route-key="entity"
      />

      <task-status-list
        data-tour="task-status-list"
        :entries="taskStatusList"
        :is-loading="loading.list"
        :is-error="errors.list"
        :links="links"
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        @productions-clicked="onProductionsClicked"
        @update-priorities="updatePriorities"
        v-if="entityTab === 'entities'"
      />
      <task-status-list
        data-tour="task-status-list"
        :entries="conceptStatusList"
        :is-loading="loading.list"
        :is-error="errors.list"
        hide-productions
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        @update-priorities="updatePriorities"
        v-if="entityTab === 'concepts'"
      />
    </template>

    <edit-task-status-modal
      data-tour="task-status-form"
      :active="modals.edit"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :task-status-to-edit="taskStatusToEdit"
      @cancel="modals.edit = false"
      @confirm="confirmEditTaskStatus"
    />

    <linked-productions-modal
      :active="modals.productions"
      :links="links?.get(taskStatusToShow?.id)"
      :nb-unrestricted="nbUnrestrictedToShow"
      tab="taskStatus"
      :title="$t('productions.usage.title', { name: taskStatusToShow?.name })"
      @cancel="modals.productions = false"
    />

    <delete-modal
      :active="modals.del"
      :is-blocked="!!linksToDelete"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="deleteErrorText"
      :error-details="deleteErrorMessage"
      @cancel="modals.del = false"
      @confirm="confirmDeleteTaskStatus"
    >
      <linked-productions
        :links="linksToDelete"
        tab="taskStatus"
        v-if="linksToDelete"
      />
    </delete-modal>
  </panel-layout>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { useLinkedProductions } from '@/composables/linkedProductions'
import { useTaskStatusTour } from '@/composables/tours/taskStatus'
import csv from '@/lib/csv'
import func from '@/lib/func'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import TaskStatusList from '@/components/lists/TaskStatusList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditTaskStatusModal from '@/components/modals/EditTaskStatusModal.vue'
import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'
import RouteTabs from '@/components/widgets/RouteTabs.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()
const { links, loadLinks, nbUnrestricted } =
  useLinkedProductions('task_statuses')

// State

const activeTab = ref('active')
const deleteErrorMessage = ref('')
const entityTab = ref('entities')
const taskStatusToDelete = ref(null)
const taskStatusToEdit = ref({ color: '#000000' })
const taskStatusToShow = ref(null)

const errors = reactive({ del: false, edit: false, list: false })
const loading = reactive({ del: false, edit: false, list: false })
const modals = reactive({ del: false, edit: false, productions: false })

// Computed

const archivedTaskStatus = computed(() => store.getters.archivedTaskStatus)
const taskStatus = computed(() => store.getters.taskStatus)

const isActiveTab = computed(() => activeTab.value === 'active')

const activeTaskStatuses = computed(() =>
  isActiveTab.value ? taskStatus.value : archivedTaskStatus.value
)

const taskStatusList = computed(() =>
  activeTaskStatuses.value
    .filter(status => !status.for_concept)
    .sort((a, b) => a.priority - b.priority)
)

const conceptStatusList = computed(() =>
  activeTaskStatuses.value
    .filter(status => status.for_concept)
    .sort((a, b) => a.priority - b.priority)
)

const tabs = computed(() => [
  { name: 'active', label: t('main.active') },
  { name: 'archived', label: t('main.archived') }
])

const entityTabs = computed(() => [
  { name: 'entities', label: t('entities.title') },
  { name: 'concepts', label: t('concepts.title') }
])

const linksToDelete = computed(() =>
  links.value?.get(taskStatusToDelete.value?.id)
)

// A production with no selection uses the active statuses only.
const nbUnrestrictedToShow = computed(() =>
  taskStatusToShow.value?.archived ? 0 : nbUnrestricted.value
)

const deleteText = computed(() => {
  const status = taskStatusToDelete.value
  if (!status) return ''
  const key = linksToDelete.value
    ? 'productions.usage.delete_blocked'
    : 'task_status.delete_text'
  return t(key, { name: status.name })
})

// Zou refuses to delete a status a status automation uses, and its message
// says so.
const deleteErrorText = computed(() =>
  deleteErrorMessage.value.includes('status automation')
    ? t('task_status.delete_blocked_by_automations')
    : t('task_status.delete_error')
)

// Functions

// Each status saves on its own: the statuses of a reorder wait for those of
// the previous one of the same list, so that two reorders never mix.
const saveStatusPriorities = taskStatuses =>
  func.runPromiseMapAsSeries(taskStatuses, status =>
    store.dispatch('updateTaskStatusPriority', status)
  )

const priorityQueues = new Map()

// The list rebuilds from the store after a drop: the new order goes there
// first, rather than with each saved status, which a failed save never sends.
const updatePriorities = taskStatuses => {
  taskStatuses.forEach(status => store.commit('EDIT_TASK_STATUS_END', status))
  const listKey = `${activeTab.value}-${entityTab.value}`
  if (!priorityQueues.has(listKey)) {
    priorityQueues.set(listKey, func.queueLatest(saveStatusPriorities))
  }
  return priorityQueues.get(listKey)(taskStatuses)
}

const confirmEditTaskStatus = async form => {
  loading.edit = true
  errors.edit = false
  try {
    if (taskStatusToEdit.value?.id) {
      await store.dispatch('saveTaskStatus', {
        ...form,
        id: taskStatusToEdit.value.id
      })
    } else {
      await store.dispatch('newTaskStatus', form)
    }
    modals.edit = false
  } catch (err) {
    console.error(err)
    errors.edit = true
  }
  loading.edit = false
}

const confirmDeleteTaskStatus = async () => {
  if (loading.del) return
  const status = taskStatusToDelete.value
  loading.del = true
  errors.del = false
  try {
    await store.dispatch('deleteTaskStatus', status)
    if (status === taskStatusToDelete.value) modals.del = false
  } catch (err) {
    console.error(err)
    // A late answer must not land on a modal reopened for another status.
    if (modals.del && status === taskStatusToDelete.value) {
      deleteErrorMessage.value = err.body?.message || ''
      errors.del = true
    }
  }
  loading.del = false
}

const onExportClicked = () => {
  const name = stringHelpers.slugify(t('task_status.title'))
  const headers = [
    t('main.type'),
    t('task_status.fields.name'),
    t('task_status.fields.short_name'),
    t('task_status.fields.description'),
    t('task_status.fields.color'),
    t('task_status.fields.is_default'),
    t('task_status.fields.is_wip'),
    t('task_status.fields.is_done'),
    t('task_status.fields.is_retake'),
    t('task_status.fields.is_artist_allowed'),
    t('task_status.fields.is_client_allowed'),
    t('task_status.fields.is_feedback_request')
  ]
  const rows = taskStatus.value.map(status => [
    status.type,
    status.name,
    status.short_name,
    status.description,
    status.color,
    status.is_default,
    status.is_wip,
    status.is_done,
    status.is_retake,
    status.is_artist_allowed,
    status.is_client_allowed,
    status.is_feedback_request
  ])
  csv.buildCsvFile(name, [headers, ...rows])
}

// A save can still fail after Cancel: its error is cleared on opening, not
// on closing.
const onNewClicked = () => {
  taskStatusToEdit.value = { color: '#000000' }
  errors.edit = false
  modals.edit = true
}

const onEditClicked = status => {
  taskStatusToEdit.value = status
  errors.edit = false
  modals.edit = true
}

const onDeleteClicked = status => {
  taskStatusToDelete.value = status
  deleteErrorMessage.value = ''
  errors.del = false
  modals.del = true
  // The production settings may have changed since the page load.
  loadLinks()
}

const onProductionsClicked = status => {
  taskStatusToShow.value = status
  modals.productions = true
}

// Watchers

watch(
  () => route.query,
  () => {
    activeTab.value = route.query.tab || 'active'
    entityTab.value = route.query.entity || 'entities'
  }
)

// Lifecycle

onMounted(() => {
  loadLinks()
  activeTab.value = route.query.tab || 'active'
  entityTab.value = route.query.entity || 'entities'
})

// Head

useHead({ title: computed(() => `${t('task_status.title')} - Kitsu`) })
useHelpPage('guides/task-configuration/managing-task-statuses/')
useTaskStatusTour({ isFormOpen: computed(() => modals.edit) })
</script>

<style lang="scss" scoped>
// Bulma sets the tabs apart from what follows: the panel already does
.task-status .tabs {
  margin-bottom: 0;
}

.help-tooltip {
  margin-left: var(--space-1);
  opacity: 0.5;
  transition: opacity var(--duration-slow) ease;

  &:hover {
    opacity: 1;
  }

  .icon.is-small {
    vertical-align: baseline;
  }
}
</style>
