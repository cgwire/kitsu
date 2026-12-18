<template>
  <aside class="shared-comments-panel flexcolumn" ref="panelRef">
    <form class="post-form" @submit.prevent="submitComment" v-if="canPost">
      <textarea
        ref="textareaRef"
        class="comment-input"
        rows="4"
        :placeholder="$t('share.comment_placeholder')"
        :disabled="submitting"
        @keydown="onTextareaKeydown"
        v-autosize
        v-model="commentText"
      ></textarea>
      <checklist
        class="draft-checklist"
        :checklist="checklistItems"
        :frame="(currentFrame || 0) + 1"
        :revision="entity?.preview_file_revision || 1"
        :is-movie-preview="isMovie && currentFrame != null"
        @add-item="onAddChecklistItem"
        @insert-item="onInsertChecklistItem"
        @remove-task="removeChecklistEntry"
        @time-code-clicked="onChecklistTimeCodeClicked"
        v-if="checklistItems.length > 0"
      />
      <ul class="draft-attachments" v-if="pendingAttachments.length">
        <li
          class="draft-attachment flexrow"
          :key="`attachment-${index}`"
          v-for="(form, index) in pendingAttachments"
        >
          <paperclip-icon class="draft-attachment-icon" :size="14" />
          <span class="draft-attachment-name filler">
            {{ form.get('file').name }}
          </span>
          <button
            type="button"
            class="chip-remove"
            :title="$t('main.delete')"
            @click="removePendingAttachment(index)"
          >
            <x-icon :size="14" />
          </button>
        </li>
      </ul>
      <div class="form-tools flexrow">
        <span class="tool-button-slot">
          <emoji-button @select="insertEmoji" />
        </span>
        <button
          type="button"
          class="tool-button"
          :class="{ active: pendingAttachments.length > 0 }"
          :title="$t('comments.add_attachment')"
          @click="openAttachmentPicker"
        >
          <paperclip-icon :size="16" />
        </button>
        <button
          type="button"
          class="tool-button"
          :title="$t('comments.add_frame_to_comment')"
          @click="insertFrameMention"
          v-if="isMovie && currentFrame != null"
        >
          <film-icon :size="16" />
        </button>
        <button
          type="button"
          class="tool-button"
          :class="{ active: checklistItems.length > 0 }"
          :title="$t('comments.add_checklist')"
          @click="addChecklistItem"
        >
          <list-icon :size="16" />
        </button>
        <div class="filler"></div>
        <div class="post-compound flexrow">
          <combobox-status
            class="status-selector"
            :narrow="true"
            :color-only="true"
            :task-status-list="availableStatuses"
            :production-id="currentProduction?.id || ''"
            v-model="selectedStatusId"
          />
          <button-simple
            class="post-button"
            :class="{ 'is-loading': submitting }"
            type="submit"
            icon="send"
            :disabled="!canSubmit"
            :text="$t('tasks.post')"
            :title="$t('comments.post_status')"
          />
        </div>
      </div>
    </form>
    <p class="post-disabled" v-else-if="!canComment">
      {{ $t('share.comments_disabled') }}
    </p>
    <p class="post-disabled" v-else-if="!props.guestId">
      {{ $t('share.identity_required') }}
    </p>
    <p class="post-disabled" v-else-if="availableStatuses.length === 0">
      {{ $t('share.no_status_available') }}
    </p>
    <p class="post-error" v-if="postError">
      {{ postError }}
    </p>

    <div class="comments-list" ref="commentsList">
      <lines-loading-skeleton
        lead="avatar"
        :lines="3"
        :rows="3"
        is-card
        v-if="loading"
      />
      <p class="empty-state" v-else-if="taskComments.length === 0">
        {{ $t('share.no_comments_yet') }}
      </p>
      <template v-else>
        <task-comment
          class="comment-wrapper"
          :key="comment.id"
          :comment="comment"
          :task="buildTaskForComment(comment)"
          :fps="fps"
          :frame="currentFrame || 0"
          :is-acknowledgeable="false"
          :is-change="false"
          :is-checkable="isOwnedByGuest(comment)"
          :is-editable="isOwnedByGuest(comment)"
          :is-pinnable="false"
          :is-replyable="false"
          :task-types="[]"
          :team="[]"
          :url-prefix="'/api/shared/playlists/' + token"
          :revision="comment.revision || 1"
          :style="{ animationDelay: Math.min(index, 8) * 60 + 'ms' }"
          @edit-comment="onEditComment"
          @delete-comment="onDeleteComment"
          @checklist-updated="onChecklistUpdated"
          @time-code-clicked="onCommentTimeCodeClicked"
          v-for="(comment, index) in taskComments"
        />
      </template>
    </div>

    <teleport :to="fullScreenContainer || 'body'">
      <div class="shared-modals">
        <add-attachment-modal
          :active="modals.attachment"
          :is-loading="false"
          :is-movie="false"
          :title="entity?.name || ''"
          :name-prefix="attachmentNamePrefix"
          @cancel="modals.attachment = false"
          @confirm="onAttachmentsConfirmed"
        />

        <edit-comment-modal
          :active="modals.edit"
          :comment-to-edit="commentToEdit || {}"
          :task-types="[]"
          :team="[]"
          :fps="fps"
          :frame="currentFrame || 0"
          :is-loading="isEditing"
          :is-movie="isMovie"
          :is-deleted="isCommentToEditDeleted"
          :revision="entity?.preview_file_revision || 1"
          :is-error="editError"
          @confirm="confirmEditComment"
          @cancel="modals.edit = false"
        />

        <delete-modal
          :active="modals.delete"
          :text="$t('tasks.delete_comment')"
          :error-text="$t('tasks.delete_comment_error')"
          :is-loading="isDeleting"
          :is-error="deleteError"
          @confirm="confirmDeleteComment"
          @cancel="modals.delete = false"
        />
      </div>
    </teleport>
  </aside>
