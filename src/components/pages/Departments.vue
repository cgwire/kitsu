<template>
  <panel-layout class="departments">
    <template #tabs>
      <list-page-header
        data-tour="departments-header"
        :active-tab="activeTab"
        :tabs="tabs"
        :new-entry-label="$t('departments.new_departments')"
        :is-exportable="isActiveTab"
        @export-clicked="onExportClicked"
        @new-clicked="onNewClicked"
      />
    </template>
    <template #list>
      <department-list
        data-tour="departments-list"
        :entries="departmentList"
        :is-loading="loading.departments"
        :is-error="isListError"
        :linked-hardware-items="linkedHardwareItems"
        :linked-software-licenses="linkedSoftwareLicenses"
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        v-if="activeTab === 'active' || activeTab === 'archived'"
      />

      <table-info is-error v-if="isLinksError" />
      <error-text :text="linkErrorText" v-if="linkErrorText" />
      <department-links
        :is-linked-items-unknown="isLinkedItemsUnknown"
        :linked-items="linkedItems"
        :items="items"
        @link-item="onLinkItem"
        @unlink-item="onUnlinkItem"
        v-if="
          activeTab === 'linked-hardware' || activeTab === 'linked-software'
        "
      />
    </template>

    <edit-departments-modal
      data-tour="departments-form"
      :active="modals.edit"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :department-to-edit="departmentToEdit"
      @cancel="modals.edit = false"
      @confirm="confirmEditDepartment"
    />

    <delete-modal
      :active="modals.del"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="$t('departments.delete_error')"
      @cancel="modals.del = false"
      @confirm="confirmDeleteDepartment"
    />
  </panel-layout>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { useListTour } from '@/composables/tours/list'
import csv from '@/lib/csv'
import { logRequestFailure } from '@/lib/errors'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import DepartmentList from '@/components/lists/DepartmentList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditDepartmentsModal from '@/components/modals/EditDepartmentsModal.vue'
import DepartmentLinks from '@/components/pages/departments/DepartmentLinks.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

// State

const activeTab = ref('active')
const departmentToDelete = ref(null)
const departmentToEdit = ref(null)
const linkedHardwareItems = ref({})
const linkedSoftwareLicenses = ref({})
// The refused link changes of the tab shown, as
// { departmentId, itemId, name, change }.
const refusedLinks = ref([])
// The overlapping saves of a tab make one change, as for the cells of the
// lists.
const linkChanges = {
  'linked-hardware': { change: 0, nbPending: 0 },
  'linked-software': { change: 0, nbPending: 0 }
}
// The saves of a link still waiting for Zou, by tab, department and item,
// with the state Zou took last: once they have all answered, the link shows
// that state, as the bars of the schedules do.
const linkSavesInFlight = new Map()

const errors = reactive({
  del: false,
  departments: false,
  edit: false,
  hardwareItems: false,
  linkedHardwareItems: false,
  linkedSoftwareLicenses: false,
  softwareLicenses: false
})
const loading = reactive({ del: false, departments: false, edit: false })
const modals = reactive({ del: false, edit: false })

// Computed

const archivedDepartments = computed(() => store.getters.archivedDepartments)
const departments = computed(() => store.getters.departments)
const hardwareItems = computed(() => store.getters.hardwareItems)
const softwareLicenses = computed(() => store.getters.softwareLicenses)

const isActiveTab = computed(() => activeTab.value === 'active')

const tabs = computed(() => [
  { name: 'active', label: t('main.active') },
  { name: 'archived', label: t('main.archived') },
  { name: 'linked-hardware', label: t('departments.linked_hardware') },
  { name: 'linked-software', label: t('departments.linked_software') }
])

const departmentList = computed(() =>
  isActiveTab.value ? departments.value : archivedDepartments.value
)

const deleteText = computed(() =>
  departmentToDelete.value
    ? t('departments.delete_text', { name: departmentToDelete.value.name })
    : ''
)

const linkedItems = computed(() =>
  activeTab.value === 'linked-hardware'
    ? linkedHardwareItems.value
    : linkedSoftwareLicenses.value
)

const items = computed(() =>
  activeTab.value === 'linked-hardware'
    ? hardwareItems.value
    : softwareLicenses.value
)

// The list shows the linked items too: without them, its columns would
// read as nothing linked.
const isListError = computed(
  () =>
    errors.departments ||
    errors.linkedHardwareItems ||
    errors.linkedSoftwareLicenses
)

const isLinkedItemsUnknown = computed(
  () =>
    loading.departments ||
    (activeTab.value === 'linked-hardware'
      ? errors.linkedHardwareItems
      : errors.linkedSoftwareLicenses)
)

const linkErrorText = computed(() => {
  const refusals = refusedLinks.value
  if (refusals.length > 1) return t('main.cells_save_error')
  if (refusals.length === 0) return ''
  return t('main.cell_save_error', { name: refusals[0].name })
})

const isLinksError = computed(() => {
  if (activeTab.value === 'linked-hardware') {
    return errors.hardwareItems || errors.linkedHardwareItems
  }
  if (activeTab.value === 'linked-software') {
    return errors.softwareLicenses || errors.linkedSoftwareLicenses
  }
  return false
})

// Functions

const onExportClicked = () => {
  const name = stringHelpers.slugify(t('departments.title'))
  const headers = [
    t('main.type'),
    t('departments.fields.name'),
    t('departments.fields.color')
  ]
  const rows = departments.value.map(department => [
    department.type,
    department.name,
    department.color
  ])
  csv.buildCsvFile(name, [headers, ...rows])
}

