<template>
  <panel-layout
    ref="page"
    class="task-page xyz-in"
    xyz="fade"
    :side="!loadError"
    side-drawer
    :side-focused="isCommentsShown"
  >
    <template #tabs>
      <div class="page-header">
        <div class="flexrow header-title" v-if="loadError">
          <h1 class="title flexrow-item">{{ loadTitle }}</h1>
        </div>
        <div class="flexrow header-title" v-else-if="task">
          <router-link
            class="flexrow-item has-text-centered back-link"
            :title="$t('main.back')"
            :to="taskEntitiesPath"
          >
            <corner-left-up-icon />
          </router-link>

          <div class="flexrow-item flexrow task-type">
            <router-link
              class="flexrow-item mt05 header-nav"
              :title="$t('tasks.previous')"
              :to="previousEntityTaskPath"
              v-if="previousEntityTaskPath"
            >
              <chevron-left-icon />
            </router-link>

            <router-link
              class="flexrow-item mt05 header-nav"
              :title="$t('tasks.next')"
              :to="nextEntityTaskPath"
              v-if="nextEntityTaskPath"
            >
              <chevron-right-icon />
            </router-link>
            <task-type-name
              class="flexrow-item"
              :task-type="taskType"
              :production-id="currentProduction?.id"
              v-if="taskType"
            />
          </div>

          <span class="flexrow-item ml2 header-thumbnail">
            <entity-thumbnail
              class="entity-thumbnail"
              :entity="currentEntity"
              :empty-width="80"
              :empty-height="48"
              :width="80"
              with-link
            />
          </span>

          <h1 class="title flexrow-item">
            <router-link
              :to="taskEntityPath"
              v-if="!isCurrentUserClient && taskEntityPath"
            >
              {{ title }}
            </router-link>
            <template v-else>
              {{ title }}
            </template>
          </h1>

          <div class="flexrow-item flexrow task-status">
            <span class="flexrow-item status-label">
              {{ $t('tasks.current_status') }}
            </span>
            <validation-tag
              class="is-medium flexrow-item"
              :task="task"
              is-static
            />
            <span
              class="flexrow-item status-label"
              v-if="assignees.length > 0 && !isCurrentUserClient"
            >
              {{ $t('tasks.fields.assignees') }}:
            </span>
            <template v-if="!isCurrentUserClient">
              <span
                class="flexrow-item avatar-wrapper"
                :key="person.id"
                v-for="person in assignees"
              >
                <people-avatar
                  class="flexrow-item"
                  :person="person"
                  :size="28"
                />
              </span>
            </template>
            <subscribe-button
              class="flexrow-item action-button"
              :subscribed="task.is_subscribed"
              @click="toggleSubscribe"
              v-if="!isAssigned"
            />

            <router-link
              class="flexrow-item header-nav"
              :title="$t('main.previous_entity')"
              :to="previousTaskPath"
              v-if="previousTaskPath"
            >
              <chevron-up-icon />
            </router-link>

            <router-link
              class="flexrow-item header-nav"
              :title="$t('main.next_entity')"
              :to="nextTaskPath"
              v-if="nextTaskPath"
            >
              <chevron-down-icon />
            </router-link>
          </div>
        </div>
      </div>
    </template>

    <template #list>
      <route-section-tabs
        class="section-tabs"
        :active-tab="currentSection"
        :route="route"
        :tabs="taskTabs"
        v-if="!loadError && !isCurrentUserClient"
      />
      <div
        class="preview-column"
        v-show="currentSection === 'preview'"
        v-if="!loadError"
      >
        <div class="preview-column-content">
          <div class="flexrow preview-header">
            <div class="flexrow-item" v-if="isPreviews">
              <combobox-styled
                class="preview-combo flexrow-item"
                :aria-label="$t('entities.preview_files.revision')"
                :options="previewOptions"
                is-preview
                :model-value="currentPreviewId"
                @update:model-value="onRevisionPicked"
              />
            </div>
            <div v-else>
              <em>
                {{ $t('tasks.no_preview') }}
              </em>
            </div>

            <div
              class="set-main-preview flexrow-item flexrow pull-right"
              v-if="currentPreview"
            >
              <button
                class="button flexrow-item playlist-button"
                @click="showHookupPlaylistModal"
                v-if="isHookupButtonVisible"
              >
                <kitsu-icon
                  name="playlists"
                  :title="$t('tasks.hookup_playlist')"
                />
              </button>
              <button
                class="button flexrow-item set-preview-button"
                :class="{
                  'is-loading': loading.setPreview
                }"
                @click="setPreview"
                v-if="isCurrentUserManager"
              >
                <image-icon class="icon" />
                <span class="text">
                  {{ $t('tasks.set_preview') }}
                </span>
              </button>
              <label
                class="flexrow-item pointer use-current-frame"
                v-if="isMovie && isCurrentUserManager"
              >
                <input type="checkbox" v-model="isUseCurrentFrame" />
                {{ $t('tasks.use_current_frame') }}
              </label>
              <span class="error flexrow-item" v-if="errors.setPreview">
                {{ $t('tasks.set_preview_error') }}
              </span>
            </div>
            <button-simple
              class="comments-button"
              icon="comment"
              :title="$t('comments.title')"
              @click="isCommentsShown = true"
            />
            <view-playlist-modal
              active
              sort
              :task-ids="hookupPlaylistTaskIds"
              @cancel="hideHookupPlaylistModal"
              v-if="modals.hookupPlaylist"
            />
          </div>

          <div class="preview-area">
            <div v-if="isPreviews">
              <preview-player
                ref="preview-player"
                :can-comment="isCommentingAllowed"
                :entity-preview-files="taskEntityPreviews"
                :extra-wide="!isPhoneWidth"
                :fps="currentFps"
                :is-client="isCurrentUserClient"
                :last-preview-files="taskPreviews || []"
                :light="isPhoneWidth"
                :link="currentPreviewComment?.links?.[0]"
                :previews="currentPreview.previews"
                :read-only="isPreviewPlayerReadOnly"
                :task="task"
                :task-type-map="taskTypeMap"
                @add-extra-preview="onAddExtraPreviewClicked"
                @annotation-changed="onAnnotationChanged"
                @change-current-preview="changeCurrentPreview"
                @remove-extra-preview="onRemoveExtraPreviewClicked"
                @previews-order-changed="onPreviewsOrderChanged"
                @frame-updated="onFrameUpdated"
                v-if="currentPreview"
              />
            </div>
          </div>
        </div>
      </div>
      <div
        class="info-block"
        v-show="currentSection === 'metadata'"
        v-if="!loadError && !isCurrentUserClient"
      >
        <div class="table-body">
          <table class="datatable no-header" v-if="task">
            <tbody class="table-body">
              <tr class="datatable-row">
                <td class="field-label">
                  {{ $t('tasks.fields.estimation') }}
                </td>
                <td>{{ formatDuration(task.estimation) }}</td>
              </tr>
              <tr class="datatable-row">
                <td class="field-label">
                  {{ $t('tasks.fields.duration') }}
                </td>
                <td>{{ formatDuration(task.duration) }}</td>
              </tr>
              <tr class="datatable-row">
                <td class="field-label">
                  {{ $t('tasks.fields.retake_count') }}
                </td>
                <td>{{ task.retake_count }}</td>
              </tr>
              <tr class="datatable-row">
                <td class="field-label">
                  {{ $t('tasks.fields.start_date') }}
                </td>
                <td>{{ formatDisplayDate(task.start_date) }}</td>
              </tr>
              <tr class="datatable-row">
                <td class="field-label">
                  {{ $t('tasks.fields.due_date') }}
                </td>
                <td>{{ formatDisplayDate(task.due_date) }}</td>
              </tr>
              <tr class="datatable-row">
                <td class="field-label">
                  {{ $t('tasks.fields.end_date') }}
                </td>
                <td>{{ formatDisplayDate(task.end_date) }}</td>
              </tr>
              <tr class="datatable-row">
                <td class="field-label">
                  {{ $t('tasks.fields.done_date') }}
                </td>
                <td>{{ formatDisplayDate(task.done_date) }}</td>
              </tr>
              <tr
                class="datatable-row"
                :key="descriptor.id"
                v-for="descriptor in taskMetadata"
              >
                <td class="field-label">{{ descriptor.name }}</td>
                <td
                  :class="{
                    'pre-wrap': descriptor.data_type === 'textarea'
                  }"
                >
                  <a
                    :href="linkForDescriptor(descriptor)"
                    target="_blank"
                    rel="noopener noreferrer"
                    v-if="
                      descriptor.data_type === 'url' &&
                      linkForDescriptor(descriptor)
                    "
                  >
                    {{ getOwnValue(task.data, descriptor.field_name) }}
                  </a>
                  <span
                    class="flexrow"
                    v-else-if="
                      descriptor.data_type === 'person' &&
                      personForDescriptor(descriptor)
                    "
                  >
                    <people-avatar
                      class="flexrow-item"
                      :person="personForDescriptor(descriptor)"
                      :size="22"
                      :is-link="false"
                    />
                    <span class="flexrow-item">
                      {{ personForDescriptor(descriptor).name }}
                    </span>
                  </span>
                  <template v-else>
                    {{ getTaskMetadataValue(descriptor) }}
                  </template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <entity-load-error
        class="block load-error"
        :error="loadError"
        @reload="loadPage()"
        v-if="loadError"
      />
    </template>

    <template #side>
      <side-panel-close @click="isCommentsShown = false" />
      <div class="comments-column">
        <div v-if="task">
          <div>
            <add-comment
              ref="add-comment"
              :frame="currentFrame"
              :is-error="errors.addComment"
              :is-max-retakes-error="errors.addCommentMaxRetakes"
              :unreadable-picture-name="errors.addCommentUnreadablePicture"
              :is-loading="loading.addComment"
              :is-movie="isMovie"
              :is-picture="isPicture"
              :is-status-locked="isMentionedOnly"
              :team="currentTeam"
              :task-types="currentTaskTypes"
              :task="task"
              :task-status="taskStatusForCurrentUser"
              :preview-forms="previewForms"
              :fps="currentFps"
              :revision="currentRevision"
              @add-comment="postComment"
              @add-preview="onAddPreviewClicked"
              @file-drop="selectFile"
              @clear-files="clearPreviewFiles"
              @annotation-snapshots-requested="extractAnnotationSnapshots"
              @annotation-snapshots-with-label-requested="
                extractAnnotationSnapshots(true)
              "
              @remove-preview="onPreviewFormRemoved"
              v-if="canPostComment"
            />
            <div class="status-closed" v-else-if="isStatusClosedToMention">
              <em>{{ $t('comments.mention_status_closed') }}</em>
            </div>
            <div
              class="comments"
              v-if="taskComments && taskComments.length > 0"
            >
              <XyzTransitionGroup
                appear
                v-xyz="{ fade: false, up: false, 'flip-up': false }"
              >
                <comment
                  :key="comment.renderKey || comment.id"
                  :comment="comment"
                  :fps="currentFps"
                  :frame="currentFrame"
                  :is-action-error="comment.id === failedActionCommentId"
                  :is-change="isStatusChange(index)"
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
                  :is-movie="isMovie"
                  :is-pinnable="isDepartmentSupervisor || isCurrentUserManager"
                  :is-replyable="canReplyTo(comment)"
                  :revision="currentRevision"
                  :task="task"
                  :team="currentTeam"
                  :task-types="currentTaskTypes"
                  @ack-comment="onAckComment"
                  @duplicate-comment="onDuplicateComment"
                  @pin-comment="onPinComment"
                  @edit-comment="onEditComment"
                  @delete-comment="onDeleteComment"
                  @toggle-for-client="onToggleForClient"
                  @checklist-updated="saveComment"
                  @time-code-clicked="timeCodeClicked"
                  v-for="(comment, index) in taskComments"
                />
              </XyzTransitionGroup>
            </div>
            <div class="no-comment" v-else>
              <em>
                {{ $t('tasks.no_comment') }}
              </em>
            </div>
          </div>
        </div>

        <lines-loading-skeleton
          lead="avatar"
          :lines="3"
          :rows="4"
          is-card
          v-if="isTaskLoading"
        />
      </div>
    </template>

    <add-preview-modal
      ref="add-preview-modal"
      :active="modals.addPreview"
      :is-loading="loading.addPreview"
      :is-error="errors.addPreview"
      :is-multiple="!isSinglePreviewPerRevision"
      :fps="currentFps"
      :expected-frames="entityFrames"
      :title="previewModalTitle"
      @cancel="closeAddPreviewModal"
      @confirm="confirmAddPreviewModal"
    />

    <!-- The browser shows a player in full screen alone: the modals of its
         "+" and trash buttons go into it. -->
    <teleport :to="fullScreenPlayer" :disabled="!fullScreenPlayer">
      <add-preview-modal
        ref="add-extra-preview-modal"
        :active="modals.addExtraPreview"
        :is-loading="loading.addExtraPreview"
        :is-error="errors.addExtraPreview"
        message=""
        :unreadable-picture-name="errors.addExtraPreviewUnreadablePicture"
        :upload-progress="uploadProgress"
        :title="previewModalTitle"
        @cancel="hideExtraPreviewModal"
        @confirm="createExtraPreview"
      />

      <delete-modal
        :active="modals.deleteExtraPreview"
        :is-loading="loading.deleteExtraPreview"
        :is-error="errors.deleteExtraPreview"
        :text="$t('tasks.delete_preview')"
        :error-text="$t('tasks.delete_preview_error')"
        @cancel="hideRemoveExtraPreviewModal"
        @confirm="confirmDeleteTaskPreview"
      />
    </teleport>

    <edit-comment-modal
      :active="modals.editComment"
      :frame="currentFrame"
      :is-loading="loading.editComment"
      :is-deleted="isCommentToEditDeleted"
      :is-error="errors.editComment"
      :is-movie="isMovie"
      :comment-to-edit="commentToEdit"
      :team="currentTeam"
      :task-types="currentTaskTypes"
      :fps="currentFps"
      :revision="currentRevision"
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
  </panel-layout>