</template>

<script setup>
import { FilmIcon, ListIcon, PaperclipIcon, XIcon } from '@lucide/vue'
import {
  computed,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  toRaw,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { useFullScreenContainer } from '@/composables/fullScreen'
import { isNotFound, isRequestFailure, logRequestFailure } from '@/lib/errors'
import { replaceTimeWithTimecode } from '@/lib/render'
import stringHelpers from '@/lib/string'
import { DEFAULT_FPS } from '@/lib/video'
import { LOAD_PEOPLE_END } from '@/store/mutation-types'

import AddAttachmentModal from '@/components/modals/AddAttachmentModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditCommentModal from '@/components/modals/EditCommentModal.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checklist from '@/components/widgets/Checklist.vue'
import TaskComment from '@/components/widgets/Comment.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import EmojiButton from '@/components/widgets/EmojiButton.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'

const { t } = useI18n()
const store = useStore()

// Props / Emits
// --------------------------------------------------------------------------

const props = defineProps({
  token: { type: String, required: true },
  guestId: { type: String, default: '' },
  currentTaskId: { type: String, default: '' },
  canComment: { type: Boolean, default: false },
  currentFrame: { type: Number, default: null },
  entity: { type: Object, default: () => ({}) },
  isMovie: { type: Boolean, default: false }
})

const emit = defineEmits(['status-changed', 'time-code-clicked'])

// Coming back to the tab reloads the comments only when the last fetch was
// sent at least this long ago.
const TAB_RELOAD_DELAY = 10 * 1000

// State
// --------------------------------------------------------------------------

const checklistItems = ref([])
const commentText = ref('')
const commentToEdit = ref(null)
// The comment of the edit window found deleted at its save.
const deletedCommentId = ref(null)
const comments = ref([])
const pendingAttachments = ref([])
const selectedStatusId = ref('')
const taskStatuses = ref([])
const taskTypes = ref([])
const textareaRef = ref(null)
const panelRef = ref(null)
// The panel holds no modal of its own: its blur traps them. They go to
// <body>, or into the player in full screen, the only element shown then.
const fullScreenContainer = useFullScreenContainer(() => panelRef.value)

const loading = ref(true)
const submitting = ref(false)
const isEditing = ref(false)
const editError = ref(false)
const deleteError = ref(false)
const postError = ref('')
// The comment posted without its attachments, which the error names.
const attachmentsFailedCommentId = ref(null)

const deletingCommentIds = reactive(new Set())
const modals = reactive({ edit: false, delete: false, attachment: false })

// Counts the changes the guest made to the list: a reload answered after one
// of them may have been sent before it, and must not undo it.
let localChangeCount = 0
let commentsLoad = null
let isReloadAsked = false
let lastFetchTime = 0

// Computed
// --------------------------------------------------------------------------

const attachmentNamePrefix = computed(() =>
  stringHelpers.attachmentNamePrefix(
    props.entity?.name,
    props.entity?.preview_file_task_type?.name
  )
)

const currentProduction = computed(() => store.getters.currentProduction)
const fps = computed(
  () => parseFloat(currentProduction.value?.fps) || DEFAULT_FPS
)

const availableStatuses = computed(() => {
  const clientStatuses = taskStatuses.value.filter(
    status => status.is_client_allowed
  )
  const taskTypeId = props.entity?.preview_file_task_type?.id
  const allowedIds = taskTypes.value.find(
    ({ id }) => id === taskTypeId
  )?.task_status_ids
  if (!allowedIds?.length) return clientStatuses
  // The newest comment gives the current status of the task, which it keeps.
  const currentId = taskComments.value[0]?.task_status_id
  return clientStatuses.filter(
    ({ id }) => allowedIds.includes(id) || id === currentId
  )
})

const canPost = computed(
  () =>
    props.canComment && !!props.guestId && availableStatuses.value.length > 0
)

const canSubmit = computed(
  () => canPost.value && !submitting.value && selectedStatusId.value
)

// The guest may close the modal before Zou answers, then open it for another
// comment, or for the same one again.
const isDeleting = computed(() =>
  deletingCommentIds.has(commentToEdit.value?.id)
)

const isCommentToEditDeleted = computed(
  () =>
    deletedCommentId.value !== null &&
    commentToEdit.value?.id === deletedCommentId.value
)

const taskComments = computed(() =>
  comments.value
    .filter(comment => comment.object_id === props.currentTaskId)
    .map(normalizeComment)
    .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''))
)

// Functions: helpers
// --------------------------------------------------------------------------

// The store keeps initials for the people of the link (see
// populatePersonMap): the comment widgets get their picture from the link.
const sharedPerson = (personId, embedded) => {
  const person = store.getters.personMap.get(personId) || embedded
  if (!person || !embedded?.has_avatar) return person
  return {
    ...person,
    has_avatar: true,
    avatarPath: `/api/shared/playlists/${props.token}/pictures/thumbnails/persons/${personId}.png`
  }
}

const normalizeComment = comment => {
  return {
    ...comment,
    person: sharedPerson(comment.person_id, comment.person) || {},
    text: comment.text || '',
    // The checklist widget checks its boxes in place: copies keep the items
    // of the panel as they were, to uncheck a box whose save fails. A copy of
    // a null entry would show as an empty box.
    checklist: (comment.checklist || [])
      .filter(Boolean)
      .map(item => ({ ...item })),
    attachment_files: comment.attachment_files || [],
    previews: comment.previews || [],
    acknowledgements: comment.acknowledgements || [],
    mentions: comment.mentions || [],
    department_mentions: comment.department_mentions || [],
    replies: (comment.replies || []).map(reply => ({
      ...reply,
      person: sharedPerson(reply.person_id, reply.person)
    })),
    task_status: comment.task_status || {}
  }
}

