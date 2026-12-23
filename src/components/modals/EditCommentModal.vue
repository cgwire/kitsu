<template>
  <div
    :class="{
      modal: true,
      'is-active': active
    }"
  >
    <div class="modal-background" @click="$emit('cancel')"></div>

    <div class="modal-content">
      <div class="box">
        <h2 class="title" v-if="commentToEdit && commentToEdit.id">
          {{ $t('comments.edit_title') }}
        </h2>

        <form @submit.prevent>
          <combobox-status
            :label="$t('task_status.title')"
            :production-id="taskProductionId"
            :task-status-list="taskStatuses"
            v-model="form.task_status_id"
            v-if="!commentToEdit?.is_draft"
          />

          <div class="field">
            <label class="label">
              {{ $t('comments.text') }}
            </label>
            <at-ta
              ref="commentSuggestionsRef"
              :ats="['#', '@']"
              :members="mentionMembers"
              name-key="full_name"
              limit="2"
              :filter-match="atOptionsFilter"
              @update:value="onAtTextChanged"
            >
              <template #item="{ item }">
                <template v-if="item.isTime"> ⏱️ frame </template>
                <template v-else-if="item.isDepartment">
                  <span
                    class="mr05"
                    :style="{
                      background: item.color,
                      width: '10px',
                      height: '10px',
                      'border-radius': '50%',
                      'flex-shrink': 0
                    }"
                  >
                    &nbsp;
                  </span>
                  <span>{{ item.full_name }}</span>
                </template>
                <template v-else-if="item.isTaskType">
                  <task-type-name
                    :task-type="{
                      color: item.color,
                      name: item.full_name
                    }"
                    :is-link="false"
                    thin
                  />
                </template>
                <template v-else>
                  <div class="flexrow">
                    <people-avatar
                      class="flexrow-item"
                      :person="item"
                      :size="20"
                      :is-lazy="false"
                      :is-link="false"
                    />
                    <span class="flexrow-item">
                      {{ item.full_name }}
                    </span>
                  </div>
                </template>
              </template>

              <textarea
                class="input"
                ref="textField"
                v-model="form.text"
                @keydown.enter="onTextEnter"
                @paste="wrapPastedPath"
                v-focus
              >
              </textarea>
            </at-ta>
          </div>
          <text-field
            ref="inputLink"
            :label="$t('main.link')"
            placeholder="https://..."
            type="url"
            @enter="runConfirmation"
            v-model.trim="form.link"
            v-if="isPreviewsComment"
          />
          <label class="label">
            {{ $t('comments.checklist') }}
          </label>
          <checklist
            class="comment-checklist"
            :checklist="
              form.checklist.length
                ? form.checklist
                : [{ checked: false, text: '' }]
            "
            :frame="frame + 1"
            :revision="revision"
            :is-movie-preview="isMovie"
            sortable
            @add-item="onAddChecklistItem"
            @insert-item="onInsertChecklistItem"
            @move-item="onMoveChecklistItem"
            @remove-task="removeTask"
          />
          <label class="label">
            {{ $t('comments.attachments') }}
          </label>
          <div
            class="attachments"
            v-if="commentToEdit && (form.attachment_files || []).length > 0"
          >
            <div
              :key="'attachment-' + index"
              class="attachment-file"
              v-for="(attachment, index) in form.attachment_files"
            >
              {{ attachment.name }}
              <span
                :title="$t('main.remove')"
                role="button"
                tabindex="0"
                @click="removeAttachment(attachment)"
                @keydown.enter.prevent="removeAttachment(attachment)"
                @keydown.space.prevent="removeAttachment(attachment)"
              >
                <x-icon :size="12" />
              </span>
            </div>
          </div>
          <p class="empty-text" v-else>
            {{ $t('comments.no_attachments') }}
          </p>
        </form>
        <label class="label mt2">
          {{ $t('comments.attachments_to_add') }}
        </label>
        <div class="new-attachments">
          <div
            :key="'new-attachment-' + index"
            class="attachment-file"
            v-for="(attachment, index) in attachmentFiles"
          >
            {{ attachment.get('file').name }}
            <span
              role="button"
              tabindex="0"
              @click="removeNewAttachment(attachment)"
              @keydown.enter.prevent="removeNewAttachment(attachment)"
              @keydown.space.prevent="removeNewAttachment(attachment)"
              >x</span
            >
          </div>
        </div>

        <div>
          <!-- Zou takes an attachment of any format. -->
          <file-upload
            class="flexrow-item"
            accept=""
            :is-primary="false"
            :label="$t('main.select_file')"
            :multiple="true"
            @fileselected="onFileSelected"
            hide-file-names
          />
        </div>
        <modal-footer
          :confirm-label="$t('comments.save')"
          :error-text="
            isDeleted
              ? $t('comments.edit_deleted_error')
              : $t('comments.edit_error')
          "
          :is-disabled="!canSave"
          :is-error="isError || isDeleted"
          :is-loading="isLoading"
          @confirm="runConfirmation"
          @cancel="$emit('cancel')"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { XIcon } from '@lucide/vue'
