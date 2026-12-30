<template>
  <div class="comment-row" :class="{ 'is-status-only': isEmpty }">
    <div class="timeline">
      <validation-tag
        class="timeline-status"
        :is-static="true"
        :task="{ task_status_id: comment.task_status.id }"
        v-if="isChange"
      />
      <span
        class="timeline-dot"
        role="img"
        :aria-label="comment.task_status.name"
        :style="{ background: statusColor(comment.task_status) }"
        :title="comment.task_status.name"
        v-else
      ></span>
      <!-- A shared playlist holds a single revision. -->
      <component
        :is="urlPrefix ? 'span' : 'button'"
        class="revision-reminder"
        :title="`${$t('comments.revision')} ${attachedRevision}`"
        :type="urlPrefix ? undefined : 'button'"
        @click="showRevision(attachedRevision)"
        v-if="!mainPreview && comment.text && attachedRevision !== null"
      >
        {{ formatTaskRevision(attachedRevision) }}
      </component>
    </div>
    <article
      class="comment"
      :class="{
        'is-publication': mainPreview,
        pinned: comment.pinned
      }"
      v-if="!isEmpty"
    >
      <div class="content-wrapper">
        <div class="card-head" :class="{ 'revision-banner': mainPreview }">
          <div class="flexrow comment-header">
            <people-avatar
              class="flexrow-item"
              :size="mainPreview ? 20 : 28"
              :person="comment.person"
              :is-link="isAvatarLink"
              v-if="comment.person?.id && !isAuthorHidden"
            />
            <div class="author">
              <people-name
                class="author-name"
                :person="comment.person"
                v-if="comment.person?.id && !isAuthorHidden"
              />
              <span class="date" :title="fullDate">
                {{ shortDate }}
              </span>
            </div>
            <div
              ref="menuWrapper"
              class="flexrow-item menu-wrapper"
              :class="{ 'is-waiting': isPending }"
              v-if="
                isPinnable || isEditable || canToggleForClient || canMoveComment
              "
            >
              <button
                type="button"
                class="menu-icon-button"
                aria-label="Comment options"
                :aria-expanded="menuVisible"
                @click="toggleCommentMenu"
              >
                <chevron-down-icon class="menu-icon" />
              </button>
              <comment-menu
                :is-pinnable="isPinnable"
                :is-pinned="comment.pinned"
                :is-editable="isEditable"
                :can-toggle-for-client="canToggleForClient"
                :can-toggle-draft="canToggleDraft"
                :is-draft="comment.is_draft"
                :can-move="canMoveComment"
                @pin-clicked="
                  () => {
                    emit('pin-comment', comment)
                    toggleCommentMenu()
                  }
                "
                @edit-clicked="
                  () => {
                    emit('edit-comment', comment)
                    toggleCommentMenu()
                  }
                "
                @delete-clicked="
                  () => {
                    emit('delete-comment', comment)
                    toggleCommentMenu()
                  }
                "
                @move-clicked="
                  () => {
                    emit('move-comment', comment)
                    toggleCommentMenu()
                  }
                "
                @toggle-for-client-clicked="
                  () => {
                    emit('toggle-for-client', comment)
                    toggleCommentMenu()
                  }
                "
                @toggle-draft-clicked="
                  () => {
                    emit('toggle-draft', comment)
                    toggleCommentMenu()
                  }
                "
                v-if="menuVisible"
              />
            </div>
          </div>
          <div class="revision-frame" v-if="mainPreview">
            <div class="preview" v-if="isThumbnailShown">
              <button
                type="button"
                class="preview-thumbnail"
                :aria-label="revisionTitle"
                @click="store.commit('SHOW_PREVIEW_FILE', mainPreview.id)"
              >
                <light-entity-thumbnail
                  height="100%"
                  :preview-file-id="mainPreview.id"
                  :preview-file-status="mainPreview.status"
                  type="previews"
                  width="100%"
                />
              </button>
              <span
                class="preview-status"
                :class="{ pointer: canValidatePreviews }"
                :title="revisionValidationStatus"
                :data-status="revisionValidationStatus"
                role="button"
                tabindex="0"
                @click="changePreviewValidationStatus(comment.previews)"
                @keydown.enter.prevent="
                  changePreviewValidationStatus(comment.previews)
                "
                @keydown.space.prevent="
                  changePreviewValidationStatus(comment.previews)
                "
              ></span>
            </div>
            <component
              :is="urlPrefix ? 'span' : 'button'"
              class="revision"
              :aria-label="urlPrefix ? undefined : revisionTitle"
              :type="urlPrefix ? undefined : 'button'"
              @click="showRevision(mainPreview.revision)"
            >
              <span class="revision-label">{{ revisionLabel }}</span>
              <span class="revision-number">
                {{ formatTaskRevision(mainPreview.revision) }}
              </span>
            </component>
          </div>
        </div>
        <div class="comment-content">
          <div class="comment-tags">
            <p class="pinned-tag" v-if="comment.pinned">
              {{ $t('comments.pinned') }}
            </p>
            <p
              class="client-comment"
              v-if="isAuthorClient && !isCurrentUserClient"
            >
              {{ $t('comments.comment_from_client') }}
              <copy-icon
                class="copy-icon"
                :size="12"
                role="button"
                tabindex="0"
                v-if="isDuplicable"
                @click="emit('duplicate-comment', comment)"
                @keydown.enter.prevent="emit('duplicate-comment', comment)"
                @keydown.space.prevent="emit('duplicate-comment', comment)"
              >
                <title>{{ $t('comments.copy_to_new_comment') }}</title>
              </copy-icon>
            </p>
            <p
              class="for-client-tag"
              v-if="comment.for_client && !isCurrentUserClient"
            >
              {{ $t('comments.for_client_badge') }}
            </p>
            <p class="unpublished-tag" v-if="comment.is_draft">
              {{ $t('comments.unpublished_badge') }}
            </p>
          </div>
          <div class="content">
            <foldable-content v-if="comment.text">
              <p
                v-html="
                  renderComment(
                    comment.text,
                    comment.mentions,
                    comment.department_mentions || [],
                    personMap,
                    departmentMap,
                    taskTypes
                  )
                "
                class="comment-text"
                @click="onTextClicked"
              ></p>
            </foldable-content>
            <checklist-order-toggle :checklist="checklistItems" />
            <checklist
              class="checklist"
              :checklist="shownChecklist"
              :disabled="true"
              :is-editable="isCheckable && !isPending"
              @remove-task="removeTask"
              @emit-change="onChecklistChanged"
              @time-code-clicked="onChecklistTimecodeClicked"
              v-if="checklistItems.length > 0"
            />
            <p v-if="pendingAttachmentNames.length > 0">
              <span
                :key="`pending-attachment-${index}`"
                :title="name"
                class="attachment-file-link pending-attachment"
                v-for="(name, index) in pendingAttachmentNames"
              >
                <paperclip-icon class="attachment-icon" :size="16" />
                <span class="attachment-file-name">{{ name }}</span>
              </span>
            </p>
            <p v-if="comment.attachment_files.length > 0">
              <attachment-image
                v-for="attachment in pictureAttachments"
                :key="attachment.id"
                :src="attachmentPath(attachment)"
                :name="attachment.name"
              />
              <attachment-audio-player
                v-for="attachment in audioAttachments"
                :key="attachment.id"
                :src="attachmentPath(attachment)"
                :name="attachment.name"
                :download-href="attachmentPath(attachment)"
              />
              <attachment-video-player
                v-for="attachment in videoAttachments"
                :key="attachment.id"
                :src="attachmentPath(attachment)"
                :name="attachment.name"
                :download-href="attachmentPath(attachment)"
              />
              <a
                :href="attachmentPath(attachment)"
                :key="attachment.id"
                :title="attachment.name"
                class="attachment-file-link"
                target="_blank"
                v-for="attachment in fileAttachments"
              >
                <paperclip-icon class="attachment-icon" :size="16" />
                <span class="attachment-file-name">{{ attachment.name }}</span>
                <download-icon class="attachment-download-icon" :size="15" />
              </a>
            </p>
            <div class="replies">
              <div
                :key="replyComment.id"
                class="reply-comment"
                v-for="replyComment in comment.replies || []"
              >
                <div class="flexrow reply-header">
                  <template v-if="replyComment.person?.id">
                    <people-avatar
                      class="flexrow-item"
                      :size="20"
                      :person="replyComment.person"
                      :is-link="isAvatarLink"
                    />
                    <people-name
                      class="flexrow-item author-name"
                      :person="replyComment.person"
                    />
                  </template>
                  <span
                    class="flexrow-item reply-date"
                    :title="replyFullDate(replyComment.date)"
                  >
                    {{ replyShortDate(replyComment.date) }}
                  </span>
                  <span class="filler"> </span>
                  <span
                    class="flexrow-item reply-delete"
                    :title="$t('main.delete')"
                    role="button"
                    tabindex="0"
                    @click="onDeleteReplyClicked(replyComment)"
                    @keydown.enter.prevent="onDeleteReplyClicked(replyComment)"
                    @keydown.space.prevent="onDeleteReplyClicked(replyComment)"
                    v-if="
                      isCurrentUserAdmin || replyComment.person_id === user?.id
                    "
                  >
                    <x-icon :size="14" />
                  </span>
                </div>
                <foldable-content>
                  <p
                    v-html="
                      renderComment(
                        replyComment.text,
                        replyComment.mentions || [],
                        replyComment.department_mentions || [],
                        personMap,
                        departmentMap,
                        taskTypes
                      )
                    "
                    class="comment-text"
                    @click="onTextClicked"
                  ></p>
                </foldable-content>

                <p>
                  <attachment-image
                    v-for="attachment in replyAttachmentMap.get(replyComment.id)
                      ?.pictures"
                    :key="attachment.id"
                    :src="attachmentPath(attachment)"
                    :name="attachment.name"
                  />
                  <attachment-audio-player
                    v-for="attachment in replyAttachmentMap.get(replyComment.id)
                      ?.audio"
                    :key="attachment.id"
                    :src="attachmentPath(attachment)"
                    :name="attachment.name"
                    :download-href="attachmentPath(attachment)"
                  />
                  <attachment-video-player
                    v-for="attachment in replyAttachmentMap.get(replyComment.id)
                      ?.video"
                    :key="attachment.id"
                    :src="attachmentPath(attachment)"
                    :name="attachment.name"
                    :download-href="attachmentPath(attachment)"
                  />
                  <a
                    :href="attachmentPath(attachment)"
                    :key="attachment.id"
                    :title="attachment.name"
                    class="attachment-file-link"
                    target="_blank"
                    v-for="attachment in replyAttachmentMap.get(replyComment.id)
                      ?.files"
                  >
                    <paperclip-icon class="attachment-icon" :size="16" />
                    <span class="attachment-file-name">{{
                      attachment.name
                    }}</span>
                    <download-icon
                      class="attachment-download-icon"
                      :size="15"
                    />
                  </a>
                </p>
              </div>
              <div
                @drop="onDrop"
                @dragover="onDragover"
                @dragleave="onDragleave"
              >
                <template v-if="showReply">
                  <at-ta
                    ref="replySuggestionsRef"
                    :ats="['#', '@']"
                    :members="mentionMembers"
                    :filter-match="atOptionsFilter"
                    name-key="full_name"
                    :limit="2"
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
                      ref="replyRef"
                      class="reply"
                      @keydown.enter="onReplyEnter"
                      @dragover="onDragover"
                      @dragleave="onDragleave"
                      @paste="wrapPastedPath"
                      v-model="replyText"
                    />
                  </at-ta>
                  <div class="reply-attachments">
                    <div
                      :key="'attachment-' + index"
                      class="attachment-file"
                      v-for="(attach, index) in replyAttachments"
                    >
                      {{ shortenText(attach.get('file').name, 40) }}
                      <span
                        role="button"
                        tabindex="0"
                        @click="removeReplyAttachment(attach)"
                        @keydown.enter.prevent="removeReplyAttachment(attach)"
                        @keydown.space.prevent="removeReplyAttachment(attach)"
                      >
                        x
                      </span>
                    </div>
                  </div>
                  <div class="flexrow ml05">
                    <emoji-button @select="onSelectEmoji" />
                    <button-simple
                      class="attachment-button"
                      icon="attach"
                      :title="$t('comments.add_attachment')"
                      @click="modals.addAttachment = true"
                    />
                    <span class="filler"></span>
                    <button-simple
                      class="reply-button"
                      :text="$t('main.reply')"
                      :is-loading="isReplyLoading"
                      @click="onReplyClicked"
                    />
                  </div>
                </template>
              </div>
            </div>

            <div
              class="flexrow comment-actions"
              v-if="
                comment.text.length > 0 ||
                comment.previews.length > 0 ||
                comment.attachment_files.length > 0 ||
                comment.checklist?.length > 0
              "
            >
              <button
                class="like-button flexrow-item"
                :class="{
                  'is-waiting': isPending,
                  'like-button--empty': comment.like === undefined
                }"
                :title="isLikedBy"
                type="button"
                @click="acknowledgeComment(comment)"
                v-if="isAcknowledgeable"
              >
                <thumbs-up-icon class="icon-1x" />
                <span v-if="comment.acknowledgements.length > 0">
                  {{ comment.acknowledgements.length }}
                </span>
              </button>
              <span class="filler"></span>
              <template v-if="comment.previews.length > 0 && !isConcept">
                <a
                  class="preview-link"
                  :href="safeUrl(comment.links[0])"
                  :title="$t('playlists.actions.open_link')"
                  target="_blank"
                  v-if="!isCurrentUserArtist && comment.links?.[0]?.length"
                >
                  <link-icon :size="16" />
                </a>
                <span
                  class="preview-status"
                  :class="{ pointer: canValidatePreviews }"
                  :title="revisionValidationStatus"
                  :data-status="revisionValidationStatus"
                  role="button"
                  tabindex="0"
                  @click="changePreviewValidationStatus(comment.previews)"
                  @keydown.enter.prevent="
                    changePreviewValidationStatus(comment.previews)
                  "
                  @keydown.space.prevent="
                    changePreviewValidationStatus(comment.previews)
                  "
                  v-if="!isThumbnailShown"
                ></span>
              </template>
              <span
                class="reply-button"
                :class="{ 'is-waiting': isPending }"
                role="button"
                tabindex="0"
                @click="showReplyWidget"
                @keydown.enter.prevent="showReplyWidget"
                @keydown.space.prevent="showReplyWidget"
                v-if="!showReply && isReplyable"
              >
                <reply-icon :size="14" />
                {{ $t('main.reply') }}
              </span>
            </div>
            <div class="error action-error has-text-right" v-if="isActionError">
              <em>{{ $t('comments.action_error') }}</em>
            </div>
            <div
              class="edited-text"
              v-if="
                comment.editor_id &&
                comment.editor_id !== comment.person_id &&
                !isAuthorHidden &&
                !urlPrefix
              "
            >
              {{
                $t('comments.edited_by', {
                  name: personMap.get(comment.editor_id)?.full_name
                })
              }}
            </div>
          </div>
        </div>
      </div>
      <div
        class="content-wrapper upload-info"
        v-if="uploadPercent !== undefined"
      >
        <span class="upload-label" :id="uploadLabelId" aria-hidden="true">
          {{ $t('comments.upload_in_progress') }}
        </span>
        <progress-bar
          role="progressbar"
          :aria-labelledby="uploadLabelId"
          :aria-valuenow="uploadPercent"
          :progress="uploadPercent"
        />
      </div>
    </article>
    <div class="empty-comment" v-else>
      <div class="flexrow comment-header">
        <people-avatar
          class="flexrow-item"
          :person="comment.person"
          :size="20"
          :is-link="isAvatarLink"
          v-if="!isAuthorHidden"
        />
        <div class="author">
          <people-name
            class="author-name"
            :person="comment.person"
            v-if="!isAuthorHidden"
          />
          <span class="date" :title="fullDate">
            {{ shortDate }}
          </span>
          <span class="tag-pill unpublished-tag" v-if="comment.is_draft">
            {{ $t('comments.unpublished_badge') }}
          </span>
        </div>
        <div
          ref="menuWrapper"
          class="flexrow-item menu-wrapper"
          :class="{ 'is-waiting': isPending }"
          v-if="isPinnable || isEditable"
        >
          <button
            type="button"
            class="menu-icon-button"
            aria-label="Comment options"
            :aria-expanded="menuVisible"
            @click="toggleCommentMenu"
          >
            <chevron-down-icon class="menu-icon" />
          </button>
          <comment-menu
            :is-pinnable="isPinnable"
            :is-editable="isEditable"
            :is-empty="true"
            @pin-clicked="
              () => {
                emit('pin-comment', comment)
                toggleCommentMenu()
              }
            "
            @edit-clicked="
              () => {
                emit('edit-comment', comment)
                toggleCommentMenu()
              }
            "
            @delete-clicked="
              () => {
                emit('delete-comment', comment)
                toggleCommentMenu()
              }
            "
            v-if="menuVisible"
          />
        </div>
      </div>
    </div>
    <add-attachment-modal
      :active="modals.addAttachment"
      :title="$t('comments.add_attachment_to_reply')"
      :name-prefix="attachmentNamePrefix"
      @cancel="modals.addAttachment = false"
      @confirm="addAttachmentToReply"
      v-if="modals.addAttachment"
    />
  </div>
