<template>
  <div ref="clip" class="annotation-clip" :style="clipStyle">
    <div
      ref="overlay"
      class="annotation-canvas"
      :class="{ 'non-interactive': !interactive }"
      :style="overlayStyle"
      oncontextmenu="return false"
      @click="$emit('click', $event)"
      @wheel="onWheel"
    >
      <canvas ref="canvasEl" :id="canvasId" />
    </div>
    <div
      class="annotation-author"
      v-if="hoverInfo"
      :style="{ left: `${hoverInfo.x}px`, top: `${hoverInfo.y}px` }"
    >
      {{ hoverInfo.label }}
    </div>
  </div>
</template>

<script setup>
import { Canvas, StaticCanvas } from 'fabric'
import { PSBrush } from 'fabricjs-psbrush'
import moment from 'moment'
import {
  computed,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch
} from 'vue'
import { useStore } from 'vuex'

import {
  MOUSE_PRESSURE,
  ignoreOtherPointersMidStroke,
  lockBrushToFirstPointer
} from '@/lib/players/annotation'
import { formatDisplayDate, formatTimeOfDay } from '@/lib/time'

const props = defineProps({
  canvasId: { type: String, required: true },
  // CSS cursor value (keyword or url(...)). When null, the overlay
  // inherits whatever cursor its parent provides.
  cursor: { type: String, default: null },
  mediaElement: { type: HTMLElement, default: null },
  panzoomTransform: {
    type: Object,
    default: () => ({ x: 0, y: 0, scale: 1 })
  },
  interactive: { type: Boolean, default: true },
  static: { type: Boolean, default: false },
  // When set, wheel events that fire on the overlay are forwarded
  // to this element. Used so drawing + zoom-pan can coexist: the
  // overlay captures mouse for drawing while wheel still reaches
  // the underlying media's panzoom instance.
  wheelTarget: { type: HTMLElement, default: null }
})

const store = useStore()

const emit = defineEmits(['click', 'resized'])

const bounds = ref({ top: 0, left: 0, width: 0, height: 0 })
const canvasEl = ref(null)
const clip = ref(null)
const fabricCanvas = ref(null)
const hoverInfo = ref(null)
const overlay = ref(null)
// The media's size over the canvas's while a note is typed: the canvas
// keeps its size until the typing ends.
const typingScale = ref({ x: 1, y: 1 })

let resizeObserver = null

// The clip wrapper is positioned at the media's screen coordinates
// and has overflow: hidden, so it crops anything the inner
// transformed overlay paints outside the media area (otherwise the
// comparison overlay would bleed into the main viewer when panning).
const clipStyle = computed(() => ({
  top: `${bounds.value.top}px`,
  left: `${bounds.value.left}px`,
  width: `${bounds.value.width}px`,
  height: `${bounds.value.height}px`
}))

const overlayStyle = computed(() => {
  const { x, y, scale } = props.panzoomTransform
  const { x: typingX, y: typingY } = typingScale.value
  const typing =
    typingX !== 1 || typingY !== 1 ? ` scale(${typingX}, ${typingY})` : ''
  return {
    cursor: props.cursor || null,
    pointerEvents: props.interactive ? 'auto' : 'none',
    transform: `translate(${x}px, ${y}px) scale(${scale})${typing}`
  }
})

