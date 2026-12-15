<template>
  <div class="unselectable">
    <!-- Zoom mini-map: the full clip, with the visible window. -->
    <div
      class="timeline-minimap"
      v-if="zoomLevel > 1"
      @mousedown="startMinimapDrag"
    >
      <span
        class="minimap-window"
        :style="{
          left: (100 * viewStartFrame) / nbFrames + '%',
          width: 100 / zoomLevel + '%'
        }"
      ></span>
    </div>
    <div
      class="progress-wrapper"
      :style="
        backgroundUrl
          ? {
              'background-size': backgroundSize,
              'background-image': `url(${backgroundUrl})`
            }
          : { 'background-image': frameTicksGradient }
      "
      @wheel="onWheelZoom"
      @mouseenter="isFrameNumberVisible = true"
      @mouseleave="isFrameNumberVisible = false"
      @touchstart="isFrameNumberVisible = true"
      @touchend="isFrameNumberVisible = false"
      @touchcancel="isFrameNumberVisible = false"
    >
      <span
        class="handle-in"
        :class="{ dragging: handleInDragging, 'read-only': readOnly }"
        :style="{ width: handleInWidth }"
        @mousedown="startHandleInDrag"
        @touchstart="startHandleInDrag"
        v-if="handleIn >= 0 && !isFullMode && !empty"
      >
        <span class="handle-frame" v-if="handleIn !== 0">
          {{ handleIn + 1 + frameStartOffset }}
        </span>
      </span>

      <span
        class="handle-out"
        :class="{ dragging: handleOutDragging, 'read-only': readOnly }"
        :style="{ width: handleOutWidth }"
        @mousedown="startHandleOutDrag"
        @touchstart="startHandleOutDrag"
        v-if="handleOut >= 0 && !isFullMode && !empty"
      >
        <span class="handle-frame">
          {{ handleOut + 1 + frameStartOffset }}
        </span>
      </span>

      <progress
        ref="progress"
        value="0"
        min="0"
        @click="onProgressClicked"
        @mousedown="startProgressDrag"
        @touchstart="startProgressDrag"
      ></progress>

      <span
        :key="`annotation-${index}`"
        class="annotation-mark"
        :class="{
          dragged: markerDrag?.annotation === annotation,
          [`gesture-${markerGesture}`]: markerGesture && isOwnMarker(annotation)
        }"
        :style="getMarkerStyle(annotation)"
        @mouseenter="onMarkerEnter(annotation)"
        @mousemove="onMarkerHover"
        @mouseleave="onMarkerLeave"
        @mousedown="onMarkerMouseDown($event, annotation)"
        @touchstart="isFrameNumberVisible = true"
        @touchend="isFrameNumberVisible = false"
        @touchcancel="isFrameNumberVisible = false"
        @click="onMarkerClicked($event, annotation)"
        v-for="(annotation, index) in sortedAnnotations"
      >
      </span>
      <span
        class="annotation-mark ghost-mark"
        :style="ghostMarkerStyle"
        v-if="markerDrag"
      >
      </span>
      <span
        :key="`annotation-comparison-${index}`"
        class="annotation-mark comparison-mark"
        :style="{
          left: getAnnotationPosition(annotation) + 'px',
          width: Math.max(effectiveFrameSize - 1, 5) + 'px'
        }"
        @mouseenter="isFrameNumberVisible = true"
        @mouseleave="isFrameNumberVisible = false"
        @touchstart="isFrameNumberVisible = true"
        @touchend="isFrameNumberVisible = false"
        @touchcancel="isFrameNumberVisible = false"
        @click="emitProgressEvent($event, annotation)"
        v-for="(annotation, index) in comparisonAnnotations"
      >
      </span>
    </div>

    <div class="frame-number-rail">
      <span
        class="frame-number"
        :style="frameNumberStyle"
        v-show="
          isFrameNumberVisible && hoverFrame > 0 && !empty && !progressDragging
        "
      >
        {{ hoverFrame + frameStartOffset }}
        <span
          class="frame-tile"
          :style="getFrameBackgroundStyle(hoverFrame)"
        ></span>
        <span class="annotation-authors" v-if="markerLabel">
          {{ markerLabel }}
        </span>
      </span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'

