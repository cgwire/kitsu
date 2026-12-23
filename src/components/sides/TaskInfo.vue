<template>
  <div class="side-wrapper" ref="side-wrapper">
    <div
      class="extend-bar"
      @mousedown.prevent="onExtendDown"
      @touchstart.prevent="onExtendDown"
      v-if="extendable"
    ></div>
    <div
      class="side task-info"
      :class="{ 'is-head-pinned': isPreview }"
      :style="{
        '--task-bar-height': `${barHeight}px`,
        '--task-head-height': `${headHeight}px`
      }"
      @scroll.passive="onScroll"
    >
      <action-panel
        v-if="
          withActions &&
          !isCurrentUserClientOnPage &&
          (!isConceptTask || selectedConcepts.size > 0) &&
          (nbSelectedEntities > 0 ||
            nbSelectedTasks > 0 ||
            nbSelectedValidations > 0)
        "
        :fps="currentFps"
        :get-frame="getDisplayedFrame"
        :is-movie-preview="isMoviePreview"
        :is-set-frame-thumbnail-loading="loading.setFrameThumbnail"
        :production-id="currentProductionId"
        :revision="currentRevision"
        :team="currentTeam"
        @export-task="onExportClick"
        @set-frame-thumbnail="onSetCurrentFrameAsThumbnail"
      />

      <div
        class="multi-selection-info"
        v-if="
          withActions &&
          ((nbSelectedTasks || 0) > 1 || nbSelectedValidations > 0)
        "
      >
        <h2 class="selection-title">
          {{ $t('tasks.selected_tasks') }}
          <span class="selection-count">{{ nbSelectedTasks }}</span>
        </h2>
        <div class="selected-tasks" v-if="selectedTasksToDisplay.length > 0">
          <div
            class="selected-task-line"
            :key="task.id"
            v-for="task in selectedTasksToDisplay"
          >
            <span class="selected-task-name" :title="task.entity_name">
              {{ task.entity_name }}
            </span>
            <task-type-name
              class="selected-task-type"
              :task-type="taskTypeMap.get(task.task_type_id)"
              :production-id="task.project_id"
            />
            <button
              class="navigation-button"
              type="button"
              :aria-label="$t('main.remove')"
              :title="$t('main.remove')"
              @click="removeTaskFromSelection(task)"
            >
              <x-icon :size="14" />
            </button>
          </div>
        </div>
        <p class="selected-cells" v-if="nbSelectedValidations > 0">
          <span v-if="nbSelectedTasks > 0">+</span>
          {{
            $t('tasks.empty_cells_selected', { count: nbSelectedValidations })
          }}
        </p>
      </div>

      <div class="task-content" v-else-if="task">
        <div class="task-head" ref="task-head">
          <div class="panel-header">
            <div class="header-title" v-if="!isConceptTask">
              <div class="flexrow">
                <div class="entity-parents" v-if="titleParts.parents">
                  {{ titleParts.parents }}
                </div>
                <div class="task-navigation" v-if="isPreview && taskNavigation">
                  <button
                    class="navigation-button"
                    type="button"
                    :aria-label="$t(label)"
                    :key="direction"
                    :title="$t(label)"
                    @click="taskNavigation.move(direction)"
                    v-for="{ direction, icon, label } in ROW_NAVIGATION"
                  >
                    <component :is="icon" :size="16" />
                  </button>
                </div>
                <div class="task-navigation at-end" v-if="isPreview">
                  <button
                    class="navigation-button"
                    type="button"
                    :aria-label="$t(label)"
                    :key="direction"
                    :title="$t(label)"
                    @click="taskNavigation.move(direction)"
                    v-for="{ direction, icon, label } in columnNavigation"
                  >
                    <component :is="icon" :size="16" />
                  </button>
                  <router-link
                    class="navigation-button history-button"
                    :title="$t('tasks.open_page')"
                    :to="taskPath"
                  >
                    <corner-right-up-icon :size="12" />
                  </router-link>
                </div>
              </div>
              <div class="flexrow title-line">
                <div class="title">
                  <router-link
                    :to="taskEntityPath"
                    v-if="!isCurrentUserClient && taskEntityPath"
                  >
                    {{ titleParts.name }}
                  </router-link>
                  <template v-else>
                    {{ titleParts.name }}
                  </template>
                </div>
                <task-type-name
                  :task-type="currentTaskType"
                  :production-id="task.project_id"
                  rounded
                  v-if="currentTaskType"
                />
              </div>
            </div>
          </div>

          <div class="flexrow assignees" v-if="hasAssigneeLine || hasExport">
            <template v-if="hasAssigneeLine">
              <span class="flexrow-item">
                {{ $t('tasks.fields.assignees') }}:
              </span>
              <people-avatar
                :key="`assignee-${assigneeId}`"
                class="flexrow-item"
                :person="personMap.get(assigneeId)"
                :size="24"
                v-for="assigneeId in task.assignees"
              />
            </template>
            <div class="filler"></div>
            <combobox-actions
              class="flexrow-item export-combo"
              align-right
              thin
              :title="$t('main.export')"
              :actions="exportActions"
              v-if="hasExport"
            />
          </div>

          <div class="flexrow revision-bar" v-if="isPreview && !isConceptTask">
            <revision-tabs
              class="filler"
              :options="previewOptions"
              :model-value="currentPreviewId"
              @update:model-value="onPreviewChanged"
              v-if="previewOptions.length > 0"
            />
            <em class="filler no-preview" v-else>
              {{ $t('tasks.no_preview') }}
            </em>
            <button
              class="navigation-button pin-preview"
              type="button"
              :aria-expanded="isPlayerPinned"
              :aria-label="$t(isPlayerPinned ? 'main.collapse' : 'main.expand')"
              :title="$t(isPlayerPinned ? 'main.collapse' : 'main.expand')"
              @click="isPlayerPinned = !isPlayerPinned"
              v-if="previewOptions.length > 0 && isScrolled"
            >
              <component
                :is="isPlayerPinned ? ChevronsDownUpIcon : ChevronsUpDownIcon"
                :size="16"
              />
            </button>
            <div class="assignee-avatars" v-if="assignees.length > 0">
              <people-avatar
                :key="person.id"
                :person="person"
                :size="24"
                v-for="person in assignees.slice(0, MAX_AVATARS)"
              />
              <span
                class="more-assignees"
                :title="hiddenAssigneeNames"
                v-if="hiddenAssigneeNames"
              >
                +{{ assignees.length - MAX_AVATARS }}
              </span>
            </div>
          </div>
        </div>

        <div
          class="task-column preview-column"
          :class="{ 'is-pinned': isPlayerPinned }"
          ref="preview-column"
          v-if="isPreview"
        >
          <div class="preview-column-content">
            <div class="preview">
              <template v-if="taskPreviews && taskPreviews.length > 0">
                <preview-player
                  :can-comment="isCommentingAllowed"
                  :entity-preview-files="taskEntityPreviews"
                  :entity-type="entityType"
                  :extra-wide="isExtraWide"
                  :fps="currentFps"
                  :is-assigned="isAssignedToPreviewsTask"
                  :is-client="previewsTaskRole === 'client'"
                  :last-preview-files="taskPreviews"
                  :light="!isWide"
                  :link="currentPreviewComment?.links?.[0]"
                  :previews="currentPreview ? currentPreview.previews : []"
                  :read-only="isPreviewPlayerReadOnly"
                  :task="task"
                  :task-type-map="taskTypeMap"
                  @annotation-changed="onAnnotationChanged"
                  @change-current-preview="changeCurrentPreview"
                  @add-extra-preview="onAddExtraPreview"
                  @remove-extra-preview="onRemoveExtraPreview"
                  @previews-order-changed="onPreviewsOrderChanged"
                  @comment-added="onCommentAdded"
                  @frame-updated="onFrameUpdated"
                  ref="preview-player"
                />
              </template>

              <em class="no-preview" v-else-if="isConceptTask">
                {{ $t('tasks.no_preview') }}
              </em>
            </div>
          </div>
        </div>

        <div class="task-columns">
          <div class="task-column comments-column">
            <div>
              <div>
                <add-comment
                  ref="add-comment"
                  :team="currentTeam"
                  :task-types="currentTaskTypes"
                  :task="task"
                  :task-status="taskStatuses"
                  :is-loading="loading.addComment"
                  :preview-forms="previewForms"
                  :is-error="errors.addComment"
                  :is-max-retakes-error="errors.addCommentMaxRetakes"
                  :unreadable-picture-name="errors.addCommentUnreadablePicture"
                  :fps="currentFps"
                  :frame="displayedFrame"
                  :revision="currentRevision"
                  :is-movie="isMoviePreview"
                  :is-picture="isPicturePreview"
                  :is-status-locked="isMentionedOnly"
                  @add-comment="postComment"
                  @add-preview="onAddPreviewClicked"
                  @file-drop="selectFile"
                  @clear-files="clearPreviewFiles"
                  @remove-preview="onPreviewFormRemoved"
                  @annotation-snapshots-requested="extractAnnotationSnapshots"
                  @annotation-snapshots-with-label-requested="
                    () => extractAnnotationSnapshots(true)
                  "
                  v-if="canPostComment"
                />
                <div class="status-closed" v-else-if="isStatusClosedToMention">
                  <em>{{ $t('comments.mention_status_closed') }}</em>
                </div>

                <div
                  class="comments"
                  v-if="
                    taskComments &&
                    taskComments.length > 0 &&
                    !loading.task &&
                    !errors.task
                  "
                >
                  <transition-group
                    appear
                    tag="div"
                    :css="false"
                    @enter="onCardEnter"
                    @leave="onCardLeave"
                  >
                    <comment
                      :key="`comment-${comment.renderKey || comment.id}`"
                      :comment="comment"
                      :fps="currentFps"
                      :frame="displayedFrame"
                      :is-action-error="comment.id === failedActionCommentId"
                      :attached-revision="revisionsByComment.get(comment.id)"
                      :data-revision="
                        comment.pinned
                          ? undefined
                          : revisionsByComment.get(comment.id)
                      "
                      :is-change="isStatusChange(taskComments, index)"
                      :is-checkable="
                        (user && user.id === comment.person?.id) ||
                        (isCurrentUserArtist && isAssigned) ||
                        isDepartmentSupervisor ||
                        isCurrentUserManager
                      "
                      :is-duplicable="canPostComment"
                      :is-editable="
                        (user && user.id === comment.person?.id) ||
                        isCurrentUserManager
                      "
                      :is-movie="isMoviePreview"
                      :is-pinnable="
                        isDepartmentSupervisor || isCurrentUserManager
                      "
                      :is-replyable="canReplyTo(comment)"
                      :can-move="isCurrentUserManager"
                      :revision="currentRevision"
                      :task="task"
                      :team="currentTeam"
                      :task-types="currentTaskTypes"
                      @ack-comment="onAckComment"
                      @duplicate-comment="onDuplicateComment"
                      @pin-comment="onPinComment"
                      @edit-comment="onEditComment"
                      @delete-comment="onDeleteComment"
                      @move-comment="onMoveComment"
                      @toggle-for-client="onToggleForClient"
                      @toggle-draft="onToggleDraft"
                      @checklist-updated="saveComment"
                      @time-code-clicked="timeCodeClicked"
                      v-for="(comment, index) in taskComments"
                    />
                  </transition-group>
                </div>
                <p class="empty-text" v-else-if="!loading.task">
                  {{
                    errors.task
                      ? $t('main.loading_error')
                      : $t('tasks.no_comment')
                  }}
                </p>
              </div>
            </div>

            <lines-loading-skeleton
              lead="avatar"
              :lines="3"
              :rows="4"
              is-card
              v-if="loading.task"
            />
          </div>
        </div>

        <add-preview-modal
          ref="add-preview-modal"
          :active="modals.addPreview"
          :is-loading="loading.addPreview"
          :is-error="errors.addPreview"
          :is-multiple="!isSinglePreviewPerRevision"
          :expected-frames="entityFrames"
          :fps="currentFps"
          @cancel="closeAddPreviewModal"
          @confirm="confirmAddPreviewModal"
        />

        <!-- The browser shows a player in full screen alone: the modals of
             its "+" and trash buttons go into it. -->
        <teleport :to="fullScreenPlayer" :disabled="!fullScreenPlayer">
          <add-preview-modal
            ref="add-extra-preview-modal"
            :active="modals.addExtraPreview"
            :is-loading="loading.addExtraPreview"
            :is-error="errors.addExtraPreview"
            message=""
            :unreadable-picture-name="errors.addExtraPreviewUnreadablePicture"
            :upload-progress="uploadProgress"
            @cancel="onCloseExtraPreview"
            @confirm="createExtraPreview"
          />

          <delete-modal
            :active="modals.deleteExtraPreview"
            :is-loading="loading.deleteExtraPreview"
            :is-error="errors.deleteExtraPreview"
            :text="$t('tasks.delete_preview')"
            :error-text="$t('tasks.delete_preview_error')"
            @cancel="onCancelRemoveExtraPreview"
            @confirm="confirmDeleteTaskPreview"
          />
        </teleport>

        <edit-comment-modal
          :active="modals.editComment"
          :comment-to-edit="commentToEdit"
          :fps="currentFps"
          :frame="displayedFrame"
          :is-loading="loading.editComment"
          :is-deleted="isCommentToEditDeleted"
          :is-error="errors.editComment"
          :is-movie="isMoviePreview"
          :production-id="currentProductionId"
          :revision="currentRevision"
          :team="currentTeam"
          :task-types="currentTaskTypes"
          @confirm="confirmEditTaskComment"
          @cancel="onCancelEditComment"
        />

        <delete-modal
          :active="modals.deleteComment"
          :is-loading="loading.deleteComment"
          :is-error="errors.deleteComment"
          :text="$t('tasks.delete_comment')"
          :error-text="$t('tasks.delete_comment_error')"
          @confirm="confirmDeleteTaskComment"
          @cancel="onCancelDeleteComment"
        />

        <move-comment-modal
          :active="modals.moveComment"
          :source-task="task"
          :is-loading="loading.moveComment"
          :is-error="errors.moveComment"
          @cancel="onCancelMoveComment"
          @confirm="confirmMoveComment"
        />
      </div>
      <div
        class="side task-info selected-entities"
        v-else-if="nbSelectedEntities > 0"
      >
        <h2 class="title mt2">
          {{ $t('tasks.selected_entities') }}
          ({{ nbSelectedEntities }})
        </h2>
        <slot name="selection">
          <div class="pa2 mt1">
            <div
              class="entity-line"
              :key="entity.id"
              v-for="entity in Array.from(selectedEntities.values())"
            >
              <span :class="{ canceled: entity.canceled }">{{
                entity.full_name
              }}</span>
            </div>
          </div>
        </slot>
      </div>

      <div class="side task-info empty" v-else>
        <div class="has-text-centered mb0">
          <template v-if="entityType === 'Concept'">
            {{ $t('concepts.no_concept_selected') }}
          </template>
          <template v-else>
            {{ $t('tasks.no_task_selected') }}
          </template>
        </div>
        <hr class="no-selection-separator" />
        <div class="empty-section">
          <slot />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
