<template>
  <div
    ref="container"
    class="preview-player dark"
    :class="{
      'is-full-screen': fullScreen,
      'keeps-comment-modal': !fullScreen && isCommentsShown
    }"
    tabindex="-1"
  >
    <div class="preview filler">
      <div class="flexrow filler">
        <div
          class="preview-container filler"
          :class="{ 'touch-navigation': isTouchNavigationEnabled }"
          :style="{ cursor: annotationCursor || null }"
          ref="preview-container"
        >
          <div
            class="annotation-slot"
            :class="{ 'side-by-side': isSideBySideComparison }"
          >
            <annotation-canvas
              ref="onion-annotation-canvas"
              :canvas-id="`${canvasId}-onion`"
              :media-element="mainMediaElement"
              :panzoom-transform="panzoomTransform"
              :interactive="false"
              :static="true"
              v-show="
                isAnnotationsDisplayed &&
                isOnionSkinOn &&
                isMovie &&
                mainMediaElement
              "
              @resized="refreshOnionSkin"
            />
            <annotation-canvas
              ref="held-annotation-canvas"
              :class="{ 'is-ghost': !isPlaying }"
              :canvas-id="`${canvasId}-held`"
              :media-element="mainMediaElement"
              :panzoom-transform="panzoomTransform"
              :interactive="false"
              :static="true"
              v-show="isAnnotationsDisplayed && isMovie && mainMediaElement"
              @resized="refreshHeldAnnotations(true)"
            />
            <annotation-canvas
              ref="main-annotation-canvas"
              :canvas-id="canvasId"
              :cursor="annotationCursor"
              :media-element="mainMediaElement"
              :panzoom-transform="panzoomTransform"
              :interactive="isOverlayInteractive"
              :wheel-target="mainMediaElement"
              v-show="
                isAnnotationsDisplayed &&
                (isMovie || isPicture) &&
                mainMediaElement
              "
              @click="onCanvasClicked"
              @resized="onMainCanvasResized"
            />
          </div>
          <div
            class="annotation-slot comparison-slot"
            v-if="isSideBySideComparison"
          >
            <annotation-canvas
              ref="comparison-annotation-canvas"
              :canvas-id="`${canvasId}-comparison`"
              :media-element="comparisonMediaElement"
              :panzoom-transform="panzoomTransform"
              :interactive="false"
              :static="true"
              v-show="
                isAnnotationsDisplayed &&
                previewToCompare &&
                (isMovie || isPicture) &&
                comparisonMediaElement
              "
              @click="onCanvasClicked"
              @resized="onComparisonCanvasResized"
            />
          </div>
          <div class="viewers">
            <preview-viewer
              ref="preview-viewer"
              class="preview-viewer"
              :current-frame="currentFrame"
              :default-height="defaultHeight"
              :fps="fps"
              :is-big="big"
              :is-comparing="isComparing && isComparisonEnabled"
              :is-comparison-overlay="isComparisonOverlay"
              :is-environment-skybox="isEnvironmentSkybox"
              :is-full-screen="fullScreen"
              :is-hd="isHd"
              :is-light="light"
              :is-muted="isMuted"
              :is-object-background="isObjectBackground"
              :is-repeating="isRepeating"
              :is-wireframe="isWireframe"
              :margin-bottom="marginBottom"
              name="main"
              :nb-frames="nbFrames"
              :object-background-url="objectBackgroundUrl"
              :picture-background-color="pictureBackgroundColor"
              :preview="currentPreview"
              :style="{
                position: isComparisonOverlay ? 'absolute' : 'static'
              }"
              @duration-changed="changeMaxDuration"
              @frame-update="setVideoFrameContext"
              @time-update="onVideoTimeUpdate"
              @model-loaded="onModelLoaded"
              @panzoom-changed="onPanzoomChanged"
              @picture-loaded="onPreviewLoaded"
              @play-ended="pause"
              @sound-duration-changed="onSoundDurationChanged"
              @sound-time-update="onSoundTimeUpdate"
              @video-end="onVideoEnd"
              @video-loaded="onPreviewLoaded"
            />

            <preview-viewer
              ref="comparison-preview-viewer"
              class="comparison-preview-viewer"
              name="comparison-preview-viewer"
              :current-frame="currentFrame"
              :default-height="defaultHeight"
              :fps="fps"
              :is-big="big"
              :is-comparing="isComparing && isComparisonEnabled"
              :is-full-screen="fullScreen"
              :is-light="light"
              :is-hd="isHd"
              :is-muted="true"
              :is-repeating="isRepeating"
              :margin-bottom="marginBottom"
              :picture-background-color="pictureBackgroundColor"
              :preview="comparisonPreview"
              :style="{
                opacity: overlayOpacity
              }"
              @panzoom-ready="onComparisonPanzoomReady"
              @video-loaded="onComparisonVideoLoaded"
              v-show="
                isComparing &&
                previewToCompare &&
                (isMovie || !isMovieComparison)
              "
            />

            <video
              class="comparison-preview-viewer comparison-video"
              :src="comparisonMoviePath"
              :style="{ opacity: overlayOpacity }"
              controls
              loop
              muted
              v-if="
                isComparing && previewToCompare && !isMovie && isMovieComparison
              "
            />
          </div>
        </div>

        <task-info
          ref="task-info-player"
          class="flexrow-item task-info-column"
          :class="{ 'is-collapsed': !fullScreen }"
          :current-frame="taskInfoFrame"
          :current-parent-preview="currentPreview"
          :entity-type="entityType"
          :extendable="false"
          :is-preview="false"
          :player="playerApi"
          :root="false"
          :silent="isCommentsHidden"
          :task="task"
          @comment-added="$emit('comment-added')"
          @time-code-clicked="timeCodeClicked"
          v-show="isCommentsShown"
          v-if="(!readOnly || canComment) && task?.id"
        />
      </div>
    </div>
    <div class="button-bar" ref="button-bar">
      <video-progress
        ref="progress"
        class="video-progress pull-bottom"
        :annotations="annotations"
        :comparison-annotations="comparisonAnnotations"
        :frame-duration="frameDuration"
        :frame-start="frameStart"
        :is-full-screen="fullScreen"
        :movie-dimensions="movieDimensions"
        :nb-frames="nbFrames"
        :handle-in="handleIn"
        :handle-out="handleOut"
        :preview-id="isMovie && currentPreview ? currentPreview.id : ''"
        :read-only="areHandlesReadOnly"
        :editable-markers="areMarkersEditable"
        show-holds
        :current-user-id="userId || ''"
        :get-annotation-label="getAnnotationAuthorsLabel"
        @start-scrub="$refs['button-bar'].classList.add('unselectable')"
        @end-scrub="$refs['button-bar'].classList.remove('unselectable')"
        @progress-changed="onProgressChanged"
        @handle-in-changed="onHandleInChanged"
        @handle-out-changed="onHandleOutChanged"
        @annotation-moved="onAnnotationMoved"
        @annotation-hold-changed="onAnnotationHoldChanged"
        v-show="isMovie"
      />

      <!-- useBarRoom adds its classes to this element by hand: a :class on it
           would drop them at its next change. -->
      <div class="buttons flexrow pull-bottom" ref="buttons">
        <player-playback-bar
          :available-3-d-animations="available3DAnimations"
          :current-frame-label="currentFrameLabel"
          :current-time="currentTime"
          :frame-start="frameStart"
          :full-screen="fullScreen"
          :is-3-d-animation="is3DAnimation"
          :is-3-d-model="is3DModel"
          :is-movie="isMovie"
          :is-playing="isPlaying"
          :is-repeating="isRepeating"
          :is-sound="isSound"
          :light="light"
          :max-duration="maxDuration"
          :nb-frames="nbFrames"
          v-model:current-3-d-animation="current3DAnimation"
          v-model:is-hd="isHd"
          v-model:is-muted="isMuted"
          v-model:speed="speed"
          v-model:volume="volume"
          @play-pause-clicked="onPlayPauseClicked"
          @repeat-clicked="onRepeatClicked"
        />

        <player-comparison-bar
          :comparison-mode-options="comparisonModeOptions"
          :comparison-preview-index="comparisonPreviewIndex"
          :comparison-preview-length="comparisonPreviewLength"
          :is-comparing="isComparing"
          :is-comparison-enabled="isComparisonEnabled"
          :is-concept="isConcept"
          :light="light"
          :preview-file-options="previewFileOptions"
          :show-panel="fullScreen"
          :task-type-options="taskTypeOptions"
          v-model:comparison-mode="comparisonMode"
          v-model:preview-to-compare-id="previewToCompareId"
          v-model:task-type-id="taskTypeId"
          @compare-clicked="onCompareClicked"
          @next-comparison-clicked="goToNextComparison"
          @previous-comparison-clicked="goToPreviousComparison"
        />

        <div class="filler" ref="filler"></div>

        <div class="entity-name mr1" v-if="fullScreen && task">
          {{ task.entity_name }}
        </div>

        <div class="separator" v-if="fullScreen"></div>

        <div class="flexrow">
          <player-annotation-bar
            :background-options="backgroundOptions"
            :can-comment="canComment"
            :full-screen="fullScreen"
            :is-3-d-model="is3DModel"
            :is-annotations-displayed="isAnnotationsDisplayed"
            :is-comments-hidden="isCommentsHidden"
            :is-concept="isConcept"
            :is-drawing="isDrawing"
            :is-movie="isMovie"
            :is-object-background="isObjectBackground"
            :is-picture="isPicture"
            :is-transparent-picture="isTransparentPicture"
            :is-typing="isTyping"
            :is-zoom-pan="false"
            :light="light"
            :object-background-url="objectBackgroundUrl"
            :pencil-color="pencilColor"
            :pencil-palette="pencilPalette"
            :pencil-width="pencilWidth"
            :production-backgrounds="productionBackgrounds"
            :read-only="readOnly"
            :show-comments-button="showCommentsButton"
            :text-color="textColor"
            :text-size="textSize"
            v-model:current-background="currentBackground"
            v-model:current-shape="currentShape"
            v-model:is-environment-skybox="isEnvironmentSkybox"
            v-model:is-eraser-mode-on="isEraserModeOn"
            v-model:is-onion-skin-on="isOnionSkinOn"
            v-model:onion-skin-frames="onionSkinFrames"
            v-model:picture-background-color="pictureBackgroundColor"
            v-model:is-shape-mode="isShapeMode"
            v-model:is-wireframe="isWireframe"
            @annotation-displayed-clicked="onAnnotationDisplayedClicked"
            @change-pencil-color="onChangePencilColor"
            @change-pencil-width="onChangePencilWidth"
            @change-shape="setShapeTool"
            @change-text-color="onChangeTextColor"
            @change-text-size="onChangeTextSize"
            @comment-clicked="onCommentClicked"
            @delete-clicked="onDeleteClicked"
            @erase-clicked="pickTool(onEraseClicked)"
            @object-background-selected="onObjectBackgroundSelected"
            @pencil-annotate-clicked="pickTool(onPencilAnnotateClicked)"
            @redo="redoLastAction"
            @shape-mode-clicked="pickTool(onShapeModeClicked)"
            @type-clicked="pickTool(onTypeClicked)"
            @undo="undoLastAction"
            @zoom-pan-clicked="onResetZoomClicked"
          />

          <div
            class="separator"
            v-if="!readOnly && fullScreen && isPicture"
          ></div>

          <a
            class="button flexrow-item"
            :href="originalPath"
            :title="$t('playlists.actions.see_original_file')"
            target="blank"
            v-if="!readOnly && isPicture"
          >
            <arrow-up-right-icon class="icon is-small" />
          </a>

          <div
            class="separator"
            v-if="
              !fullScreen ||
              (fullScreen &&
                (previews.length > 1 || lastPreviewFiles.length > 1))
            "
          ></div>

          <browsing-bar
            :allow-extra-preview="allowExtraPreview"
            :current-index="currentIndex"
            :previews="previews"
            :read-only="readOnly"
            :light="light"
            :full-screen="fullScreen"
            :is-assigned="isAssigned"
            :is-client="isClient"
            @add-preview-clicked="$emit('add-extra-preview')"
            @next-clicked="onNextClicked"
            @previous-clicked="onPreviousClicked"
            @remove-preview-clicked="onRemovePreviewClicked"
            @current-index-clicked="toggleIsOrdering"
            v-if="currentPreview && !isConcept"
          />

          <div
            class="flexrow"
            v-if="fullScreen && !isConcept && lastPreviewFileOptions.length"
          >
            <combobox-styled
              class="preview-combo flexrow-item"
              :aria-label="$t('entities.preview_files.revision')"
              :options="lastPreviewFileOptions"
              is-reversed
              is-preview
              thin
              :model-value="currentRevisionPreviewId"
              @update:model-value="changeCurrentPreviewFile"
            />
          </div>

          <div
            class="separator"
            v-if="lastPreviewFiles.length > 1 && fullScreen"
          ></div>

          <a
            class="button flexrow-item"
            :href="safeUrl(link)"
            :title="$t('playlists.actions.open_link')"
            target="_blank"
            v-if="!isCurrentUserArtist && link?.length"
          >
            <link-icon class="icon is-small" />
          </a>

          <a
            class="button flexrow-item"
            :class="{
              'is-disabled': !isReady
            }"
            :href="originalDlPath"
            :title="$t('playlists.actions.download_file')"
            download
            v-if="
              !isCurrentUserArtist ||
              currentProduction?.is_preview_download_allowed
            "
          >
            <download-icon class="icon is-small" />
          </a>

          <button-simple
            class="flexrow-item"
            :title="$t('playlists.actions.fullscreen')"
            icon="maximize"
            v-if="isFullScreenEnabled"
            @click="onFullscreenClicked"
          />
        </div>

        <div class="comparison-dock flexrow" v-if="!fullScreen && isComparing">
          <player-comparison-bar
            :comparison-mode-options="comparisonModeOptions"
            :comparison-preview-index="comparisonPreviewIndex"
            :comparison-preview-length="comparisonPreviewLength"
            :is-comparing="isComparing"
            :is-comparison-enabled="isComparisonEnabled"
            :is-concept="isConcept"
            :light="light"
            :preview-file-options="previewFileOptions"
            :show-toggle="false"
            :task-type-options="taskTypeOptions"
            v-model:comparison-mode="comparisonMode"
            v-model:preview-to-compare-id="previewToCompareId"
            v-model:task-type-id="taskTypeId"
            @next-comparison-clicked="goToNextComparison"
            @previous-comparison-clicked="goToPreviousComparison"
          />
        </div>
      </div>
    </div>

    <div class="flexrow" v-if="isConcept && conceptLinkedEntities.length">
      <ul class="tags">
        <li
          class="tag"
          :key="entity.id"
          v-for="entity in conceptLinkedEntities"
        >
          <router-link :to="entityPath(entity, 'asset')">
            {{ entity.name }}
          </router-link>
        </li>
      </ul>
    </div>

    <div
      class="flexrow revision-previews"
      ref="revision-previews"
      @wheel="onSubPreviewsWheel"
      v-if="isOrdering"
    >
      <div
        class="flexrow-item revision-preview"
        :key="preview.id"
        v-for="(preview, index) in previews"
      >
        <revision-preview
          :preview-file="preview"
          :index="index"
          :is-selected="currentPreview.id === preview.id"
          :can-validate="canValidatePreviews"
          @selected="onRevisionPreviewSelected(index + 1)"
          @validation-status-clicked="onValidationStatusClicked(preview)"
          @preview-dropped="onRevisionPreviewDropped"
        />
      </div>
    </div>

    <!-- used only for picture saving purpose, it is not displayed -->
    <canvas id="annotation-snapshot" ref="annotation-snapshot"> </canvas>
    <!-- end -->
  </div>