import { isMacOS } from '@/lib/keyboard'
import {
  getAnnotationFrame,
  getAnnotationHoldEnd,
  getOwnHoldEnd,
  hasOwnObjects
} from '@/lib/players/annotationMarkers'
import {
  getTileCellIndex,
  getTileGeometry,
  TILE_CELL_HEIGHT,
  TILE_COLUMNS
} from '@/lib/players/tiles'

const props = defineProps({
  annotations: {
    default: () => [],
    type: Array
  },
  backgroundUrl: {
    default: null,
    type: String
  },
  comparisonAnnotations: {
    default: () => [],
    type: Array
  },
  currentUserId: {
    default: '',
    type: String
  },
  // Ctrl/Cmd+drag moves a marker, Shift+drag holds its drawing over the
  // next frames. Both act on the current user's objects only.
  editableMarkers: {
    default: false,
    type: Boolean
  },
  empty: {
    default: false,
    type: Boolean
  },
  frameDuration: {
    default: 0,
    type: Number
  },
  frameStart: {
    default: undefined,
    type: Number
  },
  // (annotation) => label listing who drew on the marker frame.
  getAnnotationLabel: {
    default: null,
    type: Function
  },
  handleIn: {
    default: 3,
    type: Number
  },
  handleOut: {
    default: 3,
    type: Number
  },
  isFullMode: {
    default: false,
    type: Boolean
  },
  isFullScreen: {
    default: false,
    type: Boolean
  },
  movieDimensions: {
    default: () => ({}),
    type: Object
  },
  nbFrames: {
    default: 0,
    type: Number
  },
  previewId: {
    default: '',
    type: String
  },
  readOnly: {
    default: false,
    type: Boolean
  },
  // Stretch a marker over the frames its drawings are held on. For the
  // players that paint the held drawings on these frames.
  showHolds: {
    default: false,
    type: Boolean
  },
  urlPrefix: {
    default: null,
    type: String
  }
})

const emit = defineEmits([
  'annotation-hold-changed',
  'annotation-moved',
  'end-scrub',
  'handle-in-changed',
  'handle-out-changed',
  'progress-changed',
  'start-scrub'
])

const frameNumberLeftPosition = ref(0)
const handleInDragging = ref(false)
const handleOutDragging = ref(false)
const hoverFrame = ref(0)
const isFrameNumberVisible = ref(false)
// { annotation, mode: 'move' | 'hold', startFrame, endFrame, frame }, where
// endFrame is the last frame the drawings of the user are held on.
const markerDrag = ref(null)
const markerGesture = ref(null)
const markerLabel = ref('')
const progress = ref(null)
const progressDragging = ref(false)
// undefined while the sprite loads, null when there is none.
const tileGeometry = ref(undefined)
const width = ref(0)

// Mouse scratch state; not reactive — written from event handlers, never read by template
let currentMouseFrame = {}
let markerGrabFrame = 0
let isMarkerClickSuppressed = false

const getClientX = event =>
  event.touches?.[0]?.clientX ??
  event.changedTouches?.[0]?.clientX ??
  event.clientX

const videoDuration = computed(() => props.nbFrames * props.frameDuration)

// Display-only shift so the first frame reads as `frameStart` (e.g. a shot
// with data.frame_in = 1001) instead of 1. Internal frame math is untouched.
const frameStartOffset = computed(() =>
  props.frameStart > 0 ? props.frameStart - 1 : 0
)

const backgroundSize = computed(() => {
  if (videoDuration.value) {
    return 200 / props.nbFrames + '% 100%'
  } else {
    return '300%'
  }
})

// Alternating frame stripes generated at the exact frame size, using the
// two colors sampled from the legacy player-timeslider.png — the
// stretched texture blurred as soon as the clip had few frames.
// Below this stripe width the alternating pattern is too dense to read and
// just shimmers. Instead of dropping the stripes entirely on long clips
// (which removed every landmark from the timeline — issue #2061), group
// several frames per stripe so it never gets thinner than this.
const MIN_STRIPE_WIDTH = 4