const buildTaskForComment = comment => {
  const entity = props.entity || {}
  return {
    id: comment.object_id,
    task_status_id: comment.task_status_id,
    task_type_id: entity.preview_file_task_type?.id,
    project_id: currentProduction.value?.id || entity.project_id,
    episode_id: entity.episode_id,
    entity: { id: entity.id, episode_id: entity.episode_id }
  }
}

const isOwnedByGuest = comment => comment.person_id === props.guestId

const buildFullName = person => {
  const fromNames = [person.first_name, person.last_name]
    .filter(Boolean)
    .join(' ')
    .trim()
  return fromNames || person.email || person.name || 'Guest'
}

// Comment and reply authors are not in the regular people store; surface
// them so avatars and mentions resolve in the embedded comment widgets.
const populatePersonMap = () => {
  const byId = new Map()
  const register = person => {
    if (person?.id) {
      byId.set(person.id, {
        ...person,
        full_name: person.full_name || buildFullName(person),
        role: person.role || 'client',
        // The shared playlist is unauthenticated and the auth-protected
        // /api/pictures/thumbnails/persons/<id>.png endpoint will 401.
        // Force initials-fallback avatars instead.
        has_avatar: false
      })
    }
  }
  comments.value.forEach(comment => {
    register(comment.person)
    comment.replies?.forEach(reply => register(reply.person))
  })
  if (byId.size > 0) {
    store.commit(LOAD_PEOPLE_END, {
      people: [...byId.values()],
      userFilters: {}
    })
  }
}

// Functions: load
// --------------------------------------------------------------------------

const loadContext = async () => {
  const data = await store.dispatch('loadSharedPlaylistContext', props.token)
  taskStatuses.value = data.task_statuses || []
  taskTypes.value = data.task_types || []
}

const fetchComments = async () => {
  isReloadAsked = false
  lastFetchTime = Date.now()
  const changeCount = localChangeCount
  let loadedComments
  try {
    loadedComments = await store.dispatch(
      'loadSharedPlaylistComments',
      props.token
    )
  } catch (err) {
    // The load asked for meanwhile needs a request sent after it. A bug
    // would fail again: it goes to Sentry at once.
    if (isReloadAsked && isRequestFailure(err)) return fetchComments()
    throw err
  }
  if (isReloadAsked || changeCount !== localChangeCount) return fetchComments()
  comments.value = loadedComments
  populatePersonMap()
}

// One fetch at a time, so that an older answer never overwrites a newer one:
// a load asked for meanwhile, or a change the guest made meanwhile, makes the
// fetch run again before its list is shown. A load asked for meanwhile also
// makes it run again when its request fails.
const loadComments = () => {
  if (commentsLoad) {
    isReloadAsked = true
  } else {
    commentsLoad = fetchComments().finally(() => {
      commentsLoad = null
    })
  }
  return commentsLoad
}

const changeCommentsLocally = list => {
  comments.value = list
  localChangeCount += 1
}

const refresh = async () => {
  loading.value = true
  try {
    await Promise.all([loadContext(), loadComments()])
  } catch {
    // Silent: panel will show empty state
  }
  loading.value = false
}

// The page gets no live updates: coming back to the tab brings the comments
// posted, edited, or deleted meanwhile.
const onVisibilityChange = () => {
  const isFetchRecent = Date.now() - lastFetchTime < TAB_RELOAD_DELAY
  if (document.visibilityState === 'visible' && !isFetchRecent) {
    loadComments().catch(logRequestFailure)
  }
}

// Functions: submit
// --------------------------------------------------------------------------

const buildAttachmentsForm = forms => {
  const formData = new FormData()
  formData.append('guest_id', props.guestId)
  forms.forEach((form, index) => {
    formData.append(`file-${index}`, form.get('file'))
  })
  return formData
}

// Reflect the new status colour on the surrounding entity so the playlist
// progress bar repaints without waiting for a refetch.
const emitStatusChanged = (status, taskStatusId) => {
  if (status?.color) {
    emit('status-changed', {
      taskStatusId: status.id || taskStatusId,
      color: status.color
    })
  }
}

const replaceComment = saved => {
  changeCommentsLocally(
    comments.value.map(c => (c.id === saved.id ? { ...c, ...saved } : c))
  )
}

// Zou names the refusal of a guest in error. Its other messages are generic
// and in English, such as the "Validation error." of a text too long or the
// one of a link gone: the panel says them in the language of the guest.
const extractErrorMessage = err => {
  const error = err?.body?.error
  return err?.status < 500 && typeof error === 'string' ? error : ''
}

// Zou says why it refuses attachments, too many or too big, in message
// beside an error set to true.
const extractAttachmentsErrorMessage = err => {
  const message = err?.body?.message
  const isRefusal = err?.status === 400 && typeof message === 'string'
  return extractErrorMessage(err) || (isRefusal ? message : '')
}

// The error asks to edit the comment: it goes once an edit adds the
// attachments again, or once the guest deletes the comment or finds it gone.
const forgetAttachmentsError = commentId => {
  if (commentId === attachmentsFailedCommentId.value) {
    postError.value = ''
    attachmentsFailedCommentId.value = null
  }
}

// The comment is out by then: a failed upload leaves it without its
// attachments, which the guest can add again by editing it.
const uploadAttachments = async comment => {
  if (pendingAttachments.value.length === 0) return comment
  try {
    return await store.dispatch('postSharedPlaylistCommentAttachments', {
      shareToken: props.token,
      commentId: comment.id,
      formData: buildAttachmentsForm(pendingAttachments.value)
    })
  } catch (err) {
    postError.value = [
      t('share.attachments_error'),
      extractAttachmentsErrorMessage(err)
    ]
      .filter(Boolean)
      .join(' ')
    attachmentsFailedCommentId.value = comment.id
    if (!isRequestFailure(err)) throw err
    return comment
  }
}