// A save or a deletion can still fail after Cancel: its error is cleared on
// opening, not on closing.
const onNewClicked = () => {
  departmentToEdit.value = { name: '', color: '#999999' }
  errors.edit = false
  modals.edit = true
}

const onEditClicked = department => {
  departmentToEdit.value = department
  errors.edit = false
  modals.edit = true
}

const onDeleteClicked = department => {
  departmentToDelete.value = department
  errors.del = false
  modals.del = true
}

const confirmEditDepartment = async form => {
  loading.edit = true
  errors.edit = false
  try {
    if (departmentToEdit.value?.id) {
      await store.dispatch('editDepartment', {
        ...form,
        id: departmentToEdit.value.id
      })
    } else {
      await store.dispatch('newDepartment', form)
    }
    modals.edit = false
  } catch (err) {
    console.error(err)
    errors.edit = true
  }
  loading.edit = false
}

const confirmDeleteDepartment = async () => {
  loading.del = true
  errors.del = false
  try {
    await store.dispatch('deleteDepartment', departmentToDelete.value)
    modals.del = false
  } catch (err) {
    console.error(err)
    errors.del = true
  }
  loading.del = false
}

const linkSaves = {
  'linked-hardware': {
    idKey: 'hardwareItemId',
    items: hardwareItems,
    link: 'linkHardwareItem',
    links: linkedHardwareItems,
    unlink: 'unlinkHardwareItem'
  },
  'linked-software': {
    idKey: 'softwareLicenseId',
    items: softwareLicenses,
    link: 'linkSoftwareLicense',
    links: linkedSoftwareLicenses,
    unlink: 'unlinkSoftwareLicense'
  }
}

const saveLink = async ({ itemId, departmentId }, isLinked) => {
  const tab = activeTab.value
  const save = linkSaves[tab]
  if (!save) return
  const { links } = save
  const item = (isLinked ? save.items.value : links.value[departmentId]).find(
    i => i.id === itemId
  )
  const setLinked = linked => {
    const others = (links.value[departmentId] || []).filter(
      i => i.id !== itemId
    )
    links.value[departmentId] = linked ? [...others, item] : others
  }
  const isOther = refusal =>
    refusal.departmentId !== departmentId || refusal.itemId !== itemId
  // An answer that comes after the tab was left must not touch the line of
  // the tab now shown.
  const setRefusals = refusals => {
    if (activeTab.value === tab) refusedLinks.value = refusals
  }
  const changes = linkChanges[tab]
  if (changes.nbPending === 0) changes.change += 1
  const { change } = changes
  changes.nbPending += 1
  const key = `${tab} ${departmentId} ${itemId}`
  if (!linkSavesInFlight.has(key)) {
    linkSavesInFlight.set(key, {
      nbSaves: 0,
      nbPending: 0,
      kept: {
        index: 0,
        isLinked: (links.value[departmentId] || []).some(i => i.id === itemId)
      }
    })
  }
  const saves = linkSavesInFlight.get(key)
  saves.nbSaves += 1
  saves.nbPending += 1
  const index = saves.nbSaves
  setLinked(isLinked)
  try {
    await store.dispatch(isLinked ? save.link : save.unlink, {
      departmentId,
      [save.idKey]: itemId
    })
    if (index > saves.kept.index) saves.kept = { index, isLinked }
  } catch (err) {
    logRequestFailure(err)
  } finally {
    changes.nbPending -= 1
    saves.nbPending -= 1
    if (saves.nbPending === 0) {
      linkSavesInFlight.delete(key)
      if (saves.kept.index === saves.nbSaves) {
        // Within its change, a save only answers for its own link.
        setRefusals(
          refusedLinks.value.filter(
            refusal => refusal.change === change && isOther(refusal)
          )
        )
      } else {
        setLinked(saves.kept.isLinked)
        setRefusals([
          ...refusedLinks.value.filter(isOther),
          { departmentId, itemId, name: item.name, change }
        ])
      }
    }
  }
}

const onLinkItem = event => saveLink(event, true)

const onUnlinkItem = event => saveLink(event, false)

// Watchers

watch(
  () => route.query.tab,
  tab => {
    activeTab.value = tab || 'active'
    refusedLinks.value = []
  }
)

// Lifecycle

onMounted(async () => {
  activeTab.value = route.query.tab || 'active'
  loading.departments = true
  const reads = await Promise.allSettled([
    store.dispatch('loadDepartments'),
    store.dispatch('loadHardwareItems'),
    store.dispatch('loadSoftwareLicenses'),
    store.dispatch('loadLinkedHardwareItems'),
    store.dispatch('loadLinkedSoftwareLicenses')
  ])
  const [
    departmentsRead,
    hardwareRead,
    softwareRead,
    hardwareLinksRead,
    softwareLinksRead
  ] = reads
  const isRejected = read => read.status === 'rejected'
  errors.departments = isRejected(departmentsRead)
  errors.hardwareItems = isRejected(hardwareRead)
  errors.softwareLicenses = isRejected(softwareRead)
  errors.linkedHardwareItems = isRejected(hardwareLinksRead)
  errors.linkedSoftwareLicenses = isRejected(softwareLinksRead)
  if (!errors.linkedHardwareItems) {
    linkedHardwareItems.value = hardwareLinksRead.value
  }
  if (!errors.linkedSoftwareLicenses) {
    linkedSoftwareLicenses.value = softwareLinksRead.value
  }
  loading.departments = false
  reads.filter(isRejected).forEach(read => logRequestFailure(read.reason))
})

// Head

useHead({ title: computed(() => `${t('departments.title')} - Kitsu`) })
useHelpPage('guides/team-management/managing-departments/')
useListTour({ id: 'departments', isFormOpen: computed(() => modals.edit) })
</script>