const DENSE_FRAME_FALLBACK = 'linear-gradient(rgb(41, 42, 50), rgb(41, 42, 50))'

const frameTicksGradient = computed(() => {
  const size = effectiveFrameSize.value
  if (!size) return DENSE_FRAME_FALLBACK
  const framesPerStripe = Math.max(1, Math.ceil(MIN_STRIPE_WIDTH / size))
  const stripe = size * framesPerStripe
  // Anchor the stripe phase on the view window so frames keep their
  // shade while panning/zooming.
  const phase = -(viewStartFrame.value % (2 * framesPerStripe)) * size
  return (
    `repeating-linear-gradient(to right, ` +
    `rgb(41, 42, 50) ${phase}px, rgb(41, 42, 50) ${phase + stripe}px, ` +
    `rgb(84, 89, 98) ${phase + stripe}px, ` +
    `rgb(84, 89, 98) ${phase + 2 * stripe}px)`
  )
})

// — Timeline zoom: the bar shows a [viewStartFrame, viewStartFrame +
// nbFrames / zoomLevel] window of the clip. Every on-screen position
// goes through frameToX / xToFrame so marks, handles, fill, clicks and
// stripes share one mapping. zoomLevel 1 = the whole clip (status quo).
const zoomLevel = ref(1)
const viewStartFrame = ref(0)

const visibleFrames = computed(() => props.nbFrames / zoomLevel.value)
// A hidden or not-yet-measured bar has a width of 0, and a preview whose
// metadata is still loading has no frame: both divisions would yield 0 / 0
// and poison every position with NaN.
const effectiveFrameSize = computed(() =>
  visibleFrames.value > 0 ? width.value / visibleFrames.value : 0
)

const frameToX = frame =>
  (frame - viewStartFrame.value) * effectiveFrameSize.value
const xToFrame = x =>
  effectiveFrameSize.value > 0
    ? viewStartFrame.value + x / effectiveFrameSize.value
    : viewStartFrame.value

const clampViewStart = start =>
  Number.isFinite(start)
    ? Math.min(Math.max(start, 0), props.nbFrames - visibleFrames.value)
    : 0

const onWheelZoom = event => {
  // Zoom is a Ctrl+wheel gesture (map-style): a plain wheel keeps
  // scrolling the surrounding widgets/page.
  if (!event.ctrlKey) return
  event.preventDefault()
  if (props.empty || !props.nbFrames || !width.value) return
  const anchorFrame = xToFrame(getClientX(event) - getProgressLeft())
  const factor = event.deltaY < 0 ? 1.25 : 1 / 1.25
  // Never zoom past ~8 visible frames, never below the full clip.
  const maxZoom = Math.max(props.nbFrames / 8, 1)
  zoomLevel.value = Math.min(Math.max(zoomLevel.value * factor, 1), maxZoom)
  if (zoomLevel.value === 1) {
    viewStartFrame.value = 0
    return
  }
  // Keep the frame under the cursor stationary while zooming.
  const cursorX = getClientX(event) - getProgressLeft()
  viewStartFrame.value = clampViewStart(
    anchorFrame - cursorX / effectiveFrameSize.value
  )
}

let minimapDragging = false

const startMinimapDrag = event => {
  minimapDragging = true
  panMinimap(event)
  const move = e => panMinimap(e)
  const up = () => {
    minimapDragging = false
    document.removeEventListener('mousemove', move)
    document.removeEventListener('mouseup', up)
  }
  document.addEventListener('mousemove', move)
  document.addEventListener('mouseup', up)
}

const panMinimap = event => {
  if (!minimapDragging || !width.value) return
  const x = getClientX(event) - getProgressLeft()
  const centerFrame = (x / width.value) * props.nbFrames
  viewStartFrame.value = clampViewStart(centerFrame - visibleFrames.value / 2)
}