// Imports
// --------------------------------------------------------------------------
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ChevronUpIcon,
  CornerRightUpIcon,
  XIcon
} from '@lucide/vue'
import moment from 'moment'
import {
  computed,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  reactive,
  ref,
  shallowRef,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { useStore } from 'vuex'

import { addEvents, getClientX, removeEvents } from '@/composables/dom'
import { getEntityMap } from '@/composables/entity'
import { useFullScreenTarget } from '@/composables/fullScreen'
import { taskNavigation } from '@/composables/taskNavigation'
import { useTaskHelpers } from '@/composables/tasks'
import { useTime } from '@/composables/time'
import {
  getRevisionsByComment,
  isCommentReplyable,
  isStatusChange
} from '@/lib/comments'
import csv from '@/lib/csv'
import { isSupervisorInDepartments } from '@/lib/descriptors'
import drafts from '@/lib/drafts'
import {
  isNotFound,
  isUnreadablePicture,
  logRequestFailure
} from '@/lib/errors'
import func from '@/lib/func'
import { getEntityTasks } from '@/lib/models'
import {
  getDownloadAttachmentPath,
  getTaskEntityPath,
  getTaskPath
} from '@/lib/path'
import preferences from '@/lib/preferences'
import { formatRevision } from '@/lib/preview'
import {
  filterTaskStatusesForTask,
  getTaskTypeWithUrl
} from '@/lib/productions'
import { sortPeople, sortTaskNames } from '@/lib/sorting'
import stringHelpers from '@/lib/string'
import { formatSimpleDate } from '@/lib/time'
import { DEFAULT_FPS, formatFrame } from '@/lib/video'

import AddPreviewModal from '@/components/modals/AddPreviewModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditCommentModal from '@/components/modals/EditCommentModal.vue'
import MoveCommentModal from '@/components/modals/MoveCommentModal.vue'
import PreviewPlayer from '@/components/players/players/PreviewPlayer.vue'
import ActionPanel from '@/components/tops/ActionPanel.vue'
import AddComment from '@/components/widgets/AddComment.vue'
import ComboboxActions from '@/components/widgets/ComboboxActions.vue'
import Comment from '@/components/widgets/Comment.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import RevisionTabs from '@/components/widgets/RevisionTabs.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'

const DEFAULT_PANEL_WIDTH = 400
const MAX_AVATARS = 3
const ROW_NAVIGATION = [
  { direction: 'up', icon: ChevronUpIcon, label: 'main.previous_entity' },
  { direction: 'down', icon: ChevronDownIcon, label: 'main.next_entity' }
]
const COLUMN_NAVIGATION = [
  { direction: 'left', icon: ChevronLeftIcon, label: 'tasks.previous' },
  { direction: 'right', icon: ChevronRightIcon, label: 'tasks.next' }
]

const { t } = useI18n()
const { getSortedPeople } = useTaskHelpers()
const route = useRoute()
const store = useStore()
const { formatDate } = useTime()

const instance = getCurrentInstance()
const socket = instance.appContext.config.globalProperties.$socket

// Props / Emits
// --------------------------------------------------------------------------
const props = defineProps({
  currentFrame: {
    type: Number,
    default: 0
  },
  currentParentPreview: {
    type: Object,
    default: null
  },
  entityType: {
    type: String,
    default: 'Asset'
  },
  extendable: {
    type: Boolean,
    default: true
  },
  inPlaylist: {
    type: Boolean,
    default: false
  },
  isPreview: {
    type: Boolean,
    default: true
  },
  silent: {
    type: Boolean,
    default: false
  },
  showAssignees: {
    type: Boolean,
    default: false
  },
  task: {
    type: Object,
    default: null
  },
  withActions: {
    type: Boolean,
    default: false
  },
  player: {
    type: Object,
    default: null
  },
  root: {
    type: Boolean,
    default: true
  }
})

const emit = defineEmits(['comment-added', 'task-removed', 'time-code-clicked'])

// State
// --------------------------------------------------------------------------
const draftComment = reactive({})
// Only the root panel provides the draft: nested TaskInfo instances inject
// it so the comment draft survives switching between panels.
if (props.root) {
  provide('draftComment', draftComment)
}

const animOn = ref(false)
const previewForms = ref([])
const currentFrameRaw = ref(0)
const pickedPreviewId = ref(null)
const commentToEdit = ref(null)
// The comment of the edit window deleted, or moved to another task, since
// the window opened.
const deletedCommentId = ref(null)
const commentToMove = ref(null)
const failedActionCommentId = ref(null)
const barHeight = ref(0)
const headHeight = ref(0)
const isPlayerPinned = ref(false)
const isScrolled = ref(false)
// Not reactive: only the scroll reads it.
let readRevision = null
const isWide = ref(false)
const isExtraWide = ref(false)
const taskComments = ref([])
const taskPreviews = ref([])
// The previews stay on screen until the comments of the next task load: the
// right to annotate them is the one of the task they were shown for.
const previewsTask = shallowRef(null)

// The file the trash of the player removes and the revision its "+" adds a
// file to, each with the task of the previews shown at the click.
let removedFile = null
let extraFileRevision = null
// Extend-drag bookkeeping, read only inside event handlers
let lastWidth = 0
let lastWidthX = 0

let taskLoadCount = 0

// The unreadable picture errors hold the name of the file Zou could not read.
const errors = reactive({
  addComment: false,
  addCommentMaxRetakes: false,
  addCommentUnreadablePicture: '',
  addPreview: false,
  addExtraPreview: false,
  addExtraPreviewUnreadablePicture: '',
  editComment: false,
  deleteComment: false,
  moveComment: false,
  deleteExtraPreview: false,
  task: false
})

const loading = reactive({
  addComment: false,
  addPreview: false,
  addExtraPreview: false,
  editComment: false,
  deleteComment: false,
  moveComment: false,
  deleteExtraPreview: false,
  task: false,
  setFrameThumbnail: false
})

const modals = reactive({
  addPreview: false,
  addExtraPreview: false,
  editComment: false,
  deleteComment: false,
  moveComment: false,
  deleteExtraPreview: false
})

const addCommentRef = useTemplateRef('add-comment')
const addExtraPreviewModalRef = useTemplateRef('add-extra-preview-modal')
const addPreviewModalRef = useTemplateRef('add-preview-modal')
const previewPlayerRef = useTemplateRef('preview-player')
const fullScreenPlayer = useFullScreenTarget(() => previewPlayerRef.value?.$el)
const previewColumnRef = useTemplateRef('preview-column')
const sideWrapperRef = useTemplateRef('side-wrapper')
const taskHeadRef = useTemplateRef('task-head')

// Computed
// --------------------------------------------------------------------------
const currentProduction = computed(() => store.getters.currentProduction)
const isCurrentUserArtist = computed(() => store.getters.isCurrentUserArtist)
// Role gating follows the displayed task's production, not the globally
// selected one: this panel also serves cross-production views (Todos,
// All Tasks, checks, notifications).
const currentUserProductionRole = computed(() =>
  store.getters.currentUserRoleForProduction(currentProductionId.value)
)
const isCurrentUserClient = computed(
  () => currentUserProductionRole.value === 'client'
)
// The actions apply to the whole selection, which may span productions:
// they follow the page.
const isCurrentUserClientOnPage = computed(
  () => store.getters.isCurrentUserClient
)
const isCurrentUserVendor = computed(
  () => currentUserProductionRole.value === 'vendor'
)
const isCurrentUserManager = computed(
  () =>
    store.getters.isCurrentUserAdmin ||
    currentUserProductionRole.value === 'manager'
)
const isCurrentUserSupervisor = computed(
  () => currentUserProductionRole.value === 'supervisor'
)
const nbSelectedTasks = computed(() => store.getters.nbSelectedTasks)
const nbSelectedValidations = computed(
  () => store.getters.nbSelectedValidations
)
const personMap = computed(() => store.getters.personMap)
const productionMap = computed(() => store.getters.productionMap)
const selectedConcepts = computed(() => store.getters.selectedConcepts)
const selectedTasks = computed(() => store.getters.selectedTasks)
const shotMap = computed(() => store.getters.shotMap)
// The previews shown, not the task, name the shot or asset to compare with.
const taskEntityPreviews = computed(() =>
  store.getters.getTaskEntityPreviews(previewsTask.value?.entity_id)
)
const taskMap = computed(() => store.getters.taskMap)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const uploadProgress = computed(() => store.getters.uploadProgress)
const user = computed(() => store.getters.user)

const sideColumnParent = computed(() => {
  const parent = sideWrapperRef.value?.parentElement
  return parent?.classList.contains('side-column') ? parent : undefined
})

const selectedEntities = computed(() => {
  const byType = {
    Asset: store.getters.selectedAssets,
    Concept: store.getters.selectedConcepts,
    Edit: store.getters.selectedEdits,
    Shot: store.getters.selectedShots
  }
  return byType[props.entityType]
})

const nbSelectedEntities = computed(() => selectedEntities.value?.size || 0)

const currentProductionId = computed(
  () => props.task?.project_id || currentProduction.value?.id
)

// Zou refuses a second file in a revision when the production allows one.
const isSinglePreviewPerRevision = computed(
  () =>
    !!productionMap.value.get(props.task?.project_id)
      ?.is_single_preview_per_revision
)

const currentTeam = computed(() => {
  if (!props.task) return []
  const production = productionMap.value.get(props.task.project_id)
  if (!production?.team) return []
  return sortPeople(
    production.team
      .map(personId => personMap.value.get(personId))
      .filter(Boolean)
  )
})

// Task types of the same project, filtered by the current task entity type
// (Shot or Asset), each with a url pointing to the matching task.
const currentTaskTypes = computed(() => {
  // On My Tasks, the task is not always of the current production.
  const production = productionMap.value.get(props.task?.project_id)
  if (!production) return []

  const taskType = taskTypeMap.value.get(props.task.task_type_id)
  if (!taskType) return []
  const taskTypeEntity = taskType.for_entity
  const taskTypeEntitySlug = taskTypeEntity.toLowerCase() + 's'

  const entityTasks = Object.fromEntries(
    getEntityTasks(taskMap.value, props.task.entity_id).map(task => [
      task.task_type_id,
      task
    ])
  )

  return (production.task_types ?? [])
    .map(taskTypeId => taskTypeMap.value.get(taskTypeId))
    .filter(taskType => taskType?.for_entity === taskTypeEntity)
    .filter(taskType => entityTasks[taskType.id])
    .map(taskType =>
      getTaskTypeWithUrl(taskType, entityTasks[taskType.id], taskTypeEntitySlug)
    )
})

const title = computed(() => {
  if (props.task) {
    return props.task.full_entity_name || props.task.entity_name
  }
  return t('main.loading')
})

const columnNavigation = computed(() =>
  taskNavigation.value?.isGrid ? COLUMN_NAVIGATION : []
)

// "E01 / SQ01 / SH01": the parents go on a line above the name of the entity.
const titleParts = computed(() => {
  const parts = (title.value || '').split(' / ')
  const name = parts.pop()
  return { name, parents: parts.join(' / ') }
})

const assignees = computed(() => getSortedPeople(props.task?.assignees || []))

const hiddenAssigneeNames = computed(() =>
  assignees.value
    .slice(MAX_AVATARS)
    .map(person => person.full_name)
    .join(', ')
)

const isAssigned = computed(
  () => props.task?.assignees?.includes(user.value?.id) ?? false
)

const isMentioned = computed(() => {
  const personId = user.value?.id
  // A mention gives a vendor no right in Zou, not even to reply.
  if (!personId || isCurrentUserVendor.value) return false
  const departmentIds = user.value.departments || []
  // Replies carry their own mentions, and that is where people usually get
  // named once a conversation is going.
  const namesUser = entry =>
    (entry.mentions || []).includes(personId) ||
    (entry.department_mentions || []).some(departmentId =>
      departmentIds.includes(departmentId)
    )
  return taskComments.value.some(
    comment => namesUser(comment) || (comment.replies || []).some(namesUser)
  )
})

// In the conversation only because someone named them: they may answer,
// but the status stays where the assignees left it.
const isMentionedOnly = computed(
  () =>
    isMentioned.value &&
    !isAssigned.value &&
    !isCurrentUserClient.value &&
    !isDepartmentSupervisor.value &&
    !isCurrentUserManager.value
)

const isCommentingAllowed = computed(
  () =>
    props.task &&
    (isAssigned.value ||
      isMentioned.value ||
      isCurrentUserClient.value ||
      isDepartmentSupervisor.value ||
      isCurrentUserManager.value)
)

// Zou checks the status of a comment against the role, even one that stays
// the same: someone only mentioned may still reply, which needs no status.
const isStatusClosedToMention = computed(() => {
  if (!isMentionedOnly.value) return false
  const taskStatus = store.getters.getTaskStatus(props.task?.task_status_id)
  // A status missing from the store is a stale cache: the form asks to
  // reload the page.
  return (
    Boolean(taskStatus) &&
    !store.getters.isTaskStatusAllowedForCurrentUser(
      props.task?.project_id,
      taskStatus
    )
  )
})

// The player still takes isCommentingAllowed: in full screen, it shows the
// comments and their replies.
const canPostComment = computed(
  () => isCommentingAllowed.value && !isStatusClosedToMention.value
)

const isConceptTask = computed(() => props.entityType === 'Concept')

// The roles the comment authors hold on the production of the task.
const teamRoles = computed(() =>
  store.getters.teamRolesForProduction(props.task?.project_id)
)

const isDepartmentSupervisor = computed(() =>
  isSupervisorInDepartments(
    user.value,
    isCurrentUserSupervisor.value,
    currentTaskType.value?.department_id
  )
)

const previewsTaskRole = computed(() =>
  store.getters.currentUserRoleForProduction(previewsTask.value?.project_id)
)

const isPreviewPlayerReadOnly = computed(() => {
  const task = previewsTask.value
  if (!props.task || !task) return true
  if (store.getters.isCurrentUserAdmin) return false
  return !(
    previewsTaskRole.value === 'client' ||
    previewsTaskRole.value === 'manager' ||
    isSupervisorInDepartments(
      user.value,
      previewsTaskRole.value === 'supervisor',
      taskTypeMap.value.get(task.task_type_id)?.department_id
    )
  )
})

// The "+" of the player adds a file to a revision shown, which may still be
// one of the previous task.
const isAssignedToPreviewsTask = computed(
  () => previewsTask.value?.assignees?.includes(user.value?.id) ?? false
)

const currentTaskType = computed(() =>
  taskTypeMap.value.get(props.task?.task_type_id)
)

const currentFps = computed(() => {
  if (!props.task) return DEFAULT_FPS
  // An entity can override the production fps via data.fps; use it so
  // the player builds its frame model on the rate the video was
  // actually rendered at (otherwise frames get duplicated/dropped).
  // The entity may be a Shot, Edit, Sequence, Episode or Asset, each
  // in its own store map — task.entity is only { id } here.
  const entityFps = parseFloat(getTaskEntity(props.task)?.data?.fps)
  if (entityFps) return entityFps
  return (
    parseFloat(productionMap.value.get(props.task.project_id)?.fps) ||
    DEFAULT_FPS
  )
})

const entityFrames = computed(() => {
  if (!props.task?.entity) return 0
  return shotMap.value.get(props.task.entity.id)?.nb_frames || 0
})

// Revisions come and go under the panel: a position in their list would point
// at another one. Unless a revision is picked, the first one shows.
const currentPreview = computed(
  () =>
    taskPreviews.value.find(({ id }) => id === pickedPreviewId.value) ??
    taskPreviews.value[0]
)

const currentPreviewComment = computed(() =>
  taskComments.value.find(comment =>
    comment.previews?.some(
      preview => preview.revision === currentRevision.value
    )
  )
)

const currentPreviewId = computed(() => currentPreview.value?.id ?? null)

const canDownloadAnnotations = computed(
  () =>
    isCurrentUserManager.value &&
    currentPreviewId.value &&
    (currentPreview.value?.annotations?.length || 0) > 0
)

const annotationsPath = suffix =>
  currentPreviewId.value
    ? `/api/actions/preview-files/${currentPreviewId.value}/extract-annotated-frames${suffix}`
    : null

const exportActions = computed(() =>
  [
    {
      label: 'annotations.zip',
      href: annotationsPath(''),
      visible: canDownloadAnnotations.value
    },
    {
      label: 'annotations.pdf',
      href: annotationsPath('-pdf'),
      visible: canDownloadAnnotations.value
    },
    {
      label: 'comments.csv',
      handler: () => onExportClick(),
      visible: !props.withActions && !isCurrentUserClient.value
    }
  ].filter(action => action.visible !== false)
)

// The line of the head a playlist names the assignees on, which its export
// menu ends.
const hasAssigneeLine = computed(
  () => props.showAssignees && props.task.assignees.length > 0
)

const hasExport = computed(
  () => props.inPlaylist && exportActions.value.length > 0
)

const currentRevision = computed(
  () =>
    props.currentParentPreview?.revision || currentPreview.value?.revision || 0
)

const displayedFrame = computed(
  () => props.currentFrame || currentFrameRaw.value
)

// The playlist and the full screen player show a preview of their own, as for
// the revision.
const extension = computed(
  () =>
    props.currentParentPreview?.extension ||
    currentPreview.value?.extension ||
    ''
)

const isMoviePreview = computed(() => extension.value === 'mp4')

const isPicturePreview = computed(() =>
  ['png', 'gif'].includes(extension.value)
)

const taskStatuses = computed(() => {
  if (!props.task) return []
  return filterTaskStatusesForTask(
    store.getters.getTaskStatusForCurrentUser(
      props.task.project_id,
      isConceptTask.value
    ),
    productionMap.value.get(props.task.project_id),
    props.task
  )
})

const pageEpisodeId = computed(() =>
  route.params.production_id === props.task.project_id
    ? route.params.episode_id
    : null
)

const isTaskOfTVShow = computed(
  () =>
    productionMap.value.get(props.task.project_id)?.production_type === 'tvshow'
)

// The store keeps the episode browsed last, maybe of another production: a
// task without its own episode opens under the one of a page of its
// production, else under all of them. The task page shows the latest revision
// first: another one goes along, if it belongs to the task shown (until its
// comments load, the panel shows the revisions of the previous task).
const taskPath = computed(() => {
  const path = getTaskPath(
    props.task,
    null,
    isTaskOfTVShow.value,
    { id: pageEpisodeId.value || 'all' },
    taskTypeMap.value
  )
  const preview = currentPreview.value
  if (
    !preview ||
    preview.task_id !== props.task.id ||
    preview.id === taskPreviews.value[0]?.id
  ) {
    return path
  }
  return {
    name: `${path.name}-preview`,
    params: { ...path.params, preview_id: preview.id }
  }
})

// The entity opens under the episode of the page, as from its name in the
// list, else under its own one on a TV show: the main pack for an asset
// without episode.
const taskEntityPath = computed(() => {
  const isAsset = !['Shot', 'Edit', 'Episode', 'Sequence'].includes(
    props.task.entity_type_name
  )
  const ownEpisodeId = isTaskOfTVShow.value
    ? props.task.episode_id || (isAsset ? 'main' : null)
    : null
  return getTaskEntityPath(props.task, pageEpisodeId.value || ownEpisodeId)
})

const revisionsByComment = computed(() =>
  getRevisionsByComment(taskComments.value)
)

const previewOptions = computed(() => {
  if (!taskPreviews.value) return []
  return [...taskPreviews.value]
    .sort((a, b) => b.revision - a.revision)
    .map(preview => ({
      value: preview.id,
      label: formatRevision(preview.revision, currentProduction.value),
      validation_status: preview.validation_status
    }))
})

const selectedTasksToDisplay = computed(() =>
  sortTaskNames(Array.from(selectedTasks.value.values()), taskTypeMap.value)
)

const isCommentToEditDeleted = computed(
  () =>
    deletedCommentId.value !== null &&
    commentToEdit.value?.id === deletedCommentId.value
)

// Functions
// --------------------------------------------------------------------------
const getTaskEntity = task => {
  if (!task?.entity_type_name || !task?.entity?.id) return null
  return getEntityMap(task.entity_type_name)?.get(task.entity.id) || null
}

const getCurrentTaskComments = () =>
  store.getters.getTaskComments(props.task.id)

const loadTaskData = () => {
  if (props.task) {
    loading.task = true
    errors.task = false
    store
      .dispatch('loadTeamRolesOnce', props.task.project_id)
      .catch(console.error)
    taskLoadCount += 1
    const call = taskLoadCount
    store
      .dispatch('loadTaskComments', {
        taskId: props.task.id,
        entityId: props.task.entity_id,
        withEntityPreviews: props.isPreview
      })
      .then(() => {
        // Answers come in any order: that of an earlier load would show the
        // task now shown as loaded, or its error on it.
        if (call !== taskLoadCount) return
        loading.task = false
        reset()
      })
      .catch(err => {
        console.error(err)
        if (call !== taskLoadCount) return
        loading.task = false
        errors.task = true
      })
  }
}

// Notifications and the News Feed call it when another row brings the task
// already shown: the store hands them the same object, which neither the task
// watcher nor the comment box sees.
const openTask = () => {
  clearPreviewFiles()
  addCommentRef.value?.resetStatus()
  isPlayerPinned.value = false
  pickedPreviewId.value = null
  readRevision = null
  failedActionCommentId.value = null
  errors.addComment = false
  errors.addCommentMaxRetakes = false
  errors.addCommentUnreadablePicture = ''
  if (!props.silent) {
    loadTaskData()
  }
}

// A new card fades in at its place while the next ones slide from there, and
// a removed one goes the other way. The margin starts at minus the distance to
// the next card: a height would jump at the end, for the margins of the cards
// collapse.
const animateCard = (card, direction, done) => {
  if (
    !animOn.value ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    done()
    return
  }
  const nextCard = card.nextElementSibling
  const distance = nextCard
    ? nextCard.getBoundingClientRect().top - card.getBoundingClientRect().top
    : 0
  // The next cards make room first, then the card comes down from the form:
  // together, they would show through each other.
  const animation = card.animate(
    [
      {
        easing: 'cubic-bezier(0.2, 0, 0, 1)',
        marginBottom: `${-distance}px`,
        opacity: 0,
        transform: 'translateY(-16px)'
      },
      {
        easing: 'ease-out',
        offset: 0.3,
        opacity: 0,
        transform: 'translateY(-16px)'
      },
      { marginBottom: '0px', opacity: 1, transform: 'none' }
    ],
    { direction, duration: 450 }
  )
  animation.onfinish = () => done()
}

const onCardEnter = (card, done) => animateCard(card, 'normal', done)

const onCardLeave = (card, done) => animateCard(card, 'reverse', done)

// Named postComment, not addComment: in script setup a binding whose
// camelCase matches a component tag shadows the component (camelize
// wins over capitalize during template resolution), so an addComment
// function would replace the <add-comment> widget itself.
const postComment = (
  comment,
  attachment,
  checklist,
  taskStatusId,
  revision = undefined,
  link = undefined,
  forClient = false,
  isDraft = false
) => {
  animOn.value = true
  nextTick(() => {
    const taskId = props.task.id
    const params = {
      taskId,
      taskStatusId,
      attachment,
      checklist,
      comment,
      forms: previewForms.value,
      links: link ? [link] : null,
      revision,
      forClient,
      isDraft
    }
    const isPublication = previewForms.value.length > 0
    const action = isPublication ? 'commentTaskWithPreview' : 'commentTask'
    // The list shows the comment at once: the box empties in the same move.
    const boxContent = isPublication ? null : addCommentRef.value?.takeContent()
    if (!isPublication) previewPlayerRef.value?.focus()
    loading.addComment = true
    errors.addComment = false
    errors.addCommentMaxRetakes = false
    errors.addCommentUnreadablePicture = ''
    store
      .dispatch(action, params)
      .then(() => {
        drafts.clearTaskDraft(taskId)
        // A long upload may end once the panel shows another task, whose
        // comment box holds a comment still to publish.
        if (props.task?.id === taskId) {
          if (isPublication) addCommentRef.value?.reset()
          reset()
        }
        loading.addComment = false
        emit('comment-added')
      })
      .catch(err => {
        // The box keeps what it holds, to publish it with another comment.
        if (err.isPublicationCancelled) {
          loading.addComment = false
          return
        }
        console.error(err)
        if (boxContent) {
          drafts.setTaskDraft(taskId, boxContent)
          if (props.task?.id === taskId) {
            addCommentRef.value?.putContentBack(boxContent)
          }
        }
        const isRetakeError = err.body?.message?.includes('retake') ?? false
        errors.addCommentUnreadablePicture = isUnreadablePicture(err)
          ? err.uploadFileName
          : ''
        errors.addComment =
          !isRetakeError && !errors.addCommentUnreadablePicture
        errors.addCommentMaxRetakes = isRetakeError
        loading.addComment = false
      })
  })
}

const resetModals = () => {
  addPreviewModalRef.value?.reset()
}

const resetComments = () => {
  taskComments.value = getCurrentTaskComments()
}

const showTaskPreviews = () => {
  taskPreviews.value = store.getters.getTaskPreviews(props.task.id)
  previewsTask.value = props.task
}

// The task of the panel may not be the one of the revision shown yet.
const getShownRevision = () => ({
  previewId: currentPreviewId.value,
  task: previewsTask.value
})

const reset = ({ keepPreviewFiles = false } = {}) => {
  resetModals()
  if (!keepPreviewFiles) {
    clearPreviewFiles()
  }
  if (props.task) {
    resetComments()
    showTaskPreviews()
    nextTick(() => {
      previewPlayerRef.value?.focus()
    })
  }
}

const focusCommentTextarea = () => {
  addCommentRef.value?.focus()
}

const selectFile = forms => {
  // A drop of text or of a link holds no file.
  if (forms.length === 0) return
  // A drop of several files keeps the first one, like the one-file picker.
  previewForms.value = isSinglePreviewPerRevision.value
    ? forms.slice(0, 1)
    : previewForms.value.concat(forms)
}

const onPreviewFormRemoved = previewForm => {
  previewForms.value = previewForms.value.filter(f => f !== previewForm)
}

const clearPreviewFiles = () => {
  store.commit(
    'CLEAR_UPLOAD_PROGRESS',
    previewForms.value.map(form => form.get('file').name)
  )
  previewForms.value = []
}

const createExtraPreview = forms => {
  errors.addExtraPreview = false
  errors.addExtraPreviewUnreadablePicture = ''
  loading.addExtraPreview = true
  const { previewId, task } = extraFileRevision ?? getShownRevision()
  const taskId = task.id
  const comment = store.getters
    .getTaskComments(taskId)
    .find(comment => comment.previews.some(preview => preview.id === previewId))
  store
    .dispatch('addCommentExtraPreview', {
      taskId,
      commentId: comment?.id,
      previewId,
      forms
    })
    .then(() => {
      loading.addExtraPreview = false
      addExtraPreviewModalRef.value.reset()
      // A file of the previous task leaves the panel as it is.
      if (props.task?.id === taskId) reset({ keepPreviewFiles: true })
      setTimeout(() => {
        // The panel may have moved on to another task, with or without a
        // player.
        if (props.task?.id === taskId) previewPlayerRef.value?.displayLast()
      }, 0)
      modals.addExtraPreview = false
    })
    .catch(err => {
      console.error(err)
      loading.addExtraPreview = false
      errors.addExtraPreviewUnreadablePicture = isUnreadablePicture(err)
        ? err.uploadFileName
        : ''
      errors.addExtraPreview = !errors.addExtraPreviewUnreadablePicture
    })
}

const onPreviewAdded = eventData => {
  const taskId = eventData.task_id
  const commentId = eventData.comment_id
  const previewId = eventData.preview_file_id
  const revision = eventData.revision
  const extension = eventData.extension
  const comment = store.getters.getTaskComment(taskId, commentId)
  // The comment reloaded on 'comment:update' already lists the preview: the
  // task previews tell whether the player has it.
  const isAlreadyAdded = store.getters
    .getTaskPreviews(taskId)
    .some(preview => preview.previews?.some(({ id }) => id === previewId))

  if (props.task) {
    if (taskId === props.task.id && comment && !isAlreadyAdded) {
      store.commit('ADD_PREVIEW_END', {
        preview: {
          id: previewId,
          revision,
          extension,
          status: eventData.status
        },
        taskId,
        commentId,
        comment
      })
      // Zou may still build its files, or have announced them built before.
      store.dispatch('registerPreviewFileStatuses', [
        { id: previewId, status: eventData.status }
      ])
      reset({ keepPreviewFiles: true })
    }
  }
}

const onPreviewsOrderChanged = () => {
  showTaskPreviews()
}

const onAnnotationChanged = async ({
  preview,
  additions,
  deletions,
  updates
}) => {
  // The player sends the strokes of the previous preview as it changes, once
  // the panel shows the next task.
  const taskId = preview.task_id || props.task?.id
  if (!taskId) return
  try {
    await store.dispatch('updatePreviewAnnotation', {
      taskId,
      preview,
      additions,
      deletions,
      updates
    })
    previewPlayerRef.value?.confirmAnnotationsSaved()
  } catch {
    previewPlayerRef.value?.restoreFailedAnnotations()
  }
}

const onAddPreviewClicked = () => {
  modals.addPreview = true
}

// The revisions may change behind the modal: the file must join this one.
// An upload can fail after its window closed: each opening starts clean.
const onAddExtraPreview = () => {
  extraFileRevision = getShownRevision()
  errors.addExtraPreview = false
  errors.addExtraPreviewUnreadablePicture = ''
  modals.addExtraPreview = true
}

const onRemoveExtraPreview = preview => {
  removedFile = { previewId: preview.id, task: previewsTask.value }
  modals.deleteExtraPreview = true
}

const onCommentAdded = () => {
  resetComments()
}

const onCancelRemoveExtraPreview = () => {
  modals.deleteExtraPreview = false
}

const closeAddPreviewModal = () => {
  modals.addPreview = false
}

const confirmAddPreviewModal = forms => {
  selectFile(forms)
  closeAddPreviewModal()
}

const onCloseExtraPreview = () => {
  modals.addExtraPreview = false
}

// Back on the first revision, the panel takes the next publications again.
const onPreviewChanged = previewId => {
  // The player may have scrolled away, under the head. A second click on the
  // revision it shows lets it go.
  isPlayerPinned.value =
    isScrolled.value &&
    !(isPlayerPinned.value && previewId === currentPreviewId.value)
  pickPreview(previewId)
}

const pickPreview = previewId => {
  pickedPreviewId.value =
    previewId === taskPreviews.value[0]?.id ? null : previewId
}

const changeCurrentPreview = previewFile => onPreviewChanged(previewFile.id)

const setCurrentPreviewAsEntityThumbnail = frame => {
  const previewId = previewPlayerRef.value.currentPreview.id
  store
    .dispatch('setPreview', {
      taskId: props.task.id,
      entityId: props.task.entity_id,
      previewId,
      frame
    })
    .catch(console.error)
    .finally(() => {
      loading.setFrameThumbnail = false
    })
}

const runCommentAction = (action, comment) => {
  failedActionCommentId.value = null
  store.dispatch(action, comment).catch(err => {
    console.error(err)
    failedActionCommentId.value = comment.id
  })
}

const onAckComment = comment => {
  runCommentAction('ackComment', comment)
}

const onDuplicateComment = comment => {
  addCommentRef.value.setValue(comment)
}

const onPinComment = comment => {
  runCommentAction('pinComment', comment)
}

const onToggleForClient = comment => {
  runCommentAction('toggleCommentForClient', comment)
}

const onToggleDraft = comment => {
  runCommentAction('toggleCommentDraft', comment)
}

// A save or a deletion can fail after its window closed: each opening starts
// clean.
const onEditComment = comment => {
  commentToEdit.value = comment
  errors.editComment = false
  deletedCommentId.value = null
  modals.editComment = true
}

const onDeleteComment = comment => {
  commentToEdit.value = comment
  errors.deleteComment = false
  modals.deleteComment = true
}

const onMoveComment = comment => {
  commentToMove.value = comment
  errors.moveComment = false
  modals.moveComment = true
}

const onCancelEditComment = () => {
  modals.editComment = false
}

const onCancelDeleteComment = () => {
  modals.deleteComment = false
}

const onCancelMoveComment = () => {
  modals.moveComment = false
}

// Zou answers 404 for a comment deleted since the comments loaded, whether or
// not the event of the deletion reached the panel, and for a file of the
// comment removed meanwhile: only a new load tells them apart.
const isDeletedElsewhere = async (err, task, commentId) => {
  if (!isNotFound(err)) return false
  try {
    // The revisions to compare are those of the task shown, maybe another
    // one by now: the comments only.
    await store.dispatch('loadTaskComments', {
      taskId: task.id,
      entityId: task.entity_id,
      withEntityPreviews: false
    })
  } catch (reloadError) {
    logRequestFailure(reloadError)
    // Zou deletes the comments of a deleted task without their events.
    return isNotFound(reloadError)
  }
  if (props.task?.id === task.id) {
    resetComments()
    showTaskPreviews()
    if (props.isPreview) {
      store
        .dispatch('refreshTaskEntityPreviewFiles', {
          entityId: previewsTask.value?.entity_id,
          taskId: task.id
        })
        .catch(logRequestFailure)
    }
  }
  return !store.getters
    .getTaskComments(task.id)
    .some(({ id }) => id === commentId)
}

const confirmEditTaskComment = ({
  attachmentFilesToDelete,
  newAttachmentFiles,
  ...comment
}) => {
  // The window of another comment, or another task, can open while the files
  // of this one upload.
  const task = props.task
  const editedComment = commentToEdit.value
  loading.editComment = true
  errors.editComment = false
  func
    .runPromiseMapAsSeries(attachmentFilesToDelete || [], attachment =>
      store.dispatch('deleteAttachment', {
        attachment,
        comment: editedComment
      })
    )
    .then(() =>
      store.dispatch('addAttachmentToComment', {
        comment: editedComment,
        files: newAttachmentFiles || []
      })
    )
    .then(() =>
      store.dispatch('editTaskComment', {
        taskId: task.id,
        comment
      })
    )
    .then(() => {
      nextTick(() => {
        resetComments()
      })
      loading.editComment = false
      modals.editComment = false
    })
    .catch(async err => {
      console.error(err)
      let isDeleted = false
      try {
        isDeleted = await isDeletedElsewhere(err, task, comment.id)
      } finally {
        loading.editComment = false
        // The window may show another comment by now.
        if (commentToEdit.value?.id === comment.id) {
          if (isDeleted) {
            deletedCommentId.value = comment.id
          } else {
            errors.editComment = true
          }
        }
      }
    })
}

const confirmMoveComment = async targetTaskId => {
  animOn.value = true
  loading.moveComment = true
  errors.moveComment = false
  try {
    await store.dispatch('moveCommentToTask', {
      taskId: props.task.id,
      commentId: commentToMove.value.id,
      targetTaskId
    })
    resetComments()
    modals.moveComment = false
    commentToMove.value = null
  } catch (err) {
    console.error(err)
    errors.moveComment = true
  } finally {
    loading.moveComment = false
  }
}

const canReplyTo = comment =>
  isCommentReplyable(comment, {
    user: user.value,
    teamRoles: teamRoles.value,
    isManager: isCurrentUserManager.value,
    isClient: isCurrentUserClient.value,
    isAssigned: isAssigned.value,
    isMentioned: isMentioned.value,
    isDepartmentSupervisor: isDepartmentSupervisor.value
  })

const saveComment = async comment => {
  try {
    await store.dispatch('editTaskComment', {
      taskId: props.task.id,
      comment
    })
  } catch (err) {
    console.error(err)
    loadTaskData()
  }
}

const confirmDeleteTaskComment = () => {
  animOn.value = true
  loading.deleteComment = true
  errors.deleteComment = false
  const commentId = commentToEdit.value.id
  const task = props.task

  store
    .dispatch('deleteTaskComment', {
      taskId: task.id,
      commentId
    })
    .then(() => {
      reset()
      loading.deleteComment = false
      modals.deleteComment = false
    })
    .catch(async err => {
      console.error(err)
      let isDeleted = false
      try {
        isDeleted = await isDeletedElsewhere(err, task, commentId)
      } finally {
        loading.deleteComment = false
        // The window may show another comment by now.
        if (commentToEdit.value?.id === commentId) {
          if (isDeleted) {
            modals.deleteComment = false
          } else {
            errors.deleteComment = true
          }
        }
      }
    })
    .finally(() => {
      animOn.value = false
    })
}

const confirmDeleteTaskPreview = () => {
  loading.deleteExtraPreview = true
  errors.deleteExtraPreview = false
  const { previewId, task } = removedFile
  const comment = store.getters
    .getTaskComments(task.id)
    .find(comment => comment.previews.some(p => p.id === previewId))

  // A colleague may have deleted the only revision, and so the player.
  previewPlayerRef.value?.displayFirst()
  store
    .dispatch('deleteTaskPreview', {
      taskId: task.id,
      commentId: comment?.id,
      previewId
    })
    .then(() => {
      loading.deleteExtraPreview = false
      modals.deleteExtraPreview = false
    })
    .catch(err => {
      console.error(err)
      loading.deleteExtraPreview = false
      errors.deleteExtraPreview = true
    })
}

const onRemoteAcknowledge = (eventData, type) => {
  if (!props.task) return
  const comment = store.getters.getTaskComment(
    props.task.id,
    eventData.comment_id
  )
  const person = personMap.value.get(eventData.person_id)
  if (!comment || !person) return
  const hasAck = comment.acknowledgements.includes(person.id)
  // The event may be applied already: by the user's own click, or by the
  // panel a player holds for its full screen comments, which gets it too.
  if ((type === 'ack') !== hasAck) {
    store.commit('ACK_COMMENT', { comment, user: person })
  }
}

const timeCodeClicked = payload => {
  if (!props.isPreview) {
    emit('time-code-clicked', payload)
    return
  }
  const { versionRevision, frame, isRevision } = payload
  const preview = taskPreviews.value.find(
    p => p.revision === parseInt(versionRevision)
  )
  if (!preview) return
  changeCurrentPreview(preview)
  // A time code of the revision shown is no second click on it.
  if (!isRevision) isPlayerPinned.value = isScrolled.value
  setTimeout(() => {
    previewPlayerRef.value?.setCurrentFrame(frame)
    previewPlayerRef.value?.focus()
  }, 20)
}

// A pinned player stays so until the top, where it is in sight anyway.
const onScroll = event => {
  isScrolled.value = event.target.scrollTop > 0
  if (!isScrolled.value) isPlayerPinned.value = false
  if (props.isPreview) followComments(event.target)
}

// The player shows the revision of the comment read, the one that passes
// under the head. A revision picked by hand stays until the next one passes.
const followComments = panel => {
  const { left, top, width } = panel.getBoundingClientRect()
  const revision = document
    .elementFromPoint(left + width / 2, top + headHeight.value + 4)
    ?.closest('[data-revision]')?.dataset.revision
  if (!revision) return
  // At the top, the revision of the first comment is the one in sight.
  const previous =
    readRevision ?? panel.querySelector('[data-revision]')?.dataset.revision
  readRevision = revision
  if (revision === previous) return
  const preview = taskPreviews.value.find(p => `${p.revision}` === revision)
  if (preview) pickPreview(preview.id)
}

const onFrameUpdated = frame => {
  currentFrameRaw.value = frame
}

// The action panel gets this function, not the frame: the function keeps its
// reference across renders, so the panel stays still while the player plays.
const getDisplayedFrame = () => displayedFrame.value

const extractAnnotationSnapshots = async (withLabel = false) => {
  const previewPlayer = previewPlayerRef.value || props.player
  // The attachment dialog stops the snapshots when it closes.
  const signal = addCommentRef.value.showAnnotationLoading(
    withLabel ? 'label' : 'standard'
  )
  try {
    const files = await previewPlayer.extractAnnotationSnapshots({
      withLabel,
      signal
    })
    // The panel may have closed during the extraction.
    addCommentRef.value?.setAnnotationSnapshots(files)
    return files
  } finally {
    addCommentRef.value?.hideAnnotationLoading()
  }
}

const onExportClick = () => {
  const nameData = [
    formatSimpleDate(moment()),
    'kitsu',
    productionMap.value.get(props.task.project_id)?.name,
    props.task.entity_name.replaceAll(' / ', '_'),
    taskTypeMap.value.get(props.task.task_type_id)?.name,
    'comments'
  ]
  const name = stringHelpers.slugify(nameData.join('_'))
  const headers = [
    t('comments.fields.created_at'),
    t('comments.fields.task_status'),
    t('comments.fields.person'),
    t('comments.fields.text'),
    t('comments.fields.checklist'),
    t('comments.fields.acknowledgements'),
    t('comments.fields.revision'),
    t('comments.fields.attachments')
  ]
  const commentLines = getCurrentTaskComments().flatMap(comment => [
    [
      formatDate(comment.created_at),
      comment.task_status?.name || '',
      comment.person?.name || '',
      comment.text,
      comment.checklist
        ? comment.checklist
            .map(item => {
              const checked = item.checked ? 'x' : ' '
              const revision =
                item.revision > -1
                  ? `(${formatRevision(item.revision, currentProduction.value)} - ${formatFrame(item.frame)}) `
                  : ''
              return `[${checked}] ${revision}${item.text}`
            })
            .join('\n')
        : '',
      comment.acknowledgements
        ? comment.acknowledgements
            .map(personId => personMap.value.get(personId)?.name)
            .filter(Boolean)
            .join(',')
        : '',
      comment.previews[0]?.revision,
      comment.attachment_files
        ? comment.attachment_files
            .filter(attachment => !attachment.reply_id)
            .map(attachment => getDownloadAttachmentPath(attachment, true))
            .join('\n')
        : ''
    ],
    ...(comment.replies || []).map(reply => [
      formatDate(reply.date),
      t('main.reply'),
      reply.person?.name || '',
      reply.text,
      null,
      null,
      null,
      comment.attachment_files
        ? comment.attachment_files
            .filter(attachment => attachment.reply_id === reply.id)
            .map(attachment => getDownloadAttachmentPath(attachment, true))
            .join('\n')
        : ''
    ])
  ])
  csv.buildCsvFile(name, [headers, ...commentLines])
}

const onExtendDown = event => {
  if (!sideColumnParent.value) {
    return
  }
  lastWidthX = getClientX(event)
  lastWidth = sideColumnParent.value.offsetWidth
  addEvents(domEvents)
}

const onExtendMove = event => {
  const diff = lastWidthX - getClientX(event)
  setWidth(Math.min(Math.max(lastWidth + diff, DEFAULT_PANEL_WIDTH), 900))
  refreshPreviewPlay()
}

const onExtendUp = () => {
  removeEvents(domEvents)
  refreshPreviewPlay()
  if (sideColumnParent.value) {
    preferences.setPreference(
      'task:panel-width',
      sideColumnParent.value.offsetWidth
    )
  }
}

const domEvents = [
  ['mousemove', onExtendMove],
  ['touchmove', onExtendMove],
  ['mouseup', onExtendUp],
  ['mouseleave', onExtendUp],
  ['touchend', onExtendUp],
  ['touchcancel', onExtendUp]
]

// The pinned player starts under the head: on a part of a pixel left between
// them, the comments would show.
const updateHead = () => {
  const getHeight = element => element?.getBoundingClientRect().height ?? 0
  barHeight.value = Math.floor(getHeight(taskHeadRef.value))
  headHeight.value =
    barHeight.value +
    (isPlayerPinned.value ? Math.ceil(getHeight(previewColumnRef.value)) : 0)
}

const headObserver =
  typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateHead)

