import { flushPromises, shallowMount } from '@vue/test-utils'
import { Rect } from 'fabric'
import process from 'node:process'
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest'
import { createApp, h, markRaw, nextTick, ref } from 'vue'
import { createStore } from 'vuex'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

// Pre-load the real store to avoid a circular-import race from child components.
import '@/lib/auth'
import { useModal } from '@/composables/modal'
import clipboard from '@/lib/clipboard'

import PreviewPlayer from '@/components/players/players/PreviewPlayer.vue'

import {
  createFabricCanvas,
  pointer as mousePointer,
  tapFinger
} from '../fixtures/fabric-canvas'
import { resetFullScreen, setFullScreenElement } from '../fixtures/full-screen'

const task = {
  id: 'task-1',
  project_id: 'production-1',
  entity_id: 'entity-1',
  entity_type_name: 'Shot',
  task_type_id: 'task-type-1'
}

const preview = {
  id: 'preview-1',
  extension: 'png',
  revision: 1,
  task_id: task.id,
  annotations: []
}

// One set of spies shared by the main and the comparison viewer stubs.
const viewer = {
  extractFrame: vi.fn(),
  goNextFrame: vi.fn(),
  goPreviousFrame: vi.fn(),
  panBy: vi.fn(),
  pause: vi.fn(),
  play: vi.fn(),
  resetZoom: vi.fn(),
  resize: vi.fn(),
  resumeZoom: vi.fn(),
  setCurrentFrame: vi.fn(),
  setCurrentTimeRaw: vi.fn(),
  setPanZoom: vi.fn(),
  setSoundTime: vi.fn(),
  setVolume: vi.fn(),
  zoomAt: vi.fn()
}

const moviePreview = {
  id: 'preview-2',
  extension: 'mp4',
  revision: 1,
  task_id: task.id,
  annotations: [],
  duration: 10
}

const annotatedPreview = {
  ...preview,
  annotations: [
    {
      time: 0,
      width: 800,
      height: 600,
      drawing: {
        objects: [
          {
            id: 'stroke-1',
            type: 'path',
            path: 'M 0 0 L 10 10',
            left: 100,
            top: 50,
            scaleX: 1,
            scaleY: 1,
            stroke: '#ff0000',
            strokeWidth: 2
          }
        ]
      }
    }
  ]
}

// Enough of a fabric canvas for the annotation composable, which wires its
// handlers with on() and off().
const createFakeCanvas = () => {
  const handlers = {}
  const objects = []
  return {
    width: 800,
    height: 600,
    _objects: objects,
    contextContainer: {},
    freeDrawingBrush: { pressureManager: {} },
    add: vi.fn(),
    clear: vi.fn(),
    discardActiveObject: vi.fn(),
    fire: (event, options) =>
      (handlers[event] || []).forEach(handler => handler(options)),
    getActiveObject: vi.fn(),
    getObjects: () => objects,
    off: (event, handler) => {
      handlers[event] = (handlers[event] || []).filter(h => h !== handler)
    },
    on: (event, handler) => {
      handlers[event] = [...(handlers[event] || []), handler]
    },
    remove: vi.fn(),
    requestRenderAll: vi.fn()
  }
}

// Raw like the canvas AnnotationCanvas exposes: a reactive proxy would fail
// the identity checks of the composable.
const annotationCanvasStub = canvas => ({
  name: 'AnnotationCanvas',
  template: '<div />',
  setup: () => ({ canvas: markRaw(canvas), overlay: ref(null) })
})

// Every player a test mounts, unmounted after it: a player left in the page
// keeps answering the keys of the next tests.
const mountedPlayers = []

const mountPlayer = ({
  props = {},
  getterOverrides = {},
  config = {},
  stubs = {}
} = {}) => {
  const store = createStore({
    getters: {
      assetMap: () => new Map(),
      canEditTrim: () => () => false,
      canValidatePreviewFiles: () => () => false,
      currentUserRoleForProduction: () => () => null,
      getProductionBackgrounds: () => () => [],
      isShotsLoading: () => false,
      isTVShow: () => false,
      organisation: () => ({}),
      productionMap: () => new Map([[task.project_id, { fps: 25 }]]),
      selectedConcepts: () => new Map(),
      shotMap: () => new Map(),
      user: () => ({ id: 'user-1' }),
      ...getterOverrides
    }
  })
  store.dispatch = vi.fn(() => Promise.resolve())
  store.commit = vi.fn()

  // Attached: isVisible() reads the computed style, which a detached tree
  // lacks.
  const player = shallowMount(PreviewPlayer, {
    attachTo: document.body,
    props: { previews: [preview], task, readOnly: true, ...props },
    global: {
      config,
      stubs: {
        // The mounted hook and the ordering watcher drive the viewers; the
        // default stub has none of their methods.
        PreviewViewer: {
          name: 'PreviewViewer',
          template: '<div />',
          methods: viewer
        },
        RouterLink: { template: '<a><slot /></a>' },
        // The default stub of an async component imports it: an import still
        // running when the file ends rejects once its module runner closes.
        TaskInfo: { name: 'TaskInfo', template: '<div />' },
        VideoProgress: {
          name: 'VideoProgress',
          template: '<div />',
          methods: { updateProgressBar: () => {} }
        },
        ...stubs
      },
      plugins: [store]
    }
  })
  mountedPlayers.push(player)
  return player
}

// Finger 1 lands first, so it is the primary one.
const pointer = (target, type, { id, x, y }) => {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y
  })
  Object.defineProperties(event, {
    pointerId: { value: id },
    pointerType: { value: 'touch' },
    isPrimary: { value: id === 1 }
  })
  target.dispatchEvent(event)
}