const getProgressLeft = () => {
  if (!progress.value) return 0
  const left = progress.value.getBoundingClientRect().left
  if (
    left === 0 &&
    !props.isFullScreen &&
    progress.value.parentElement.offsetParent
  ) {
    return progress.value.parentElement.offsetParent.offsetLeft
  }
  return left
}

const videoRatio = computed(() =>
  props.movieDimensions.width
    ? props.movieDimensions.width / props.movieDimensions.height
    : 1
)

const handleInWidth = computed(
  () => Math.min(Math.max(frameToX(props.handleIn), 0), width.value || 0) + 'px'
)

const handleOutWidth = computed(
  () =>
    Math.min(
      Math.max((width.value || 0) - frameToX(props.handleOut), 0),
      width.value || 0
    ) + 'px'
)

const frameNumberStyle = computed(() => {
  const frameHeight = TILE_CELL_HEIGHT
  const height = frameHeight + 30
  const frameWidth =
    tileGeometry.value?.cellWidth ?? Math.ceil(frameHeight * videoRatio.value)
  const w = frameWidth + 10
  const left = Math.min(
    Math.max(frameNumberLeftPosition.value - frameWidth / 2, 0),
    width.value - frameWidth - 10
  )
  const top = `-${height + 30}px`
  return {
    height: `${height}px`,
    width: `${w}px`,
    top,
    left: `${left}px`
  }
})

const onWindowResize = () => {
  if (progress.value) {
    const coords = progress.value.getBoundingClientRect()
    width.value = coords.width
  }
}

// Only a movie has a tile sprite, and the bar of any other file is empty.
watch(
  [() => props.previewId, () => props.empty],
  () => {
    tileGeometry.value = undefined
    if (!props.previewId || props.empty) return
    const previewId = props.previewId
    const base = props.urlPrefix || '/api'
    getTileGeometry(`${base}/movies/tiles/preview-files/${previewId}.png`).then(
      geometry => {
        // Guard against a preview switch racing the load.
        if (props.previewId === previewId) tileGeometry.value = geometry
      }
    )
  },
  { immediate: true }
)

const MARKER_COLOR = '#ee2750'
const MARKER_HOLD_COLOR = 'rgba(238, 39, 80, 0.5)'

// A held marker lies under the markers that start after it, whatever the
// order of the list: a marker moved is its last entry.
const sortedAnnotations = computed(() =>
  [...props.annotations].sort((a, b) => a.time - b.time)
)

const getAnnotationPosition = annotation => {
  if (props.nbFrames === 0) return 0
  return frameToX(getAnnotationFrame(annotation, props.frameDuration))
}

const getHoldEnd = annotation =>
  props.showHolds
    ? getAnnotationHoldEnd(annotation, props.frameDuration)
    : getAnnotationFrame(annotation, props.frameDuration)

const getSpanWidth = (startFrame, endFrame) =>
  Math.max((endFrame - startFrame + 1) * effectiveFrameSize.value - 1, 5) + 'px'

// The held frames are drawn lighter than the annotated one.
const getMarkerStyle = annotation => {
  const startFrame = getAnnotationFrame(annotation, props.frameDuration)
  const endFrame = getHoldEnd(annotation)
  const style = {
    left: getAnnotationPosition(annotation) + 'px',
    width: getSpanWidth(startFrame, endFrame)
  }
  if (endFrame > startFrame) {
    const head = Math.max(effectiveFrameSize.value, 5)
    style.background =
      `linear-gradient(to right, ${MARKER_COLOR} ${head}px, ` +
      `${MARKER_HOLD_COLOR} ${head}px)`
  }
  return style
}

const ghostMarkerStyle = computed(() => {
  const drag = markerDrag.value
  if (!drag) return {}
  const startFrame = drag.mode === 'move' ? drag.frame : drag.startFrame
  const endFrame =
    drag.mode === 'move'
      ? drag.frame + drag.endFrame - drag.startFrame
      : drag.frame
  return {
    left: frameToX(startFrame) + 'px',
    width: getSpanWidth(startFrame, endFrame)
  }
})

const isOwnMarker = annotation =>
  props.editableMarkers && hasOwnObjects(annotation, props.currentUserId)

