<template>
  <div ref="container" class="picture-player" @wheel="swallowBrowserZoom">
    <div
      ref="pictureWrapper"
      class="picture-wrapper"
      :style="{ backgroundColor }"
      oncontextmenu="return false"
    >
      <div
        v-show="!isLoading"
        class="picture-subwrapper"
        ref="pictureSubWrapper"
      >
        <div v-show="isGif">
          <img ref="pictureGif" :src="pictureGifPath" />
        </div>
        <!-- Bind only the displayed variant's src: with both bound, every
             viewer downloaded the preview AND the original at once. -->
        <div v-show="!isGif">
          <img
            ref="pictureBig"
            :src="fullScreen || big ? pictureDlPath : null"
            v-show="fullScreen || big"
          />
          <img
            ref="picture"
            :src="!fullScreen && !big ? picturePath : null"
            v-show="!fullScreen && !big"
          />
        </div>
      </div>
      <spinner v-if="isLoading" />
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import createPanzoom from 'panzoom'

import { panPanzoomBy, zoomPanzoomAt } from '@/lib/players/panzoom'
import { swallowBrowserZoom } from '@/lib/players/wheel'
import { isPicturePreview } from '@/lib/preview'

import Spinner from '@/components/widgets/Spinner.vue'

const props = defineProps({
  backgroundColor: {
    type: String,
    default: '#000000'
  },
  big: {
    type: Boolean,
    default: false
  },
  defaultHeight: {
    type: Number,
    default: 0
  },
  fullScreen: {
    type: Boolean,
    default: false
  },
  highQuality: {
    type: Boolean,
    default: false
  },
  isComparing: {
    type: Boolean,
    default: false
  },
  light: {
    type: Boolean,
    default: false
  },
  marginBottom: {
    type: Number,
    default: 0
  },
  preview: {
    type: Object,
    default: () => ({})
  },
  urlPrefix: {
    type: String,
    default: null
  }
})

const emit = defineEmits([
  'loaded',
  'panzoom-changed',
  'panzoom-ready',
  'size-changed'
])

const container = ref(null)
const isLoading = ref(true)
const picture = ref(null)
const pictureBig = ref(null)
const pictureDlPath = ref('')
const pictureGif = ref(null)
const pictureGifPath = ref('')
const picturePath = ref('')
const pictureSubWrapper = ref(null)
const pictureWrapper = ref(null)

let panzoomInstance = null
let previousDimensions = null
let lastPreviewId = null
let silent = false

const status = computed(() =>
  props.preview && props.preview.status ? props.preview.status : 'ready'
)

const isAvailable = computed(
  () => !['broken', 'missing', 'processing'].includes(status.value)
)

const extension = computed(() => (props.preview ? props.preview.extension : ''))

const isGif = computed(() => extension.value === 'gif')

const isPicture = computed(() => isPicturePreview(extension.value))

const visibleImage = computed(() => {
  if (isGif.value) return pictureGif.value
  if (props.fullScreen || props.big) return pictureBig.value
  return picture.value
})

// An <img> with no src is reported as `complete` by the HTML spec, so
// guarding setupPanZoom on `.complete` alone fires the panzoom against
// a 0×0 element when the component mounts without a preview (notably
// the comparison viewer before the user picks a comparison preview).
// naturalWidth > 0 narrows the check to images that actually have
// pixel dimensions.
const isVisibleImageReady = () => {
  const img = visibleImage.value
  return !!(img && img.complete && img.naturalWidth > 0)
}

// The snapshots skip a picture that will not come: Zou could not build it or
// still builds it, or the browser could not fetch or decode it. A broken
// <img> is complete with no size, like one with no src between two files.
const isPictureUnavailable = () => {
  if (!isAvailable.value) return true
  const img = visibleImage.value
  return Boolean(img?.getAttribute('src') && img.complete && !img.naturalWidth)
}

const getNaturalDimensions = () => {
  // Measure the variant actually displayed: `big` consumers show the
  // original through pictureBig, and measuring the hidden preview-sized
  // sibling returned downscaled dimensions (low-resolution annotation
  // snapshots, display capped at the small variant's width).
  const pic = visibleImage.value
  if (!pic?.naturalWidth) return { height: 0, width: 0 }
  return { height: pic.naturalHeight, width: pic.naturalWidth }
}

