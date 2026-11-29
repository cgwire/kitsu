<template>
  <div>
    <article
      class="comment"
      :class="{
        pinned: comment.pinned
      }"
      :style="{
        'box-shadow': boxShadowStyle
      }"
      v-if="!isEmpty"
    >
      <div class="content-wrapper full">
        <div class="flexrow">
          <validation-tag
            class="flexrow-item"
            :task="{ task_status_id: comment.task_status.id }"
            :is-static="true"
            :thin="!isChange"
          />
          <people-avatar
            class="flexrow-item"
            :size="25"
            :font-size="12"
            :person="comment.person"
            :is-link="isAvatarLink"
            v-if="comment.person?.id && !isAuthorHidden"
          />
          <people-name
            class="flexrow-item strong"
            :person="comment.person"
            v-if="comment.person?.id && !isAuthorHidden"
          />
          <div class="filler"></div>
          <span class="flexrow-item date" :title="fullDate">
            {{ shortDate }}
          </span>
          <div
            ref="menuWrapper"
            class="flexrow-item menu-wrapper"
            v-if="
              !isPending &&
              (isPinnable || isEditable || canToggleForClient || canMoveComment)
            "
          >
            <button
              type="button"
              class="menu-icon-button"
              aria-label="Comment options"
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
        <div class="flexrow-item comment-content">
          <div class="content">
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
            <p
              v-html="
                renderComment(
                  comment.text,
                  comment.mentions,
                  comment.department_mentions || [],
                  personMap,
                  departmentMap,
                  taskTypes,
                  uniqueClassName
                )
              "
              class="comment-text"
              v-if="comment.text"
            ></p>
            <checklist
              class="checklist"
              :checklist="checklistItems"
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
                <div class="flexrow">
                  <template v-if="replyComment.person?.id">
                    <people-avatar
                      class="flexrow-item"
                      :size="18"
                      :font-size="10"
                      :person="replyComment.person"
                      :is-link="isAvatarLink"
                    />
                    <people-name
                      class="flexrow-item strong"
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
                    x
                  </span>
                </div>
                <p
                  v-html="
                    renderComment(
                      replyComment.text,
                      replyComment.mentions || [],
                      replyComment.department_mentions || [],
                      personMap,
                      departmentMap,
                      taskTypes,
                      uniqueClassName
                    )
                  "
                  class="comment-text"
                ></p>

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
                            :font-size="11"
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
              class="flexrow"
              :title="isAcknowledgeable ? isLikedBy : undefined"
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
                  'like-button--empty': comment.like === undefined
                }"
                type="button"
                @click="acknowledgeComment(comment)"
                v-if="isAcknowledgeable && !isPending"
              >
                <thumbs-up-icon class="icon-1x" />
                <span>{{ comment.acknowledgements.length }}</span>
              </button>
              <span class="filler"></span>
              <span
                class="flexrow-item reply-button"
                role="button"
                tabindex="0"
                @click="showReplyWidget"
                @keydown.enter.prevent="showReplyWidget"
                @keydown.space.prevent="showReplyWidget"
                v-if="!showReply && isReplyable && !isPending"
              >
                {{ $t('main.reply') }}
              </span>
            </div>
            <div class="error action-error has-text-right" v-if="isActionError">
              <em>{{ $t('comments.action_error') }}</em>
            </div>
            <div class="pinned-text" v-if="comment.pinned">
              {{ $t('comments.pinned') }}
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
        class="flexrow content-wrapper preview-info"
        v-if="comment.previews.length > 0 && !isConcept"
      >
        <!-- Shared playlist guests can't open the studio preview page. -->
        <component
          :is="urlPrefix ? 'span' : 'router-link'"
          class="round-name revision"
          :to="urlPrefix ? undefined : previewRoute"
        >
          {{
            comment.pinned
              ? $t('comments.pinned_revision')
              : $t('comments.revision')
          }}
          {{ comment.previews[0].revision }}
        </component>
        <a
          class="preview-link button"
          :href="safeUrl(comment.links[0])"
          :title="$t('playlists.actions.open_link')"
          target="_blank"
          v-if="!isCurrentUserArtist && comment.links?.[0]?.length"
        >
          <link-icon class="icon is-small" />
        </a>
        <span
          class="flexrow-item preview-status"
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
    </article>
    <div class="empty-comment" v-else>
      <div class="flexrow content-wrapper">
        <validation-tag
          class="flexrow-item"
          :task="{ task_status_id: comment.task_status.id }"
          :is-static="true"
          :thin="!isChange"
        />
        <people-avatar
          class="flexrow-item"
          :person="comment.person"
          :size="25"
          :font-size="12"
          :is-link="isAvatarLink"
          v-if="!isAuthorHidden"
        />
        <people-name
          class="flexrow-item strong"
          :person="comment.person"
          v-if="!isAuthorHidden"
        />
        <span class="filler"> </span>
        <span class="flexrow-item date" :title="fullDate">
          {{ shortDate }}
        </span>
        <div
          ref="menuWrapper"
          class="flexrow-item menu-wrapper"
          v-if="!isPending && (isPinnable || isEditable)"
        >
          <button
            type="button"
            class="menu-icon-button"
            aria-label="Comment options"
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
      ref="addAttachmentModalRef"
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
  ThumbsUpIcon
} from '@lucide/vue'
import moment from 'moment'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  reactive,
  ref,
  watch
} from 'vue'
import AtTa from 'vue-at/dist/vue-at-textarea'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { isClientThread } from '@/lib/comments'
import files from '@/lib/files'
import { isSendShortcut } from '@/lib/keyboard'
import { remove } from '@/lib/models'
import { wrapPastedPath } from '@/lib/paste'
import {
  getDownloadAttachmentPath,
  getTaskRouteEntity,
  pluralizeEntityType
} from '@/lib/path'
import { renderComment, replaceTimeWithTimecode, safeUrl } from '@/lib/render'
import { sortByName } from '@/lib/sorting'
import {
  formatDisplayDate,
  formatShortDate,
  formatTimeOfDay,
  parseDate
} from '@/lib/time'
import stringHelpers from '@/lib/string'

