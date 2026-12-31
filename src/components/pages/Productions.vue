<template>
  <panel-layout
    class="productions"
    :filters-shown="isPhoneWidth ? false : undefined"
    phone-fold
    tablet-fold
  >
    <template #filters>
      <div class="flexrow page-header">
        <search-field
          class="search flexrow-item phone-lead"
          placeholder="ex: Big Buck Bunny"
          @change="searchQuery = $event"
        />
        <combobox
          class="flexrow-item group-by"
          :label="$t('main.grouped_by')"
          :options="groupByOptions"
          :with-margin="false"
          v-model="groupBy"
        />
        <div class="filler"></div>
        <button-simple
          class="flexrow-item"
          :text="
            isStatsDisplayed
              ? $t('productions.hide_stats')
              : $t('productions.show_stats')
          "
          :is-loading="loading.stats"
          @click="toggleStats"
        />
        <button-link
          class="flexrow-item is-hidden-mobile phone-keep"
          data-tour="new-production"
          :text="$t('productions.new_production')"
          icon="plus"
          :path="{ name: 'new-production' }"
        />
      </div>
    </template>
    <template #list>
      <production-list
        v-model:metadata-display-headers="metadataDisplayHeaders"
        :entries="productions"
        :production-stats="productionStats"
        :group-by="groupBy"
        :search="searchQuery"
        :is-loading="isProductionsLoading"
        :is-error="isProductionsLoadingError"
        @add-metadata="onAddProjectMetadata"
        @delete-clicked="onDeleteClicked"
        @delete-metadata="onDeleteProjectMetadataField"
        @edit-clicked="onEditClicked"
        @edit-metadata="onEditProjectMetadata"
        @metadata-changed="onProjectMetadataChanged"
      />
    </template>

    <edit-production-modal
      active
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :production-to-edit="productionToEdit"
      @cancel="modals.isEditDisplayed = false"
      @fileselected="onProductionPictureSelected"
      @remove-picture="removeProductionPicture"
      @confirm="confirmEditProduction"
      v-if="modals.isEditDisplayed"
    />

    <hard-delete-modal
      :active="modals.isDeleteDisplayed && deletionStatus !== 'deleted'"
      :is-loading="deletionStatus === 'running'"
      :is-error="['failed', 'refused', 'unconfirmed'].includes(deletionStatus)"
      :text="deleteText()"
      :error-text="deleteErrorText"
      :lock-text="currentLockText"
      @cancel="modals.isDeleteDisplayed = false"
      @confirm="confirmDeleteProduction"
    />

    <add-metadata-modal
      :active="modals.isAddProjectMetadata"
      :descriptor-to-edit="descriptorToEdit"
      :is-loading="loading.addMetadata"
      :is-error="errors.addMetadata"
      :taken-name="errors.takenMetadataName"
      entity-type="Project"
      @cancel="onCancelAddProjectMetadata"
      @confirm="confirmAddProjectMetadata"
    />

    <delete-modal
      :active="modals.isDeleteProjectMetadata"
      :is-loading="loading.deleteProjectMetadata"
      :is-error="errors.deleteProjectMetadata"
      :text="deleteProjectMetadataText"
      :error-text="$t('productions.metadata.delete_error')"
      @cancel="onCancelDeleteProjectMetadata"
      @confirm="confirmDeleteProjectMetadata"
    />
  </panel-layout>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import {
  computed,
  getCurrentInstance,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useProductionsTour } from '@/composables/tours/productions'
import { isTakenDescriptorNameError } from '@/lib/descriptors'
import { logRequestFailure } from '@/lib/errors'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ProductionList from '@/components/lists/ProductionList.vue'
import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditProductionModal from '@/components/modals/EditProductionModal.vue'
import HardDeleteModal from '@/components/modals/HardDeleteModal.vue'
import ButtonLink from '@/components/widgets/ButtonLink.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import SearchField from '@/components/widgets/SearchField.vue'

const { t } = useI18n()
const store = useStore()
// a phone folds its filters for good, a tablet behind the funnel of the layout
const { isPhoneWidth } = usePhoneLayout()
const socket = getCurrentInstance().appContext.config.globalProperties.$socket

// State

// Zou sends a column event per production for a column of all of them: one
// listing follows them.
const RELIST_DELAY = 500
// The listing sent last, or the next one, which waits for it.
let productionsListing = null
let relistTimer = null

const metadataDisplayHeaders = ref({})
const descriptorToEdit = ref(null)
const fieldNameForDeleteMetadata = ref(null)
const productionStats = ref({})
const productionToDelete = ref(null)
const productionToEdit = ref(null)
const searchQuery = ref('')
const groupBy = ref('')

const errors = reactive({
  addMetadata: false,
  deleteProjectMetadata: false,
  edit: false,
  takenMetadataName: ''
})

const loading = reactive({
  addMetadata: false,
  deleteProjectMetadata: false,
  edit: false,
  stats: false
})

const modals = reactive({
  isAddProjectMetadata: false,
  isEditDisplayed: false,
  isDeleteDisplayed: false,
  isDeleteProjectMetadata: false
})