const showPostedComment = comment => {
  // A reload that reached Zou after the post already lists it.
  changeCommentsLocally([
    comment,
    ...comments.value.filter(c => c.id !== comment.id)
  ])
  // Make sure the freshly created guest lands in personMap so the
  // Comment widget treats them as a client author and renders the
  // name + avatar without waiting for a page reload.
  populatePersonMap()
  emitStatusChanged(
    comment.task_status ||
      store.getters.taskStatusMap.get(selectedStatusId.value),
    selectedStatusId.value
  )
  commentText.value = ''
  checklistItems.value = []
  pendingAttachments.value = []
}

const postComment = async () => {
  try {
    return await store.dispatch('postSharedPlaylistComment', {
      shareToken: props.token,
      data: {
        guest_id: props.guestId,
        task_id: props.currentTaskId,
        task_status_id: selectedStatusId.value,
        text: commentText.value,
        checklist: checklistItems.value.filter(item => item.text.trim())
      }
    })
  } catch (err) {
    postError.value = extractErrorMessage(err) || t('share.post_comment_error')
    if (!isRequestFailure(err)) throw err
    return null
  }
}

const submitComment = async () => {
  if (!canSubmit.value) return
  postError.value = ''
  attachmentsFailedCommentId.value = null
  submitting.value = true
  try {
    const comment = await postComment()
    if (comment) {
      // The comment shows before a bug of the upload goes through.
      let uploadBug = null
      const attachedComment = await uploadAttachments(comment).catch(err => {
        uploadBug = err
        return comment
      })
      showPostedComment(attachedComment)
      if (uploadBug) throw uploadBug
    }
  } finally {
    submitting.value = false
  }
}

// Functions: edit / delete
// --------------------------------------------------------------------------

const onEditComment = comment => {
  commentToEdit.value = comment
  editError.value = false
  modals.edit = true
}

const onDeleteComment = comment => {
  commentToEdit.value = comment
  deleteError.value = false
  modals.delete = true
}

const confirmEditComment = async updatedComment => {
  if (!commentToEdit.value) return
  isEditing.value = true
  editError.value = false
  const commentId = commentToEdit.value.id
  const attachmentsToDelete = updatedComment.attachmentFilesToDelete || []
  const newAttachmentFiles = updatedComment.newAttachmentFiles || []
  try {
    for (const attachment of attachmentsToDelete) {
      await store.dispatch('deleteSharedPlaylistCommentAttachment', {
        shareToken: props.token,
        commentId,
        attachmentId: attachment.id,
        guestId: props.guestId
      })
    }
    if (newAttachmentFiles.length > 0) {
      await store.dispatch('postSharedPlaylistCommentAttachments', {
        shareToken: props.token,
        commentId,
        formData: buildAttachmentsForm(newAttachmentFiles)
      })
      forgetAttachmentsError(commentId)
    }
    const saved = await store.dispatch('editSharedPlaylistComment', {
      shareToken: props.token,
      commentId,
      data: {
        guest_id: props.guestId,
        text: updatedComment.text,
        checklist: updatedComment.checklist || [],
        task_status_id: updatedComment.task_status_id
      }
    })
    replaceComment(saved)
    emitStatusChanged(
      saved.task_status ||
        store.getters.taskStatusMap.get(saved.task_status_id),
      saved.task_status_id
    )
    modals.edit = false
  } catch (err) {
    let isDeleted = false
    try {
      isDeleted = await isDeletedElsewhere(err, commentId)
    } finally {
      if (isDeleted) {
        forgetAttachmentsError(commentId)
      }
      // The window may show another comment by now.
      if (commentToEdit.value?.id === commentId) {
        if (isDeleted) {
          deletedCommentId.value = commentId
        } else {
          editError.value = true
        }
      }
    }
    if (!isDeleted && !isRequestFailure(err)) throw err
  } finally {
    isEditing.value = false
  }
}

// Zou answers 404 for a comment deleted since the comments were last loaded
// (the page gets no live updates), and for a link revoked or expired
// meanwhile: only a new load tells them apart.
const isDeletedElsewhere = async (err, commentId) => {
  if (!isNotFound(err)) return false
  try {
    await loadComments()
  } catch (reloadError) {
    if (!isRequestFailure(reloadError)) throw reloadError
    return false
  }
  return !comments.value.some(c => c.id === commentId)
}

const confirmDeleteComment = async () => {
  // DeleteModal takes the Enter key even while it shows the spinner.
  if (!commentToEdit.value || isDeleting.value) return
  // Read now: the guest may open the deletion of another comment before Zou
  // answers.
  const commentId = commentToEdit.value.id
  let isDeleted = false
  deletingCommentIds.add(commentId)
  deleteError.value = false
  try {
    await store.dispatch('deleteSharedPlaylistComment', {
      shareToken: props.token,
      commentId,
      guestId: props.guestId
    })
    changeCommentsLocally(comments.value.filter(c => c.id !== commentId))
    isDeleted = true
  } catch (err) {
    isDeleted = await isDeletedElsewhere(err, commentId)
    if (!isDeleted && !isRequestFailure(err)) throw err
  } finally {
    deletingCommentIds.delete(commentId)
    if (isDeleted) {
      forgetAttachmentsError(commentId)
    }
    // The modal may show the deletion of another comment by now.
    if (commentToEdit.value?.id === commentId) {
      if (isDeleted) {
        modals.delete = false
      } else {
        deleteError.value = true
      }
    }
  }
}