const setWidth = width => {
  if (!sideColumnParent.value) {
    return
  }
  sideColumnParent.value.style['min-width'] = `${width}px`
  isWide.value = width > 699
  isExtraWide.value = width >= 900
}

const onSetCurrentFrameAsThumbnail = isUseCurrentFrame => {
  if (previewPlayerRef.value) {
    loading.setFrameThumbnail = true
    const frame = isUseCurrentFrame ? currentFrameRaw.value + 1 : null
    return setCurrentPreviewAsEntityThumbnail(frame)
  }
}

const refreshPreviewPlay = () => {
  previewPlayerRef.value?.resize()
}

// An entity page unselects the cell of the task in its list. The task lists
// follow the store selection on their own.
const removeTaskFromSelection = task => {
  store.dispatch('removeSelectedTask', { task })
  emit('task-removed', task)
}

const onRemotePreviewUpdate = eventData => {
  const comment = taskComments.value.find(c =>
    c.previews?.some(preview => preview.id === eventData.preview_file_id)
  )
  if (comment && props.task) {
    // Zou refuses the entry of a file to a vendor off the task. The status
    // the event tells still reaches the player, through App.vue.
    if (!store.getters.canReadPreviewFiles(props.task.id)) {
      return
    }
    store
      .dispatch('refreshPreview', {
        taskId: props.task.id,
        previewId: eventData.preview_file_id
      })
      .then(preview => {
        const target = comment.previews.find(
          p => p.id === eventData.preview_file_id
        )
        if (target) {
          target.validation_status = preview.validation_status
          target.status = preview.status
        }
      })
      .catch(logRequestFailure)
  }
}