</template>

<script setup>
import {
  ChevronDownIcon,
  CopyIcon,
  DownloadIcon,
  LinkIcon,
  PaperclipIcon,
  ReplyIcon,
  ThumbsUpIcon,
  XIcon
} from '@lucide/vue'
import moment from 'moment'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  useId,
  watch
} from 'vue'
import AtTa from 'vue-at/dist/vue-at-textarea'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import {
  useAtMentionsMembers,
  useAtSuggestions
} from '@/composables/atMentions'
import { useChecklistOrder } from '@/composables/checklistOrder'
import { pauseEvent } from '@/composables/dom'
import { useTaskStatusStyle } from '@/composables/taskStatus'
import { useTime } from '@/composables/time'
import { isClientThread, sortChecklistByFrame } from '@/lib/comments'
import files from '@/lib/files'
import { isSendShortcut } from '@/lib/keyboard'
import { remove } from '@/lib/models'
import { wrapPastedPath } from '@/lib/paste'
import { getDownloadAttachmentPath } from '@/lib/path'
import { formatRevision } from '@/lib/preview'
import { renderComment, replaceTimeWithTimecode, safeUrl } from '@/lib/render'
import { sortByName } from '@/lib/sorting'
import stringHelpers from '@/lib/string'
import {
  formatDisplayDate,
  formatShortDate,
  formatTimeOfDay,
  parseDate
} from '@/lib/time'