// Functions: checklist
// --------------------------------------------------------------------------

const addChecklistItem = () => {
  checklistItems.value.push({
    text: '',
    checked: false,
    frame: -1,
    revision: -1
  })
}

const onAddChecklistItem = item => {
  delete item.index
  checklistItems.value.push(item)
}

const onInsertChecklistItem = item => {
  checklistItems.value.splice(item.index, 0, item)
}

const removeChecklistEntry = entry => {
  checklistItems.value = checklistItems.value.filter(e => e !== entry)
}

const setChecklist = (commentId, checklist) => {
  changeCommentsLocally(
    comments.value.map(c => (c.id === commentId ? { ...c, checklist } : c))
  )
}

const onChecklistUpdated = async updated => {
  const existing = comments.value.find(c => c.id === updated.id)
  if (!existing) return
  setChecklist(updated.id, updated.checklist)
  try {
    const saved = await store.dispatch('editSharedPlaylistComment', {
      shareToken: props.token,
      commentId: updated.id,
      data: {
        guest_id: props.guestId,
        text: existing.text,
        checklist: updated.checklist,
        task_status_id: existing.task_status_id
      }
    })
    replaceComment(saved)
  } catch (err) {
    // Only while the comment shows the list this save sent: a later click,
    // save, or reload brought a newer one.
    const current = comments.value.find(c => c.id === updated.id)
    if (toRaw(current?.checklist) === toRaw(updated.checklist)) {
      setChecklist(updated.id, existing.checklist)
    }
    if (!isRequestFailure(err)) throw err
  }
}

// Functions: text input
// --------------------------------------------------------------------------

const onTextareaKeydown = event => {
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    submitComment()
  }
}

const insertAtCursor = text => {
  const textarea = textareaRef.value
  if (!textarea) {
    commentText.value += text
    return
  }
  const start = textarea.selectionStart ?? commentText.value.length
  const end = textarea.selectionEnd ?? commentText.value.length
  commentText.value =
    commentText.value.slice(0, start) + text + commentText.value.slice(end)
  setTimeout(() => {
    textarea.focus()
    const caret = start + text.length
    textarea.setSelectionRange(caret, caret)
  })
}

const insertEmoji = emoji => {
  const char = emoji?.i || emoji
  if (typeof char === 'string') insertAtCursor(char)
}

const insertFrameMention = () => {
  if (props.currentFrame == null) return
  const revision = props.entity?.preview_file_revision || 1
  const frame = props.currentFrame + 1
  const rendered = replaceTimeWithTimecode('@frame', revision, frame, fps.value)
  insertAtCursor(rendered + ' ')
}

// Functions: attachments
// --------------------------------------------------------------------------

const openAttachmentPicker = () => {
  modals.attachment = true
}

const onAttachmentsConfirmed = forms => {
  modals.attachment = false
  if (forms?.length) {
    pendingAttachments.value = [...pendingAttachments.value, ...forms]
  }
}

const removePendingAttachment = index => {
  pendingAttachments.value.splice(index, 1)
}

// Functions: time code
// --------------------------------------------------------------------------

const onCommentTimeCodeClicked = data => {
  emit('time-code-clicked', data)
}

const onChecklistTimeCodeClicked = ({ frame, revision }) => {
  emit('time-code-clicked', {
    versionRevision: revision,
    frame: (frame || 0) - 1
  })
}

// Watchers
// --------------------------------------------------------------------------

// The statuses change with the task: keep the picked one only while it is
// still offered.
watch(availableStatuses, statuses => {
  if (!statuses.some(({ id }) => id === selectedStatusId.value)) {
    selectedStatusId.value = statuses[0]?.id || ''
  }
})

watch(
  () => props.token,
  token => {
    if (token) refresh()
  }
)