// Only the main button drags. On macOS, Ctrl and a click open the context
// menu, which takes the mouseup: the drag would never end.
const getGesture = event => {
  if (event.button > 0 || (event.ctrlKey && isMacOS())) return null
  if (event.ctrlKey || event.metaKey) return 'move'
  if (event.shiftKey) return 'hold'
  return null
}

// During a drag, the tooltip shows the frame of the drop: the cursor leaves
// the marker, which stays in place, and crosses the other ones.
const onMarkerEnter = annotation => {
  if (markerDrag.value) return
  isFrameNumberVisible.value = true
  markerLabel.value = props.getAnnotationLabel?.(annotation) || ''
}

const onMarkerHover = event => {
  markerGesture.value = props.editableMarkers ? getGesture(event) : null
}

const onMarkerLeave = () => {
  if (markerDrag.value) return
  isFrameNumberVisible.value = false
  markerGesture.value = null
  markerLabel.value = ''
}

const onMarkerMouseDown = (event, annotation) => {
  const mode = getGesture(event)
  if (!mode || !isOwnMarker(annotation)) {
    startProgressDrag()
    return
  }
  event.preventDefault()
  event.stopPropagation()
  const startFrame = getAnnotationFrame(annotation, props.frameDuration)
  const endFrame = getOwnHoldEnd(
    annotation,
    props.frameDuration,
    props.currentUserId
  )
  markerGrabFrame = getMouseFrame(event).frameNumber
  markerDrag.value = {
    annotation,
    mode,
    startFrame,
    endFrame,
    frame: mode === 'move' ? startFrame : endFrame
  }
}

const doMarkerDrag = event => {
  const drag = markerDrag.value
  // Both gestures follow the cursor from the frame grabbed: a click with
  // no drag changes nothing.
  const delta = getMouseFrame(event).frameNumber - markerGrabFrame
  const lastFrame = props.nbFrames - 1
  if (drag.mode === 'move') {
    const span = drag.endFrame - drag.startFrame
    const frame = drag.startFrame + delta
    drag.frame = Math.min(Math.max(frame, 0), Math.max(lastFrame - span, 0))
  } else {
    const frame = drag.endFrame + delta
    drag.frame = Math.min(Math.max(frame, drag.startFrame), lastFrame)
  }
  hoverFrame.value = drag.frame + 1
  frameNumberLeftPosition.value = frameToX(drag.frame)
}

const stopMarkerDrag = () => {
  const drag = markerDrag.value
  if (!drag) return
  markerDrag.value = null
  onMarkerLeave()
  // The click that ends the gesture must not seek on top of it.
  isMarkerClickSuppressed = true
  setTimeout(() => {
    isMarkerClickSuppressed = false
  })
  const { annotation, mode, startFrame, endFrame, frame } = drag
  if (mode === 'move' && frame !== startFrame) {
    emit('annotation-moved', { annotation, frame })
  } else if (mode === 'hold' && frame !== endFrame) {
    emit('annotation-hold-changed', {
      annotation,
      holdFrames: frame - startFrame
    })
  }
}

const onMarkerClicked = (event, annotation) => {
  if (isMarkerClickSuppressed) {
    isMarkerClickSuppressed = false
    return
  }
  // The held part of the marker seeks like the bar, to the frame clicked;
  // only its first frame lands on the annotation.
  const clickedFrame = getMouseFrame(event).frameNumber
  const isOnHeldFrame =
    clickedFrame > getAnnotationFrame(annotation, props.frameDuration) &&
    clickedFrame <= getHoldEnd(annotation)
  emitProgressEvent(event, isOnHeldFrame ? null : annotation)
}

// Remember the last frame pushed by the parent so the fill can be
// recomputed when the zoom window moves.
let lastProgressFrame = 0

const updateProgressBar = frameNumber => {
  if (!progress.value || !Number.isFinite(frameNumber)) return
  lastProgressFrame = frameNumber
  const relative = frameNumber - viewStartFrame.value
  const value = props.empty
    ? relative * props.frameDuration
    : (relative + 1) * props.frameDuration
  // The setter throws on a non-finite value, which would break the whole
  // render pass, not just the fill.
  if (Number.isFinite(value)) progress.value.value = value
}