import AddAttachmentModal from '@/components/modals/AddAttachmentModal.vue'
import AttachmentAudioPlayer from '@/components/players/viewers/AttachmentAudioPlayer.vue'
import AttachmentImage from '@/components/players/viewers/AttachmentImage.vue'
import AttachmentVideoPlayer from '@/components/players/viewers/AttachmentVideoPlayer.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Checklist from '@/components/widgets/Checklist.vue'
import ChecklistOrderToggle from '@/components/widgets/ChecklistOrderToggle.vue'
import CommentMenu from '@/components/widgets/CommentMenu.vue'
import EmojiButton from '@/components/widgets/EmojiButton.vue'
import FoldableContent from '@/components/widgets/FoldableContent.vue'
import LightEntityThumbnail from '@/components/widgets/LightEntityThumbnail.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import ProgressBar from '@/components/widgets/ProgressBar.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

const { t } = useI18n()
const store = useStore()
const route = useRoute()
const { backgroundColor: statusColor } = useTaskStatusStyle()
const { timezone } = useTime()
const { isFrameOrder } = useChecklistOrder()

const emit = defineEmits([
  'ack-comment',
  'checklist-updated',
  'delete-comment',
  'duplicate-comment',
  'edit-comment',
  'move-comment',
  'pin-comment',
  'time-code-clicked',
  'toggle-draft',
  'toggle-for-client'
])