watch(
  () => props.currentTaskId,
  () => {
    postError.value = ''
  }
)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  if (props.token) refresh()
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onBeforeUnmount(() => {
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<style lang="scss" scoped>
// Theme

.shared-comments-panel {
  --accent: #7c5cff;
  --accent-soft: rgba(124, 92, 255, 0.16);
  --border-soft: rgba(255, 255, 255, 0.06);
  --border-strong: rgba(255, 255, 255, 0.12);
  --surface: #14141a;
  --surface-inset: #0e0e13;
  --surface-raised: #1d1d26;
  --text: #f4f5fa;
  --text-muted: rgba(244, 245, 250, 0.6);

  backdrop-filter: blur(18px);
  background: rgba(20, 20, 26, 0.7);
  border-left: 1px solid var(--border-soft);
  color: var(--text-muted);
  display: flex;
  flex: 0 0 400px;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  width: 400px;
}

// Layout & components

.chip-remove {
  align-items: center;
  background: transparent;
  border: 0;
  border-radius: var(--radius-sm);
  color: var(--text-muted);
  cursor: pointer;
  display: inline-flex;
  height: 22px;
  justify-content: center;
  padding: 0;
  transition:
    background var(--duration-fast) ease,
    color var(--duration-fast) ease;
  width: 22px;

  &:hover {
    background: rgba(255, 255, 255, 0.05);
    color: var(--text);
  }
}

.comment-input {
  background: var(--surface-inset);
  border: 1px solid var(--border-soft);
  border-radius: var(--radius-lg);
  color: var(--text);
  font-family: inherit;
  font-size: var(--font-size-sm);
  line-height: 1.5;
  max-height: 14em;
  min-height: 7em;
  padding: var(--space-2) var(--space-3);
  resize: none;
  transition:
    border-color var(--duration-fast) ease,
    box-shadow var(--duration-fast) ease;
  width: 100%;

  &::placeholder {
    color: var(--text-muted);
  }

  &:focus {
    border-color: rgba(124, 92, 255, 0.5);
    box-shadow: 0 0 0 3px var(--accent-soft);
    outline: none;
  }
}

.comment-wrapper {
  animation: commentFadeIn 0.45s ease both;
  margin-bottom: 0;
}

.comments-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 0;
  overflow-y: auto;
  padding: var(--space-2) var(--space-3) var(--space-4);
  scrollbar-color: rgba(255, 255, 255, 0.1) transparent;
  scrollbar-width: thin;

  :deep(article.comment) {
    background: var(--surface-raised);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-md);
    margin: var(--space-2) 0;
    overflow: hidden;
    transition:
      border-color var(--duration-fast) ease,
      box-shadow var(--duration-fast) ease;

    &.pinned {
      border: 1px solid rgba(124, 92, 255, 0.5);
      box-shadow:
        0 0 0 2px rgba(124, 92, 255, 0.15),
        0 6px 22px rgba(124, 92, 255, 0.25);
      transform: none;
    }

    &:hover {
      border-color: var(--border-strong);
    }
  }

  :deep(.attachment),
  :deep(.attachment-file) {
    background: var(--surface-inset);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-md);
    color: var(--text-muted);
    margin-top: var(--space-1);
    padding: var(--space-1) var(--space-2);
    transition: border-color var(--duration-fast) ease;

    &:hover {
      border-color: var(--border-strong);
      color: var(--text);
    }
  }

  :deep(.attachment-icon) {
    color: var(--text-muted);
  }

  :deep(.checklist) {
    margin-top: var(--space-2);
  }

  :deep(.comment-menu) {
    background: var(--surface-raised);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-lg);
    color: var(--text);
    overflow: hidden;

    div {
      color: var(--text);
      transition: background var(--duration-fast) ease;

      &.error {
        color: #ff578c;

        &:hover {
          background: rgba(255, 87, 140, 0.15);
        }
      }

      &:hover {
        background: var(--accent-soft);
      }
    }
  }

  :deep(.comment-person strong) {
    color: var(--text);
    font-weight: 600;
  }

  :deep(.comment-text) {
    color: var(--text);
    font-size: var(--font-size-sm);
    line-height: 1.5;
  }

  :deep(.content-wrapper) {
    padding: var(--space-2) var(--space-3);
  }

  :deep(.content-wrapper.full) {
    border-left: 1px solid transparent;
  }

  :deep(.date),
  :deep(.comment-date),
  :deep(.comment-footer),
  :deep(.edited-text),
  :deep(.pinned-text),
  :deep(.reply-date) {
    color: var(--text-muted);
  }

  :deep(.for-client-tag),
  :deep(.client-comment) {
    background: var(--accent-soft);
    border: 1px solid rgba(124, 92, 255, 0.25);
    border-radius: var(--radius-pill);
    color: var(--accent);
    font-size: var(--font-size-3xs);
    font-weight: 600;
    letter-spacing: 0.04em;
    margin: var(--space-1) auto 0.1em;
    padding: 0.2em var(--space-2);
    text-transform: uppercase;
    width: fit-content;
  }

  :deep(.menu-icon),
  :deep(.reply-button),
  :deep(.attachment-button) {
    color: var(--text-muted);

    &:hover {
      color: var(--text);
    }
  }

  :deep(.preview-info) {
    background: var(--surface-inset);
    border-top: 1px solid var(--border-soft);
    padding: var(--space-2) var(--space-3);
  }

  :deep(.preview-status) {
    color: var(--text);
    font-size: var(--font-size-2xs);
  }

  :deep(.reply-comment) {
    background: var(--surface-inset);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-md);
    margin: var(--space-1) 0;
    padding: var(--space-2) var(--space-2);
  }

  :deep(.round-name.revision) {
    background: var(--surface-inset);
    border: 1px solid rgba(124, 92, 255, 0.4);
    color: var(--accent);
  }
}

.draft-attachments {
  list-style: none;
  margin: var(--space-2) 0 0;
  padding: 0;

  .draft-attachment {
    align-items: center;
    background: var(--surface-inset);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-md);
    color: var(--text-muted);
    font-size: var(--font-size-2xs);
    gap: var(--space-1);
    margin-bottom: var(--space-1);
    padding: var(--space-1) var(--space-2);
  }

  .draft-attachment-icon {
    color: var(--text-muted);
    flex-shrink: 0;
  }

  .draft-attachment-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
}

.draft-checklist {
  margin-top: var(--space-2);

  :deep(.checklist-entry) {
    color: var(--text);

    &.checked .checklist-text {
      color: var(--text-muted);
      text-decoration: line-through;
    }

    .checklist-checkbox {
      color: var(--text-muted);

      &:hover {
        color: var(--text);
      }

      .icon {
        width: 16px;
      }
    }

    .checklist-text {
      background: var(--surface-inset);
      border: 1px solid var(--border-soft);
      border-radius: var(--radius-md);
      color: var(--text);
      font-size: var(--font-size-xs);
      margin-top: 0;
      padding: var(--space-1) var(--space-2);

      &:active,
      &:focus,
      &:hover {
        background: var(--surface-inset);
        border-color: rgba(124, 92, 255, 0.5);
        box-shadow: 0 0 0 2px var(--accent-soft);
      }
    }

    .clock {
      color: var(--text-muted);

      &:hover {
        color: var(--text);
      }
    }

    .frame {
      background: var(--surface-inset);
      border-color: var(--border-soft);
      color: var(--accent);
    }
  }
}

.empty-state {
  color: var(--text-muted);
  font-size: var(--font-size-sm);
  padding: var(--space-3);
  text-align: center;
}

.form-tools {
  align-items: center;
  gap: var(--space-1);
  margin-top: var(--space-2);
}