const onRemoteTaskUpdate = eventData => {
  // Wait for data to be reinitialized by App.vue to update comments.
  if (props.task && eventData.task_id === props.task.id) {
    setTimeout(() => {
      // in case the task changed during the timeout
      if (props.task && eventData.task_id === props.task.id) {
        resetComments()
      }
    }, 1000)
  }
}

const onRemoteCommentNew = eventData => {
  setTimeout(() => {
    animOn.value = true
    const comments = props.task
      ? store.getters.getTaskComments(props.task.id)
      : null
    if (
      props.task &&
      comments &&
      comments.length !== taskComments.value.length &&
      eventData.task_id === props.task.id &&
      !loading.task
    ) {
      taskComments.value = comments
      showTaskPreviews()
    }
    animOn.value = false
  }, 1000)
}

// App.vue reloads the comment when the event names its task. Older Zou
// versions leave the task out of the preview events: the panel then
// reloads the comments it shows.
const onRemoteCommentUpdate = eventData => {
  const commentId = eventData.comment_id
  if (
    eventData.task_id ||
    store.getters.isSavingCommentPreview ||
    !taskComments.value.some(({ id }) => id === commentId)
  ) {
    return
  }
  store.dispatch('loadComment', { commentId }).catch(logRequestFailure)
}