const props = defineProps({
  // The one published when the comment was written, which may not be its own.
  attachedRevision: {
    type: Number,
    default: null
  },
  comment: {
    type: Object,
    default: () => {}
  },
  urlPrefix: {
    type: String,
    default: ''
  },
  frame: {
    type: Number,
    default: 0
  },
  fps: {
    type: Number,
    default: 25
  },
  isAcknowledgeable: {
    type: Boolean,
    default: true
  },
  isActionError: {
    type: Boolean,
    default: false
  },
  isChange: {
    type: Boolean,
    default: false
  },
  isCheckable: {
    type: Boolean,
    default: false
  },
  canMove: {
    type: Boolean,
    default: false
  },
  isDuplicable: {
    type: Boolean,
    default: false
  },
  isEditable: {
    type: Boolean,
    default: false
  },
  isMovie: {
    type: Boolean,
    default: false
  },
  isPinnable: {
    type: Boolean,
    default: false
  },
  isReplyable: {
    type: Boolean,
    default: false
  },
  taskTypes: {
    type: Array,
    default: () => []
  },
  team: {
    type: Array,
    default: () => []
  },
  task: {
    type: Object,
    default: null
  },
  revision: {
    type: Number,
    default: 1
  }
})

const replyRef = ref(null)
const replySuggestionsRef = ref(null)
const menuWrapper = ref(null)

// On My Tasks, the task is not always of the current production.
const { membersForAts, atOptionsFilter } = useAtMentionsMembers(
  () => props.team,
  () => props.taskTypes,
  () => store.getters.getProductionDepartmentIds(props.task?.project_id),
  () => props.task?.project_id
)
// vue-at gets one array of members: the comment renders again at each frame
// of the player. A frame points at a movie: a picture or no preview has none.
const { members: mentionMembers } = useAtSuggestions(
  replySuggestionsRef,
  () => [
    ...membersForAts['@'].filter(member => !member.isTime || props.isMovie),
    ...membersForAts['#']
  ]
)

const checklistItems = ref([])
const isReplyLoading = ref(false)
const menuVisible = ref(false)
const modals = reactive({
  addAttachment: false
})
const replyAttachments = ref([])
const replyText = ref('')
const showReply = ref(false)

let silent = false
let lastCall = 0