import {
  useAtMentionsMembers,
  useAtSuggestions
} from '@/composables/atMentions'
import { pauseEvent } from '@/composables/dom'
import { useTime } from '@/composables/time'

import AddAttachmentModal from '@/components/modals/AddAttachmentModal.vue'
import AttachmentAudioPlayer from '@/components/players/viewers/AttachmentAudioPlayer.vue'
import AttachmentImage from '@/components/players/viewers/AttachmentImage.vue'
import AttachmentVideoPlayer from '@/components/players/viewers/AttachmentVideoPlayer.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import CommentMenu from '@/components/widgets/CommentMenu.vue'
import Checklist from '@/components/widgets/Checklist.vue'
import EmojiButton from '@/components/widgets/EmojiButton.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleName from '@/components/widgets/PeopleName.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

const store = useStore()
const route = useRoute()
const { timezone } = useTime()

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
const addAttachmentModalRef = ref(null)
const menuWrapper = ref(null)

// On My Tasks, the task is not always of the current production.
const { membersForAts, atOptionsFilter } = useAtMentionsMembers(
  () => props.team,
  () => props.taskTypes,
  () => store.getters.getProductionDepartmentIds(props.task?.project_id)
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
const uniqueClassName = (Math.random() + 1).toString(36).substring(2)

let silent = false
let lastCall = 0

const dateFormat = computed(() => store.getters.dateFormat)
const departmentMap = computed(() => store.getters.departmentMap)
const isCurrentUserAdmin = computed(() => store.getters.isCurrentUserAdmin)
const isCurrentUserArtist = computed(() => store.getters.isCurrentUserArtist)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
// Resolved against the comment's own task, not currentProduction: TaskInfo
// (this widget's main host) can be shown outside a matching production
// route (Todos, MyChecks, ...).
const isCurrentUserManager = computed(() =>
  props.task?.project_id
    ? isCurrentUserAdmin.value ||
      store.getters.currentUserRoleForProduction(props.task.project_id) ===
        'manager'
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
// for the comment Zou sends back.
const isPending = computed(() => Boolean(props.comment.isPending))

// The files sent with it: until Zou saved them, nothing to open.
const pendingAttachmentNames = computed(
  () => props.comment.pendingAttachmentNames || []
)

const isEmpty = computed(() => {
  return (
    props.comment.text.length === 0 &&
    (!props.comment.checklist || props.comment.checklist.length === 0) &&
    props.comment.attachment_files.length === 0 &&
    pendingAttachmentNames.value.length === 0 &&
    props.comment.previews.length === 0
  )
})

const previewRoute = computed(() => {
  let r = {
    name: 'task',
    params: {
      task_id: props.comment.object_id,
      production_id: props.task.project_id
    }
  }
  if (props.comment.previews.length > 0) {
    r = {
      name: 'task-preview',
      params: {
        task_id: props.comment.object_id,
        preview_id: props.comment.previews[0].id,
        production_id: props.task.project_id
      }
    }
  }
  if (props.task.episode_id) {
    r.name = `episode-${r.name}`
    r.params.episode_id = props.task.episode_id
  } else if (props.task.entity && props.task.entity.episode_id) {
    r.name = `episode-${r.name}`
    r.params.episode_id = props.task.entity.episode_id
  }
  const taskType = taskTypeMap.value.get(props.task.task_type_id)
  r.params.type = pluralizeEntityType(getTaskRouteEntity(props.task, taskType))
  return r
})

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

const boxShadowStyle = computed(() => {
  const status = props.comment.task_status
  return `0 0 3px 2px ${status.color}1F`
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
  if (moment().isSame(date, 'd')) {
    return formatTimeOfDay(date.tz(timezone.value), use12HourClock.value)
  } else {
    return formatShortDate(date.tz(timezone.value), dateFormat.value)
  }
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

const timeCodeClicked = event => {
  const data = { ...event.target.dataset }
  data.frame = data.frame - 1
  pauseEvent(event)
  emit('time-code-clicked', data)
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
  Array.from(document.getElementsByClassName(uniqueClassName)).forEach(
    element => {
      element.addEventListener('click', timeCodeClicked)
    }
  )
  window.addEventListener('paste', onPaste, false)
})

onBeforeUnmount(() => {
  Array.from(document.getElementsByClassName(uniqueClassName)).forEach(
    element => {
      element.removeEventListener('click', timeCodeClicked)
    }
  )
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
@use 'sass:color';

.dark {
  .comment-text {
    color: $white-grey;
  }
  .comment-footer {
    color: $grey;
  }

  .content .client-comment {
    background: #c4677b;
    color: white;
  }

  .add-checklist {
    background: $dark-grey-lighter;
  }

  .comment {
    background: $dark-grey-lightmore;
  }

  .like-button {
    color: white;
  }
}

article.comment {
  background: white;
  border-radius: 10px;
  padding: 0;
  margin: 1em 0;
  word-wrap: anywhere;
  hyphens: auto;
}

.content .comment-person {
  min-height: 40px;
  margin-bottom: 0;
}

.comment-date {
  color: $grey;
  margin-left: 0.5em;
  flex: 1;
}

.content {
  .comment-text {
    margin-top: 0.5rem;
    margin-bottom: 0;
    padding: 0.2em 0.1em;
    word-break: break-word;
    hyphens: auto;
    hyphenate-limit-chars: 8 6 2;
  }
  .comment-footer {
    color: $grey;
  }
}

.checklist {
  margin-top: 0.5em;
}

.menu-icon-button {
  background: none;
  border: none;
  padding: 0;
  cursor: pointer;
}

.menu-icon {
  width: 20px;
  color: $light-grey;
}

.menu-wrapper {
  position: relative;
}

.pinned {
  border: 2px solid var(--border-alt);
  transform: scale(1.02);
}

.edited-text,
.pinned-text {
  font-size: 0.8em;
  text-align: right;
  color: $light-grey;
}

.add-checklist {
  background: $white-grey-light;
  color: $grey;
  text-transform: uppercase;
  cursor: pointer;
  font-size: 0.8em;
  padding: 0.5em;
}

.content .client-comment {
  border-radius: 4px;
  background: color.adjust($red, $lightness: 80%);
  color: color.adjust($red, $lightness: -30%, $saturation: -20%);
  font-size: 0.8em;
  margin-top: 0.4em;
  margin-bottom: 0;
  padding: 0.5em 0.2em;
  text-align: center;
  text-transform: uppercase;
}

.content .for-client-tag {
  border-radius: 4px;
  background: color.adjust($green, $lightness: 65%);
  color: color.adjust($green, $lightness: -15%, $saturation: -10%);
  font-size: 0.8em;
  margin-top: 0.4em;
  margin-bottom: 0;
  padding: 0.5em 0.2em;
  text-align: center;
  text-transform: uppercase;
}

.dark .content .for-client-tag {
  background: color.adjust($green, $lightness: 20%, $saturation: -40%);
  color: $white;
}

.content .unpublished-tag {
  border-radius: 4px;
  background: color.adjust($orange, $lightness: 65%);
  color: color.adjust($orange, $lightness: -15%, $saturation: -10%);
  font-size: 0.8em;
  margin-top: 0.4em;
  margin-bottom: 0;
  padding: 0.5em 0.2em;
  text-align: center;
  text-transform: uppercase;
}

.dark .content .unpublished-tag {
  background: color.adjust($orange, $lightness: 20%, $saturation: -40%);
  color: $white;
}

.round-name {
  border-radius: 1em;
  font-size: 0.8em;
  margin: 0;
  margin-right: 0.5em;
  min-width: 55px;
  padding: 0.4em;
  text-transform: uppercase;
  text-align: center;

  &.revision {
    width: 100%;
    font-weight: bold;
    border: 1px solid $purple-strong;
    color: $purple-strong;
  }
}

.flexrow {
  align-items: center;
}

.comment-left {
  display: flex;
  flex-direction: column;
  padding: 0.5em 0 0.5em 0.5em;
}

.like-button {
  align-items: center;
  background-color: transparent;
  color: inherit;
  cursor: pointer;
  display: inline-flex;
  margin: 0;
  padding: 0.3rem 0;

  span {
    margin-left: 0.3em;
  }
}

.like-button--empty {
  opacity: 0.5;

  &:hover,
  &:focus {
    opacity: 1;
  }
}

.comment-content {
  padding: 0;
}

.infos {
  display: flex;
  align-items: center;
}

.content-wrapper {
  padding: 0.5em;

  &.full {
    border-left: 1px solid transparent;
  }
}

.date {
  font-size: 0.8em;
  margin-right: 0.5em;
  white-space: nowrap;
}

.preview-info {
  margin-top: 0;
  padding-top: 0;

  .date {
    margin-right: 26px;
  }
}

p {
  margin: 0;
}

.attachment-file-link {
  align-items: center;
  background: var(--background-page);
  border: 1px solid var(--border-alt);
  border-radius: 8px;
  color: var(--text);
  display: flex;
  gap: 0.5em;
  margin: 0.4em 0;
  padding: 0.5em 0.7em;
  text-decoration: none;
  transition:
    background 0.15s ease,
    border-color 0.15s ease;

  &:hover,
  &:focus-visible {
    background: var(--background-hover);
    border-color: var(--border-alt);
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
    transition: opacity 0.15s ease;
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

.dark .attachment-file-link {
  border-color: #565a62;
}

.dark .attachment-file-link .attachment-icon {
  opacity: 0.7;
}

.copy-icon {
  cursor: pointer;
  margin-left: 0.5em;
}

.congrats-picture {
  max-width: 300px;
  max-height: 300px;
}

.reply-button {
  border-radius: 5px;
  color: var(--text);
  cursor: pointer;
  font-size: 0.8em;
  padding: 0 0.5em;
  text-align: right;
}

textarea.reply {
  border: 1px solid var(--border);
  border-radius: 5px;
  color: var(--text-strong);
  font-size: 0.9em;
  margin-top: 0.5em;
  margin-left: 0.5em;
  padding: 0.5em;
  width: calc(100% - 0.5em);
}

.replies {
  padding-bottom: 0.5em;
  margin-right: 0.2em;
}

.reply-comment {
  border-left: 3px solid var(--border);
  border-bottom: 1px dashed var(--border);
  font-size: 0.9em;
  margin-left: 0.5em;
  padding-left: 0.8em;
  padding-top: 0.8em;
  padding-bottom: 0.4em;

  &:last-child {
    border-bottom: 1px solid var(--border);
  }

  &:hover {
    .reply-delete {
      opacity: 1;
    }
  }

  .reply-date {
    padding-top: 1px;
    font-size: 0.8em;
    color: var(--text);
  }
}

.reply-delete {
  color: $grey;
  cursor: pointer;
  margin-top: -2px;
  margin-right: 0;
  opacity: 0;
}

.preview-link {
  border: 0;
  margin: 0;
  margin-right: 0.5em;
  color: var(--text-alt);
  padding: 0 10px;

  &:hover {
    color: var(--text);
  }
}

.preview-status {
  background: #aaa;
  border: 2px solid $grey;
  border-radius: 50%;
  height: 20px;
  min-width: 20px;
  transition: background 0.3s ease;
  width: 20px;

  &[data-status='validated'] {
    background: $light-green;
  }
  &[data-status='rejected'] {
    background: $red;
  }
}

.reply-attachments {
  margin-bottom: 10px;
}

.attachment-button {
  border: 0;
}

.attachment-file {
  margin-top: 3px;
  margin-bottom: 3px;
  margin-left: 9px;
  margin-right: 3px;
  padding-bottom: 3px;
  border-bottom: 1px dashed $light-grey-light;
  color: var(--text);

  span {
    cursor: pointer;
    float: right;
  }
}
</style>
