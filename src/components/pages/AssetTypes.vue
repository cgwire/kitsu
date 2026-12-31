<template>
  <panel-layout class="asset-types">
    <template #tabs>
      <list-page-header
        data-tour="asset-type-header"
        :active-tab="activeTab"
        :tabs="tabs"
        :new-entry-label="$t('asset_types.new_asset_type')"
        :is-exportable="isActiveTab"
        @export-clicked="onExportClicked"
        @new-clicked="onNewClicked"
      />
    </template>
    <template #list>
      <asset-type-list
        data-tour="asset-type-list"
        :entries="assetTypesList"
        :is-loading="loading.list"
        :is-error="errors.list"
        :links="links"
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        @productions-clicked="onProductionsClicked"
      />
    </template>

    <edit-asset-type-modal
      data-tour="asset-type-form"
      :active="modals.edit"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :asset-type-to-edit="assetTypeToEdit"
      @cancel="modals.edit = false"
      @confirm="confirmEditAssetType"
    />

    <linked-productions-modal
      :active="modals.productions"
      :links="links?.get(assetTypeToShow?.id)"
      :nb-unrestricted="nbUnrestricted"
      tab="assetTypes"
      :title="$t('productions.usage.title', { name: assetTypeToShow?.name })"
      @cancel="modals.productions = false"
    />

    <delete-modal
      :active="modals.del"
      :is-blocked="!!linksToDelete"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="$t('asset_types.delete_error')"
      @cancel="modals.del = false"
      @confirm="confirmDeleteAssetType"
    >
      <linked-productions
        :links="linksToDelete"
        tab="assetTypes"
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
import { useAssetTypesTour } from '@/composables/tours/assetTypes'
import csv from '@/lib/csv'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import AssetTypeList from '@/components/lists/AssetTypeList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditAssetTypeModal from '@/components/modals/EditAssetTypeModal.vue'
import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()
const { links, loadLinks, nbUnrestricted } = useLinkedProductions('asset_types')

// State

const activeTab = ref('active')
const assetTypeToDelete = ref(null)
const assetTypeToEdit = ref({})
const assetTypeToShow = ref(null)

const errors = reactive({ del: false, edit: false, list: false })
const loading = reactive({ del: false, edit: false, list: false })
const modals = reactive({ del: false, edit: false, productions: false })

// Computed

const archivedAssetTypes = computed(() => store.getters.archivedAssetTypes)
const assetTypes = computed(() => store.getters.assetTypes)
const taskTypeMap = computed(() => store.getters.taskTypeMap)

const isActiveTab = computed(() => activeTab.value === 'active')

const assetTypesList = computed(() =>
  isActiveTab.value ? assetTypes.value : archivedAssetTypes.value
)

const tabs = computed(() => [
  { name: 'active', label: t('main.active') },
  { name: 'archived', label: t('main.archived') }
])

const linksToDelete = computed(() =>
  links.value?.get(assetTypeToDelete.value?.id)
)

const deleteText = computed(() => {
  const assetType = assetTypeToDelete.value
  if (!assetType) return ''
  const key = linksToDelete.value
    ? 'productions.usage.delete_blocked'
    : 'asset_types.delete_text'
  return t(key, { name: assetType.name })
})

// Functions

const confirmEditAssetType = async form => {
  loading.edit = true
  errors.edit = false
  try {
    if (assetTypeToEdit.value?.id) {
      await store.dispatch('editAssetType', {
        ...form,
        id: assetTypeToEdit.value.id
      })
    } else {
      await store.dispatch('newAssetType', form)
    }
    modals.edit = false
  } catch (err) {
    console.error(err)
    errors.edit = true
  }
  loading.edit = false
}

const confirmDeleteAssetType = async () => {
  loading.del = true
  errors.del = false
  try {
    await store.dispatch('deleteAssetType', assetTypeToDelete.value)
    modals.del = false
  } catch (err) {
    console.error(err)
    errors.del = true
  }
  loading.del = false
}

const onExportClicked = () => {
  const name = stringHelpers.slugify(t('asset_types.title'))
  const headers = [
    t('main.type'),
    t('asset_types.fields.name'),
    t('asset_types.fields.short_name'),
    t('asset_types.fields.description'),
    t('asset_types.fields.task_types')
  ]
  const rows = assetTypes.value.map(assetType => [
    assetType.type,
    assetType.name,
    assetType.short_name,
    assetType.description,
    assetType.task_types.length
      ? assetType.task_types
          .map(taskTypeId => taskTypeMap.value.get(taskTypeId)?.name)
          .join(', ')
      : t('asset_types.include_all')
  ])
  csv.buildCsvFile(name, [headers, ...rows])
}

const onNewClicked = () => {
  assetTypeToEdit.value = {}
  errors.edit = false
  modals.edit = true
}

const onEditClicked = assetType => {
  assetTypeToEdit.value = assetType
  errors.edit = false
  modals.edit = true
}

const onDeleteClicked = assetType => {
  assetTypeToDelete.value = assetType
  errors.del = false
  modals.del = true
  // The production settings may have changed since the page load.
  loadLinks()
}

const onProductionsClicked = assetType => {
  assetTypeToShow.value = assetType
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

onMounted(() => {
  loadLinks()
  activeTab.value = route.query.tab || 'active'
})

// Head

useHead({ title: computed(() => `${t('asset_types.title')} - Kitsu`) })
useHelpPage('guides/production/managing-asset-types/')
useAssetTypesTour({ isFormOpen: computed(() => modals.edit) })
</script>