const onRemoteCommentAck = eventData => onRemoteAcknowledge(eventData, 'ack')

const onRemoteCommentUnack = eventData =>
  onRemoteAcknowledge(eventData, 'unack')

const onRemoteCommentReply = eventData => {
  if (props.task) {
    const comment = taskComments.value.find(c => c.id === eventData.comment_id)
    if (comment) {
      if (!comment.replies) comment.replies = []
      const reply = comment.replies.find(r => r.id === eventData.reply_id)
      if (!reply) {
        store
          .dispatch('refreshComment', {
            commentId: eventData.comment_id
          })
          .then(remoteComment => {
            comment.replies = remoteComment.replies
          })
          .catch(console.error)
      }
    }
  }
}

const onRemoteCommentDelete = eventData => {
  // The edit window keeps the text typed, with no way to save it here.
  if (eventData.comment_id === commentToEdit.value?.id) {
    deletedCommentId.value = eventData.comment_id
  }
  animOn.value = true
  if (props.task) {
    const comment = taskComments.value.find(c => c.id === eventData.comment_id)
    if (comment) {
      store.commit('REMOVE_TASK_COMMENT', { task: props.task, comment })
      resetComments()
      showTaskPreviews()
    } else if (props.isPreview && eventData.task_id !== props.task.id) {
      store
        .dispatch('refreshTaskEntityPreviewFiles', {
          entityId: previewsTask.value?.entity_id,
          taskId: eventData.task_id
        })
        .catch(logRequestFailure)
    }
    animOn.value = false
  }
}