const dateFormat = computed(() => store.getters.dateFormat)
const departmentMap = computed(() => store.getters.departmentMap)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
// Resolved against the comment's own task, not the route or
// currentProduction: TaskInfo (this widget's main host) can be shown outside
// a matching production route (Todos, MyChecks, ...).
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
const canValidatePreviews = computed(() =>
  store.getters.canValidatePreviewFiles(props.task)
)
const personMap = computed(() => store.getters.personMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const user = computed(() => store.getters.user)
const use12HourClock = computed(() => store.getters.use12HourClock)

const attachmentNamePrefix = computed(() =>
  stringHelpers.attachmentNamePrefix(
    props.task?.entity_name,
    taskTypeMap.value.get(props.task?.task_type_id)?.name
  )
)

const isConcept = computed(() => {
  return route.path.includes('concept')
})

const mainPreview = computed(() =>
  isConcept.value ? undefined : props.comment.previews[0]
)

const formatTaskRevision = revision =>
  formatRevision(
    revision,
    store.getters.productionMap.get(props.task?.project_id)
  )

const revisionLabel = computed(() =>
  t(props.comment.pinned ? 'comments.pinned_revision' : 'comments.new_revision')
)

const revisionTitle = computed(
  () =>
    `${revisionLabel.value} ${formatTaskRevision(mainPreview.value?.revision)}`
)

// Zou draws a picture of the movies and of the pictures only, and serves the
// guests of a shared playlist none of that size.
const isThumbnailShown = computed(
  () =>
    Boolean(mainPreview.value) &&
    !props.urlPrefix &&
    ['mp4', 'png'].includes(mainPreview.value.extension)
)

const canToggleForClient = computed(() => isCurrentUserManager.value)
const canToggleDraft = computed(() => isCurrentUserManager.value)

// The person page sits behind the login, and stays out of the clients' reach.
const isAvatarLink = computed(
  () => Boolean(user.value) && !isCurrentUserClient.value
)

// Zou hands the client the internal comments that carry a preview, emptied
// of their text, for the revisions they hold: who wrote them stays internal.
const isAuthorHidden = computed(
  () =>
    isCurrentUserClient.value &&
    !isClientThread(
      props.comment,
      store.getters.teamRolesForProduction(props.task?.project_id)
    )
)

const isPreviewBound = computed(() => {
  return Boolean(
    props.comment.preview_file_id ||
    (props.comment.previews && props.comment.previews.length > 0)
  )
})

const canMoveComment = computed(() => props.canMove && !isPreviewBound.value)

// Shown before Zou saved it, under an id Zou does not know: its actions wait
// for the comment Zou sends back. They keep their place, or the card would
// grow at that time.
const isPending = computed(() => Boolean(props.comment.isPending))

// The files sent with it: until Zou saved them, nothing to open.
const pendingAttachmentNames = computed(
  () => props.comment.pendingAttachmentNames || []
)

// Undefined once its files are up.
const uploadPercent = computed(
  () => store.getters.commentUploadProgress[props.comment.id]
)
const uploadLabelId = useId()

const isEmpty = computed(() => {
  return (
    props.comment.text.length === 0 &&
    (!props.comment.checklist || props.comment.checklist.length === 0) &&
    props.comment.attachment_files.length === 0 &&
    pendingAttachmentNames.value.length === 0 &&
    props.comment.previews.length === 0 &&
    uploadPercent.value === undefined
  )
})

// The reader picks the order shown. The list saved keeps the one of the
// author: both hold the same notes.
const shownChecklist = computed(() =>
  isFrameOrder.value
    ? sortChecklistByFrame(checklistItems.value)
    : checklistItems.value
)

const isLikedBy = computed(() => {
  const personList = props.comment.acknowledgements
    .map(personId => personMap.value.get(personId))
    .filter(Boolean)
  return sortByName(personList)
    .map(p => p.name)
    .join(', ')
})

const commentAttachments = computed(() => {
  return props.comment.attachment_files.filter(
    attachment => !attachment.reply_id
  )
})

// Shared playlist guests have no JWT: the regular attachment route 401s
// for them. When a urlPrefix is set, use its anonymous token route.
const attachmentPath = attachment =>
  props.urlPrefix
    ? `${props.urlPrefix}/attachment-files/${attachment.id}/file/${attachment.name}`
    : getDownloadAttachmentPath(attachment)

const pictureAttachments = computed(() => {
  return commentAttachments.value
    .filter(attachment => files.IMG_EXTENSIONS.includes(attachment.extension))
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true
      })
    )
})

const audioAttachments = computed(() => {
  return commentAttachments.value.filter(attachment =>
    files.AUDIO_EXTENSIONS.includes(attachment.extension)
  )
})

const videoAttachments = computed(() => {
  return commentAttachments.value.filter(attachment =>
    files.VIDEO_EXTENSIONS.includes(attachment.extension)
  )
})

const fileAttachments = computed(() => {
  return commentAttachments.value.filter(
    attachment =>
      !files.IMG_EXTENSIONS.includes(attachment.extension) &&
      !files.AUDIO_EXTENSIONS.includes(attachment.extension) &&
      !files.VIDEO_EXTENSIONS.includes(attachment.extension)
  )
})

const replyAttachmentMap = computed(() => {
  const map = new Map()
  props.comment.attachment_files.forEach(attachment => {
    if (attachment.reply_id) {
      if (!map.has(attachment.reply_id)) {
        map.set(attachment.reply_id, {
          pictures: [],
          audio: [],
          video: [],
          files: []
        })
      }
      const bucket = map.get(attachment.reply_id)
      if (files.IMG_EXTENSIONS.includes(attachment.extension)) {
        bucket.pictures.push(attachment)
      } else if (files.AUDIO_EXTENSIONS.includes(attachment.extension)) {
        bucket.audio.push(attachment)
      } else if (files.VIDEO_EXTENSIONS.includes(attachment.extension)) {
        bucket.video.push(attachment)
      } else {
        bucket.files.push(attachment)
      }
    }
  })
  return map
})

const commentDate = computed(() => {
  return parseDate(props.comment.created_at)
})

const fullDate = computed(() => {
  const date = commentDate.value.tz(timezone.value)
  return `${formatDisplayDate(date, dateFormat.value)} ${formatTimeOfDay(date, use12HourClock.value)}`
})

const shortDate = computed(() => {
  return renderDate(commentDate.value)
})

const isAuthorClient = computed(() => {
  const author =
    personMap.value.get(props.comment.person_id) || props.comment.person
  return author?.role === 'client'
})

const shortenText = (text, length) => {
  return stringHelpers.shortenText(text, length)
}

