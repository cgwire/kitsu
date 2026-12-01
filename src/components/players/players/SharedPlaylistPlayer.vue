<template>
  <div
    class="shared-player playlist-player"
    :class="{
      'bars-hidden': isOnlyMediaShown,
      phone: isPhone,
      'phone-full-screen': isPhoneFullScreen,
      'phone-landscape': isPhoneLandscape
    }"
    ref="container"
  >
    <shared-playlist-header
      :current-entity-display-name="currentEntityDisplayName"
      :entity-count="entityList.length"
      :guest-display-name="guestDisplayName"
      :guest-id="guestId"
      :playing-entity-index="playingEntityIndex"
      :playlist-name="playlistName"
      :project-name="projectName"
      :zip-url="zipUrl"
      @logout="emit('logout')"
      @next-entity="nextEntity"
      @previous-entity="previousEntity"
      v-if="!isPhoneFullScreen"
    />

    <div class="player-row">
      <div class="player-area">
        <div
          class="video-container"
          :class="{ 'touch-navigation': isTouchNavigationEnabled }"
          ref="videoContainer"
          @contextmenu.prevent
          @pointerdown.capture="onMediaPointerDown"
        >
          <multi-video-viewer
            ref="rawPlayer"
            class="raw-player"
            :entities="entityList"
            :current-preview-index="currentPreviewIndex"
            :is-repeating="isRepeating"
            :muted="isMuted"
            :panzoom="true"
            :url-prefix="sharedApiPrefix"
            @entity-change="onEntityChange"
            @frame-update="onFrameUpdate"
            @max-duration-update="onMaxDurationUpdate"
            @panzoom-changed="onPanzoomChanged"
            @panzoom-ready="onPanzoomReady"
            @play-failed="onMediaPlayFailed"
            @play-next="onPlayNext"
            @video-loaded="onVideoLoaded"
            v-show="isMovie && !loading"
          />

          <picture-viewer
            ref="picturePlayer"
            :big="true"
            :default-height="pictureHeight"
            :full-screen="false"
            :light="false"
            :margin-bottom="0"
            :preview="currentPreview"
            :url-prefix="sharedApiPrefix"
            high-quality
            @panzoom-changed="onPanzoomChanged"
            v-show="isPicture && !loading"
          />

          <sound-viewer
            ref="soundPlayer"
            :file-name="currentPreviewFileName"
            :is-muted="isMuted"
            :preview-url="downloadUrl"
            :volume="volume"
            @duration-changed="onSoundDurationChanged"
            @play-ended="onPlayNext"
            @play-failed="onMediaPlayFailed"
            @time-update="onSoundTimeUpdate"
            v-if="isSound && !loading"
          />

          <object-viewer :preview-url="modelUrl" v-if="isModel && !loading" />

          <pdf-viewer
            :default-height="0"
            :preview="currentPreview"
            :url-prefix="sharedApiPrefix"
            v-if="isPdf && !loading"
          />

          <markdown-viewer
            :default-height="0"
            :preview="currentPreview"
            :url-prefix="sharedApiPrefix"
            v-if="isMarkdown && !loading"
          />

          <diff-viewer
            :default-height="0"
            :preview="currentPreview"
            :url-prefix="sharedApiPrefix"
            v-if="isDiff && !loading"
          />

          <div
            class="other-file"
            v-if="isOtherFile && !loading && currentPreview"
          >
            <a
              class="other-file-link"
              :href="downloadUrl"
              :download="downloadFileName"
              target="_blank"
              rel="noopener"
            >
              <download-icon class="icon" :size="20" />
              <span>{{ $t('share.download_preview') }}</span>
              <span class="other-file-extension">.{{ extension }}</span>
            </a>
          </div>

          <!-- Hidden, not unmounted, on the other files: it holds the unsaved
          strokes of each file and the answer of a save still running. -->
          <shared-annotation-overlay
            ref="annotationOverlay"
            :annotations="currentAnnotations"
            :current-frame="currentFrameNumber"
            :frame-duration="frameDuration"
            :guest-id="guestId"
            :is-editable="isOverlayEditable"
            :is-picture="isPicture"
            :is-playing="isPlaying"
            :movie-dimensions="overlayDimensions"
            :panzoom-transform="panzoomTransform"
            :preview-file-id="currentPreview?.id || ''"
            :token="token"
            @saved="onAnnotationsSaved"
            v-show="isMovie || isPicture"
            v-if="!loading"
          />

          <div class="loading-background" v-if="loading">
            <spinner />
          </div>

          <p
            class="has-text-centered mt2 no-preview"
            v-if="!loading && !currentPreview"
          >
            {{ $t('share.no_preview') }}
          </p>
        </div>
      </div>

      <shared-comments-panel
        :token="token"
        :guest-id="guestId"
        :current-task-id="currentTaskId"
        :can-comment="canComment"
        :current-frame="currentFrameNumber"
        :entity="currentEntity || {}"
        :is-movie="isMovie"
        @status-changed="onStatusChanged"
        @time-code-clicked="onTimeCodeClicked"
        v-if="!isCommentsHidden && token"
      />
    </div>

    <video-progress
      ref="videoProgressRef"
      class="video-progress pull-bottom"
      :annotations="currentAnnotations"
      :background-url="darkTimesliderUrl"
      :empty="!isMovie"
      :frame-duration="frameDuration"
      :is-full-mode="false"
      :is-full-screen="false"
      :movie-dimensions="movieDimensions"
      :nb-frames="nbFrames"
      :handle-in="-1"
      :handle-out="-1"
      :preview-id="currentPreview ? currentPreview.id : ''"
      :url-prefix="sharedApiPrefix"
      @progress-changed="onProgressChanged"
      v-show="!!currentPreview"
    />

    <shared-playlist-button-bar
      :can-comment="canComment"
      :current-frame-display="currentFrameDisplay"
      :current-preview-index="currentPreviewIndex"
      :current-time-formatted="currentTimeFormatted"
      :entity-preview-length="currentEntityPreviewLength"
      :guest-id="guestId"
      :is-full-screen="isFullScreen || isPhoneFullScreen"
      :is-movie="isMovie"
      :is-picture="isPicture"
      :is-playing="isPlaying"
      :is-sound="isSound"
      :max-duration-formatted="maxDurationFormatted"
      :nb-frames-display="nbFramesDisplay"
      :phone="isPhone"
      :token="token"
      v-model:is-annotating="isAnnotating"
      v-model:is-comments-hidden="isCommentsHidden"
      v-model:is-entities-hidden="isEntitiesHidden"
      v-model:is-muted="isMuted"
      v-model:is-repeating="isRepeating"
      v-model:volume="volume"
      @next-preview="onNextPreviewClicked"
      @pause="pause"
      @play="play"
      @previous-preview="onPreviousPreviewClicked"
      @reset-zoom="onResetZoom"
      @toggle-full-screen="toggleFullScreen"
    />

    <playlist-progress
      :entity-list="entityListForProgress"
      :fps="fps"
      :frame-duration="frameDuration"
      :is-full-screen="false"
      :nb-frames="nbFrames"
      :playlist-duration="playlistDuration"
      :playlist-progress="currentPlaylistProgress"
      :playlist-shot-position="playlistShotPosition"
      :url-prefix="sharedApiPrefix"
      @progress-playlist-changed="onProgressPlaylistChanged"
      v-if="entityList.length > 1 && playlistDuration > 0"
    />

    <div
      :class="{
        'playlisted-entities': true,
        flexrow: true,
        hidden: isEntitiesHidden
      }"
      ref="playlistedEntities"
      @wheel="onEntitiesWheel"
    >
      <div
        class="flexrow-item has-text-centered playlisted-wrapper"
        :data-entity-index="index"
        :key="entity.id ? `${entity.id}-${entity.preview_file_id}` : index"
        v-for="(entity, index) in entityList"
      >
        <playlisted-entity
          :entity="entity"
          :index="index"
          :is-playing="playingEntityIndex === index"
          :read-only="true"
          :url-prefix="sharedApiPrefix"
          @play-click="selectEntity"
        />
      </div>
    </div>
  </div>