const onRemoteCommentDeleteReply = eventData => {
  if (props.task) {
    const comment = taskComments.value.find(c => c.id === eventData.comment_id)
    if (comment) {
      if (!comment.replies) comment.replies = []
      store.commit('REMOVE_REPLY_FROM_COMMENT', {
        comment,
        reply: { id: eventData.reply_id }
      })
    }
  }
}

const onRemoteAnnotationUpdate = eventData => {
  const previewPlayer = previewPlayerRef.value
  if (!previewPlayer) return
  const isValid = previewPlayer.isValidPreviewModification(
    eventData.preview_file_id,
    eventData.updated_at
  )
  const { currentPreview } = previewPlayer
  if (isValid && store.getters.canReadPreviewFiles(currentPreview.task_id)) {
    store
      .dispatch('refreshPreview', {
        previewId: currentPreview.id,
        taskId: currentPreview.task_id
      })
      .then(() => {
        // Asked again: a text may be typed, or a batch sent, by now.
        const isStillValid = previewPlayer.isValidPreviewModification(
          eventData.preview_file_id,
          eventData.updated_at
        )
        if (isStillValid) {
          showTaskPreviews()
          // Wait for the refreshed previews prop to propagate to the
          // player before reloading — otherwise reloadAnnotations
          // reads the stale currentPreview and the remote drawing
          // never shows up outside a review room.
          nextTick(() => {
            previewPlayer.reloadAnnotations()
            previewPlayer.loadAnnotation()
          })
        }
      })
      .catch(logRequestFailure)
  }
}

