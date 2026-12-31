<template>
  <div
    :class="{
      modal: true,
      'is-active': active
    }"
  >
    <div class="modal-background" @click="$emit('cancel')"></div>
    <div class="modal-content">
      <div class="box content">
        <page-title :text="title" />
        <p>{{ text }}</p>
        <form @submit.prevent class="widden">
          <div class="fields mb1">
            <combobox-task-type
              :aria-label="$t('news.task_type')"
              :task-type-list="getApplicableTaskTypes()"
              :with-margin="false"
              v-model="form.task_type_id"
            />
            <combobox
              :aria-label="$t('main.entities')"
              :options="selectionOptions"
              :with-margin="false"
              v-model="selectionOnly"
            />
            <button
              class="button"
              type="button"
              @click="openCreation"
              v-if="isCurrentUserAdmin"
            >
              {{ $t('task_types.create') }}
            </button>
          </div>
          <div class="disclaimer">
            <router-link
              :to="{
                name: 'production-settings',
                params: {
                  production_id: currentProduction?.id
                },
                query: {
                  tab: 'taskTypes'
                }
              }"
              target="_blank"
            >
              {{ $t('tasks.create_tasks_disclaimer') }}
            </router-link>
          </div>
        </form>
        <div class="flexrow actions">
          <a
            :class="{
              button: true,
              'flexrow-item': true,
              'is-primary': true,
              'is-loading': isLoadingAll,
              'is-disabled': missingTaskTypes.length === 0
            }"
            role="button"
            :aria-disabled="missingTaskTypes.length === 0"
            :tabindex="missingTaskTypes.length === 0 ? -1 : 0"
            @click="confirmAllMissingClicked"
            @keydown.enter.prevent="confirmAllMissingClicked"
            @keydown.space.prevent="confirmAllMissingClicked"
          >
            {{
              missingTaskTypes.length > 0
                ? $t('tasks.create_tasks_all_missing', {
                    count: missingTaskTypes.length
                  })
                : $t('tasks.create_tasks_all_missing_empty')
            }}
          </a>
          <a
            :class="{
              button: true,
              'flexrow-item': true,
              'is-primary': true,
              'is-loading': isLoadingStay,
              'is-disabled': !isTaskTypeSelected
            }"
            role="button"
            :aria-disabled="!isTaskTypeSelected"
            :tabindex="isTaskTypeSelected ? 0 : -1"
            @click="confirmAndStayClicked"
            @keydown.enter.prevent="confirmAndStayClicked"
            @keydown.space.prevent="confirmAndStayClicked"
          >
            {{ $t('main.create_and_stay') }}
          </a>
          <a
            :class="{
              button: true,
              'flexrow-item': true,
              'is-primary': true,
              'is-loading': isLoading,
              'is-disabled': !isTaskTypeSelected
            }"
            role="button"
            :aria-disabled="!isTaskTypeSelected"
            :tabindex="isTaskTypeSelected ? 0 : -1"
            @click="confirmClicked"
            @keydown.enter.prevent="confirmClicked"
            @keydown.space.prevent="confirmClicked"
          >
            {{ $t('tasks.create_tasks_confirm') }}
          </a>
          <button @click="$emit('cancel')" class="button is-link">
            {{ $t('main.cancel') }}
          </button>
        </div>
        <p class="error has-text-right info-message" v-if="isError">
          {{ errorText }}
        </p>
        <p class="error has-text-right info-message" v-if="isLinkError">
          {{ $t('productions.edit_error') }}
        </p>
      </div>
    </div>

    <edit-task-type-modal
      :active="creation.isOpen"
      :for-entity="entityType"
      is-entity-fixed
      :is-error="creation.isError"
      :is-loading="creation.isLoading"
      @cancel="creation.isOpen = false"
      @confirm="confirmCreation"
      v-if="isCurrentUserAdmin"
    />
  </div>
</template>

<script setup>
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { useModal } from '@/composables/modal'
import { useTaskTypeCreation } from '@/composables/taskTypeCreation'
import { getNextTaskTypePriority } from '@/lib/productions'
import stringHelpers from '@/lib/string'

import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import PageTitle from '@/components/widgets/PageTitle.vue'

const { t } = useI18n()
const route = useRoute()
const store = useStore()

const props = defineProps({
  active: { type: Boolean, default: false },
  errorText: { type: String, default: '' },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  isLoadingAll: { type: Boolean, default: false },
  isLoadingStay: { type: Boolean, default: false },
  text: { type: String, default: '' },
  title: { type: String, default: '' }
})

const emit = defineEmits([
  'cancel',
  'confirm',
  'confirm-all-missing',
  'confirm-and-stay'
])

useModal(toRef(props, 'active'), emit)

const form = ref({ task_type_id: '' })
const isLinkError = ref(false)
const selectionOnly = ref('true')

