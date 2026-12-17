<template>
  <panel-layout class="project-templates">
    <template #filters>
      <div class="flexrow templates-header">
        <span class="flexrow-item templates-count" v-if="!loading.list">
          {{
            $t('project_templates.nb_templates', {
              count: projectTemplates.length
            })
          }}
        </span>
        <span class="filler"></span>
        <list-page-header
          data-tour="project-templates-header"
          class="flexrow-item"
          :new-entry-label="$t('project_templates.new_project_template')"
          :is-exportable="true"
          @export-clicked="onExportClicked"
          @new-clicked="onNewClicked"
        />
      </div>
    </template>
    <template #list>
      <project-template-list
        data-tour="project-templates-list"
        :entries="projectTemplates"
        :is-loading="loading.list"
        :is-error="errors.list"
        @delete-clicked="onDeleteClicked"
        v-if="loading.list || projectTemplates.length > 0"
      />

      <div
        class="empty-state has-text-centered"
        v-else-if="!loading.list && projectTemplates.length === 0"
      >
        <p class="empty-text">{{ $t('project_templates.empty') }}</p>
        <button-simple
          class="mt1"
          :text="$t('project_templates.new_project_template')"
          icon="plus"
          @click="onNewClicked"
        />
      </div>
    </template>

    <edit-project-template-modal
      data-tour="project-templates-form"
      :active="modals.edit"
      :is-loading="loading.edit"
      :is-error="errors.edit"
      :is-duplicate="errors.duplicate"
      :template-to-edit="templateToEdit"
      @cancel="onCancelEdit"
      @confirm="confirmEditTemplate"
    />

    <delete-modal
      :active="modals.del"
      :is-loading="loading.del"
      :is-error="errors.del"
      :text="deleteText"
      :error-text="$t('project_templates.delete_error')"
      @cancel="modals.del = false"
      @confirm="confirmDeleteTemplate"
    />
  </panel-layout>
</template>

<script setup>
import { useHead } from '@unhead/vue'
import { ref, computed, reactive, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useListTour } from '@/composables/tours/list'
import csv from '@/lib/csv'
import stringHelpers from '@/lib/string'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditProjectTemplateModal from '@/components/modals/EditProjectTemplateModal.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'
import ProjectTemplateList from '@/components/lists/ProjectTemplateList.vue'

const { t } = useI18n()
const store = useStore()

const templateToEdit = ref(null)
const templateToDelete = ref(null)
const errors = reactive({
  list: false,
  edit: false,
  duplicate: false,
  del: false
})
const loading = reactive({ list: false, edit: false, del: false })
const modals = reactive({ del: false, edit: false })

const projectTemplates = computed(() => store.getters.projectTemplates)

const deleteText = computed(() =>
  templateToDelete.value
    ? t('project_templates.delete_text', {
        name: templateToDelete.value.name
      })
    : ''
)

useHead({ title: computed(() => `${t('project_templates.title')} - Kitsu`) })
useListTour({
  id: 'project-templates',
  isFormOpen: computed(() => modals.edit)
})

const onExportClicked = () => {
  const name = stringHelpers.slugify(t('project_templates.title'))
  const headers = [
    t('project_templates.fields.name'),
    t('productions.fields.type'),
    t('productions.fields.style'),
    t('project_templates.fields.description')
  ]
  const entries = [headers].concat(
    projectTemplates.value.map(template => [
      template.name,
      template.production_type,
      template.production_style,
      template.description
    ])
  )
  csv.buildCsvFile(name, entries)
}

// A save or a deletion can still fail after Cancel: its error is cleared on
// opening, not on closing.
const onNewClicked = () => {
  templateToEdit.value = { name: '', description: '' }
  errors.edit = false
  errors.duplicate = false
  modals.edit = true
}

const onCancelEdit = () => {
  modals.edit = false
  errors.duplicate = false
}

const confirmEditTemplate = async form => {
  loading.edit = true
  errors.edit = false
  errors.duplicate = false
  try {
    await store.dispatch('newProjectTemplate', form)
    modals.edit = false
  } catch (error) {
    console.error(error)
    const message = error?.body?.message || error?.message || ''
    if (message.toLowerCase().includes('already exists')) {
      errors.duplicate = true
    } else {
      errors.edit = true
    }
  }
  loading.edit = false
}

const onDeleteClicked = template => {
  templateToDelete.value = template
  errors.del = false
  modals.del = true
}

const confirmDeleteTemplate = async () => {
  loading.del = true
  errors.del = false
  try {
    await store.dispatch('deleteProjectTemplate', templateToDelete.value)
    modals.del = false
  } catch (error) {
    console.error(error)
    errors.del = true
  }
  loading.del = false
}

onMounted(async () => {
  loading.list = true
  errors.list = false
  try {
    await store.dispatch('loadProjectTemplates')
  } catch (error) {
    console.error(error)
    errors.list = true
  }
  loading.list = false
})
</script>

<style lang="scss" scoped>
.templates-header {
  align-items: center;
  width: 100%;
}

.templates-count {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  white-space: nowrap;
}

// A slim header, and the cards padded inside the scroll of their panel: the
// shadow of a hovered card is not cut at its edges. Both share 16px on the
// sides, so the buttons line up with the last column of cards.
.project-templates :deep(.filters-panel) {
  padding: 10px 16px;
}

.project-templates :deep(.list-panel) {
  padding: 0;
}

.empty-state {
  margin-top: var(--space-10);
}

.empty-text {
  color: var(--text-alt);
  font-size: var(--font-size-lg);
}

@media screen and (max-width: 768px) {
  // read-only on a phone: no panel for a header without its buttons
  .project-templates :deep(.filters-panel) {
    display: none;
  }
}
</style>