const socketEvents = [
  ['preview-file:add-file', onPreviewAdded],
  ['preview-file:update', onRemotePreviewUpdate],
  ['preview-file:annotation-update', onRemoteAnnotationUpdate],
  ['task:update', onRemoteTaskUpdate],
  ['comment:new', onRemoteCommentNew],
  ['comment:update', onRemoteCommentUpdate],
  ['comment:acknowledge', onRemoteCommentAck],
  ['comment:unacknowledge', onRemoteCommentUnack],
  ['comment:reply', onRemoteCommentReply],
  ['comment:delete', onRemoteCommentDelete],
  ['comment:delete-reply', onRemoteCommentDeleteReply]
]

// Watchers
// --------------------------------------------------------------------------
watch(() => props.task, openTask)

watch(
  () => props.silent,
  () => {
    if (!props.silent) {
      loadTaskData()
    }
  },
  { immediate: true }
)

watch(
  () => props.currentFrame,
  () => {
    currentFrameRaw.value = props.currentFrame
  }
)

watch(isPlayerPinned, updateHead, { flush: 'post' })

// The head comes and goes with the task.
watch(
  taskHeadRef,
  head => {
    headObserver?.disconnect()
    if (head) {
      headObserver?.observe(head)
      if (previewColumnRef.value) headObserver?.observe(previewColumnRef.value)
    }
  },
  { flush: 'post', immediate: true }
)