import { computed, ref, toRef, watch } from 'vue'
import AtTa from 'vue-at/dist/vue-at-textarea'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import {
  useAtMentionsMembers,
  useAtSuggestions
} from '@/composables/atMentions'
import { useModal } from '@/composables/modal'
import { moveChecklistItem } from '@/lib/comments'
import { isSendShortcut } from '@/lib/keyboard'
import { remove } from '@/lib/models'
import { wrapPastedPath } from '@/lib/paste'
import { filterTaskStatusesForTask } from '@/lib/productions'
import { replaceTimeWithTimecode } from '@/lib/render'

import ModalFooter from '@/components/modals/ModalFooter.vue'
import Checklist from '@/components/widgets/Checklist.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import FileUpload from '@/components/widgets/FileUpload.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'
import TextField from '@/components/widgets/TextField.vue'

const route = useRoute()
const store = useStore()

const props = defineProps({
  active: { type: Boolean, default: false },
  commentToEdit: { type: Object, default: () => ({}) },
  fps: { type: Number, default: 25 },
  frame: { type: Number, default: 0 },
  // Deleted in another session, or moved to another task, since the window
  // opened.
  isDeleted: { type: Boolean, default: false },
  isError: { type: Boolean, default: false },
  isLoading: { type: Boolean, default: false },
  isMovie: { type: Boolean, default: false },
  productionId: { type: String, default: null },
  revision: { type: Number, default: 1 },
  taskTypes: { type: Array, default: () => [] },
  team: { type: Array, default: () => [] }
})

const emit = defineEmits(['cancel', 'confirm'])

useModal(toRef(props, 'active'), emit)

// On My Tasks, the task is not always of the current production.
const { membersForAts, atOptionsFilter } = useAtMentionsMembers(
  () => props.team,
  () => props.taskTypes,
  () => store.getters.getProductionDepartmentIds(props.productionId),
  () => props.productionId
)
const commentSuggestionsRef = ref(null)
// A frame points at a movie: a picture or no preview has none.
const { members: mentionMembers } = useAtSuggestions(
  commentSuggestionsRef,
  () => [
    ...membersForAts['@'].filter(member => !member.isTime || props.isMovie),
    ...membersForAts['#']
  ]
)

const attachmentFiles = ref([])
const attachmentFilesToDelete = ref([])
const inputLink = ref(null)
const textField = ref(null)
const form = ref({
  text: '',
  task_status_id: null,
  checklist: [{ checked: false, text: '' }],
  link: null
})

const currentProduction = computed(() => store.getters.currentProduction)
const getTaskStatusForCurrentUser = computed(
  () => store.getters.getTaskStatusForCurrentUser
)
// The hosts that pass no production show tasks of the current one.
const taskProductionId = computed(
  () => props.productionId || currentProduction.value?.id || ''
)

const isConceptTask = computed(() => route.path.includes('concept'))

const taskStatuses = computed(() => {
  if (isConceptTask.value) return getTaskStatusForCurrentUser.value(null, true)
  const statuses = getTaskStatusForCurrentUser.value(taskProductionId.value)
  const allowed = filterTaskStatusesForTask(
    statuses,
    store.getters.productionMap.get(taskProductionId.value),
    store.getters.taskMap.get(props.commentToEdit?.object_id)
  )
  // The comment can keep its own status, even if it is not allowed anymore.
  return statuses.filter(
    status =>
      allowed.includes(status) ||
      status.id === props.commentToEdit?.task_status_id
  )
})