const replyFullDate = date => {
  const d = moment(parseDate(date)).tz(timezone.value)
  return `${formatDisplayDate(d, dateFormat.value)} ${formatTimeOfDay(d, use12HourClock.value)}`
}

const replyShortDate = date => {
  return renderDate(parseDate(date))
}

const renderDate = date => {
  date = moment(date)
  const isToday = moment().isSame(date, 'd')
  date = date.tz(timezone.value)
  const time = formatTimeOfDay(date, use12HourClock.value)
  return isToday ? time : `${formatShortDate(date, dateFormat.value)} ${time}`
}

const toggleCommentMenu = () => {
  menuVisible.value = !menuVisible.value
}

const onDocumentClick = event => {
  if (!menuWrapper.value?.contains(event.target)) {
    menuVisible.value = false
  }
}

const removeTask = entry => {
  checklistItems.value = remove(checklistItems.value, entry)
}

const onChecklistChanged = () => {
  const now = new Date().getTime()
  if (now - lastCall > 1000) {
    lastCall = now
    const comment = {
      id: props.comment.id,
      checklist: checklistItems.value.filter(item => item.text?.length)
    }
    emit('checklist-updated', comment)
  }
}

const acknowledgeComment = comment => {
  emit('ack-comment', comment)
}

// On the text as a whole: its time codes are drawn again when it changes.
const onTextClicked = event => {
  if (!event.target.matches('span.timecode')) return
  const data = { ...event.target.dataset }
  data.frame = data.frame - 1
  pauseEvent(event)
  emit('time-code-clicked', data)
}

// The hosts already bring a time code to its revision in their player.
const showRevision = revision => {
  if (props.urlPrefix) return
  emit('time-code-clicked', {
    versionRevision: revision,
    frame: 0,
    isRevision: true
  })
}

const onChecklistTimecodeClicked = data => {
  emit('time-code-clicked', {
    versionRevision: data.revision,
    frame: data.frame - 1
  })
}

// Aggregate of the revision files: validated wins as soon as one file is,
// rejected only when every file is.
const revisionValidationStatus = computed(() => {
  const statuses = (props.comment.previews || []).map(p => p.validation_status)
  if (statuses.includes('validated')) return 'validated'
  if (statuses.length && statuses.every(s => s === 'rejected')) {
    return 'rejected'
  }
  return 'neutral'
})

const changePreviewValidationStatus = previewFiles => {
  if (!canValidatePreviews.value) {
    return
  }
  const statusMap = {
    validated: 'rejected',
    rejected: 'neutral',
    neutral: 'validated'
  }
  const status = statusMap[revisionValidationStatus.value] || 'validated'
  previewFiles.forEach(previewFile => {
    store.dispatch('updatePreviewFileValidationStatus', { previewFile, status })
  })
}

const showReplyWidget = () => {
  showReply.value = true
  nextTick(() => {
    replyRef.value?.focus()
  })
}

const onDrop = event => {
  event.preventDefault()
  const droppedFiles = event.dataTransfer.files
  if (droppedFiles.length > 0) {
    const form = new FormData()
    form.append('file', droppedFiles[0])
    addAttachmentToReply([form])
  }
}

const onDragover = event => {
  event.preventDefault()
}

const onDragleave = event => {
  event.preventDefault()
}

const onReplyClicked = () => {
  // A reply may still be on its way
  if (isReplyLoading.value) return
  isReplyLoading.value = true
  store
    .dispatch('replyToComment', {
      comment: props.comment,
      text: replyText.value,
      attachments: replyAttachments.value
    })
    .then(() => {
      isReplyLoading.value = false
      replyText.value = ''
      showReply.value = false
      replyAttachments.value = []
    })
    .catch(error => {
      console.error(error)
      isReplyLoading.value = false
    })
}

const onReplyEnter = event => {
  if (isSendShortcut(event)) {
    onReplyClicked()
  }
}

const onDeleteReplyClicked = reply => {
  store
    .dispatch('deleteReply', { comment: props.comment, reply })
    .then(() => {
      isReplyLoading.value = false
    })
    .catch(console.error)
}

const onAtTextChanged = input => {
  if (props.isMovie && input.includes('@frame')) {
    replyText.value = replaceTimeWithTimecode(
      input,
      props.revision,
      props.frame + 1,
      props.fps
    )
  }
}

const onSelectEmoji = emoji => {
  const textarea = replyRef.value
  replyText.value = stringHelpers.insertInTextArea(textarea, emoji.i)
}

const addAttachmentToReply = addedFiles => {
  modals.addAttachment = false
  replyAttachments.value = replyAttachments.value.concat(addedFiles)
}

const removeReplyAttachment = attachment => {
  replyAttachments.value = replyAttachments.value.filter(a => a !== attachment)
}

const onPaste = event => {
  if (modals.addAttachment || !showReply.value) return
  if (replyRef.value !== document.activeElement) return
  const pastedFiles = event.clipboardData.files
  if (pastedFiles.length > 0) {
    const form = new FormData()
    form.append('file', pastedFiles[0])
    addAttachmentToReply([form])
  }
}

onMounted(() => {
  if (props.comment.checklist) {
    silent = true
    checklistItems.value = [...props.comment.checklist]
    nextTick().then(() => {
      silent = false
    })
  }
  window.addEventListener('paste', onPaste, false)
})

onBeforeUnmount(() => {
  window.removeEventListener('paste', onPaste, false)
  document.removeEventListener('click', onDocumentClick)
})

watch(
  () => props.comment.checklist,
  () => {
    silent = true
    checklistItems.value = [...props.comment.checklist]
    nextTick().then(() => {
      silent = false
    })
  }
)

watch(checklistItems, () => {
  if (!silent) {
    onChecklistChanged()
  }
})

watch(menuVisible, visible => {
  const method = visible ? 'addEventListener' : 'removeEventListener'
  document[method]('click', onDocumentClick)
})
</script>