</template>

<script setup>
import { DownloadIcon } from 'lucide-vue-next'
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
  watchEffect
} from 'vue'
import { useStore } from 'vuex'

import darkTimesliderUrl from '@/assets/background/video-timeslider-dark.png'
import { usePanzoomSync } from '@/composables/panzoom'
import { usePhoneLayout } from '@/composables/phoneLayout'
import { useMediaKind } from '@/composables/players/mediaKind'
import { isAltLetter } from '@/composables/players/previewShortcuts'
import { useTouchNavigation } from '@/composables/players/touchNavigation'
import { usePlayerTransport } from '@/composables/players/transport'
import { undoRedoCommand } from '@/lib/keyboard'
import { mergeAnnotationsByFrame } from '@/lib/players/annotation'
import {
  DEFAULT_FPS,
  floorToFrame,
  formatTime,
  formatToTimecode
} from '@/lib/video'

import SharedAnnotationOverlay from '@/components/players/annotations/SharedAnnotationOverlay.vue'
import SharedPlaylistButtonBar from '@/components/players/bars/SharedPlaylistButtonBar.vue'
import SharedPlaylistHeader from '@/components/players/headers/SharedPlaylistHeader.vue'
import PlaylistedEntity from '@/components/players/players/PlaylistedEntity.vue'
import PlaylistProgress from '@/components/players/progress/PlaylistProgress.vue'
import VideoProgress from '@/components/players/progress/VideoProgress.vue'
import SharedCommentsPanel from '@/components/players/sides/SharedCommentsPanel.vue'
import DiffViewer from '@/components/players/viewers/DiffViewer.vue'
import MarkdownViewer from '@/components/players/viewers/MarkdownViewer.vue'
import MultiVideoViewer from '@/components/players/viewers/MultiVideoViewer.vue'
import ObjectViewer from '@/components/players/viewers/ObjectViewer.vue'
import PdfViewer from '@/components/players/viewers/PdfViewer.vue'
import PictureViewer from '@/components/players/viewers/PictureViewer.vue'
import SoundViewer from '@/components/players/viewers/SoundViewer.vue'
import Spinner from '@/components/widgets/Spinner.vue'

// A finger that moved further was panning, not tapping.
const TAP_TOLERANCE = 10

const store = useStore()
const { panzoomTransform, onPanzoomChanged, resetPanzoomTransform } =
  usePanzoomSync()
const { isPhone, isPhoneLandscape } = usePhoneLayout()
const { isMuted, isPlaying, isRepeating } = usePlayerTransport()

// Props / Emits
// --------------------------------------------------------------------------

const props = defineProps({
  canComment: { type: Boolean, default: false },
  canDownload: { type: Boolean, default: false },
  entities: { type: Array, default: () => [] },
  guestId: { type: String, default: '' },
  loading: { type: Boolean, default: false },
  playlist: { type: Object, default: () => ({}) },
  token: { type: String, default: '' }
})

const emit = defineEmits(['logout'])

// State
// --------------------------------------------------------------------------

const annotationOverlay = ref(null)
const container = ref(null)
const videoContainer = ref(null)
// Height available for the picture viewer: it must fill the same area the
// annotation overlay fits into (the whole .video-container), otherwise a
// fixed height left the image small and pushed annotations below it.
const pictureHeight = ref(600)
const currentFrameNumber = ref(0)
const currentPlaylistProgress = ref(0)
const currentPreviewIndex = ref(0)
const isAnnotating = ref(false)
const isCommentsHidden = ref(false)
const isEntitiesHidden = ref(isPhoneLandscape.value)
const isFullScreen = ref(false)
const isPhoneFullScreen = ref(false)
const isPhoneFullScreenBarsShown = ref(false)
const maxDuration = ref(0)
const movieDimensions = ref({ width: 0, height: 0 })
const picturePlayer = ref(null)
const playingEntityIndex = ref(0)
const playlistedEntities = ref(null)
const rawPlayer = ref(null)
const soundPlayer = ref(null)
// Zou keeps no duration for a sound: it comes from the decoded file.
const soundDuration = ref(0)
const soundTime = ref(0)
const videoProgressRef = ref(null)
const volume = ref(100)

// Tracks whether the very first entity has been auto-loaded after mount.
// Plain `let`, not a ref: only used by the watchers below.
let firstEntityLoaded = false

// requestAnimationFrame id for the picture playback timer (null when idle).
let picturePlayFrame = null

// Frame of its slot clicked on the playlist bar for a sound not decoded yet.
let pendingSoundFrame = null

// Where and on which element each pointer on the media landed. A gesture
// with two of them is no tap, until the last one lifts.
const mediaPointerStarts = new Map()
let isMediaPinch = false
let panelsBeforePhoneFullScreen = null
let pictureResizeObserver = null
let playerResizeTimeout = null

// Computed
// --------------------------------------------------------------------------

// Drawing needs the pencil and the undo at hand.
const isOnlyMediaShown = computed(
  () =>
    isPhoneLandscape.value &&
    isPhoneFullScreen.value &&
    !isPhoneFullScreenBarsShown.value &&
    !isAnnotating.value
)

const entityList = computed(() => props.entities || [])