</template>

<script setup>
import { ArrowUpRightIcon, DownloadIcon, LinkIcon } from '@lucide/vue'
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  useTemplateRef,
  watch
} from 'vue'
import { useI18n } from 'vue-i18n'
import { useStore } from 'vuex'

import { getFullScreenElement, useFullScreen } from '@/composables/fullScreen'
import { isBehindModal, isModalOpenIn } from '@/composables/modal'
import { usePanzoomSync } from '@/composables/panzoom'
import { useAnnotation } from '@/composables/players/annotation'
import { useAnnotationCursor } from '@/composables/players/annotationCursor'
import { useBarRoom } from '@/composables/players/barRoom'
import { useComparison } from '@/composables/players/comparison'
import { useOnionSkin } from '@/composables/players/onionSkin'
import { usePreviewShortcuts } from '@/composables/players/previewShortcuts'
import { useTouchNavigation } from '@/composables/players/touchNavigation'
import { usePlayerTransport } from '@/composables/players/transport'
import { useTrimmedEntity } from '@/composables/players/trimmedEntity'
import func from '@/lib/func'
import { getEntityPath } from '@/lib/path'
import { mergeAnnotationsByFrame } from '@/lib/players/annotation'
import {
  applyAnnotationEdits,
  buildHoldEdits,
  buildMoveEdits,
  getAnnotationAuthorIds,
  getAnnotationFrame,
  getHeldAnnotationsAtFrame,
  getOwnObjectHolds
} from '@/lib/players/annotationMarkers'
import { pointOnMainMedia } from '@/lib/players/panzoom'
import localPreferences from '@/lib/preferences'
import { safeUrl } from '@/lib/render'
import {
  buildAnnotationSnapshotFilename,
  buildAnnotationSnapshotTitle,
  drawSnapshotTitle,
  formatRevision,
  isModelPreview,
  isMoviePreview,
  isPicturePreview,
  isSoundPreview,
  isTransparentPicturePreview,
  waitForPicture
} from '@/lib/preview'
import {
  DEFAULT_FPS,
  floorToFrame,
  formatFrame,
  formatTime,
  formatToTimecode,
  frameStartTime,
  getEntityFrameStart,
  roundToFrame
} from '@/lib/video'

import AnnotationCanvas from '@/components/players/annotations/AnnotationCanvas.vue'
import BrowsingBar from '@/components/players/bars/BrowsingBar.vue'
import PlayerAnnotationBar from '@/components/players/bars/PlayerAnnotationBar.vue'
import PlayerComparisonBar from '@/components/players/bars/PlayerComparisonBar.vue'
import PlayerPlaybackBar from '@/components/players/bars/PlayerPlaybackBar.vue'
import PreviewViewer from '@/components/players/viewers/PreviewViewer.vue'
import RevisionPreview from '@/components/players/headers/RevisionPreview.vue'
import VideoProgress from '@/components/players/progress/VideoProgress.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxStyled from '@/components/widgets/ComboboxStyled.vue'

const FRAME_DELAY = 20
const SYNC_DELAY = 200
const RESIZE_DELAY = 500

const TaskInfo = defineAsyncComponent(
  () => import('@/components/sides/TaskInfo.vue')
)

const store = useStore()
const { t } = useI18n()

// Props

const props = defineProps({
  big: {
    type: Boolean,
    default: false
  },
  // Commenting is a right of its own: readOnly is the right to annotate.
  canComment: {
    type: Boolean,
    default: false
  },
  canvasId: {
    type: String,
    default: 'annotation-canvas'
  },
  entityPreviewFiles: {
    type: Object,
    default: () => ({})
  },
  entityType: {
    type: String
  },
  extraWide: {
    type: Boolean,
    default: false
  },
  fps: {
    type: Number,
    default: null
  },
  isAssigned: {
    type: Boolean,
    default: false
  },
  isClient: {
    type: Boolean,
    default: false
  },
  lastPreviewFiles: {
    type: Array,
    default: () => []
  },
  light: {
    type: Boolean,
    default: false
  },
  link: {
    type: String
  },
  previews: {
    type: Array,
    default: () => []
  },
  readOnly: {
    type: Boolean,
    default: false
  },
  showCommentsButton: {
    type: Boolean,
    default: false
  },
  task: {
    type: Object,
    default: () => ({})
  },
  taskTypeMap: {
    type: Map,
    default: () => new Map()
  }
})

// Emits

const emit = defineEmits([
  'add-extra-preview',
  'annotation-changed',
  'change-current-preview',
  'comment-added',
  'frame-updated',
  'previews-order-changed',
  'remove-extra-preview'
])

// State

// — Template refs
const container = useTemplateRef('container')
const mainAnnotationCanvas = useTemplateRef('main-annotation-canvas')
const comparisonAnnotationCanvas = useTemplateRef(
  'comparison-annotation-canvas'
)
const onionAnnotationCanvas = useTemplateRef('onion-annotation-canvas')
const heldAnnotationCanvas = useTemplateRef('held-annotation-canvas')
const previewViewer = useTemplateRef('preview-viewer')
const comparisonViewer = useTemplateRef('comparison-preview-viewer')
const previewContainer = useTemplateRef('preview-container')
const commentContainer = useTemplateRef('task-info-player')

const canvasWrapper = computed(() => mainAnnotationCanvas.value?.overlay)

const mainMediaElement = computed(
  () => previewViewer.value?.currentMediaElement || null
)
const comparisonMediaElement = computed(
  () => comparisonViewer.value?.currentMediaElement || null
)
const progress = useTemplateRef('progress')
const revisionPreviews = useTemplateRef('revision-previews')
const buttonBar = useTemplateRef('buttons')
const buttonBarFiller = useTemplateRef('filler')

// — Non-reactive
let lastIndex = 1
let scrubbing = false
let scrubStartX = 0
let containerResizeObserver = null
// A trim seek (play jump / handle-out loop) is in flight: the rVFC time
// channel keeps emitting the pre-seek position until the target frame is
// presented, and those stale ticks would flash the bar back past the
// handle-out marker.
let pendingTrimSeek = false

// — Reactive

const annotations = ref([])
const available3DAnimations = ref([])
const current3DAnimation = ref(null)
const currentBackground = ref(null)
const currentFrame = ref(0)
const currentIndex = ref(1)
const currentTime = ref('00:00:00:00')
const { currentTimeRaw, isHd, isMuted, isPlaying, isRepeating, speed, volume } =
  usePlayerTransport()
const handleIn = ref(-1)
const handleOut = ref(-1)
const is3DAnimation = ref(false)
const isAnnotationsDisplayed = ref(true)
const isCommentsHidden = ref(true)
const isDrawing = ref(false)
const isEnvironmentSkybox = ref(false)
const isObjectBackground = ref(false)
const isOrdering = ref(true)
const isTyping = ref(false)
const isWireframe = ref(false)
const maxDuration = ref('00:00:00:00')
const movieDimensions = ref({ width: 1920, height: 1080 })
const objectBackgroundUrl = ref(null)
const pencilPalette = ref(['huge', 'big', 'medium', 'small', 'tiny'])
const pictureBackgroundColor = ref('#000000')
const soundDuration = ref(0)
const soundTime = ref(0)
const videoDuration = ref(0)

// Vuex getters
// Declared before `useAnnotation` so the composable can consume them; the
// rest of the computeds live under the `// Computed` section below.

const assetMap = computed(() => store.getters.assetMap)
const isCurrentUserArtist = computed(() =>
  ['user', 'vendor'].includes(
    store.getters.currentUserRoleForProduction(props.task?.project_id)
  )
)
const canValidatePreviews = computed(() =>
  store.getters.canValidatePreviewFiles(props.task)
)
const isTVShow = computed(() => store.getters.isTVShow)
const organisation = computed(() => store.getters.organisation)
const productionMap = computed(() => store.getters.productionMap)
const selectedConcepts = computed(() => store.getters.selectedConcepts)
const shotMap = computed(() => store.getters.shotMap)
const userId = computed(() => store.getters.user?.id)

// Panzoom transform sync — the main viewer drives both the
// annotation canvases (via applyPanzoomTo) and the comparison
// viewer's underlying panzoom (via setPanZoom). Comparison viewer's
// own panzoom stays paused; it only reflects the main viewer's
// transform.

const { panzoomTransform, onPanzoomChanged, resetPanzoomTransform } =
  usePanzoomSync()

// The annotation overlay always captures pointer events so the user
// can select / move / draw / type annotations. Holding Alt turns
// it transparent so the underlying media receives the drag and pans.
// Shift is reserved for fabric.js's straight-line drawing constraint.
// Wheel keeps zooming regardless (the overlay forwards wheel to the
// media via the wheelTarget prop).
const isOverlayInteractive = computed(() => !isAltHeld.value)

// Annotation composable
// Callbacks are wrapped in closures so they can reference functions defined later.

const annotation = useAnnotation({
  mainCanvasComponent: mainAnnotationCanvas,
  comparisonCanvasComponent: comparisonAnnotationCanvas,
  onionCanvasComponent: onionAnnotationCanvas,
  heldCanvasComponent: heldAnnotationCanvas,
  canvasWrapper,
  annotations,
  isReadOnly: computed(() => props.readOnly),
  userId,
  store,
  emit,
  getCurrentTime: () => getCurrentTime(),
  getCurrentFrame: () => getCurrentFrame(),
  saveAnnotationsCb: () => saveAnnotations(),
  onCanvasMouseMovedCb: event => onCanvasMouseMoved(event),
  onCanvasReleasedCb: event => onCanvasReleased(event)
})

const {
  fabricCanvas,
  notSaved,
  pencilColor,
  pencilWidth,
  textColor,
  textSize,
  addText,
  addTypeArea,
  removeTypeArea,
  currentShape,
  deleteSelection,
  isShapeMode,
  isEraserModeOn,
  isWriting,
  isTypingText,
  getNewAnnotations,
  loadSingleAnnotation,
  loadSingleAnnotationComparison,
  onChangePencilColor,
  onChangePencilWidth,
  onChangeTextColor,
  onChangeTextSize,
  _resetColor,
  _resetPencil,
  resetPencilConfiguration,
  finishStroke,
  pickTool,
  dropStroke,
  onWindowsClosed,
  undoLastAction,
  redoLastAction,
  resetUndoStacks,
  clearCanvas,
  leaveFrame,
  clearComparisonCanvas,
  loadOnionSkin,
  clearOnionCanvas,
  loadHeldAnnotations,
  clearHeldCanvas,
  copyAnnotations,
  copyAnnotationCanvas,
  compositeLiveAnnotationsOntoCanvas,
  pasteAnnotations,
  setAnnotationDrawingMode,
  setShapeTool,
  queueAnnotationEdits,
  pushHistoryAction,
  startAnnotationSaving,
  endAnnotationSaving,
  confirmAnnotationsSaved,
  restoreFailedAnnotations,
  toggleShapeMode
} = annotation