<style lang="scss" scoped>
// The paddings, not margins, set the cards apart: the line of the timeline
// runs through them without a gap.
.comment-row {
  display: flex;
  gap: var(--space-3);
  padding: var(--space-2) 0;
}

.comment,
.empty-comment {
  flex: 1;
  min-width: 0;
}

.comment {
  background: var(--background-block);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  hyphens: auto;
  word-wrap: anywhere;

  &.is-publication {
    border-color: var(--background-selected);
  }

  &.pinned {
    border-color: var(--text-selected);
  }
}

// Timeline
// The middle of the avatar of a card is 27px under its top: its border, its
// padding and half of the avatar.
.timeline {
  align-items: center;
  display: flex;
  flex: 0 0 48px;
  flex-direction: column;
  gap: var(--space-1);
  min-width: 0;
  padding-top: 17px;
  position: relative;

  &::before {
    border-left: 2px dotted var(--border-alt);
    bottom: calc(var(--space-2) * -1);
    content: '';
    left: 50%;
    margin-left: -1px;
    position: absolute;
    top: calc(var(--space-2) * -1);
  }
}

.comment-row:first-child .timeline::before {
  top: 27px;
}

.comment-row:last-child .timeline::before {
  bottom: auto;
  height: calc(27px + var(--space-2));
}

.comment-row:first-child:last-child .timeline::before {
  display: none;
}

.is-status-only {
  .timeline {
    padding-top: 2px;
  }

  &:first-child .timeline::before {
    top: 12px;
  }

  &:last-child .timeline::before {
    height: calc(12px + var(--space-2));
  }

  .author-name {
    color: var(--text);
  }
}

// Who and when on one line, for a status change as in the banner of a
// publication.
.is-status-only,
.revision-banner {
  // as high as the button of the menu, which not everyone has
  .comment-header {
    min-height: 24px;
  }

  .author {
    align-items: baseline;
    flex-direction: row;
    gap: var(--space-2);
  }

  .author-name {
    font-weight: 500;
  }
}

.revision-reminder,
.timeline-dot,
.timeline-status {
  position: relative;
}

// As wide as the column. A longer name spreads on both sides of the line,
// short of the card.
.timeline-status {
  max-width: calc(100% + var(--space-4));
  min-width: 100%;

  &:not(:last-child) {
    margin-bottom: var(--space-2);
  }

  :deep(.tag) {
    display: block;
    height: 20px;
    letter-spacing: 0;
    line-height: 20px;
    margin: 0;
    overflow: hidden;
    padding: 0 var(--space-1);
    text-align: center;
    text-overflow: ellipsis;
  }
}

// As high as the tag with its margins.
.timeline-dot {
  border-radius: 50%;
  height: 12px;
  margin: var(--space-1) 0;
  width: 12px;
}

// A publication has a card of its own: its head is a banner in the color of
// the revisions, which holds who published it and when, then a frame around
// a picture of it and its number. The picture is small: large, it read as a
// second player.
.revision-banner {
  background: var(--background-selectable);
  // inside the border of the card
  border-radius: calc(var(--radius-lg) - 1px) calc(var(--radius-lg) - 1px) 0 0;
  margin: calc(var(--space-3) * -1) calc(var(--space-3) * -1) 0;
  padding: var(--space-3);

  .date {
    color: var(--text);
  }
}

.revision-frame {
  align-items: center;
  border: 1px solid var(--background-selected);
  border-radius: var(--radius-md);
  display: flex;
  gap: var(--space-3);
  margin-top: var(--space-2);
  padding: var(--space-2);
}

// The border of the card is lost on the dark banner.
.dark .revision-frame {
  border-color: var(--text-selected);
}

.revision {
  background: none;
  border: 0;
  color: var(--text-strong);
  display: flex;
  flex-direction: column;
  padding: 0;
  text-align: left;
}

.revision-label {
  font-size: var(--font-size-2xs);
  font-weight: 500;
  letter-spacing: 1px;
  line-height: 16px;
  text-transform: uppercase;
}

.revision-number {
  font-size: var(--font-size-2xl);
  font-weight: 600;
  line-height: 32px;
}

// The color of the card hides the line behind the number on every panel.
.revision-reminder {
  background: var(--background-block);
  border-radius: var(--radius-pill);
  border: 0;
  color: var(--text-alt);
  font-size: var(--font-size-2xs);
  line-height: 16px;
  padding: 0 var(--space-1);
}

button.revision,
button.revision-reminder {
  cursor: pointer;
  font-family: inherit;
}

button.revision:hover .revision-number {
  text-decoration: underline;
}

button.revision-reminder {
  transition: color var(--duration-fast) ease;

  &:hover {
    color: var(--text-strong);
  }
}

// Header
.comment-header,
.reply-header {
  gap: var(--space-2);

  .flexrow-item {
    margin-right: 0;
  }
}

.content-wrapper {
  padding: var(--space-3) var(--space-3) var(--space-2);
}

.empty-comment {
  padding: 0 var(--space-3);
}

.flexrow {
  align-items: center;
}

.author {
  display: flex;
  flex: 1;
  flex-direction: column;
  line-height: 1.3;
  min-width: 0;
}

.author-name {
  color: var(--text-strong);
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.date,
.reply-date {
  color: var(--text-alt);
  font-size: var(--font-size-2xs);
  white-space: nowrap;
}

.menu-wrapper {
  position: relative;
}

.menu-icon-button {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--radius-sm);
  cursor: pointer;
  display: flex;
  height: 24px;
  justify-content: center;
  padding: 0;
  transition: background-color var(--duration-fast) ease;
  width: 24px;

  &:hover,
  &[aria-expanded='true'] {
    background: var(--background-hover);
  }
}

.menu-icon {
  color: var(--text-alt);
  width: 20px;
}

// Thumbnail
.preview {
  flex: none;
  position: relative;
  width: 128px;

  // white, to stand out of any picture
  .preview-status {
    border-color: $white;
    box-shadow: var(--shadow-md);
    height: 16px;
    position: absolute;
    right: var(--space-1);
    top: var(--space-1);
    width: 16px;
  }
}