// Computed

const isProductionsLoading = computed(() => store.getters.isProductionsLoading)
const isProductionsLoadingError = computed(
  () => store.getters.isProductionsLoadingError
)
const productionAvatarFormData = computed(
  () => store.getters.productionAvatarFormData
)
const productions = computed(() => store.getters.productions)

const deletionStatus = computed(
  () => store.getters.productionDeletions[productionToDelete.value?.id]
)

// Deleting again right away would race the deletion still running: the modal
// ignores any name typed for 'locked'.
const currentLockText = computed(() =>
  deletionStatus.value === 'unconfirmed'
    ? 'locked'
    : productionToDelete.value?.name || ''
)

const mergedProjectMetadataDescriptors = computed(
  () => store.getters.mergedProjectMetadataDescriptors
)

const groupByOptions = computed(() => [
  { label: t('main.none'), value: '' },
  { label: t('productions.fields.type'), value: 'production_type' },
  { label: t('productions.fields.style'), value: 'production_style' },
  // Checklists are stored as a JSON blob: grouping on them yields one group
  // per raw payload.
  ...mergedProjectMetadataDescriptors.value
    .filter(descriptor => descriptor.data_type !== 'checklist')
    .map(descriptor => ({
      label: descriptor.name,
      value: descriptor.field_name
    }))
])

const isStatsDisplayed = computed(
  () => Object.keys(productionStats.value).length > 0
)

const deleteErrorText = computed(() => {
  if (deletionStatus.value === 'refused') return t('productions.delete_refused')
  return deletionStatus.value === 'unconfirmed'
    ? t('productions.delete_unconfirmed')
    : t('productions.delete_error')
})

const deleteProjectMetadataText = computed(() => {
  const d = findFirstProjectDescriptorByFieldName(
    fieldNameForDeleteMetadata.value
  )
  const colName = d?.name || fieldNameForDeleteMetadata.value || '—'
  return t('productions.metadata.delete_list_column_text', { name: colName })
})

// Functions

const findFirstProjectDescriptorByFieldName = fieldName => {
  if (!fieldName) return null
  return (
    productions.value
      .map(p =>
        p.descriptors?.find(
          d => d.entity_type === 'Project' && d.field_name === fieldName
        )
      )
      .find(Boolean) || null
  )
}

const deleteText = () => {
  const production = productionToDelete.value
  return production
    ? t('productions.delete_text', { name: production.name })
    : ''
}

const confirmEditProduction = async form => {
  loading.edit = true
  errors.edit = false
  try {
    if (productionAvatarFormData.value) {
      await store.dispatch('uploadProductionAvatar', productionToEdit.value.id)
    }
    await store.dispatch('editProduction', {
      ...form,
      id: productionToEdit.value.id
    })
    modals.isEditDisplayed = false
  } catch (error) {
    console.error(error)
    errors.edit = true
  }
  loading.edit = false
}

const removeProductionPicture = async () => {
  loading.edit = true
  errors.edit = false
  try {
    await store.dispatch('editProduction', {
      id: productionToEdit.value.id,
      has_avatar: false
    })
  } catch (error) {
    console.error(error)
    errors.edit = true
  }
  loading.edit = false
}

// The store keeps where the deletion stands, for the modal to follow.
const confirmDeleteProduction = () =>
  store
    .dispatch('deleteProduction', productionToDelete.value)
    .catch(err => console.error(err))

// A save can still fail after Cancel: its error is cleared on opening, not on
// closing.
const onEditClicked = production => {
  store.dispatch('storeProductionPicture', null)
  productionToEdit.value = production
  errors.edit = false
  modals.isEditDisplayed = true
}

// The failure of a past deletion stays, unlike a refusal: some data may be
// gone. A production already deleted is back when a listing sent before the
// end lands after it.
const onDeleteClicked = production => {
  productionToDelete.value = production
  if (['deleted', 'refused'].includes(deletionStatus.value)) {
    store.commit('SET_PRODUCTION_DELETION', { productionId: production.id })
  }
  modals.isDeleteDisplayed = true
}

const onProductionPictureSelected = formData => {
  store.dispatch('storeProductionPicture', formData)
}

const onProjectMetadataChanged = async ({ entry, descriptor, value }) => {
  try {
    // Productions created after the column was added don't own their copy of
    // the descriptor row yet (Zou stores one per project): create it first.
    // A rename made elsewhere may have given that copy another field name.
    const owned = await store.dispatch('ensureProjectMetadataDescriptor', {
      production: entry,
      descriptor
    })
    await store.dispatch('editProduction', {
      id: entry.id,
      data: { [(owned || descriptor).field_name]: value }
    })
  } catch (err) {
    logRequestFailure(err)
  }
}

// Close leaves the error of the last save: opening drops it.
const onAddProjectMetadata = () => {
  errors.addMetadata = false
  errors.takenMetadataName = ''
  descriptorToEdit.value = null
  modals.isAddProjectMetadata = true
}