// Two fingers pan and zoom the media, over the annotations too. One finger
// uses the annotation tool turned on, or pans when none is.
const isTouchNavigationEnabled = computed(
  () => isMovie.value || isPicture.value
)
const isAnnotationToolOn = computed(
  () =>
    isDrawing.value ||
    isShapeMode.value ||
    isEraserModeOn.value ||
    isTyping.value
)

// A compared movie or picture follows the main media: the fingers on either
// side move the main one. A compared model keeps them for its camera, and a
// movie compared with a picture plays in a plain video, with its controls.
useTouchNavigation({
  container: previewContainer,
  surfaces: () => [
    canvasWrapper.value,
    previewViewer.value?.container,
    comparisonMediaElement.value ? comparisonViewer.value?.container : null
  ],
  overlay: canvasWrapper,
  isAnnotating: isAnnotationToolOn,
  isEnabled: isTouchNavigationEnabled,
  panBy: (dx, dy) => previewViewer.value?.panBy(dx, dy),
  zoomAt: (clientX, clientY, ratio) => {
    const { x, y } = pointOnMainMedia(clientX, clientY, {
      mainArea: previewViewer.value?.container?.getBoundingClientRect(),
      comparisonArea:
        comparisonViewer.value?.container?.getBoundingClientRect(),
      main: mainMediaElement.value?.getBoundingClientRect(),
      compared: comparisonMediaElement.value?.getBoundingClientRect()
    })
    previewViewer.value?.zoomAt(x, y, ratio)
  }
})

// Onion skin: ghost the annotations of nearby frames. Persisted like the
// other player preferences.
const isOnionSkinOn = ref(
  localPreferences.getBoolPreference('player:onionSkinEnabled')
)
const onionSkinFrames = ref(
  Number(localPreferences.getPreference('player:onionSkinFrames')) || 2
)
watch(isOnionSkinOn, value =>
  localPreferences.setPreference('player:onionSkinEnabled', value)
)
watch(onionSkinFrames, value =>
  localPreferences.setPreference('player:onionSkinFrames', value)
)

// Computed

const currentFrameLabel = computed(() => {
  const frame = Math.min(nbFrames.value, currentFrame.value)
  return formatFrame(frame + 1)
})

// TaskInfo renders the frame chip in its template: feeding it the live
// frame re-rendered the whole comments panel dozens of times a second
// during playback, even while hidden (v-show). Freeze the prop while
// playing or hidden; it refreshes on pause and when the panel opens.
const taskInfoFrame = ref(0)
watch(
  [currentFrame, isPlaying, isCommentsHidden],
  () => {
    if (!isPlaying.value && !isCommentsHidden.value) {
      taskInfoFrame.value = currentFrame.value
    }
  },
  { immediate: true }
)

const currentPreview = computed(() => {
  if (
    props.previews &&
    props.previews.length > 0 &&
    currentIndex.value - 1 < props.previews.length
  ) {
    return props.previews[currentIndex.value - 1]
  }
  return {}
})

annotation.setCurrentPreviewGetter(() => currentPreview.value)

// Comparison state, options and selection actions. Side-effects
// (sync the comparison viewer, load the comparison annotation) stay
// in the watchers below where they have access to the viewer refs
// and the annotation composable.
const {
  isComparing,
  taskTypeId,
  previewToCompareId,
  previewToCompare,
  comparisonPreviewIndex,
  comparisonMode,
  comparisonModeOptions,
  comparisonPreview,
  comparisonPreviewLength,
  comparisonAnnotations,
  taskTypeOptions,
  previewFileOptions,
  isComparisonOverlay,
  overlayOpacity,
  toggleComparison,
  setDefaultComparisonPreview,
  setDefaultComparisonTaskType,
  goToPreviousComparison,
  goToNextComparison,
  toggleFullOverlay,
  resetPreviewFileMap,
  resolvePreviewToCompare
} = useComparison({
  entityPreviewFiles: computed(() => props.entityPreviewFiles),
  currentPreview,
  taskTypeMap: computed(() => props.taskTypeMap),
  currentProduction: computed(() =>
    productionMap.value.get(props.task?.project_id)
  ),
  t
})

const currentProduction = computed(() =>
  productionMap.value.get(props.task?.project_id)
)

const allowExtraPreview = computed(
  () => !currentProduction.value?.is_single_preview_per_revision
)

// Side-by-side is the only layout where each viewer occupies a distinct
// slot in the container; in overlay mode they stack and the comparison
// annotation canvas is hidden anyway.
const isSideBySideComparison = computed(
  () => isComparing.value && !isComparisonOverlay.value
)

const marginBottom = computed(() => {
  let margin = 32
  if (isMovie.value) margin += 28
  if (isOrdering.value) margin += 140
  return margin
})

// Track the viewport in reactive refs so defaultHeight follows the
// browser zoom level (it emits a resize event). `screen.*` returns
// physical pixels and ignores zoom, so a 75 % zoomed-out fullscreen
// player used to leave a black bar at the bottom — see issue #1541.
const windowHeight = ref(window.innerHeight)

const onWindowResize = () => {
  windowHeight.value = window.innerHeight
}

const defaultHeight = computed(() => {
  if (fullScreen.value) {
    return windowHeight.value - marginBottom.value
  }
  let bigHeight = windowHeight.value > 800 ? 470 : 300
  if (isMovie.value) bigHeight = windowHeight.value > 800 ? 442 : 272
  return !props.light || props.big ? bigHeight : 200
})

const fps = computed(
  () => props.fps || parseFloat(currentProduction.value?.fps) || DEFAULT_FPS
)

const frameDuration = computed(
  () => Math.round((1 / fps.value) * 10000) / 10000
)

// Production start frame of the displayed shot (data.frame_in, e.g. 1001).
// Forwarded to the playback bar / progress bar as a display-only offset.
// Opt-in through the production option; a missing field means disabled.
const frameStart = computed(() =>
  currentProduction.value?.is_frame_in_numbering
    ? getEntityFrameStart(shotMap.value.get(props.task?.entity_id))
    : undefined
)

const extension = computed(() =>
  currentPreview.value ? currentPreview.value.extension : ''
)

const isConcept = computed(() => props.entityType === 'Concept')
const isReady = computed(
  () => !currentPreview.value?.status || currentPreview.value.status === 'ready'
)
const isPicture = computed(() => isPicturePreview(extension.value))
const isTransparentPicture = computed(() =>
  isTransparentPicturePreview(extension.value)
)
const isMovie = computed(() => isMoviePreview(extension.value))
const is3DModel = computed(() => isModelPreview(extension.value))
const isSound = computed(() => isSoundPreview(extension.value))
// When the main preview isn't a movie, the compared preview may still be a
// video. The frame-synced comparison viewer has no transport of its own in
// that case, so the compared clip is shown as a plain <video> with native
// controls (like the playlist does).
const isMovieComparison = computed(
  () => isComparing.value && isMoviePreview(comparisonPreview.value?.extension)
)
const comparisonMoviePath = computed(() => {
  const preview = comparisonPreview.value
  if (!preview?.id) return ''
  return `/api/movies/originals/preview-files/${preview.id}.${preview.extension}`
})

const isFullScreenEnabled = computed(
  () =>
    !!(
      document.fullscreenEnabled ||
      document.mozFullScreenEnabled ||
      document.msFullscreenEnabled ||
      document.webkitSupportsFullscreen ||
      document.webkitFullscreenEnabled ||
      document.createElement('video').webkitRequestFullScreen
    )
)

const originalPath = computed(() => {
  if (currentPreview.value) {
    const previewId = currentPreview.value.id
    const ext = extension.value || 'png'
    const type = isMovie.value ? 'movies' : 'pictures'
    return `/api/${type}/originals/preview-files/${previewId}.${ext}`
  }
  return ''
})

const originalDlPath = computed(() => {
  if (currentPreview.value) {
    const type = isMovie.value ? 'movies' : 'pictures'
    return `/api/${type}/originals/preview-files/${currentPreview.value.id}/download`
  }
  return ''
})

const lastPreviewFileOptions = computed(() => {
  if (!props.lastPreviewFiles) return []
  return [...props.lastPreviewFiles]
    .sort((a, b) => b.revision - a.revision)
    .map(preview => ({
      value: preview.id,
      label: formatRevision(preview.revision, currentProduction.value),
      validation_status: preview.validation_status
    }))
})

// The options are the first files of the revisions: another file of a
// revision stands for it by its revision number.
const currentRevisionPreviewId = computed(
  () =>
    props.lastPreviewFiles.find(
      preview => preview.revision === currentPreview.value?.revision
    )?.id
)

const isComparisonEnabled = computed(() => fullScreen.value || props.extraWide)

const nbFrames = computed(() => {
  const duration =
    currentPreview.value && currentPreview.value.duration
      ? currentPreview.value.duration
      : videoDuration.value
  return Math.round(duration * fps.value)
})

const backgroundOptions = computed(() => {
  const defaultFlag = t('playlists.actions.default')
  return [
    {
      label: t('playlists.actions.select_background'),
      value: null,
      placeholder: true
    },
    ...productionBackgrounds.value.map(background => ({
      value: background,
      label: background.name,
      optionLabel:
        background.name +
        (isDefaultBackground(background) ? ` (${defaultFlag})` : '')
    }))
  ]
})

const productionBackgrounds = computed(() =>
  store.getters.getProductionBackgrounds(props.task?.project_id)
)

const currentConcept = computed(
  () => selectedConcepts.value.values().next().value
)

const conceptLinkedEntities = computed(() =>
  getLinkedEntities(currentConcept.value)
)

// DOM utility functions (inlined from domMixin)

const clearFocus = () => {
  document.activeElement.blur()
}

const getClientX = event =>
  event.touches?.[0]?.clientX ??
  event.changedTouches?.[0]?.clientX ??
  event.clientX

// Methods

const setVideoFrameContext = frame => {
  // NaN survives both Math.min and the equality guard below (NaN !== NaN is
  // always true), and reaches the progress bar and video.currentTime, whose
  // setters throw on non-finite values.
  if (!Number.isFinite(frame)) return
  frame = Math.min(frame, nbFrames.value - 1)
  if (currentFrame.value !== frame) {
    const time = frame * frameDuration.value
    currentFrame.value = frame
    currentTimeRaw.value = time
    currentTime.value = formatToTimecode(frame, fps.value)
    // While playing, the bar is driven smoothly by onVideoTimeUpdate; here we
    // only move it for paused stepping/seeking (avoids a per-frame jerk).
    if (!isPlaying.value) progress.value.updateProgressBar(frame)
    emit('frame-updated', frame)
    if (!isPlaying.value) {
      syncComparisonViewer()
    }
    if (!isPlaying.value) loadAnnotation()
    if (isPlaying.value && hasTrimEnd.value && frame >= handleOut.value) {
      if (isRepeating.value) {
        seekTrimStart()
      } else {
        pause()
        setCurrentFrame(handleOut.value)
        // Align the bar fill with the handle-out marker: the fill is
        // right-edge inclusive ((f + 1) * frameDuration) while the marker
        // sits on the frame's LEFT edge, so filling through handleOut
        // would overshoot the marker by one frame width.
        progress.value?.updateProgressBar(handleOut.value - 1)
      }
    }
  }
}

// Player time → progress bar during playback. `time` carries the
// mediaTime + half a frame convention offset, so a raw conversion parks the
// fill at half-frame positions; quantize with the same ceil(...)+1 convention
// as getFrameFromPlayer so the bar fills whole frames and doesn't jump when
// pausing.
const onVideoTimeUpdate = time => {
  if (!isPlaying.value) return
  if (pendingTrimSeek) {
    if (time >= (trimStartFrame.value + 2) / fps.value) return
    pendingTrimSeek = false
  }
  progress.value?.updateProgressBar(Math.ceil(time * fps.value) + 1)
}

const onSubPreviewsWheel = event => {
  const isMouseWheelY = !event.deltaX
  if (isMouseWheelY) {
    event.preventDefault()
    revisionPreviews.value.scrollLeft += event.deltaY
  }
}

const setCurrentFrame = frame => {
  // Null once closed: a timecode click moves the frame 20 ms later.
  if (!Number.isFinite(frame) || !previewViewer.value) return
  // A timecode typed by hand may point before the first frame.
  frame = Math.max(frame, 0)
  if (currentFrame.value !== frame) {
    // The frame to come may hold no drawing, and nothing would wipe the
    // one of the frame left.
    leaveFrame()
    const frameLeft = currentFrame.value
    setVideoFrameContext(frame)
    previewViewer.value.setCurrentFrame(frame)
    // Past the last frame, the player stays on the frame left: its drawing
    // comes back.
    if (currentFrame.value === frameLeft && !isPlaying.value) loadAnnotation()
  }
}

const initPreferences = () => {
  isRepeating.value = localPreferences.getBoolPreference('player:repeating')
  isMuted.value = localPreferences.getBoolPreference('player:muted')
  isHd.value = Boolean(organisation.value.hd_by_default)
  isOrdering.value =
    props.previews.length > 1 &&
    localPreferences.getPreference('player:ordering') !== 'false'
}

const toggleIsOrdering = () => {
  isOrdering.value = !isOrdering.value
  localPreferences.setPreference('player:ordering', isOrdering.value)
}

