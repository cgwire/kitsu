<template>
  <panel-layout class="backgrounds">
    <template #tabs>
      <list-page-header
        data-tour="backgrounds-header"
        :active-tab="activeTab"
        :tabs="tabs"
        :new-entry-label="$t('backgrounds.new_background')"
        :is-exportable="false"
        @new-clicked="onNewClicked"
      />
    </template>
    <template #list>
      <background-list
        data-tour="backgrounds-list"
        :entries="backgroundsList"
        :is-loading="loading.list"
        :is-error="errors.list"
        :links="links"
        @edit-clicked="onEditClicked"
        @delete-clicked="onDeleteClicked"
        @productions-clicked="onProductionsClicked"
      />
    </template>

    <edit-background-modal
      data-tour="backgrounds-form"
      :active="modals.edit"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :error-text="editErrorText"
      :background-to-edit="backgroundToEdit"
      @cancel="modals.edit = false"
      @confirm="confirmEditBackground"
    />

    <linked-productions-modal
      :active="modals.productions"
      :links="links?.get(backgroundToShow?.id)"
      tab="backgrounds"
      :title="$t('productions.usage.title', { name: backgroundToShow?.name })"
      @cancel="modals.productions = false"
    />

    <delete-modal
      :active="modals.del"
      :is-blocked="!!linksToDelete"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="$t('backgrounds.delete_error')"
      @cancel="modals.del = false"
      @confirm="confirmDeleteBackground"
    >
      <linked-productions
        :links="linksToDelete"
        tab="backgrounds"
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
import { useListTour } from '@/composables/tours/list'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import BackgroundList from '@/components/lists/BackgroundList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditBackgroundModal from '@/components/modals/EditBackgroundModal.vue'
import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

// Composables
// --------------------------------------------------------------------------
const { t } = useI18n()
const route = useRoute()
const store = useStore()
const { links, loadLinks } = useLinkedProductions('preview_background_files')

// State
// --------------------------------------------------------------------------
const activeTab = ref('active')
const backgroundToEdit = ref({})
const backgroundToDelete = ref({})
const backgroundToShow = ref(null)
const modals = reactive({ edit: false, del: false, productions: false })
const loading = reactive({ edit: false, del: false, list: false })
const errors = reactive({ edit: false, del: false, list: false })
const editErrorText = ref('')

// Computed
// --------------------------------------------------------------------------
const backgrounds = computed(() => store.getters.backgrounds)
const archivedBackgrounds = computed(() => store.getters.archivedBackgrounds)

const tabs = computed(() => [
  { name: 'active', label: t('main.active') },
  { name: 'archived', label: t('main.archived') }
])

const backgroundsList = computed(() =>
  activeTab.value === 'active' ? backgrounds.value : archivedBackgrounds.value
)

const linksToDelete = computed(() =>
  links.value?.get(backgroundToDelete.value?.id)
)

const deleteText = computed(() => {
  const background = backgroundToDelete.value
  if (!background) return ''
  const key = linksToDelete.value
    ? 'productions.usage.delete_blocked'
    : 'backgrounds.delete_text'
  return t(key, { name: background.name })
})

// Functions
// --------------------------------------------------------------------------
// Zou checks the name before it saves a background, and deletes a new one
// whose file it cannot store.
const getEditErrorText = (err, form) => {
  if (err?.status !== 400) return t('backgrounds.save_error')
  if (err.isUploadError) {
    return t('backgrounds.file_error', { name: form.file.get('file').name })
  }
  return t('backgrounds.create_error')
}

const confirmEditBackground = form => {
  const isNew = !backgroundToEdit.value?.id
  let action = 'newBackground'
  if (!isNew) {
    action = 'saveBackground'
    form.id = backgroundToEdit.value.id
  }

  loading.edit = true
  errors.edit = false
  store
    .dispatch(action, form)
    .then(() => {
      modals.edit = false
    })
    .catch(err => {
      console.error(err)
      editErrorText.value = getEditErrorText(err, form)
      errors.edit = true
    })
    .finally(() => {
      loading.edit = false
    })
}

const confirmDeleteBackground = () => {
  loading.del = true
  errors.del = false
  store
    .dispatch('deleteBackground', backgroundToDelete.value)
    .then(() => {
      modals.del = false
    })
    .catch(err => {
      console.error(err)
      errors.del = true
    })
    .finally(() => {
      loading.del = false
    })
}

// A save or a deletion can still fail after Cancel: its error is cleared on
// opening, not on closing.
const onNewClicked = () => {
  backgroundToEdit.value = {}
  errors.edit = false
  modals.edit = true
}

const onEditClicked = background => {
  backgroundToEdit.value = background
  errors.edit = false
  modals.edit = true
}

const onDeleteClicked = background => {
  backgroundToDelete.value = background
  errors.del = false
  modals.del = true
  // The production settings may have changed since the page load.
  loadLinks()
}

const onProductionsClicked = background => {
  backgroundToShow.value = background
  modals.productions = true
}

// Watchers
// --------------------------------------------------------------------------
watch(
  () => route.query.tab,
  tab => {
    activeTab.value = tab || 'active'
  }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  loadLinks()
  activeTab.value = route.query.tab || 'active'
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${t('backgrounds.title')} - Kitsu`) })
useHelpPage('guides/production/3d-background/')
useListTour({ id: 'backgrounds', isFormOpen: computed(() => modals.edit) })
</script>