</template>

<script setup>
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CornerLeftUpIcon,
  ImageIcon
} from '@lucide/vue'
import { useHead } from '@unhead/vue'
import {
  computed,
  defineAsyncComponent,
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  onMounted,
  provide,
  reactive,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'

import { isListOfPageLoaded } from '@/composables/entity'
import { useFullScreenTarget } from '@/composables/fullScreen'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { isCommentReplyable } from '@/lib/comments'
import { getMetadataDisplayValue } from '@/lib/descriptors'
import drafts from '@/lib/drafts'
import {
  isMissingEntity,
  isNotFound,
  isRequestFailure,
  isUnreadablePicture,
  logRequestFailure
} from '@/lib/errors'
import func from '@/lib/func'
import { getOwnValue } from '@/lib/models'
import { getTaskEntityPath, getTaskEntitiesPath } from '@/lib/path'
import { formatRevision } from '@/lib/preview'
import {
  filterTaskStatusesForTask,
  getTaskTypePriorityOfProd,
  getTaskTypeWithUrl
} from '@/lib/productions'
import { safeUrl } from '@/lib/render'
import { sortPeople } from '@/lib/sorting'
import {
  formatDisplayDate as formatDisplayDateLib,
  formatDuration as formatDurationLib
} from '@/lib/time'
import { DEFAULT_FPS } from '@/lib/video'

import assetsStore from '@/store/modules/assets'
import editsStore from '@/store/modules/edits'
import episodesStore from '@/store/modules/episodes'
import sequencesStore from '@/store/modules/sequences'
import shotsStore from '@/store/modules/shots'

import PanelLayout from '@/components/layouts/PanelLayout.vue'
import AddPreviewModal from '@/components/modals/AddPreviewModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditCommentModal from '@/components/modals/EditCommentModal.vue'
import EntityLoadError from '@/components/pages/entities/EntityLoadError.vue'
import PreviewPlayer from '@/components/players/players/PreviewPlayer.vue'
import AddComment from '@/components/widgets/AddComment.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'
import Comment from '@/components/widgets/Comment.vue'
import EntityThumbnail from '@/components/widgets/EntityThumbnail.vue'
import KitsuIcon from '@/components/widgets/KitsuIcon.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'
import SubscribeButton from '@/components/widgets/SubscribeButton.vue'
import TaskTypeName from '@/components/widgets/TaskTypeName.vue'
import ValidationTag from '@/components/widgets/ValidationTag.vue'

const ViewPlaylistModal = defineAsyncComponent(
  () => import('@/components/modals/ViewPlaylistModal.vue')
)

defineOptions({
  name: 'task'
})

// Composables
// --------------------------------------------------------------------------
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const store = useStore()
const { isPhoneWidth } = usePhoneLayout()
const instance = getCurrentInstance()
const socket = instance.appContext.config.globalProperties.$socket

// State
// --------------------------------------------------------------------------
const task = ref(null)
const taskComments = ref([])
const taskPreviews = ref([])
// The previews stay those of the task left until the comments of the next
// one come.
const previewsEntityId = ref(null)
const commentToEdit = ref(null)
// The comment of the edit window deleted, or moved to another task, since
// the window opened.
const deletedCommentId = ref(null)
const failedActionCommentId = ref(null)
// The revision of the URL shows from the first render, not after the latest.
const selectedPreviewId = ref(route.params.preview_id || null)
const previewForms = ref([])
const currentFrame = ref(0)
// once asked, a phone shows the comments in place of the page and a tablet
// in a drawer over it
const isCommentsShown = ref(false)
const isUseCurrentFrame = ref(false)
const hookupPlaylistTaskIds = ref([])
// The file the trash of the player removes and the revision its "+" adds a
// file to, each with the task of the revision shown at the click.
const removedFile = ref(null)
const extraFileRevision = ref(null)

const isTaskLoading = ref(true)
// Why the task of the URL is not shown: 'missing' or 'failed'.
const loadError = ref(null)
// Loads of the page: only the last one shows its result.
let loadCount = 0
// The task the last load was for: a route to another task loads it.
let pageTaskId = null
// The task of the last load that ended well: reading it again is a refresh.
let shownTaskId = null
// The address it loaded under: its URL may change later, with no load.
let shownTaskRoute = null
// The list the arrows walk loads once, with the first task shown, and
// again after a failure.
let isEntityListLoaded = false
// The list a read of the task loaded along with it, once that read showed
// the task: a cold link.
let listReadWithTask = null
// The saves of strokes the page sends again, their player gone.
const annotationRetries = new Set()
let isPageClosed = false

const modals = ref({
  addPreview: false,
  addExtraPreview: false,
  deleteExtraPreview: false,
  deleteComment: false,
  editComment: false,
  hookupPlaylist: false
})

const loading = ref({
  addComment: false,
  addPreview: false,
  addExtraPreview: false,
  setPreview: false,
  deleteComment: false,
  editComment: false
})

// The unreadable picture errors hold the name of the file Zou could not read.
const errors = ref({
  addComment: false,
  addCommentMaxRetakes: false,
  addCommentUnreadablePicture: '',
  addPreview: false,
  addExtraPreview: false,
  addExtraPreviewUnreadablePicture: '',
  setPreview: false,
  deleteComment: false,
  editComment: false
})

// AddComment injects 'draftComment' to keep an unsent comment across
// remounts; Edit.vue mirrors the same provision.
const draftComment = reactive({})
provide('draftComment', draftComment)

const pageRef = useTemplateRef('page')
const previewPlayerRef = useTemplateRef('preview-player')
const fullScreenPlayer = useFullScreenTarget(() => previewPlayerRef.value?.$el)
const addCommentRef = useTemplateRef('add-comment')
const addPreviewModalRef = useTemplateRef('add-preview-modal')
const addExtraPreviewModalRef = useTemplateRef('add-extra-preview-modal')

// Computed (Vuex getters)
// --------------------------------------------------------------------------
const currentEpisode = computed(() => store.getters.currentEpisode)
const currentProduction = computed(() => store.getters.currentProduction)
const getTaskComments = computed(() => store.getters.getTaskComments)
const getTaskPreviews = computed(() => store.getters.getTaskPreviews)
const isCurrentUserArtist = computed(() => store.getters.isCurrentUserArtist)
const isCurrentUserClient = computed(() => store.getters.isCurrentUserClient)
const isCurrentUserVendor = computed(() => store.getters.isCurrentUserVendor)
const isTVShow = computed(() => store.getters.isTVShow)
const personMap = computed(() => store.getters.personMap)
const productionMap = computed(() => store.getters.productionMap)
const shotMap = computed(() => store.getters.shotMap)
// The previews shown, not the task, name the shot or asset to compare with.
const taskEntityPreviews = computed(() =>
  store.getters.getTaskEntityPreviews(previewsEntityId.value)
)
const taskStatusForCurrentUser = computed(() =>
  filterTaskStatusesForTask(
    store.getters.taskStatusForCurrentUser,
    productionMap.value.get(task.value?.project_id),
    task.value
  )
)
const taskMap = computed(() => store.getters.taskMap)
const taskMetadataDescriptors = computed(
  () => store.getters.taskMetadataDescriptors
)
const taskTypeMap = computed(() => store.getters.taskTypeMap)
const uploadProgress = computed(() => store.getters.uploadProgress)
const user = computed(() => store.getters.user)
const organisation = computed(() => store.getters.organisation)
const isCurrentUserManager = computed(
  () => store.getters.isCurrentUserProductionManager
)
const isCurrentUserSupervisor = computed(
  () => store.getters.isCurrentUserProductionSupervisor
)

// Computed (entity lists)
// --------------------------------------------------------------------------
const currentType = computed(() => {
  const genericNames = ['Shot', 'Episode', 'Sequence', 'Edit']
  if (genericNames.includes(task.value?.entity_type_name)) {
    return task.value.entity_type_name
  }
  return 'Asset'
})

// The legacy component reached these through `this[`${type}List`]`; an
// explicit map keeps the dynamic lookup without relying on the instance proxy.
const entityListsByType = {
  Asset: () => assetsStore.cache.assets,
  Edit: () => editsStore.cache.edits,
  Episode: () => episodesStore.cache.episodes,
  Sequence: () => sequencesStore.cache.sequences,
  Shot: () => shotsStore.cache.shots
}

// The plain load of the sequences and of the episodes brings no task: the
// chevrons walk the tasks.
const LIST_LOADS = {
  Episode: 'loadEpisodesWithTasks',
  Sequence: 'loadSequencesWithTasks'
}

// The page loads the list of its episode once the task shows, and a list load
// replaces the cached array out of sight of Vue: the chevrons walk the list
// once that load is over. Other pages load the sequences and the episodes
// without the tasks the chevrons read: such a list has nothing to walk.
const entityList = computed(() => {
  const type = currentType.value
  const isLoaded =
    type === 'Episode'
      ? store.getters.isEpisodeListLoadedWithTasks
      : isListOfPageLoaded(store.getters, type)
  return isLoaded ? entityListsByType[type]() : []
})

// Computed (task)
// --------------------------------------------------------------------------
// The title of the page while it shows no task.
const loadTitle = computed(() => {
  if (loadError.value === 'missing') return t('not_found.title')
  if (loadError.value === 'failed') return t('main.loading_error')
  return t('main.loading')
})

const taskMetadata = computed(() => {
  if (!task.value) return []
  return taskMetadataDescriptors.value.filter(
    descriptor => descriptor.task_type_id === task.value.task_type_id
  )
})

const currentEntity = computed(() => task.value && task.value.entity)

// A client reads no metadata.
const currentSection = computed(() =>
  route.query.section === 'metadata' && !isCurrentUserClient.value
    ? 'metadata'
    : 'preview'
)

const taskTabs = computed(() => [
  { label: t('main.label.preview'), name: 'preview' },
  { label: t('main.label.metadata'), name: 'metadata' }
])

const taskType = computed(() => taskTypeMap.value.get(task.value?.task_type_id))

const previewModalTitle = computed(() =>
  task.value ? `${task.value.entity_name} / ${taskType.value?.name || ''}` : ''
)

// Zou refuses a second file in a revision when the production allows one.
const isSinglePreviewPerRevision = computed(
  () =>
    !!productionMap.value.get(task.value?.project_id)
      ?.is_single_preview_per_revision
)

// Ported from taskMixin: an entity can override the production fps via
// data.fps; use it so the player builds its frame model on the rate the video
// was actually rendered at (otherwise frames get duplicated/dropped). The
// entity may be a Shot, Edit, Sequence, Episode or Asset, each in its own
// store map, and task.entity is only { id } here.
const getTaskEntity = currentTask => {
  const getterByType = {
    Shot: 'shotMap',
    Episode: 'episodeMap',
    Sequence: 'sequenceMap',
    Edit: 'editMap',
    Asset: 'assetMap'
  }
  const getterName = getterByType[currentTask?.entity_type_name]
  if (!getterName || !currentTask?.entity?.id) return null
  return store.getters[getterName]?.get(currentTask.entity.id) || null
}

const currentFps = computed(() => {
  if (!task.value) return DEFAULT_FPS
  const entityFps = parseFloat(getTaskEntity(task.value)?.data?.fps)
  if (entityFps) return entityFps
  return (
    parseFloat(productionMap.value.get(task.value.project_id)?.fps) ||
    DEFAULT_FPS
  )
})

const entityFrames = computed(() => {
  if (!task.value || !task.value.entity) return 0
  const shot = shotMap.value.get(task.value.entity.id)
  if (!shot || !shot.nb_frames) return 0
  return shot.nb_frames
})

const isPreviews = computed(
  () => taskPreviews.value && taskPreviews.value.length > 0
)

const previewOptions = computed(() =>
  [...taskPreviews.value]
    .sort((a, b) => b.revision - a.revision)
    .map(preview => ({
      label: formatRevision(preview.revision, currentProduction.value),
      value: preview.id
    }))
)

// selectedPreviewId and route.params.preview_id are kept in sync both ways,
// so read the selection from one source only. An id that survives in the url
// after its preview is gone would otherwise blank the player out.
const currentPreview = computed(() => {
  if (!isPreviews.value) return null
  const previewId = selectedPreviewId.value
  if (!previewId) return taskPreviews.value[0]
  return (
    taskPreviews.value.find(item => item.id === previewId) ??
    taskPreviews.value[0]
  )
})

const currentPreviewId = computed(() =>
  currentPreview.value ? currentPreview.value.id : ''
)

const currentPreviewComment = computed(() =>
  taskComments.value.find(comment =>
    comment.previews?.some(
      preview => preview.revision === currentRevision.value
    )
  )
)

const currentRevision = computed(() => currentPreview.value?.revision || 0)

const extension = computed(() =>
  currentPreview.value ? currentPreview.value.extension : ''
)

const isMovie = computed(() => extension.value === 'mp4')

const isPicture = computed(() => ['png', 'gif'].includes(extension.value))

// The page keeps the previews of the previous task until the comments of
// the next one load: the right to annotate them is the one of their task.
const previewTask = computed(() => {
  const previewTaskId = currentPreview.value?.task_id
  if (!previewTaskId || previewTaskId === task.value?.id) return task.value
  return taskMap.value.get(previewTaskId)
})

const isPreviewPlayerReadOnly = computed(() => {
  if (task.value && previewTask.value) {
    if (isCurrentUserManager.value || isCurrentUserClient.value) {
      return false
    } else if (isCurrentUserSupervisor.value) {
      if (user.value.departments.length === 0) {
        return false
      }
      const previewTaskType = taskTypeMap.value.get(
        previewTask.value.task_type_id
      )
      return !user.value.departments.includes(previewTaskType?.department_id)
    }
  }
  return true
})

const isCommentToEditDeleted = computed(
  () =>
    deletedCommentId.value !== null &&
    commentToEdit.value?.id === deletedCommentId.value
)

// Computed (navigation)
// --------------------------------------------------------------------------
const taskEntityPath = computed(() => {
  if (!task.value) return { name: 'open-productions' }
  const episodeId = currentEpisode.value
    ? currentEpisode.value.id
    : route.params.episode_id
  return getTaskEntityPath(task.value, episodeId)
})

const taskEntitiesPath = computed(() => {
  if (!task.value) return { name: 'open-productions' }
  const episodeId = currentEpisode.value
    ? currentEpisode.value.id
    : route.params.episode_id
  return getTaskEntitiesPath(task.value, episodeId)
})

const sortedEntityTasks = entity => {
  const tasks = [...(entity.tasks || [])]
  return tasks.sort((a, b) => {
    const taskA = taskMap.value.get(a)
    const taskB = taskMap.value.get(b)
    const taskTypeA = taskTypeMap.value.get(taskA?.task_type_id)
    const taskTypeB = taskTypeMap.value.get(taskB?.task_type_id)
    return (
      getTaskTypePriorityOfProd(taskTypeA, currentProduction.value) -
      getTaskTypePriorityOfProd(taskTypeB, currentProduction.value)
    )
  })
}

/*
 * Get the path to the previous task in the current entity.
 */
const previousEntityTaskPath = computed(() => {
  if (!task.value) return null
  const entity = entityList.value.find(item => item.id === task.value.entity_id)
  if (!entity) return null
  const tasks = sortedEntityTasks(entity)
  const tasksLength = tasks.length
  const taskIndex = tasks.findIndex(taskId => taskId === task.value.id)
  const previousTaskIndex = taskIndex - 1
  const previousTaskId =
    previousTaskIndex < 0 ? tasks[tasksLength - 1] : tasks[previousTaskIndex]
  return previousTaskId ? taskPath({ id: previousTaskId }) : null
})

/*
 * Get the path to the next task in the current entity.
 */
const nextEntityTaskPath = computed(() => {
  if (!task.value) return null
  const entity = entityList.value.find(item => item.id === task.value.entity_id)
  if (!entity) return null
  const tasks = sortedEntityTasks(entity)
  const tasksLength = tasks.length
  const taskIndex = tasks.findIndex(taskId => taskId === task.value.id)
  const nextTaskIndex = taskIndex + 1
  const nextTaskId =
    nextTaskIndex >= tasksLength ? tasks[0] : tasks[nextTaskIndex]
  return nextTaskId ? taskPath({ id: nextTaskId }) : null
})

const getPreviousEntityIndex = index => {
  const result = index - 1
  return result < 0 ? entityList.value.length - 1 : result
}

const getNextEntityIndex = index => {
  const result = index + 1
  return result >= entityList.value.length ? 0 : result
}

const getEntityIndex = entityId =>
  entityList.value.findIndex(entity => entity.id === entityId)

const getTaskIdFromEntity = index => {
  const taskTypeId = task.value.task_type_id
  const entity = entityList.value[index]
  if (!entity?.tasks) return null
  return entity.tasks.find(ctaskId => {
    const entityTask = taskMap.value.get(ctaskId)
    return entityTask && entityTask.task_type_id === taskTypeId
  })
}

/*
 * Get the path to the previous task. The previous task is the fist task
 * found in the previous entities with the same task type.
 */
const previousTaskPath = computed(() => {
  if (!task.value) return null
  const entityIndex = getEntityIndex(task.value.entity_id)
  if (entityIndex === -1) return null

  let previousEntityIndex = getPreviousEntityIndex(entityIndex)
  let taskId = null
  while (!taskId && previousEntityIndex !== entityIndex) {
    taskId = getTaskIdFromEntity(previousEntityIndex)
    if (!taskId) {
      previousEntityIndex = getPreviousEntityIndex(previousEntityIndex)
    }
  }
  return taskId ? taskPath({ id: taskId }) : null
})

/*
 * Get the path to the next task. The next task is the fist task
 * found in the next entities with the same task type.
 */
const nextTaskPath = computed(() => {
  if (!task.value) return null
  const entityIndex = getEntityIndex(task.value.entity_id)
  if (entityIndex === -1) return null

  let nextEntityIndex = getNextEntityIndex(entityIndex)
  let taskId = null
  while (!taskId && nextEntityIndex !== entityIndex) {
    taskId = getTaskIdFromEntity(nextEntityIndex)
    if (!taskId) {
      nextEntityIndex = getNextEntityIndex(nextEntityIndex)
    }
  }
  return taskId ? taskPath({ id: taskId }) : null
})

// Computed (people and team)
// --------------------------------------------------------------------------
const title = computed(() => {
  if (!task.value) return t('main.loading')
  const type = task.value.entity_type_name
  let entityName = task.value.full_entity_name || task.value.entity_name
  if (isTVShow.value && type === 'Shot') {
    entityName = entityName.split('/').splice(1).join('/')
  }
  if (isTVShow.value && type === 'Episode') {
    entityName = task.value.entity_name
  }
  return `${entityName}`
})

const assignees = computed(() =>
  sortPeople(
    task.value.assignees
      .map(personId => personMap.value.get(personId))
      .filter(Boolean)
  )
)

const isAssigned = computed(
  () =>
    task.value?.assignees?.some(personId => personId === user.value?.id) ??
    false
)

const isMentioned = computed(() => {
  const personId = user.value?.id
  // A mention gives a vendor no right in Zou, not even to reply.
  if (!personId || isCurrentUserVendor.value) return false
  const departmentIds = user.value.departments || []
  // Replies carry their own mentions, and that is where people usually
  // get named once a conversation is going.
  const namesUser = entry =>
    (entry.mentions || []).includes(personId) ||
    (entry.department_mentions || []).some(departmentId =>
      departmentIds.includes(departmentId)
    )
  return taskComments.value.some(
    comment => namesUser(comment) || (comment.replies || []).some(namesUser)
  )
})

// The roles the comment authors hold on the production of the task.
const teamRoles = computed(() =>
  store.getters.teamRolesForProduction(task.value?.project_id)
)

const isDepartmentSupervisor = computed(() => {
  if (!isCurrentUserSupervisor.value) return false
  if (user.value.departments.length === 0) return true
  return user.value.departments.includes(taskType.value?.department_id)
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
    isAssigned.value ||
    isMentioned.value ||
    isCurrentUserClient.value ||
    isDepartmentSupervisor.value ||
    isCurrentUserManager.value
)

// Zou checks the status of a comment against the role, even one that stays
// the same: someone only mentioned may still reply, which needs no status.
const isStatusClosedToMention = computed(() => {
  if (!isMentionedOnly.value) return false
  const taskStatus = store.getters.getTaskStatus(task.value?.task_status_id)
  // A status missing from the store is a stale cache: the form asks to
  // reload the page.
  return (
    Boolean(taskStatus) &&
    !store.getters.isTaskStatusAllowedForCurrentUser(
      task.value?.project_id,
      taskStatus
    )
  )
})

// The player still takes isCommentingAllowed: in full screen, it shows the
// comments and their replies.
const canPostComment = computed(
  () => isCommentingAllowed.value && !isStatusClosedToMention.value
)

const isHookupButtonVisible = computed(
  () => task.value?.entity_type_name === 'Shot'
)

const currentTeam = computed(() =>
  sortPeople(
    currentProduction.value?.team
      .map(personId => personMap.value.get(personId))
      .filter(Boolean) ?? []
  )
)

// The task types of the production the entity of the task has a task for,
// each with the path to that task.
const currentTaskTypes = computed(() => {
  if (!task.value || !currentProduction.value || !taskType.value) return []
  const forEntity = taskType.value.for_entity
  const entityTasks = Object.fromEntries(
    [...taskMap.value.values()]
      .filter(entityTask => entityTask.entity_id === task.value.entity_id)
      .map(entityTask => [entityTask.task_type_id, entityTask])
  )
  return currentProduction.value.task_types
    .map(taskTypeId => taskTypeMap.value.get(taskTypeId))
    .filter(item => item?.for_entity === forEntity && entityTasks[item.id])
    .map(item =>
      getTaskTypeWithUrl(
        item,
        entityTasks[item.id],
        `${forEntity.toLowerCase()}s`
      )
    )
})

// Functions (formatting)
// --------------------------------------------------------------------------
const formatDisplayDate = date =>
  formatDisplayDateLib(date, store.getters.dateFormat)

const formatDuration = (minutes, toLocale = true) =>
  formatDurationLib(organisation.value, minutes, toLocale)

const getTaskMetadataValue = descriptor => {
  const value = getOwnValue(task.value?.data, descriptor.field_name)
  if (value == null || value === '') return ''
  if (descriptor.data_type === 'date') {
    return formatDisplayDate(value)
  }
  if (descriptor.data_type === 'boolean') {
    return value === 'true' ? t('main.yes') : t('main.no')
  }
  if (descriptor.data_type === 'person') {
    return personMap.value.get(value)?.name || ''
  }
  return getMetadataDisplayValue(descriptor, value)
}

const personForDescriptor = descriptor =>
  personMap.value.get(getOwnValue(task.value?.data, descriptor.field_name)) ||
  null

// The url field accepts any absolute URL, javascript: included.
const linkForDescriptor = descriptor =>
  safeUrl(getOwnValue(task.value?.data, descriptor.field_name))

// Functions (routing)
// --------------------------------------------------------------------------
const taskPath = (targetTask, section = 'task') => {
  // A task of the lists comes as its id alone, in the production and the
  // episode of the task shown.
  targetTask = targetTask
    ? {
        ...targetTask,
        project_id: task.value.project_id,
        episode_id: task.value.episode_id
      }
    : task.value

  let target = { name: 'open-productions' }
  if (targetTask) {
    target = {
      name: section,
      params: {
        type: currentType.value.toLowerCase() + 's',
        production_id: targetTask.project_id,
        task_id: targetTask.id
      }
    }

    if (isTVShow.value && currentEpisode.value) {
      target.name = `episode-${section}`
      // The episode of the URL, the one of the list the chevrons walk: a task
      // the store reloads carries its own, for an asset its source episode.
      target.params.episode_id =
        route.params.episode_id ||
        targetTask.episode_id ||
        currentEpisode.value.id
    }
  }
  return target
}

const previewPath = previewId => {
  const target = taskPath(task.value, 'task-preview')
  if (isTVShow.value) {
    const type = taskTypeMap.value.get(task.value.task_type_id)
    target.name = 'episode-task-preview'
    if (type?.for_entity === 'Episode') {
      target.name = 'episode-episode-task-preview'
    }
  }
  if (target.params) {
    target.params.preview_id = previewId
  }
  return target
}

// Functions (data loading)
// --------------------------------------------------------------------------
const getCurrentTask = () => taskMap.value.get(route.params.task_id)

const getCurrentTaskComments = () => getTaskComments.value(route.params.task_id)

const getCurrentTaskPreviews = () => getTaskPreviews.value(route.params.task_id)

const showTaskPreviews = () => {
  taskPreviews.value = getCurrentTaskPreviews()
  previewsEntityId.value = getCurrentTask()?.entity_id ?? null
}

// Ported from taskMixin, which guarded refs the legacy template could omit.
const resetModals = () => {
  addPreviewModalRef.value?.reset()
}

const resetPreview = (changeRoute = true) => {
  taskComments.value = getCurrentTaskComments()
  showTaskPreviews()
  // Read after the refresh: the revisions shown may still be those of a
  // task left meanwhile.
  const preview = taskPreviews.value[0]
  if (preview && changeRoute) {
    router.push(previewPath(preview.id))
  }
}

const clearPreviewFiles = () => {
  store.commit(
    'CLEAR_UPLOAD_PROGRESS',
    previewForms.value.map(form => form.get('file').name)
  )
  previewForms.value = []
}

const reset = ({ keepPreviewFiles = false } = {}) => {
  resetModals()
  resetPreview(false)
  if (!keepPreviewFiles) {
    clearPreviewFiles()
  }
  taskComments.value = getCurrentTaskComments()
  showTaskPreviews()
  task.value = getCurrentTask()
  setTimeout(() => {
    if (route.params.preview_id) {
      selectedPreviewId.value = route.params.preview_id
    }
  }, 200)
}

// Resolves to true once the task of the URL shows.
const loadTaskData = () => {
  const call = ++loadCount
  pageTaskId = route.params.task_id
  loadError.value = null
  // A task shown, read again after a failed save for instance, stays on
  // screen when that read fails.
  const isRefresh = shownTaskId === route.params.task_id
  const onLoadFailure = err => {
    if (call === loadCount) {
      isTaskLoading.value = false
      // Back from a task whose comments still loaded, the header shows that
      // one: the page stays only while it shows the task read.
      if (!isRefresh || task.value?.id !== pageTaskId) {
        shownTaskId = null
        task.value = null
        taskComments.value = []
        taskPreviews.value = []
        // The windows act on the task shown before.
        Object.keys(modals.value).forEach(name => {
          modals.value[name] = false
        })
        loadError.value = isMissingEntity(err) ? 'missing' : 'failed'
      }
    }
    logRequestFailure(err)
  }
  const currentTask = getCurrentTask()
  if (!currentTask) {
    isTaskLoading.value = true
    return store
      .dispatch('loadTask', { taskId: route.params.task_id })
      .then(loadedTask => {
        // A later load shows its own result.
        if (call !== loadCount) return
        let loadingFunction = () => store.dispatch('loadAssets')

        if (loadedTask.entity_type_name === 'Shot') {
          loadingFunction = () =>
            store
              .dispatch('loadEpisodes')
              .then(() => {
                // Left during the fetches: the page shown now owns the
                // episode and the shots loaded.
                if (route.params.task_id !== loadedTask.id) return
                // Zou names no episode when the sequence has none.
                if (isTVShow.value && loadedTask.episode) {
                  store.dispatch('setCurrentEpisode', loadedTask.episode.id)
                }
                return store.dispatch('loadShots')
              })
              .catch(logRequestFailure)
        }
        return loadingFunction().then(() => {
          if (call !== loadCount) return
          task.value = loadedTask
          return store
            .dispatch('loadTaskComments', {
              taskId: loadedTask.id,
              entityId: loadedTask.entity_id
            })
            .then(() => {
              if (call !== loadCount) return
              reset()
              isTaskLoading.value = false
              shownTaskId = route.params.task_id
              shownTaskRoute = { name: route.name, params: { ...route.params } }
              listReadWithTask =
                loadedTask.entity_type_name === 'Shot' ? 'Shot' : 'Asset'
              return true
            })
        })
      })
      .catch(onLoadFailure)
  }

  task.value = currentTask
  return store
    .dispatch('loadTaskComments', {
      taskId: currentTask.id,
      entityId: currentTask.entity_id
    })
    .then(() => {
      if (call !== loadCount) return
      reset()
      isTaskLoading.value = false
      shownTaskId = route.params.task_id
      shownTaskRoute = { name: route.name, params: { ...route.params } }
      return true
    })
    .catch(onLoadFailure)
}

// Not only on mount: after a failed first load, the task that a Reload or a
// new URL shows still needs the list.
const loadPage = async () => {
  const load = loadTaskData()
  const call = loadCount
  if (!(await load)) return
  // The read of a task out of the store loads its list too, and that load
  // can fail as well.
  const isListFailed = Boolean(
    store.getters[`is${currentType.value}sLoadingError`]
  )
  if (isEntityListLoaded && !isListFailed) return
  isEntityListLoaded = true
  await nextTick()
  // A cold link reads the task with the list of its page: no second load.
  // Any other list loads again, for the tasks created since that no event
  // brings.
  const type = currentType.value
  if (listReadWithTask !== type || !isListOfPageLoaded(store.getters, type)) {
    const isFailed = await store
      .dispatch(LIST_LOADS[type] ?? `load${type}s`)
      // The shots, the assets, and the edits answer a failure with an empty
      // list and their error flag; the sequences and the episodes pass it on.
      .then(() => Boolean(store.getters[`is${type}sLoadingError`]))
      .catch(err => {
        logRequestFailure(err)
        return true
      })
    // A move or a Reload loads it again.
    if (isFailed) isEntityListLoaded = false
  }
  // The list puts its own copy of each task in the store: the page reads its
  // task again, unless it shows an error or waits for a newer load.
  if (shownTaskId !== pageTaskId) return
  task.value = getCurrentTask()
  // A newer load, a move for instance, keeps its scroll.
  if (call !== loadCount) return
  await nextTick()
  window.scrollTo(0, 0)
  // The comment box takes the focus when it shows: a narrow page, which
  // scrolls as a whole, goes down to it.
  if (pageRef.value) pageRef.value.$el.scrollTop = 0
}

// Functions (comments)
// --------------------------------------------------------------------------
// Named postComment, not addComment: in script setup a binding whose
// camelCase matches a component tag shadows the component (camelize wins
// over capitalize during template resolution), so an addComment function
// would replace the <add-comment> widget and run on every render.
const postComment = (
  comment,
  attachment,
  checklist,
  taskStatusId,
  revision = undefined,
  link = undefined,
  forClient = false
) => {
  const taskId = task.value.id
  const params = {
    taskId,
    taskStatusId,
    attachment,
    checklist,
    comment,
    forms: previewForms.value,
    links: link ? [link] : null,
    revision,
    forClient
  }
  const action =
    previewForms.value.length > 0 ? 'commentTaskWithPreview' : 'commentTask'
  loading.value.addComment = true
  errors.value.addComment = false
  errors.value.addCommentMaxRetakes = false
  errors.value.addCommentUnreadablePicture = ''
  store
    .dispatch(action, params)
    .then(() => {
      drafts.clearTaskDraft(taskId)
      // A long upload may end once the page shows another task, whose
      // comment box holds a comment still to publish.
      if (route.params.task_id === taskId) {
        addCommentRef.value?.reset()
        reset()
      }
      loading.value.addComment = false
    })
    .catch(err => {
      loading.value.addComment = false
      // The box keeps what it holds, to publish it with another comment.
      if (err.isPublicationCancelled) return
      console.error(err)
      dropRefusedComment(taskId)
      const isRetakeError = err.body?.message?.includes('retake') ?? false
      errors.value.addCommentUnreadablePicture = isUnreadablePicture(err)
        ? err.uploadFileName
        : ''
      errors.value.addComment =
        !isRetakeError && !errors.value.addCommentUnreadablePicture
      errors.value.addCommentMaxRetakes = isRetakeError
    })
}

// A refusal takes the comment shown meanwhile out of the list of the store.
// The page holds an older list once the task panel of the player in full
// screen read the comments again: it keeps that list, whose comments share
// their revisions with the player.
const dropRefusedComment = taskId => {
  const listed = getTaskComments.value(taskId)
  if (task.value?.id === taskId && taskComments.value !== listed) {
    taskComments.value = taskComments.value.filter(
      comment =>
        !comment.isPending || listed.some(({ id }) => id === comment.id)
    )
  }
}

const resetComments = () => {
  // The page may show no task since, after a failed move.
  if (task.value) taskComments.value = getTaskComments.value(task.value.id)
}

// Zou answers 404 for a comment deleted since the comments loaded, whether or
// not the event of the deletion reached the page, and for a file of the
// comment removed meanwhile: only a new load tells them apart.
const isDeletedElsewhere = async (err, { taskId, entityId }, commentId) => {
  if (!isNotFound(err)) return false
  try {
    // The revisions to compare are those of the task shown, maybe another
    // one by now: the comments only.
    await store.dispatch('loadTaskComments', {
      taskId,
      entityId,
      withEntityPreviews: false
    })
  } catch (reloadError) {
    logRequestFailure(reloadError)
    // Zou deletes the comments of a deleted task without their events.
    return isNotFound(reloadError)
  }
  // The page may show another task by now. Its URL can already name the
  // next one, while `task` keeps this one: read the revisions of this task.
  if (task.value?.id === taskId) {
    taskComments.value = getTaskComments.value(taskId)
    taskPreviews.value = getTaskPreviews.value(taskId)
    previewsEntityId.value = entityId
    store
      .dispatch('refreshTaskEntityPreviewFiles', { entityId, taskId })
      .catch(logRequestFailure)
  }
  return !getTaskComments.value(taskId).some(({ id }) => id === commentId)
}

// Ported from taskMixin.
const confirmEditTaskComment = comment => {
  const taskId = task.value.id
  const entityId = task.value.entity_id
  // The window of another comment can open while this one saves.
  const editedComment = commentToEdit.value
  loading.value.editComment = true
  errors.value.editComment = false
  const attachmentFilesToDelete = comment.attachmentFilesToDelete || []
  const newAttachmentFiles = comment.newAttachmentFiles || []
  delete comment.attachmentFilesToDelete
  delete comment.newAttachmentFiles
  func
    .runPromiseMapAsSeries(attachmentFilesToDelete, attachment =>
      store.dispatch('deleteAttachment', {
        attachment,
        comment: editedComment
      })
    )
    .then(() =>
      store.dispatch('addAttachmentToComment', {
        comment: editedComment,
        files: newAttachmentFiles
      })
    )
    .then(() => store.dispatch('editTaskComment', { taskId, comment }))
    .then(() => {
      nextTick(() => {
        resetComments()
      })
      loading.value.editComment = false
      modals.value.editComment = false
    })
    .catch(async err => {
      console.error(err)
      let isDeleted = false
      try {
        isDeleted = await isDeletedElsewhere(
          err,
          { taskId, entityId },
          comment.id
        )
      } finally {
        loading.value.editComment = false
        // The window may show another comment by now.
        if (commentToEdit.value?.id === comment.id) {
          if (isDeleted) {
            deletedCommentId.value = comment.id
          } else {
            errors.value.editComment = true
          }
        }
      }
    })
}

const saveComment = async comment => {
  try {
    await store.dispatch('editTaskComment', {
      taskId: task.value.id,
      comment
    })
  } catch (err) {
    console.error(err)
    await loadTaskData()
  }
}

const confirmDeleteTaskComment = () => {
  loading.value.deleteComment = true
  errors.value.deleteComment = false
  const commentId = commentToEdit.value.id
  const taskId = task.value.id
  const entityId = task.value.entity_id

  store
    .dispatch('deleteTaskComment', { taskId, commentId })
    .then(() => {
      loading.value.deleteComment = false
      // The files picked for a new comment stay.
      reset({ keepPreviewFiles: true })
      modals.value.deleteComment = false
    })
    .catch(async err => {
      console.error(err)
      let isDeleted = false
      try {
        isDeleted = await isDeletedElsewhere(
          err,
          { taskId, entityId },
          commentId
        )
      } finally {
        loading.value.deleteComment = false
        // The window may show another comment by now.
        if (commentToEdit.value?.id === commentId) {
          if (isDeleted) {
            modals.value.deleteComment = false
          } else {
            errors.value.deleteComment = true
          }
        }
      }
    })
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

const isStatusChange = index => {
  const comments = taskComments.value
  const comment = comments[index]
  return (
    index === comments.length - 1 ||
    comment.task_status_id !== comments[index + 1].task_status_id
  )
}

const runCommentAction = (action, comment) => {
  failedActionCommentId.value = null
  store.dispatch(action, comment).catch(err => {
    console.error(err)
    failedActionCommentId.value = comment.id
  })
}

const onAckComment = comment => runCommentAction('ackComment', comment)

const onDuplicateComment = comment => addCommentRef.value.setValue(comment)

const onPinComment = comment => runCommentAction('pinComment', comment)

const onToggleForClient = comment =>
  runCommentAction('toggleCommentForClient', comment)

// A save can fail after its window closed: each opening starts clean.
const onEditComment = comment => {
  commentToEdit.value = comment
  errors.value.editComment = false
  deletedCommentId.value = null
  modals.value.editComment = true
}

const onDeleteComment = comment => {
  commentToEdit.value = comment
  errors.value.deleteComment = false
  modals.value.deleteComment = true
}

const onCancelEditComment = () => {
  modals.value.editComment = false
}

const onCancelDeleteComment = () => {
  modals.value.deleteComment = false
}

// Functions (previews)
// --------------------------------------------------------------------------
const selectFile = forms => {
  // A drop of text or of a link holds no file.
  if (forms.length === 0) return
  // A drop of several files keeps the first one, like the one-file picker.
  previewForms.value = isSinglePreviewPerRevision.value
    ? forms.slice(0, 1)
    : previewForms.value.concat(forms)
}

// The task of the page may not be the one of the revision shown yet.
const getShownRevision = () => ({
  previewId: currentPreviewId.value,
  taskId: currentPreview.value?.task_id ?? task.value?.id
})

// The page shows its own task once its URL and `task` both name it: while it
// reads a task the store lacks, `task` keeps the one shown before.
const isTaskOfPage = taskId =>
  taskId === route.params.task_id && taskId === task.value?.id

const createExtraPreview = forms => {
  errors.value.addExtraPreview = false
  errors.value.addExtraPreviewUnreadablePicture = ''
  loading.value.addExtraPreview = true
  const { previewId, taskId } = extraFileRevision.value ?? getShownRevision()
  const comment = getTaskComments
    .value(taskId)
    .find(item => item.previews.find(preview => preview.id === previewId))
  store
    .dispatch('addCommentExtraPreview', {
      taskId,
      commentId: comment?.id,
      previewId,
      forms
    })
    .then(() => {
      loading.value.addExtraPreview = false
      modals.value.addExtraPreview = false
      addExtraPreviewModalRef.value.reset()
      // A file may start over a revision the trash emptied meanwhile. One of
      // the previous task leaves the page as it is.
      if (isTaskOfPage(taskId)) {
        showTaskPreviews()
      }
      setTimeout(() => {
        // The page may have moved on to another task, with or without a
        // player.
        if (isTaskOfPage(taskId)) previewPlayerRef.value?.displayLast()
      }, 0)
    })
    .catch(err => {
      console.error(err)
      errors.value.addExtraPreviewUnreadablePicture = isUnreadablePicture(err)
        ? err.uploadFileName
        : ''
      errors.value.addExtraPreview =
        !errors.value.addExtraPreviewUnreadablePicture
      loading.value.addExtraPreview = false
    })
}

const setPreview = () => {
  if (!previewPlayerRef.value) return
  loading.value.setPreview = true
  errors.value.setPreview = false
  const previewId = previewPlayerRef.value.currentPreview.id
  const frame =
    isMovie.value && isUseCurrentFrame.value
      ? currentFrame.value + 1
      : undefined
  store
    .dispatch('setPreview', {
      taskId: task.value.id,
      entityId: task.value.entity.id,
      previewId,
      frame
    })
    .catch(err => {
      console.error(err)
      errors.value.setPreview = true
    })
    .finally(() => {
      loading.value.setPreview = false
    })
}

const confirmDeleteTaskPreview = () => {
  loading.value.deleteExtraPreview = true
  errors.value.deleteExtraPreview = false
  const { previewId, revisionId, taskId } = removedFile.value
  const comment = getTaskComments
    .value(taskId)
    .find(item => item.previews.findIndex(p => p.id === revisionId) >= 0)

  // A colleague may have deleted the only revision, and so the player.
  previewPlayerRef.value?.displayFirst()
  store
    .dispatch('deleteTaskPreview', {
      taskId,
      commentId: comment?.id,
      previewId
    })
    .then(() => {
      loading.value.deleteExtraPreview = false
      // A file of the previous task leaves the page, and its URL, as they are.
      if (isTaskOfPage(taskId)) resetPreview()
      hideRemoveExtraPreviewModal()
    })
    .catch(err => {
      console.error(err)
      loading.value.deleteExtraPreview = false
      errors.value.deleteExtraPreview = true
    })
}

const onPreviewAdded = eventData => {
  const taskId = eventData.task_id
  const commentId = eventData.comment_id
  const previewId = eventData.preview_file_id
  const revision = eventData.revision
  const extensionName = eventData.extension
  const comment = store.getters.getTaskComment(taskId, commentId)
  // The comment reloaded on 'comment:update' already lists the preview: the
  // task previews tell whether the player has it.
  const isAlreadyAdded = store.getters
    .getTaskPreviews(taskId)
    .some(preview => preview.previews?.some(({ id }) => id === previewId))

  if (task.value && comment && !isAlreadyAdded && taskId === task.value.id) {
    store.commit('ADD_PREVIEW_END', {
      preview: {
        id: previewId,
        revision,
        extension: extensionName,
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

// The revisions may change behind the modal: the file must join this one.
// A save can fail after its window closed: each opening starts clean.
const onAddExtraPreviewClicked = () => {
  extraFileRevision.value = getShownRevision()
  errors.value.addExtraPreview = false
  errors.value.addExtraPreviewUnreadablePicture = ''
  modals.value.addExtraPreview = true
}

const showRemoveExtraPreviewModal = preview => {
  const { previewId: revisionId, taskId } = getShownRevision()
  removedFile.value = { previewId: preview.id, revisionId, taskId }
  errors.value.deleteExtraPreview = false
  modals.value.deleteExtraPreview = true
}

const onRemoveExtraPreviewClicked = preview =>
  showRemoveExtraPreviewModal(preview)

const hideRemoveExtraPreviewModal = () => {
  modals.value.deleteExtraPreview = false
}

const hideExtraPreviewModal = () => {
  modals.value.addExtraPreview = false
}

const onAddPreviewClicked = () => {
  modals.value.addPreview = true
}

const closeAddPreviewModal = () => {
  modals.value.addPreview = false
}

const confirmAddPreviewModal = forms => {
  selectFile(forms)
  closeAddPreviewModal()
}

const onPreviewsOrderChanged = () => {
  showTaskPreviews()
}

const onPreviewFormRemoved = previewForm => {
  previewForms.value = previewForms.value.filter(f => f !== previewForm)
}

// The address of a revision, from the address of its task.
const revisionRoute = ({ name, params }, previewId) => ({
  name: name.endsWith('-preview') ? name : `${name}-preview`,
  params: { ...params, preview_id: previewId }
})

// A revision of the task the page shows opens at the address the page writes.
// Until the next task loads in full, the lists may also hold the revisions of
// the task before, or those of the task of the URL under the header of the
// task before: the task of the URL opens at the URL, the task shown before at
// the address it loaded under. A revision of any other task only changes the
// player; one naming no task, which Zou never sends, reaches the URL while the
// page shows its own task in full.
const changeCurrentPreview = preview => {
  const taskId = preview.task_id
  if (isTaskOfPage(taskId)) {
    router.push(previewPath(preview.id))
  } else if (taskId === route.params.task_id) {
    router.push(revisionRoute(route, preview.id))
  } else if (taskId === shownTaskId) {
    router.push(revisionRoute(shownTaskRoute, preview.id))
  } else {
    selectedPreviewId.value = preview.id
  }
}

// A click on the revision shown closes the list.
const onRevisionPicked = previewId => {
  const preview = taskPreviews.value.find(item => item.id === previewId)
  if (preview && previewId !== currentPreviewId.value) {
    changeCurrentPreview(preview)
  }
}

const onFrameUpdated = frame => {
  currentFrame.value = frame
}

// The server down or out of reach: a later try can save.
const isWorthRetrying = err =>
  isRequestFailure(err) && !(err.status >= 400 && err.status < 500)

// Strokes whose player left during their save, with the error page of a
// failed move for instance: the page sends them again until they save or the
// page closes.
const retryAnnotationSave = changes => {
  if (isPageClosed) return
  const timer = setTimeout(async () => {
    annotationRetries.delete(timer)
    try {
      await store.dispatch('updatePreviewAnnotation', changes)
    } catch (err) {
      console.error('Failed to save annotations', err)
      if (isWorthRetrying(err)) retryAnnotationSave(changes)
    }
  }, 5000)
  annotationRetries.add(timer)
}

const onAnnotationChanged = async ({
  preview,
  additions,
  deletions,
  updates
}) => {
  // The player sends the strokes of the previous preview as it changes, once
  // the page shows the next task.
  const taskId = preview.task_id || task.value.id
  const changes = { taskId, preview, additions, deletions, updates }
  // The player that sends them: gone already when it sends them as it leaves.
  const player = previewPlayerRef.value
  const isPlayerShown = () => player && player === previewPlayerRef.value
  try {
    await store.dispatch('updatePreviewAnnotation', changes)
    if (isPlayerShown()) player.confirmAnnotationsSaved()
  } catch (err) {
    console.error('Failed to save annotations', err)
    if (isPlayerShown()) {
      player.restoreFailedAnnotations()
    } else if (isWorthRetrying(err)) {
      retryAnnotationSave(changes)
    }
  }
}

const extractAnnotationSnapshots = async (withLabel = false) => {
  // The attachment dialog stops the snapshots when it closes.
  const signal = addCommentRef.value.showAnnotationLoading(
    withLabel ? 'label' : 'standard'
  )
  try {
    const files = await previewPlayerRef.value.extractAnnotationSnapshots({
      withLabel,
      signal
    })
    // The page may have been left during the extraction.
    addCommentRef.value?.setAnnotationSnapshots(files)
    return files
  } finally {
    addCommentRef.value?.hideAnnotationLoading()
  }
}

const timeCodeClicked = ({ versionRevision, frame }) => {
  const preview = taskPreviews.value.find(
    p => p.revision === parseInt(versionRevision)
  )
  if (!preview) return
  changeCurrentPreview(preview)
  setTimeout(() => {
    previewPlayerRef.value?.setCurrentFrame(frame)
    previewPlayerRef.value?.focus()
  }, 100)
}

// Functions (subscription and playlist)
// --------------------------------------------------------------------------
const toggleSubscribe = () => {
  if (task.value && !isAssigned.value) {
    if (task.value.is_subscribed) {
      store.dispatch('unsubscribeFromTask', task.value.id).catch(console.error)
    } else {
      store.dispatch('subscribeToTask', task.value.id).catch(console.error)
    }
  }
}

const hideHookupPlaylistModal = () => {
  modals.value.hookupPlaylist = false
}

/*
 * Create a playlist with the previous, current and next task within the
 * same sequence
 */
const showHookupPlaylistModal = () => {
  const currentTaskId = task.value.id
  const tasks = Array.from(taskMap.value.values())
    // get all tasks for this sequence
    .filter(
      item =>
        item.episode_id === task.value.episode_id &&
        item.sequence_name === task.value.sequence_name &&
        item.task_type_id === task.value.task_type_id
    )
    // sort the tasks by shot name
    .sort((a, b) =>
      a.entity_name.localeCompare(b.entity_name, undefined, {
        numeric: true
      })
    )

  const currentTaskIndex = tasks.findIndex(item => item.id === currentTaskId)

  const previousTaskId =
    currentTaskIndex > 0 ? tasks[currentTaskIndex - 1].id : null

  const nextTaskId =
    currentTaskIndex < tasks.length - 1 ? tasks[currentTaskIndex + 1].id : null

  hookupPlaylistTaskIds.value = [currentTaskId]
  if (previousTaskId) hookupPlaylistTaskIds.value.unshift(previousTaskId)
  if (nextTaskId) hookupPlaylistTaskIds.value.push(nextTaskId)

  modals.value.hookupPlaylist = true
}

// Functions (socket handlers)
// --------------------------------------------------------------------------
const onRemoteAcknowledge = (eventData, type) => {
  if (!task.value) return
  const comment = taskComments.value.find(c => c.id === eventData.comment_id)
  const person = personMap.value.get(eventData.person_id)
  if (!comment || !person) return
  // The event may be applied already: by the user's own click, or by the
  // panel the player holds for its full screen comments, which gets it too.
  if ((type === 'ack') !== comment.acknowledgements.includes(person.id)) {
    store.commit('ACK_COMMENT', { comment, user: person })
  }
}

const onPreviewFileAddFile = eventData => onPreviewAdded(eventData)

const onPreviewFileUpdate = eventData => {
  const comment = taskComments.value.find(c =>
    c.previews?.some(preview => preview.id === eventData.preview_file_id)
  )
  if (comment && task.value) {
    // Zou refuses the entry of a file to a vendor off the task. The status
    // the event tells still reaches the player, through App.vue.
    if (!store.getters.canReadPreviewFiles(task.value.id)) {
      return
    }
    store
      .dispatch('refreshPreview', {
        taskId: task.value.id,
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

const onCommentAcknowledge = eventData => onRemoteAcknowledge(eventData, 'ack')

const onCommentUnacknowledge = eventData =>
  onRemoteAcknowledge(eventData, 'unack')

const onCommentNew = eventData => {
  setTimeout(() => {
    // The store keeps the lists of a task viewed earlier: refreshing from
    // them before the task is loaded would mount the player on a null task.
    if (eventData.task_id !== task.value?.id) return
    if (getCurrentTaskComments().length !== taskComments.value.length) {
      taskComments.value = getCurrentTaskComments()
      showTaskPreviews()
    }
  }, 1000)
}

// App.vue reloads the comment when the event names its task. Older Zou
// versions leave the task out of the preview events: the page then reloads
// the comments it shows.
const onCommentUpdate = eventData => {
  const commentId = eventData.comment_id
  if (
    eventData.task_id ||
    !taskComments.value.some(({ id }) => id === commentId)
  ) {
    return
  }
  store.dispatch('loadComment', { commentId }).catch(logRequestFailure)
}

const onCommentReply = eventData => {
  if (!task.value) return
  const comment = taskComments.value.find(c => c.id === eventData.comment_id)
  if (!comment) return
  if (!comment.replies) comment.replies = []
  const hasReply = comment.replies.some(
    reply => reply.id === eventData.reply_id
  )
  if (!hasReply) {
    store
      .dispatch('refreshComment', { commentId: eventData.comment_id })
      .then(remoteComment => {
        comment.replies = remoteComment.replies
      })
      .catch(console.error)
  }
}

const onCommentDelete = eventData => {
  // The edit window keeps the text typed, with no way to save it here.
  if (eventData.comment_id === commentToEdit.value?.id) {
    deletedCommentId.value = eventData.comment_id
  }
  if (!task.value) return
  const comment = taskComments.value.find(c => c.id === eventData.comment_id)
  if (comment) {
    store.commit('REMOVE_TASK_COMMENT', { task: task.value, comment })
    taskComments.value = getCurrentTaskComments()
    showTaskPreviews()
  } else if (eventData.task_id !== task.value.id) {
    store
      .dispatch('refreshTaskEntityPreviewFiles', {
        entityId: previewsEntityId.value,
        taskId: eventData.task_id
      })
      .catch(logRequestFailure)
  }
}

const onCommentDeleteReply = eventData => {
  if (!task.value) return
  const comment = taskComments.value.find(c => c.id === eventData.comment_id)
  if (comment) {
    if (!comment.replies) comment.replies = []
    store.commit('REMOVE_REPLY_FROM_COMMENT', {
      comment,
      reply: { id: eventData.reply_id }
    })
  }
}

const onAnnotationUpdate = eventData => {
  if (!previewPlayerRef.value) return
  const isValid = previewPlayerRef.value.isValidPreviewModification(
    eventData.preview_file_id,
    eventData.updated_at
  )
  const { currentPreview } = previewPlayerRef.value
  if (isValid && store.getters.canReadPreviewFiles(currentPreview.task_id)) {
    store
      .dispatch('refreshPreview', {
        previewId: currentPreview.id,
        taskId: currentPreview.task_id
      })
      .then(() => {
        // Asked again: a text may be typed, or a batch sent, by now.
        const isStillValid = previewPlayerRef.value?.isValidPreviewModification(
          eventData.preview_file_id,
          eventData.updated_at
        )
        if (isStillValid) {
          showTaskPreviews()
          nextTick(() => {
            previewPlayerRef.value.reloadAnnotations()
            previewPlayerRef.value.loadAnnotation()
          })
        }
      })
      .catch(logRequestFailure)
  }
}

const socketEvents = {
  'preview-file:add-file': onPreviewFileAddFile,
  'preview-file:update': onPreviewFileUpdate,
  'preview-file:annotation-update': onAnnotationUpdate,
  'comment:acknowledge': onCommentAcknowledge,
  'comment:unacknowledge': onCommentUnacknowledge,
  'comment:new': onCommentNew,
  'comment:update': onCommentUpdate,
  'comment:reply': onCommentReply,
  'comment:delete': onCommentDelete,
  'comment:delete-reply': onCommentDeleteReply
}

// Watchers
// --------------------------------------------------------------------------
watch(route, () => {
  if (route.params.task_id !== pageTaskId) {
    failedActionCommentId.value = null
    errors.value.addComment = false
    errors.value.addCommentMaxRetakes = false
    errors.value.addCommentUnreadablePicture = ''
    loadPage()
  }
  if (route.params.preview_id !== selectedPreviewId.value) {
    selectedPreviewId.value = route.params.preview_id
  }
})

watch(currentProduction, () => {
  loadPage()
})

watch(
  () => task.value?.project_id,
  productionId => {
    if (productionId) {
      store.dispatch('loadTeamRolesOnce', productionId).catch(console.error)
    }
  }
)

watch(selectedPreviewId, () => {
  // Until the task of the URL shows, loaded in full, the header or the list of
  // revisions may still belong to another task: a path built then would lead
  // to that task, or name one of its revisions. On a Back to the task shown,
  // the list may still hold the revisions of the task left.
  const taskId = taskPreviews.value.find(
    item => item.id === selectedPreviewId.value
  )?.task_id
  if (
    isTaskOfPage(shownTaskId) &&
    selectedPreviewId.value &&
    (!taskId || taskId === shownTaskId)
  ) {
    router.push(previewPath(selectedPreviewId.value))
  }
})

// Lifecycle
// --------------------------------------------------------------------------
onMounted(async () => {
  Object.entries(socketEvents).forEach(([event, handler]) =>
    socket.on(event, handler)
  )
  store.dispatch('clearSelectedTasks')
  await loadPage()
})

onBeforeUnmount(() => {
  Object.entries(socketEvents).forEach(([event, handler]) =>
    socket.off(event, handler)
  )
  // Strokes not saved yet are lost, as on any page closed.
  isPageClosed = true
  annotationRetries.forEach(timer => clearTimeout(timer))
})

// Head
// --------------------------------------------------------------------------
useHead({
  title: computed(() => {
    if (loadError.value || !task.value) return `${loadTitle.value} - Kitsu`
    const taskTypeName =
      taskTypeMap.value.get(task.value.task_type_id)?.name || ''
    return `${title.value} / ${taskTypeName} - Kitsu`
  })
})
</script>

<style lang="scss" scoped>
.block:not(:last-child) {
  margin-bottom: var(--space-5);
}

// The controls of the bar are as tall as the combobox of the revisions,
// which carries a top margin the buttons lack. Its chevron keeps a margin on
// its right: the revision gets as much room on its left.
// .preview-combo, not .preview-header: the hookup playlist modal, mounted in
// the header, has combos of its own.
.preview-combo :deep(.combo) {
  align-items: center;
  box-sizing: border-box;
  display: flex;
  height: 32px;
  margin-top: 0;
  padding: 0 var(--space-2) 0 14px;
}

// ComboboxStyled opens its list under a combo of its own height
.preview-combo :deep(.select-input) {
  top: 30px;
}

.preview-header .button {
  // Bulma's near-black button text outweighs the text of the combobox
  color: var(--text);
  height: 32px;
  padding: 0 12px;
}

.set-main-preview {
  margin-right: 0;

  > :last-child {
    margin-right: 0;
  }
}

.use-current-frame {
  align-items: center;
  display: flex;

  input {
    margin-right: var(--space-2);
  }
}

// as far from the bar as the bar is from the tabs
.preview-area {
  margin-top: var(--space-3);
}

.playlist-button .kitsu-icon {
  height: 20px;
  width: 20px;
}

// for a phone or a tablet, which show the comments once asked
.comments-button {
  display: none;
}

// The header runs over the two columns, in the place of the tabs of a page:
// it holds too much for the width of the preview alone.
.page-header {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  margin: 0;
  padding: 10px 14px;
}

// .comments-column outweighs the colors the comment box gives itself
.comments-column .add-comment,
.no-comment,
.status-closed {
  background: var(--background-block);
  border-color: var(--border);
  box-shadow: var(--shadow-md);
}

.add-comment {
  margin-bottom: var(--space-4);
  padding: var(--space-4);
}

.no-comment,
.status-closed {
  padding: var(--space-4);
  border-radius: var(--radius-sm);
}

.status-closed {
  margin-bottom: 1em;
}

// the comments take a third of the page, and no less than a task panel
.task-page.panel-layout.with-side {
  grid-template-columns: minmax(0, 2fr) minmax(400px, 1fr);
}

.task-page :deep(.side-column) {
  max-width: none;
  width: auto;
}

.section-tabs {
  margin-bottom: 0;
  min-height: 36px;
}

.preview-column,
.info-block {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}

.comments-column {
  background: var(--background-panel);
  border-radius: var(--radius-lg);
  height: 100%;
  overflow-y: auto;
  padding: 14px;
}

.page-header .tag {
  border-radius: 0;
  font-weight: 600;
  margin-right: var(--space-1);
}

.avatar-wrapper {
  margin-right: var(--space-2);
}

.entity-thumbnail {
  margin-right: var(--space-1);
}

.pull-right {
  margin-left: auto;
}

.title a {
  color: inherit;
}

.back-link {
  padding-top: 6px;
}

.field-label {
  width: 130px;
  max-width: 130px;
}

.pre-wrap {
  white-space: pre-wrap;
}

// the status goes under a title too long for the row, which stays whole
.header-title {
  flex-wrap: wrap;
}

.task-status {
  color: var(--text);
  margin-left: auto;
}

.title {
  margin: 0;
  flex: 1 0 auto;
  line-height: 1.5em;
  font-weight: 500;
  color: var(--text-alt);
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

// Phones and tablets: two columns leave the preview no room. The header
// takes two lines and the preview the width of the page. The comments show
// once asked: in place of the page on a phone, in the drawer of the layout on
// a tablet.
@media screen and (max-width: 1024px) {
  // Two lines, as the header of an entity page. The link back, the thumbnail,
  // the links to the tasks around and the status; then the name and, on the
  // right, the type of the task and the assignees.
  .header-title {
    // what does not fit on its line wraps on the right
    justify-content: flex-end;

    // keeps the type of the task and the assignees on the right of the name
    &::before {
      content: '';
      flex: 1;
      order: 4;
    }

    // ends the first line: a short name would follow the status
    &::after {
      content: '';
      flex: 0 0 100%;
      order: 2;
    }
  }

  .back-link {
    margin-right: var(--space-2);
  }

  .header-thumbnail {
    margin-left: 0;
    margin-right: auto;
  }

  // no room under a picture for the descenders of its line
  .entity-thumbnail {
    margin-right: 0;
    vertical-align: top;
  }

  // their children join the lines of the header
  .task-type,
  .task-status {
    display: contents;
  }

  .header-title .task-type > *,
  .header-title .task-status > * {
    margin: 0 0 0 var(--space-2);
    order: 2;
  }

  // the four links to the tasks around, side by side
  .header-title .header-nav {
    order: 1;
  }

  // as wide as its text, to leave the type of the task its line
  .title {
    flex: 0 1 auto;
    font-size: var(--font-size-xl);
    margin: var(--space-2) 0;
    order: 3;
    padding-right: var(--space-3);
    white-space: normal;
    word-break: break-word;
  }

  .header-title .task-type > :not(.header-nav) {
    margin: 0;
    order: 5;
  }

  .header-title .task-status > .avatar-wrapper {
    order: 6;
  }

  // the tag and the avatars speak for themselves
  .header-title .task-status > .status-label {
    display: none;
  }

  // The comments show once their button is pressed, as the side panel of the
  // other pages: it sits beside the revisions.
  .comments-button {
    display: inline-flex;
    margin-left: auto;
  }

  .set-main-preview + .comments-button {
    margin-left: var(--space-2);
  }

  // room for the cross above the comment form
  .comments-column {
    padding-top: 52px;
  }

  // (.task-page: one class more than the rule of the cross itself)
  .task-page .side-panel-close {
    right: 15px;
    top: 15px;
  }
}

// out of the flow, the drawer of a tablet leaves its column to the preview
@media screen and (min-width: 769px) and (max-width: 1024px) {
  .task-page.panel-layout.with-side {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media screen and (max-width: 768px) {
  // the page scrolls as a whole: its header, then its preview
  .task-page.panel-layout {
    display: block;
    overflow-x: hidden;
    overflow-y: auto;
  }

  // (the margin of a phone, on the right as on the left)
  .task-page.panel-layout.with-side :deep(.main-column) {
    overflow: visible;
    padding-right: var(--space-2);
  }

  .task-page.panel-layout :deep(.side-column) {
    display: block;
    margin-top: 0;
    padding-top: 0;
  }

  .preview-column,
  .info-block,
  .comments-column {
    height: auto;
    overflow: visible;
  }

  .action-button {
    display: none;
  }

  // the comments show in place of the page
  .task-page.panel-layout:not(.side-focused) :deep(.side-column) {
    display: none;
  }

  // under the header, a panel as the one of the preview, not a sheet
  .task-page.panel-layout.side-focused :deep(.side-column) {
    background: transparent;
    padding: var(--space-2) var(--space-2) 0;
  }

  // read-only
  .set-preview-button,
  .use-current-frame,
  .preview-column :deep(.add-preview-button) {
    display: none;
  }
}
</style>