const playlistName = computed(() => props.playlist?.name || '')
const projectName = computed(() => props.playlist?.project_name || '')

const sharedApiPrefix = computed(() =>
  props.token ? `/api/shared/playlists/${props.token}` : ''
)

const fps = computed(
  () => parseFloat(props.playlist?.project_fps) || DEFAULT_FPS
)
const frameDuration = computed(
  () => Math.round((1 / fps.value) * 10000) / 10000
)

const currentEntity = computed(() => entityList.value[playingEntityIndex.value])
const currentTaskId = computed(
  () => currentEntity.value?.preview_file_task_id || ''
)

const currentEntityDisplayName = computed(() => {
  const entity = currentEntity.value
  if (!entity) return ''
  const parent = entity.parent_name || ''
  const name = entity.name || ''
  if (parent && name) return `${parent} / ${name}`
  return parent || name
})

const guestDisplayName = computed(() => {
  const user = store.getters.user
  if (!user?.is_guest) return ''
  return `${user.first_name || ''} ${user.last_name || ''}`.trim()
})

const currentPreview = computed(() => {
  const entity = currentEntity.value
  if (!entity) return null
  if (currentPreviewIndex.value === 0) {
    return {
      id: entity.preview_file_id,
      original_name: entity.preview_file_original_name,
      extension: entity.preview_file_extension,
      task_id: entity.preview_file_task_id,
      revision: entity.preview_file_revision,
      width: entity.preview_file_width,
      height: entity.preview_file_height,
      annotations: entity.preview_file_annotations || [],
      duration: entity.preview_file_duration || 0
    }
  }
  return entity.preview_file_previews?.[currentPreviewIndex.value - 1]
})

// The link shares no revision list: the name comes with the shot fields.
const currentPreviewFileName = computed(() => {
  const preview = currentPreview.value
  return preview?.original_name
    ? `${preview.original_name}.${preview.extension}`
    : ''
})

// Legacy annotations store unrounded times, so the same frame can exist as
// several entries; the players only ever match the first one, which hides
// the others (and makes a newly drawn+saved annotation look lost when an
// old entry sits on the same frame). Merge them onto the frame grid, exactly
// like the studio PreviewPlayer, so old + new annotations all render.
const currentAnnotations = computed(() => {
  const anns = (currentPreview.value?.annotations || []).filter(
    a => a.time >= 0
  )
  return mergeAnnotationsByFrame(anns, fps.value).sort(
    (a, b) => a.time - b.time
  )
})

// Number of preview files attached to the current entity (main preview +
// its alternate previews / sub-previews). Used to drive the sub-preview
// navigation just like the studio player.
const currentEntityPreviewLength = computed(() => {
  const entity = currentEntity.value
  if (!entity?.preview_file_previews) return 0
  return entity.preview_file_previews.length + 1
})

const extension = computed(() => currentPreview.value?.extension || '')
const {
  isDiff,
  isFile,
  isMarkdown,
  isModel,
  isMovie,
  isPdf,
  isPicture,
  isSound
} = useMediaKind(extension)
const isOtherFile = computed(() => !!currentPreview.value && isFile.value)

const downloadUrl = computed(() => {
  if (!currentPreview.value) return ''
  if (props.token) {
    return `/api/shared/playlists/${props.token}/preview-files/${currentPreview.value.id}/download`
  }
  return `/api/pictures/originals/preview-files/${currentPreview.value.id}/download`
})

const downloadFileName = computed(() => {
  const entityName = currentEntity.value?.name || 'preview'
  return extension.value ? `${entityName}.${extension.value}` : entityName
})

const zipUrl = computed(() =>
  props.canDownload ? `/api/shared/playlists/${props.token}/download/zip` : ''
)

const modelUrl = computed(() => {
  if (!currentPreview.value) return ''
  const base = sharedApiPrefix.value || '/api'
  return `${base}/pictures/originals/preview-files/${currentPreview.value.id}.${extension.value}`
})

const overlayDimensions = computed(() => {
  if (isPicture.value) {
    return {
      width: currentPreview.value?.width || 0,
      height: currentPreview.value?.height || 0
    }
  }
  return movieDimensions.value
})

const isOverlayEditable = computed(
  () => props.canComment && !!props.guestId && isAnnotating.value
)

// Two fingers pan and zoom the media, over the drawing too. One finger
// draws in draw mode, or pans.
const isTouchNavigationEnabled = computed(
  () => isMovie.value || isPicture.value
)

const nbFrames = computed(() => {
  if (isSound.value) return Math.round(soundDuration.value * fps.value)
  if (isPicture.value) return pictureFrameCount()
  // The preview duration first, like the studio player: the decoder
  // duration floored to the frame plus the Chromium offset read one frame
  // more on the same clip.
  const isChromium = !!window.chrome
  const change = isChromium ? frameDuration.value : 0
  const duration =
    currentPreview.value?.duration ||
    (maxDuration.value > 0 ? maxDuration.value + change : 0)
  if (duration > 0) return Math.round(duration * fps.value)
  return 0
})

const currentFrameDisplay = computed(() =>
  String(Math.max(currentFrameNumber.value, 0) + 1).padStart(3, '0')
)
const nbFramesDisplay = computed(() =>
  String(nbFrames.value || 0).padStart(3, '0')
)
const currentTimeFormatted = computed(() =>
  isSound.value
    ? formatTime(soundTime.value, fps.value)
    : formatToTimecode(currentFrameNumber.value, fps.value)
)
const maxDurationFormatted = computed(() =>
  isSound.value
    ? formatTime(soundDuration.value, fps.value)
    : formatToTimecode(nbFrames.value, fps.value)
)

const playlistFrameData = computed(() => {
  const position = {}
  const startDurationByIndex = []
  const nbFramesByIndex = []
  const entitiesWithStart = []
  let duration = 0
  let currentFrame = 0
  const fpsValue = fps.value
  const defaultPictureFrames = Math.round(2 * fpsValue)

  entityList.value.forEach((entity, index) => {
    const entityNbFrames =
      Math.round((entity.preview_file_duration || 0) * fpsValue) ||
      entity.preview_nb_frames ||
      defaultPictureFrames
    const startDuration = (currentFrame + 1) / fpsValue
    startDurationByIndex[index] = startDuration
    nbFramesByIndex[index] = entityNbFrames
    entitiesWithStart.push({ ...entity, start_duration: startDuration })
    for (let i = 0; i < entityNbFrames; i++) {
      position[currentFrame + i] = {
        index,
        name: entity.name,
        extension: entity.preview_file_extension,
        start: startDuration,
        width: entity.preview_file_width,
        height: entity.preview_file_height,
        id: entity.preview_file_id
      }
    }
    currentFrame += entityNbFrames
    duration += entityNbFrames / fpsValue
  })
  return {
    playlistShotPosition: position,
    playlistDuration: duration,
    startDurationByIndex,
    nbFramesByIndex,
    entitiesWithStart
  }
})