const focus = () => {
  // Null after a render that threw, and TaskInfo still calls this. It does so
  // once a comment is posted: the panel must not scroll back to the player.
  container.value?.focus({ preventScroll: true })
}

const timeCodeClicked = ({ versionRevision, frame }) => {
  const preview = props.lastPreviewFiles.find(
    p => p.revision === parseInt(versionRevision)
  )
  if (!preview) return
  changeCurrentPreview(preview)
  setTimeout(() => {
    setCurrentFrame(frame)
  }, FRAME_DELAY)
}

const configureVideo = () => {
  isPlaying.value = false
  isRepeating.value = false
}

const changeMaxDuration = duration => {
  // Chromium reports Infinity for duration-less/fragmented mp4s; a
  // non-finite duration would poison nbFrames and every seek down to
  // video.currentTime, whose setter throws on non-finite values.
  if (Number.isFinite(duration) && duration > 0) {
    const isChromium = !!window.chrome
    if (isChromium) {
      duration += 0.001
    }
    if (currentPreview.value.duration) {
      duration = currentPreview.value.duration
    }
    duration = floorToFrame(duration, fps.value)
    videoDuration.value = duration
    // The last frame the player shows: setVideoFrameContext stops there.
    maxDuration.value = formatToTimecode(nbFrames.value - 1, fps.value)
  } else {
    maxDuration.value = '00:00:00:00'
    videoDuration.value = 0
  }
}

// Pausing a sound on a switch away sends its time once more, and a sound not
// ready yet leaves the one before loaded under it.
const onSoundTimeUpdate = time => {
  if (!isSound.value || !isReady.value) return
  currentTime.value = formatTime(time, fps.value)
  soundTime.value = time
}

// A duration of 0 starts each load: the time restarts with the sound.
const onSoundDurationChanged = duration => {
  if (!isSound.value || !isReady.value) return
  maxDuration.value = formatTime(duration, fps.value)
  soundDuration.value = duration
  if (!duration) soundTime.value = 0
}

const getCurrentTime = () => {
  if (!isMovie.value) return 0
  // 4-decimal rounding only: toPrecision(4) keeps 4 significant digits and
  // quantized times past 100s, landing annotations on neighbouring frames.
  return roundToFrame(currentTimeRaw.value, fps.value)
}

const getCurrentFrame = () => {
  if (currentFrame.value) {
    return currentFrame.value + 1
  }
  const time = roundToFrame(currentTimeRaw.value, fps.value) || 0
  return Math.round(time / frameDuration.value) + 1
}

// Restart seek shared by the manual replay and the repeat loop. Seeks the
// START of the trim frame, not the usual mid-frame (setCurrentFrame):
// starting mid-frame only shows half of the handle-in frame, which reads
// as playing one frame late. Also wraps the displayed frame right away:
// the first playback emission after the seek lands is ceil+1-based
// (~start + 2), so the counter would visibly restart a few frames in.
const seekTrimStart = () => {
  const startTime = frameStartTime(trimStartFrame.value, fps.value)
  pendingTrimSeek = true
  previewViewer.value.setCurrentTimeRaw(startTime)
  comparisonViewer.value?.setCurrentTimeRaw(startTime)
  currentFrame.value = trimStartFrame.value
  currentTimeRaw.value = startTime
  currentTime.value = formatTime(startTime, fps.value)
  emit('frame-updated', trimStartFrame.value)
  // park the fill ON the start frame (paused convention), so the playback
  // repaints that resume at ~start + 2 read as a continuous 1, 2, 3…
  progress.value?.updateProgressBar(trimStartFrame.value)
}

const play = () => {
  isPlaying.value = true
  isDrawing.value = false
  if (previewViewer.value) {
    if (is3DModel.value) {
      previewViewer.value.playModelAnimation(current3DAnimation.value)
    } else {
      leaveFrame()
      const endFrame = hasTrimEnd.value ? handleOut.value : nbFrames.value - 1
      if (
        currentFrame.value >= endFrame ||
        currentFrame.value < trimStartFrame.value
      ) {
        seekTrimStart()
      }
      previewViewer.value.play()
      // A movie that cannot be read ends its play at once.
      if (isPlaying.value && comparisonViewer.value && isComparing.value) {
        comparisonViewer.value.play()
      }
    }
  }
}

const pause = () => {
  pendingTrimSeek = false
  if (isPlaying.value) {
    isPlaying.value = false
    if (is3DModel.value) {
      previewViewer.value.pauseModelAnimation()
    } else {
      if (previewViewer.value) previewViewer.value.pause()
      if (comparisonViewer.value) comparisonViewer.value.pause()
      // The playback wiped the canvas, and the movie stops on the frame it
      // shows: no frame change reloads its drawing.
      loadAnnotation()
      nextTick(() => {
        syncComparisonViewer()
      })
    }
  }
}

// A sound has no frames of its own: the keys step it by a frame of the
// production, up to the start of its last frame like a movie.
const seekSoundFrame = frame => {
  const lastFrame = Math.round(soundDuration.value * fps.value) - 1
  if (lastFrame < 0) return
  const target = Math.min(Math.max(frame, 0), lastFrame)
  previewViewer.value?.setSoundTime(target / fps.value)
}

// The tolerance keeps a time read back from a frame seek on that frame.
const currentSoundFrame = () => Math.floor(soundTime.value * fps.value + 0.001)

// Past the ends of a movie, or on a picture, the viewer does not move and
// no frame reloads the drawing: the canvas keeps it.
const goPreviousFrame = () => {
  if (isSound.value) {
    seekSoundFrame(currentSoundFrame() - 1)
    return
  }
  if (currentFrame.value <= 0) return
  leaveFrame()
  previewViewer.value.goPreviousFrame()
  syncComparisonViewer()
}

const goNextFrame = () => {
  if (isSound.value) {
    seekSoundFrame(currentSoundFrame() + 1)
    return
  }
  if (currentFrame.value >= nbFrames.value - 1) return
  leaveFrame()
  previewViewer.value.goNextFrame()
  syncComparisonViewer()
}

const goToFirstFrame = () => {
  if (isSound.value) {
    seekSoundFrame(0)
    return
  }
  if (!isMovie.value || currentFrame.value <= 0) return
  setCurrentFrame(0)
  syncComparisonViewer()
}

const goToLastFrame = () => {
  if (isSound.value) {
    seekSoundFrame(Infinity)
    return
  }
  if (!isMovie.value || currentFrame.value >= nbFrames.value - 1) return
  setCurrentFrame(nbFrames.value - 1)
  syncComparisonViewer()
}

const goPreviousDrawing = () => {
  jumpToAnnotationFrame(getPreviousAnnotationTime(currentTimeRaw.value))
}

const goNextDrawing = () => {
  jumpToAnnotationFrame(getNextAnnotationTime(currentTimeRaw.value))
}

const jumpToAnnotationFrame = annotation => {
  if (annotation) {
    // Jump by the annotation's time, not its stored frame. The find and
    // the on-screen display both key off time, whereas annotation.frame
    // can be stale or off by a frame (sometimes even a zero-padded
    // string), which landed 1-2 frames past the drawing and lost the
    // next step.
    const frame = Math.round(annotation.time / frameDuration.value)
    // Always the case on a picture: its drawings all stand on frame 0.
    if (frame === currentFrame.value) return
    setCurrentFrame(frame)
    syncComparisonViewer()
  }
}

const syncComparisonViewer = () => {
  if (comparisonViewer.value && isComparing.value) {
    comparisonViewer.value.setCurrentFrame(currentFrame.value)
  }
}

const loadComparisonAnnotationAtCurrentFrame = () => {
  if (!isComparing.value || isComparisonOverlay.value) return
  if (isMovie.value) {
    loadComparisonAnnotation(currentFrame.value * frameDuration.value)
  } else if (isPicture.value) {
    loadComparisonAnnotation(0)
  }
}

const realignComparisonCanvas = () => {
  previewViewer.value?.resize()
  comparisonViewer.value?.resize()
  comparisonAnnotationCanvas.value?.updateBounds()
  loadComparisonAnnotationAtCurrentFrame()
}

const realignComparisonCanvasLater = func.debounce(
  realignComparisonCanvas,
  RESIZE_DELAY
)

// Push the main viewer's current transform onto the comparison
// viewer once its panzoom instance is (re)bound. The comparison
// binds lazily — on the media's load event after a revision swap —
// so the panzoomTransform watcher (which only fires on changes) had
// no chance to sync the fresh instance back to the main viewer.
const onComparisonPanzoomReady = () => {
  if (!isComparing.value) return
  const pushTransform = () => {
    if (!isComparing.value) return
    const { x, y, scale } = panzoomTransform.value
    comparisonViewer.value?.setPanZoom(x, y, scale)
  }
  // The comparison geometry is only final once the 0.3s side-by-side
  // layout transition settles (same constraint as realignComparisonCanvas
  // below): a push clamped against mid-transition bounds sticks — the
  // transform watcher only fires on changes. Track the transition frame
  // by frame so the comparison follows the geometry instead of jumping
  // once at the end.
  const startedAt = performance.now()
  const track = () => {
    if (!isComparing.value) return
    pushTransform()
    if (performance.now() - startedAt < RESIZE_DELAY + 100) {
      requestAnimationFrame(track)
    }
  }
  track()
}

const onComparisonVideoLoaded = () => {
  syncComparisonViewer()
  // The comparison canvas position and size are derived from the
  // comparison media element's on-screen rect, which is only final once
  // the 0.3s side-by-side layout transition has settled — and the
  // comparison viewer's left edge depends on the main viewer's width.
  // Draw once after RESIZE_DELAY rather than on nextTick: painting before
  // the transition settles places the annotation at a mid-transition
  // position, so it visibly jumps when corrected.
  realignComparisonCanvasLater()
}

const onComparisonCanvasResized = () => {
  loadComparisonAnnotationAtCurrentFrame()
}

const onProgressChanged = frame => {
  reloadAnnotations()
  if (currentFrame.value !== frame) {
    setCurrentFrame(frame)
  }
}

// Shot and asset trim handles, shown on the progress bar like in
// PlaylistPlayer.
const { canEditTrim, getTrimmedEntity, saveTrimmedEntity } = useTrimmedEntity({
  entityType: computed(() => props.entityType),
  store,
  task: computed(() => props.task)
})

// Zou refuses the trim of clients and department supervisors: keep the
// handles visible but frozen for them.
const areHandlesReadOnly = computed(() => props.readOnly || !canEditTrim.value)

const toFrameNumber = value => {
  const frame = parseInt(value, 10)
  return Number.isNaN(frame) ? -1 : frame
}

// The main preview shows the trim of its shot or asset. The extra previews
// of the revision have timelines of their own, so each one keeps its own
// trim on its preview file. Like in PlaylistPlayer, unset handles fall back
// to the clip bounds so the markers always show on shot and asset movies
// and dragging them creates the trim.
const isExtraPreview = computed(() => currentIndex.value > 1)

const getCurrentTrim = () => {
  const entity = getTrimmedEntity()
  if (!entity) return null
  if (isExtraPreview.value) {
    return currentPreview.value?.id ? currentPreview.value : null
  }
  return entity.data || {}
}

const resetHandles = () => {
  const trim = getCurrentTrim()
  if (!trim) {
    handleIn.value = -1
    handleOut.value = -1
    return
  }
  const inFrame = toFrameNumber(trim.handle_in)
  const outFrame = toFrameNumber(trim.handle_out)
  handleIn.value = Math.max(inFrame, 0)
  handleOut.value = outFrame > 0 ? outFrame : nbFrames.value
}

// Only the moved handle is saved: the other one shows either the clip
// bound of the revision on screen, or a trim set on another revision.
const saveHandles = handles => {
  const preview = currentPreview.value
  const savePreviewTrim = () =>
    preview.id
      ? store.dispatch('updatePreviewTrim', { preview, trim: handles })
      : Promise.resolve()
  // The trim of the main preview lives on its shot or asset: its preview
  // file keeps a copy, saved after the entity so a refused trim never
  // reaches it.
  const save = isExtraPreview.value
    ? savePreviewTrim()
    : saveTrimmedEntity(handles).then(savePreviewTrim)
  save.catch(err => {
    console.error(err)
    resetHandles()
  })
}

const onHandleInChanged = ({ frameNumber, save }) => {
  if (areHandlesReadOnly.value) return
  handleIn.value = frameNumber
  if (save) saveHandles({ handle_in: frameNumber })
}

const onHandleOutChanged = ({ frameNumber, save }) => {
  if (areHandlesReadOnly.value) return
  handleOut.value = frameNumber
  // An end handle at the clip end is no trim: saving that frame would
  // stop a longer revision at the length of the one on screen.
  if (save) {
    saveHandles({
      handle_out: frameNumber < nbFrames.value ? frameNumber : null
    })
  }
}

// Playback respects the trim like PlaylistPlayer: start on handle-in,
// stop (or loop) on handle-out. Scrubbing and frame stepping stay free.
const trimStartFrame = computed(() => (handleIn.value > 1 ? handleIn.value : 0))
const hasTrimEnd = computed(
  () => handleOut.value > 0 && handleOut.value < nbFrames.value
)

const onVideoEnd = () => {
  isPlaying.value = false
  if (isRepeating.value) {
    // No pre-seek: play() detects the end position and re-seeks both
    // viewers to the trim start's frame START itself.
    nextTick(() => {
      play()
    })
  }
}

