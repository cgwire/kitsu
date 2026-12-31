<template>
  <panel-layout class="task-types">
    <template #tabs>
      <list-page-header
        data-tour="task-type-header"
        :active-tab="activeTab"
        :tabs="tabs"
        :new-entry-label="$t('task_types.new_task_type')"
        :is-exportable="isActiveTab"
        @export-clicked="onExportClicked"
        @new-clicked="onNewClicked"
      />
    </template>
    <template #list>
      <route-tabs
        data-tour="task-type-entities"
        :active-tab="entityTab"
        :tabs="entityTabs"
        route-key="entity"
      />

      <task-type-list
        data-tour="task-type-list"
        :entries="listTaskTypes"
        :is-loading="loading.taskTypes || loading.departments"
        :is-error="errors.taskTypes || errors.departments"
        :links="links"
        @update-priorities="updatePriorities"
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        @productions-clicked="onProductionsClicked"
      />
    </template>

    <edit-task-type-modal
      data-tour="task-type-form"
      :active="modals.edit"
      :for-entity="forEntity"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :task-type-to-edit="taskTypeToEdit"
      @cancel="modals.edit = false"
      @confirm="confirmEditTaskType"
    />

    <linked-productions-modal
      :active="modals.productions"
      :links="links?.get(taskTypeToShow?.id)"
      :nb-unrestricted="nbUnrestricted"
      :section="entityTab"
      tab="taskTypes"
      :title="$t('productions.usage.title', { name: taskTypeToShow?.name })"
      @cancel="modals.productions = false"
    />

    <delete-modal
      :active="modals.del"
      :is-blocked="isBlockedByTemplates"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="deleteErrorText"
      :error-details="deleteErrorMessage"
      :delete-button-text="deleteButtonText"
      @cancel="modals.del = false"
      @confirm="confirmDeleteTaskType"
    >
      <linked-productions
        :links="linksToDelete"
        :section="entityTab"
        tab="taskTypes"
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
import { useTaskTypesTour } from '@/composables/tours/taskTypes'
import csv from '@/lib/csv'
import func from '@/lib/func'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import TaskTypeList from '@/components/lists/TaskTypeList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'
import RouteTabs from '@/components/widgets/RouteTabs.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()
const { links, loadLinks, nbUnrestricted } = useLinkedProductions('task_types')

// State

const activeTab = ref('active')
const entityTab = ref('assets')
const taskTypeToDelete = ref({ color: '#999999' })
const taskTypeToEdit = ref(null)
const taskTypeToShow = ref(null)
const deleteBlockedBy = ref('')
const deleteErrorMessage = ref('')

const errors = reactive({
  taskTypes: false,
  departments: false,
  edit: false,
  del: false
})
const loading = reactive({
  taskTypes: false,
  departments: false,
  edit: false,
  del: false
})
const modals = reactive({ del: false, edit: false, productions: false })

// Computed

const archivedTaskTypes = computed(() => store.getters.archivedTaskTypes)
const departmentMap = computed(() => store.getters.departmentMap)
const taskTypes = computed(() => store.getters.taskTypes)

const isActiveTab = computed(() => activeTab.value === 'active')

const forEntity = computed(() =>
  stringHelpers.capitalize(entityTab.value.slice(0, -1))
)

const listTaskTypes = computed(() => {
  const source = isActiveTab.value ? taskTypes.value : archivedTaskTypes.value
  const entity = entityTab.value.slice(0, -1)
  return source.filter(taskType => taskType.for_entity.toLowerCase() === entity)
})

const tabs = computed(() => [
  { name: 'active', label: t('main.active') },
  { name: 'archived', label: t('main.archived') }
])

const entityTabs = computed(() => [
  { name: 'assets', label: t('assets.title') },
  { name: 'shots', label: t('shots.title') },
  { name: 'sequences', label: t('sequences.title') },
  { name: 'episodes', label: t('episodes.title') },
  { name: 'edits', label: t('edits.title') }
])

const allLinksToDelete = computed(() =>
  links.value?.get(taskTypeToDelete.value?.id)
)

const isBlockedByTemplates = computed(
  () => !!allLinksToDelete.value?.templates.length
)

// Zou detaches a task type from the productions, never from the templates:
// the user has to visit the templates only.
const linksToDelete = computed(() =>
  isBlockedByTemplates.value
    ? { ...allLinksToDelete.value, open: [], closed: [] }
    : allLinksToDelete.value
)

const deleteText = computed(() => {
  const taskType = taskTypeToDelete.value
  if (!taskType) return ''
  if (isBlockedByTemplates.value) {
    return t('task_types.delete_blocked_by_templates', { name: taskType.name })
  }
  const key = linksToDelete.value
    ? 'task_types.delete_detach_text'
    : 'task_types.delete_text'
  return t(key, { name: taskType.name })
})

// Zou refuses to delete a task type still attached to schedule items or
// productions unless force is passed, and force does not help with
// remaining tasks or status automations. The known productions ask for it
// up front, the server message says which other case it is.
const isDetachNeeded = computed(
  () => !!linksToDelete.value || deleteBlockedBy.value === 'links'
)