const playlistShotPosition = computed(
  () => playlistFrameData.value.playlistShotPosition
)
const playlistDuration = computed(
  () => playlistFrameData.value.playlistDuration
)
const entityListForProgress = computed(
  () => playlistFrameData.value.entitiesWithStart
)

// Functions: playback
// --------------------------------------------------------------------------

const play = () => {
  isPlaying.value = true
  if (isSound.value) soundPlayer.value?.play()
  else if (isPicture.value) playPicture()
  else rawPlayer.value?.play()
}

const pause = () => {
  isPlaying.value = false
  stopPicturePlayback()
  if (isSound.value) soundPlayer.value?.pause()
  else rawPlayer.value?.pause()
}

const togglePlay = () => (isPlaying.value ? pause() : play())

// Picture playback: the picture viewer (not MultiVideoViewer, which is
// movie-only) shows the image, and a timer advances the playlist after the
// image's frame budget elapses, mirroring the studio player's playPicture.
// Matches playlistFrameData so a picture is shown for the same span the
// playlist-progress bar allots to it.
const pictureFrameCount = () =>
  currentEntity.value?.preview_nb_frames || Math.round(2 * fps.value)

const stopPicturePlayback = () => {
  if (picturePlayFrame !== null) cancelAnimationFrame(picturePlayFrame)
  picturePlayFrame = null
}

// A movie that cannot be read keeps its slot on the strip.
const isBrokenMovie = () => isMovie.value && rawPlayer.value?.isBroken

const playPicture = () => {
  stopPicturePlayback()
  const total = isBrokenMovie() ? currentSlotFrames() : pictureFrameCount()
  let startFrame = currentFrameNumber.value
  if (startFrame >= total - 1) startFrame = 0
  const baseline = performance.now() - (startFrame / fps.value) * 1000
  const step = () => {
    if (
      !isPlaying.value ||
      !(isPicture.value || isSound.value || isBrokenMovie())
    ) {
      return
    }
    const frame = Math.floor(
      ((performance.now() - baseline) / 1000) * fps.value
    )
    if (frame >= total) {
      advancePlaylist()
      return
    }
    onFrameUpdate(frame)
    picturePlayFrame = requestAnimationFrame(step)
  }
  picturePlayFrame = requestAnimationFrame(step)
}

// Play whatever preview is currently selected, by type. Used when stepping
// to the next sub-preview of the same entity during playback (a movie
// sub-preview is a different file, so it must be (re)loaded first).
const playCurrentPreview = () => {
  if (!isPlaying.value) return
  if (isSound.value) soundPlayer.value?.play()
  else if (isPicture.value) playPicture()
  else {
    rawPlayer.value?.loadEntity(playingEntityIndex.value, 0)
    nextTick(() => rawPlayer.value?.play())
  }
}

// Advance playback: step through the current entity's sub-previews one by
// one, then move to the next entity. Used when a movie ends or an image's
// display time elapses.
const advancePlaylist = () => {
  const previewCount = Math.max(currentEntityPreviewLength.value, 1)
  if (currentPreviewIndex.value < previewCount - 1) {
    currentPreviewIndex.value += 1
    currentFrameNumber.value = 0
    pendingSoundFrame = null
    nextTick(playCurrentPreview)
    return
  }
  const next = playingEntityIndex.value + 1
  if (next >= entityList.value.length) {
    pause()
    return
  }
  selectEntity(next)
}

const selectEntity = index => {
  if (index < 0 || index >= entityList.value.length) return
  const wasPlaying = isPlaying.value
  // Move the index before pausing: rawPlayer.pause() emits a synchronous
  // `frame-update` carrying the *previous* entity's current frame, and
  // onFrameUpdate uses playingEntityIndex to map the frame back onto
  // currentPlaylistProgress. With the old index still in place the
  // cursor was being snapped to the start of the previously selected
  // shot.
  const previousUrl = downloadUrl.value
  playingEntityIndex.value = index
  currentPreviewIndex.value = 0
  currentFrameNumber.value = 0
  // The viewer keeps the previous sound until it reloads on the next tick.
  // It does not reload the same file, which starts again instead, as a movie
  // does.
  pendingSoundFrame = null
  if (downloadUrl.value !== previousUrl) {
    soundDuration.value = 0
    soundTime.value = 0
  } else if (isSound.value) {
    soundPlayer.value?.setCurrentTime(0)
  }
  // Snap the global playlist marker to the new entity right away so the
  // cursor jumps on the first click without waiting for the new video
  // to load and emit its first frame-update.
  const startDuration = playlistFrameData.value.startDurationByIndex[index]
  if (typeof startDuration === 'number' && playlistDuration.value > 0) {
    currentPlaylistProgress.value = startDuration
  }
  pause()
  rawPlayer.value?.loadEntity(index)
  // Pausing the previous movie sent its frame to the bars, and a movie that
  // cannot be read would hold its slot from there.
  if (isPicture.value || isMovie.value) onFrameUpdate(0)
  if (wasPlaying) nextTick(play)
}

const previousEntity = () => selectEntity(playingEntityIndex.value - 1)
const nextEntity = () => selectEntity(playingEntityIndex.value + 1)

// Functions: sub-previews & zoom
// --------------------------------------------------------------------------

// A frame clicked on a sound not decoded yet is no frame of another file.
const onPreviousPreviewClicked = () => {
  const length = currentEntityPreviewLength.value
  if (length <= 1) return
  const index = currentPreviewIndex.value - 1
  currentPreviewIndex.value = index < 0 ? length - 1 : index
  pendingSoundFrame = null
}

const onNextPreviewClicked = () => {
  const length = currentEntityPreviewLength.value
  if (length <= 1) return
  const index = currentPreviewIndex.value + 1
  currentPreviewIndex.value = index > length - 1 ? 0 : index
  pendingSoundFrame = null
}

// The movie viewer creates its panzoom instance paused (panzoomActive
// starts false in MultiVideoViewer); like the studio player we resume it
// as soon as the instance is ready so pan/zoom is always available. The
// picture viewer is live by default and needs no resume.
const onPanzoomReady = () => {
  rawPlayer.value?.resumePanZoom?.()
}

// The "loupe" button mirrors the studio player: it resets the zoom rather
// than toggling a mode (pan/zoom on the media stays available at all times).
const onResetZoom = () => {
  rawPlayer.value?.resetPanZoom?.()
  picturePlayer.value?.resetPanZoom?.()
  resetPanzoomTransform()
}