// Toggle play/pause without touching focus, so the Alt+P shortcut
// can fire from inside the comment textarea without losing the
// caret. The click handler below adds the focus reset.
const togglePlayPause = () => {
  if (!isPlaying.value) play()
  else pause()
}

const onPlayPauseClicked = () => {
  clearFocus()
  togglePlayPause()
}

const onRepeatClicked = () => {
  clearFocus()
  isRepeating.value = !isRepeating.value
  localPreferences.setPreference('player:repeating', isRepeating.value)
}

// Screen

const { fullScreen, toggle: toggleFullScreen } = useFullScreen({
  container,
  onChange: nowFullScreen => {
    endAnnotationSaving()
    if (!nowFullScreen) {
      isComparing.value = false
      // Chrome leaves the full screen to show a file chooser: the modal
      // that opened it stays on screen, to bring it back, and the comments
      // keep their state for that return.
      if (!isModalOpenIn(container.value)) {
        isCommentsHidden.value = true
      }
    }
    nextTick(() => {
      clearFocus()
      previewViewer.value?.resize()
      comparisonViewer.value?.resize()
      if (!nowFullScreen) loadAnnotation()
    })
    // Fallback resize once the browser has fully settled the layout
    // transition, which nextTick can miss.
    setTimeout(() => {
      previewViewer.value?.resize()
      comparisonViewer.value?.resize()
      // Exiting fullscreen can move the media without changing its size (e.g.
      // back into the narrow task-info panel), and the AnnotationCanvas
      // ResizeObserver only fires on size changes — so the overlay stays at its
      // fullscreen rect until a manual resize. Recompute the bounds explicitly,
      // which is what that manual resize would have done.
      mainAnnotationCanvas.value?.updateBounds()
      comparisonAnnotationCanvas.value?.updateBounds()
    }, RESIZE_DELAY)
  }
})

// The button bar hides the movie timecode only while its buttons overflow
// it: a fixed player width cannot tell, as the buttons shown depend on the
// role, the task and the full screen.
useBarRoom(buttonBar, buttonBarFiller, [fullScreen])

// Out of full screen, the comments panel only shows for its open modal.
const isCommentModalOpen = computed(() =>
  isModalOpenIn(commentContainer.value?.$el)
)
const isCommentsShown = computed(
  () =>
    !isCommentsHidden.value && (fullScreen.value || isCommentModalOpen.value)
)

// The comments kept for the return of the full screen belong to its task,
// unless a modal of theirs is still open.
watch(
  () => props.task?.id,
  () => {
    if (!fullScreen.value && !isCommentModalOpen.value) {
      isCommentsHidden.value = true
    }
  }
)

const onFullscreenClicked = () => {
  if (fullScreen.value) {
    removeTypeArea()
  } else {
    addTypeArea()
  }
  toggleFullScreen()
}

// Comparison

const onCompareClicked = () => {
  clearFocus()
  if (!isComparing.value) isDrawing.value = false
  toggleComparison()
}

const onResetZoomClicked = () => {
  clearFocus()
  previewViewer.value?.resetZoom()
  comparisonViewer.value?.resetZoom()
  resetPanzoomTransform()
}

const onObjectBackgroundSelected = () => {
  objectBackgroundUrl.value = currentBackground.value?.url
  const enabled = Boolean(objectBackgroundUrl.value)
  isObjectBackground.value = enabled
  isEnvironmentSkybox.value = enabled
}

const isDefaultBackground = background => {
  const defaultId = currentProduction.value?.default_preview_background_file_id
  return defaultId ? background.id === defaultId : background.is_default
}

const setPlayerSpeed = rate => {
  previewViewer.value.setSpeed(rate)
  comparisonViewer.value.setSpeed(rate)
}

// Annotations

const onDeleteClicked = () => {
  clearFocus()
  deleteSelection()
}

const onPencilAnnotateClicked = () => {
  clearFocus()
  if (isDrawing.value) {
    isDrawing.value = false
  } else {
    _resetColor()
    _resetPencil()
    isShapeMode.value = false
    isTyping.value = false
    isEraserModeOn.value = false
    isDrawing.value = true
  }
}

// Eraser is a fourth mutually-exclusive tool. The wrapper clears the
// player-owned mode refs on entry, then delegates the brush swap and the
// isEraserModeOn toggle to the composable.
const onEraseClicked = () => {
  clearFocus()
  if (!isEraserModeOn.value) {
    isDrawing.value = false
    isShapeMode.value = false
    isTyping.value = false
  }
  annotation.onEraseClicked()
}

const onTypeClicked = () => {
  clearFocus()
  if (isTyping.value) {
    isTyping.value = false
  } else {
    // The eraser draws too, with isDrawing off.
    if (fabricCanvas.value) fabricCanvas.value.isDrawingMode = false
    isDrawing.value = false
    isShapeMode.value = false
    isEraserModeOn.value = false
    isTyping.value = true
  }
}

const onShapeModeClicked = () => {
  // toggleShapeMode flips isShapeMode and clears fabricCanvas.isDrawingMode.
  // We also need to clear the PreviewPlayer-owned mode refs.
  toggleShapeMode()
  if (isShapeMode.value) {
    isDrawing.value = false
    isTyping.value = false
    isEraserModeOn.value = false
    if (!isAnnotationsDisplayed.value) isAnnotationsDisplayed.value = true
  }
}

const refreshCanvas = () => {
  clearCanvas()
  if (annotations.value.length > 0) {
    if (isMovie.value || isPicture.value) {
      loadAnnotation()
    }
  }
}

const getAnnotation = time => {
  if (isMovie.value) {
    time = roundToFrame(time, fps.value)
    return annotations.value.find(annotation => {
      return (
        roundToFrame(annotation.time, fps.value) < time + 0.0001 &&
        roundToFrame(annotation.time, fps.value) > time - 0.0001
      )
    })
  } else if (isPicture.value) {
    return annotations.value.find(annotation => annotation.time === 0)
  }
}

const { refresh: refreshOnionSkin } = useOnionSkin({
  isOn: isOnionSkinOn,
  frames: onionSkinFrames,
  currentFrame,
  nbFrames,
  annotations,
  getAnnotationAtFrame: frame => getAnnotation(frame * frameDuration.value),
  loadOnionSkin,
  clearOnionCanvas
})

const getSortedAnnotations = () => {
  const anns = annotations.value
  anns.sort((a, b) => a.time - b.time)
  return anns
}

const getNextAnnotationTime = time => {
  const anns = getSortedAnnotations()
  if (isMovie.value) {
    time = roundToFrame(time, fps.value)
    return anns.find(annotation => {
      return roundToFrame(annotation.time, fps.value) > time + 0.0001
    })
  } else if (isPicture.value) {
    return anns.find(annotation => annotation.time === 0)
  }
}

const getPreviousAnnotationTime = time => {
  const anns = getSortedAnnotations()
  if (isMovie.value) {
    time = roundToFrame(time, fps.value)
    return anns.findLast(annotation => {
      return (
        roundToFrame(annotation.time, fps.value) < time - 1 / fps.value + 0.0001
      )
    })
  } else if (isPicture.value) {
    return anns.find(annotation => annotation.time === 0)
  }
}

const onAnnotationDisplayedClicked = () => {
  clearFocus()
  isAnnotationsDisplayed.value = !isAnnotationsDisplayed.value
}

const saveAnnotations = () => {
  let currentTimeVal = 0
  if (isMovie.value) {
    currentTimeVal = roundToFrame(
      currentFrame.value * frameDuration.value,
      fps.value
    )
  }
  const annotation = getAnnotation(currentTimeVal)
  const newAnnotations = getNewAnnotations(
    currentTimeVal,
    currentFrame.value,
    annotation
  )
  if (!props.readOnly) {
    const preview = currentPreview.value
    if (!notSaved.value) {
      startAnnotationSaving(preview, newAnnotations)
    }
  }
}

// Timeline markers

const areMarkersEditable = computed(
  () => !props.readOnly && !isCurrentUserArtist.value
)

// personMap is a non-reactive store cache: read it when the marker is
// hovered, not in a computed.
const getAnnotationAuthorsLabel = annotation =>
  getAnnotationAuthorIds(annotation)
    .map(personId => store.getters.personMap.get(personId)?.full_name)
    .filter(Boolean)
    .join(', ')

const applyMarkerEdits = edits => {
  if (!edits || props.readOnly) return
  const preview = currentPreview.value
  if (!preview) return
  annotations.value = applyAnnotationEdits(annotations.value, edits, fps.value)
  queueAnnotationEdits(edits)
  if (!notSaved.value) startAnnotationSaving(preview, annotations.value)
  endAnnotationSaving()
  // The playback keeps the editable canvas empty, and loading the drawing
  // of the frame would pause the movie under a player that shows it playing.
  if (!isPlaying.value) {
    clearCanvas()
    loadAnnotation()
  }
}

const getAnnotationAtFrame = frame => getAnnotation(frame * frameDuration.value)

// Drawings of earlier frames held on the current one, on their own
// read-only canvas. While playing, the editable canvas is cleared, so the
// held layer also shows the frame's own held drawings. Repainted only when
// the held objects change: the frame changes at every tick of the playback.
let heldSignature = ''
const refreshHeldAnnotations = (force = false) => {
  const held = isMovie.value
    ? getHeldAnnotationsAtFrame(
        annotations.value,
        currentFrame.value,
        frameDuration.value,
        { includeStart: isPlaying.value }
      )
    : []
  const signature = held
    .map(annotation => annotation.drawing.objects.map(obj => obj.id).join())
    .join('|')
  if (!force && signature === heldSignature) return
  heldSignature = signature
  if (held.length) loadHeldAnnotations(held)
  else clearHeldCanvas()
}

// Undo and redo replay the move on the objects it moved, as they are then:
// a later edit of the drawing is kept.
const onAnnotationMoved = ({ annotation, frame }) => {
  const edits = buildMoveEdits({
    annotation,
    toFrame: frame,
    fps: fps.value,
    userId: userId.value
  })
  if (!edits) return
  const fromFrame = getAnnotationFrame(annotation, frameDuration.value)
  const ids = edits.deletions[0].objects
  const move = (from, to) =>
    applyMarkerEdits(
      buildMoveEdits({
        annotation: getAnnotationAtFrame(from),
        toFrame: to,
        fps: fps.value,
        ids
      })
    )
  applyMarkerEdits(edits)
  pushHistoryAction({
    undo: () => move(frame, fromFrame),
    redo: () => move(fromFrame, frame)
  })
}

const onAnnotationHoldChanged = ({ annotation, holdFrames }) => {
  const previousHolds = getOwnObjectHolds(annotation, userId.value)
  const edits = buildHoldEdits({
    annotation,
    holdFrames,
    fps: fps.value,
    userId: userId.value
  })
  if (!edits) return
  const frame = getAnnotationFrame(annotation, frameDuration.value)
  const ids = Object.keys(previousHolds)
  const hold = value =>
    applyMarkerEdits(
      buildHoldEdits({
        annotation: getAnnotationAtFrame(frame),
        holdFrames: value,
        fps: fps.value,
        ids
      })
    )
  applyMarkerEdits(edits)
  pushHistoryAction({
    undo: () => hold(previousHolds),
    redo: () => hold(holdFrames)
  })
}

const loadAnnotation = annotation => {
  let currentTimeVal = 0
  if (!annotation) {
    if (isMovie.value) {
      currentTimeVal = currentFrame.value * frameDuration.value
    }
    annotation = getAnnotation(currentTimeVal)
    if (!annotation) {
      if (isComparing.value && !isComparisonOverlay.value) {
        loadComparisonAnnotation(currentTimeVal)
      }
      return
    }
  }
  if (isMovie.value && previewViewer.value && isPlaying.value) {
    previewViewer.value.pause()
  }
  clearCanvas()
  loadSingleAnnotation(annotation)
  if (isComparing.value && !isComparisonOverlay.value) {
    loadComparisonAnnotation(currentTimeVal)
  }
}

const loadComparisonAnnotation = time => {
  clearComparisonCanvas()
  previewToCompare.value = resolvePreviewToCompare(previewToCompareId.value)
  let anns = []
  if (previewToCompare.value && previewToCompare.value.annotations) {
    anns = previewToCompare.value.annotations
  }
  let annotation = null
  if (isMovie.value) {
    // Tolerant match like getAnnotation: callers derive `time` from raw
    // frame math while stored times are rounded (legacy ones not even
    // that), so strict float equality mostly missed and the comparison
    // overlay stayed empty.
    const target = roundToFrame(time, fps.value)
    annotation = anns.find(
      a => Math.abs(roundToFrame(a.time, fps.value) - target) < 0.0001
    )
  } else if (isPicture.value) {
    annotation = anns.find(a => a.time === 0)
  }
  if (annotation) {
    loadSingleAnnotationComparison(annotation)
  }
}

const reloadAnnotations = () => {
  annotations.value = []
  if (currentPreview.value.annotations) {
    const anns = []
    if (currentPreview.value.annotations.forEach) {
      currentPreview.value.annotations.forEach(a => {
        if (a.time >= 0) {
          anns.push({ ...a })
        }
      })
    }
    // Legacy entries store unrounded times, so the same frame can exist
    // several times in the saved list; merge them or only one displays.
    annotations.value = mergeAnnotationsByFrame(anns, fps.value).sort(
      (a, b) => a.time - b.time
    )
  } else {
    annotations.value = []
  }
  return annotations.value
}