const deleteErrorText = computed(() => {
  const explanations = {
    automations: 'task_types.delete_blocked_by_automations',
    links: 'task_types.delete_blocked_by_links',
    tasks: 'task_types.delete_blocked_by_tasks'
  }
  return t(explanations[deleteBlockedBy.value] || 'task_types.delete_error')
})

const deleteButtonText = computed(() =>
  isDetachNeeded.value ? t('task_types.delete_force') : ''
)

// Functions

const confirmEditTaskType = async form => {
  loading.edit = true
  errors.edit = false
  try {
    if (taskTypeToEdit.value?.id) {
      await store.dispatch('editTaskType', {
        ...form,
        id: taskTypeToEdit.value.id
      })
    } else {
      await store.dispatch('newTaskType', form)
    }
    modals.edit = false
  } catch (err) {
    console.error(err)
    errors.edit = true
  }
  loading.edit = false
}

// Zou's refusal names the force flag when detaching would unblock the
// deletion; a foreign key error means tasks still use the type.
const getDeleteBlocker = message => {
  if (message.includes('status automation')) return 'automations'
  if (message.includes('force=true')) return 'links'
  return message.includes('referencing') ? 'tasks' : ''
}

const confirmDeleteTaskType = async () => {
  if (loading.del) return
  const taskType = taskTypeToDelete.value
  loading.del = true
  errors.del = false
  try {
    await store.dispatch('deleteTaskType', {
      taskType,
      force: isDetachNeeded.value
    })
    if (taskType === taskTypeToDelete.value) modals.del = false
  } catch (err) {
    console.error(err)
    // A late answer must not land on a modal reopened for another type.
    if (modals.del && taskType === taskTypeToDelete.value) {
      deleteErrorMessage.value = err.body?.message || ''
      deleteBlockedBy.value = getDeleteBlocker(deleteErrorMessage.value)
      errors.del = true
    }
  }
  loading.del = false
}

// The saves never cross on the server.
const savePriorities = func.queueLatest(taskTypeIds =>
  store.dispatch('reorderTaskTypes', taskTypeIds)
)

const updatePriorities = forms => {
  forms.forEach(form => store.commit('EDIT_TASK_TYPE_END', form))
  return savePriorities(forms.map(form => form.id))
}

const onExportClicked = () => {
  const name = stringHelpers.slugify(t('task_types.title'))
  const headers = [
    t('main.type'),
    t('task_types.fields.dedicated_to'),
    t('task_types.fields.department'),
    t('task_types.fields.name'),
    t('task_types.fields.description'),
    t('task_types.fields.color'),
    t('task_types.fields.allow_timelog')
  ]
  const rows = taskTypes.value.map(taskType => [
    taskType.type,
    taskType.for_entity,
    departmentMap.value.get(taskType.department_id)?.name,
    taskType.name,
    taskType.description,
    taskType.color,
    taskType.allow_timelog
  ])
  csv.buildCsvFile(name, [headers, ...rows])
}

// A save can still fail after Cancel: its error is cleared on opening, not
// on closing.
const onNewClicked = () => {
  taskTypeToEdit.value = { color: '#999999' }
  errors.edit = false
  modals.edit = true
}

const onEditClicked = taskType => {
  taskTypeToEdit.value = taskType
  errors.edit = false
  modals.edit = true
}

const onDeleteClicked = taskType => {
  taskTypeToDelete.value = taskType
  deleteBlockedBy.value = ''
  deleteErrorMessage.value = ''
  errors.del = false
  modals.del = true
  // The settings may have changed since the page load.
  loadLinks()
}

const onProductionsClicked = taskType => {
  taskTypeToShow.value = taskType
  modals.productions = true
}

// Watchers

watch(
  () => route.query,
  () => {
    activeTab.value = route.query.tab || 'active'
    entityTab.value = route.query.entity || 'assets'
  }
)

// Lifecycle

onMounted(async () => {
  activeTab.value = route.query.tab || 'active'
  entityTab.value = route.query.entity || 'assets'
  loadLinks()

  loading.departments = true
  errors.departments = false
  try {
    await store.dispatch('loadDepartments')
  } catch (err) {
    console.error(err)
    errors.departments = true
  }
  loading.departments = false

  loading.taskTypes = true
  errors.taskTypes = false
  try {
    await store.dispatch('loadTaskTypes')
  } catch (err) {
    console.error(err)
    errors.taskTypes = true
  }
  loading.taskTypes = false
})

// Head

useHead({ title: computed(() => `${t('task_types.title')} - Kitsu`) })
useHelpPage('guides/task-configuration/managing-task-types/')
useTaskTypesTour({
  isReady: computed(() => !loading.taskTypes && !loading.departments),
  entityTab,
  isFormOpen: computed(() => modals.edit)
})
</script>

<style lang="scss" scoped>
// Bulma sets the tabs apart from what follows: the panel already does
.task-types .tabs {
  margin-bottom: 0;
}
</style>