const startProgressDrag = () => {
  progressDragging.value = true
  emit('start-scrub')
}

const stopProgressDrag = () => {
  progressDragging.value = false
  emit('end-scrub')
}

const startHandleInDrag = () => {
  if (props.readOnly) return
  handleInDragging.value = true
}

const stopHandleInDrag = () => {
  if (handleInDragging.value) {
    handleInDragging.value = false
    const { frameNumber } = currentMouseFrame
    emit('handle-in-changed', { frameNumber, save: true })
  }
}

const startHandleOutDrag = () => {
  if (props.readOnly) return
  handleOutDragging.value = true
}

const stopHandleOutDrag = () => {
  if (handleOutDragging.value) {
    handleOutDragging.value = false
    let { frameNumber, position } = currentMouseFrame
    if (width.value - position < 4) frameNumber += 1
    emit('handle-out-changed', { frameNumber, save: true })
  }
}

const getMouseFrame = (event, annotation) => {
  let left = progress.value.getBoundingClientRect().left
  if (
    left === 0 &&
    !props.isFullScreen &&
    progress.value.parentElement.offsetParent
  ) {
    left = progress.value.parentElement.offsetParent.offsetLeft
  }
  let position = getClientX(event) - left
  if (position > width.value) position = width.value - 1
  // Clicking an annotation marker must land on that annotation's exact
  // frame so the annotation loads — not the pixel the cursor hit, which can
  // be a frame off and make the annotation lookup miss. Annotation times sit
  // on the frame grid (N * frameDuration), but the float quotient can land
  // just below N: round() matches getAnnotationPosition. Bar clicks map the
  // pixel through the zoom window without a detour through seconds, whose
  // float quotient dropped the first pixel of a frame onto the previous one.
  const frameNumber = annotation
    ? Math.round(annotation.time / props.frameDuration)
    : Math.max(Math.floor(xToFrame(position)), 0)
  return { frameNumber, position }
}

const doProgressDrag = event => {
  // The listeners live on `document`, so a drag started on the bar keeps
  // firing after a preview switch hides it (v-show) or drops its frame
  // count. Without geometry every position maps to NaN.
  if (!width.value || !props.nbFrames) return
  if (markerDrag.value) {
    doMarkerDrag(event)
    return
  }
  if (
    progressDragging.value ||
    handleInDragging.value ||
    handleOutDragging.value ||
    isFrameNumberVisible.value
  ) {
    currentMouseFrame = getMouseFrame(event)
    const { frameNumber } = currentMouseFrame
    hoverFrame.value = frameNumber + 1
    frameNumberLeftPosition.value = frameToX(frameNumber)
    if (progressDragging.value) {
      emit('progress-changed', frameNumber)
    } else if (handleInDragging.value) {
      emit('handle-in-changed', { frameNumber, save: false })
    } else if (handleOutDragging.value) {
      let { frameNumber, position } = currentMouseFrame
      if (width.value - position < 4) frameNumber += 1
      emit('handle-out-changed', { frameNumber, save: false })
    }
  }
}

const onProgressClicked = event => {
  emitProgressEvent(event)
}

const emitProgressEvent = (event, annotation) => {
  const { frameNumber } = getMouseFrame(event, annotation)
  if (frameNumber < 0) return
  emit('progress-changed', frameNumber)
}