describe('PreviewPlayer.vue', () => {
  let wrapper = null
  // callback of the last resize observer created
  let onResize = null

  beforeAll(() => {
    // jsdom has no ResizeObserver: mirror the browser check on the target.
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback) {
          this.callback = callback
          onResize = callback
        }

        observe(target) {
          if (!(target instanceof Element)) {
            throw new TypeError(
              "Failed to execute 'observe' on 'ResizeObserver': parameter 1 is not of type 'Element'."
            )
          }
        }

        unobserve() {}

        disconnect() {}
      }
    )
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    mountedPlayers.splice(0).forEach(player => {
      if (player.exists()) {
        player.unmount()
      }
    })
    wrapper = null
    vi.restoreAllMocks()
    Object.values(viewer).forEach(spy => spy.mockClear())
  })

  describe('finger navigation', () => {
    // panzoom moves the media; the bands around a picture belong to the
    // viewer.
    const viewerWith = media => ({
      name: 'PreviewViewer',
      template: `
        <div>
          <div class="picture-subwrapper">
            <div>${media}</div>
          </div>
        </div>
      `,
      computed: {
        container() {
          return this.$el
        },
        currentMediaElement() {
          return this.$el.querySelector('img, canvas')
        }
      },
      methods: viewer
    })

    it('pans a movie with one finger', async () => {
      wrapper = mountPlayer({
        props: { previews: [moviePreview] },
        stubs: { PreviewViewer: viewerWith('<canvas />') }
      })
      await nextTick()
      const movie = wrapper
        .findComponent({ ref: 'preview-viewer' })
        .find('canvas').element

      pointer(movie, 'pointerdown', { id: 1, x: 100, y: 100 })
      pointer(movie, 'pointermove', { id: 1, x: 110, y: 95 })

      expect(viewer.panBy.mock.calls).toEqual([[10, -5]])
      expect(viewer.panBy.mock.contexts.map(vm => vm.$attrs.name)).toEqual([
        'main'
      ])
    })

    // A finger in the black band above or below a picture was left out of
    // the pinch, which panned instead.
    it('pinches a picture from a finger in the band around it', async () => {
      wrapper = mountPlayer({
        stubs: { PreviewViewer: viewerWith('<img />') }
      })
      await nextTick()
      const main = wrapper.findComponent({ ref: 'preview-viewer' })
      const band = main.find('.picture-subwrapper').element

      pointer(main.find('img').element, 'pointerdown', {
        id: 1,
        x: 100,
        y: 100
      })
      pointer(band, 'pointerdown', { id: 2, x: 200, y: 100 })
      pointer(band, 'pointermove', { id: 2, x: 300, y: 100 })

      expect(viewer.zoomAt.mock.calls).toEqual([[200, 100, 2]])
      expect(viewer.zoomAt.mock.contexts.map(vm => vm.$attrs.name)).toEqual([
        'main'
      ])
    })

    describe('in a comparison', () => {
      const comparedPreview = { ...preview, id: 'preview-3', revision: 2 }
      const placeAt = (element, left) => {
        element.getBoundingClientRect = () => ({
          left,
          top: 0,
          right: left + 400,
          bottom: 300,
          width: 400,
          height: 300
        })
      }
      const openComparison = async () => {
        wrapper = mountPlayer({
          props: {
            entityPreviewFiles: {
              [task.task_type_id]: [comparedPreview, preview]
            },
            taskTypeMap: new Map([
              [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
            ])
          },
          stubs: { PreviewViewer: viewerWith('<img />') }
        })
        await nextTick()
        wrapper
          .findComponent({ name: 'PlayerComparisonBar' })
          .vm.$emit('compare-clicked')
        await flushPromises()
        return wrapper.findAllComponents({ name: 'PreviewViewer' })[1]
      }

      // A compared model turns its camera with the fingers.
      it('leaves the fingers on a compared model to its viewer', async () => {
        const model = { ...preview, id: 'preview-glb', extension: 'glb' }
        wrapper = mountPlayer({
          props: {
            entityPreviewFiles: { [task.task_type_id]: [model, preview] },
            taskTypeMap: new Map([
              [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
            ])
          },
          stubs: {
            PreviewViewer: {
              name: 'PreviewViewer',
              template: `
                <div>
                  <img v-if="$attrs.preview?.extension === 'png'" />
                  <div class="model" v-else />
                </div>
              `,
              computed: {
                container() {
                  return this.$el
                },
                currentMediaElement() {
                  return this.$el.querySelector('img')
                }
              },
              methods: viewer
            }
          }
        })
        await nextTick()
        wrapper
          .findComponent({ name: 'PlayerComparisonBar' })
          .vm.$emit('compare-clicked')
        await flushPromises()
        const target = wrapper
          .findAllComponents({ name: 'PreviewViewer' })[1]
          .find('.model').element
        const heard = vi.fn()
        target.addEventListener('pointerdown', heard)

        pointer(target, 'pointerdown', { id: 1, x: 100, y: 100 })
        pointer(target, 'pointermove', { id: 1, x: 110, y: 100 })

        expect(heard).toHaveBeenCalled()
        expect(viewer.panBy).not.toHaveBeenCalled()
      })

      // A first finger on the compared picture and a second one on the main
      // picture made panzoom divide by a length it never measured ("zoom
      // requires valid numbers").
      it('keeps the fingers on the compared picture from panzoom', async () => {
        const compared = await openComparison()
        const image = compared.find('img').element
        const heard = vi.fn()
        image.parentElement.addEventListener('touchstart', heard)

        image.dispatchEvent(new Event('touchstart', { bubbles: true }))

        expect(heard).not.toHaveBeenCalled()
      })

      // The compared picture mirrors the main one, which sits 20 px into its
      // viewer. Side by side, the compared viewer stands 500 px to the right,
      // its picture 30 px into it; laid over, it shares the box of the main
      // viewer, its picture elsewhere in it.
      const pinchCompared = async ({ viewerAt, imageAt }) => {
        const compared = await openComparison()
        const main = wrapper.findComponent({ ref: 'preview-viewer' })
        const image = compared.find('img').element
        placeAt(main.element, 0)
        placeAt(main.find('img').element, 20)
        placeAt(compared.element, viewerAt)
        placeAt(image, imageAt)

        pointer(image, 'pointerdown', { id: 1, x: imageAt + 100, y: 100 })
        pointer(image, 'pointerdown', { id: 2, x: imageAt + 200, y: 100 })
        pointer(image, 'pointermove', { id: 2, x: imageAt + 300, y: 100 })
      }
      const mainZooms = () =>
        viewer.zoomAt.mock.calls.filter(
          (_, i) => viewer.zoomAt.mock.contexts[i].$attrs.name === 'main'
        )

      it('zooms the main picture at the spot pinched beside it', async () => {
        await pinchCompared({ viewerAt: 500, imageAt: 530 })
        expect(viewer.zoomAt).toHaveBeenCalledTimes(1)
        expect(mainZooms()).toEqual([[220, 100, 2]])
      })

      it('zooms the main picture at the spot pinched over it', async () => {
        await pinchCompared({ viewerAt: 0, imageAt: 50 })
        expect(viewer.zoomAt).toHaveBeenCalledTimes(1)
        expect(mainZooms()).toEqual([[250, 100, 2]])
      })

      // The band around the compared picture belongs to its viewer.
      it('zooms the main picture from the band of the compared one', async () => {
        const compared = await openComparison()
        const main = wrapper.findComponent({ ref: 'preview-viewer' })
        const image = compared.find('img').element
        const band = compared.find('.picture-subwrapper').element
        placeAt(main.element, 0)
        placeAt(main.find('img').element, 20)
        placeAt(compared.element, 500)
        placeAt(image, 530)

        pointer(band, 'pointerdown', { id: 1, x: 600, y: 100 })
        pointer(image, 'pointerdown', { id: 2, x: 700, y: 100 })
        pointer(image, 'pointermove', { id: 2, x: 800, y: 100 })

        expect(viewer.zoomAt).toHaveBeenCalledTimes(1)
        expect(mainZooms()).toEqual([[190, 100, 2]])
      })
    })

    // Fingers on the annotations move the media of the main viewer: the
    // comparison viewer only mirrors it.
    it('zooms the main viewer with a pinch on the annotations', async () => {
      wrapper = mountPlayer({
        stubs: {
          AnnotationCanvas: {
            name: 'AnnotationCanvas',
            template: '<div ref="overlay"><canvas /></div>',
            setup: () => ({ overlay: ref(null) })
          }
        }
      })
      await nextTick()
      const upper = wrapper
        .findComponent({ ref: 'main-annotation-canvas' })
        .find('canvas').element

      pointer(upper, 'pointerdown', { id: 1, x: 100, y: 100 })
      pointer(upper, 'pointerdown', { id: 2, x: 200, y: 100 })
      pointer(upper, 'pointermove', { id: 2, x: 300, y: 100 })

      expect(viewer.zoomAt.mock.calls).toEqual([[200, 100, 2]])
      expect(viewer.zoomAt.mock.contexts.map(vm => vm.$attrs.name)).toEqual([
        'main'
      ])
    })

    it.each([
      ['pencil', 'pencil-annotate-clicked'],
      ['eraser', 'erase-clicked'],
      ['shape', 'shape-mode-clicked'],
      ['text', 'type-clicked']
    ])('hands a finger on the annotations to the %s', async (tool, click) => {
      wrapper = mountPlayer({
        stubs: {
          AnnotationCanvas: {
            name: 'AnnotationCanvas',
            template: '<div ref="overlay"><canvas /></div>',
            setup: () => ({
              canvas: markRaw(createFakeCanvas()),
              overlay: ref(null)
            })
          }
        }
      })
      await nextTick()
      wrapper.findComponent({ name: 'PlayerAnnotationBar' }).vm.$emit(click)
      await nextTick()
      const upper = wrapper
        .findComponent({ ref: 'main-annotation-canvas' })
        .find('canvas').element
      const heard = []
      upper.addEventListener('pointerdown', event =>
        heard.push(event.pointerType)
      )

      vi.useFakeTimers()
      pointer(upper, 'pointerdown', { id: 1, x: 100, y: 100 })
      pointer(upper, 'pointermove', { id: 1, x: 105, y: 100 })
      vi.advanceTimersByTime(300)
      vi.useRealTimers()

      expect(heard).toEqual(['touch'])
      expect(viewer.panBy).not.toHaveBeenCalled()
    })
  })

  describe('movie playback', () => {
    it('keeps the frame and the playback across a quality switch', async () => {
      // The LD/HD reload fires video-loaded again: the player reset the
      // frame to 0 and left the play button on a decoder the reload paused.
      wrapper = mountPlayer({ props: { previews: [moviePreview] } })
      await nextTick()
      const mainViewer = wrapper.findAllComponents({ name: 'PreviewViewer' })[0]
      mainViewer.vm.$emit('video-loaded')
      wrapper.vm.setCurrentFrame(87)
      wrapper.vm.play()
      viewer.play.mockClear()
      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('update:isHd', true)
      await nextTick()
      mainViewer.vm.$emit('video-loaded')
      expect(viewer.setCurrentFrame).toHaveBeenLastCalledWith(87)
      expect(viewer.play).toHaveBeenCalledTimes(1)
    })

    it('starts a trimmed shot on its handle-in frame at any fps', async () => {
      // 120 * 0.0333 (rounded frame duration) is frame 119.88 at 30 fps: the
      // play jump landed one frame before the trim.
      wrapper = mountPlayer({
        props: { previews: [moviePreview] },
        getterOverrides: {
          productionMap: () => new Map([[task.project_id, { fps: 30 }]]),
          shotMap: () =>
            new Map([[task.entity_id, { id: task.entity_id, data: { handle_in: 120 } }]])
        }
      })
      await nextTick()
      wrapper.vm.play()
      expect(viewer.setCurrentTimeRaw.mock.calls[0][0]).toBeCloseTo(
        120 / 30 + 0.001,
        6
      )
    })

    // The main movie cannot be read: its play ends at once, and the
    // compared movie stays still under a play button.
    it('leaves the comparison still when the movie cannot be played', async () => {
      const comparisonPlay = vi.fn()
      wrapper = mountPlayer({
        props: {
          previews: [moviePreview],
          entityPreviewFiles: {
            [task.task_type_id]: [
              { ...moviePreview, id: 'preview-3', revision: 2 },
              moviePreview
            ]
          },
          taskTypeMap: new Map([
            [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
          ])
        },
        stubs: {
          PreviewViewer: {
            name: 'PreviewViewer',
            template: '<div />',
            emits: ['play-ended'],
            methods: {
              ...viewer,
              play() {
                if (this.$attrs.name === 'main') this.$emit('play-ended')
                else comparisonPlay()
              }
            }
          }
        }
      })
      await nextTick()
      wrapper
        .findComponent({ name: 'PlayerComparisonBar' })
        .vm.$emit('compare-clicked')
      await flushPromises()

      wrapper.vm.play()

      expect(comparisonPlay).not.toHaveBeenCalled()
      expect(
        wrapper.findComponent({ name: 'PlayerPlaybackBar' }).props('isPlaying')
      ).toBe(false)
    })

    // The playback wipes the canvas, and the movie stops on the frame it
    // shows: no frame change reloaded its drawing.
    it('shows the drawing of the frame a movie stops on', async () => {
      const [drawing] = annotatedPreview.annotations
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        props: {
          previews: [{ ...moviePreview, annotations: [{ ...drawing, time: 4 }] }]
        },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      const togglePlayback = () =>
        window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
      togglePlayback()
      wrapper
        .findAllComponents({ name: 'PreviewViewer' })[0]
        .vm.$emit('frame-update', 100)
      await flushPromises()
      canvas.add.mockClear()

      togglePlayback()
      await flushPromises()

      expect(canvas.add.mock.calls.map(([object]) => object.id)).toEqual([
        'stroke-1'
      ])
    })
  })

  // The arrows, Home, End and the drawing keys (, and .) wipe the canvas,
  // then the frame the movie goes to reloads its drawing. A picture has no
  // frame to go to, and a movie stops at its ends: nothing reloaded the
  // drawing there.
  describe('frame keys', () => {
    const press = key =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key }))

    // 250 frames at 25 fps for the movie.
    const mountOnFrame = async (shown, frame = 0) => {
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        props: { previews: [shown] },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      if (frame > 0) {
        wrapper
          .findAllComponents({ name: 'PreviewViewer' })[0]
          .vm.$emit('frame-update', frame)
        await flushPromises()
      }
      canvas.clear.mockClear()
      return canvas
    }

    it.each(['ArrowLeft', 'ArrowRight', ',', '.'])(
      'keeps the drawing of a picture on %s',
      async key => {
        const canvas = await mountOnFrame(annotatedPreview)

        press(key)

        expect(canvas.clear).not.toHaveBeenCalled()
      }
    )

    it.each([
      ['first', 0, 'ArrowLeft'],
      ['last', 249, 'ArrowRight']
    ])('keeps the drawing of the %s frame of a movie', async (_, frame, key) => {
      const canvas = await mountOnFrame(moviePreview, frame)

      press(key)

      expect(canvas.clear).not.toHaveBeenCalled()
    })

    it.each([
      ['ArrowLeft', 'goPreviousFrame'],
      ['ArrowRight', 'goNextFrame']
    ])('steps a movie one frame on %s', async (key, step) => {
      const canvas = await mountOnFrame(moviePreview, 100)

      press(key)

      expect(viewer[step]).toHaveBeenCalledTimes(1)
      expect(canvas.clear).toHaveBeenCalled()
    })

    it.each([
      ['first', 'Home', 0],
      ['last', 'End', 249]
    ])(
      'keeps the drawing of the %s frame of a movie on %s',
      async (_, key, frame) => {
        const canvas = await mountOnFrame(moviePreview, frame)

        press(key)

        expect(canvas.clear).not.toHaveBeenCalled()
      }
    )

    it.each([
      ['Home', 0],
      ['End', 249]
    ])('takes a movie to its first or last frame on %s', async (key, frame) => {
      const canvas = await mountOnFrame(moviePreview, 100)
      viewer.setCurrentFrame.mockClear()

      press(key)

      expect(viewer.setCurrentFrame).toHaveBeenCalledWith(frame)
      expect(canvas.clear).toHaveBeenCalled()
    })

    it('takes a movie to its next drawing on .', async () => {
      const [drawing] = annotatedPreview.annotations
      const canvas = await mountOnFrame({
        ...moviePreview,
        annotations: [{ ...drawing, time: 4 }]
      })
      viewer.setCurrentFrame.mockClear()

      press('.')

      expect(viewer.setCurrentFrame).toHaveBeenCalledWith(100)
      expect(canvas.clear).toHaveBeenCalled()
    })
  })

  // The trim belongs to the shot, not to a revision: an end handle left at
  // the clip end must not pin the length of the revision on screen.
  describe('trim handles', () => {
    // 250 frames at 25 fps.
    const mountTrimmable = async data => {
      wrapper = mountPlayer({
        props: { previews: [moviePreview], readOnly: false },
        getterOverrides: {
          canEditTrim: () => () => true,
          shotMap: () =>
            new Map([[task.entity_id, { id: task.entity_id, data }]])
        }
      })
      await nextTick()
    }

    const savedData = () =>
      wrapper.vm.$store.dispatch.mock.calls.find(
        ([action]) => action === 'editShot'
      )?.[1].data

    const dragHandle = (event, frameNumber) =>
      wrapper
        .findComponent({ name: 'VideoProgress' })
        .vm.$emit(event, { frameNumber, save: true })

    it('leaves the end untrimmed when only the start handle moves', async () => {
      await mountTrimmable({ fps: 25 })
      dragHandle('handle-in-changed', 5)
      expect(savedData()).toEqual({ fps: 25, handle_in: 5 })
    })

    it('clears the end trim when its handle goes back to the clip end', async () => {
      await mountTrimmable({ handle_in: 5, handle_out: 200 })
      dragHandle('handle-out-changed', 250)
      expect(savedData()).toEqual({ handle_in: 5, handle_out: null })
    })

    it('saves an end handle moved inside the clip', async () => {
      await mountTrimmable({})
      dragHandle('handle-out-changed', 200)
      expect(savedData()).toEqual({ handle_out: 200 })
    })

    // A trim set on a longer revision lies past the end of this one.
    it('keeps an end trim set on a longer revision when the start handle moves', async () => {
      await mountTrimmable({ handle_out: 300 })
      dragHandle('handle-in-changed', 5)
      expect(savedData()).toEqual({ handle_in: 5, handle_out: 300 })
    })

    // The entity type of an asset task is its asset type: the task type
    // tells the asset apart.
    it('shows and saves the trim of an asset', async () => {
      const assetTaskType = { id: 'task-type-modeling', for_entity: 'Asset' }
      wrapper = mountPlayer({
        props: {
          previews: [moviePreview],
          readOnly: false,
          task: {
            ...task,
            entity_type_name: 'Character',
            task_type_id: assetTaskType.id
          }
        },
        getterOverrides: {
          assetMap: () =>
            new Map([[task.entity_id, { id: task.entity_id, data: { handle_out: 200 } }]]),
          canEditTrim: () => () => true,
          taskTypeMap: () => new Map([[assetTaskType.id, assetTaskType]])
        }
      })
      await nextTick()
      const progress = wrapper.findComponent({ name: 'VideoProgress' })
      expect(progress.attributes('handle-out')).toBe('200')

      dragHandle('handle-in-changed', 5)

      expect(wrapper.vm.$store.dispatch).toHaveBeenCalledWith('editAsset', {
        id: task.entity_id,
        data: { handle_in: 5, handle_out: 200 }
      })
    })

    it('copies the moved handle on the preview file on screen', async () => {
      await mountTrimmable({})
      dragHandle('handle-in-changed', 5)
      await flushPromises()
      const [, payload] = wrapper.vm.$store.dispatch.mock.calls.find(
        ([action]) => action === 'updatePreviewTrim'
      )
      expect(payload.preview.id).toBe(moviePreview.id)
      expect(payload.trim).toEqual({ handle_in: 5 })
    })
  })

  // An extra preview of the revision has a timeline of its own: it keeps
  // its own trim on its preview file, the shot trim stays on the main one.
  describe('extra preview trim handles', () => {
    const extraPreview = {
      ...moviePreview,
      id: 'preview-extra',
      position: 2,
      duration: 4,
      handle_in: 10,
      handle_out: 80
    }

    const mountOnExtra = async ({ extra = extraPreview, canEdit = true } = {}) => {
      wrapper = mountPlayer({
        props: { previews: [moviePreview, extra], readOnly: false },
        getterOverrides: {
          canEditTrim: () => () => canEdit,
          shotMap: () =>
            new Map([
              [
                task.entity_id,
                { id: task.entity_id, data: { handle_in: 3, handle_out: 200 } }
              ]
            ])
        }
      })
      await nextTick()
      wrapper.findComponent({ name: 'BrowsingBar' }).vm.$emit('next-clicked')
      await nextTick()
    }

    const progress = () => wrapper.findComponent({ name: 'VideoProgress' })
    const dispatched = action =>
      wrapper.vm.$store.dispatch.mock.calls.filter(([a]) => a === action)
    const dragHandle = (event, frameNumber) =>
      progress().vm.$emit(event, { frameNumber, save: true })

    it('shows the trim of the extra preview, not the one of the shot', async () => {
      await mountOnExtra()
      expect(progress().vm.$attrs['handle-in']).toBe(10)
      expect(progress().vm.$attrs['handle-out']).toBe(80)
    })

    it('falls back to the clip bounds when the extra preview has no trim', async () => {
      await mountOnExtra({ extra: { ...extraPreview, handle_in: null, handle_out: null } })
      expect(progress().vm.$attrs['handle-in']).toBe(0)
      expect(progress().vm.$attrs['handle-out']).toBe(100)
    })

    it('saves a moved handle on the preview file, not on the shot', async () => {
      await mountOnExtra()
      dragHandle('handle-in-changed', 20)
      expect(dispatched('editShot')).toHaveLength(0)
      const [[, payload]] = dispatched('updatePreviewTrim')
      expect(payload.preview.id).toBe('preview-extra')
      expect(payload.trim).toEqual({ handle_in: 20 })
    })

    it('clears the end trim when its handle goes back to the clip end', async () => {
      await mountOnExtra()
      dragHandle('handle-out-changed', 100)
      const [[, payload]] = dispatched('updatePreviewTrim')
      expect(payload.trim).toEqual({ handle_out: null })
    })

    it('keeps the handles frozen for users who cannot edit the trim', async () => {
      await mountOnExtra({ canEdit: false })
      dragHandle('handle-in-changed', 20)
      expect(dispatched('updatePreviewTrim')).toHaveLength(0)
      expect(progress().vm.$attrs['handle-in']).toBe(10)
    })
  })

  // Like the playlists, by a frame of the production, up to its last frame.
  describe('sound keys', () => {
    const soundPreview = { ...preview, id: 'preview-sound', extension: 'mp3' }
    const press = key =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    const soundTimes = () => viewer.setSoundTime.mock.calls.map(([t]) => t)

    const mountOnSound = async time => {
      wrapper = mountPlayer({ props: { previews: [soundPreview] } })
      await nextTick()
      const [main] = wrapper.findAllComponents({ name: 'PreviewViewer' })
      main.vm.$emit('sound-duration-changed', 3)
      main.vm.$emit('sound-time-update', time)
      await nextTick()
      viewer.setCurrentFrame.mockClear()
      return main
    }

    it('steps the sound, not the hidden movie', async () => {
      await mountOnSound(1.5)

      press('ArrowRight')
      press('ArrowLeft')
      press('Home')
      press('End')

      const times = soundTimes()
      expect(times).toHaveLength(4)
      expect(times[0]).toBeCloseTo(1.52)
      expect(times[1]).toBeCloseTo(1.44)
      expect(times[2]).toBe(0)
      expect(times[3]).toBeCloseTo(2.96)
      expect(viewer.goNextFrame).not.toHaveBeenCalled()
      expect(viewer.goPreviousFrame).not.toHaveBeenCalled()
      expect(viewer.setCurrentFrame).not.toHaveBeenCalled()
      expect(viewer.pause).not.toHaveBeenCalled()
    })

    it('keeps the sound between its first and last frames', async () => {
      const main = await mountOnSound(2.96)
      press('ArrowRight')
      main.vm.$emit('sound-time-update', 0)
      await nextTick()
      press('ArrowLeft')
      expect(soundTimes()).toEqual([2.96, 0])
    })

    it('starts a new sound from its first frame', async () => {
      const main = await mountOnSound(2)
      main.vm.$emit('sound-duration-changed', 0)
      main.vm.$emit('sound-duration-changed', 3)
      await nextTick()
      press('ArrowRight')
      expect(soundTimes()[0]).toBeCloseTo(0.04)
    })
  })

  // The mute and the volume come back on the next visit, in the keys the
  // Playlists page shares.
  describe('mute', () => {
    const playbackBar = () =>
      wrapper.findComponent({ name: 'PlayerPlaybackBar' })

    afterEach(() => {
      localStorage.removeItem('player:muted')
      localStorage.removeItem('player:volume')
    })

    // ButtonSound gives back 50 on an unmute, the volume the player already
    // has after a muted visit: no volume change follows.
    it('plays at the volume of an unmute after a muted visit', async () => {
      localStorage.setItem('player:muted', 'true')
      localStorage.setItem('player:volume', '0')
      wrapper = mountPlayer({ props: { previews: [moviePreview] } })
      await nextTick()

      playbackBar().vm.$emit('update:isMuted', false)
      await nextTick()

      expect(viewer.setVolume.mock.calls.at(-1)).toEqual([50])
      expect(localStorage.getItem('player:muted')).toBe('false')
      expect(localStorage.getItem('player:volume')).toBe('50')
    })

    // The playlist modal, opened over the task panel, stores a mute this
    // player never saw.
    it('stores the mute with the volume', async () => {
      wrapper = mountPlayer({ props: { previews: [moviePreview] } })
      await nextTick()
      localStorage.setItem('player:muted', 'true')

      playbackBar().vm.$emit('update:volume', 70)
      await nextTick()

      expect(localStorage.getItem('player:volume')).toBe('70')
      expect(localStorage.getItem('player:muted')).toBe('false')
    })

    // Unmuted, a stored 0 can only be what such an unmute left before it
    // stored its volume.
    it('reads an unmuted volume of 0 as the default', async () => {
      localStorage.setItem('player:muted', 'false')
      localStorage.setItem('player:volume', '0')
      wrapper = mountPlayer({ props: { previews: [moviePreview] } })
      await nextTick()

      expect(viewer.setVolume.mock.calls.at(-1)).toEqual([50])
    })
  })

  // Annotations go on movies and pictures only: the canvas hides over a
  // sound, but a paste still saved there what nothing showed again.
  describe('sound annotations', () => {
    afterEach(() => {
      clipboard.copyAnnotations([])
    })

    it('pastes no annotation on a sound', async () => {
      const canvas = { ...createFakeCanvas(), setActiveObject: vi.fn() }
      wrapper = mountPlayer({
        props: {
          previews: [{ ...preview, id: 'preview-sound', extension: 'mp3' }],
          readOnly: false
        },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      clipboard.copyAnnotations({
        mainObject: { clone: async () => ({ left: 0, top: 0, set: vi.fn() }) },
        subObjects: []
      })
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'v', ctrlKey: true })
      )
      await flushPromises()
      expect(canvas.add).not.toHaveBeenCalled()
    })
  })

  describe('switching the annotation tool', () => {
    let canvas, destroy
    const onError = vi.fn()

    const press = key =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    // A finger on the toolbar, while the mouse is down on the canvas.
    const click = event => {
      tapFinger()
      wrapper.findComponent({ name: 'PlayerAnnotationBar' }).vm.$emit(event)
    }
    const send = (type, x, y) =>
      canvas.upperCanvasEl.dispatchEvent(mousePointer(type, x, y))

    beforeEach(async () => {
      ;({ canvas, destroy } = createFabricCanvas())
      window.addEventListener('error', onError)
      wrapper = mountPlayer({
        props: { readOnly: false },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await flushPromises()
    })

    afterEach(() => {
      window.removeEventListener('error', onError)
      onError.mockClear()
      wrapper.unmount()
      destroy()
    })

    // The pointer still down at the change, by a key or by a second pointer on
    // the toolbar, the new tool got the end of a stroke it had not seen begin:
    // it threw, or lost the stroke.
    const strokeInterruptedBy = async changeTool => {
      send('pointerdown', 50, 50)
      send('pointermove', 80, 80)
      changeTool()
      await nextTick()
      send('pointermove', 200, 200)
      send('pointerup', 200, 200)
      await flushPromises()
    }

    it.each([
      ['d turns it off', () => press('d')],
      ['e picks the eraser', () => press('e')],
      ['its button turns it off', () => click('pencil-annotate-clicked')],
      ['a button picks the eraser', () => click('erase-clicked')],
      ['a button picks the shapes', () => click('shape-mode-clicked')],
      ['a button picks the text', () => click('type-clicked')]
    ])('keeps the stroke of the pencil when %s', async (_, changeTool) => {
      press('d')
      await nextTick()

      await strokeInterruptedBy(changeTool)

      expect(canvas.getObjects()).toHaveLength(1)
      expect(canvas.getObjects()[0].getBoundingRect().width).toBeLessThan(100)
    })

    it.each([
      ['e turns it off', () => press('e')],
      ['d picks the pencil', () => press('d')],
      ['its button turns it off', () => click('erase-clicked')],
      ['a button picks the pencil', () => click('pencil-annotate-clicked')],
      ['a button picks the shapes', () => click('shape-mode-clicked')],
      ['a button picks the text', () => click('type-clicked')]
    ])('keeps what the eraser went over when %s', async (_, changeTool) => {
      const shape = new Rect({ left: 60, top: 60, width: 80, height: 80 })
      canvas.add(shape)
      press('e')
      await nextTick()

      await strokeInterruptedBy(changeTool)

      expect(shape.eraser?.getObjects()).toHaveLength(1)
      expect(canvas.getObjects()).toEqual([shape])
      expect(onError).not.toHaveBeenCalled()
    })

    it('stops erasing once the text tool is picked', async () => {
      const shape = new Rect({ left: 60, top: 60, width: 80, height: 80 })
      canvas.add(shape)
      press('e')
      await nextTick()

      click('type-clicked')
      await nextTick()
      send('pointerdown', 50, 50)
      send('pointermove', 80, 80)
      send('pointerup', 80, 80)
      await flushPromises()

      expect(shape.eraser).toBeUndefined()
    })
  })

  // Saved at the release of the pointer, what is drawn or erased went to the
  // preview and the frame on screen by then.
  describe('leaving a preview or a frame during a stroke', () => {
    let canvas, destroy

    const note = (time, id = 'note') => ({
      time,
      width: 400,
      height: 300,
      drawing: {
        objects: [
          {
            id,
            type: 'path',
            path: 'M 0 0 L 100 100',
            left: 60,
            top: 60,
            width: 100,
            height: 100,
            scaleX: 1,
            scaleY: 1,
            stroke: '#ff0000',
            strokeWidth: 10,
            canvasWidth: 400,
            canvasHeight: 300
          }
        ]
      }
    })
    const press = (key, modifiers = {}) =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key, ...modifiers }))
    const send = (type, x, y) =>
      canvas.upperCanvasEl.dispatchEvent(mousePointer(type, x, y))
    const mainViewer = () =>
      wrapper.findAllComponents({ name: 'PreviewViewer' })[0].vm
    const savedEdits = () =>
      (wrapper.emitted('annotation-changed') || []).flatMap(
        ([{ preview: { id }, additions, updates, deletions }]) => [
          ...additions.map(({ time }) => ['drawn', id, time]),
          ...updates.map(({ time }) => ['erased', id, time]),
          ...deletions.map(({ time }) => ['deleted', id, time])
        ]
      )

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      ;({ canvas, destroy } = createFabricCanvas())
    })

    afterEach(() => {
      wrapper.unmount()
      destroy()
      vi.useRealTimers()
      viewer.goNextFrame.mockReset()
      viewer.goPreviousFrame.mockReset()
      viewer.setCurrentFrame.mockReset()
    })

    const mountDrawing = async (previews, frame = 0) => {
      wrapper = mountPlayer({
        props: { readOnly: false, previews },
        stubs: {
          AnnotationCanvas: {
            name: 'AnnotationCanvas',
            template: '<div />',
            // The other canvases of the player are static.
            setup: (_, { attrs }) => ({
              canvas: markRaw(attrs.static ? createFakeCanvas() : canvas),
              overlay: ref(null)
            })
          }
        }
      })
      await flushPromises()
      const showFrame = frame => mainViewer().$emit('frame-update', frame)
      viewer.goNextFrame.mockImplementation(() => showFrame(frame + 1))
      viewer.goPreviousFrame.mockImplementation(() => showFrame(frame - 1))
      viewer.setCurrentFrame.mockImplementation(showFrame)
      if (frame > 0) {
        showFrame(frame)
        await flushPromises()
      }
    }

    const strokeInterruptedBy = async leave => {
      send('pointerdown', 50, 50)
      send('pointermove', 100, 100)
      leave()
      await flushPromises()
      send('pointermove', 180, 180)
      send('pointerup', 180, 180)
      await flushPromises()
      // The edits go out 3 s after the first one, and the next ones once
      // those are saved.
      vi.advanceTimersByTime(3000)
      wrapper.vm.confirmAnnotationsSaved()
      await flushPromises()
    }

    const pictures = () => [
      { ...preview, annotations: [note(0, 'first')] },
      { ...preview, id: 'preview-3', annotations: [note(0, 'second')] }
    ]
    const tools = [
      ['drawn', 'd'],
      ['erased', 'e']
    ]
    const otherFiles = [
      ['the next file', () => press('k', { altKey: true })],
      ['the previous file', () => press('j', { altKey: true })],
      [
        'a file picked in the list',
        () =>
          wrapper
            .findAllComponents({ name: 'RevisionPreview' })[1]
            .vm.$emit('selected', 2)
      ]
    ]

    it.each(
      tools.flatMap(tool => otherFiles.map(file => [...tool, ...file]))
    )('saves what is %s (%s) on its file on %s', async (edit, key, _, leave) => {
      await mountDrawing(pictures())
      press(key)
      await nextTick()

      await strokeInterruptedBy(leave)

      expect(savedEdits()).toEqual([[edit, 'preview-1', 0]])
      expect(canvas.getObjects().map(({ id }) => id)).toEqual(['second'])
      expect(canvas.getObjects()[0].eraser).toBeUndefined()
    })

    // The page answers with the previews of that version.
    it.each(tools)(
      'saves what is %s (%s) on its version on a timecode of another',
      async (edit, key) => {
        const version = {
          ...preview,
          id: 'preview-5',
          revision: 2,
          annotations: [note(0, 'version')]
        }
        await mountDrawing(pictures())
        await wrapper.setProps({ lastPreviewFiles: [version, preview] })
        press(key)
        await nextTick()

        await strokeInterruptedBy(() => {
          wrapper
            .findComponent({ name: 'TaskInfo' })
            .vm.$emit('time-code-clicked', { versionRevision: '2', frame: 0 })
          wrapper.setProps({ previews: [version] })
        })

        expect(wrapper.emitted('change-current-preview')).toEqual([[version]])
        expect(savedEdits()).toEqual([[edit, 'preview-1', 0]])
        expect(canvas.getObjects().map(({ id }) => id)).toEqual(['version'])
        expect(canvas.getObjects()[0].eraser).toBeUndefined()
      }
    )

    // 25 fps: frame 100 stands at 4 s.
    const otherFrames = [
      ['ArrowRight', () => press('ArrowRight')],
      ['ArrowLeft', () => press('ArrowLeft')],
      ['Home', () => press('Home')],
      ['End', () => press('End')],
      ['the next drawing', () => press('.')],
      ['the previous drawing', () => press(',')],
      [
        'a click on the timeline',
        () =>
          wrapper
            .findComponent({ name: 'VideoProgress' })
            .vm.$emit('progress-changed', 150)
      ],
      ['the playback', () => press(' ')],
      ['a timecode of a comment', () => wrapper.vm.setCurrentFrame(50)]
    ]

    it.each(
      tools.flatMap(tool => otherFrames.map(frame => [...tool, ...frame]))
    )(
      'saves what is %s (%s) on its frame on %s',
      async (edit, key, _, leave) => {
        await mountDrawing(
          [{ ...moviePreview, annotations: [note(2), note(4), note(6)] }],
          100
        )
        press(key)
        await nextTick()

        await strokeInterruptedBy(leave)

        expect(savedEdits()).toEqual([[edit, 'preview-2', 4]])
      }
    )

    const pickShapes = () =>
      wrapper
        .findComponent({ name: 'PlayerAnnotationBar' })
        .vm.$emit('shape-mode-clicked')

    it.each(otherFiles)('saves a shape on its file on %s', async (_, leave) => {
      await mountDrawing(pictures())
      pickShapes()
      await nextTick()

      await strokeInterruptedBy(leave)

      expect(savedEdits()).toEqual([['drawn', 'preview-1', 0]])
      expect(canvas.getObjects().map(({ id }) => id)).toEqual(['second'])
    })

    it.each(otherFrames)('saves a shape on its frame on %s', async (_, leave) => {
      await mountDrawing(
        [{ ...moviePreview, annotations: [note(2), note(4), note(6)] }],
        100
      )
      pickShapes()
      await nextTick()

      await strokeInterruptedBy(leave)

      expect(savedEdits()).toEqual([['drawn', 'preview-2', 4]])
    })

    // Too late to save it on the former ones.
    it.each(tools)(
      'drops what is %s (%s) once other previews came in',
      async (_, key) => {
        await mountDrawing(pictures().slice(0, 1))
        press(key)
        await nextTick()

        await strokeInterruptedBy(() =>
          wrapper.setProps({ previews: pictures().slice(1) })
        )

        expect(savedEdits()).toEqual([])
        expect(canvas.getObjects().map(({ id }) => id)).toEqual(['second'])
        expect(canvas.getObjects()[0].eraser).toBeUndefined()
      }
    )

    // A timecode of the task panel or of the Task page: the drawing of the
    // frame left stayed over a frame without one.
    it('shows nothing of the frame left on a timecode', async () => {
      await mountDrawing(
        [{ ...moviePreview, annotations: [note(2), note(4, 'shown')] }],
        100
      )
      expect(canvas.getObjects().map(({ id }) => id)).toEqual(['shown'])

      wrapper.vm.setCurrentFrame(30)
      await flushPromises()

      expect(canvas.getObjects()).toEqual([])
    })

    // A timecode typed by hand may point past the ends of the movie: the
    // player stays on its frame, 249 the last one at 10 s.
    it.each([
      ['past the end', 249, 9.96, 300],
      ['before the start', 0, 0, -1]
    ])(
      'keeps the drawing of the frame on screen on a timecode %s',
      async (_, frame, time, target) => {
        await mountDrawing(
          [{ ...moviePreview, annotations: [note(time, 'shown')] }],
          frame
        )
        expect(canvas.getObjects().map(({ id }) => id)).toEqual(['shown'])

        wrapper.vm.setCurrentFrame(target)
        await flushPromises()

        expect(canvas.getObjects().map(({ id }) => id)).toEqual(['shown'])
      }
    )

    it('keeps playing without a drawing on a timecode past the end', async () => {
      await mountDrawing([{ ...moviePreview, annotations: [note(9.96)] }])
      wrapper.vm.play()
      mainViewer().$emit('frame-update', 249)
      await flushPromises()
      viewer.pause.mockClear()

      wrapper.vm.setCurrentFrame(300)
      await flushPromises()

      expect(viewer.pause).not.toHaveBeenCalled()
      expect(canvas.getObjects()).toEqual([])
    })
  })

  // Nothing saves the annotations of a viewer who may not annotate the task:
  // that viewer gets no tool.
  describe('annotation tools of a read-only viewer', () => {
    const annotationBar = () =>
      wrapper.findComponent({ name: 'PlayerAnnotationBar' })
    const press = (key, options = {}) =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key, ...options }))

    const mountWithCanvas = async ({ readOnly }) => {
      const canvas = { ...createFakeCanvas(), setActiveObject: vi.fn() }
      wrapper = mountPlayer({
        props: { readOnly },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      return canvas
    }

    const copyStroke = () =>
      clipboard.copyAnnotations({
        mainObject: { clone: async () => ({ left: 0, top: 0, set: vi.fn() }) },
        subObjects: []
      })

    afterEach(() => {
      clipboard.copyAnnotations([])
    })

    it.each([
      ['d', 'isDrawing'],
      ['e', 'isEraserModeOn']
    ])('turns no tool on with %s', async (key, prop) => {
      await mountWithCanvas({ readOnly: true })

      press(key)
      await nextTick()

      expect(annotationBar().props(prop)).toBe(false)
    })

    it.each([
      ['d', 'isDrawing'],
      ['e', 'isEraserModeOn']
    ])('turns a tool on with %s for a viewer who may annotate', async (key, prop) => {
      await mountWithCanvas({ readOnly: false })

      press(key)
      await nextTick()

      expect(annotationBar().props(prop)).toBe(true)
    })

    it('pastes no annotation', async () => {
      const canvas = await mountWithCanvas({ readOnly: true })
      copyStroke()

      press('v', { ctrlKey: true })
      await flushPromises()

      expect(canvas.add).not.toHaveBeenCalled()
    })

    // A stroke drawn while the viewer could annotate stays in the undo stack:
    // once the player turned read-only, undoing it changed on screen what
    // nothing saved.
    const drawStroke = canvas => {
      const stroke = {
        id: 'stroke-new',
        type: 'path',
        set(key, value) {
          this[key] = value
        },
        setControlsVisibility: () => {},
        toJSON() {
          return { id: this.id, type: this.type }
        }
      }
      canvas._objects.push(stroke)
      canvas.fire('object:added', { target: stroke })
      return stroke
    }

    it('undoes a stroke for a viewer who may annotate', async () => {
      const canvas = await mountWithCanvas({ readOnly: false })
      const stroke = drawStroke(canvas)

      press('z', { ctrlKey: true })
      await nextTick()

      expect(canvas.remove).toHaveBeenCalledWith(stroke)
    })

    it('undoes nothing once the viewer may no longer annotate', async () => {
      const canvas = await mountWithCanvas({ readOnly: false })
      drawStroke(canvas)
      await wrapper.setProps({ readOnly: true })

      press('z', { ctrlKey: true })
      await nextTick()

      expect(canvas.remove).not.toHaveBeenCalled()
    })

    it('redoes a stroke for a viewer who may annotate', async () => {
      const canvas = await mountWithCanvas({ readOnly: false })
      const stroke = drawStroke(canvas)
      press('z', { ctrlKey: true })
      await nextTick()
      canvas.add.mockClear()

      press('r', { code: 'KeyR', altKey: true })
      await nextTick()

      expect(canvas.add).toHaveBeenCalledWith(stroke)
    })

    it('redoes nothing once the viewer may no longer annotate', async () => {
      const canvas = await mountWithCanvas({ readOnly: false })
      drawStroke(canvas)
      press('z', { ctrlKey: true })
      await nextTick()
      await wrapper.setProps({ readOnly: true })
      canvas.add.mockClear()

      press('r', { code: 'KeyR', altKey: true })
      await nextTick()

      expect(canvas.add).not.toHaveBeenCalled()
    })

    it('pastes for a viewer who may annotate', async () => {
      const canvas = await mountWithCanvas({ readOnly: false })
      copyStroke()

      press('v', { ctrlKey: true })
      await flushPromises()

      expect(canvas.add).toHaveBeenCalled()
    })

    // The task panel keeps its player when it moves to another task.
    it.each([
      ['pencil', 'pencil-annotate-clicked', 'isDrawing'],
      ['eraser', 'erase-clicked', 'isEraserModeOn'],
      ['text', 'type-clicked', 'isTyping'],
      ['shape', 'shape-mode-clicked', 'isShapeMode']
    ])(
      'turns the %s off once the viewer may no longer annotate',
      async (_, event, prop) => {
        await mountWithCanvas({ readOnly: false })
        annotationBar().vm.$emit(event)
        await nextTick()
        expect(annotationBar().props(prop)).toBe(true)

        await wrapper.setProps({ readOnly: true })

        expect(annotationBar().props(prop)).toBe(false)
      }
    )
  })

  // A supervisor out of the department of the task is no artist: the strokes
  // stayed selectable for them, and Delete or a drag changed on screen what
  // nothing saves.
  describe('strokes of a read-only viewer', () => {
    const mountOnStroke = async ({ readOnly }) => {
      const canvas = createFakeCanvas()
      canvas.add.mockImplementation(object => canvas._objects.push(object))
      wrapper = mountPlayer({
        props: { previews: [annotatedPreview], readOnly },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      return canvas
    }

    it('cannot be selected', async () => {
      const canvas = await mountOnStroke({ readOnly: true })

      expect(canvas._objects.map(({ selectable }) => selectable)).toEqual([
        false
      ])
    })

    it('can be selected by a viewer who may annotate', async () => {
      const canvas = await mountOnStroke({ readOnly: false })

      expect(canvas._objects.map(({ selectable }) => selectable)).toEqual([
        true
      ])
    })

    it('cannot be selected once the viewer may no longer annotate', async () => {
      const canvas = await mountOnStroke({ readOnly: false })
      canvas.discardActiveObject.mockClear()

      await wrapper.setProps({ readOnly: true })

      expect(canvas._objects.map(({ selectable }) => selectable)).toEqual([
        false
      ])
      expect(canvas.discardActiveObject).toHaveBeenCalled()
    })
  })

  // Zou stores no duration for a sound: the bar takes the decoded one.
  describe('sound time', () => {
    const soundPreview = {
      ...preview,
      id: 'preview-sound',
      extension: 'mp3'
    }
    const viewers = () => wrapper.findAllComponents({ name: 'PreviewViewer' })
    const bar = () => wrapper.findComponent({ name: 'PlayerPlaybackBar' })

    it('shows the time and the duration of the sound', async () => {
      wrapper = mountPlayer({ props: { previews: [soundPreview] } })
      await nextTick()
      const [main, comparison] = viewers()
      comparison.vm.$emit('sound-duration-changed', 9)
      comparison.vm.$emit('sound-time-update', 7)
      await nextTick()
      expect(bar().props('currentTime')).toBe('00:00:00:00')
      expect(bar().props('maxDuration')).toBe('00:00:00:00')

      main.vm.$emit('sound-duration-changed', 3.2)
      main.vm.$emit('sound-time-update', 1.48)
      await nextTick()

      expect(bar().props('currentTime')).toBe('00:00:01:12')
      expect(bar().props('maxDuration')).toBe('00:00:03:05')
      expect(bar().props('nbFrames')).toBe(0)
    })

    it('restarts the time and the duration on a switch to a sound', async () => {
      wrapper = mountPlayer({ props: { previews: [moviePreview] } })
      await nextTick()
      const [main] = viewers()
      main.vm.$emit('duration-changed', 10)
      wrapper.vm.setCurrentFrame(50)
      await nextTick()
      expect(bar().props('currentTime')).toBe('00:00:02:00')

      await wrapper.setProps({ previews: [soundPreview] })
      main.vm.$emit('sound-duration-changed', 0)
      await nextTick()

      expect(bar().props('currentTime')).toBe('00:00:00:00')
      expect(bar().props('maxDuration')).toBe('00:00:00:00')
    })

    // A sound Zou has not processed yet loads nothing: the sound left stays
    // loaded under it, hidden.
    it('leaves nothing of the sound left to a sound not ready yet', async () => {
      wrapper = mountPlayer({ props: { previews: [soundPreview] } })
      await nextTick()
      const [main] = viewers()
      main.vm.$emit('sound-duration-changed', 3)
      main.vm.$emit('sound-time-update', 2)
      await nextTick()

      await wrapper.setProps({
        previews: [
          { ...soundPreview, id: 'preview-sound-2', status: 'processing' }
        ]
      })
      main.vm.$emit('sound-time-update', 2.1)
      await nextTick()
      expect(bar().props('currentTime')).toBe('00:00:00:00')
      expect(bar().props('maxDuration')).toBe('00:00:00:00')

      viewer.setSoundTime.mockClear()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
      expect(viewer.setSoundTime).not.toHaveBeenCalled()
    })

    // A store reload hands over new objects for the same previews: the sound
    // on screen stays loaded, and sends no new duration.
    it('keeps the sound on a reload of its preview', async () => {
      wrapper = mountPlayer({ props: { previews: [soundPreview] } })
      await nextTick()
      const [main] = viewers()
      main.vm.$emit('sound-duration-changed', 3)
      await nextTick()

      await wrapper.setProps({ previews: [{ ...soundPreview }] })
      expect(bar().props('maxDuration')).toBe('00:00:03:00')

      viewer.setSoundTime.mockClear()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
      expect(viewer.setSoundTime).toHaveBeenCalledTimes(1)
    })

    // As on a switch to another movie.
    it.each([
      ['a movie', moviePreview],
      ['another sound', { ...soundPreview, id: 'preview-sound-0' }]
    ])('ends the play on a switch from %s to a sound', async (_, previous) => {
      wrapper = mountPlayer({ props: { previews: [previous] } })
      await nextTick()
      bar().vm.$emit('play-pause-clicked')
      await nextTick()
      expect(bar().props('isPlaying')).toBe(true)

      await wrapper.setProps({ previews: [soundPreview] })
      expect(bar().props('isPlaying')).toBe(false)
    })

    it('plays on through a reload of the preview of its sound', async () => {
      wrapper = mountPlayer({ props: { previews: [soundPreview] } })
      await nextTick()
      bar().vm.$emit('play-pause-clicked')
      await nextTick()

      await wrapper.setProps({ previews: [{ ...soundPreview }] })
      expect(bar().props('isPlaying')).toBe(true)
    })

    // SMPTE: 30 frames a second at 30 fps, the 1201st frame is at 40 s.
    it('counts the time of a movie on its frames', async () => {
      wrapper = mountPlayer({
        props: { previews: [{ ...moviePreview, duration: 60 }] },
        getterOverrides: {
          productionMap: () => new Map([[task.project_id, { fps: 30 }]])
        }
      })
      await nextTick()
      const [main] = viewers()
      main.vm.$emit('duration-changed', 60)
      wrapper.vm.setCurrentFrame(1200)
      await nextTick()

      expect(bar().props('currentTime')).toBe('00:00:40:00')
      expect(bar().props('maxDuration')).toBe('00:00:59:29')
    })

    // While playing, the bar fills up to the frame the viewer numbers, plus
    // the 2 of the playback convention: the frame duration rounded to
    // 0.0333 drifted it 18 frames on, 10 minutes into a 30 fps movie.
    it('fills the progress bar on the exact frame rate while playing', async () => {
      const updateProgressBar = vi.fn()
      wrapper = mountPlayer({
        props: { previews: [{ ...moviePreview, duration: 1200 }] },
        getterOverrides: {
          productionMap: () => new Map([[task.project_id, { fps: 30 }]])
        },
        stubs: {
          VideoProgress: {
            name: 'VideoProgress',
            template: '<div />',
            methods: { updateProgressBar }
          }
        }
      })
      await nextTick()
      bar().vm.$emit('play-pause-clicked')
      await nextTick()
      const [main] = viewers()
      main.vm.$emit('time-update', 18000.5 / 30)

      expect(updateProgressBar).toHaveBeenLastCalledWith(18002)
    })

    // Pausing the sound on a switch away sends its time one last time.
    it('leaves the time of a movie to the movie', async () => {
      wrapper = mountPlayer({ props: { previews: [soundPreview] } })
      await nextTick()
      await wrapper.setProps({ previews: [moviePreview] })
      const [main] = viewers()
      main.vm.$emit('duration-changed', 10)
      main.vm.$emit('sound-time-update', 1.48)
      main.vm.$emit('sound-duration-changed', 3.2)
      await nextTick()

      expect(bar().props('currentTime')).toBe('00:00:00:00')
      expect(bar().props('maxDuration')).toBe('00:00:09:24')
    })
  })

  describe('full screen', () => {
    const soundPreview = { ...preview, id: 'preview-sound', extension: 'mp3' }

    afterEach(() => {
      delete document.fullscreen
      vi.useRealTimers()
    })

    // jsdom has no full screen: the player follows the change event.
    const enterFullScreen = async () => {
      Object.defineProperty(document, 'fullscreen', {
        configurable: true,
        value: true
      })
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await nextTick()
    }

    const leaveFullScreen = async () => {
      delete document.fullscreen
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await nextTick()
    }

    const commentToggle = () =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.attributes('icon') === 'comment')

    // The styles square the corners of the player from this class.
    it('loses its round corners in full screen only', async () => {
      wrapper = mountPlayer()
      expect(wrapper.classes()).not.toContain('is-full-screen')
      await enterFullScreen()
      expect(wrapper.classes()).toContain('is-full-screen')
      await leaveFullScreen()
      expect(wrapper.classes()).not.toContain('is-full-screen')
    })

    // The box of the panel takes the focus once the panel shows.
    it('focuses the comment box of the panel it opens', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      let displayOnFocus = null
      wrapper = mountPlayer({
        props: { readOnly: false },
        stubs: {
          PlayerAnnotationBar: false,
          TaskInfo: {
            name: 'TaskInfo',
            template: '<div />',
            methods: {
              focusCommentTextarea() {
                displayOnFocus = this.$el.style.display
              }
            }
          }
        }
      })
      await enterFullScreen()

      commentToggle().vm.$emit('click')
      await nextTick()

      expect(displayOnFocus).toBe('')
    })

    // Shift+Tab goes from the player to a comment box. The browser shows the
    // player alone in full screen: a box of the page behind it would take
    // the keys out of sight.
    describe('Shift+Tab', () => {
      let pageForm = null

      const pressShiftTab = () => {
        const event = new KeyboardEvent('keydown', {
          key: 'Tab',
          shiftKey: true,
          bubbles: true,
          cancelable: true
        })
        document.dispatchEvent(event)
        return event
      }

      const goFullScreen = async () => {
        setFullScreenElement(wrapper.element)
        await enterFullScreen()
      }

      // A comment box of the page, shown: jsdom lays nothing out.
      const addPageBox = ({ disabled = false } = {}) => {
        if (!pageForm) {
          pageForm = document.body.appendChild(document.createElement('div'))
          pageForm.className = 'add-comment'
        }
        const box = pageForm.appendChild(document.createElement('textarea'))
        box.disabled = disabled
        Object.defineProperty(box, 'offsetParent', { value: document.body })
        return box
      }

      // A modal registered with useModal, which the player yields to. In an
      // app of its own: a second mount would swap the stubs of the player.
      let closeModal = null
      const openModalHost = (parent = document.body) => {
        const element = parent.appendChild(document.createElement('div'))
        const app = createApp({
          setup: () => {
            useModal(ref(true), vi.fn())
            return () => h('div', { class: 'modal' }, [h('button', 'Cancel')])
          }
        })
        app.mount(element)
        closeModal = () => {
          app.unmount()
          element.remove()
        }
        return nextTick()
      }

      afterEach(() => {
        closeModal?.()
        closeModal = null
        pageForm?.remove()
        pageForm = null
        resetFullScreen()
      })

      // A box posting its comment is disabled: Shift+Tab goes past it.
      it('focuses the comment box of the page out of full screen', async () => {
        addPageBox({ disabled: true })
        const pageBox = addPageBox()
        wrapper = mountPlayer()
        await flushPromises()

        const event = pressShiftTab()

        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(pageBox)
      })

      // The comments keep their state: opened here, they would show at the
      // next full screen.
      it('leaves the comments closed out of full screen', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        wrapper = mountPlayer({
          props: { readOnly: false },
          stubs: {
            TaskInfo: {
              name: 'TaskInfo',
              template: '<div />',
              methods: { focusCommentTextarea: () => {} }
            }
          }
        })
        await flushPromises()

        const event = pressShiftTab()
        await goFullScreen()

        expect(event.defaultPrevented).toBe(false)
        expect(
          wrapper.findComponent({ name: 'TaskInfo' }).element.style.display
        ).toBe('none')
      })

      // The closed panel still holds its box, hidden.
      it('opens the comments of the player in full screen', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const pageBox = addPageBox()
        const focusCommentTextarea = vi.fn()
        wrapper = mountPlayer({
          props: { readOnly: false },
          stubs: {
            TaskInfo: {
              name: 'TaskInfo',
              template: '<div><div class="add-comment"><textarea /></div></div>',
              methods: { focusCommentTextarea }
            }
          }
        })
        await goFullScreen()

        const event = pressShiftTab()
        await nextTick()

        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).not.toBe(pageBox)
        expect(wrapper.findComponent({ name: 'TaskInfo' }).isVisible()).toBe(
          true
        )
        expect(focusCommentTextarea).toHaveBeenCalled()
      })

      it('focuses the box of its open comments in full screen', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const pageBox = addPageBox()
        wrapper = mountPlayer({
          props: { readOnly: false },
          stubs: {
            TaskInfo: {
              name: 'TaskInfo',
              template: '<div><div class="add-comment"><textarea /></div></div>',
              methods: { focusCommentTextarea: () => {} }
            }
          }
        })
        await goFullScreen()
        pressShiftTab()
        await nextTick()
        expect(wrapper.findComponent({ name: 'TaskInfo' }).isVisible()).toBe(
          true
        )
        const panelBox = wrapper
          .findComponent({ name: 'TaskInfo' })
          .find('textarea').element
        // Shown with its comments: jsdom lays nothing out.
        Object.defineProperty(panelBox, 'offsetParent', {
          value: wrapper.element
        })
        const focus = vi.spyOn(panelBox, 'focus')

        const event = pressShiftTab()

        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).not.toBe(pageBox)
        expect(focus).toHaveBeenCalled()
      })

      it('leaves the page alone in full screen without comments', async () => {
        const pageBox = addPageBox()
        wrapper = mountPlayer()
        await goFullScreen()

        const event = pressShiftTab()

        expect(event.defaultPrevented).toBe(false)
        expect(document.activeElement).not.toBe(pageBox)
      })

      // Like the "+" modal back in the page once the full screen ended: the
      // player took the focus away as it ended.
      it('leaves Shift+Tab to a modal of the page out of full screen', async () => {
        const pageBox = addPageBox()
        wrapper = mountPlayer()
        await flushPromises()
        await openModalHost()

        pressShiftTab()

        expect(document.activeElement).not.toBe(pageBox)
        expect(document.activeElement).toBe(
          document.querySelector('.modal button')
        )
      })

      it('leaves the keys alone with its comments open and no box', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        wrapper = mountPlayer({
          props: { readOnly: false },
          stubs: {
            PlayerAnnotationBar: false,
            TaskInfo: {
              name: 'TaskInfo',
              template: '<div />',
              methods: { focusCommentTextarea: () => {} }
            }
          }
        })
        await goFullScreen()
        commentToggle().vm.$emit('click')
        await nextTick()

        const event = pressShiftTab()

        expect(event.defaultPrevented).toBe(false)
      })

      // A modal over the player, like the "+" one that it holds in full
      // screen, keeps its own Shift+Tab.
      it('leaves Shift+Tab to a modal over it in full screen', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const focusCommentTextarea = vi.fn()
        wrapper = mountPlayer({
          props: { readOnly: false },
          stubs: {
            TaskInfo: {
              name: 'TaskInfo',
              template: '<div />',
              methods: { focusCommentTextarea }
            }
          }
        })
        await goFullScreen()
        await openModalHost(wrapper.element)

        pressShiftTab()
        await nextTick()

        expect(focusCommentTextarea).not.toHaveBeenCalled()
        expect(
          wrapper.findComponent({ name: 'TaskInfo' }).element.style.display
        ).toBe('none')
      })
    })

    // Chrome leaves the full screen to show a file chooser: a modal of the
    // player stays on screen, to bring it back, and the comments keep their
    // state for that return.
    describe('comments as the full screen ends', () => {
      const isPanelModalOpen = ref(false)
      const isPlayerModalOpen = ref(false)

      const openComments = async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        wrapper = mountPlayer({
          props: { readOnly: false },
          stubs: {
            // In the player, out of the comments panel: where the task
            // panel puts the modal of its "+" button.
            BrowsingBar: {
              name: 'BrowsingBar',
              setup: () => useModal(isPlayerModalOpen, vi.fn()),
              template: '<div />'
            },
            PlayerAnnotationBar: false,
            TaskInfo: {
              name: 'TaskInfo',
              setup: () => useModal(isPanelModalOpen, vi.fn()),
              template: '<div />',
              methods: { focusCommentTextarea: () => {} }
            }
          }
        })
        await enterFullScreen()
        commentToggle().vm.$emit('click')
        await nextTick()
        return wrapper.findComponent({ name: 'TaskInfo' })
      }

      // Detached v-show toggles fool isVisible: read the style instead.
      const isShown = panel => panel.element.style.display !== 'none'

      afterEach(() => {
        isPanelModalOpen.value = false
        isPlayerModalOpen.value = false
      })

      it('hides the comments panel', async () => {
        const panel = await openComments()

        await leaveFullScreen()

        expect(isShown(panel)).toBe(false)
      })

      it('keeps the panel of an open modal, out of the layout', async () => {
        isPanelModalOpen.value = true
        const panel = await openComments()

        expect(panel.classes()).not.toContain('is-collapsed')

        await leaveFullScreen()

        expect(isShown(panel)).toBe(true)
        expect(panel.classes()).toContain('is-collapsed')
        // WebKit lays a fixed element out in the size container holding it.
        expect(wrapper.classes()).toContain('keeps-comment-modal')

        isPanelModalOpen.value = false
        await nextTick()

        expect(isShown(panel)).toBe(false)
        expect(wrapper.classes()).not.toContain('keeps-comment-modal')
      })

      it('keeps the comments for a modal of the player', async () => {
        isPlayerModalOpen.value = true
        const panel = await openComments()

        await leaveFullScreen()
        isPlayerModalOpen.value = false
        await nextTick()

        expect(isShown(panel)).toBe(false)

        await enterFullScreen()

        expect(isShown(panel)).toBe(true)
      })

      // Hiding it would hide the modal still open, and its keyboard trap.
      it('keeps the panel of an open modal through a task change', async () => {
        isPanelModalOpen.value = true
        const panel = await openComments()
        await leaveFullScreen()

        await wrapper.setProps({ task: { ...task, id: 'task-2' } })

        expect(isShown(panel)).toBe(true)
      })

      it('keeps the comments through a task change in full screen', async () => {
        const panel = await openComments()

        await wrapper.setProps({ task: { ...task, id: 'task-2' } })

        expect(isShown(panel)).toBe(true)
      })

      it('forgets the comments of a task left out of full screen', async () => {
        isPanelModalOpen.value = true
        const panel = await openComments()
        await leaveFullScreen()
        isPanelModalOpen.value = false
        await nextTick()

        await wrapper.setProps({ task: { ...task, id: 'task-2' } })
        await enterFullScreen()

        expect(isShown(panel)).toBe(false)
      })
    })

    // Annotating and commenting are two rights: an assigned artist reads and
    // writes the comments of a file it cannot draw on.
    it.each([
      [false, false],
      [true, true]
    ])(
      'shows the comments to a read-only viewer who can comment: %s',
      async (canComment, isShown) => {
        wrapper = mountPlayer({
          props: { canComment, readOnly: true },
          stubs: { PlayerAnnotationBar: false }
        })
        await enterFullScreen()

        const toggle = wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(button => button.attributes('icon') === 'comment')
        expect(Boolean(toggle)).toBe(isShown)
        expect(wrapper.findComponent({ name: 'TaskInfo' }).exists()).toBe(
          isShown
        )
      }
    )

    const unannotated = ['mp3', 'glb', 'pdf', 'zip']

    it.each(unannotated)('shows the comments of a %s file', async extension => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      wrapper = mountPlayer({
        props: {
          previews: [{ ...soundPreview, extension }],
          readOnly: false
        },
        stubs: {
          PlayerAnnotationBar: false,
          TaskInfo: {
            name: 'TaskInfo',
            template: '<div />',
            methods: { focusCommentTextarea: () => {} }
          }
        }
      })
      await enterFullScreen()
      const toggle = wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.attributes('icon') === 'comment')
      expect(toggle).toBeDefined()

      toggle.vm.$emit('click')
      await nextTick()

      expect(wrapper.findComponent({ name: 'TaskInfo' }).isVisible()).toBe(
        true
      )
    })

    // The combo lists each revision by its first file.
    describe('version combo', () => {
      const firstFile = { ...moviePreview, id: 'preview-v2', revision: 2 }
      const previousRevision = {
        ...soundPreview,
        id: 'preview-v1',
        previews: [{ ...soundPreview, id: 'preview-v1' }]
      }
      const combo = () =>
        wrapper
          .findAllComponents({ name: 'ComboboxStyled' })
          .find(item => item.classes('preview-combo'))

      const showSecondFile = async extension => {
        const secondFile = {
          ...firstFile,
          id: 'preview-v2-2',
          extension,
          position: 2
        }
        wrapper = mountPlayer({
          props: {
            previews: [firstFile, secondFile],
            lastPreviewFiles: [
              { ...firstFile, previews: [firstFile, secondFile] },
              previousRevision
            ]
          }
        })
        await enterFullScreen()
        wrapper.findComponent({ name: 'BrowsingBar' }).vm.$emit('next-clicked')
        await nextTick()
      }

      it.each(['mp3', 'png', 'mp4'])(
        'shows the revision of a second %s file',
        async extension => {
          await showSecondFile(extension)
          expect(combo().props('modelValue')).toBe('preview-v2')
        }
      )

      it('changes the version from a second file', async () => {
        await showSecondFile('mp3')
        combo().vm.$emit('update:modelValue', 'preview-v1')
        expect(wrapper.emitted('change-current-preview')).toEqual([
          [previousRevision]
        ])
      })

      // A click on the version shown closes the list.
      it('keeps the version shown when it is picked again', async () => {
        await showSecondFile('mp3')
        combo().vm.$emit('update:modelValue', 'preview-v2')
        expect(wrapper.emitted('change-current-preview')).toBeUndefined()
      })
    })
  })

  describe('render', () => {
    // The Task page mounts the player with its task still null when a
    // comment lands before the task is loaded, and TaskInfo drops its task
    // when the notification is toggled off.
    it('renders without a task', () => {
      wrapper = mountPlayer({ props: { task: null } })
      expect(wrapper.find('.preview-player').exists()).toBe(true)
    })

    // A plain link navigates the tab: the browser fires beforeunload, which
    // closes the socket in Firefox and asks about unsaved annotations.
    it('downloads the original without leaving the page', () => {
      wrapper = mountPlayer()
      const link = wrapper.get(
        'a[href="/api/pictures/originals/preview-files/preview-1/download"]'
      )
      expect(link.attributes('download')).toBe('')
    })

    // Notifications names no production in its address: the role of the route
    // is the one the user has in the studio.
    it.each([
      ['client', 'user', true],
      ['user', 'supervisor', false],
      ['vendor', 'supervisor', false]
    ])(
      'shows the link and download buttons and editable markers by the role on the production: %s',
      (role, studioRole, isShown) => {
        wrapper = mountPlayer({
          props: {
            link: 'https://example.com/review',
            previews: [moviePreview],
            readOnly: false
          },
          getterOverrides: {
            currentUserRoleForProduction: () => productionId =>
              productionId === task.project_id ? role : studioRole,
            isCurrentUserArtist: () => studioRole === 'user'
          }
        })
        expect(wrapper.find('a[download]').exists()).toBe(isShown)
        expect(wrapper.find('a[href="https://example.com/review"]').exists()).toBe(
          isShown
        )
        expect(
          wrapper.getComponent({ name: 'VideoProgress' }).attributes()
        ).toHaveProperty('editable-markers', String(isShown))
      }
    )

    // A client annotates, but Zou lets them neither add nor delete a
    // preview file.
    it.each([true, false])('tells its bar about a client: %s', isClient => {
      wrapper = mountPlayer({ props: { isClient, readOnly: false } })
      expect(
        wrapper.getComponent({ name: 'BrowsingBar' }).props('isClient')
      ).toBe(isClient)
    })
  })

  // A revision can come to the player without a file: the trash took its
  // last one. The file position must outlast it for the next list.
  describe('file arrows on a revision without files', () => {
    const newFile = { ...preview, id: 'preview-new', revision: 2 }
    const browsingBar = () => wrapper.findComponent({ name: 'BrowsingBar' })

    it('stays on the first file when the previous arrow wraps', async () => {
      const errorHandler = vi.fn()
      wrapper = mountPlayer({
        props: { previews: [] },
        config: { errorHandler }
      })

      browsingBar().vm.$emit('previous-clicked')
      await nextTick()
      expect(browsingBar().props('currentIndex')).toBe(1)

      await wrapper.setProps({ previews: [newFile] })
      expect(errorHandler).not.toHaveBeenCalled()
      expect(wrapper.vm.currentPreview).toEqual(newFile)
    })

    it('stays on the first file when asked for the last one', async () => {
      wrapper = mountPlayer({ props: { previews: [] } })

      wrapper.vm.displayLast()
      await nextTick()

      expect(browsingBar().props('currentIndex')).toBe(1)
    })
  })

  describe('mounted hook', () => {
    // Vue mounts a comment node in place of a tree whose render threw and
    // still runs the mounted hook: every template ref is null in there.
    it('does not fail a second time after a failed render', () => {
      const errorHandler = vi.fn()
      const mountFailing = () =>
        mountPlayer({
          config: { errorHandler },
          getterOverrides: {
            getProductionBackgrounds: () => () => {
              throw new Error('render failure')
            }
          }
        })
      // Test utils rethrow the first error met while mounting, once the app
      // error handler has seen every error of the mount.
      expect(mountFailing).toThrow('render failure')
      expect(errorHandler.mock.calls.map(([error]) => error.message)).toEqual(
        ['render failure']
      )
    })
  })

  describe('deferred viewer resize', () => {
    // The ordering watcher defers the viewer resize with nextTick, and the
    // player can be torn down before that callback runs (a task switch, a
    // failed render leaving the refs null). Unmounting right after the flush
    // mimics it.
    it('survives a teardown before the deferred resize runs', async () => {
      const rejections = []
      const onRejection = reason => rejections.push(reason)
      process.on('unhandledRejection', onRejection)

      wrapper = mountPlayer()
      await nextTick()
      wrapper.findComponent({ name: 'BrowsingBar' }).vm.$emit('current-index-clicked')
      await nextTick()
      wrapper.unmount()
      wrapper = null
      // Node reports a rejected promise once the microtask queue has drained.
      await new Promise(resolve => setTimeout(resolve))
      process.off('unhandledRejection', onRejection)

      expect(rejections).toEqual([])
    })
  })

  // A timecode clicked in the task panel moves the movie to its frame 20 ms
  // later: the player can close in between.
  describe('timecode click', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('drops the frame jump of a closed player', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      wrapper = mountPlayer({
        props: {
          previews: [moviePreview],
          lastPreviewFiles: [moviePreview],
          readOnly: false
        }
      })
      await nextTick()
      wrapper
        .findComponent({ name: 'TaskInfo' })
        .vm.$emit('time-code-clicked', { versionRevision: '1', frame: 12 })
      wrapper.unmount()
      wrapper = null

      expect(() => vi.advanceTimersByTime(20)).not.toThrow()
    })
  })

  // The resize observer reports the size of the container as soon as it
  // observes it, then at each resize: a player closed within the 200 ms of
  // the debounce still reloaded the annotation of its frame.
  describe('container resize', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('drops the annotation reload of a closed player', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        props: { previews: [annotatedPreview] },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      expect(canvas.add).toHaveBeenCalled()
      canvas.add.mockClear()

      onResize([])
      wrapper.unmount()
      wrapper = null
      await vi.advanceTimersByTimeAsync(200)

      expect(canvas.add).not.toHaveBeenCalled()
    })

    // On a phone the keyboard resizes the player as it opens: the reload
    // ended the typing of the note at once.
    it('leaves a note being typed through a resize', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        props: { previews: [annotatedPreview] },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      // Lets the resizes of the mount run first.
      await vi.advanceTimersByTimeAsync(1000)
      canvas.getActiveObject.mockReturnValue({ isEditing: true })
      canvas.clear.mockClear()
      viewer.resize.mockClear()

      onResize([])
      await vi.advanceTimersByTimeAsync(200)

      expect(canvas.clear).not.toHaveBeenCalled()
      expect(viewer.resize).toHaveBeenCalled()
    })
  })

  // At 1112 px, the buttons of a movie stood out of the bar.
  describe('room in the button bar', () => {
    // jsdom lays nothing out.
    it('marks the bar as lacking room while its content overflows', async () => {
      vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation(
        callback => callback()
      )
      const observe = vi.spyOn(ResizeObserver.prototype, 'observe')
      wrapper = mountPlayer()
      await nextTick()
      const bar = wrapper.get('.buttons').element
      const barObserver =
        observe.mock.contexts[
          observe.mock.calls.findIndex(([target]) => target === bar)
        ]
      Object.defineProperty(bar, 'clientWidth', { value: 677 })
      Object.defineProperty(bar, 'scrollWidth', { value: 711 })

      barObserver.callback([])

      expect([...bar.classList]).toEqual(
        expect.arrayContaining(['lacks-room', 'lacks-more-room'])
      )
    })
  })

  // The comparison canvas realigns 500 ms after the media of the comparison
  // viewer loads: a player closed in between still reloaded the annotation
  // of the compared revision.
  describe('comparison', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('drops the realign of a closed player', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const canvas = createFakeCanvas()
      const comparedPreview = {
        ...annotatedPreview,
        id: 'preview-3',
        revision: 2
      }
      wrapper = mountPlayer({
        props: {
          entityPreviewFiles: {
            [task.task_type_id]: [comparedPreview, preview]
          },
          taskTypeMap: new Map([
            [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
          ])
        },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      wrapper
        .findComponent({ name: 'PlayerComparisonBar' })
        .vm.$emit('compare-clicked')
      await flushPromises()
      expect(canvas.add).toHaveBeenCalled()
      canvas.add.mockClear()

      wrapper
        .findAllComponents({ name: 'PreviewViewer' })[1]
        .vm.$emit('video-loaded')
      wrapper.unmount()
      wrapper = null
      await vi.advanceTimersByTimeAsync(500)

      expect(canvas.add).not.toHaveBeenCalled()
    })

    describe('after a revision change', () => {
      const revision = number => ({
        ...moviePreview,
        id: `preview-r${number}`,
        revision: number
      })
      // Layout comes first in the payload, the revisions are Animation ones.
      const mountOnRevision2 = async () => {
        wrapper = mountPlayer({
          props: {
            previews: [revision(3)],
            entityPreviewFiles: {
              'task-type-layout': [{ ...moviePreview, id: 'preview-layout' }],
              [task.task_type_id]: [revision(3), revision(2)]
            },
            taskTypeMap: new Map([
              ['task-type-layout', { id: 'task-type-layout', name: 'Layout' }],
              [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
            ])
          },
          stubs: {
            PreviewViewer: {
              name: 'PreviewViewer',
              template: '<div />',
              props: { preview: Object },
              methods: viewer
            }
          }
        })
        await nextTick()
        await wrapper.setProps({ previews: [revision(2)] })
        await flushPromises()
      }
      const comparedPreview = () =>
        wrapper.findAllComponents({ name: 'PreviewViewer' })[1].props('preview')

      // The change picked a revision to compare with the comparison closed:
      // the hidden comparison viewer loaded its movie.
      it('gives the closed comparison no revision', async () => {
        await mountOnRevision2()

        expect(comparedPreview()).toBeNull()
      })

      it('compares with the other revision on Alt+O', async () => {
        await mountOnRevision2()

        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', altKey: true })
        )
        await flushPromises()

        expect(comparedPreview().id).toBe('preview-r3')
      })
    })
  })

  // A colleague may delete the revision compared: the store drops it from the
  // list the player gets.
  describe('once the compared revision goes', () => {
    const revision = number => ({
      ...moviePreview,
      id: `preview-r${number}`,
      revision: number
    })
    const stubs = {
      PreviewViewer: {
        name: 'PreviewViewer',
        template: '<div />',
        props: { preview: Object },
        methods: viewer
      }
    }
    const comparisonBar = () =>
      wrapper.findComponent({ name: 'PlayerComparisonBar' })
    const comparedPreview = () =>
      wrapper.findAllComponents({ name: 'PreviewViewer' })[1]?.props('preview')

    it('compares with another revision', async () => {
      wrapper = mountPlayer({
        props: {
          previews: [revision(2)],
          entityPreviewFiles: {
            [task.task_type_id]: [revision(3), revision(2), revision(1)]
          },
          taskTypeMap: new Map([
            [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
          ])
        },
        stubs
      })
      await nextTick()
      comparisonBar().vm.$emit('compare-clicked')
      await flushPromises()
      expect(comparedPreview().id).toBe('preview-r3')

      await wrapper.setProps({
        entityPreviewFiles: {
          [task.task_type_id]: [revision(2), revision(1)]
        }
      })
      await flushPromises()

      expect(comparedPreview().id).toBe('preview-r1')
    })

    // The store empties the list while the one of another shot or asset
    // loads, and keeps a task type whose last revision went.
    it.each([
      ['empties', {}],
      ['keeps no revision', { [task.task_type_id]: [] }]
    ])('compares with the next list once the list %s', async (_, emptied) => {
      wrapper = mountPlayer({
        props: {
          previews: [revision(2)],
          entityPreviewFiles: {
            [task.task_type_id]: [revision(3), revision(2)]
          },
          taskTypeMap: new Map([
            [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
          ])
        },
        stubs
      })
      await nextTick()
      comparisonBar().vm.$emit('compare-clicked')
      await flushPromises()
      expect(comparedPreview()?.id).toBe('preview-r3')

      await wrapper.setProps({ entityPreviewFiles: emptied })
      await flushPromises()
      expect(comparisonBar().props('isComparing')).toBe(true)
      expect(comparedPreview() ?? null).toBeNull()

      await wrapper.setProps({
        entityPreviewFiles: {
          [task.task_type_id]: [{ ...revision(1), id: 'preview-next' }]
        }
      })
      await flushPromises()
      expect(comparisonBar().props('isComparing')).toBe(true)
      expect(comparedPreview()?.id).toBe('preview-next')
    })

    // The revision shown is an Animation one, the one compared a Layout one.
    it('keeps the task type compared once the list of another shot comes', async () => {
      const layout = id => ({
        ...moviePreview,
        id,
        task_id: 'task-layout',
        revision: 3
      })
      wrapper = mountPlayer({
        props: {
          previews: [revision(1)],
          entityPreviewFiles: {
            'task-type-layout': [layout('layout-before')],
            [task.task_type_id]: [revision(1)]
          },
          taskTypeMap: new Map([
            ['task-type-layout', { id: 'task-type-layout', name: 'Layout' }],
            [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
          ])
        },
        stubs
      })
      await nextTick()
      comparisonBar().vm.$emit('compare-clicked')
      await flushPromises()
      expect(comparedPreview()?.id).toBe('layout-before')

      await wrapper.setProps({ entityPreviewFiles: {} })
      await flushPromises()
      await wrapper.setProps({
        entityPreviewFiles: {
          [task.task_type_id]: [revision(2), revision(1)],
          'task-type-layout': [layout('layout-next')]
        }
      })
      await flushPromises()

      expect(comparedPreview()?.id).toBe('layout-next')
    })

    // The store keeps the emptied list of a task type, a reload leaves it out.
    it.each([
      ['emptied', { 'task-type-2': [] }],
      ['left out', {}]
    ])(
      'moves to the task type of the revision shown once the compared one is %s',
      async (_, comparedTaskType) => {
        wrapper = mountPlayer({
          props: {
            previews: [revision(2)],
            entityPreviewFiles: {
              [task.task_type_id]: [revision(2), revision(1)],
              'task-type-2': [{ ...moviePreview, id: 'preview-other' }]
            },
            taskTypeMap: new Map([
              [task.task_type_id, { id: task.task_type_id, name: 'Layout' }],
              ['task-type-2', { id: 'task-type-2', name: 'Animation' }]
            ])
          },
          stubs
        })
        await nextTick()
        comparisonBar().vm.$emit('compare-clicked')
        await flushPromises()
        comparisonBar().vm.$emit('update:taskTypeId', 'task-type-2')
        await flushPromises()
        expect(comparedPreview().id).toBe('preview-other')

        await wrapper.setProps({
          entityPreviewFiles: {
            [task.task_type_id]: [revision(2), revision(1)],
            ...comparedTaskType
          }
        })
        await flushPromises()

        expect(comparisonBar().props('taskTypeId')).toBe(task.task_type_id)
        expect(comparedPreview()?.id).toBe('preview-r1')
      }
    )
  })

  // The revision a comparison picks by itself, on Alt+O or once a new
  // list comes.
  describe('default revision to compare', () => {
    const revision = number => ({
      ...moviePreview,
      id: `preview-r${number}`,
      revision: number
    })
    const stubs = {
      PreviewViewer: {
        name: 'PreviewViewer',
        template: '<div />',
        props: { preview: Object },
        methods: viewer
      }
    }
    const comparisonBar = () =>
      wrapper.findComponent({ name: 'PlayerComparisonBar' })
    const comparedPreview = () =>
      wrapper.findAllComponents({ name: 'PreviewViewer' })[1]?.props('preview')

    describe('with no other revision of the task type shown', () => {
      const layout = id => ({
        ...moviePreview,
        id,
        task_id: 'task-layout',
        revision: 3
      })
      const taskTypeMap = new Map([
        [task.task_type_id, { id: task.task_type_id, name: 'Animation' }],
        ['task-type-layout', { id: 'task-type-layout', name: 'Layout' }]
      ])
      // The Animation revisions hold the one shown only.
      const nextList = {
        [task.task_type_id]: [revision(1)],
        'task-type-layout': [layout('layout-next')]
      }

      it('compares another task type once the list of another shot comes', async () => {
        wrapper = mountPlayer({
          props: {
            previews: [revision(1)],
            entityPreviewFiles: {
              [task.task_type_id]: [revision(2), revision(1)]
            },
            taskTypeMap
          },
          stubs
        })
        await nextTick()
        comparisonBar().vm.$emit('compare-clicked')
        await flushPromises()
        expect(comparedPreview()?.id).toBe('preview-r2')

        await wrapper.setProps({ entityPreviewFiles: {} })
        await flushPromises()
        await wrapper.setProps({ entityPreviewFiles: nextList })
        await flushPromises()

        expect(comparedPreview()?.id).toBe('layout-next')
      })

      it('compares another task type on Alt+O', async () => {
        wrapper = mountPlayer({
          props: {
            previews: [revision(1)],
            entityPreviewFiles: nextList,
            taskTypeMap
          },
          stubs
        })
        await nextTick()
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', altKey: true })
        )
        await flushPromises()

        expect(comparedPreview()?.id).toBe('layout-next')
      })

      it('compares another task type once the list comes after Alt+O', async () => {
        wrapper = mountPlayer({
          props: {
            previews: [revision(1)],
            entityPreviewFiles: {},
            taskTypeMap
          },
          stubs
        })
        await nextTick()
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', altKey: true })
        )
        await flushPromises()
        await wrapper.setProps({ entityPreviewFiles: nextList })
        await flushPromises()

        expect(comparedPreview()?.id).toBe('layout-next')
      })
    })

    // The list holds the first file of each revision only.
    describe('from the second file of the revision shown', () => {
      const layout = id => ({
        ...moviePreview,
        id,
        task_id: 'task-layout',
        revision: 1
      })
      const taskTypeMap = new Map([
        ['task-type-layout', { id: 'task-type-layout', name: 'Layout' }],
        [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
      ])
      const compareFromSecondFile = async (shown, entityPreviewFiles) => {
        wrapper = mountPlayer({
          props: {
            previews: [shown, { ...shown, id: `${shown.id}-2`, position: 2 }],
            entityPreviewFiles,
            taskTypeMap
          },
          stubs
        })
        await nextTick()
        wrapper.findComponent({ name: 'BrowsingBar' }).vm.$emit('next-clicked')
        await nextTick()
        window.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', altKey: true })
        )
        await flushPromises()
      }

      it('compares another revision of its task type on Alt+O', async () => {
        await compareFromSecondFile(revision(2), {
          'task-type-layout': [layout('layout-1')],
          [task.task_type_id]: [revision(2), revision(1)]
        })

        expect(comparedPreview()?.id).toBe('preview-r1')
      })

      it('compares another task type on Alt+O when its own has no other revision', async () => {
        await compareFromSecondFile(revision(1), {
          [task.task_type_id]: [revision(1)],
          'task-type-layout': [layout('layout-1')]
        })

        expect(comparedPreview()?.id).toBe('layout-1')
      })
    })

    // The revision shown is the last Animation one, and Layout comes first.
    it.each([
      ['the compare button', () => comparisonBar().vm.$emit('compare-clicked')],
      [
        'Alt+O',
        () =>
          window.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'o',
              code: 'KeyO',
              altKey: true
            })
          )
      ]
    ])(
      'compares another revision of the task type shown on %s',
      async (_, turnOn) => {
        wrapper = mountPlayer({
          props: {
            previews: [revision(3)],
            entityPreviewFiles: {
              'task-type-layout': [
                { ...moviePreview, id: 'layout-1', task_id: 'task-layout' }
              ],
              [task.task_type_id]: [revision(3), revision(2)]
            },
            taskTypeMap: new Map([
              ['task-type-layout', { id: 'task-type-layout', name: 'Layout' }],
              [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
            ])
          },
          stubs
        })
        await nextTick()
        turnOn()
        await flushPromises()

        expect(comparedPreview()?.id).toBe('preview-r2')
      }
    )

    // Alt+O turns the comparison on even while the list is empty.
    it('compares once the list comes after Alt+O', async () => {
      wrapper = mountPlayer({
        props: {
          previews: [revision(2)],
          entityPreviewFiles: {},
          taskTypeMap: new Map([
            [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
          ])
        },
        stubs
      })
      await nextTick()
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', altKey: true })
      )
      await flushPromises()

      await wrapper.setProps({
        entityPreviewFiles: {
          [task.task_type_id]: [revision(3), revision(2)]
        }
      })
      await flushPromises()

      expect(comparisonBar().props('isComparing')).toBe(true)
      expect(comparedPreview()?.id).toBe('preview-r3')
    })

    // The hidden comparison viewer would load the movie of the revision.
    it('gives a closed comparison no revision when the list changes', async () => {
      wrapper = mountPlayer({
        props: {
          previews: [revision(2)],
          entityPreviewFiles: {
            [task.task_type_id]: [revision(2)]
          },
          taskTypeMap: new Map([
            [task.task_type_id, { id: task.task_type_id, name: 'Animation' }]
          ])
        },
        stubs
      })
      await nextTick()

      await wrapper.setProps({
        entityPreviewFiles: {
          [task.task_type_id]: [revision(3), revision(2)]
        }
      })
      await flushPromises()

      expect(comparedPreview()).toBeNull()
    })
  })

  // The comment box waits for the snapshots, and each of them waits 500 ms
  // for its frame or picture: the player can close in between.
  describe('annotation snapshots', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it.each([
      [
        'video',
        {
          ...moviePreview,
          annotations: [{ time: 1, drawing: { objects: [] } }]
        }
      ],
      ['picture', annotatedPreview]
    ])('drops the %s snapshots of a closed player', async (_, shown) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      wrapper = mountPlayer({
        props: { previews: [shown] },
        stubs: { AnnotationCanvas: annotationCanvasStub(createFakeCanvas()) }
      })
      await nextTick()

      const snapshots = wrapper.vm.extractAnnotationSnapshots()
      wrapper.unmount()
      wrapper = null
      await vi.advanceTimersByTimeAsync(500)

      await expect(snapshots).resolves.toEqual([])
    })

    // After its frame is read, a snapshot is composited and encoded: the
    // next frame, or the restore of the user's frame, comes after.
    it.each([1, 2])(
      'drops the video snapshots of a player closed after frame 1 of %i',
      async count => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      // jsdom draws and encodes nothing
      const snapshotCanvas = document.createElement('canvas')
      snapshotCanvas.toBlob = callback => callback(new Blob())
      vi.spyOn(document, 'getElementById').mockReturnValue(snapshotCanvas)
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: () => {}
      })
      const canvas = {
        ...createFakeCanvas(),
        getWidth: () => 800,
        toCanvasElement: () => document.createElement('canvas')
      }
      const annotations = Array.from({ length: count }, (_, index) => ({
        time: index + 1,
        drawing: { objects: [] }
      }))
      wrapper = mountPlayer({
        props: { previews: [{ ...moviePreview, annotations }] },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()

      const snapshots = wrapper.vm.extractAnnotationSnapshots()
      await vi.advanceTimersByTimeAsync(550)
      expect(viewer.extractFrame).toHaveBeenCalledTimes(1)
      wrapper.unmount()
      wrapper = null
      await vi.advanceTimersByTimeAsync(600)

      await expect(snapshots).resolves.toEqual([])
    }
    )

    // Its snapshots would land in the closed dialog.
    it('stops the video snapshots once the attachment dialog closes', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      // jsdom draws and encodes nothing
      const snapshotCanvas = document.createElement('canvas')
      snapshotCanvas.toBlob = callback => callback(new Blob())
      vi.spyOn(document, 'getElementById').mockReturnValue(snapshotCanvas)
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: () => {}
      })
      const canvas = {
        ...createFakeCanvas(),
        getWidth: () => 800,
        toCanvasElement: () => document.createElement('canvas')
      }
      const annotations = [1, 2].map(time => ({
        time,
        drawing: { objects: [] }
      }))
      wrapper = mountPlayer({
        props: { previews: [{ ...moviePreview, annotations }] },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      const controller = new AbortController()

      const snapshots = wrapper.vm.extractAnnotationSnapshots({
        signal: controller.signal
      })
      await vi.advanceTimersByTimeAsync(550)
      expect(viewer.extractFrame).toHaveBeenCalledTimes(1)
      controller.abort()
      await vi.advanceTimersByTimeAsync(1200)

      await expect(snapshots).resolves.toEqual([])
      expect(viewer.extractFrame).toHaveBeenCalledTimes(1)
      // Back on the frame of the user
      expect(viewer.setCurrentFrame).toHaveBeenLastCalledWith(0)
    })

    // The user can move the player to another task or revision meanwhile.
    it('stops the video snapshots once the player shows another file', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      // jsdom draws and encodes nothing
      const snapshotCanvas = document.createElement('canvas')
      snapshotCanvas.toBlob = callback => callback(new Blob())
      vi.spyOn(document, 'getElementById').mockReturnValue(snapshotCanvas)
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage: () => {}
      })
      const canvas = {
        ...createFakeCanvas(),
        getWidth: () => 800,
        toCanvasElement: () => document.createElement('canvas')
      }
      const annotations = [1, 2].map(time => ({
        time,
        drawing: { objects: [] }
      }))
      wrapper = mountPlayer({
        props: { previews: [{ ...moviePreview, annotations }] },
        stubs: {
          AnnotationCanvas: annotationCanvasStub(canvas),
          // Read once another movie is in
          PreviewViewer: {
            name: 'PreviewViewer',
            template: '<div />',
            methods: {
              ...viewer,
              getNaturalDimensions: () => ({ width: 1920, height: 1080 })
            }
          }
        }
      })
      await nextTick()

      const snapshots = wrapper.vm.extractAnnotationSnapshots()
      await vi.advanceTimersByTimeAsync(550)
      expect(viewer.extractFrame).toHaveBeenCalledTimes(1)
      await wrapper.setProps({
        previews: [{ ...moviePreview, id: 'preview-3', revision: 2, annotations }]
      })
      await vi.advanceTimersByTimeAsync(1200)

      await expect(snapshots).resolves.toEqual([])
      expect(viewer.extractFrame).toHaveBeenCalledTimes(1)
    })

    // A picture loads once shown, and the next one of a revision can take
    // longer than the snapshot of the previous one: a picture still loading
    // makes a 0x0 snapshot that drawImage refuses, even once its size is
    // known.
    describe('of a revision with several pictures', () => {
      const nextPicture = { ...preview, id: 'preview-1b' }
      let extracted = []
      let loaded = null
      let snapshotCanvas = null
      let unavailable = null

      beforeEach(async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        // jsdom draws and encodes nothing
        snapshotCanvas = document.createElement('canvas')
        snapshotCanvas.toBlob = callback => callback(new Blob())
        vi.spyOn(document, 'getElementById').mockReturnValue(snapshotCanvas)
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
          drawImage: () => {}
        })
        extracted = []
        loaded = new Set([preview.id])
        unavailable = new Set()
        wrapper = mountPlayer({
          props: { previews: [preview, nextPicture] },
          stubs: {
            AnnotationCanvas: annotationCanvasStub({
              ...createFakeCanvas(),
              getWidth: () => 800,
              toCanvasElement: () => document.createElement('canvas')
            }),
            // Its picture has a size before the whole file is in.
            PreviewViewer: {
              name: 'PreviewViewer',
              template: '<div />',
              props: { preview: { type: Object, default: null } },
              methods: viewer,
              setup: props => ({
                extractPicture: () => extracted.push(props.preview.id),
                getNaturalDimensions: () => ({ width: 800, height: 600 }),
                isPictureReady: () => loaded.has(props.preview?.id),
                isPictureUnavailable: () => unavailable.has(props.preview?.id)
              })
            }
          }
        })
        await nextTick()
      })

      it('waits for the next picture to load', async () => {
        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        await vi.advanceTimersByTimeAsync(2000)
        expect(extracted).toEqual([preview.id])

        loaded.add(nextPicture.id)
        await vi.advanceTimersByTimeAsync(1500)

        expect(extracted).toEqual([preview.id, nextPicture.id])
        await expect(snapshots).resolves.toHaveLength(2)
      })

      it('leaves out a picture that does not load', async () => {
        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        // A picture gets 10 s to load.
        await vi.advanceTimersByTimeAsync(12000)

        await expect(snapshots).resolves.toHaveLength(1)
        expect(extracted).toEqual([preview.id])
      })

      // The live canvas gets 500 ms to settle once the picture is in: a picture
      // that comes in after its 10 s would get less.
      it('leaves out a picture that comes in after its 10 s', async () => {
        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        await vi.advanceTimersByTimeAsync(10700)
        loaded.add(nextPicture.id)
        await vi.advanceTimersByTimeAsync(2000)

        await expect(snapshots).resolves.toHaveLength(1)
        expect(extracted).toEqual([preview.id])
      })

      it('does not wait for a picture that cannot load', async () => {
        unavailable.add(nextPicture.id)
        let isDone = false

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        const done = (async () => {
          await snapshots
          isDone = true
        })()
        await vi.advanceTimersByTimeAsync(2000)

        expect(isDone).toBe(true)
        await done
        await expect(snapshots).resolves.toHaveLength(1)
        expect(extracted).toEqual([preview.id])
      })

      it('goes back to the file of the user when a snapshot fails', async () => {
        loaded.add(nextPicture.id)
        const error = new Error('encoding failed')
        let encoded = 0
        snapshotCanvas.toBlob = callback => {
          encoded += 1
          if (encoded > 1) throw error
          callback(new Blob())
        }

        const failure = wrapper.vm.extractAnnotationSnapshots().catch(e => e)
        await vi.advanceTimersByTimeAsync(3000)

        expect(await failure).toBe(error)
        expect(
          wrapper.findComponent({ ref: 'preview-viewer' }).props('preview').id
        ).toBe(preview.id)
      })

      // Its snapshots would land in the closed dialog.
      it('stops once the attachment dialog closes, back on the first file', async () => {
        const controller = new AbortController()
        let isDone = false

        const snapshots = wrapper.vm.extractAnnotationSnapshots({
          signal: controller.signal
        })
        const done = (async () => {
          await snapshots
          isDone = true
        })()
        await vi.advanceTimersByTimeAsync(2000)
        controller.abort()
        await vi.advanceTimersByTimeAsync(1500)

        expect(isDone).toBe(true)
        await done
        await expect(snapshots).resolves.toEqual([])
        expect(
          wrapper.findComponent({ ref: 'preview-viewer' }).props('preview').id
        ).toBe(preview.id)
      })

      // The user can move the player to another task or revision meanwhile.
      it('stops once the player shows other files, and leaves it there', async () => {
        let isDone = false

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        const done = (async () => {
          await snapshots
          isDone = true
        })()
        await vi.advanceTimersByTimeAsync(2000)
        await wrapper.setProps({
          previews: [
            { ...preview, id: 'preview-3', revision: 2 },
            { ...preview, id: 'preview-3b', revision: 2 }
          ]
        })
        await vi.advanceTimersByTimeAsync(1500)

        expect(isDone).toBe(true)
        await done
        await expect(snapshots).resolves.toEqual([])
        expect(extracted).toEqual([preview.id])
        // The player kept the file index, not sent back to the first file
        expect(
          wrapper.findComponent({ ref: 'preview-viewer' }).props('preview').id
        ).toBe('preview-3b')
      })

      // Encoding a big picture takes a while.
      it('drops the snapshots when the dialog closes during the last encoding', async () => {
        loaded.add(nextPicture.id)
        const controller = new AbortController()
        let encodeLast = null
        snapshotCanvas.toBlob = callback => {
          if (extracted.length === 2) {
            encodeLast = () => callback(new Blob())
          } else {
            callback(new Blob())
          }
        }

        const snapshots = wrapper.vm.extractAnnotationSnapshots({
          signal: controller.signal
        })
        await vi.advanceTimersByTimeAsync(1500)
        expect(encodeLast).not.toBeNull()
        controller.abort()
        encodeLast()
        await vi.advanceTimersByTimeAsync(1000)

        await expect(snapshots).resolves.toEqual([])
      })

      it('drops the snapshots when the player moves during the last encoding', async () => {
        loaded.add(nextPicture.id)
        let encodeLast = null
        snapshotCanvas.toBlob = callback => {
          if (extracted.length === 2) {
            encodeLast = () => callback(new Blob())
          } else {
            callback(new Blob())
          }
        }

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        await vi.advanceTimersByTimeAsync(1500)
        expect(encodeLast).not.toBeNull()
        await wrapper.setProps({
          previews: [{ ...preview, id: 'preview-3', revision: 2 }]
        })
        encodeLast()
        await vi.advanceTimersByTimeAsync(1000)

        await expect(snapshots).resolves.toEqual([])
      })
    })
  })

  // fabric disposes a text still in editing without the object:modified of
  // a regular exit, and the typing only reaches the save 400 ms after the
  // last keystroke: closing the player right after typing lost it.
  describe('text annotation in editing', () => {
    // Like fabric, a regular exit fires object:modified only for a text
    // that differs from the one the editing started with.
    const createEditingText = (canvas, textBeforeEdit) => ({
      id: 'text-1',
      canvas,
      isEditing: true,
      text: textBeforeEdit,
      _textBeforeEdit: textBeforeEdit,
      set(key, value) {
        this[key] = value
      },
      toJSON() {
        return { type: 'i-text', text: this.text }
      },
      exitEditing() {
        this.isEditing = false
        if (this.text !== this._textBeforeEdit) {
          canvas.fire('object:modified', { target: this })
        }
      }
    })

    const mountWithText = async textBeforeEdit => {
      const canvas = createFakeCanvas()
      const text = createEditingText(canvas, textBeforeEdit)
      canvas.getActiveObject.mockReturnValue(text)
      const player = mountPlayer({
        props: { readOnly: false },
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await nextTick()
      const type = value => {
        text.text = value
        canvas.fire('text:changed', { target: text })
      }
      return { canvas, player, text, type }
    }

    // fabric types into a hidden textarea, focused while the text is typed.
    const textareas = []
    const giveTextarea = (text, { isFocused }) => {
      text.hiddenTextarea = document.createElement('textarea')
      textareas.push(text.hiddenTextarea)
      document.body.appendChild(text.hiddenTextarea)
      if (isFocused) text.hiddenTextarea.focus()
    }

    const savedTexts = player =>
      (player.emitted('annotation-changed') || []).flatMap(([{ updates }]) =>
        updates.flatMap(({ drawing }) => drawing.objects.map(({ text }) => text))
      )

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    })

    afterEach(() => {
      vi.useRealTimers()
      textareas.splice(0).forEach(textarea => textarea.remove())
    })

    it('saves the text typed right before the player closes', async () => {
      const { player, type } = await mountWithText('Type...')

      type('Fix the hand')
      player.unmount()

      expect(savedTexts(player)).toEqual(['Fix the hand'])
    })

    it('saves a text typed back to its start right before closing', async () => {
      const { player, type } = await mountWithText('Fix hand')
      type('Fix hand now')
      await vi.advanceTimersByTimeAsync(400)

      type('Fix hand')
      player.unmount()

      expect(savedTexts(player)).toEqual(['Fix hand'])
    })

    // A reload ended the typing.
    it('refuses the annotation updates while the text is typed', async () => {
      const { canvas, player, text } = await mountWithText('Type...')
      giveTextarea(text, { isFocused: true })
      const isValid = () =>
        player.vm.isValidPreviewModification('preview-1', '2026-11-03T10:00:00')

      expect(isValid()).toBe(false)

      canvas.getActiveObject.mockReturnValue(null)
      expect(isValid()).toBe(true)
    })

    // A text left for the comment box no longer keeps the reloads away: its
    // last keystrokes, still waiting for the debounce, must start a save.
    it('saves the last keystrokes once the text loses the focus', async () => {
      const { canvas, player, text, type } = await mountWithText('Fix hand')
      giveTextarea(text, { isFocused: true })
      canvas.fire('text:editing:entered', { target: text })
      type('Fix the hand')

      text.hiddenTextarea.blur()

      expect(
        player.vm.isValidPreviewModification('preview-1', '2026-11-03T10:00:00')
      ).toBe(false)
    })

    // fabric keeps a text in editing when the user clicks outside the
    // canvas, into the comment box for instance.
    it('takes the annotation updates once the text loses the focus', async () => {
      const { player, text } = await mountWithText('Fix hand')
      giveTextarea(text, { isFocused: false })

      expect(
        player.vm.isValidPreviewModification('preview-1', '2026-11-03T10:00:00')
      ).toBe(true)
    })
  })

  describe('focus', () => {
    // TaskInfo focuses the player in a nextTick once a task is loaded. A
    // render that threw on update keeps the player mounted with every
    // template ref null.
    it('does nothing after a failed render', async () => {
      const errorHandler = vi.fn()
      let isRenderFailing = false
      wrapper = mountPlayer({
        config: { errorHandler },
        getterOverrides: {
          getProductionBackgrounds: () => () => {
            if (isRenderFailing) throw new Error('render failure')
            return []
          }
        }
      })
      isRenderFailing = true
      await wrapper.setProps({ task: { ...task, id: 'task-2' } })
      expect(errorHandler.mock.calls.map(([error]) => error.message)).toEqual(
        ['render failure']
      )
      expect(wrapper.find('.preview-player').exists()).toBe(false)

      expect(() => wrapper.vm.focus()).not.toThrow()
    })
  })

  describe('timeline markers', () => {
    const heldPreview = {
      ...moviePreview,
      annotations: [
        {
          time: 0,
          drawing: {
            objects: [
              { ...annotatedPreview.annotations[0].drawing.objects[0] },
              { id: 'stroke-2', type: 'path', createdBy: 'user-1' }
            ]
          }
        }
      ]
    }

    // Loading the drawing of the frame pauses the movie under a player
    // that still shows it playing.
    it('plays on when a hold changes during the playback', async () => {
      wrapper = mountPlayer({
        props: { previews: [heldPreview], readOnly: false },
        stubs: { AnnotationCanvas: annotationCanvasStub(createFakeCanvas()) }
      })
      await nextTick()
      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('play-pause-clicked')
      await nextTick()
      viewer.pause.mockClear()

      const progress = wrapper.findComponent({ name: 'VideoProgress' })
      const [annotation] = progress.vm.$attrs.annotations
      progress.vm.$emit('annotation-hold-changed', {
        annotation,
        holdFrames: 3
      })
      await nextTick()

      expect(wrapper.emitted('annotation-changed')[0][0].updates).toEqual([
        {
          time: 0,
          frame: 0,
          drawing: {
            objects: [
              {
                id: 'stroke-2',
                type: 'path',
                createdBy: 'user-1',
                holdFrames: 3
              }
            ]
          }
        }
      ])
      expect(viewer.pause).not.toHaveBeenCalled()
    })

    // A held drawing belongs to an earlier frame: it cannot be selected on
    // the frame shown, and at full opacity it looked like one that can.
    it('dims the held drawings unless the movie plays', async () => {
      wrapper = mountPlayer({
        props: { previews: [heldPreview] },
        stubs: { AnnotationCanvas: annotationCanvasStub(createFakeCanvas()) }
      })
      await nextTick()
      const held = wrapper
        .findAllComponents({ name: 'AnnotationCanvas' })
        .find(canvas => canvas.attributes('canvas-id').endsWith('-held'))
      expect(held.classes()).toContain('is-ghost')

      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('play-pause-clicked')
      await nextTick()
      expect(held.classes()).not.toContain('is-ghost')
    })

    it('stretches the markers over the held frames', async () => {
      wrapper = mountPlayer({
        props: { previews: [heldPreview] },
        stubs: { AnnotationCanvas: annotationCanvasStub(createFakeCanvas()) }
      })
      await nextTick()
      const progress = wrapper.findComponent({ name: 'VideoProgress' })
      expect(progress.vm.$attrs).toHaveProperty('show-holds')
    })
  })
})