const isPreviewsComment = computed(
  () => props.commentToEdit?.previews?.length > 0
)

const isValidForm = computed(() =>
  Boolean(
    !isPreviewsComment.value ||
    !form.value.link ||
    inputLink.value?.checkValidity()
  )
)

const canSave = computed(() => isValidForm.value && !props.isDeleted)

const runConfirmation = event => {
  // Enter in a field lands here too, past the grayed or loading confirm
  // button.
  if (!canSave.value || props.isLoading) return
  if (!event || event.keyCode === 13 || !event.keyCode) {
    emit('confirm', {
      id: props.commentToEdit.id,
      text: form.value.text,
      task_status_id: form.value.task_status_id,
      checklist: form.value.checklist.filter(item => item.text),
      newAttachmentFiles: attachmentFiles.value,
      attachmentFilesToDelete: attachmentFilesToDelete.value,
      links: form.value.link ? [form.value.link] : null
    })
  }
}

const onTextEnter = event => {
  if (isSendShortcut(event)) {
    runConfirmation()
  }
}

const removeTask = entry => {
  form.value.checklist = [...remove(form.value.checklist, entry)]
}

const removeAttachment = attachment => {
  form.value.attachment_files = remove(form.value.attachment_files, attachment)
  attachmentFilesToDelete.value.push(attachment)
}

const removeNewAttachment = attachment => {
  attachmentFiles.value = remove(attachmentFiles.value, attachment)
}

const onFileSelected = files => {
  attachmentFiles.value = files
}

const reset = () => {
  attachmentFiles.value = []
  attachmentFilesToDelete.value = []
  if (props.commentToEdit?.id) {
    form.value = {
      text: props.commentToEdit.text,
      task_status_id: props.commentToEdit.task_status_id,
      // Copy the items: the checklist widget edits them in place, a
      // cancelled edit must not change the displayed comment.
      checklist: (props.commentToEdit.checklist || []).map(item => ({
        ...item
      })),
      attachment_files: [...props.commentToEdit.attachment_files],
      link: props.commentToEdit.links?.[0]
    }
    if (form.value.checklist.length === 0) {
      form.value.checklist = [{ checked: false, text: '' }]
    }
  } else {
    form.value = {
      text: '',
      task_status_id: null,
      checklist: [{ checked: false, text: '' }],
      attachment_files: [],
      link: null
    }
  }
}

const onAddChecklistItem = item => {
  delete item.index
  form.value.checklist.push(item)
}

const onInsertChecklistItem = item => {
  form.value.checklist.splice(item.index, 0, item)
  form.value.checklist.forEach((entry, i) => {
    entry.index = i
  })
}

const onMoveChecklistItem = ({ from, to }) => {
  form.value.checklist = moveChecklistItem(form.value.checklist, from, to)
}

const onAtTextChanged = input => {
  if (props.isMovie && input.includes('@frame')) {
    form.value.text = replaceTimeWithTimecode(
      input,
      props.revision,
      props.frame + 1,
      props.fps
    )
  }
}

watch(() => props.commentToEdit, reset)

watch(
  () => props.active,
  active => {
    if (active) {
      setTimeout(() => {
        reset()
        textField.value?.focus()
      }, 100)
    }
  }
)
</script>

<style lang="scss" scoped>
.is-danger {
  color: $red;
  font-style: italic;
}

textarea {
  min-height: 8em;
  padding: var(--space-2);
}

.comment-checklist {
  overflow-y: auto;
  max-height: 200px;
  margin-bottom: var(--space-7);
}

.label.mt2 {
  margin-top: var(--space-7);
}

.new-attachments {
  max-height: 200px;
  margin-bottom: var(--space-4);
  overflow-y: auto;
  padding-right: var(--space-4);
}

.attachment-file {
  margin-top: 3px;
  margin-bottom: 3px;
  margin-left: 3px;
  margin-right: 3px;
  padding-bottom: 3px;
  border-bottom: 1px dashed $light-grey-light;

  span {
    cursor: pointer;
    float: right;
  }
}
</style>