const getFrameBackgroundStyle = frame => {
  if (!frame) return {}
  const previewId = props.previewId
  const base = props.urlPrefix || '/api'
  const tilePath = `${base}/movies/tiles/preview-files/${previewId}.png`
  // Measured sprite geometry beats recomputing the cell width from the
  // preview's stored dimensions, which drift from the file the sprite
  // was built from (source ratio ≠ production ratio, renormalisations).
  const geometry = tileGeometry.value
  if (geometry === null) {
    // No sprite for this movie: its thumbnail, rather than a background
    // URL the browser would request again at every hover.
    return {
      background: `url(${base}/pictures/thumbnails/preview-files/${previewId}.png)`,
      'background-position': '0 0',
      width: '150px'
    }
  }
  const frameWidth =
    geometry?.cellWidth ?? Math.ceil(TILE_CELL_HEIGHT * videoRatio.value)
  const cellCount = geometry?.cellCount ?? 3840
  const cell = getTileCellIndex(frame - 1, props.nbFrames, cellCount)
  const frameX = cell % TILE_COLUMNS
  const frameY = Math.floor(cell / TILE_COLUMNS)
  return {
    background: `url(${tilePath})`,
    'background-position': `-${frameX * frameWidth}px -${
      frameY * TILE_CELL_HEIGHT
    }px`,
    width: `${frameWidth}px`
  }
}

// Chrome fires mouseleave on the document when a held pointer exits the
// window, and keeps sending the moves: only a released button ends a drag.
const onDocumentLeave = event => {
  if (event.buttons) return
  stopMarkerDrag()
  stopProgressDrag()
  stopHandleInDrag()
  stopHandleOutDrag()
}

const domEvents = [
  ['mousemove', doProgressDrag],
  ['touchmove', doProgressDrag],
  ['mouseup', stopProgressDrag],
  ['mouseup', stopMarkerDrag],
  ['mouseleave', onDocumentLeave],
  ['touchend', stopProgressDrag],
  ['touchcancel', stopProgressDrag],
  ['mouseup', stopHandleInDrag],
  ['touchend', stopHandleInDrag],
  ['touchcancel', stopHandleInDrag],
  ['mouseup', stopHandleOutDrag],
  ['touchend', stopHandleOutDrag],
  ['touchcancel', stopHandleOutDrag]
]

let resizeObserver = null

onMounted(() => {
  domEvents.forEach(([type, listener]) =>
    document.addEventListener(type, listener)
  )
  // Past the mount, the observer alone sets the width: a read while the bar
  // is hidden sticks, as the size it reported last does not change.
  onWindowResize()
  resizeObserver = new ResizeObserver(onWindowResize)
  resizeObserver.observe(progress.value)
  progress.value.setAttribute('max', videoDuration.value)
})

watch(videoDuration, () => {
  progress.value.setAttribute('max', videoDuration.value)
  updateProgressBar(0)
})

// Keep the fill consistent when the zoom window changes: the bar's max
// becomes the visible duration and the fill is recomputed against the
// last frame the parent pushed.
watch([zoomLevel, viewStartFrame], () => {
  if (!progress.value) return
  progress.value.setAttribute('max', visibleFrames.value * props.frameDuration)
  updateProgressBar(lastProgressFrame)
})

// A new preview means a new timeline: drop the zoom.
watch(
  () => props.previewId,
  () => {
    zoomLevel.value = 1
    viewStartFrame.value = 0
  }
)

onBeforeUnmount(() => {
  domEvents.forEach(([type, listener]) =>
    document.removeEventListener(type, listener)
  )
  resizeObserver?.disconnect()
})

defineExpose({ updateProgressBar })
</script>

<style lang="scss" scoped>
.annotation-mark {
  background: #ee2750;
  border-radius: var(--radius-xs);
  cursor: pointer;
  display: inline-block;
  height: 20px;
  position: absolute;
  top: 4px;

  &.comparison-mark {
    opacity: 0.5;
  }

  &.gesture-move {
    cursor: move;
  }

  &.gesture-hold {
    cursor: ew-resize;
  }

  &.dragged {
    opacity: 0.35;
  }

  &.ghost-mark {
    outline: 1px solid $white;
    pointer-events: none;
  }
}

// Above the frame thumbnail, whose box has a fixed height.
.annotation-authors {
  background: $black;
  border-radius: var(--radius-sm);
  bottom: calc(100% + 4px);
  font-size: var(--font-size-xs);
  left: 0;
  overflow-wrap: anywhere;
  padding: var(--space-1);
  position: absolute;
  right: 0;
}