const getFileFromCanvas = (canvas, filename) => {
  return new Promise(resolve => {
    canvas.toBlob(blob => {
      const file = new File([blob], filename, {
        type: 'image/png',
        lastModified: new Date().getTime()
      })
      return resolve(file)
    })
  })
}

// Resolves false once the player is closed: no viewer is left to read the
// frame from, and the snapshots are of no use anymore.
const extractVideoFrame = (canvas, frame) => {
  return new Promise(resolve => {
    if (!previewViewer.value) {
      resolve(false)
      return
    }
    setCurrentFrame(frame)
    nextTick(() => {
      setTimeout(() => {
        previewViewer.value?.extractFrame(canvas, frame)
        resolve(Boolean(previewViewer.value))
      }, RESIZE_DELAY)
    })
  })
}

// signal: aborted once the attachment dialog closes or goes away
const extractAnnotationSnapshots = async ({
  withLabel = false,
  signal
} = {}) => {
  if (isPicture.value) {
    return extractPicturePreviewSnapshots({ withLabel, signal })
  }
  return extractVideoAnnotationSnapshots({ withLabel, signal })
}

const snapshotIdentity = ({ revision, frame, index } = {}) => ({
  production: currentProduction.value?.name,
  entity: props.task?.entity_name,
  taskType: props.taskTypeMap.get(props.task?.task_type_id)?.name,
  revision,
  frame,
  index
})

const snapshotFilename = identity =>
  buildAnnotationSnapshotFilename(snapshotIdentity(identity))

const snapshotTitle = identity =>
  buildAnnotationSnapshotTitle(snapshotIdentity(identity))

// Video preview: one PNG per annotation, each captured at the
// annotation's frame with its drawing composited on top.
const extractVideoAnnotationSnapshots = async ({
  withLabel = false,
  signal
} = {}) => {
  const files = []
  // The loop below seeks the player around (extractVideoFrame goes through
  // setCurrentFrame), so save the user's frame now to restore it at the end.
  const cur = currentFrame.value
  const sortedAnnotations = annotations.value.sort((a, b) => {
    return parseInt(b.frame) < parseInt(a.frame) ? 1 : -1
  })
  const revision = currentPreview.value?.revision
  // The user can move the player to another file meanwhile: its frames do
  // not go with these annotations.
  const previewId = currentPreview.value?.id
  const isMoved = () => currentPreview.value?.id !== previewId
  for (const annotation of sortedAnnotations) {
    // Stopped once the user closes the dialog or moves the player
    if (!signal?.aborted && !isMoved()) {
      const canvas = document.getElementById('annotation-snapshot')
      const frame = Math.round(
        roundToFrame(annotation.time, fps.value) / frameDuration.value
      )
      if (!(await extractVideoFrame(canvas, frame))) return []
      await copyAnnotationCanvas(canvas, annotation)
      if (withLabel) {
        drawSnapshotTitle(canvas, snapshotTitle({ revision, frame }))
      }
      files.push(
        await getFileFromCanvas(canvas, snapshotFilename({ revision, frame }))
      )
    }
  }
  if (!previewViewer.value) return []
  const hasMoved = isMoved()
  // currentFrame is 0-based here (unlike PlaylistPlayer's 1-based label
  // this restore was copied from): no -1, or the playhead steps back. A
  // player the user moved stays where it is.
  if (!hasMoved) previewViewer.value.setCurrentFrame(cur)
  nextTick(() => {
    // Repaint the annotation of the frame shown: the loop used the live
    // canvas as scratch space, and clearing without reloading left the
    // user's drawing gone until the next frame change.
    clearCanvas()
    loadAnnotation()
  })
  return hasMoved || signal?.aborted ? [] : files
}

// Picture revisions can hold several preview files. Walk them all and
// emit one PNG per picture preview, with that preview's annotations
// composited on top. Switches the displayed preview file in turn to
// reuse the live extract/composite pipeline.
const extractPicturePreviewSnapshots = async ({
  withLabel = false,
  signal
} = {}) => {
  const savedIndex = currentIndex.value
  // The file the snapshots have the player show: the user can move the
  // player to another one meanwhile.
  const shown = { id: currentPreview.value?.id }
  try {
    return await snapshotPicturePreviews(shown, { withLabel, signal })
  } finally {
    // Back to the file of the user, even after a failed snapshot. A closed
    // player has nothing left to show, and one the user moved stays there.
    if (previewViewer.value && currentPreview.value?.id === shown.id) {
      await showPreviewFile(savedIndex)
    }
  }
}

const snapshotPicturePreviews = async (shown, { withLabel, signal }) => {
  const picturePreviews = props.previews
    .map((preview, index) => ({ preview, index: index + 1 }))
    .filter(({ preview }) => isPicturePreview(preview.extension))
  // The snapshots stop once the user closes the dialog, or moves the player
  // to another file.
  const isLeft = () =>
    Boolean(signal?.aborted) || currentPreview.value?.id !== shown.id

  const files = []
  for (const { preview, index } of picturePreviews) {
    if (isLeft()) return []
    if (currentIndex.value !== index) {
      currentIndex.value = index
    }
    shown.id = preview.id
    // The viewer takes the new file at the next render: read before it,
    // the state is still the one of the previous picture.
    await nextTick()
    const isInTime = await waitForPicture(
      () =>
        isLeft() ||
        !previewViewer.value ||
        previewViewer.value.isPictureReady() ||
        previewViewer.value.isPictureUnavailable()
    )
    // Then let the live canvas settle before compositing. Iteration #1
    // often skips the index switch (the user is already on the main
    // preview), but the chain is async (image load -> resetPlayerPositions
    // -> AnnotationCanvas resized -> reloadAnnotations) and composite would
    // otherwise capture an empty live canvas, producing a PNG without any
    // annotation.
    await new Promise(resolve => setTimeout(resolve, 500))
    // Closed meanwhile, like in extractVideoFrame, or left
    if (!previewViewer.value || isLeft()) return []
    // Leave out a picture that cannot load or is still loading: its snapshot
    // would be 0x0, which drawImage refuses. Leave out one that came in after
    // its 10 s too: it did not get the time above to settle.
    if (isInTime && previewViewer.value.isPictureReady()) {
      const canvas = document.getElementById('annotation-snapshot')
      previewViewer.value.extractPicture(canvas)
      await compositeLiveAnnotationsOntoCanvas(canvas)
      if (withLabel) {
        drawSnapshotTitle(
          canvas,
          snapshotTitle({ revision: preview.revision, index })
        )
      }
      files.push(
        await getFileFromCanvas(
          canvas,
          snapshotFilename({ revision: preview.revision, index })
        )
      )
    }
  }
  // Left during the encoding of the last picture
  return isLeft() ? [] : files
}