.post-compound {
  align-items: stretch;
  height: 32px;

  .post-button {
    align-items: center;
    background: var(--surface-inset);
    border: 1px solid var(--border-strong);
    border-bottom-left-radius: 0;
    border-bottom-right-radius: var(--radius-pill);
    border-top-left-radius: 0;
    border-top-right-radius: var(--radius-pill);
    box-shadow: 0 0 0 0 rgba(124, 92, 255, 0);
    color: var(--text);
    display: inline-flex;
    font-weight: 500;
    gap: var(--space-1);
    height: 32px;
    padding: 0 var(--space-4) 0 var(--space-3);
    transition:
      background var(--duration-fast) ease,
      border-color var(--duration-fast) ease,
      box-shadow var(--duration-slow) ease,
      color var(--duration-fast) ease;

    &:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }

    &:hover:not(:disabled) {
      background: rgba(124, 92, 255, 0.12);
      border-color: rgba(124, 92, 255, 0.55);
      box-shadow: 0 8px 22px rgba(124, 92, 255, 0.32);
      color: var(--text);
    }

    :deep(.icon) {
      height: 14px;
      width: 14px;
    }
  }

  :deep(.select-input) {
    background: var(--surface-raised);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    bottom: auto;
    box-shadow: var(--shadow-lg);
    left: -1px;
    margin-left: 0;
    min-width: 140px;
    padding: var(--space-1) 0;
    top: calc(100% + 4px);
  }

  :deep(.status-combo) {
    background: var(--surface-inset);
    border: 1px solid var(--border-strong);
    border-bottom-left-radius: var(--radius-pill);
    border-bottom-right-radius: 0;
    border-right: 0;
    border-top-left-radius: var(--radius-pill);
    border-top-right-radius: 0;
    height: 32px;
    margin: 0;
    min-width: 64px;
    padding: 0 var(--space-1) 0 var(--space-2);

    &:hover {
      border: 1px solid rgba(255, 255, 255, 0.24);
      border-right: 0;
    }

    .down-icon {
      color: var(--text-muted);
      margin-right: var(--space-1);
    }

    .flexrow {
      align-items: center;
      height: 100%;
      min-height: 0;
    }

    .tag {
      border-radius: var(--radius-pill);
      font-size: var(--font-size-2xs);
      font-weight: 600;
      letter-spacing: 0.02em;
      padding: 0.2em var(--space-2);
    }
  }

  :deep(.status-line) {
    background: transparent;
    color: var(--text);
    padding: var(--space-1) var(--space-2);

    &:hover {
      background: var(--accent-soft);
    }

    .tag {
      border-radius: var(--radius-pill);
      font-size: var(--font-size-2xs);
      font-weight: 600;
      letter-spacing: 0.02em;
      padding: 0.2em var(--space-2);
    }
  }
}

.post-disabled {
  border-bottom: 1px solid var(--border-soft);
  color: var(--text-muted);
  font-size: var(--font-size-xs);
  margin: 0;
  padding: var(--space-3);
  text-align: center;
}

.post-error {
  background: rgba(255, 87, 140, 0.12);
  border-bottom: 1px solid rgba(255, 87, 140, 0.3);
  color: #ff578c;
  font-size: var(--font-size-xs);
  margin: 0;
  padding: var(--space-2) var(--space-3);
  text-align: center;
}

.post-form {
  border-bottom: 1px solid var(--border-soft);
  flex-shrink: 0;
  padding: var(--space-3);
}

.post-form :deep(.v3-emoji-picker) {
  --v3-group-image-filter: invert(1) brightness(1.2);
  --v3-picker-bg: #1d1d26;
  --v3-picker-border: rgba(255, 255, 255, 0.08);
  --v3-picker-emoji-hover: rgba(124, 92, 255, 0.22);
  --v3-picker-fg: #f4f5fa;
  --v3-picker-input-bg: #0e0e13;
  --v3-picker-input-border: rgba(255, 255, 255, 0.12);
  --v3-picker-input-focus-border: rgba(124, 92, 255, 0.55);

  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg);
}

.tool-button,
.tool-button-slot :deep(.emoji-button) {
  align-items: center;
  background: transparent;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  color: var(--text-muted);
  cursor: pointer;
  display: inline-flex;
  height: 32px;
  justify-content: center;
  padding: 0;
  transition:
    background var(--duration-fast) ease,
    border-color var(--duration-fast) ease,
    color var(--duration-fast) ease;
  width: 32px;

  &.active {
    background: var(--accent-soft);
    border-color: rgba(124, 92, 255, 0.35);
    color: var(--text);
  }

  &:hover {
    background: rgba(255, 255, 255, 0.04);
    border-color: var(--border-soft);
    color: var(--text);
  }
}

.tool-button-slot {
  display: inline-flex;

  :deep(.emoji-button .icon) {
    height: 16px;
    margin: 0;
    width: 16px;
  }
}

// Modals (teleported, hence a separate scope with its own theme vars)