const updateBounds = () => {
  const media = props.mediaElement
  const parent = clip.value?.parentElement
  if (!media || !parent) return
  const mediaRect = media.getBoundingClientRect()
  const parentRect = parent.getBoundingClientRect()
  bounds.value = {
    top: mediaRect.top - parentRect.top,
    left: mediaRect.left - parentRect.left,
    width: mediaRect.width,
    height: mediaRect.height
  }
  const canvas = fabricCanvas.value
  const isResized =
    canvas &&
    (canvas.width !== mediaRect.width || canvas.height !== mediaRect.height)
  if (isResized && canvas.getActiveObject?.()?.isEditing) {
    // A note being typed keeps the canvas box until it is done: on a phone
    // the keyboard resizes the player as it opens, and ending the typing
    // there closed the keyboard at once. Its serialization pairs its
    // coordinates with the canvas box, so the box must not change under
    // it. The overlay follows the media meanwhile.
    typingScale.value = {
      x: mediaRect.width / canvas.width,
      y: mediaRect.height / canvas.height
    }
  } else {
    typingScale.value = { x: 1, y: 1 }
    if (isResized) {
      canvas.setDimensions({
        width: mediaRect.width,
        height: mediaRect.height
      })
      emit('resized', { width: mediaRect.width, height: mediaRect.height })
    }
  }
  // Refresh fabric's cached canvas offset. setDimensions doesn't
  // always trigger it on its own, and a stale offset shifts pointer
  // coordinates (so freshly drawn strokes land at the wrong y) until
  // any window resize forces a recalculation.
  canvas?.calcOffset()
}

// Opening the dev console moves the media without resizing the observed
// elements (the ResizeObserver stays silent). resize fires, but the media's
// final rect settles a frame later, so recompute now AND after the next frame.
// Opening the dev console moves the media without resizing the observed
// elements, so the ResizeObserver stays silent. window / visualViewport resize
// do fire, but the media's final rect only settles after the dock animation,
// so recompute immediately and once more after it has settled.
const onViewportResize = () => {
  updateBounds()
  setTimeout(updateBounds, 250)
}

const observe = el => el && resizeObserver?.observe(el)
const unobserve = el => el && resizeObserver?.unobserve(el)

const createFabric = () => {
  // Pass the DOM element directly to avoid fabric resolving the canvas
  // by id — multiple AnnotationCanvas instances on the same page (the
  // playlist player's main + comparison overlays, two preview players
  // side by side, …) can share the same canvasId, and the by-id lookup
  // would silently bind both fabric instances to the first match.
  if (!canvasEl.value) return
  const canvas = props.static
    ? new StaticCanvas(canvasEl.value)
    : new Canvas(canvasEl.value, {
        fireRightClick: true,
        enablePointerEvents: true,
        perPixelTargetFind: true,
        // Marquee must fully contain an annotation to pick it up.
        // Without this, even a 1-2 pixel jitter on click can finalise
        // a tiny marquee that grabs nearby objects whose bboxes
        // overlap that point — the user reports this as "clicking
        // between two elements selects the group".
        selectionFullyContained: true
      })
  if (!props.static) {
    const brush = new PSBrush(canvas)
    brush.width = 20
    brush.color = '#000'
    brush.pressureManager.fallback = MOUSE_PRESSURE
    // PSBrush overrides BaseBrush.initialize without calling super, so the
    // round cap/join defaults are lost and strokes render with flat ends.
    brush.strokeLineCap = 'round'
    brush.strokeLineJoin = 'round'
    lockBrushToFirstPointer(brush)
    canvas.freeDrawingBrush = brush
    ignoreOtherPointersMidStroke(canvas)
    canvas.on('mouse:over', onObjectHover)
    canvas.on('mouse:out', onObjectHoverEnd)
    // The end of the typing saves the note in the box it was typed in
    // (object:modified comes right after): resize afterwards.
    canvas.on('text:editing:exited', () => nextTick(updateBounds))
  }
  fabricCanvas.value = markRaw(canvas)
}

// Author/date chip on hover. personMap and the display settings are read
// at event time: personMap is a non-reactive store cache and would freeze
// on the pre-load empty map if wrapped in a computed. Degrades silently
// (no chip) when neither author nor date is known — e.g. guest views or
// annotations older than the createdAt field.
const onObjectHover = event => {
  if (!props.interactive || !event.target) return
  const person = store.getters.personMap.get(event.target.createdBy)
  let date = null
  if (event.target.createdAt) {
    const user = store.getters.user
    const d = moment(event.target.createdAt).tz(user.timezone)
    date = `${formatDisplayDate(d, store.getters.dateFormat)} ${formatTimeOfDay(d, store.getters.use12HourClock)}`
  }
  const label = [person?.full_name, date].filter(Boolean).join(' · ')
  if (!label) return
  const rect = clip.value?.getBoundingClientRect()
  if (!rect) return
  hoverInfo.value = {
    label,
    x: event.e.clientX - rect.left,
    y: event.e.clientY - rect.top
  }
}

