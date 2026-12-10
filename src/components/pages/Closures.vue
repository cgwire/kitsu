<template>
  <panel-layout class="closures">
    <template #tabs>
      <list-page-header
        :active-tab="activeTab"
        :is-exportable="false"
        :new-entry-label="$t('closures.add')"
        :tabs="tabs"
        @new-clicked="onNewClicked"
      />
    </template>
    <template #list>
      <closure-list
        :empty-text="emptyText"
        :entries="displayedClosures"
        :is-error="errors.closures"
        :is-loading="loading.closures"
        @delete-clicked="onDeleteClicked"
        @edit-clicked="onEditClicked"
      />
    </template>

    <edit-closure-modal
      :active="modals.edit"
      :closure-to-edit="closureToEdit"
      :is-error="errors.edit"
      :is-loading="loading.edit"
      @cancel="modals.edit = false"
      @confirm="confirmEditClosure"
    />

    <delete-modal
      :active="modals.del"
      :error-text="$t('closures.delete_error')"
      :is-error="errors.del"
      :is-loading="loading.del"
      :text="deleteText"
      @cancel="modals.del = false"
      @confirm="confirmDeleteClosure"
    />
  </panel-layout>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { formatDayOffLabel, getUserDay } from '@/lib/time'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ClosureList from '@/components/lists/ClosureList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditClosureModal from '@/components/modals/EditClosureModal.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

// State
// --------------------------------------------------------------------------
const closureToDelete = ref(null)
const closureToEdit = ref(null)

const errors = reactive({ closures: false, del: false, edit: false })
const loading = reactive({ closures: false, del: false, edit: false })
const modals = reactive({ del: false, edit: false })
// Not reactive: only the answers of the requests read them
const openings = { del: 0, edit: 0 }

// Computed
// --------------------------------------------------------------------------
const closures = computed(() => store.getters.closures)

const activeTab = computed(() =>
  route.query.tab === 'past' ? 'past' : 'upcoming'
)

const tabs = computed(() => [
  { name: 'upcoming', label: t('closures.upcoming') },
  { name: 'past', label: t('closures.past') }
])

// The store keeps the closures by start date. A closure stays upcoming
// until its last day is over for the user.
const displayedClosures = computed(() => {
  const today = getUserDay().format('YYYY-MM-DD')
  const isPast = closure => (closure.end_date || closure.date) < today
  return activeTab.value === 'past'
    ? closures.value.filter(isPast).reverse()
    : closures.value.filter(closure => !isPast(closure))
})

const emptyText = computed(() =>
  activeTab.value === 'past'
    ? t('closures.empty_past')
    : t('closures.empty_upcoming')
)

const deleteText = computed(() =>
  closureToDelete.value
    ? t('closures.delete_text', {
        name: formatDayOffLabel(
          closureToDelete.value,
          t('closures.default_description'),
          store.getters.dateFormat
        )
      })
    : ''
)

// Functions
// --------------------------------------------------------------------------
// A save or a deletion can still answer after Cancel. Each opening of a
// modal takes a number: an answer only touches the opening it was sent from,
// not a modal opened again since.
const openModal = name => {
  openings[name] += 1
  loading[name] = false
  errors[name] = false
  modals[name] = true
}

const sendFromModal = async (name, request) => {
  const opening = openings[name]
  const isSameOpening = () => opening === openings[name]
  loading[name] = true
  errors[name] = false
  try {
    await request()
    if (isSameOpening()) modals[name] = false
  } catch (err) {
    console.error(err)
    if (isSameOpening()) errors[name] = true
  }
  if (isSameOpening()) loading[name] = false
}

const onNewClicked = () => {
  closureToEdit.value = {}
  openModal('edit')
}

const onEditClicked = closure => {
  closureToEdit.value = closure
  openModal('edit')
}

const onDeleteClicked = closure => {
  closureToDelete.value = closure
  openModal('del')
}

const confirmEditClosure = form => {
  const id = closureToEdit.value?.id
  return sendFromModal('edit', () =>
    id
      ? store.dispatch('editClosure', { ...form, id })
      : store.dispatch('newClosure', form)
  )
}

const confirmDeleteClosure = () => {
  const closure = closureToDelete.value
  return sendFromModal('del', () => store.dispatch('deleteClosure', closure))
}

// Lifecycle
// --------------------------------------------------------------------------
onMounted(async () => {
  loading.closures = true
  errors.closures = false
  try {
    await store.dispatch('loadClosures')
  } catch (err) {
    console.error(err)
    errors.closures = true
  }
  loading.closures = false
})

// Head
// --------------------------------------------------------------------------
useHead({ title: computed(() => `${t('closures.title')} - Kitsu`) })
</script>
