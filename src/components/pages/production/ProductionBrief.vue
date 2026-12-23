<template>
  <div class="production-brief">
    <div v-if="!isEditing" class="box section">
      <button-simple
        ref="editButton"
        class="edit-button"
        icon="edit"
        :disabled="isLoading"
        :is-loading="isLoading"
        :text="$t('main.edit')"
        @click="openEditing"
        v-if="isCurrentUserProductionManager"
      />
      <empty-section
        :icon="FileTextIcon"
        :text="$t('productions.brief.empty')"
        v-if="!currentProduction?.description"
      />
      <div
        class="content"
        v-html="renderMarkdown(currentProduction.description)"
        v-else
      ></div>
    </div>
    <div v-else ref="editor" class="box section has-text-right">
      <textarea-field
        class="editor"
        ref="textarea"
        input-class="textarea"
        @keydown.enter="onBriefEnter"
        @mousedown="onEditorMousedown"
        v-model="brief"
      />
      <p v-if="errors.editBrief" class="error mt1 has-text-right">
        {{ $t('productions.brief.edit_error') }}
      </p>
      <p>
        <button-simple
          :is-primary="true"
          :is-loading="isLoading"
          :disabled="isLoading"
          :text="$t('main.save')"
          @click="editBrief"
        />
        <button
          class="button is-link cancel-button"
          :disabled="isLoading"
          @click="closeEditing"
        >
          {{ $t('main.cancel') }}
        </button>
      </p>
    </div>
  </div>
</template>

<script setup>
import { FileTextIcon } from '@lucide/vue'
import { computed, nextTick, reactive, ref, useTemplateRef, watch } from 'vue'
import { useStore } from 'vuex'

import { isSendShortcut } from '@/lib/keyboard'
import { renderMarkdown } from '@/lib/render'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import EmptySection from '@/components/widgets/EmptySection.vue'
import TextareaField from '@/components/widgets/TextareaField.vue'

const store = useStore()

// State
// --------------------------------------------------------------------------
const brief = ref('')
const isEditing = ref(false)
const savingProductionIds = reactive(new Set())
const errors = reactive({ editBrief: false })
const editor = useTemplateRef('editor')
const textarea = useTemplateRef('textarea')
const editButton = useTemplateRef('editButton')
let isEditorPressed = false

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserProductionManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isLoading = computed(() =>
  savingProductionIds.has(currentProduction.value?.id)
)

// Functions
// --------------------------------------------------------------------------
// The page stays mounted when the top bar switches the production.
const openEditing = () => {
  brief.value = currentProduction.value?.description
  errors.editBrief = false
  isEditorPressed = false
  isEditing.value = true
  nextTick(() => {
    textarea.value?.focus()
  })
}

// A save that ends after the user moved on leaves the focus where it went.
// Safari and Firefox on macOS give no focus to a clicked button: the focus is
// then on the page.
const closeEditing = () => {
  const focused = document.activeElement
  const hasFocus = focused === document.body || editor.value?.contains(focused)
  isEditing.value = false
  if (hasFocus) {
    nextTick(() => {
      editButton.value?.$el.focus()
    })
  }
}

// The editor takes the place of the Edit button: the second click of a double
// click on it lands in the text, and would select a word that the next key
// replaces.
const onEditorMousedown = event => {
  if (event.detail > 1 && !isEditorPressed) {
    event.preventDefault()
  } else {
    isEditorPressed = true
  }
}

// The shortcut gets here while the Save button is disabled. A save still
// running when the top bar switches the production leaves the page to the
// new one, its failure included: the switch closed the editor, and the Edit
// button of its production waits for it.
const editBrief = async () => {
  if (isLoading.value) return
  const productionId = currentProduction.value.id
  const description = brief.value
  savingProductionIds.add(productionId)
  errors.editBrief = false
  const isSaved = await store
    .dispatch('editProduction', { id: productionId, description })
    .then(
      () => true,
      () => false
    )
  savingProductionIds.delete(productionId)
  if (isEditing.value && currentProduction.value?.id === productionId) {
    if (!isSaved) {
      errors.editBrief = true
    } else if (brief.value === description) {
      // The editor stays editable while the brief saves: a text typed
      // meanwhile waits for the next save.
      closeEditing()
    }
  }
}

// Ctrl+Enter, or Cmd+Enter on a Mac. A single listener, so that a press with
// both keys held saves the brief once.
const onBriefEnter = event => {
  if (isSendShortcut(event)) {
    editBrief()
  }
}

// Watchers
// --------------------------------------------------------------------------
// An editor left open would save its brief into the production shown.
watch(
  () => currentProduction.value?.id,
  () => {
    isEditing.value = false
  }
)
</script>

<style lang="scss" scoped>
.production-brief {
  display: flex;
  flex: 1;
  flex-direction: column;
}

// Kept in the flow: the brief starts below the button, never under it.
.edit-button {
  align-self: flex-end;
  margin-bottom: var(--space-2);
}

.box {
  display: flex;
  flex: 1;
  flex-direction: column;
  overflow: auto;
}

.content {
  color: var(--text-strong);
  padding-bottom: var(--space-4);

  // The global ul rule only indents by 1em, so the bullets sit on the edge
  :deep(ul),
  :deep(ol) {
    margin: 0 0 var(--space-4);
    padding-left: var(--space-6);
  }

  :deep(ul) {
    list-style-type: disc;
  }

  :deep(ol) {
    list-style-type: decimal;
  }

  :deep(li) {
    margin-bottom: var(--space-1);
  }

  :deep(li > ul),
  :deep(li > ol) {
    margin: var(--space-1) 0 0;
  }
}

.editor {
  height: 100%;
}

// A phone shows the brief read-only.
@media screen and (max-width: 768px) {
  .edit-button {
    display: none;
  }
}
</style>