// 16/9 of its width, whatever the picture: the list does not move while the
// pictures load. Safari 14 has no aspect-ratio.
.preview-thumbnail {
  background: $black;
  border: 0;
  border-radius: var(--radius-md);
  cursor: zoom-in;
  display: block;
  overflow: hidden;
  padding: 56.25% 0 0;
  position: relative;
  width: 100%;

  :deep(.thumbnail-picture) {
    border: 0;
    left: 0;
    object-fit: contain;
    position: absolute;
    top: 0;
  }

  :deep(img.thumbnail-picture) {
    background: none;
    transition: opacity var(--duration-fast) ease;
  }

  &:hover :deep(img.thumbnail-picture) {
    opacity: 0.85;
  }
}

// Tags
.comment-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-1);
  margin-top: var(--space-3);

  &:empty {
    display: none;
  }
}

.comment-tags p,
.tag-pill {
  align-items: center;
  border-radius: var(--radius-pill);
  display: inline-flex;
  font-size: var(--font-size-2xs);
  font-weight: 500;
  line-height: 20px;
  padding: 0 var(--space-2);
}

.pinned-tag {
  background: var(--background-selectable);
  color: var(--text-strong);
}

.client-comment {
  background: rgba($red, 0.15);
  color: var(--text-strong);
  justify-content: center;
  width: 100%;
}

.for-client-tag {
  background: rgba($green, 0.2);
  color: var(--text-strong);
}

.unpublished-tag {
  background: rgba($orange, 0.2);
  color: var(--text-strong);
}

.copy-icon {
  cursor: pointer;
  margin-left: var(--space-2);
}

// Content
p {
  margin: 0;
}

.content .comment-text {
  hyphenate-limit-chars: 8 6 2;
  line-height: 1.5;
  margin: var(--space-3) 0 0;
  word-break: break-word;
}

.checklist {
  margin-top: var(--space-2);
}

.attachment-file-link {
  align-items: center;
  background: var(--background-page);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  color: var(--text);
  display: flex;
  gap: var(--space-2);
  margin: var(--space-2) 0 0;
  padding: var(--space-2);
  text-decoration: none;
  transition: background-color var(--duration-fast) ease;

  &:hover,
  &:focus-visible {
    background: var(--background-hover);
  }

  .attachment-icon {
    color: var(--text-alt);
    flex-shrink: 0;
  }

  .attachment-file-name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .attachment-download-icon {
    color: var(--text-alt);
    flex-shrink: 0;
    opacity: 0.5;
    transition: opacity var(--duration-fast) ease;
  }

  &:hover .attachment-download-icon,
  &:focus-visible .attachment-download-icon {
    opacity: 1;
  }

  &.pending-attachment {
    cursor: default;

    &:hover {
      background: var(--background-page);
    }
  }
}

.edited-text {
  color: var(--text-alt);
  font-size: var(--font-size-2xs);
  text-align: right;
}

.upload-info {
  padding-top: 0;
}

.upload-label {
  display: block;
  font-size: var(--font-size-2xs);
  margin-bottom: var(--space-1);
}

// Actions
.comment-actions {
  gap: var(--space-2);
  margin-top: var(--space-2);
  min-height: 28px;
}

.like-button,
.preview-link,
.reply-button {
  align-items: center;
  border-radius: var(--radius-sm);
  color: var(--text-alt);
  cursor: pointer;
  display: inline-flex;
  font-size: var(--font-size-xs);
  font-weight: 500;
  gap: var(--space-1);
  height: 28px;
  padding: 0 var(--space-2);
}

.like-button,
.menu-wrapper,
.preview-link,
.reply-button {
  transition:
    background-color var(--duration-fast) ease,
    color var(--duration-fast) ease,
    opacity var(--duration-fast) ease;

  &.is-waiting {
    opacity: 0;
    visibility: hidden;
  }
}

.like-button:hover,
.preview-link:hover,
.reply-button:hover {
  background: var(--background-hover);
  color: var(--text-strong);
}

// Its icon lines up with the text above, its background goes past it.
.like-button {
  background: none;
  border: 0;
  margin: 0 0 0 calc(var(--space-2) * -1);
}

.like-button--empty {
  opacity: 0.5;

  &:hover,
  &:focus {
    opacity: 1;
  }
}

.preview-status {
  background: #aaa;
  border: 2px solid $grey;
  border-radius: 50%;
  flex: 0 0 20px;
  height: 20px;
  transition: background-color var(--duration-slow) ease;

  &[data-status='validated'] {
    background: $light-green;
  }

  &[data-status='rejected'] {
    background: $red;
  }
}

// Replies
.reply-comment {
  border-left: 2px solid var(--border-alt);
  font-size: var(--font-size-sm);
  margin-top: var(--space-3);
  padding-left: var(--space-3);

  .comment-text {
    margin-top: var(--space-1);
  }

  &:hover .reply-delete {
    opacity: 1;
  }
}

.reply-delete {
  color: var(--text-alt);
  cursor: pointer;
  display: inline-flex;
  opacity: 0;

  &:focus-visible {
    opacity: 1;
  }
}

textarea.reply {
  background: var(--background);
  border: 1px solid var(--border-alt);
  border-radius: var(--radius-md);
  color: var(--text-strong);
  font-size: var(--font-size-sm);
  margin: var(--space-3) 0 var(--space-2);
  padding: var(--space-2);
  width: 100%;
}

.reply-attachments {
  margin-bottom: var(--space-2);
}

.attachment-button {
  border: 0;
}

.attachment-file {
  border-bottom: 1px dashed var(--border-alt);
  color: var(--text);
  margin: var(--space-1) 0;
  padding-bottom: var(--space-1);

  span {
    cursor: pointer;
    float: right;
  }
}
</style>