const getDimensions = () => {
  let ratio = 1
  const dimensions = getNaturalDimensions()
  if (dimensions.width > 0) ratio = dimensions.height / dimensions.width
  let width = dimensions.width
  if (width > container.value.offsetWidth && container.value.offsetWidth > 0) {
    width = container.value.offsetWidth
  }
  let height = Math.floor(width * ratio)
  if (height > props.defaultHeight) {
    height = props.defaultHeight
  }
  width = Math.floor(height / ratio)
  return { width, height }
}

const resetPicture = () => {
  // resetPicture runs asynchronously (nextTick from endLoading, watcher
  // callbacks, ResizeObserver, …) so the component may have been torn
  // down by a parent v-for in the meantime — bail out cleanly instead
  // of crashing on the now-null template refs.
  if (!container.value) return
  const heightValue = props.defaultHeight + 'px'
  container.value.style.height = heightValue
  if (pictureWrapper.value) pictureWrapper.value.style.height = heightValue
  if (pictureSubWrapper.value) {
    pictureWrapper.value.style['max-height'] = heightValue
    pictureSubWrapper.value.style['max-height'] = heightValue
    pictureSubWrapper.value.style['height'] = heightValue
  }
  let { width, height } = getDimensions()
  ;[picture.value, pictureBig.value, pictureGif.value].forEach(img => {
    if (!img) return
    img.style.width = width + 'px'
    img.style.height = height + 'px'
    img.width = width
    img.height = height
  })

  if (props.fullScreen) {
    pictureBig.value.style.maxHeight = `calc(100vh - ${props.marginBottom}px)`
  }

  if (isPicture.value) {
    const pictureElement = visibleImage.value
    if (!pictureElement) return
    const picturePosition = pictureElement.getBoundingClientRect()
    const containerPosition = container.value.getBoundingClientRect()
    const top = picturePosition.top - containerPosition.top
    const left = picturePosition.left - containerPosition.left
    width = picturePosition.width
    height = picturePosition.height

    // resetPanZoom is intentionally NOT called here: resetPicture
    // runs on every load / resize / mode toggle, and zeroing the
    // panzoom transform on each tick would erase any user zoom right
    // as panzoom's rAF tries to apply it. Preview-swap watchers
    // (below) still reset explicitly.

    if (
      !previousDimensions ||
      previousDimensions.width !== width ||
      previousDimensions.height !== height ||
      previousDimensions.left !== left ||
      previousDimensions.top !== top
    ) {
      emit('size-changed', { width, height, top, left })
    }
    previousDimensions = { width, height, top, left }
  }
}

const setPictureEmptyPath = () => {
  if (isGif.value && isPicture.value) {
    pictureGifPath.value = null
  } else if (props.preview && isPicture.value) {
    picturePath.value = null
    pictureDlPath.value = null
  }
}

const setPictureDlPath = () => {
  if (props.preview && isAvailable.value && isPicture.value) {
    const previewId = props.preview.id
    // Shared playlist links serve downloads from a flatter route
    // (.../<token>/preview-files/<id>/download) than the regular API.
    pictureDlPath.value = props.urlPrefix
      ? `${props.urlPrefix}/preview-files/${previewId}/download`
      : `/api/pictures/originals/preview-files/${previewId}/download`
  } else {
    pictureDlPath.value = null
  }
}

const setPicturePath = () => {
  const base = props.urlPrefix || '/api'
  if (isGif.value && isAvailable.value && isPicture.value) {
    const previewId = props.preview.id
    pictureGifPath.value = `${base}/pictures/originals/preview-files/${previewId}.gif`
  } else if (props.preview && isAvailable.value && isPicture.value) {
    const previewId = props.preview.id
    // Originals for shared links or high-quality mode; the lighter previews variant otherwise.
    picturePath.value =
      props.urlPrefix || props.highQuality
        ? `${base}/pictures/originals/preview-files/${previewId}.png`
        : `${base}/pictures/previews/preview-files/${previewId}.png`
  }
  setPictureDlPath()
}