// Lifecycle
// --------------------------------------------------------------------------
onMounted(() => {
  if (sideColumnParent.value) {
    const panelWidth = preferences.getIntPreference(
      'task:panel-width',
      DEFAULT_PANEL_WIDTH
    )
    setWidth(panelWidth)
    refreshPreviewPlay()
  }
  socketEvents.forEach(([event, handler]) => socket.on(event, handler))
})

onBeforeUnmount(() => {
  headObserver?.disconnect()
  removeEvents(domEvents)
  socketEvents.forEach(([event, handler]) => socket.off(event, handler))
})

defineExpose({
  focusCommentTextarea,
  openTask
})
</script>

<style lang="scss" scoped>
.dark {
  .add-comment,
  .status-closed {
    background: var(--background-alt);
    border-color: $dark-grey;
    box-shadow: var(--shadow-md);
  }

  .extend-bar {
    background: var(--background-alt);
  }

  .task-info {
    color: white;
  }
}

.side {
  background: var(--background-page);
  flex: 1;
  min-height: 100%;
  overflow: auto;
}

.add-comment {
  padding: var(--space-2);
  margin-bottom: var(--space-2);
  box-shadow: var(--shadow-md);
}

// The gutter of the panel, as the one of the action bar above it
.multi-selection-info,
.selected-entities {
  padding: var(--space-3);
}

// The head takes the background of the panel, which depends on the page: the
// comments and the player scroll under it.
.task-content,
.task-head,
.preview-column {
  background: inherit;
}

.task-head {
  padding-top: var(--space-3);
}

// A phone has no room for it.
@media screen and (min-width: 769px) {
  .is-head-pinned {
    scroll-padding-top: var(--task-head-height);

    // over the player, itself over the menu of a comment, at 100
    .task-head {
      position: sticky;
      top: 0;
      z-index: 102;
    }

    .preview-column.is-pinned {
      position: sticky;
      top: var(--task-bar-height);
      z-index: 101;
    }
  }
}

// Under .revision-bar, to outweigh the display of .navigation-button.
@media screen and (max-width: 768px) {
  .revision-bar .pin-preview {
    display: none;
  }
}

.panel-header,
.assignees,
.preview-column {
  padding: 0 var(--space-3);
}

.task-columns {
  display: flex;
  flex-direction: column;
  padding: var(--space-4) var(--space-3) var(--space-3);
}

.header-title {
  margin-bottom: var(--space-2);

  .title {
    color: var(--text-strong);
    font-weight: 600;
    // The height of the task type, centered on the first line of a long name
    line-height: 26px;
    margin: 0;
  }

  .title-line {
    align-items: flex-start;
    gap: var(--space-3);
    margin-top: var(--space-1);

    // The link of the task type
    > a {
      display: flex;
    }
  }
}

.entity-parents {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  min-width: 0;
}

.assignee-avatars {
  align-items: center;
  display: flex;
  flex-shrink: 0;

  // The avatars overlap, each one cut out of the previous one
  .avatar {
    box-shadow: 0 0 0 2px var(--background-page);

    + .avatar {
      margin-left: calc(var(--space-2) * -1);
    }
  }
}

.more-assignees {
  color: var(--text-alt);
  font-size: var(--font-size-xs);
  margin-left: var(--space-1);
}

.title {
  color: var(--text-alt);
  flex: 1;
  font-size: var(--font-size-xl);
  font-weight: 500;
  line-height: 1.5em;
  margin: 0;
  margin-top: 3px;
}

.title a {
  color: inherit;
}

.status-closed {
  background: var(--background-block);
  padding: var(--space-4);
  border-radius: var(--radius-sm);
  box-shadow: var(--shadow-md);
}

.status-closed {
  margin-bottom: var(--space-2);
}

.comments {
  padding-bottom: var(--space-4);
}

.preview {
  position: relative;
}

.revision-bar {
  gap: var(--space-2);
  padding: 0 var(--space-3) var(--space-2);
}

.no-preview {
  color: var(--text-alt);
}

.pin-preview {
  flex-shrink: 0;
}

.task-navigation {
  display: flex;
  flex-shrink: 0;
  // without parents before it, the first icon starts at the gutter
  margin-left: calc(var(--space-1) * -1);

  .entity-parents + & {
    margin-left: var(--space-1);
  }

  &.at-end {
    margin-left: auto;
    // the last icon, not its box, stops at the gutter
    margin-right: calc(var(--space-1) * -1);
  }
}

.navigation-button {
  align-items: center;
  background: none;
  border: 0;
  border-radius: var(--radius-md);
  color: var(--text-alt);
  cursor: pointer;
  display: flex;
  height: 28px;
  justify-content: center;
  padding: 0;
  transition:
    background-color var(--duration-fast) ease,
    color var(--duration-fast) ease;
  width: 24px;

  &:hover {
    background: var(--background-hover);
    color: var(--text);
  }

  @media (pointer: coarse) {
    height: 32px;
    width: 32px;
  }
}

.selection-title {
  align-items: center;
  color: var(--text-strong);
  display: flex;
  font-size: var(--font-size-xl);
  font-weight: 600;
  gap: var(--space-2);
  line-height: 28px;
  margin: 0 0 var(--space-3);
}

.selection-count {
  background: var(--background-selectable);
  border-radius: var(--radius-pill);
  font-size: var(--font-size-xs);
  line-height: 20px;
  min-width: 20px;
  padding: 0 var(--space-2);
  text-align: center;
}

// A card, as a comment.
.selected-tasks {
  background: var(--background-block);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-sm);
  padding: var(--space-1);
}

.selected-task-line {
  align-items: center;
  border-radius: var(--radius-md);
  display: flex;
  gap: var(--space-2);
  min-height: 36px;
  padding: 0 var(--space-1) 0 var(--space-2);
  transition: background-color var(--duration-fast) ease;

  &:hover {
    background: var(--background-hover);
  }
}

// First, so that the names line up whatever the width of the task types.
.selected-task-name {
  color: var(--text-strong);
  flex: 1;
  font-weight: 500;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.selected-task-type {
  flex-shrink: 0;
}

.selected-cells {
  color: var(--text-alt);
  font-size: var(--font-size-sm);
  margin: var(--space-3) 0 0;
}

.entity-line {
  color: var(--text-alt);
  font-weight: 600;
  margin-bottom: var(--space-2);
}

.side-wrapper {
  display: flex;
  align-items: stretch;
  min-height: 100%;
}

.extend-bar {
  width: 3px;
  margin-left: 3px;
  background: #ccc;
  cursor: ew-resize;
}

@media screen and (max-width: 768px) {
  .extend-bar {
    display: none;
  }
}

.empty {
  padding-top: var(--space-4);
}

.empty-section {
  display: flex;
  flex-direction: column;
  padding: 0 var(--space-3) var(--space-3);
  position: relative;
}

.no-selection-separator {
  background-color: var(--border-alt);
  margin: var(--space-4) var(--space-3);
}
</style>
