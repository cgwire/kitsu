<template>
  <article
    ref="wrapperRef"
    @drop="onDrop"
    @dragover="onDragover"
    @dragleave="onDragleave"
    class="add-comment word-break media"
    :class="{
      'is-dragging': isDragging
    }"
  >
    <div class="media-content">
      <div class="flexrow tab-row">
        <span
          :class="{
            active: mode === 'status'
          }"
          role="button"
          tabindex="0"
          @click="mode = 'status'"
          @keydown.enter.prevent="mode = 'status'"
          @keydown.space.prevent="mode = 'status'"
        >
          {{ $t('tasks.change_status') }}
        </span>
        <span
          :class="{
            active: mode === 'publish'
          }"
          role="button"
          tabindex="0"
          @click="mode = 'publish'"
          @keydown.enter.prevent="mode = 'publish'"
          @keydown.space.prevent="mode = 'publish'"
          v-if="!isConcept && !isCurrentUserClient"
        >
          {{ $t('tasks.publish_revision') }}
        </span>
      </div>

      <at-ta
        ref="commentSuggestionsRef"
        :ats="['#', '@']"
        :members="mentionMembers"
        name-key="full_name"
        :limit="2"
        :filter-match="atOptionsFilter"
        @update:value="onAtTextChanged"
        v-if="isCommentFieldShown && isMarkdownSource"
      >
        <template #item="{ item }">
          <comment-mention-item :item="item" />
        </template>
        <textarea
          ref="commentTextareaRef"
          class="textarea flexrow-item"
          :disabled="isUploading"
          :placeholder="$t('comments.add_comment')"
          :readonly="isLoading"
          rows="2"
          :style="{ '--focus-color': focusColor }"
          @keydown="onTextareaKeydown"
          @keydown.enter="onTextareaEnter"
          @paste="wrapPastedPath"
          v-autosize
          v-focus
          v-model="text"
        ></textarea>
      </at-ta>
      <comment-editor
        ref="commentEditorRef"
        autofocus
        :disabled="isUploading"
        :filter-match="atOptionsFilter"
        :members="mentionMembers"
        :mention-text="mentionText"
        :placeholder="$t('comments.add_comment')"
        :readonly="isLoading"
        :style="{ '--focus-color': focusColor }"
        @submit="postComment"
        @unsupported="isMarkdownSource = true"
        v-else-if="isCommentFieldShown"
        v-model="text"
      >
        <template #item="{ item }">
          <comment-mention-item :item="item" />
        </template>
      </comment-editor>
      <formatting-toolbar
        :is-source="isMarkdownSource"
        @select="onSelectFormat"
        @toggle-source="toggleMarkdownSource"
        v-if="isFormattingShown && isCommentFieldShown"
      />
      <div
        class="flexrow link-field"
        v-if="mode === 'publish' && showLinkField"
      >
        <label class="flexrow-item has-text-right" for="input-link">
          {{ $t('main.link') }}
        </label>
        <input
          id="input-link"
          ref="inputLinkRef"
          class="input flexrow-item filler preview-link"
          placeholder="https://..."
          type="url"
          v-model.trim="link"
        />
        <span
          class="flexrow-item remove-button"
          :aria-label="$t('main.remove')"
          role="button"
          tabindex="0"
          @click.prevent="toggleLinkField(true)"
          @keydown.enter.prevent="toggleLinkField(true)"
          @keydown.space.prevent="toggleLinkField(true)"
        >
          <x-icon :size="14" />
        </span>
      </div>
      <div class="post-area">
        <checklist
          class="checklist"
          :checklist="checklistItems"
          :frame="frame + 1"
          :revision="revision"
          :is-movie-preview="isMovie"
          sortable
          @add-item="onAddChecklistItem"
          @insert-item="onInsertChecklistItem"
          @move-item="onMoveChecklistItem"
          @remove-task="removeTask"
          v-if="checklistItems.length > 0"
        />

        <div v-if="mode === 'publish'" class="post-area mt1">
          <div class="attachment-title" v-if="previewForms.length > 0">
            {{ $t('comments.previews') }}
          </div>
          <div
            :key="'preview-' + index"
            class="preview-file"
            v-for="(preview, index) in previewForms"
          >
            <div class="file-line">
              {{ shortenText(preview.get('file').name, 40) }}
              <span
                class="remove-button"
                :aria-label="$t('main.remove')"
                role="button"
                tabindex="0"
                @click="$emit('remove-preview', preview)"
                @keydown.enter.prevent="$emit('remove-preview', preview)"
                @keydown.space.prevent="$emit('remove-preview', preview)"
              >
                <x-icon :size="14" />
              </span>
            </div>
            <div class="progress-wrapper">
              <div
                class="progress"
                :style="{
                  width: (uploadProgress[preview.get('file').name] || 0) + '%'
                }"
              ></div>
            </div>
          </div>

          <div class="flexrow preview-section">
            <button
              class="button flexrow-item preview-button"
              @click="$emit('add-preview')"
            >
              {{ $t('comments.add_preview') }}
            </button>
          </div>
          <div class="flexrow mt2 mb1" v-if="nextRevision !== undefined">
            <label
              class="flexrow-item column has-text-right"
              for="input-revision"
            >
              {{ $t('tasks.new_revision_number') }}
            </label>
            <input
              id="input-revision"
              class="input flexrow-item column preview-revision"
              :class="{
                'below-current': isRevisionBelowCurrent || isRevisionTaken
              }"
              type="number"
              :min="0"
              pattern="[0-9]"
              :placeholder="revision + 1"
              @enter="$emit('add-preview')"
              v-model.trim="nextRevision"
            />
            <span
              class="flexrow-item remove-button preview-delete-revision"
              :title="$t('tasks.auto_revision')"
              role="button"
              tabindex="0"
              @click.prevent="nextRevision = undefined"
              @keydown.enter.prevent="nextRevision = undefined"
              @keydown.space.prevent="nextRevision = undefined"
            >
              <x-icon :size="14" />
            </span>
          </div>
        </div>

        <div class="attachment-title" v-if="attachments.length > 0">
          {{ $t('comments.attachments') }}
        </div>
        <template
          :key="'attachment-' + index"
          v-for="(attach, index) in sortedAttachments"
        >
          <div
            class="attachment-image"
            :title="attach.get('file').name"
            v-if="isImageAttachment(attach)"
          >
            <img :src="attachmentURL(attach)" :alt="attach.get('file').name" />
            <span
              class="attachment-remove"
              :aria-label="$t('main.remove')"
              role="button"
              tabindex="0"
              @click="removeAttachment(attach)"
              @keydown.enter.prevent="removeAttachment(attach)"
              @keydown.space.prevent="removeAttachment(attach)"
            >
              <x-icon :size="14" />
            </span>
          </div>
          <div
            class="attachment-file file-line"
            :title="attach.get('file').name"
            v-else
          >
            {{ shortenText(attach.get('file').name, 70) }}
            <span
              class="remove-button"
              :aria-label="$t('main.remove')"
              role="button"
              tabindex="0"
              @click="removeAttachment(attach)"
              @keydown.enter.prevent="removeAttachment(attach)"
              @keydown.space.prevent="removeAttachment(attach)"
            >
              <x-icon :size="14" />
            </span>
          </div>
        </template>

        <div class="flexrow button-row mt1">
          <button-simple
            class="formatting-button"
            :active="isFormattingShown"
            :aria-pressed="isFormattingShown"
            icon="type"
            type="button"
            :title="$t('comments.formatting.title')"
            @click="toggleFormatting"
            v-if="isCommentFieldShown"
          />
          <emoji-button @select="onSelectEmoji" v-if="mode === 'status'" />
          <button-simple
            :class="{
              active: attachments.length !== 0
            }"
            icon="attach"
            :title="$t('comments.add_attachment')"
            @click="onAddCommentAttachmentClicked()"
            v-if="mode === 'status'"
          />
          <button-simple
            :class="{
              active: checklistItems.length !== 0
            }"
            icon="list"
            :title="$t('comments.add_checklist')"
            @click="addChecklistEntry(-1)"
            v-if="mode === 'status'"
          />
          <button-simple
            :active="isFrameAddition"
            :aria-pressed="isFrameAddition"
            icon="clock"
            :title="$t('comments.add_frame_to_comment')"
            @click="isFrameAddition = !isFrameAddition"
            v-if="canAddFrame"
          />
          <button-simple
            :class="{
              active: showCommentArea
            }"
            icon="comment"
            :title="$t('comments.add_comment')"
            @click="showCommentArea = !showCommentArea"
            v-if="mode === 'publish'"
          />
          <button-simple
            :class="{
              active: showLinkField
            }"
            icon="link"
            :title="$t('comments.add_link')"
            @click="toggleLinkField"
            v-if="mode === 'publish'"
          />
          <button
            type="button"
            class="button for-client-toggle"
            :class="{ active: forClient }"
            :title="
              forClient
                ? $t('comments.for_client_on')
                : $t('comments.for_client_off')
            "
            @click="forClient = !forClient"
            v-if="isCurrentUserManager"
          >
            <eye-icon class="icon" v-if="forClient" />
            <eye-off-icon class="icon" v-else />
          </button>
          <button
            type="button"
            class="button draft-toggle"
            :class="{ active: isDraft }"
            :title="
              isDraft ? $t('comments.draft_on') : $t('comments.draft_off')
            "
            @click="isDraft = !isDraft"
            v-if="isCurrentUserManager && mode === 'status'"
          >
            <lock-icon class="icon" v-if="isDraft" />
            <lock-open-icon class="icon" v-else />
          </button>
          <div class="flexrow post-group">
            <combobox-status
              class="status-selector"
              :narrow="true"
              :color-only="true"
              :task-status-list="taskStatus"
              :production-id="task.project_id"
              v-model="task_status_id"
              v-if="!isStatusLocked && !isDraft"
            />
            <button-simple
              class="post-button"
              :aria-busy="isLoading"
              :class="{
                'is-sending': isPlaneFlying
              }"
              icon="send"
              :disabled="!isValidForm"
              :text="
                mode === 'publish' ? $t('tasks.publish') : $t('tasks.post')
              "
              :title="
                mode === 'publish'
                  ? $t('tasks.publish')
                  : $t('comments.post_status')
              "
              @animationiteration="onPlaneLanded"
              @click="
                runAddComment(
                  text,
                  attachments,
                  checklistItems,
                  task_status_id,
                  nextRevision,
                  link
                )
              "
            />
          </div>
        </div>

        <div class="error pull-right" v-if="isError">
          <em>{{ $t('comments.error') }}</em>
        </div>
        <div class="error pull-right" v-if="isMaxRetakesError">
          <em>{{ $t('comments.max_retakes_error') }}</em>
        </div>
        <div class="error pull-right" v-if="unreadablePictureName">
          <em>
            {{
              $t('comments.unreadable_picture_error', {
                name: unreadablePictureName
              })
            }}
          </em>
        </div>
        <div
          class="error pull-right unsupported-files"
          v-if="unsupportedFileNames.length > 0"
        >
          <em
            :key="`unsupported-file-${index}`"
            v-for="(name, index) in unsupportedFileNames"
          >
            {{ $t('comments.unsupported_file_error', { name }) }}
          </em>
        </div>
        <div class="error pull-right" v-if="isRevisionTaken">
          <em>
            {{
              $t('comments.revision_taken_error', {
                revision: Number(nextRevision)
              })
            }}
          </em>
        </div>
        <div class="error pull-right" v-if="errors.unknownStatus">
          <em>{{ $t('comments.unknown_status_error') }}</em>
        </div>
      </div>
    </div>

    <add-attachment-modal
      ref="addAttachmentModalRef"
      :active="modals.addCommentAttachment"
      :is-loading="loading.addCommentAttachment"
      :is-movie="isMovie"
      :is-picture="isPicture"
      :title="`${task.entity_name} / ${
        taskTypeMap.get(task.task_type_id)?.name || ''
      }`"
      :name-prefix="attachmentNamePrefix"
      @cancel="onCloseCommentAttachment"
      @confirm="addCommentAttachment"
      @add-snapshots="$emit('annotation-snapshots-requested')"
      @add-snapshots-with-label="
        $emit('annotation-snapshots-with-label-requested')
      "
    />
    <confirm-modal
      :active="modals.confirmFeedbackPublish"
      :text="$t('comments.confirm_publish')"
      :confirm-button-text="$t('comments.confirm_publish_button')"
      @cancel="modals.confirmFeedbackPublish = false"
      @confirm="
        () => {
          modals.confirmFeedbackPublish = false
          runAddComment(
            text,
            attachments,
            checklistItems,
            task_status_id,
            nextRevision,
            link,
            true
          )
        }
      "
    />
  </article>
</template>

<script setup>
import { EyeIcon, EyeOffIcon, LockIcon, LockOpenIcon, XIcon } from '@lucide/vue'
import {
  computed,
  inject,
  nextTick,
  onBeforeMount,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch
} from 'vue'
import AtTa from 'vue-at/dist/vue-at-textarea'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { moveChecklistItem } from '@/lib/comments'
import drafts from '@/lib/drafts'
import files, { matchesAccept } from '@/lib/files'
import { formatSelection, formatShortcut } from '@/lib/formatting'
import { isSendShortcut } from '@/lib/keyboard'
import { remove } from '@/lib/models'
import { wrapPastedPath } from '@/lib/paste'
import { replaceTimeWithTimecode } from '@/lib/render'
import preferences from '@/lib/preferences'
import strings from '@/lib/string'
import filesApi from '@/store/api/files'

import {
  useAtMentionsMembers,
  useAtSuggestions
} from '@/composables/atMentions'

import AddAttachmentModal from '@/components/modals/AddAttachmentModal.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checklist from '@/components/widgets/Checklist.vue'
import CommentEditor from '@/components/widgets/CommentEditor.vue'
import CommentMentionItem from '@/components/widgets/CommentMentionItem.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import EmojiButton from '@/components/widgets/EmojiButton.vue'
import FormattingToolbar from '@/components/widgets/FormattingToolbar.vue'

const REVISION_NUMBER_REGEX = /v(\d+)/gi

const props = defineProps({
  frame: {
    type: Number,
    default: 0
  },
  isError: {
    type: Boolean,
    default: null
  },
  isMaxRetakesError: {
    type: Boolean,
    default: null
  },
  isMovie: {
    type: Boolean,
    default: false
  },
  isPicture: {
    type: Boolean,
    default: false
  },
  isLoading: {
    type: Boolean,
    default: null
  },
  // Set for someone who is in the conversation only because they were
  // mentioned: they may answer, but the status stays where the assignees
  // left it. The API enforces the same rule.
  isStatusLocked: {
    type: Boolean,
    default: false
  },
  task: {
    type: Object,
    default: () => {}
  },
  taskStatus: {
    type: Array,
    default: () => []
  },
  taskTypes: {
    type: Array,
    default: () => []
  },
  team: {
    type: Array,
    default: () => []
  },
  fps: {
    type: Number,
    default: 25
  },
  revision: {
    type: Number,
    default: 1
  },
  previewForms: {
    type: Array,
    default: () => []
  },
  unreadablePictureName: {
    type: String,
    default: ''
  }
})

const emit = defineEmits([
  'add-comment',
  'add-preview',
  'annotation-snapshots-requested',
  'annotation-snapshots-with-label-requested',
  'clear-files',
  'file-drop',
  'remove-preview'
])

const store = useStore()
const route = useRoute()
const draftComment = inject('draftComment')

const wrapperRef = ref(null)
const commentEditorRef = ref(null)
const commentTextareaRef = ref(null)
const inputLinkRef = ref(null)
const addAttachmentModalRef = ref(null)
const commentSuggestionsRef = ref(null)

// On My Tasks, the task is not always of the current production.
const { membersForAts, atOptionsFilter } = useAtMentionsMembers(
  () => props.team,
  () => props.taskTypes,
  () => store.getters.getProductionDepartmentIds(props.task?.project_id),
  () => props.task?.project_id
)
// vue-at gets one array of members: the form renders again at each frame
// of the player. A frame points at a movie: a picture or no preview has none.
const { members: mentionMembers } = useAtSuggestions(
  commentSuggestionsRef,
  () => [
    ...membersForAts['@'].filter(member => !member.isTime || props.isMovie),
    ...membersForAts['#']
  ]
)

const isFormattingShown = ref(
  preferences.getBoolPreference('comments:show-formatting')
)
const isMarkdownSource = ref(
  preferences.getBoolPreference('comments:markdown-source')
)
const isFrameAddition = ref(false)
const isDragging = ref(false)
// Dropped on the publish tab, they stay out of the revision.
const unsupportedFileNames = ref([])
const errors = reactive({
  addCommentAttachment: false,
  unknownStatus: false
})
const loading = reactive({
  addCommentAttachment: false
})
const modals = reactive({
  addCommentAttachment: false,
  confirmFeedbackPublish: false
})

const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
// Resolved against the commented task, not the route or currentProduction:
// this widget is hosted by TaskInfo, which can be shown outside a matching
// production route (Todos, MyChecks, ...).
const taskProductionRole = computed(() =>
  store.getters.currentUserRoleForProduction(props.task?.project_id)
)
const isCurrentUserArtist = computed(() =>
  props.task?.project_id
    ? ['user', 'vendor'].includes(taskProductionRole.value)
    : store.getters.isCurrentUserArtist
)
const isCurrentUserClient = computed(() =>
  props.task?.project_id
    ? taskProductionRole.value === 'client'
    : store.getters.isCurrentUserClient
)
const isCurrentUserManager = computed(() =>
  props.task?.project_id
    ? isCurrentUserAdmin.value || taskProductionRole.value === 'manager'
    : store.getters.isCurrentUserManager
)
const forClient = ref(false)
const isDraft = ref(false)
const isPlaneFlying = ref(false)
const productionMap = computed(() => store.getters.productionMap)
const taskStatusMap = computed(() => store.getters.taskStatusMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const uploadProgress = computed(() => store.getters.uploadProgress)

const attachmentNamePrefix = computed(() =>
  strings.attachmentNamePrefix(
    props.task?.entity_name,
    taskTypeMap.value.get(props.task?.task_type_id)?.name
  )
)

const attachments = computed({
  get: () => draftComment.attachments,
  set: value => {
    draftComment.attachments = value
  }
})

const isImageAttachment = form => form.get('file').type.startsWith('image')

const attachmentURL = form => URL.createObjectURL(form.get('file'))

// Show non-image attachments first, image thumbnails last, so the
// preview wall doesn't push lighter rows out of sight.
const sortedAttachments = computed(() => {
  const list = attachments.value || []
  return [
    ...list.filter(form => !isImageAttachment(form)),
    ...list.filter(form => isImageAttachment(form))
  ]
})

const checklistItems = computed({
  get: () => draftComment.checklist,
  set: value => {
    draftComment.checklist = value
    saveDraft()
  }
})

const link = computed({
  get: () => draftComment.link,
  set: value => {
    draftComment.link = value
  }
})

// The frame is one of the revision shown, not of the one to publish.
const canAddFrame = computed(() => props.isMovie && mode.value === 'status')

const mode = computed({
  get: () => draftComment.mode,
  set: value => {
    draftComment.mode = value
  }
})

const nextRevision = computed({
  get: () => draftComment.nextRevision,
  set: value => {
    draftComment.nextRevision = value
  }
})

const showCommentArea = computed({
  get: () => draftComment.showCommentArea,
  set: value => {
    draftComment.showCommentArea = value
  }
})

const isCommentFieldShown = computed(
  () => mode.value === 'status' || showCommentArea.value
)

// A comment without a file shows in the list at once: graying the form the
// time of the answer would only blink.
const isUploading = computed(
  () => props.isLoading && props.previewForms.length > 0
)

const showLinkField = computed({
  get: () => draftComment.showLinkField,
  set: value => {
    draftComment.showLinkField = value
  }
})

const task_status_id = computed({
  get: () => draftComment.task_status_id,
  set: value => {
    draftComment.task_status_id = value
  }
})

// The color of the status that goes with the comment. Todo is too pale to
// show the focus, and a draft or a locked status sends no choice.
const focusColor = computed(() => {
  const status = taskStatusMap.value.get(task_status_id.value)
  if (!status || props.isStatusLocked || isDraft.value) {
    return undefined
  }
  return status.name === 'Todo' ? 'var(--text-alt)' : status.color
})

const text = computed({
  get: () => draftComment.text,
  set: value => {
    draftComment.text = value
    saveDraft()
  }
})

const saveDraft = () => {
  drafts.setTaskDraft(props.task.id, {
    text: draftComment.text,
    checklist: draftComment.checklist,
    isDraft: isDraft.value
  })
}

// Checklist items are mutated in place (push/splice), so the computed
// setter doesn't fire; watch the array deeply to persist those edits.
watch(() => draftComment.checklist, saveDraft, { deep: true })
watch(isDraft, saveDraft)

const getAttachmentModal = () => {
  return addAttachmentModalRef.value
}

const isConcept = computed(() => {
  return route.path.includes('concept')
})

// Zou refuses a revision in use only once the comment is out, with its
// notifications and its status change. The publication of this box joins the
// store before its last file is up.
const isRevisionTaken = computed(() => {
  const value = nextRevision.value
  if (mode.value !== 'publish' || props.isLoading) return false
  if (value === undefined || value === '') return false
  return store.getters.isTaskRevisionTaken(props.task?.id, Number(value))
})

const isValidForm = computed(() => {
  return Boolean(
    mode.value === 'status' ||
    (mode.value === 'publish' &&
      props.previewForms.length &&
      !isRevisionTaken.value &&
      (nextRevision.value === undefined ||
        nextRevision.value === '' ||
        nextRevision.value > -1) &&
      (!showLinkField.value ||
        !link.value ||
        inputLinkRef.value?.checkValidity()))
  )
})

// Warn (without blocking) when the chosen revision is not greater than
// the current one: allowed since revision 0 is valid, but worth flagging.
const isRevisionBelowCurrent = computed(() => {
  const value = nextRevision.value
  if (value === undefined || value === '') return false
  return Number(value) <= props.revision
})

const shortenText = strings.shortenText

const toggleLinkField = (reset = false) => {
  showLinkField.value = !showLinkField.value
  if (showLinkField.value) {
    nextTick(() => {
      inputLinkRef.value?.focus()
    })
  }
  if (reset) {
    link.value = null
  }
}

const runAddComment = (
  textVal,
  attachmentsVal,
  checklistVal,
  taskStatusId,
  revisionVal,
  linkVal,
  force = false
) => {
  if (!isValidForm.value || props.isLoading) {
    return
  }
  if (props.isStatusLocked || isDraft.value) {
    // The selector is hidden in this mode. When someone else changes the
    // status, the store updates the task in place, which the task watcher
    // misses: the API rejects a comment with any other status.
    task_status_id.value = props.task.task_status_id
    taskStatusId = task_status_id.value
  }
  // A status id that no longer resolves usually means a stale cache, so tell
  // the user to reload rather than posting a comment with no status.
  const taskStatus = taskStatusMap.value.get(task_status_id.value)
  if (!taskStatus) {
    errors.unknownStatus = true
    return
  }
  errors.unknownStatus = false
  if (
    taskStatus.is_feedback_request &&
    props.previewForms.length === 0 &&
    !force
  ) {
    modals.confirmFeedbackPublish = true
    return
  }

  // The button hides where it has no use, and stays on.
  if (isFrameAddition.value && canAddFrame.value) {
    textVal = '@frame \n\n' + textVal
    textVal = replaceTimeWithTimecode(
      textVal,
      props.revision,
      props.frame + 1,
      props.fps
    )
  }

  // The extra preview modal of the panel may upload at the same time.
  store.commit(
    'CLEAR_UPLOAD_PROGRESS',
    props.previewForms.map(form => form.get('file').name)
  )
  if (mode.value === 'publish') {
    if (!showCommentArea.value) textVal = ''
    attachmentsVal = []
    checklistVal = []
  } else {
    checklistVal = checklistVal.filter(item => item.text)
  }

  if (revisionVal === '' || revisionVal === undefined) {
    revisionVal = undefined
  } else {
    revisionVal = Number(revisionVal)
    if (isNaN(revisionVal) || revisionVal < 0) {
      revisionVal = undefined
    }
  }

  if (!showLinkField.value) {
    linkVal = null
  }

  emit(
    'add-comment',
    textVal,
    attachmentsVal,
    checklistVal,
    taskStatusId,
    revisionVal,
    linkVal,
    forClient.value,
    isDraft.value
  )
}

const postComment = () => {
  runAddComment(
    text.value,
    attachments.value,
    checklistItems.value,
    task_status_id.value,
    nextRevision.value,
    link.value
  )
}

// Ctrl+Enter, or Cmd+Enter on a Mac. A single listener, so that a press with
// both keys held posts the comment once.
// A fast answer does not cut the flight: the plane stops once it is back.
const onPlaneLanded = () => {
  if (!props.isLoading) isPlaneFlying.value = false
}

const onTextareaEnter = event => {
  if (isSendShortcut(event)) postComment()
}

const onSelectFormat = format => {
  if (isMarkdownSource.value) {
    formatSelection(commentTextareaRef.value, format)
  } else {
    commentEditorRef.value?.format(format)
  }
}

// The frame item of the editor goes in as its timecode, like the one of the
// source once vue-at wrote it.
const mentionText = (item, char) =>
  item.isTime
    ? replaceTimeWithTimecode(
        '@frame',
        props.revision,
        props.frame + 1,
        props.fps
      )
    : `${char}${item.full_name}`

const toggleMarkdownSource = () => {
  isMarkdownSource.value = !isMarkdownSource.value
  preferences.setBoolPreference(
    'comments:markdown-source',
    isMarkdownSource.value
  )
  nextTick(focus)
}

const onTextareaKeydown = event => {
  const format = formatShortcut(event)
  if (format) {
    event.preventDefault()
    onSelectFormat(format)
  }
}

const toggleFormatting = () => {
  isFormattingShown.value = !isFormattingShown.value
  preferences.setBoolPreference(
    'comments:show-formatting',
    isFormattingShown.value
  )
}

const reset = () => {
  text.value = ''
  link.value = null
  attachments.value = []
  checklistItems.value = []
  nextRevision.value = undefined
  forClient.value = false
  isDraft.value = false
  unsupportedFileNames.value = []
}

// The panel empties the box while Zou saves the comment, and fills it again
// on a refusal.
const takeContent = () => {
  const content = {
    attachments: attachments.value,
    checklist: checklistItems.value,
    forClient: forClient.value,
    isDraft: isDraft.value,
    text: text.value
  }
  reset()
  return content
}

const putContentBack = content => {
  attachments.value = content.attachments
  checklistItems.value = content.checklist
  forClient.value = content.forClient
  isDraft.value = content.isDraft
  text.value = content.text
}

const focus = () => {
  commentEditorRef.value?.focus()
  const textarea = commentTextareaRef.value
  if (textarea) {
    textarea.focus()
    const caretPosition = textarea.value.length
    textarea.setSelectionRange(caretPosition, caretPosition)
  }
}

const getRevision = form => {
  if (!form) {
    return undefined
  }
  const file = form.get('file')
  const rgxMatches = file.name.matchAll(REVISION_NUMBER_REGEX)
  const revision = Array.from(rgxMatches).pop()?.[1]
  return revision
}

const onAddChecklistItem = item => {
  delete item.index
  checklistItems.value.push(item)
}

const onInsertChecklistItem = item => {
  checklistItems.value.splice(item.index, 0, item)
  for (let i = 0; i < checklistItems.value.length; i++) {
    checklistItems.value[i].index = i
  }
}

const onMoveChecklistItem = ({ from, to }) => {
  checklistItems.value = moveChecklistItem(checklistItems.value, from, to)
}

const resetStatus = () => {
  if (props.isStatusLocked) {
    task_status_id.value = props.task.task_status_id
    return
  }
  const taskStatus = taskStatusMap.value.get(props.task.task_status_id)
  if (
    store.getters.isTaskStatusAllowedForCurrentUser(
      props.task.project_id,
      taskStatus
    )
  ) {
    task_status_id.value = props.task.task_status_id
  } else {
    task_status_id.value = props.taskStatus[0]?.id
  }
}

const onDragover = () => {
  isDragging.value = true
}

const onDragleave = () => {
  isDragging.value = false
}

const onDrop = event => {
  // The attachment modal renders inside this widget and handles its own drops
  if (event.target.closest?.('.attachment-modal-box')) return

  const forms = []
  for (let i = 0; i < event.dataTransfer.files.length; i++) {
    const form = new FormData()
    form.append('file', event.dataTransfer.files[i])
    forms.push(form)
  }
  if (mode.value === 'publish') {
    // A drop brings any file: Zou would refuse one of another format once
    // the comment is out.
    const isSupported = form =>
      matchesAccept(form.get('file'), files.ALL_EXTENSIONS_STRING)
    unsupportedFileNames.value = forms
      .filter(form => !isSupported(form))
      .map(form => form.get('file').name)
    emit('file-drop', forms.filter(isSupported))
  } else {
    addCommentAttachment(forms)
  }
  isDragging.value = false
}

/*
 * When a file is pasted in the comment area, it adds it to the attachments.
 */
const onPaste = event => {
  if (modals.addCommentAttachment) return
  const field = document.activeElement
  const isInField =
    field === commentTextareaRef.value ||
    Boolean(commentEditorRef.value?.$el.contains(field))
  if (!isInField) return
  const pastedFiles = event.clipboardData.files
  if (pastedFiles.length > 0) {
    const form = new FormData()
    form.append('file', pastedFiles[0])
    addCommentAttachment([form])
  }
}

const onAddCommentAttachmentClicked = () => {
  modals.addCommentAttachment = true
}

const addCommentAttachment = forms => {
  onCloseCommentAttachment()
  attachments.value = attachments.value.concat(forms)
}

// Closing the attachment dialog stops the snapshots being taken: they would
// land in the closed dialog, which empties itself when it opens again.
let snapshotsController = null

const onCloseCommentAttachment = () => {
  snapshotsController?.abort()
  modals.addCommentAttachment = false
}

const removeAttachment = attach => {
  attachments.value = attachments.value.filter(a => a !== attach)
}

const addChecklistEntry = index => {
  if (index === -1 || index === checklistItems.value.length - 1) {
    checklistItems.value.push({
      text: '',
      checked: false
    })
  }
}

const removeTask = entry => {
  checklistItems.value = remove(checklistItems.value, entry)
}

const setValue = async comment => {
  checklistItems.value = JSON.parse(JSON.stringify(comment.checklist || []))
  text.value = comment.text

  // duplicate attachment files, one download at a time
  const duplicatedAttachments = []
  for (const attachment of comment.attachment_files) {
    try {
      const fileBlob = await filesApi.getAttachmentFileBlob(attachment)
      const formData = new FormData()
      formData.append('file', fileBlob, attachment.name)
      duplicatedAttachments.push(formData)
    } catch (err) {
      console.error(err)
    }
  }
  attachments.value = duplicatedAttachments
}

const onAtTextChanged = input => {
  if (props.isMovie && input.includes('@frame')) {
    text.value = replaceTimeWithTimecode(
      input,
      props.revision,
      props.frame + 1,
      props.fps
    )
  }
}

const setAnnotationSnapshots = snapshotFiles => {
  getAttachmentModal().addFiles(snapshotFiles)
}

// Returns the signal that stops the snapshots.
const showAnnotationLoading = (kind = 'standard') => {
  snapshotsController = new AbortController()
  getAttachmentModal().showAnnotationLoading(kind)
  return snapshotsController.signal
}

const hideAnnotationLoading = () => {
  snapshotsController = null
  getAttachmentModal().hideAnnotationLoading()
}

const onSelectEmoji = emoji => {
  if (isMarkdownSource.value) {
    text.value = strings.insertInTextArea(commentTextareaRef.value, emoji.i)
  } else {
    commentEditorRef.value?.insertText(emoji.i)
  }
}

onBeforeMount(() => {
  if (!attachments.value) {
    attachments.value = []
  }
  if (!checklistItems.value) {
    checklistItems.value = []
  }
})

onMounted(() => {
  isFrameAddition.value = preferences.getBoolPreference(
    'comments:add-frame-when-posting',
    false
  )
  // The player of the task panel holds a hidden form on the same draft,
  // which mounts with the first revision shown: it keeps the tab in use.
  if (isCurrentUserClient.value) {
    mode.value = 'status'
  } else if (mode.value === undefined) {
    const production = productionMap.value.get(props.task.project_id)
    mode.value =
      production?.is_publish_default_for_artists && isCurrentUserArtist.value
        ? 'publish'
        : 'status'
  }

  nextTick(() => {
    ;[
      'drag',
      'dragstart',
      'dragend',
      'dragover',
      'dragenter',
      'dragleave',
      'drop'
    ].forEach(evt => {
      if (wrapperRef.value) {
        wrapperRef.value.addEventListener(evt, e => {
          e.preventDefault()
          e.stopPropagation()
        })
      }
    })
  })
  window.addEventListener('paste', onPaste, false)
})

onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste, false)
  snapshotsController?.abort()
})

watch(
  () => props.task,
  () => {
    resetStatus()
    unsupportedFileNames.value = []
    const draft = drafts.getTaskDraft(props.task.id)
    // Before the text, whose setter saves both.
    isDraft.value = mode.value === 'status' && Boolean(draft?.isDraft)
    text.value = draft?.text || ''
    checklistItems.value = draft?.checklist || []
  },
  { immediate: true }
)

// The task panel keeps the form from one task to the next, across
// productions. A client is moved off the publish tab. An artist of a
// production that publishes by default is not moved onto it, unlike at
// mount: that would empty the checklist of the draft.
watch(
  () => props.isLoading,
  isLoading => {
    if (isLoading) isPlaneFlying.value = true
  }
)

watch(isCurrentUserClient, isClient => {
  if (isClient && mode.value === 'publish') {
    mode.value = 'status'
  }
})

watch(mode, () => {
  unsupportedFileNames.value = []
  if (mode.value === 'publish') {
    // A draft cannot carry previews: the toggle hides in this mode, so its
    // state must not live on invisibly.
    isDraft.value = false
    checklistItems.value = []
    attachments.value = []
    if (text.value && text.value.length > 0) {
      showCommentArea.value = true
    }
  } else {
    emit('clear-files')
  }
})

watch(isFrameAddition, value => {
  preferences.setPreference('comments:add-frame-when-posting', value)
})

watch(
  () => props.previewForms,
  () => {
    const form = props.previewForms?.findLast(form => getRevision(form) > -1)
    nextRevision.value = getRevision(form)
  },
  { deep: true, immediate: true }
)

defineExpose({
  reset,
  focus,
  resetStatus,
  putContentBack,
  setValue,
  takeContent,
  setAnnotationSnapshots,
  showAnnotationLoading,
  hideAnnotationLoading
})
</script>

<style lang="scss" scoped>
.media {
  align-items: flex-start;
  display: flex;
  text-align: left;

  :deep(.content:not(:last-child)) {
    margin-bottom: var(--space-3);
  }

  & + .media {
    border-top: 1px solid rgba(var(--border-rgb), 0.5);
    margin-top: var(--space-4);
    padding-top: var(--space-4);
  }
}

.media-content {
  flex-basis: auto;
  flex-grow: 1;
  flex-shrink: 1;
  text-align: left;
}

// article: one more step than the colors the panel and the page give the form
article.add-comment {
  border-radius: var(--radius-lg);
  padding: 0;

  &.is-dragging {
    background: var(--background-selectable);
    border-color: var(--text-selected);
    border-style: dashed;
  }
}

.add-comment {
  background: var(--background-block);
  border: 1px solid var(--border);
  transition:
    background-color var(--duration-fast) ease,
    border-color var(--duration-fast) ease;

  // vue-at opens its list upward, out of the task panel
  :deep(.atwho-view) {
    bottom: auto;
    top: var(--space-1);
  }

  textarea {
    background: none;
    border: 1px solid var(--border-alt);
    border-radius: var(--radius-md);
    box-shadow: none;
    margin: 0 var(--space-2);
    max-height: 300px;
    min-height: 57px;
    min-width: 0;
    padding: var(--space-2);
    transition: border-color var(--duration-fast) ease;
    width: calc(100% - 2 * var(--space-2));

    &:focus {
      border-color: var(--focus-color, #{$green});
    }

    &:disabled {
      background: none;
      opacity: 0.6;
    }
  }
}

.preview-revision {
  max-width: 30%;

  &.below-current {
    border-color: $red;
    color: $red;
  }
}

.remove-button {
  align-items: center;
  border-radius: 50%;
  color: var(--text-alt);
  cursor: pointer;
  display: inline-flex;
  flex: 0 0 24px;
  height: 24px;
  justify-content: center;

  &:hover {
    background: var(--background-hover);
    color: var(--text);
  }
}

.input {
  border-radius: var(--radius-md);
  &:invalid {
    color: $red;
  }
}

.mt1 {
  margin-top: var(--space-2);
}

.status-selector {
  margin: 0;

  :deep(.status-combo) {
    margin-top: 0;
  }
}

// Dashed as a drop area: a file dropped on the form goes there.
.preview-button {
  background: none;
  border: 1px dashed var(--border-alt);
  color: var(--text-alt);
  height: 40px;
  margin: 0;
  width: 100%;

  &:hover {
    background: var(--background-hover);
    border: 1px dashed var(--text-alt);
    color: var(--text);
  }
}

.button-row {
  // in a narrow panel, the status and the post button go under the icons
  flex-wrap: wrap;
  gap: var(--space-1);
  // the frame of the first icon falls on the border of the field
  margin-left: -0.5px;
  padding-bottom: var(--space-2);

  .button:not(.post-button),
  :deep(.emoji-button) {
    background: none;
    border: 0;
    box-shadow: none;
    color: var(--text-alt);
    margin: 0;
    // tight: a manager has seven of them beside a movie
    padding: 0 var(--space-1);
    transition: color var(--duration-fast) ease;

    &:hover {
      color: var(--text);
    }

    // as in the formatting toolbar: a background would be a narrow strip
    &.active {
      color: var(--text-selected);
    }
  }

  .post-button {
    border-color: var(--border);
    color: var(--text);
    font-weight: 500;
    // as high as the status beside it
    height: 34px;
    margin: 0;
    padding-right: var(--space-4);
    transition: background-color var(--duration-fast) ease;

    &:not(:first-child) {
      border-bottom-left-radius: 0;
      border-left: 0;
      border-top-left-radius: 0;
    }

    &:hover {
      background: var(--background-hover);
    }

    &:disabled {
      color: var(--text-placeholder);
    }
  }
}

// The paper plane of the button takes off, and comes back, until the comment
// is saved.
.post-button.is-sending {
  overflow: hidden;

  :deep(.icon) {
    animation: take-off 1.2s ease-in-out infinite;
  }
}

// Without the animation nothing tells when the plane is back: only the time
// of the save shows.
@media (prefers-reduced-motion: reduce) {
  .post-button.is-sending :deep(.icon) {
    animation: none;
  }

  .post-button[aria-busy='true'] :deep(.icon) {
    opacity: 0.5;
  }
}

@keyframes take-off {
  15% {
    transform: translate(-2px, 2px);
  }

  50% {
    opacity: 0;
    transform: translate(24px, -24px);
  }

  51% {
    opacity: 0;
    transform: translate(-24px, 24px);
  }

  85%,
  100% {
    opacity: 1;
    transform: none;
  }
}

.post-group {
  margin-left: auto;
}

// As the tabs of the revisions above the form
.tab-row {
  gap: var(--space-1);
  padding: var(--space-2);

  span {
    border-radius: var(--radius-md);
    color: var(--text-alt);
    cursor: pointer;
    flex: 1;
    font-weight: 500;
    line-height: 28px;
    padding: 0 var(--space-3);
    text-align: center;
    transition:
      background-color var(--duration-fast) ease,
      color var(--duration-fast) ease;

    &:hover {
      background: var(--background-hover);
      color: var(--text);
    }
  }

  span.active {
    background: var(--background-selectable);
    color: var(--text-strong);
  }
}

.attachment-title {
  color: var(--text-alt);
  font-size: var(--font-size-xs);
  margin: var(--space-2) 0 var(--space-1);
}

.file-line {
  align-items: center;
  display: flex;
  gap: var(--space-2);
  justify-content: space-between;
}

.attachment-file,
.preview-file {
  background: var(--background-page);
  border-radius: var(--radius-md);
  margin-bottom: var(--space-1);
  padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
}

.attachment-image {
  display: inline-block;
  margin: 3px;
  position: relative;
  vertical-align: top;

  img {
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
    display: block;
    max-height: 80px;
    max-width: 120px;
    object-fit: cover;
  }

  .attachment-remove {
    background: rgba(0, 0, 0, 0.6);
    align-items: center;
    border-radius: 50%;
    color: white;
    cursor: pointer;
    display: flex;
    height: 20px;
    justify-content: center;
    position: absolute;
    right: 2px;
    top: 2px;
    width: 20px;
  }
}

// One line per file, like the list of the files to publish.
.unsupported-files em {
  display: block;
}

.link-field {
  margin: var(--space-2);
}

.post-area {
  padding: 0 var(--space-2);
  position: relative;

  .post-area {
    padding: 0;
  }
}

.checklist {
  margin-top: var(--space-2);
}

.progress-wrapper {
  background: var(--border);
  border-radius: var(--radius-pill);
  height: 4px;
  margin: var(--space-1) var(--space-2) var(--space-1) 0;
  overflow: hidden;
}

.progress {
  background-color: $light-green;
  height: 100%;
  width: 100%;
}

input[type='number']::-webkit-outer-spin-button,
input[type='number']::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

input[type='number'] {
  -moz-appearance: textfield;
}
</style>