const onObjectHoverEnd = () => {
  hoverInfo.value = null
}

// Re-dispatch the wheel event on wheelTarget so its panzoom listener
// fires as if the cursor were over the media directly. Without this,
// drawing on a zoomed view would swallow wheel events and break
// zoom-by-wheel. preventDefault stops the page from scrolling.
const onWheel = event => {
  if (!props.wheelTarget) return
  // Zoom is a Ctrl+wheel gesture: let plain wheels bubble so the
  // surrounding widgets/page keep scrolling.
  if (!event.ctrlKey) return
  event.preventDefault()
  const forwarded = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    clientX: event.clientX,
    clientY: event.clientY,
    deltaX: event.deltaX,
    deltaY: event.deltaY,
    deltaZ: event.deltaZ,
    deltaMode: event.deltaMode,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    altKey: event.altKey,
    metaKey: event.metaKey
  })
  props.wheelTarget.dispatchEvent(forwarded)
}

onMounted(() => {
  createFabric()
  resizeObserver = new ResizeObserver(updateBounds)
  observe(props.mediaElement)
  observe(clip.value?.parentElement)
  window.addEventListener('resize', onViewportResize)
  window.visualViewport?.addEventListener('resize', onViewportResize)
  updateBounds()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onViewportResize)
  window.visualViewport?.removeEventListener('resize', onViewportResize)
  resizeObserver?.disconnect()
  resizeObserver = null
  fabricCanvas.value?.dispose()
  fabricCanvas.value = null
})

watch(
  () => props.mediaElement,
  (newEl, oldEl) => {
    unobserve(oldEl)
    observe(newEl)
    updateBounds()
  }
)

// Fabric sets the cursor on its own upper-canvas element directly,
// which would override the CSS we put on the overlay div. Keep both
// in sync by feeding fabric the same value so pencil / shape / laser
// cursors survive into drawing mode and over hovered objects.
watch(
  () => props.cursor,
  cursor => {
    const canvas = fabricCanvas.value
    if (!canvas) return
    const value = cursor || 'default'
    canvas.defaultCursor = value
    canvas.freeDrawingCursor = value
    canvas.hoverCursor = value
    // Fabric only flushes its cursor properties to the DOM during its own
    // mouse events, so a tool switch via keyboard / button (pointer idle)
    // wouldn't show until the next move. Push it to the element directly.
    if (canvas.upperCanvasEl) canvas.upperCanvasEl.style.cursor = value
  }
)

defineExpose({
  canvas: fabricCanvas,
  canvasEl,
  overlay,
  updateBounds
})
</script>

<style lang="scss" scoped>
.annotation-clip {
  position: absolute;
  z-index: 500;
  // Clipping is delegated to the player's outer container
  // (PreviewPlayer's .preview-container, PlaylistPlayer's
  // .video-container — both with overflow: hidden) so the overlay
  // can extend with the panzoom transform without being cropped to
  // the media's un-zoomed bounds.
  pointer-events: none;
}

.annotation-author {
  position: absolute;
  z-index: 600;
  transform: translate(-50%, calc(-100% - 8px));
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  // Constant dark chip: it floats over media content, same look in both
  // themes.
  background: rgba(0, 0, 0, 0.75);
  color: white;
  font-size: var(--font-size-2xs);
  white-space: nowrap;
  pointer-events: none;
}

.annotation-canvas {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transform-origin: 0 0;

  canvas {
    display: block;
  }

  // When the overlay is not interactive (Shift held to pan), we want
  // wheel and pointer events to truly pass through to the media
  // beneath. Fabric sets pointer-events: auto inline on its
  // upper-canvas, so a simple pointer-events: none on the wrapper is
  // not enough — kill events on every descendant too.
  &.non-interactive,
  &.non-interactive :deep(*) {
    pointer-events: none !important;
  }
}
</style>