const getMainViewer = () => {
  if (isMovie.value) return rawPlayer.value
  if (isPicture.value) return picturePlayer.value
  return null
}

useTouchNavigation({
  container: videoContainer,
  surfaces: () => [annotationOverlay.value?.overlay, getMainViewer()?.$el],
  overlay: () => annotationOverlay.value?.overlay,
  isAnnotating: isOverlayEditable,
  isEnabled: isTouchNavigationEnabled,
  panBy: (dx, dy) => getMainViewer()?.panBy(dx, dy),
  zoomAt: (clientX, clientY, ratio) =>
    getMainViewer()?.zoomAt(clientX, clientY, ratio)
})

// A sound has no frames of its own: the keys step it by a frame of the
// playlist, up to the start of its last frame like a movie.
const seekSoundFrame = frame => {
  const lastFrame = nbFrames.value - 1
  if (lastFrame < 0) return
  const target = Math.min(Math.max(frame, 0), lastFrame)
  soundPlayer.value?.setCurrentTime(target / fps.value)
}

// The tolerance keeps a time read back from a frame seek on that frame.
const currentSoundFrame = () => Math.floor(soundTime.value * fps.value + 0.001)

const goPreviousFrame = () => {
  if (isSound.value) {
    seekSoundFrame(currentSoundFrame() - 1)
    return
  }
  if (!rawPlayer.value) return
  const previousFrame = currentFrameNumber.value - 1
  if (previousFrame < 0) return
  rawPlayer.value.goPreviousFrame()
  onFrameUpdate(previousFrame)
}

const goNextFrame = () => {
  if (isSound.value) {
    seekSoundFrame(currentSoundFrame() + 1)
    return
  }
  if (!rawPlayer.value) return
  const nextFrame = currentFrameNumber.value + 1
  if (nbFrames.value > 0 && nextFrame >= nbFrames.value) return
  rawPlayer.value.goNextFrame()
  onFrameUpdate(nextFrame)
}

const goToFrame = frame => {
  if (isSound.value) {
    seekSoundFrame(frame)
    return
  }
  rawPlayer.value?.setCurrentFrame(frame)
  onFrameUpdate(frame)
}

const loadFirstEntity = () => {
  if (firstEntityLoaded) return
  if (entityList.value.length > 0 && rawPlayer.value) {
    firstEntityLoaded = true
    rawPlayer.value.loadEntity(0)
  }
}

// Functions: fullscreen / sound
// --------------------------------------------------------------------------

const isDocumentFullScreen = () =>
  Boolean(document.fullscreenElement || document.webkitIsFullScreen)

// iPhones cannot put an element full screen: phones fill the page with the
// media instead, and get their panels back on the way out.
const togglePhoneFullScreen = () => {
  if (isPhoneFullScreen.value) {
    isCommentsHidden.value = panelsBeforePhoneFullScreen.isCommentsHidden
    isEntitiesHidden.value = panelsBeforePhoneFullScreen.isEntitiesHidden
    isPhoneFullScreen.value = false
  } else {
    panelsBeforePhoneFullScreen = {
      isCommentsHidden: isCommentsHidden.value,
      isEntitiesHidden: isEntitiesHidden.value
    }
    isCommentsHidden.value = true
    isEntitiesHidden.value = true
    isPhoneFullScreenBarsShown.value = false
    isPhoneFullScreen.value = true
  }
}

// Captured: the finger gestures stop these events on their way to the
// media. They stop the release of a finger on the window, where the other
// listeners still hear it.
const onMediaPointerDown = event => {
  // A primary pointer lands with no other of its kind down: a pointer still
  // noted on an element that left the page can have lost its release with
  // it. Only those go: Firefox can also call a finger landing beside
  // another primary (before 126, and on Android per bug 1909197).
  if (event.isPrimary) {
    mediaPointerStarts.forEach(({ target }, pointerId) => {
      if (!target.isConnected) mediaPointerStarts.delete(pointerId)
    })
  }
  // A pointer landing with none noted starts a new gesture.
  if (mediaPointerStarts.size === 0) isMediaPinch = false
  mediaPointerStarts.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY,
    target: event.target
  })
  if (mediaPointerStarts.size > 1) isMediaPinch = true
}

// The start of a lifted pointer, unless it took part in a pinch.
const releaseMediaPointer = event => {
  const start = mediaPointerStarts.get(event.pointerId)
  mediaPointerStarts.delete(event.pointerId)
  return isMediaPinch ? null : start
}

const onMediaPointerUp = event => {
  const start = releaseMediaPointer(event)
  if (!videoContainer.value?.contains(event.target)) return
  if (!isPhoneLandscape.value || !isPhoneFullScreen.value) return
  if (isAnnotating.value || !start) return
  const isTap =
    Math.abs(event.clientX - start.x) < TAP_TOLERANCE &&
    Math.abs(event.clientY - start.y) < TAP_TOLERANCE
  if (isTap) {
    isPhoneFullScreenBarsShown.value = !isPhoneFullScreenBarsShown.value
  }
}

const onMediaPointerCancel = event => {
  releaseMediaPointer(event)
}

const toggleFullScreen = async () => {
  if (isPhone.value) {
    togglePhoneFullScreen()
    return
  }
  if (isDocumentFullScreen()) {
    await (document.exitFullscreen?.() || document.webkitCancelFullScreen?.())
  } else if (container.value) {
    await (container.value.requestFullscreen?.() ||
      container.value.webkitRequestFullScreen?.())
  }
}

const onFullScreenChange = () => {
  isFullScreen.value = isDocumentFullScreen()
}

// Functions: player events
// --------------------------------------------------------------------------

const onEntityChange = index => {
  playingEntityIndex.value = index
}

const onFrameUpdate = rawFrameNumber => {
  const frameNumber = Math.round(Number(rawFrameNumber) || 0)
  currentFrameNumber.value = frameNumber
  videoProgressRef.value?.updateProgressBar(frameNumber)
  const startDuration =
    playlistFrameData.value.startDurationByIndex[playingEntityIndex.value]
  if (typeof startDuration === 'number' && playlistDuration.value > 0) {
    currentPlaylistProgress.value =
      startDuration + frameNumber / (fps.value || DEFAULT_FPS)
  }
}

const onProgressChanged = frameNumber => {
  // The sound tells its new time back, and onSoundTimeUpdate moves the bars.
  if (isSound.value) {
    soundPlayer.value?.setCurrentTime(frameNumber / fps.value)
    return
  }
  if (isPicture.value) {
    onFrameUpdate(frameNumber)
    if (isPlaying.value) playPicture()
    return
  }
  if (!isMovie.value) return
  rawPlayer.value?.setCurrentFrame(frameNumber)
  onFrameUpdate(frameNumber)
}