// In <body> they get the light theme, in full screen the dark one of the app
// with its rules for box titles and checklists: they set their own look.
.shared-modals {
  --accent: #7c5cff;
  --accent-soft: rgba(124, 92, 255, 0.16);
  --background-hover: #4f525a;
  --border: #dbdbdb;
  --border-soft: rgba(255, 255, 255, 0.08);
  --border-strong: rgba(255, 255, 255, 0.18);
  --selectable-accent: #7375bc;
  --surface: #14141a;
  --surface-inset: #0e0e13;
  --surface-raised: #1d1d26;
  --text: #f4f5fa;
  --text-muted: rgba(244, 245, 250, 0.65);

  :deep(.modal-background) {
    backdrop-filter: blur(4px);
    background: rgba(6, 6, 10, 0.75);
  }

  :deep(.modal-content .attachment-file),
  :deep(.modal-content .upload-attachments .attachment-name) {
    background: var(--surface-inset);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-md);
    color: var(--text-muted);
    padding: var(--space-1) var(--space-2);
  }

  :deep(.modal-content .box) {
    background: var(--surface-raised);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-lg);
    color: var(--text);
  }

  :deep(.modal-content .button) {
    background: var(--surface-inset);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-md);
    color: var(--text);
    transition:
      background var(--duration-fast) ease,
      border-color var(--duration-fast) ease;

    &:hover {
      background: rgba(255, 255, 255, 0.04);
      border-color: var(--border-strong);
    }
  }

  :deep(.modal-content .button.is-danger) {
    background: #ff4d6d;
    border: 0;
    color: white;

    &:hover {
      background: #ff3358;
    }
  }

  :deep(.modal-content .button.is-link) {
    background: transparent;
    border: 1px solid var(--border-soft);
    color: var(--text-muted);

    &:hover {
      border-color: var(--border-strong);
      color: var(--text);
    }
  }

  :deep(.modal-content .button.is-primary) {
    background: var(--accent);
    border: 0;
    border-radius: var(--radius-pill);
    color: white;
    font-weight: 600;
    padding: var(--space-2) var(--space-5);

    &:disabled {
      opacity: 0.5;
    }

    &:hover:not(:disabled) {
      background: color-mix(in srgb, var(--accent) 88%, white 12%);
    }
  }

  :deep(.modal-content .drop-mask) {
    background: rgba(124, 92, 255, 0.18);
    border: 2px dashed rgba(124, 92, 255, 0.55);
    color: var(--text);
  }

  :deep(.modal-content .input),
  :deep(.modal-content textarea),
  :deep(.modal-content input[type='text']),
  :deep(.modal-content input[type='number']),
  :deep(.modal-content select) {
    background: var(--surface-inset);
    border: 1px solid var(--border-soft);
    border-radius: var(--radius-md);
    color: var(--text);

    &::placeholder {
      color: rgba(244, 245, 250, 0.35);
    }

    &:focus {
      border-color: rgba(124, 92, 255, 0.5);
      box-shadow: 0 0 0 3px var(--accent-soft);
      outline: none;
    }
  }

  :deep(.modal-content .select-input) {
    background: var(--surface-raised);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-lg);
    margin-left: 0;
    padding: var(--space-1) 0;
  }

  :deep(.modal-content .status-combo) {
    background: var(--surface-inset);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    color: var(--text);
    margin: 0;
    padding: 0 var(--space-1) 0 var(--space-2);

    &:hover {
      border: 1px solid rgba(124, 92, 255, 0.55);
    }

    .down-icon {
      color: var(--text-muted);
    }

    .selected-status-line {
      color: var(--text);
      padding: var(--space-1) 0;
    }

    .tag {
      border-radius: var(--radius-pill);
      font-size: var(--font-size-2xs);
      font-weight: 600;
      letter-spacing: 0.02em;
      padding: var(--space-1) var(--space-2);
    }
  }

  :deep(.modal-content .status-line) {
    background: transparent;
    color: var(--text);
    padding: var(--space-1) var(--space-2);

    &:hover {
      background: var(--accent-soft);
    }

    .tag {
      border-radius: var(--radius-pill);
      font-size: var(--font-size-2xs);
      font-weight: 600;
      letter-spacing: 0.02em;
      padding: var(--space-1) var(--space-2);
    }
  }

  :deep(.modal-content .subtitle),
  :deep(.modal-content .label) {
    color: var(--text-muted);
  }

  :deep(.modal-content .title),
  :deep(.modal-content .subtitle),
  :deep(.modal-content .label),
  :deep(.modal-content p.text),
  :deep(.modal-content h1),
  :deep(.modal-content h2),
  :deep(.modal-content h3) {
    color: var(--text);
  }

  :deep(.modal-content .title) {
    background: transparent;
  }

  :deep(.modal-content .checklist-entry .checklist-text) {
    background: var(--surface-inset);
    color: var(--text);

    &:hover {
      background: var(--surface-inset);
      border-color: $light-grey;
    }

    &:focus {
      background: var(--surface-inset);
      border-color: rgba(124, 92, 255, 0.5);
    }
  }
}

// Animations

@keyframes commentFadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .comment-wrapper {
    animation: none;
  }
}

// Responsive

@media screen and (max-width: 1000px) {
  .shared-comments-panel {
    flex-basis: 320px;
    width: 320px;
  }
}

// iOS zooms the page on a field under 16px
@media screen and (max-width: 768px),
  screen and (max-height: 500px) and (orientation: landscape) {
  .comment-input {
    font-size: var(--font-size-lg);
  }
}

@media screen and (max-width: 768px) {
  .comments-list {
    padding: var(--space-1) var(--space-2) var(--space-4);

    :deep(.attachment-file),
    :deep(.attachment) {
      padding: var(--space-1) var(--space-2);
    }

    :deep(.checklist) {
      margin-top: var(--space-1);
    }

    :deep(.comment-text) {
      font-size: var(--font-size-xs);
      overflow-wrap: break-word;
      word-break: break-word;
    }

    :deep(.content-wrapper) {
      padding: var(--space-2) var(--space-2);
    }

    :deep(.content-wrapper > .flexrow) {
      align-items: center;
      display: flex;
      flex-direction: row;
      flex-wrap: nowrap;
      gap: var(--space-1);
      min-width: 0;
    }

    :deep(.content-wrapper > .flexrow > .flexrow-item) {
      margin-right: 0;
    }

    :deep(.preview-info) {
      padding: var(--space-1) var(--space-2);
    }

    :deep(article.comment) {
      margin: var(--space-1) 0;
    }

    :deep(strong) {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .post-form {
    padding: var(--space-2);
  }
}
</style>