.timeline-minimap {
  background: rgb(40, 42, 47);
  cursor: grab;
  height: 6px;
  position: relative;
  width: 100%;

  .minimap-window {
    background: rgba(255, 255, 255, 0.35);
    border-radius: var(--radius-xs);
    height: 100%;
    position: absolute;
    top: 0;
  }
}

.progress-wrapper {
  background: $grey;
  background-repeat: repeat-x;
  // Zoomed views position marks/handles outside the window: clip them.
  overflow: hidden;
  border: 0;
  cursor: pointer;
  flex-shrink: 0;
  height: 28px;
  margin: 0;
  // A horizontal pen / touch drag along the timeline would otherwise
  // trigger Chrome's two-finger swipe gesture and navigate back / forward,
  // dropping any unsaved comment text — issue #1700.
  overscroll-behavior-x: contain;
  touch-action: pan-y;
  padding: 0;
  position: relative;
  width: 100%;
}

progress::-moz-progress-bar {
  background-color: #43b581;
  opacity: 0.6;
}

progress::-webkit-progress-value {
  background-color: #43b581;
  opacity: 0.6;
}

progress[value]::-webkit-progress-bar,
progress {
  background-color: transparent;
  border: 0;
  border-top: 1px solid $dark-grey-light;
  border-bottom: 1px solid $dark-grey-light;
  border-radius: 0;
  display: block;
  height: 100%;
  margin: 0;
  padding: 0;
  width: 100%;
}

.frame-number {
  background: $black;
  border-radius: var(--radius-sm);
  color: $white;
  position: absolute;
  padding: var(--space-1);
  text-align: center;
  top: -300px;
  width: 110px;
  z-index: 800;
  display: flex;
  flex-direction: column;
  font-variant-numeric: tabular-nums;

  .frame-tile {
    display: inline-block;
    background-repeat: no-repeat;
    height: 100px;
  }
}

.frame-number-rail {
  position: relative;
}

// Touch devices fire `touchstart` on the progress bar but never a clean
// hover-leave, so the frame thumbnail would otherwise stick on screen.
// Hide it entirely on hoverless / coarse pointers.
@media (hover: none), (pointer: coarse) {
  .frame-number {
    display: none !important;
  }
}

// Trim handles, NLE-bracket style: a thick vertical bar with top and
// bottom lips marking the in/out bounds, the excluded zones lightly
// veiled so the timeline stays readable, frame numbers always visible.
.handle-in,
.handle-out {
  background: rgba(0, 0, 0, 0.45);
  display: inline-block;
  height: 28px;
  position: absolute;
  z-index: 100;

  // Same number presentation as the legacy handles: vertically centered
  // in the veiled zone, next to the bracket.
  .handle-frame {
    color: $grey;
    font-variant-numeric: tabular-nums;
    line-height: 28px;
    position: absolute;
    top: 0;
    z-index: 130;
  }

  // The bracket: vertical bar + top/bottom lips pointing inward,
  // drawn as solid blocks (borders got visually truncated).
  &::after {
    background: $dark-purple;
    content: ' ';
    cursor: ew-resize;
    bottom: 0;
    position: absolute;
    top: 0;
    transition: width var(--duration-fast) ease-in-out;
    width: 4px;
    z-index: 120;
  }

  &.read-only::after {
    cursor: default;
  }

  &::before {
    background:
      linear-gradient($dark-purple, $dark-purple) top / 100% 4px no-repeat,
      linear-gradient($dark-purple, $dark-purple) bottom / 100% 4px no-repeat;
    bottom: 0;
    content: ' ';
    pointer-events: none;
    position: absolute;
    top: 0;
    width: 9px;
    z-index: 120;
  }

  &:hover,
  &.dragging {
    &::after {
      width: 6px;
    }
  }
}

.handle-in {
  left: 0;

  .handle-frame {
    right: 8px;
  }

  &::after {
    right: -4px;
  }

  &::before {
    right: -9px;
  }
}

.handle-out {
  overflow: visible;
  right: 0;

  .handle-frame {
    left: 8px;
  }

  &::after {
    left: -4px;
  }

  &::before {
    left: -9px;
  }
}
</style>