const onProgressPlaylistChanged = frameNumber => {
  const position = playlistShotPosition.value[frameNumber]
  if (!position) return
  const { index, start } = position
  // start carries the strip's +1 slot convention ((firstGlobalFrame + 1)
  // / fps): compensate like the studio player, or every strip click
  // seeks one frame early.
  const localFrame = Math.max(
    Math.round(frameNumber - start * fps.value) + 1,
    0
  )
  if (index !== playingEntityIndex.value) {
    selectEntity(index)
    if (isSound.value) seekSoundToSlotFrame(localFrame)
    else nextTick(() => rawPlayer.value?.setCurrentFrame(localFrame))
  } else if (isSound.value) {
    seekSoundToSlotFrame(localFrame)
  } else {
    rawPlayer.value?.setCurrentFrame(localFrame)
  }
}

// The playlist bar gives a sound the fixed slot of an entity without
// duration: the sound is spread over it.
const currentSlotFrames = () =>
  playlistFrameData.value.nbFramesByIndex[playingEntityIndex.value] || 0

const seekSoundToSlotFrame = frame => {
  const slotFrames = currentSlotFrames()
  if (soundDuration.value && slotFrames) {
    soundPlayer.value?.setCurrentTime(
      (frame / slotFrames) * soundDuration.value
    )
  } else {
    pendingSoundFrame = frame
  }
}

const onSoundDurationChanged = duration => {
  soundDuration.value = duration
  // 0 on each load, a sub-preview included.
  if (!duration) soundTime.value = 0
  if (duration && pendingSoundFrame !== null) {
    const frame = pendingSoundFrame
    pendingSoundFrame = null
    seekSoundToSlotFrame(frame)
  }
}

const onSoundTimeUpdate = time => {
  if (!isSound.value) return
  soundTime.value = time
  videoProgressRef.value?.updateProgressBar(time * fps.value)
  const startDuration =
    playlistFrameData.value.startDurationByIndex[playingEntityIndex.value]
  if (typeof startDuration === 'number' && soundDuration.value) {
    currentPlaylistProgress.value =
      startDuration +
      ((time / soundDuration.value) * currentSlotFrames()) / fps.value
  }
}

const onPlayNext = () => {
  if (!isPlaying.value) return
  // Repeat loops the current movie like the studio player; without this
  // the toggle did nothing (the viewer's own trim loop is inactive here).
  if (isRepeating.value && isMovie.value) {
    rawPlayer.value?.playNext()
    return
  }
  if (isRepeating.value && isSound.value) {
    soundPlayer.value?.play()
    return
  }
  // Step through sub-previews first, then the next entity (handles images
  // too, which MultiVideoViewer's own playNext would skip).
  advancePlaylist()
}

// A media that cannot be read keeps its slot like a picture, then the
// playlist moves on.
const onMediaPlayFailed = () => {
  if (isPlaying.value) playPicture()
}

const onVideoLoaded = () => {
  const dimensions = rawPlayer.value?.getNaturalDimensions?.() || {}
  movieDimensions.value = {
    width: dimensions.width || 0,
    height: dimensions.height || 0
  }
  // Push the frame the movie stands on so the video-progress cursor sits on
  // it and the annotation overlay renders its annotations right away (the
  // viewer doesn't emit a frame-update until playback starts). It is not
  // always the first one: a click on the playlist bar seeks the movie, and
  // the other decoder sends this event too when it preloads the next movie.
  if (!isPlaying.value) onFrameUpdate(rawPlayer.value?.getCurrentFrame() || 0)
}

const onMaxDurationUpdate = duration => {
  maxDuration.value = duration ? floorToFrame(duration, fps.value) : 0
}

const onTimeCodeClicked = ({ versionRevision, frame }) => {
  if (!isMovie.value) return
  // The link shares a single version: a timecode of another one would seek
  // the shared movie to a frame that belongs to a version the guest can't see.
  const revision = currentEntity.value?.preview_file_revision
  if (parseInt(versionRevision, 10) !== revision) return
  const frameNumber = Math.max(parseInt(frame, 10) || 0, 0)
  rawPlayer.value?.setCurrentFrame(frameNumber)
  onFrameUpdate(frameNumber)
}

// The answer goes to the file saved: the guest may have moved to another file
// or shot while the request ran.
const onAnnotationsSaved = (annotations, previewFileId) => {
  entityList.value.forEach(entity => {
    if (entity.preview_file_id === previewFileId) {
      entity.preview_file_annotations = annotations
    }
    const preview = entity.preview_file_previews?.find(
      ({ id }) => id === previewFileId
    )
    if (preview) preview.annotations = annotations
  })
}

const onStatusChanged = ({ taskStatusId, color }) => {
  const entity = currentEntity.value
  if (!entity || !taskStatusId || !color) return
  entity.task_status_id = taskStatusId
  entity.task_status_color = color
}

// Functions: entity strip
// --------------------------------------------------------------------------

const onEntitiesWheel = event => {
  if (playlistedEntities.value) {
    playlistedEntities.value.scrollLeft += event.deltaY
  }
}

const scrollPlayingEntityIntoView = () => {
  const stripContainer = playlistedEntities.value
  if (!stripContainer || stripContainer.classList.contains('hidden')) return
  const target = stripContainer.querySelector(
    `[data-entity-index="${playingEntityIndex.value}"]`
  )
  if (!target) return
  const containerRect = stripContainer.getBoundingClientRect()
  const targetRect = target.getBoundingClientRect()
  const targetCenter = targetRect.left + targetRect.width / 2
  const containerCenter = containerRect.left + containerRect.width / 2
  stripContainer.scrollTo({
    left: stripContainer.scrollLeft + (targetCenter - containerCenter),
    behavior: 'smooth'
  })
}

// Tell the embedded video player its container size has changed: dispatch
// a resize synchronously so flex layout recomputes, then let the DOM paint
// before asking the raw player to re-measure.
const triggerPlayerResize = () => {
  window.dispatchEvent(new Event('resize'))
  clearTimeout(playerResizeTimeout)
  playerResizeTimeout = setTimeout(() => {
    rawPlayer.value?.resetHeight?.()
    window.dispatchEvent(new Event('resize'))
  }, 50)
}

const updatePictureHeight = () => {
  const el = videoContainer.value
  if (el?.clientHeight) pictureHeight.value = el.clientHeight
}

// Functions: keyboard
// --------------------------------------------------------------------------

