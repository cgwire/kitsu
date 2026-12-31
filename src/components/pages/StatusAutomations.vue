<template>
  <panel-layout class="status-automations">
    <template #tabs>
      <list-page-header
        data-tour="status-automations-header"
        :active-tab="activeTab"
        :tabs="tabs"
        :new-entry-label="$t('status_automations.new_status_automation')"
        :is-exportable="isActiveTab"
        @export-clicked="onExportClicked"
        @new-clicked="onNewClicked"
      />
    </template>
    <template #list>
      <status-automation-list
        data-tour="status-automations-list"
        :entries="statusAutomationsList"
        :is-editable="true"
        :is-loading="loading.list"
        :is-error="errors.list"
        :links="links"
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        @productions-clicked="onProductionsClicked"
      />
    </template>

    <edit-status-automation-modal
      data-tour="status-automations-form"
      :active="modals.edit"
      :error-details="editErrorMessage"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :status-automation-to-edit="statusAutomationToEdit"
      @cancel="modals.edit = false"
      @confirm="confirmEditStatusAutomation"
    />

    <linked-productions-modal
      :active="modals.productions"
      :links="links?.get(statusAutomationToShow?.id)"
      tab="statusAutomations"
      :title="$t('status_automations.productions_title')"
      @cancel="modals.productions = false"
    />

    <delete-modal
      :active="modals.del"
      :is-blocked="!!linksToDelete"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="
        linksToDelete
          ? $t('status_automations.delete_blocked_by_productions')
          : $t('status_automations.delete_text')
      "
      :error-text="$t('status_automations.delete_error')"
      :error-details="deleteErrorMessage"
      @cancel="modals.del = false"
      @confirm="confirmDeleteStatusAutomation"
    >
      <linked-productions
        :links="linksToDelete"
        tab="statusAutomations"
        v-if="linksToDelete"
      />
    </delete-modal>
  </panel-layout>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useHead } from '@unhead/vue'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { useLinkedProductions } from '@/composables/linkedProductions'
import { useListTour } from '@/composables/tours/list'
import csv from '@/lib/csv'
import {
  formatTaskStatuses,
  formatTrigger,
  getGuardStatusIds,
  getTrigger
} from '@/lib/statusautomations'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditStatusAutomationModal from '@/components/modals/EditStatusAutomationModal.vue'
import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'
import StatusAutomationList from '@/components/lists/StatusAutomationList.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()
const { links, loadLinks } = useLinkedProductions('status_automations')

// State

const activeTab = ref(route.query.tab || 'active')
const deleteErrorMessage = ref('')
const editErrorMessage = ref('')
const statusAutomationToDelete = ref(null)
const statusAutomationToEdit = ref(null)
const statusAutomationToShow = ref(null)
const modals = reactive({ edit: false, del: false, productions: false })
const loading = reactive({ edit: false, del: false, list: false })
const errors = reactive({ edit: false, del: false, list: false })

// Computed

const statusAutomations = computed(() => store.getters.statusAutomations)
const archivedStatusAutomations = computed(
  () => store.getters.archivedStatusAutomations
)
const linksToDelete = computed(() =>
  links.value?.get(statusAutomationToDelete.value?.id)
)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

const tabs = computed(() => [
  { name: 'active', label: t('main.active') },
  { name: 'archived', label: t('main.archived') }
])

const isActiveTab = computed(() => activeTab.value === 'active')

const statusAutomationsList = computed(() =>
  isActiveTab.value ? statusAutomations.value : archivedStatusAutomations.value
)

// Functions