const showPreviewFile = async index => {
  if (currentIndex.value !== index) {
    currentIndex.value = index
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  // Repaint the current preview's annotation rather than leaving the
  // live canvas cleared (the drawing otherwise vanishes until the next
  // preview change).
  nextTick(() => {
    clearCanvas()
    loadAnnotation()
  })
}

// Concepts

const entityPath = (entity, section) => {
  const episodeId = isTVShow.value ? entity.episode_id || 'main' : null
  return getEntityPath(
    entity.id,
    currentProduction.value.id,
    section,
    episodeId
  )
}

const getLinkedEntities = concept => {
  return concept.entity_concept_links
    .map(id => assetMap.value.get(id))
    .filter(Boolean)
}

// Events

// The playlist modal mounts a PlaylistPlayer above this (still mounted)
// player: while it is open, its instance owns every shortcut.
const isPlayerActive = () => {
  const playlistModal = document.getElementById('temp-playlist-modal')
  const styles = playlistModal && window.getComputedStyle(playlistModal)
  return !styles || styles.display === 'none'
}

const { isAltHeld } = usePreviewShortcuts({
  // Escape is not wired — the browser exits fullscreen on it and the
  // useFullScreen listener picks up the resulting fullscreenchange.
  isActive: isPlayerActive,
  onDelete: () => deleteSelection(),
  onPrevFrame: () => goPreviousFrame(),
  onNextFrame: () => goNextFrame(),
  onFirstFrame: () => goToFirstFrame(),
  onLastFrame: () => goToLastFrame(),
  onPlayPause: () => togglePlayPause(),
  onPrevAnnotation: () => goPreviousDrawing(),
  onNextAnnotation: () => goNextDrawing(),
  onAnnotate: () => {
    if (props.readOnly) return
    container.value.focus()
    pickTool(onPencilAnnotateClicked)
  },
  onErase: () => {
    if (props.readOnly) return
    container.value.focus()
    pickTool(onEraseClicked)
  },
  onUndo: () => {
    if (props.readOnly) return
    undoLastAction()
  },
  onRedo: () => {
    if (props.readOnly) return
    redoLastAction()
  },
  onPrevPreview: () => onPreviousClicked(),
  onNextPreview: () => onNextClicked(),
  onCopy: () => copyAnnotations(),
  // The canvas shows over movies and pictures only: a paste anywhere else
  // would save annotations that nothing shows again.
  onPaste: () => {
    if (!props.readOnly && (isMovie.value || isPicture.value)) {
      pasteAnnotations()
    }
  },
  onToggleOverlay: () => toggleFullOverlay()
})

const { cursor: annotationCursor } = useAnnotationCursor({
  isAltHeld,
  isDrawing,
  isTyping,
  isShapeMode,
  isEraserModeOn,
  pencilWidth
})

const onCommentClicked = () => {
  const height = previewContainer.value.offsetHeight
  isCommentsHidden.value = !isCommentsHidden.value
  if (!isCommentsHidden.value) {
    commentContainer.value.$el.style.height = `${height}px`
  }
  endAnnotationSaving()
  nextTick(() => {
    // Once shown: a hidden box takes no focus.
    if (!isCommentsHidden.value) commentContainer.value?.focusCommentTextarea()
    previewViewer.value?.resize()
    comparisonViewer.value?.resize()
    loadAnnotation()
  })
}

const onModelLoaded = () => {
  is3DAnimation.value = previewViewer.value.get3DAnimations().length > 0
  if (is3DAnimation.value) {
    available3DAnimations.value = previewViewer.value
      .get3DAnimations()
      .map(animation => ({
        label: animation,
        value: animation
      }))
    current3DAnimation.value = available3DAnimations.value[0].value
    isPlaying.value = true
    previewViewer.value.playModelAnimation(current3DAnimation.value)
  }
}

const resetPlayerPositions = () => {
  previewViewer.value?.resize()
  comparisonViewer.value?.resize()
  previewViewer.value?.resetZoom()
  comparisonViewer.value?.resetZoom()
  resetPanzoomTransform()
}

// Debounced: a live window resize (or the fullscreen transition) fires
// this continuously, and each tick cleared and rebuilt the annotation
// objects (async PSStroke deserialization).
const onContainerResized = func.debounce(() => {
  resetPlayerPositions()
  // On a phone the keyboard resizes the player as a note is typed: the
  // reload would end the typing. AnnotationCanvas resizes the canvas once
  // the note is done.
  if (fabricCanvas.value?.getActiveObject()?.isEditing) return
  if (isPicture.value || isMovie.value) loadAnnotation()
}, 200)

const onPreviewLoaded = () => {
  if (isMovie.value) {
    movieDimensions.value = {
      width: currentPreview.value.width,
      height: currentPreview.value.height
    }
    if (isQualitySwitchPending) {
      // The LD/HD reload restarted the decoder at 0 and paused it: put
      // it back where the user was.
      isQualitySwitchPending = false
      previewViewer.value.setCurrentFrame(currentFrame.value)
      if (isPlaying.value) {
        previewViewer.value.play()
        if (comparisonViewer.value && isComparing.value) {
          comparisonViewer.value.play()
        }
      }
    } else {
      setCurrentFrame(0)
      progress.value.updateProgressBar(0)
    }
  }
  // Replay the same sequence that fires on a comparison toggle: it
  // forces a resetPicture/mountVideo round-trip on the viewers, which
  // re-applies the picture style.width/height and reliably triggers
  // the AnnotationCanvas to realign its bounds. Annotation (re)loading
  // is driven from @resized on AnnotationCanvas so it only runs once
  // the annotation canvas has been resized — otherwise scale
  // multipliers would be computed against a stale (or zero) width.
  nextTick(() => {
    resetPlayerPositions()
  })
}

const onMainCanvasResized = () => {
  reloadAnnotations()
  loadAnnotation()
}

const configureEvents = () => {
  window.addEventListener('beforeunload', onWindowsClosed)
}

const removeEvents = () => {
  window.removeEventListener('beforeunload', onWindowsClosed)
}

// Browsing

// A click on the version shown closes the list.
const changeCurrentPreviewFile = previewFileId => {
  if (previewFileId === currentRevisionPreviewId.value) return
  const previewFile = props.lastPreviewFiles.find(p => p.id === previewFileId)
  changeCurrentPreview(previewFile)
}

const changeCurrentPreview = previewFile => {
  finishStroke()
  emit('change-current-preview', previewFile)
}

const onRemovePreviewClicked = () => {
  emit('remove-extra-preview', currentPreview.value)
}

const onValidationStatusClicked = previewFile => {
  const next = { neutral: 'validated', validated: 'rejected' }
  store.dispatch('updatePreviewFileValidationStatus', {
    previewFile,
    status: next[previewFile.validation_status] || 'neutral'
  })
}

// A revision the trash emptied has no file: position 0 would read the file
// before the first one once the player gets a file list again.
const getLastPosition = () => Math.max(props.previews.length, 1)

const onPreviousClicked = () => {
  finishStroke()
  if (currentIndex.value > 1) {
    currentIndex.value--
  } else {
    currentIndex.value = getLastPosition()
  }
}

const onNextClicked = () => {
  finishStroke()
  if (currentIndex.value < props.previews.length) {
    currentIndex.value++
  } else {
    currentIndex.value = 1
  }
}

const displayFirst = () => {
  if (currentIndex.value > 1) currentIndex.value = 1
}

const displayLast = () => {
  currentIndex.value = getLastPosition()
}

// Canvas events (Shift+drag anywhere in the player scrubs the movie
// timeline; the AnnotationCanvas's own click is forwarded for
// drawing-related logic).

const onCanvasMouseMoved = event => {
  if (!isMovie.value || !scrubbing) return
  const x = getClientX(event.e)
  if (x - scrubStartX < 0) {
    goPreviousFrame()
  } else {
    goNextFrame()
  }
  scrubStartX = x
}

const onCanvasClicked = event => {
  if (event.button > 1 && isMovie.value) {
    scrubbing = true
    scrubStartX = getClientX(event)
  }
  return false
}

const onCanvasReleased = () => {
  if (isMovie.value && scrubbing) scrubbing = false
  return false
}

// Shift+drag scrub. Mousedown is captured on the player container so
// fabric never sees the gesture (no stray marquee / brush). Move /
// up listen on the document so the drag survives a cursor that
// leaves the player area. Advances 1 frame per pixel of horizontal
// movement (per-event, not per goNextFrame call) so fast drags scrub
// proportionally instead of crawling at one frame per mouse event.
const onScrubMove = event => {
  if (!scrubbing) return
  const x = event.clientX
  const delta = x - scrubStartX
  if (delta === 0) return
  const newFrame = Math.max(
    0,
    Math.min(nbFrames.value - 1, currentFrame.value + delta)
  )
  if (newFrame !== currentFrame.value) setCurrentFrame(newFrame)
  scrubStartX = x
}

const onScrubEnd = () => {
  scrubbing = false
  document.removeEventListener('mousemove', onScrubMove)
  document.removeEventListener('mouseup', onScrubEnd)
}

const onContainerMouseDown = event => {
  // A click anywhere in the player area pulls focus to the root
  // (tabindex=-1). Canvas / video aren't focusable by default, so
  // without this nudge the activeElement stays on the previously
  // focused textarea — Shift+Tab then thinks the user is "in the
  // comment block" and ping-pongs them back to the player.
  if (event.button === 0) container.value?.focus()
  const isDrawingTool =
    isDrawing.value || isShapeMode.value || isEraserModeOn.value
  if (
    !isMovie.value ||
    !event.shiftKey ||
    event.button !== 0 ||
    isDrawingTool
  ) {
    return
  }
  event.preventDefault()
  event.stopPropagation()
  scrubbing = true
  scrubStartX = event.clientX
  document.addEventListener('mousemove', onScrubMove)
  document.addEventListener('mouseup', onScrubEnd)
}

// Shift+Tab toggles focus between the player area and the comment
// textarea so reviewers can switch from drawing / playback to typing
// (and back) without leaving the keyboard. Plain Tab keeps its
// normal forward-tab behaviour inside the textarea.
const onFocusToggle = event => {
  if (!event.shiftKey || event.key !== 'Tab') return
  // When a ViewPlaylistModal is open on top of the task page, both
  // PlaylistPlayer and PreviewPlayer register this listener on
  // document. Skip if the event's closest player ancestor isn't us —
  // the innermost player wins.
  const closestPlayer = event.target?.closest?.(
    '.preview-player, .playlist-player'
  )
  if (closestPlayer && closestPlayer !== container.value) return
  // An open modal keeps its own Shift+Tab, even the "+" one that the player
  // holds in full screen.
  if (isBehindModal(container.value)) return
  const active = document.activeElement
  if (active?.closest?.('.add-comment')) {
    event.preventDefault()
    event.stopPropagation()
    container.value?.focus()
    return
  }
  // Multiple AddComment instances can co-exist in the DOM (a hidden
  // one in a collapsed side panel, another in the visible one). Pick
  // the first visible & enabled textarea — focus on a hidden one is
  // a no-op and leaves the user stuck where they were.
  // The browser shows the element in full screen alone: a box of the page
  // behind it would take the keys out of sight.
  const root = getFullScreenElement() ?? document
  const commentTextarea = Array.from(
    root.querySelectorAll('.add-comment textarea')
  ).find(ta => ta.offsetParent !== null && !ta.disabled)
  if (!commentTextarea) {
    if (fullScreen.value && isCommentsHidden.value && commentContainer.value) {
      event.preventDefault()
      event.stopPropagation()
      onCommentClicked()
    }
    return
  }
  event.preventDefault()
  event.stopPropagation()
  // Focus synchronously and once more on the next tick to outlast
  // any focus-restoration that fires after our keydown returns.
  commentTextarea.focus()
  setTimeout(() => commentTextarea.focus(), 0)
}

// Revision previews

const onRevisionPreviewSelected = index => {
  finishStroke()
  currentIndex.value = index
}

const onRevisionPreviewDropped = ({ previousIndex, newIndex }) => {
  const preview = props.previews[previousIndex]
  store
    .dispatch('updateRevisionPreviewPosition', {
      previousIndex,
      newIndex,
      revision: currentPreview.value.revision,
      taskId: currentPreview.value.task_id,
      previewId: preview.id
    })
    .catch(console.error)
  emit('previews-order-changed')
  nextTick(() => {
    currentIndex.value = newIndex + 1
  })
}

// A reload under a text being typed ends the typing.
const isValidPreviewModification = (previewId, updatedAt) => {
  return (
    !notSaved.value &&
    !isTypingText() &&
    currentPreview.value &&
    previewId === currentPreview.value.id &&
    !isWriting(updatedAt)
  )
}

// Watchers

watch(current3DAnimation, () => {
  if (is3DModel.value) {
    isPlaying.value = true
    previewViewer.value.playModelAnimation(current3DAnimation.value)
  }
})

watch(currentPreview, (newPreview, oldPreview) => {
  // The stroke the change did not end has no place on the new preview.
  dropStroke()
  endAnnotationSaving()
  // Wipe the fabric canvas before the new preview's annotations are
  // re-loaded — otherwise switching between tasks (or between
  // previews on the same task) leaves the previous task's strokes
  // visible until the new video reaches frame 0.
  clearCanvas()
  // The undo/redo stacks belong to the previous preview: an undo after
  // switching would re-inject a stroke onto the wrong preview.
  resetUndoStacks()
  reloadAnnotations()
  // Only tear comparison down when the revision (preview file) actually
  // changes — sub-previews of the same revision share the revision id, so
  // navigating between them must leave comparison mode running.
  const revisionChanged = newPreview?.revision !== oldPreview?.revision
  if (revisionChanged) {
    isComparing.value = false
  }
  // Reset the frame bookkeeping synchronously. onPreviewLoaded() also
  // sets frame 0, but only once the media-load event fires; until then
  // currentFrame still holds the previous preview's playhead, so a
  // single-frame shortcut (arrow keys) advances from the stale frame
  // even though the timeline already shows frame 0.
  currentFrame.value = 0
  currentTimeRaw.value = 0
  currentTime.value = formatTime(0, fps.value)
  // A sound not ready yet loads nothing that would reset these, and a reload
  // of the same preview keeps its sound loaded.
  if (isSound.value && newPreview?.id !== oldPreview?.id) {
    // Another sound ends the play, as another movie does.
    pause()
    maxDuration.value = '00:00:00:00'
    soundDuration.value = 0
    soundTime.value = 0
  }
  if (isMovie.value) {
    configureVideo()
    pause()
    maxDuration.value = '00:00:00:00'
    isDrawing.value = false
    setTimeout(() => {
      if (previewViewer.value) {
        movieDimensions.value = previewViewer.value.getNaturalDimensions()
        previewViewer.value.resize()
        comparisonViewer.value?.resize()
      }
    }, RESIZE_DELAY)
  } else if (isPicture.value) {
    pause()
    isDrawing.value = false
    refreshCanvas()
    setTimeout(() => {
      previewViewer.value?.resize()
      comparisonViewer.value?.resize()
    }, RESIZE_DELAY)
  } else if (is3DModel.value) {
    previewViewer.value?.resize()
  }
  nextTick(() => {
    if (previewViewer.value && previewViewer.value.isBroken) {
      clearCanvas()
    }
  })
  // A real revision change drops the comparison target, as closing does:
  // kept, it loads its movie in the hidden viewer. Opening the comparison
  // picks a new one. Sub-preview steps keep the user's selection.
  if (revisionChanged) {
    taskTypeId.value = ''
  }
  isOrdering.value =
    props.previews.length > 1 &&
    localPreferences.getPreference('player:ordering') !== 'false'
})

watch(
  () => currentPreview.value?.revision,
  () => {
    endAnnotationSaving()
    currentIndex.value = lastIndex <= props.previews.length ? lastIndex || 1 : 1
  }
)

watch(currentIndex, () => {
  lastIndex = currentIndex.value
})

// isAssetsLoading, isShotsLoading: the assetMap and shotMap caches are not
// reactive, re-read them when their list finishes loading. nbFrames: keeps
// the unset handle-out fallback on the clip end once the real movie
// duration is known.
watch(
  [
    () => props.task,
    currentIndex,
    nbFrames,
    () => store.getters.isAssetsLoading,
    () => store.getters.isShotsLoading,
    // An extra preview's trim, saved here or by another user.
    () => currentPreview.value?.handle_in,
    () => currentPreview.value?.handle_out
  ],
  () => resetHandles(),
  { immediate: true }
)

// Keep the compared sub-preview aligned with the main one; when the compared
// revision has fewer sub-previews, stay on its last one.
watch(currentIndex, () => {
  if (!isComparing.value || comparisonPreviewLength.value <= 0) return
  comparisonPreviewIndex.value = Math.min(
    currentIndex.value - 1,
    comparisonPreviewLength.value - 1
  )
})

watch(previewToCompare, () => {
  comparisonPreviewIndex.value = 0
  nextTick(() => {
    previewViewer.value?.resize()
    comparisonViewer.value?.resize()
  })
})

watch(previewToCompareId, () => {
  nextTick(() => {
    if (comparisonViewer.value) comparisonViewer.value.pause()
    previewToCompare.value = resolvePreviewToCompare(previewToCompareId.value)
    if (isComparing.value) {
      syncComparisonViewer()
      setTimeout(() => {
        syncComparisonViewer()
      }, SYNC_DELAY)
      pause()
      if (isPicture.value) {
        loadComparisonAnnotation(0)
      }
    }
  })
})

watch(taskTypeId, () => {
  resetPreviewFileMap()
  setDefaultComparisonPreview()
})

// The comparison lookup map is non-reactive and was only rebuilt on
// task-type changes: switching tasks in TaskInfo (same task type id) or
// receiving a new revision left it resolving stale preview files, which
// blanked the comparison viewer. Rebuild it whenever the payload changes.
watch(
  () => props.entityPreviewFiles,
  () => {
    resetPreviewFileMap()
    if (previewToCompareId.value) {
      previewToCompare.value = resolvePreviewToCompare(previewToCompareId.value)
      // A colleague may have deleted the revision compared, or the last one
      // of its task type. The store also empties the list while the one of
      // another shot or asset loads.
      if (!previewToCompare.value) setDefaultComparisonPreview()
      if (!previewToCompareId.value) setDefaultComparisonTaskType()
    } else if (isComparing.value) {
      // On with nothing to compare: the list was empty when the comparison
      // stayed on or Alt+O turned it on, or its task type holds only the
      // revision shown. Any new list, a refresh included, picks a revision,
      // of the same task type when it has another one.
      if (taskTypeId.value) setDefaultComparisonPreview()
      if (!previewToCompareId.value) setDefaultComparisonTaskType()
    }
  }
)

watch(isComparing, () => {
  endAnnotationSaving()
  if (!isComparing.value) {
    if (comparisonViewer.value) comparisonViewer.value.pause()
    taskTypeId.value = ''
    previewToCompareId.value = ''
  }
  nextTick(() => {
    resetPlayerPositions()
  })
})

watch(
  () => props.light,
  () => {
    endAnnotationSaving()
    previewViewer.value?.resize()
    comparisonViewer.value?.resize()
  }
)

watch(
  () => props.extraWide,
  () => {
    endAnnotationSaving()
    previewViewer.value?.resize()
    comparisonViewer.value?.resize()
  }
)

watch(isDrawing, () => {
  setAnnotationDrawingMode(isDrawing.value)
  if (isDrawing.value) {
    isAnnotationsDisplayed.value = true
  }
})

watch(isOrdering, () => {
  nextTick(() => {
    previewViewer.value?.resize()
    comparisonViewer.value?.resize()
  })
})

watch(isTyping, () => {
  if (isTyping.value) {
    isAnnotationsDisplayed.value = true
  }
  const clickarea =
    canvasWrapper.value?.getElementsByClassName('upper-canvas')[0]
  if (!clickarea) return
  if (isTyping.value) {
    clickarea.addEventListener('dblclick', addText)
  } else {
    clickarea.removeEventListener('dblclick', addText)
  }
})

watch([currentFrame, isPlaying, isMovie], () => refreshHeldAnnotations())
watch(annotations, () => refreshHeldAnnotations(true))

watch(isAnnotationsDisplayed, () => {
  if (!isAnnotationsDisplayed.value) {
    isDrawing.value = false
    if (isEraserModeOn.value) onEraseClicked()
  }
})

// The right can go while a tool is on, with the previews of another task or
// a new department or role of the viewer: a tool left on would draw what
// nothing saves.
watch(
  () => props.readOnly,
  () => {
    if (!props.readOnly) return
    if (isDrawing.value) onPencilAnnotateClicked()
    else if (isTyping.value) onTypeClicked()
    else if (isEraserModeOn.value) onEraseClicked()
    else if (isShapeMode.value) onShapeModeClicked()
  }
)

watch(isComparisonOverlay, () => {
  nextTick(() => {
    previewViewer.value?.resize()
    comparisonViewer.value?.resize()
  })
})

// Drive the comparison viewer's underlying panzoom from the main one so
// both stay visually synced. The annotation canvases pick up the
// transform directly via their panzoom-transform prop.
watch(panzoomTransform, transform => {
  if (isComparing.value) {
    comparisonViewer.value?.setPanZoom(
      transform.x,
      transform.y,
      transform.scale
    )
  }
})

watch(speed, () => {
  const rates = [0.25, 0.5, 1, 1.5, 2]
  const rate = rates[speed.value - 1]
  setPlayerSpeed(rate)
})

watch(volume, () => {
  previewViewer.value?.setVolume(volume.value)
  localPreferences.setPreference('player:volume', volume.value)
  // The playlist player shares both keys, and may store its mute from a modal
  // open over this one.
  localPreferences.setPreference('player:muted', isMuted.value)
})

// The viewers reload their source on a quality switch: onPreviewLoaded then
// restores the frame instead of resetting it.
let isQualitySwitchPending = false
watch(isHd, () => {
  if (isMovie.value) isQualitySwitchPending = true
})

// Persist through a watcher: ButtonSound drives isMuted via v-model.
watch(isMuted, () => {
  localPreferences.setPreference('player:muted', isMuted.value)
  // An unmute may give back the volume the player already has, which stores
  // nothing: the 0 of the mute would come back on the next visit.
  if (!isMuted.value) {
    localPreferences.setPreference('player:volume', volume.value)
  }
})

// Lifecycle

onMounted(() => {
  // A render that threw leaves every template ref null: Vue mounts a comment
  // node in its place and still runs this hook. The render error is already
  // reported, so skip the wiring instead of failing a second time.
  if (!container.value) return

  configureEvents()

  resetPreviewFileMap()
  initPreferences()

  resetPencilConfiguration()
  if (is3DModel.value) {
    currentBackground.value =
      productionBackgrounds.value.find(isDefaultBackground) || null
    onObjectBackgroundSelected()
  }

  // The mute goes through isMuted: a 0 set here outlived the unmute, which
  // gives back the volume the player already has. A muted visit leaves aside
  // the stored volume, the 0 the mute set; unmuted, a stored 0 is what such
  // an unmute left before it stored its volume, and the default stands in.
  if (!isMuted.value) {
    volume.value =
      localPreferences.getIntPreference('player:volume', volume.value) ||
      volume.value
  }
  previewViewer.value?.setVolume(volume.value)

  reloadAnnotations()
  loadAnnotation()

  // Zoom-pan inputs are always active on the main viewer. The
  // comparison viewer's panzoom stays paused (set by setupPanZoom in
  // PictureViewer/VideoViewer) so it can only mirror the main
  // viewer's transform through the panzoom-changed sync.
  previewViewer.value?.resumeZoom()

  containerResizeObserver = new ResizeObserver(onContainerResized)
  containerResizeObserver.observe(container.value)

  window.addEventListener('resize', onWindowResize)
  // Capture phase so Shift+Tab is intercepted before the textarea's
  // own keydown handlers (Ctrl+Enter, etc.) or any nested listener
  // can stop propagation and swallow it.
  document.addEventListener('keydown', onFocusToggle, true)
  previewContainer.value?.addEventListener('mousedown', onContainerMouseDown, {
    capture: true
  })
})

onBeforeUnmount(() => {
  endAnnotationSaving()
  removeEvents()
  window.removeEventListener('resize', onWindowResize)
  document.removeEventListener('keydown', onFocusToggle, true)
  previewContainer.value?.removeEventListener(
    'mousedown',
    onContainerMouseDown,
    { capture: true }
  )
  document.removeEventListener('mousemove', onScrubMove)
  document.removeEventListener('mouseup', onScrubEnd)
  containerResizeObserver?.disconnect()
  containerResizeObserver = null
  onContainerResized.cancel()
  realignComparisonCanvasLater.cancel()
})

// Player API (passed to TaskInfo via :player prop)

const playerApi = computed(() => ({
  currentPreview: currentPreview.value,
  notSaved: notSaved.value,
  extractAnnotationSnapshots,
  isValidPreviewModification,
  reloadAnnotations,
  loadAnnotation
}))

// Expose

const resize = () => previewViewer.value?.resize()

defineExpose({
  currentPreview,
  extractAnnotationSnapshots,
  setCurrentFrame,
  getCurrentFrame,
  getCurrentTime,
  displayFirst,
  displayLast,
  focus,
  notSaved,
  pause,
  play,
  reloadAnnotations,
  resize,
  saveAnnotations,
  loadAnnotation,
  onCanvasMouseMoved,
  onCanvasReleased,
  isValidPreviewModification,
  confirmAnnotationsSaved,
  restoreFailedAnnotations
})
</script>

<style lang="scss" scoped>
.loading-background {
  width: 100%;
  height: 100%;
  background: black;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.spinner {
  margin: auto;
}

// A held drawing belongs to an earlier frame and cannot be selected on the
// frame shown: dimmed, it does not pass for a drawing of that frame. The
// playback shows it plain, as the hold is there to leave time to read it.
.is-ghost {
  opacity: 0.5;
}

.annotation-movie {
  margin: auto;
  width: 100%;
}

.preview-viewer {
  width: 100%;
  text-align: center;
  background: $dark-grey-2;
  border-radius: 0;
}

.buttons {
  background: $dark-grey-2;
  border-radius: 0 0 var(--player-radius) var(--player-radius);
  font-variant-numeric: tabular-nums;
  height: 32px;
  padding: 0 var(--space-1);
  position: relative;
}

// Out of fullscreen the comparison panel lives in a separate dock so
// it can't push the buttons row out of layout. It floats just under
// .buttons, over whatever sits underneath the player.
.comparison-dock {
  background: $dark-grey-2;
  border: 1px solid $dark-grey-strong;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-md);
  left: 0;
  padding: var(--space-1) var(--space-3);
  position: absolute;
  right: 0;
  top: calc(100% + var(--space-1));
  z-index: 5;
}

.buttons :deep(.button) {
  background: $dark-grey-2;
  border-radius: var(--radius-md);
  color: $light-grey-2;
  border: 0;
  height: 26px;
  margin: 0;
  // (no size here: useBarRoom would measure a button on its way)
  transition:
    background var(--duration-fast) ease,
    color var(--duration-fast) ease;
}

// The bar still lacks room without the time of the movie (see useBarRoom):
// its separators go, and its buttons close up.
.buttons.lacks-more-room {
  padding: 0;

  :deep(.separator) {
    display: none;
  }

  :deep(.button) {
    padding-left: 7px;
    padding-right: 7px;
  }
}

// As tall as the bar for a finger
@media (pointer: coarse) {
  .buttons :deep(.button) {
    height: 32px;
  }
}

.buttons :deep(.background-combo) {
  max-width: 300px;

  .combo {
    max-width: 100%;
  }
}

.buttons :deep(.button.active),
.buttons :deep(.background-combo.active .icon) {
  color: var(--selectable-accent);
}

.buttons :deep(.button:hover) {
  background: var(--background-tag-button);
}

.buttons :deep(.comparison-button) {
  margin-left: var(--space-4);
}

.previous-preview-file {
  padding: 1px 8px;
  margin-right: var(--space-1);
  border: 1px solid $grey;
  border-radius: 50%;
  cursor: pointer;
  color: $grey;
}

.current-preview-file {
  padding: 1px 8px;
  margin-right: var(--space-1);
  border: 1px solid $grey;
  border-radius: 50%;
  cursor: pointer;
  color: white;
  background: $purple-strong;
  transition: var(--duration-slow) background ease;
}

.buttons :deep(.button.ml1) {
  margin-left: var(--space-4);
}

.preview-viewer {
  background: $dark-grey-stronger;
}

.center {
  display: flex;
  justify-content: center;
  align-items: center;
}

.preview-player {
  background: $dark-grey-light;
  // Container query anchor so child components (PlayerPlaybackBar etc.)
  // can react to the player's own width rather than the viewport.
  container-name: preview-player;
  container-type: inline-size;
  display: flex;
  flex-direction: column;
  --player-radius: var(--radius-md);
  border-radius: var(--player-radius);
  box-shadow: var(--shadow-md);
  min-height: 200px;

  // Square on the whole screen: its corners would show what is behind.
  &.is-full-screen {
    --player-radius: 0;
  }

  // Code alone focuses the whole player, for its shortcuts: a ring around it
  // would flash after each comment posted from the keyboard.
  &:focus {
    outline: none;
  }

  // WebKit lays a fixed element out in the size container holding it: the
  // comments modal kept out of full screen would show in the player box.
  &.keeps-comment-modal {
    container-type: normal;
  }

  .preview {
    position: relative;
    align-items: flex-start;
    background: transparent;
    display: flex;
    justify-content: center;

    .button {
      padding: var(--space-5);
      transition: background var(--duration-slow) ease;

      &:hover {
        background: $dark-grey-lightest;
      }
    }
  }
}

.revision-previews {
  overflow-x: auto;
  height: 140px;
  padding-left: 10px;
  padding-top: 10px;
  border-radius: 0 0 var(--player-radius) var(--player-radius);
  box-shadow: inset 0 0 10px 1px #0008;
  align-items: flex-start;

  .flexrow-item.revision-preview {
    margin-right: 0;
  }
}

.preview-viewer,
.comparison-preview-viewer {
  flex: 1 1 0;
  overflow: hidden;
}

.preview-viewer {
  z-index: 1;
}

.comparison-preview-viewer {
  z-index: 2;
}

.comparison-video {
  min-width: 0;
  max-height: 100%;
  object-fit: contain;
  align-self: center;
}

// Per-viewer annotation slot. The annotation canvases used to sit
// directly under .preview-container, so a panned overlay in one viewer
// could only be clipped at the outermost container — in side-by-side
// comparison mode that meant it spilled into the other viewer. Each
// slot now covers just its viewer's screen area and clips at that
// edge. pointer-events: none lets clicks fall through to whatever is
// underneath; the canvas inside keeps its own pointer-events: auto
// for drawing.
.annotation-slot {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  pointer-events: none;

  &.side-by-side {
    width: 50%;
  }
}

.comparison-slot {
  left: 50%;
  width: 50%;
}

.separator {
  background: $dark-grey-2;
}

// The name gives way first on a narrow full screen: the buttons after it
// stay on the screen.
.entity-name {
  color: $light-grey;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.task-info-column {
  min-width: 450px;
  max-width: 450px;
  overflow-y: auto;
  height: 90vh;

  // Out of full screen, it only keeps its open modal, which is fixed on the
  // screen whatever the size of the panel.
  &.is-collapsed {
    max-height: 0;
    max-width: 0;
    min-width: 0;
  }
}

.preview-container {
  border-radius: var(--player-radius) var(--player-radius) 0 0;
  position: relative;
  overflow: hidden;
  // Horizontal drags inside the player (Shift+drag scrub, Alt+drag pan)
  // would otherwise let Chrome's two-finger swipe navigate back / forward
  // and drop any unsaved comment — issue #1700.
  overscroll-behavior-x: contain;

  // The fingers navigate the media there: the page must not scroll or zoom
  // under them, and iOS must not select, open its menu, or start a drag
  // under a held finger.
  &.touch-navigation {
    touch-action: none;
    -webkit-touch-callout: none;
    user-select: none;

    :deep(img) {
      -webkit-user-drag: none;
    }
  }
}

.viewers {
  display: flex;
}

.tags {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 10px;
  padding: var(--space-4);
  margin-left: 0;
  font-weight: 500;
  letter-spacing: 1px;

  .tag {
    transition: transform var(--duration-fast) linear;

    a {
      display: inline-flex;
      gap: var(--space-4);
      line-height: normal;
    }

    .action {
      border-radius: 50%;
      display: none;
      height: 14px;
      width: 14px;
      line-height: 8px;
    }

    &:hover {
      transform: scale(1.1);

      .action {
        display: inline-block;
      }
    }
  }
}

#annotation-snapshot {
  display: none;
}
</style>