const endLoading = () => {
  // Refs can be null while the component is being torn down / rebuilt
  // by a parent v-for (previews change) — isVisibleImageReady tolerates
  // that window. Clearing the spinner keys off the image actually
  // displayed: the fullScreen-only branches used to clear it when the
  // hidden sibling finished (blank viewer in big mode on slow links),
  // and pictureGif.complete is true for every non-gif preview (an <img>
  // without src reports complete).
  if (isVisibleImageReady()) {
    isLoading.value = false
  }
  emit('loaded')
  nextTick(() => {
    resetPicture()
    // Bind (or rebind) panzoom only once the visible image has actual
    // pixel dimensions. Wiring it on an unsized img leaves panzoom's
    // bounds clamp computing against a 0×0 bbox, so the next pan / zoom
    // / cross-viewer sync ends up off-centre — which is what users on
    // slow connections were observing.
    if (isVisibleImageReady()) setupPanZoom()
  })
}

const emitPanZoom = pz => {
  if (silent) return
  const { x, y, scale } = pz.getTransform()
  emit('panzoom-changed', { x, y, scale, source: 'picture' })
}

// Bind a single panzoom to whichever img is currently visible.
// The three <img> tags (picture / pictureBig / pictureGif) share the
// same parent, and panzoom attaches its wheel listener on
// `domElement.parentElement`. Creating one panzoom per img would
// stack three listeners on the same div, all responding to every
// wheel event and racing on the shared focal-point math. The hidden
// images (bbox 0×0) bypass bounds, win the race, and the visible
// one's transform never lands.
const setupPanZoom = () => {
  if (panzoomInstance) {
    panzoomInstance.dispose()
    panzoomInstance = null
  }
  const target = visibleImage.value
  if (!target) return
  // panzoom listens on `target.parentElement`, which is the unstyled
  // v-show wrapper around the imgs. That wrapper stretches with the
  // surrounding flex layout and gains gutters on the sides of the
  // image, so without these guards a click / wheel in the empty area
  // around the picture would still trigger pan or zoom. Ignore any
  // event whose target isn't the image itself. The AnnotationCanvas
  // wheel forwarder dispatches on `target` directly, so wheel-from-
  // overlay (zoom while drawing) keeps working.
  panzoomInstance = createPanzoom(target, {
    bounds: true,
    boundsPadding: 0.2,
    maxZoom: 5,
    minZoom: 1,
    smoothScroll: false,
    beforeMouseDown: e => e.target !== target,
    // Zoom is a Ctrl+wheel gesture: a plain wheel keeps scrolling the
    // surrounding widgets/page.
    beforeWheel: e => !e.ctrlKey || e.target !== target,
    // panzoom otherwise puts tabindex=0 on the owner and steals arrow
    // keys / +/- to pan and zoom — those shortcuts are owned by the
    // player (frame stepping, annotation navigation), so disable them.
    disableKeyboardInteraction: true
  })
  panzoomInstance.on('zoom', () => emitPanZoom(panzoomInstance))
  panzoomInstance.on('pan', () => emitPanZoom(panzoomInstance))
  // Panzoom is live by default. Consumers that want it paused
  // (e.g. SharedPlaylistPlayer's "enable zoom" toggle) call
  // pausePanZoom() through the exposed method.
  // Tell the parent that a fresh instance exists so it can re-push
  // the comparison sync transform that arrived earlier (while the
  // panzoom didn't exist yet and the setPanZoom call was a no-op).
  emit('panzoom-ready')
}

const resetPanZoom = () => {
  setPanZoom(0, 0, 1)
}

const pausePanZoom = () => {
  panzoomInstance?.pause()
}

const resumePanZoom = () => {
  panzoomInstance?.resume()
}

const setPanZoom = (x, y, scale) => {
  if (!panzoomInstance) return
  silent = true
  const actualScale = panzoomInstance.getTransform().scale
  const zoomFactor = scale / actualScale
  panzoomInstance.moveTo(x, y)
  panzoomInstance.setTransformOrigin({ x, y })
  panzoomInstance.zoomTo(x, y, zoomFactor)
  // Passing null clears the override so subsequent wheel zooms use the
  // cursor as focal point. Passing {x:0,y:0} would lock zoom at the
  // top-left corner.
  panzoomInstance.setTransformOrigin(null)
  nextTick(() => {
    silent = false
  })
}

const panBy = (dx, dy) => panPanzoomBy(panzoomInstance, dx, dy)

const zoomAt = (clientX, clientY, ratio) =>
  zoomPanzoomAt(panzoomInstance, visibleImage.value, clientX, clientY, ratio)