const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const productionAssetTaskTypes = computed(
  () => store.getters.productionAssetTaskTypes
)
const productionEditTaskTypes = computed(
  () => store.getters.productionEditTaskTypes
)
const productionEpisodeTaskTypes = computed(
  () => store.getters.productionEpisodeTaskTypes
)
const productionSequenceTaskTypes = computed(
  () => store.getters.productionSequenceTaskTypes
)
const productionShotTaskTypes = computed(
  () => store.getters.productionShotTaskTypes
)

const assetValidationColumns = computed(
  () => store.getters.assetValidationColumns
)
const editValidationColumns = computed(
  () => store.getters.editValidationColumns
)
const episodeValidationColumns = computed(
  () => store.getters.episodeValidationColumns
)
const sequenceValidationColumns = computed(
  () => store.getters.sequenceValidationColumns
)
const shotValidationColumns = computed(
  () => store.getters.shotValidationColumns
)

// Same order as getApplicableTaskTypes: the assets page of an episode has
// both words in its path.
const entityType = computed(() =>
  stringHelpers.capitalize(
    ['asset', 'shot', 'sequence', 'edit', 'episode'].find(type =>
      route.path.includes(`${type}s`)
    ) || 'asset'
  )
)

const missingTaskTypes = computed(() => {
  const shownColumns = new Set(getApplicableValidationColumns())
  return getApplicableTaskTypes().filter(
    taskType => !shownColumns.has(taskType.id)
  )
})

const isTaskTypeSelected = computed(() =>
  getApplicableTaskTypes().some(
    taskType => taskType.id === form.value.task_type_id
  )
)

const selectionOptions = computed(() => [
  { label: t('tasks.for_selection'), value: 'true' },
  { label: t('tasks.for_project'), value: 'false' }
])

const getApplicableTaskTypes = () => {
  const path = route.path
  if (path.includes('assets')) return productionAssetTaskTypes.value
  if (path.includes('shots')) return productionShotTaskTypes.value
  if (path.includes('sequences')) return productionSequenceTaskTypes.value
  if (path.includes('edits')) return productionEditTaskTypes.value
  if (path.includes('episodes')) return productionEpisodeTaskTypes.value
  return []
}

const getApplicableValidationColumns = () => {
  const path = route.path
  if (path.includes('assets')) return assetValidationColumns.value
  if (path.includes('shots')) return shotValidationColumns.value
  if (path.includes('sequences')) return sequenceValidationColumns.value
  if (path.includes('edits')) return editValidationColumns.value
  if (path.includes('episodes')) return episodeValidationColumns.value
  return []
}

const { confirmCreation, creation, openCreation } = useTaskTypeCreation(
  async ({ id, for_entity }, production) => {
    isLinkError.value = false
    try {
      // A production without a task type of its own offers them all: a first
      // link would leave it with that one only.
      if (production.task_types?.length) {
        await store.dispatch('addTaskTypeToProduction', {
          production,
          taskTypeId: id,
          priority: getNextTaskTypePriority(
            for_entity,
            production,
            taskTypeMap.value
          )
        })
      }
      if (currentProduction.value?.id === production.id) {
        form.value.task_type_id = id
      }
    } catch (err) {
      console.error(err)
      isLinkError.value = true
    }
  }
)

const buildPayload = () => ({
  form: form.value,
  selectionOnly: selectionOnly.value === 'true'
})

// The loading and disabled looks only stop the mouse: Enter and Space still
// reach the buttons.
const confirmClicked = () => {
  if (isTaskTypeSelected.value && !props.isLoading) {
    emit('confirm', buildPayload())
  }
}

const confirmAndStayClicked = () => {
  if (isTaskTypeSelected.value && !props.isLoadingStay) {
    emit('confirm-and-stay', buildPayload())
  }
}

const confirmAllMissingClicked = () => {
  if (missingTaskTypes.value.length === 0 || props.isLoadingAll) return
  emit('confirm-all-missing', {
    missingTaskTypeIds: missingTaskTypes.value.map(taskType => taskType.id),
    selectionOnly: selectionOnly.value === 'true'
  })
}

watch(
  () => props.active,
  () => {
    isLinkError.value = false
  }
)

// The page keeps its modal across a production change: a task type of the
// previous production would be sent with the new one.
watch(
  getApplicableTaskTypes,
  taskTypes => {
    if (!isTaskTypeSelected.value) {
      form.value.task_type_id = taskTypes[0]?.id || ''
    }
  },
  { immediate: true }
)
</script>

<style lang="scss" scoped>
.modal-content {
  width: 800px;
  max-width: calc(100vw - 4rem);
}

@media screen and (max-width: 768px) {
  // the margins of the other modals on a phone
  .modal-content {
    max-width: calc(100vw - 1em);
  }
}

.fields {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2) var(--space-4);
}

.actions {
  flex-wrap: wrap;
  justify-content: flex-end;
  row-gap: var(--space-2);
}

.info-message {
  margin-top: var(--space-4);
}

.widden {
  margin-bottom: 12em;
}

.flexrow-item {
  margin-right: 0;
}

.disclaimer {
  font-size: var(--font-size-2xs);
  font-style: italic;
}
</style>