const onKeyDown = event => {
  if (['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return

  const stop = () => {
    event.preventDefault()
    event.stopPropagation()
  }

  // Left unconsumed, the browser's own undo rewinds the guest's comment draft
  // instead of the last stroke. Swallow every variant whatever the state, this
  // player having no redo; only the undo itself needs an annotating overlay.
  // Matching rules live in undoRedoCommand.
  const undoRedo = undoRedoCommand(event)
  if (undoRedo) {
    stop()
    if (undoRedo === 'undo' && isAnnotating.value) {
      annotationOverlay.value?.undo()
    }
    return
  }

  // Entity navigation reuses isAltLetter (shared with usePreviewShortcuts)
  // so Alt+J/K match identically here. Arrows below stay event.code-only:
  // no letter glyph to worry about.
  if (isAltLetter(event, 'KeyJ', 'j')) {
    stop()
    previousEntity()
    return
  }
  if (isAltLetter(event, 'KeyK', 'k')) {
    stop()
    nextEntity()
    return
  }

  switch (event.code) {
    case 'Space':
      stop()
      togglePlay()
      break
    case 'ArrowLeft':
      stop()
      if (event.altKey) previousEntity()
      else goPreviousFrame()
      break
    case 'ArrowRight':
      stop()
      if (event.altKey) nextEntity()
      else goNextFrame()
      break
    case 'Home':
      goToFrame(0)
      break
    case 'End':
      if (nbFrames.value > 0) goToFrame(nbFrames.value - 1)
      break
  }
}

// Watchers
// --------------------------------------------------------------------------

watchEffect(() => {
  if (!firstEntityLoaded && entityList.value.length > 0 && rawPlayer.value) {
    nextTick(loadFirstEntity)
  }
})

watch(
  () => entityList.value.length,
  newLength => {
    if (newLength > 0) loadFirstEntity()
  }
)

watch(volume, newVolume => {
  nextTick(() => rawPlayer.value?.setVolume(newVolume))
})

watch(isCommentsHidden, triggerPlayerResize)

watch(isPhoneFullScreen, triggerPlayerResize)

watch(isPhone, phone => {
  if (!phone && isPhoneFullScreen.value) togglePhoneFullScreen()
  triggerPlayerResize()
})

// a rotation lays the phone out again: the strip folds in landscape
watch(isPhoneLandscape, isLandscape => {
  if (isPhoneFullScreen.value) togglePhoneFullScreen()
  isEntitiesHidden.value = isLandscape
  triggerPlayerResize()
})

watch(isEntitiesHidden, hidden => {
  triggerPlayerResize()
  if (!hidden) nextTick(scrollPlayingEntityIntoView)
})

watch(playingEntityIndex, () => nextTick(scrollPlayingEntityIntoView))

// Reset pan/zoom whenever the displayed preview changes (entity or
// sub-preview) so annotations stay aligned with the freshly-reset media.
watch(
  () => currentPreview.value?.id,
  () =>
    nextTick(() => {
      const target = isMovie.value ? rawPlayer.value : picturePlayer.value
      target?.resetPanZoom?.()
      resetPanzoomTransform()
    })
)

// Lifecycle
// --------------------------------------------------------------------------

onMounted(() => {
  window.addEventListener('keydown', onKeyDown, false)
  window.addEventListener('pointerup', onMediaPointerUp, true)
  window.addEventListener('pointercancel', onMediaPointerCancel, true)
  document.addEventListener('fullscreenchange', onFullScreenChange)
  document.addEventListener('webkitfullscreenchange', onFullScreenChange)
  updatePictureHeight()
  if (window.ResizeObserver && videoContainer.value) {
    pictureResizeObserver = new ResizeObserver(updatePictureHeight)
    pictureResizeObserver.observe(videoContainer.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('pointerup', onMediaPointerUp, true)
  window.removeEventListener('pointercancel', onMediaPointerCancel, true)
  document.removeEventListener('fullscreenchange', onFullScreenChange)
  document.removeEventListener('webkitfullscreenchange', onFullScreenChange)
  pictureResizeObserver?.disconnect()
  clearTimeout(playerResizeTimeout)
  stopPicturePlayback()
})
</script>

<style lang="scss" scoped>
// Theme

.shared-player {
  --accent: #7c5cff;
  --accent-soft: rgba(124, 92, 255, 0.16);
  --border-soft: rgba(255, 255, 255, 0.06);
  --border-strong: rgba(255, 255, 255, 0.12);
  --surface: #14141a;
  --surface-inset: #0e0e13;
  --surface-raised: #1d1d26;
  --text: #f4f5fa;
  --text-muted: rgba(244, 245, 250, 0.6);

  background:
    radial-gradient(
      120% 120% at 10% -10%,
      rgba(124, 92, 255, 0.12) 0%,
      transparent 45%
    ),
    radial-gradient(
      100% 100% at 90% 110%,
      rgba(255, 120, 180, 0.08) 0%,
      transparent 50%
    ),
    var(--surface);
  color: var(--text);
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

// Layout & containers

.loading-background {
  align-items: center;
  background: black;
  display: flex;
  height: 100%;
  justify-content: center;
  width: 100%;
}

.no-preview {
  color: var(--text-muted);
}

.other-file {
  align-items: center;
  display: flex;
  height: 100%;
  justify-content: center;
  padding: 2em;
  width: 100%;
}

.other-file-link {
  align-items: center;
  background: var(--surface-raised);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  color: var(--text);
  display: inline-flex;
  font-size: 0.95em;
  font-weight: 500;
  gap: 0.6em;
  padding: 0.8em 1.4em;
  transition:
    background 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &:hover {
    background: var(--accent-soft);
    border-color: rgba(124, 92, 255, 0.55);
    box-shadow: 0 8px 22px rgba(124, 92, 255, 0.32);
    color: var(--text);
  }
}

.other-file-extension {
  color: var(--text-muted);
  font-size: 0.85em;
  text-transform: uppercase;
}

.player-area {
  align-items: center;
  background: black;
  display: flex;
  flex: 1 1 0;
  justify-content: center;
  min-height: 0;
  min-width: 0;
  overflow: hidden;
}

.player-row {
  align-items: stretch;
  display: flex;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  position: relative;
}

.playlisted-entities {
  align-items: flex-start;
  background: var(--surface-inset);
  border-top: 1px solid var(--border-soft);
  flex-shrink: 0;
  height: 200px;
  min-height: 200px;
  overflow-x: auto;
  padding: 0.6em 0.4em 0.3em 0.6em;
  scrollbar-color: rgba(255, 255, 255, 0.1) transparent;
  scrollbar-width: thin;

  &.hidden {
    display: none;
  }

  :deep(.entity-title) {
    color: var(--text);
    font-size: 0.85em;
    font-weight: 500;
    letter-spacing: 0.01em;
  }

  :deep(.playlisted-entity) {
    background: var(--surface-raised);
    border: 1px solid var(--border-soft);
    border-radius: 12px;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25);
    cursor: pointer;
    padding: 0.4em;
    position: relative;
    transition:
      background 0.25s ease,
      border-color 0.25s ease,
      box-shadow 0.25s ease,
      transform 0.25s ease;

    > * {
      position: relative;
      z-index: 1;
    }

    &::after {
      background: linear-gradient(
        135deg,
        rgba(124, 92, 255, 0.35) 0%,
        rgba(255, 120, 180, 0.2) 100%
      );
      border-radius: 12px;
      content: '';
      inset: 0;
      opacity: 0;
      pointer-events: none;
      position: absolute;
      transition: opacity 0.25s ease;
      z-index: 0;
    }

    &.playing {
      border: 1px solid rgba(124, 92, 255, 0.55);
      box-shadow:
        0 0 0 2px rgba(124, 92, 255, 0.18),
        0 6px 22px rgba(124, 92, 255, 0.25);
    }

    &:hover {
      background: #22222e;
      border-color: rgba(124, 92, 255, 0.45);
      box-shadow:
        0 0 0 1px rgba(124, 92, 255, 0.25),
        0 14px 32px rgba(124, 92, 255, 0.28),
        0 6px 18px rgba(0, 0, 0, 0.45);
      transform: translateY(-2px) scale(1.015);

      &::after {
        opacity: 0.1;
      }
    }
  }

  :deep(.playlisted-entity:hover .thumbnail-wrapper img) {
    transform: scale(1.03);
  }

  :deep(.preview-meta) {
    color: var(--text-muted);
    font-size: 0.78em;

    .revision {
      color: var(--text);
      font-weight: 600;
    }
  }

  :deep(.thumbnail-picture) {
    background-color: #000 !important;
    border-color: transparent !important;
  }

  :deep(.thumbnail-wrapper) {
    background: #000;
    border-radius: 8px;
    overflow: hidden;

    img {
      border-radius: 8px;
      transition: transform 0.35s ease;
    }
  }

  :deep(span.thumbnail-empty) {
    background-color: #000;
    // a black box in both themes: the dark shimmer band suits it
    --thumbnail-shimmer: rgba(255, 255, 255, 0.12);
  }
}

.raw-player {
  margin-right: 0;
  max-height: 100%;
  max-width: 100%;
  // The movie canvas centers via `margin: auto`, which doesn't apply to an
  // inline canvas on desktop (only the mobile media query made the wrapper a
  // flex box), so the video stuck to the left. Center it here too.
  align-items: center;
  display: flex;
  justify-content: center;
}

.video-container {
  align-items: center;
  display: flex;
  height: 100%;
  justify-content: center;
  position: relative;
  width: 100%;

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

.video-progress {
  flex-shrink: 0;
  width: 100%;
}

// :deep overrides on the shared player

.shared-player :deep(progress),
.shared-player :deep(progress[value]::-webkit-progress-bar) {
  background-color: transparent;
  border: 0;
}

.shared-player :deep(progress::-moz-progress-bar) {
  background-color: rgba(124, 92, 255, 0.75);
  opacity: 1;
}

.shared-player :deep(progress::-webkit-progress-value) {
  background-color: rgba(124, 92, 255, 0.75);
  opacity: 1;
}

.shared-player :deep(.annotation-mark) {
  background: #ff578c;
  border-radius: 3px;
  box-shadow: 0 0 0 2px rgba(255, 87, 140, 0.25);
}

.shared-player :deep(.frame-number) {
  background: var(--surface-raised);
  border: 1px solid var(--border-strong);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  color: var(--text);
}

.shared-player :deep(.handle-in),
.shared-player :deep(.handle-out) {
  background: rgba(14, 14, 19, 0.85);
  color: var(--text-muted);
  opacity: 1;
}

.shared-player :deep(.handle-in::after),
.shared-player :deep(.handle-out::before) {
  background: var(--accent);
}

// Use the PlaylistProgress component's own styling (same look as the studio
// player); only keep the layout bit so the bar isn't squeezed in the guest's
// flex column.
.shared-player :deep(.playlist-progress) {
  flex-shrink: 0;
}

// Phones (see usePhoneLayout). Portrait: one scrolling column, the compact
// entity strip on top and the comments under the bars. Landscape: the
// comments beside the media. The in-page full screen hides both panels.

.shared-player.phone .playlisted-entities {
  flex: none;
  height: auto;
  min-height: 0;
  padding-bottom: 0.4em;

  .playlisted-wrapper {
    flex: none;
    margin-right: 0.5em;
  }

  // one size for every card, whatever the title or the picture ratio
  :deep(.playlisted-entity) {
    min-width: 0;
    width: 100px;
  }

  // the thumbnail sizes itself inline
  :deep(.thumbnail-picture) {
    height: 50px !important;
    max-width: none !important;
    object-fit: cover;
    width: 100% !important;
  }

  :deep(.entity-title) {
    max-width: none;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  :deep(.preview-meta) {
    display: none;
  }
}

.shared-player.phone:not(.phone-landscape):not(.phone-full-screen) {
  overflow-y: auto;

  // the row of the media and the comments hands its children to the column
  .player-row {
    display: contents;
  }

  // 16/9 of the screen width: Safari 14 has no aspect-ratio
  .player-area {
    flex: none;
    height: 56.25vw;
  }

  .playlisted-entities {
    order: -1;
  }

  // the column scrolls: the panel takes its height, and its status and emoji
  // menus can pass its edge when it holds no comment
  .shared-comments-panel {
    border-left: 0;
    flex: none;
    height: auto;
    order: 1;
    overflow: visible;
    width: 100%;
  }

  .shared-header {
    order: -2;
  }
}

.shared-player.phone-landscape .shared-comments-panel {
  flex: none;
  width: 40%;
}

// The media covers the whole screen and the bars come over it on a tap, so
// that it keeps its size. z-index 0 keeps the annotation overlay (z-index 500)
// inside the media row, under the bars.
.shared-player.phone-landscape.phone-full-screen {
  justify-content: flex-end;
  position: relative;

  .player-row {
    bottom: 0;
    left: 0;
    position: absolute;
    right: 0;
    top: 0;
    z-index: 0;
  }

  .video-progress,
  .playlist-footer,
  :deep(.playlist-progress) {
    position: relative;
    z-index: 1;
  }

  &.bars-hidden {
    .video-progress,
    .playlist-footer,
    :deep(.playlist-progress) {
      display: none;
    }
  }
}
</style>