const confirmEditStatusAutomation = form => {
  const statusAutomation = statusAutomationToEdit.value
  const isEdit = !!statusAutomation?.id
  if (isEdit) form.id = statusAutomation.id

  loading.edit = true
  errors.edit = false
  editErrorMessage.value = ''
  store
    .dispatch(isEdit ? 'editStatusAutomation' : 'newStatusAutomation', form)
    .then(() => {
      if (statusAutomation === statusAutomationToEdit.value) {
        modals.edit = false
      }
    })
    .catch(err => {
      console.error(err)
      // A late answer must not land on a modal reopened for another row.
      if (modals.edit && statusAutomation === statusAutomationToEdit.value) {
        // A 400 is Zou refusing the automation, with a message saying why.
        editErrorMessage.value =
          err?.status === 400 ? err.body?.message || '' : ''
        errors.edit = true
      }
    })
    .finally(() => {
      loading.edit = false
    })
}

const confirmDeleteStatusAutomation = () => {
  if (loading.del) return
  const statusAutomation = statusAutomationToDelete.value
  loading.del = true
  errors.del = false
  store
    .dispatch('deleteStatusAutomation', statusAutomation)
    .then(() => {
      if (statusAutomation === statusAutomationToDelete.value) {
        modals.del = false
      }
    })
    .catch(err => {
      console.error(err)
      // A late answer must not land on a modal reopened for another row.
      if (modals.del && statusAutomation === statusAutomationToDelete.value) {
        deleteErrorMessage.value = err.body?.message || ''
        errors.del = true
      }
    })
    .finally(() => {
      loading.del = false
    })
}

const onExportClicked = () => {
  const name = stringHelpers.slugify(t('status_automations.title'))
  const headers = [
    t('status_automations.fields.entity_type'),
    t('status_automations.fields.operator'),
    t('status_automations.fields.conditions'),
    t('status_automations.fields.out_field_type'),
    t('status_automations.fields.out_task_type'),
    t('status_automations.fields.out_task_status'),
    t('status_automations.fields.out_only_if_task_status_ids'),
    t('status_automations.fields.import_last_revision')
  ]
  const entries = [
    headers,
    ...statusAutomations.value.map(sa => [
      sa.entity_type,
      t(`status_automations.connectors.${getTrigger(sa).operator}`),
      formatTrigger(sa, {
        taskTypeMap: taskTypeMap.value,
        taskStatusMap: taskStatusMap.value
      }),
      sa.out_field_type === 'ready_for'
        ? t('status_automations.change_ready_for')
        : t('status_automations.change_status'),
      taskTypeMap.value.get(sa.out_task_type_id)?.name,
      sa.out_field_type === 'status'
        ? taskStatusMap.value.get(sa.out_task_status_id)?.short_name
        : undefined,
      sa.out_field_type === 'status'
        ? formatTaskStatuses(getGuardStatusIds(sa), taskStatusMap.value)
        : '',
      sa.import_last_revision
    ])
  ]
  csv.buildCsvFile(name, entries)
}

const onNewClicked = () => {
  statusAutomationToEdit.value = {}
  errors.edit = false
  editErrorMessage.value = ''
  modals.edit = true
}

const onEditClicked = sa => {
  statusAutomationToEdit.value = sa
  errors.edit = false
  editErrorMessage.value = ''
  modals.edit = true
}

const onDeleteClicked = sa => {
  statusAutomationToDelete.value = sa
  deleteErrorMessage.value = ''
  errors.del = false
  modals.del = true
  // The production settings may have changed since the page load.
  loadLinks()
}

const onProductionsClicked = sa => {
  statusAutomationToShow.value = sa
  modals.productions = true
}

// Watchers

watch(
  () => route.query.tab,
  tab => {
    activeTab.value = tab || 'active'
  }
)

// Lifecycle

onMounted(async () => {
  loadLinks()
  loading.list = true
  errors.list = false
  try {
    await store.dispatch('loadStatusAutomations')
  } catch {
    errors.list = true
  }
  loading.list = false
})

// Head

useHead({
  title: computed(() => `${t('status_automations.title')} - Kitsu`)
})
useHelpPage('guides/task-configuration/status-automation/')
useListTour({
  id: 'status-automations',
  isFormOpen: computed(() => modals.edit)
})
</script>