// Direct accessor so consumers can read the visible <img> without
// going through Vue's exposed-ref auto-unwrap, which has been
// returning the wrong element in MultiPictureViewer's nested setup.
const getPictureElement = () => {
  if (isGif.value) return pictureGif.value
  if (props.fullScreen || props.big) return pictureBig.value
  return picture.value
}

// Watchers

watch(
  () => props.fullScreen,
  () => {
    resetPanZoom()
    if (props.fullScreen) {
      isLoading.value = true
      setPictureDlPath()
      if (pictureBig.value.complete) isLoading.value = false
    } else {
      setPicturePath()
    }
  }
)

watch(isLoading, () => {
  if (!isLoading.value) {
    setTimeout(resetPicture, 100)
  }
})

watch(
  () => props.light,
  () => {
    resetPanZoom()
    resetPicture()
  }
)

watch(
  () => props.isComparing,
  () => {
    resetPanZoom()
    setTimeout(() => {
      resetPicture()
    }, 20)
  }
)

watch(
  () => props.preview,
  () => {
    if (props.preview && props.preview.id !== lastPreviewId) {
      lastPreviewId = props.preview.id
      resetPanZoom()
      isLoading.value = true
      setPictureEmptyPath()
      nextTick(() => {
        // Deferred like resetPicture: the viewer may be gone by now.
        if (!container.value) return
        resetPicture()
        setPicturePath()
        if (props.fullScreen) {
          if (pictureBig.value.complete) {
            resetPicture()
          }
        } else {
          nextTick(resetPicture)
        }
      })
    }
  }
)

// A preview whose variants were being built turns ready in place, under
// the same id: the watcher above never runs for it.
watch(isAvailable, setPicturePath)

// Re-bind panzoom whenever the visible image changes (mode toggle,
// preview swap, gif/png switch). Otherwise the single instance would
// stay bound to the previous img and lose sync with the displayed
// one.
watch(visibleImage, () => {
  // Wait for the new visible image to be loaded before binding panzoom;
  // endLoading will rebind once its load event fires. Binding now would
  // recreate the instance against an unsized target and leave the
  // picture off-centre on slow loads.
  if (isVisibleImageReady()) setupPanZoom()
})

// Lifecycle

onMounted(() => {
  container.value.style.height = props.defaultHeight + 'px'
  isLoading.value = true
  setPictureEmptyPath()
  if (picture.value.complete) {
    resetPicture()
  }
  picture.value.addEventListener('load', endLoading)
  pictureBig.value.addEventListener('load', endLoading)
  pictureGif.value.addEventListener('load', endLoading)
  window.addEventListener('resize', resetPicture)
  setPicturePath()
  // Cached-image case: load may have fired before the listener was
  // attached. For uncached images the bind happens later in endLoading.
  if (isVisibleImageReady()) setupPanZoom()
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resetPicture)
  panzoomInstance?.dispose()
  panzoomInstance = null
})

defineExpose({
  getDimensions,
  getNaturalDimensions,
  getPictureElement,
  // An engine can give the size of a picture before the whole file is in.
  isPictureReady: isVisibleImageReady,
  isPictureUnavailable,
  panBy,
  pausePanZoom,
  resetPanZoom,
  resetPicture,
  resumePanZoom,
  setPanZoom,
  visibleImage,
  zoomAt
})
</script>

<style lang="scss" scoped>
.picture-player {
  display: flex;
  flex-direction: column;
  align-content: flex-end;
  border-radius: var(--radius-sm);
  height: 100%;
  width: 100%;
  text-align: center;
  background: $dark-grey-2;
}

.spinner {
  margin-top: var(--space-4);
  margin-bottom: var(--space-4);
}

.picture-wrapper {
  flex: 1;
  border-radius: var(--radius-sm);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  width: 100%;
  z-index: 300;
  margin: auto;
  overflow: hidden;
}

.picture-subwrapper {
  position: relative;
  display: flex;
  align-items: center;

  // The imgs panzoom is attached to default to display: inline, which
  // adds a baseline descent gap below them inside their wrapper. The
  // wrapper's bounding rect then doesn't match the img content rect,
  // so panzoom's cursor-relative zoom math drifts.
  img {
    display: block;
  }
}
</style>