const onEditProjectMetadata = fieldName => {
  const d = findFirstProjectDescriptorByFieldName(fieldName)
  if (!d) return
  errors.addMetadata = false
  errors.takenMetadataName = ''
  descriptorToEdit.value = { ...d }
  modals.isAddProjectMetadata = true
}

const onDeleteProjectMetadataField = fieldName => {
  fieldNameForDeleteMetadata.value = fieldName
  errors.deleteProjectMetadata = false
  modals.isDeleteProjectMetadata = true
}

const onCancelAddProjectMetadata = () => {
  modals.isAddProjectMetadata = false
  descriptorToEdit.value = null
}

const onCancelDeleteProjectMetadata = () => {
  modals.isDeleteProjectMetadata = false
  fieldNameForDeleteMetadata.value = null
}

// Zou refuses the name sent, which the modal may have closed on since.
const confirmAddProjectMetadata = form => {
  const { name } = form
  const opening = descriptorToEdit.value
  loading.addMetadata = true
  errors.addMetadata = false
  const payload = { ...form, entity_type: 'Project' }
  const action = form.id
    ? store.dispatch('updateProjectMetadataOnAll', {
        fieldName: descriptorToEdit.value?.field_name,
        form: payload
      })
    : store.dispatch('addProjectMetadataDescriptorToAllProductions', payload)
  action
    .then(() => {
      modals.isAddProjectMetadata = false
      descriptorToEdit.value = null
    })
    .catch(err => {
      if (isTakenDescriptorNameError(err)) {
        if (descriptorToEdit.value === opening) {
          errors.takenMetadataName = name
        }
      } else {
        console.error(err)
        errors.addMetadata = true
      }
    })
    .finally(() => {
      loading.addMetadata = false
    })
}

const confirmDeleteProjectMetadata = () => {
  loading.deleteProjectMetadata = true
  errors.deleteProjectMetadata = false
  store
    .dispatch(
      'deleteProjectMetadataByFieldName',
      fieldNameForDeleteMetadata.value
    )
    .then(() => {
      modals.isDeleteProjectMetadata = false
      fieldNameForDeleteMetadata.value = null
    })
    .catch(err => {
      console.error(err)
      errors.deleteProjectMetadata = true
    })
    .finally(() => {
      loading.deleteProjectMetadata = false
    })
}

// Hiding drops the stats rather than caching them: showing again is a single
// request and comes back with fresh numbers.
const toggleStats = async () => {
  if (isStatsDisplayed.value) {
    productionStats.value = {}
    return
  }
  loading.stats = true
  try {
    productionStats.value = await store.dispatch('loadProductionStats')
  } finally {
    loading.stats = false
  }
}

// A column created or changed, by this tab too (Zou names no author), marks
// a production off screen without reading its columns, while the current one
// reads it at once: the productions are listed again, with their Project
// columns and values, the rows shown kept until the answer.
const listProductionsAgain = () => {
  clearTimeout(relistTimer)
  relistTimer = setTimeout(() => {
    productionsListing = productionsListing
      .catch(() => {})
      .then(() => store.dispatch('loadProductions', { isQuiet: true }))
      .catch(logRequestFailure)
  }, RELIST_DELAY)
}

const socketEvents = {
  'metadata-descriptor:new': listProductionsAgain,
  'metadata-descriptor:update': listProductionsAgain
}

// Lifecycle

productionsListing = store.dispatch('loadProductions')

// the stats show from the start: the button hides them
toggleStats().catch(logRequestFailure)

// Zou sends no event again for the changes made while the socket was down.
// The manager of the socket announces each reconnection, a drop that began
// before the page opened included, and a first connection only when it took
// several tries.
onMounted(() => {
  Object.entries(socketEvents).forEach(([event, handler]) =>
    socket.on(event, handler)
  )
  socket.io.on('reconnect', listProductionsAgain)
})

onBeforeUnmount(() => {
  clearTimeout(relistTimer)
  Object.entries(socketEvents).forEach(([event, handler]) =>
    socket.off(event, handler)
  )
  socket.io.off('reconnect', listProductionsAgain)
})

// Head

useHead({ title: computed(() => `${t('productions.title')} - Kitsu`) })
useHelpPage('guides/production-structure/manage-productions/')
useProductionsTour({
  isReady: computed(() => !isProductionsLoading.value)
})
</script>

<style lang="scss" scoped>
// Controls of unequal height (pill input, select under its label, buttons)
// only line up on their bottom edge, as in the People search row.
.page-header {
  align-items: flex-end;
  // the global margin sets a header apart from a page top: the panel does
  margin: 0;

  // One height for the whole row: buttons, select and the search pill are all
  // sized differently by default.
  :deep(.button),
  :deep(.select select),
  :deep(.search-field-wrapper) {
    height: 2.5em;
  }
}

// A tablet ends the row on the funnel of the layout: its controls take the
// 42px of that button.
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .page-header {
    :deep(.button),
    :deep(.select select),
    :deep(.search-field-wrapper) {
      height: var(--control-height);
    }
  }
}
</style>
