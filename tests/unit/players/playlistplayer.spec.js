import { flushPromises, shallowMount } from '@vue/test-utils'
import { Rect } from 'fabric'
import process from 'node:process'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createApp,
  defineAsyncComponent,
  h,
  markRaw,
  nextTick,
  reactive,
  ref
} from 'vue'
import { createStore } from 'vuex'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

// The real one draws into a laid out container and fetches the movie.
const waveSurfer = vi.hoisted(() => ({
  create: vi.fn(() => ({
    destroy: vi.fn(),
    load: vi.fn(() => Promise.resolve()),
    on: vi.fn()
  }))
}))
vi.mock('wavesurfer.js', () => ({ default: waveSurfer }))

// Pre-load the real store to avoid a circular-import race from child components.
import '@/lib/auth'
import { useModal } from '@/composables/modal'
import clipboard from '@/lib/clipboard'
import { markRequestFailure } from '@/lib/errors'
import playlistStore from '@/store/modules/playlists'

import PlaylistPlayer from '@/components/players/players/PlaylistPlayer.vue'

import {
  createFabricCanvas,
  pointer as mousePointer,
  tapFinger
} from '../fixtures/fabric-canvas'
import { resetFullScreen, setFullScreenElement } from '../fixtures/full-screen'

const playlist = {
  id: 'playlist-1',
  build_jobs: [
    { id: 'job-1', status: 'succeeded', created_at: '2026-01-01T10:00:00' }
  ]
}

// A preview no viewer handles: the player offers the file instead.
const entity = {
  id: 'shot-1',
  preview_file_id: 'preview-1',
  preview_file_extension: 'blend'
}

// A shot with a preview for two task types: Layout sorts first, so it is
// the one compared, and it is a movie.
const comparedEntity = (id, extension = 'mp4') => ({
  id,
  preview_file_id: `${id}-anim`,
  preview_file_extension: extension,
  preview_files: {
    'tt-anim': [{ id: `${id}-anim`, revision: 1, extension }],
    'tt-layout': [{ id: `${id}-layout`, revision: 1, extension: 'mp4' }]
  }
})
const comparedTaskTypeMap = new Map([
  ['tt-anim', { id: 'tt-anim', name: 'Animation' }],
  ['tt-layout', { id: 'tt-layout', name: 'Layout' }]
])

const withMethods = (names, values = {}) => ({
  template: '<div />',
  methods: {
    ...Object.fromEntries(names.map(name => [name, () => {}])),
    ...values
  }
})

// The mount hooks drive the viewers through their template refs; the
// default stubs have none of their methods.
const movieViewerStub = {
  ...withMethods(
    [
      'clear',
      'goNextFrame',
      'goPreviousFrame',
      'loadEntity',
      'pause',
      'play',
      'playNext',
      'reloadCurrentEntity',
      'resetHeight',
      'resetPanZoom',
      'resumePanZoom',
      'setCurrentFrame',
      'setCurrentTimeRaw',
      'setPanZoom',
      'setSpeed',
      'setVolume'
    ],
    {
      getCurrentFrame: () => 0,
      getCurrentTime: () => 0,
      getCurrentTimeRaw: () => 0,
      getNaturalDimensions: () => ({ width: 1920, height: 1080 }),
      getVideoRatio: () => 1
    }
  ),
  props: { entities: Array }
}

const pictureViewerStub = {
  ...withMethods(['resetPanZoom', 'resumePanZoom', 'setPanZoom'], {
    getNaturalDimensions: () => ({ width: 1920, height: 1080 }),
    getPictureElement: () => null
  }),
  props: { previews: Array }
}

// The task type button lives in the extra-controls slot of the bar, which
// the default stub does not render.
const PlaybackBarWithSlot = {
  name: 'PlayerPlaybackBar',
  template: '<div><slot name="extra-controls" /></div>'
}

// Without previewFileStatusMap, the store keeps no preview status.
const mountPlayer = ({
  playlistProp = playlist,
  entities = [entity],
  assetMap = new Map(),
  canEditTrim = () => true,
  isArtist = false,
  isClient = false,
  isManager = true,
  isSupervisor = false,
  organisation = {},
  props = {},
  previewFileMap = new Map(),
  previewFileStatusMap,
  roleForProduction = () => 'manager',
  shotMap = new Map(),
  taskMap = new Map(),
  taskTypeMap = new Map(),
  user = { id: 'user-1', timezone: 'Europe/Paris', departments: [] },
  slots = {},
  stubs = {}
} = {}) => {
  const store = createStore({
    getters: {
      assetMap: () => assetMap,
      canEditTrim: () => canEditTrim,
      currentProduction: () => ({ id: 'production-1', fps: '25' }),
      currentUserRoleForProduction: () => roleForProduction,
      dateFormat: () => 'yyyy-MM-dd',
      editMap: () => new Map(),
      episodeMap: () => new Map(),
      isCurrentUserAdmin: () => false,
      isCurrentUserArtist: () => isArtist,
      isCurrentUserClient: () => isClient,
      isCurrentUserManager: () => isManager,
      isCurrentUserSupervisor: () => isSupervisor,
      organisation: () => organisation,
      personMap: () => new Map(),
      previewFileMap: () => previewFileMap,
      previewFileStatusMap: () => previewFileStatusMap,
      productionAssetTaskTypes: () => [],
      productionBackgrounds: () => [],
      productionEditTaskTypes: () => [],
      productionEpisodeTaskTypes: () => [],
      productionSequenceTaskTypes: () => [],
      productionShotTaskTypes: () => [],
      shotMap: () => shotMap,
      taskMap: () => taskMap,
      taskStatusMap: () => new Map(),
      taskTypeMap: () => taskTypeMap,
      use12HourClock: () => false,
      user: () => user
    }
  })
  store.dispatch = vi.fn(() => Promise.resolve())
  store.commit = vi.fn()
  store.$socket = { on: vi.fn(), off: vi.fn(), emit: vi.fn() }

  // Attached: isVisible() reads the computed style, which a detached tree
  // lacks.
  return shallowMount(PlaylistPlayer, {
    attachTo: document.body,
    props: { playlist: playlistProp, entities, ...props },
    slots,
    global: {
      plugins: [store],
      stubs: {
        MultiVideoViewer: movieViewerStub,
        MultiPictureViewer: pictureViewerStub,
        ObjectViewer: withMethods(['pause', 'play'], {
          getAnimations: () => []
        }),
        PictureViewer: withMethods(['setPanZoom']),
        SoundViewer: withMethods(['pause', 'play']),
        TaskInfo: withMethods(['focusCommentTextarea']),
        VideoProgress: {
          ...withMethods(['updateProgressBar']),
          props: { handleIn: Number, handleOut: Number, readOnly: Boolean }
        },
        ...stubs
      }
    }
  })
}

// Enough of a fabric canvas for the annotation composable, which wires its
// handlers with on() and off().
const createFakeCanvas = () => {
  const handlers = {}
  return {
    width: 800,
    height: 600,
    contextContainer: {},
    freeDrawingBrush: { pressureManager: {} },
    add: vi.fn(),
    clear: vi.fn(),
    discardActiveObject: vi.fn(),
    fire: (event, options) =>
      (handlers[event] || []).forEach(handler => handler(options)),
    getActiveObject: vi.fn(),
    getObjects: () => [],
    off: (event, handler) => {
      handlers[event] = (handlers[event] || []).filter(h => h !== handler)
    },
    on: (event, handler) => {
      handlers[event] = [...(handlers[event] || []), handler]
    },
    remove: vi.fn(),
    renderAll: vi.fn(),
    requestRenderAll: vi.fn()
  }
}

// The canvas raw, as AnnotationCanvas exposes it, and the overlay the
// fingers land on.
const annotationCanvasStub = canvas => ({
  name: 'AnnotationCanvas',
  template: '<div ref="overlay"><canvas /></div>',
  setup: () => ({ canvas: markRaw(canvas), overlay: ref(null) })
})

// The main canvas: the onion skin wipes a canvas of its own.
const mainCanvasStub = canvas => ({
  name: 'AnnotationCanvas',
  template: '<div ref="overlay"><canvas /></div>',
  setup: (_, { attrs }) => ({
    canvas: markRaw(
      attrs['canvas-id'] === 'playlist-annotation-canvas'
        ? canvas
        : createFakeCanvas()
    ),
    overlay: ref(null)
  })
})

// What the canvas holds: the strokes added since it was last wiped.
const shownIds = canvas => {
  const lastClear = Math.max(0, ...canvas.clear.mock.invocationCallOrder)
  return canvas.add.mock.calls
    .filter((_, i) => canvas.add.mock.invocationCallOrder[i] > lastClear)
    .map(([object]) => object.id)
}

// A stroke drawn at a time of a movie.
const drawing = (time, id) => ({
  time,
  drawing: {
    objects: [
      {
        id,
        type: 'path',
        path: 'M 0 0 L 10 10',
        left: 100,
        top: 50,
        stroke: '#ff0000',
        strokeWidth: 2,
        canvasWidth: 800,
        canvasHeight: 600
      }
    ]
  }
})

// Finger 1 lands first, so it is the primary one.
const pointer = (target, type, { id, x, y }) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      pointerId: id,
      pointerType: 'touch',
      isPrimary: id === 1
    })
  )

// Like the real one, a viewer takes a new list back to the start of its
// first entry, and says so. Until then, its movie is at `time`.
const resetOnNewList = (wrapper, ref, time = 0) => {
  const viewer = wrapper.findComponent({ ref }).vm
  let currentTime = time
  viewer.getCurrentTimeRaw = () => currentTime
  viewer.$watch('entities', () => {
    currentTime = 0
    viewer.loadEntity(0)
    viewer.$emit('entity-change', 0)
    viewer.$emit('frame-update', 0)
  })
  return vi.spyOn(viewer, 'loadEntity')
}

describe('PlaylistPlayer.vue', () => {
  let wrapper = null

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
    vi.restoreAllMocks()
    // The player keeps its volume and its mute for the next visit.
    localStorage.removeItem('player:muted')
    localStorage.removeItem('player:volume')
  })

  // The comment box waits for the snapshots, and each of them waits 500 ms
  // for its frame or picture: the player can close in between.
  describe('annotation snapshots', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    // The next file of the shot, then the next shot
    const nextShot = async () => {
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()
    }

    it.each([
      [
        'video',
        {
          ...entity,
          preview_file_extension: 'mp4',
          preview_file_annotations: [{ time: 1, drawing: { objects: [] } }]
        }
      ],
      ['picture', { ...entity, preview_file_extension: 'png' }]
    ])('drops the %s snapshots of a closed player', async (_, shown) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      wrapper = mountPlayer({ entities: [shown] })
      await flushPromises()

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
        const getContext = vi
          .spyOn(HTMLCanvasElement.prototype, 'getContext')
          .mockReturnValue({ clearRect: () => {}, drawImage: () => {} })
        const annotations = Array.from({ length: count }, (_, index) => ({
          time: index + 1,
          drawing: { objects: [] }
        }))
        wrapper = mountPlayer({
          entities: [
            {
              ...entity,
              preview_file_extension: 'mp4',
              preview_file_annotations: annotations
            }
          ]
        })
        await flushPromises()

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        await vi.advanceTimersByTimeAsync(550)
        expect(getContext).toHaveBeenCalled()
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
        clearRect: () => {},
        drawImage: () => {}
      })
      wrapper = mountPlayer({
        entities: [
          {
            ...entity,
            preview_file_extension: 'mp4',
            preview_file_annotations: [1, 2].map(time => ({
              time,
              drawing: { objects: [] }
            }))
          }
        ]
      })
      await flushPromises()
      const controller = new AbortController()

      const snapshots = wrapper.vm.extractAnnotationSnapshots({
        signal: controller.signal
      })
      await vi.advanceTimersByTimeAsync(550)
      controller.abort()
      await vi.advanceTimersByTimeAsync(1500)

      await expect(snapshots).resolves.toEqual([])
    })

    // The keyboard still moves the player under the attachment dialog.
    it('stops the video snapshots once the player moves to another shot', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      // jsdom draws and encodes nothing
      const snapshotCanvas = document.createElement('canvas')
      snapshotCanvas.toBlob = callback => callback(new Blob())
      vi.spyOn(document, 'getElementById').mockReturnValue(snapshotCanvas)
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        clearRect: () => {},
        drawImage: () => {}
      })
      const annotations = [1, 2].map(time => ({
        time,
        drawing: { objects: [] }
      }))
      const movie = id => ({
        ...entity,
        id,
        preview_file_id: `${id}-movie`,
        preview_file_extension: 'mp4',
        preview_file_annotations: annotations
      })
      wrapper = mountPlayer({ entities: [movie('shot-1'), movie('shot-2')] })
      await flushPromises()

      const snapshots = wrapper.vm.extractAnnotationSnapshots()
      await vi.advanceTimersByTimeAsync(550)
      await nextShot()
      await vi.advanceTimersByTimeAsync(1500)

      expect(wrapper.vm.playingEntityIndex).toBe(1)
      await expect(snapshots).resolves.toEqual([])
    })

    // A picture loads once shown, and the next one of a revision can take
    // longer than the snapshot of the previous one: a picture still loading
    // makes a snapshot without the picture, or a 0x0 one that drawImage
    // refuses, even once its size is known.
    describe('of a revision with several pictures', () => {
      let loaded = null
      let snapshotCanvas = null
      let unavailable = null

      const mountRevision = async (otherShots = []) => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        // jsdom encodes nothing
        snapshotCanvas = document.createElement('canvas')
        snapshotCanvas.toBlob = callback => callback(new Blob())
        vi.spyOn(document, 'getElementById').mockReturnValue(snapshotCanvas)
        loaded = new Set(['preview-1'])
        unavailable = new Set()
        wrapper = mountPlayer({
          entities: [
            {
              ...entity,
              preview_file_extension: 'png',
              preview_file_revision: 1,
              preview_file_previews: [
                { id: 'preview-1b', extension: 'png', revision: 1 }
              ]
            },
            ...otherShots
          ],
          stubs: {
            // Its picture has a size before the whole file is in.
            MultiPictureViewer: {
              ...withMethods(['resetPanZoom', 'resumePanZoom', 'setPanZoom'], {
                getNaturalDimensions: () => ({ width: 1920, height: 1080 }),
                getPictureElement: () => null
              }),
              props: {
                currentPreview: { type: Object, default: null },
                previews: { type: Array, default: () => [] }
              },
              setup: props => ({
                isPictureReady: () => loaded.has(props.currentPreview?.id),
                isPictureUnavailable: () =>
                  unavailable.has(props.currentPreview?.id)
              })
            }
          }
        })
        await flushPromises()
      }

      it('waits for the next picture to load', async () => {
        await mountRevision()
        let isDone = false

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        const done = (async () => {
          await snapshots
          isDone = true
        })()
        await vi.advanceTimersByTimeAsync(2000)
        expect(isDone).toBe(false)

        loaded.add('preview-1b')
        await vi.advanceTimersByTimeAsync(1500)
        await done

        await expect(snapshots).resolves.toHaveLength(2)
      })

      it('leaves out a picture that does not load', async () => {
        await mountRevision()

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        // A picture gets 10 s to load.
        await vi.advanceTimersByTimeAsync(12000)

        await expect(snapshots).resolves.toHaveLength(1)
      })

      // The live canvas gets 500 ms to settle once the picture is in: a picture
      // that comes in after its 10 s would get less.
      it('leaves out a picture that comes in after its 10 s', async () => {
        await mountRevision()

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        await vi.advanceTimersByTimeAsync(10700)
        loaded.add('preview-1b')
        await vi.advanceTimersByTimeAsync(2000)

        await expect(snapshots).resolves.toHaveLength(1)
      })

      it('does not wait for a picture that cannot load', async () => {
        await mountRevision()
        unavailable.add('preview-1b')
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
      })

      it('goes back to the file of the user when a snapshot fails', async () => {
        await mountRevision()
        loaded.add('preview-1b')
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
          wrapper.findComponent({ ref: 'picture-player' }).props('currentPreview')
            .id
        ).toBe('preview-1')
      })

      // Its snapshots would land in the closed dialog.
      it('stops once the attachment dialog closes, back on the first file', async () => {
        await mountRevision()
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
        expect(wrapper.vm.currentPreviewIndex).toBe(0)
      })

      // The keyboard still moves the player under the attachment dialog.
      it('stops once the player moves to another shot, and leaves it there', async () => {
        await mountRevision([
          {
            ...entity,
            id: 'shot-2',
            preview_file_id: 'preview-2',
            preview_file_extension: 'png',
            preview_file_revision: 1,
            preview_file_previews: [
              { id: 'preview-2b', extension: 'png', revision: 1 }
            ]
          }
        ])
        // The user is on the second file of the first shot.
        await nextShot()
        expect(wrapper.vm.currentPreviewIndex).toBe(1)
        let isDone = false

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        const done = (async () => {
          await snapshots
          isDone = true
        })()
        await vi.advanceTimersByTimeAsync(2000)
        await nextShot()
        await vi.advanceTimersByTimeAsync(1500)

        expect(isDone).toBe(true)
        await done
        await expect(snapshots).resolves.toEqual([])
        // The other shot opens on its first file, as without the snapshots.
        expect(wrapper.vm.playingEntityIndex).toBe(1)
        expect(wrapper.vm.currentPreviewIndex).toBe(0)
      })

      // Encoding a big picture takes a while.
      it('drops the snapshots when the dialog closes during the last encoding', async () => {
        await mountRevision()
        loaded.add('preview-1b')
        const controller = new AbortController()
        let encoded = 0
        let encodeLast = null
        snapshotCanvas.toBlob = callback => {
          encoded += 1
          if (encoded === 2) {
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
        await mountRevision([
          {
            ...entity,
            id: 'shot-2',
            preview_file_id: 'preview-2',
            preview_file_extension: 'png',
            preview_file_revision: 1
          }
        ])
        loaded.add('preview-1b')
        let encoded = 0
        let encodeLast = null
        snapshotCanvas.toBlob = callback => {
          encoded += 1
          if (encoded === 2) {
            encodeLast = () => callback(new Blob())
          } else {
            callback(new Blob())
          }
        }

        const snapshots = wrapper.vm.extractAnnotationSnapshots()
        await vi.advanceTimersByTimeAsync(1500)
        expect(encodeLast).not.toBeNull()
        await nextShot()
        encodeLast()
        await vi.advanceTimersByTimeAsync(1000)

        await expect(snapshots).resolves.toEqual([])
      })
    })
  })

  // The waveform loads 100 ms after it is set up for the movie on screen:
  // the player can close, or move on to a picture, in between.
  describe('waveform', () => {
    const movie = { ...entity, preview_file_extension: 'mp4' }
    const picture = {
      id: 'shot-2',
      preview_file_id: 'preview-2',
      preview_file_extension: 'png'
    }
    const otherMovie = { ...movie, id: 'shot-3', preview_file_id: 'preview-3' }

    afterEach(() => {
      vi.useRealTimers()
    })

    const waveformPath = previewId =>
      `/api/movies/low/preview-files/${previewId}.mp4?waveform`

    const mountForWaveform = async (entities, options = {}) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      // The player sets the waveform up only in a container it finds.
      vi.spyOn(document, 'getElementById').mockReturnValue(
        document.createElement('div')
      )
      wrapper = mountPlayer({ entities, ...options })
      await flushPromises()
      wrapper.findComponent({ ref: 'raw-player' }).vm.currentPlayer = {
        src: '/movie.mp4'
      }
    }

    const toggleWaveform = async isDisplayed => {
      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('update:isWaveformDisplayed', isDisplayed)
      await flushPromises()
      return waveSurfer.create.mock.results.at(-1).value
    }

    const showWaveform = async (entities, options = {}) => {
      await mountForWaveform(entities, options)
      return toggleWaveform(true)
    }

    const goToNextShot = async () => {
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()
    }

    const loadsSince = created =>
      waveSurfer.create.mock.results
        .slice(created)
        .flatMap(({ value }) => value.load.mock.calls)

    // An address of its own, apart from the one the video reads.
    it('loads the waveform of the movie on screen', async () => {
      const waveform = await showWaveform([movie])
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).toHaveBeenCalledWith(waveformPath('preview-1'))
    })

    // The low def movie holds the same sound for a fraction of the bytes.
    it('reads the low def movie in HD as well', async () => {
      const waveform = await showWaveform([movie], {
        organisation: { hd_by_default: true }
      })
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).toHaveBeenCalledWith(waveformPath('preview-1'))
    })

    // The waveform reads the whole movie before it draws anything.
    describe('spinner', () => {
      const spinnerDisplay = () =>
        wrapper.find('.waveform-loading').element.style.display

      it('shows until the waveform has loaded', async () => {
        const waveform = await showWaveform([movie])
        let finishLoad = null
        waveform.load.mockImplementation(
          () =>
            new Promise(resolve => {
              finishLoad = resolve
            })
        )
        const beforeLoad = spinnerDisplay()
        await vi.advanceTimersByTimeAsync(100)
        const whileLoading = spinnerDisplay()

        finishLoad()
        await flushPromises()

        expect([beforeLoad, whileLoading, spinnerDisplay()]).toEqual([
          '',
          '',
          'none'
        ])
      })

      it('goes once the waveform fails to load', async () => {
        const waveform = await showWaveform([movie])
        waveform.load.mockRejectedValue(new Error('Unable to decode audio'))

        await vi.advanceTimersByTimeAsync(100)
        await flushPromises()

        expect(spinnerDisplay()).toBe('none')
      })

      // The load of the movie left ends once the next one has started.
      it('stays while the next movie loads', async () => {
        const waveform = await showWaveform([movie, otherMovie])
        let abortLoad = null
        waveform.load.mockImplementation(
          () =>
            new Promise((_resolve, reject) => {
              abortLoad = reject
            })
        )
        await vi.advanceTimersByTimeAsync(100)
        await goToNextShot()

        abortLoad(new Error('The load was aborted'))
        await flushPromises()

        expect(spinnerDisplay()).toBe('')
      })
    })

    // The waveform takes its 60 px from the media while it shows.
    it('gives the media its height back once hidden', async () => {
      wrapper = mountPlayer({ entities: [movie] })
      Object.defineProperty(wrapper.element, 'offsetHeight', {
        get: () => 600
      })
      await flushPromises()
      const playbackBar = wrapper.findComponent({ name: 'PlayerPlaybackBar' })
      const mediaHeight = () =>
        wrapper.find('.video-container').element.style.height

      playbackBar.vm.$emit('update:isWaveformDisplayed', true)
      await flushPromises()
      const shownHeight = mediaHeight()
      playbackBar.vm.$emit('update:isWaveformDisplayed', false)
      await flushPromises()

      expect([shownHeight, mediaHeight()]).toEqual(['540px', '600px'])
    })

    // The canvas draws again on a new size only. The stub never gets one,
    // as a movie held by the width of the player, which only moves.
    describe('drawing of the paused frame', () => {
      const drawnMovie = {
        ...movie,
        preview_file_annotations: [
          {
            time: 0,
            drawing: {
              objects: [
                {
                  id: 'stroke',
                  type: 'path',
                  path: 'M 0 0 L 10 10',
                  left: 100,
                  top: 50,
                  stroke: '#ff0000',
                  strokeWidth: 2,
                  canvasWidth: 800,
                  canvasHeight: 600
                }
              ]
            }
          }
        ]
      }

      const mountDrawn = async () => {
        const canvas = createFakeCanvas()
        wrapper = mountPlayer({
          entities: [drawnMovie],
          stubs: { AnnotationCanvas: mainCanvasStub(canvas) }
        })
        await flushPromises()
        return canvas
      }

      const playbackBar = () =>
        wrapper.findComponent({ name: 'PlayerPlaybackBar' })

      const toggleWaveform = async isDisplayed => {
        playbackBar().vm.$emit('update:isWaveformDisplayed', isDisplayed)
        await flushPromises()
      }

      it('draws it again once the waveform shows', async () => {
        const canvas = await mountDrawn()

        await toggleWaveform(true)

        expect(shownIds(canvas)).toEqual(['stroke'])
      })

      it('draws it again once the waveform hides', async () => {
        const canvas = await mountDrawn()
        await toggleWaveform(true)

        await toggleWaveform(false)

        expect(shownIds(canvas)).toEqual(['stroke'])
      })

      // A drawing shows while playing only with its option, frame by frame.
      it('draws nothing on a playing movie', async () => {
        const canvas = await mountDrawn()
        wrapper.findComponent({ ref: 'raw-player' }).vm.isPlaying = true
        playbackBar().vm.$emit('play-pause-clicked')
        await flushPromises()
        expect(playbackBar().props('isPlaying')).toBe(true)

        await toggleWaveform(true)

        expect(shownIds(canvas)).toEqual([])
      })

      it('leaves a note being typed', async () => {
        const canvas = await mountDrawn()
        canvas.getActiveObject.mockReturnValue({ isEditing: true })
        canvas.clear.mockClear()

        await toggleWaveform(true)

        expect(canvas.clear).not.toHaveBeenCalled()
      })
    })

    // The waveform shows under a movie only, and keeps its toggle on other
    // files: the media gets its 60 px back there.
    describe('height across files', () => {
      const mountShown = async entities => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
        wrapper = mountPlayer({ entities })
        Object.defineProperty(wrapper.element, 'offsetHeight', {
          get: () => 600
        })
        await flushPromises()
        playbackBar().vm.$emit('update:isWaveformDisplayed', true)
        await flushPromises()
      }

      const playbackBar = () =>
        wrapper.findComponent({ name: 'PlayerPlaybackBar' })
      const mediaHeight = () =>
        wrapper.find('.video-container').element.style.height

      it('gives a picture its full height after a playing movie', async () => {
        await mountShown([movie, picture])
        const rawPlayer = wrapper.findComponent({ ref: 'raw-player' })
        rawPlayer.vm.isPlaying = true
        playbackBar().vm.$emit('play-pause-clicked')
        await flushPromises()

        rawPlayer.vm.$emit('play-next')
        await flushPromises()

        expect(mediaHeight()).toBe('600px')
      })

      it('gives the waveform its 60 px on a movie after a picture', async () => {
        await mountShown([movie, picture, otherMovie])
        await goToNextShot()
        const pictureHeight = mediaHeight()

        await goToNextShot()

        expect([pictureHeight, mediaHeight()]).toEqual(['600px', '540px'])
      })

      // A build plays files of every kind in one video.
      it('hides the waveform while a build plays', async () => {
        await mountShown([movie])
        const soundContainer = wrapper.find('#sound-container').element
        await wrapper.find('.job-button.mr05').trigger('click')
        await flushPromises()
        const duringBuild = [mediaHeight(), soundContainer.style.display]

        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(
            button =>
              button.attributes('title') === 'playlists.actions.exit_play_full'
          )
          .vm.$emit('click')
        await flushPromises()

        expect([...duringBuild, mediaHeight()]).toEqual([
          '600px',
          'none',
          '540px'
        ])
      })
    })

    it('drops the waveform load once hidden', async () => {
      const waveform = await showWaveform([movie])
      await toggleWaveform(false)
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).not.toHaveBeenCalled()
    })

    // destroy() stops the download, and frees the sound decoded.
    it('destroys the waveform once hidden', async () => {
      const waveform = await showWaveform([movie])
      await vi.advanceTimersByTimeAsync(100)
      await toggleWaveform(false)
      expect(waveform.destroy).toHaveBeenCalled()
    })

    it('drops the waveform load of a closed player', async () => {
      const waveform = await showWaveform([movie])
      wrapper.unmount()
      wrapper = null
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).not.toHaveBeenCalled()
    })

    it('drops the waveform load of a movie left for a picture', async () => {
      const waveform = await showWaveform([movie, picture])
      await goToNextShot()
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).not.toHaveBeenCalled()
    })

    it('drops the waveform load of a picture reached once hidden', async () => {
      const waveform = await showWaveform([movie, picture])
      await toggleWaveform(false)
      await goToNextShot()
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).not.toHaveBeenCalled()
    })

    // The temporary playlist empties its list on close, and keeps the player.
    it('drops the waveform load of a list emptied meanwhile', async () => {
      const waveform = await showWaveform([movie])
      await wrapper.setProps({ entities: [] })
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).not.toHaveBeenCalled()
      expect(wrapper.find('.waveform-loading').element.style.display).toBe(
        'none'
      )
    })

    // Next goes through the files of a revision first.
    it('drops the waveform load of a picture file reached meanwhile', async () => {
      const waveform = await showWaveform([
        {
          ...movie,
          preview_file_previews: [{ id: 'preview-1b', extension: 'png' }]
        }
      ])
      await goToNextShot()
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).not.toHaveBeenCalled()
    })

    it('loads the waveform of the file shown', async () => {
      await mountForWaveform([
        {
          ...movie,
          preview_file_previews: [{ id: 'preview-1b', extension: 'mp4' }]
        }
      ])
      await goToNextShot()
      const waveform = await toggleWaveform(true)
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.load).toHaveBeenCalledWith(waveformPath('preview-1b'))
    })

    describe('on a new movie of the entry on screen', () => {
      it('loads the waveform of the next file', async () => {
        await showWaveform([
          {
            ...movie,
            preview_file_previews: [{ id: 'preview-1b', extension: 'mp4' }]
          }
        ])
        await vi.advanceTimersByTimeAsync(100)
        const created = waveSurfer.create.mock.results.length

        await goToNextShot()
        await vi.advanceTimersByTimeAsync(100)

        expect(loadsSince(created)).toEqual([[waveformPath('preview-1b')]])
      })

      it('loads the waveform of another revision', async () => {
        const shot = { ...movie }
        await showWaveform([shot])
        await vi.advanceTimersByTimeAsync(100)
        const created = waveSurfer.create.mock.results.length

        wrapper
          .findComponent({ name: 'PlaylistedEntity' })
          .vm.$emit('preview-changed', {
            entity: shot,
            previewFile: { id: 'preview-1-v2', extension: 'mp4', revision: 2 },
            previousPreviewFileId: 'preview-1'
          })
        await flushPromises()
        await vi.advanceTimersByTimeAsync(100)

        expect(loadsSince(created)).toEqual([[waveformPath('preview-1-v2')]])
      })

      // The temporary playlist empties its list on close, and the viewer
      // drops its movie: it takes the next one as the new list renders.
      it('loads the waveform of a new list', async () => {
        await showWaveform([movie])
        const viewer = wrapper.findComponent({ ref: 'raw-player' }).vm
        viewer.$watch('entities', entities => {
          viewer.currentPlayer.src = entities.length ? '/movie.mp4' : ''
        })
        await vi.advanceTimersByTimeAsync(100)
        await wrapper.setProps({ entities: [] })
        const created = waveSurfer.create.mock.results.length

        await wrapper.setProps({ entities: [otherMovie] })
        await vi.advanceTimersByTimeAsync(100)

        expect(loadsSince(created)).toEqual([[waveformPath('preview-3')]])
      })

      // A switch of entry loads its waveform already.
      it('sets one waveform up on a switch of entry', async () => {
        await showWaveform([movie, otherMovie])
        const created = waveSurfer.create.mock.results.length

        await goToNextShot()

        expect(waveSurfer.create.mock.results.length - created).toBe(1)
      })
    })

    // A build plays files of every kind in one video, under no waveform.
    describe('during a build', () => {
      const startBuild = async () => {
        await wrapper.find('.job-button.mr05').trigger('click')
        await flushPromises()
      }
      const endBuild = async () => {
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(
            button =>
              button.attributes('title') === 'playlists.actions.exit_play_full'
          )
          .vm.$emit('click')
        await flushPromises()
      }
      const playEntry = async index => {
        wrapper
          .findAllComponents({ name: 'PlaylistedEntity' })
          [index].vm.$emit('play-click', index)
        await flushPromises()
      }

      it('destroys the waveform', async () => {
        const waveform = await showWaveform([movie, otherMovie])
        await vi.advanceTimersByTimeAsync(100)

        await startBuild()

        expect(waveform.destroy).toHaveBeenCalled()
      })

      it('loads no waveform', async () => {
        await showWaveform([movie, otherMovie])
        await vi.advanceTimersByTimeAsync(100)
        const created = waveSurfer.create.mock.results.length

        await startBuild()
        await playEntry(1)
        await vi.advanceTimersByTimeAsync(100)

        expect(loadsSince(created)).toEqual([])
      })

      it('loads the waveform of the entry on screen once it ends', async () => {
        await showWaveform([movie, otherMovie])
        await startBuild()
        await playEntry(1)
        await vi.advanceTimersByTimeAsync(100)
        const created = waveSurfer.create.mock.results.length

        await endBuild()
        await vi.advanceTimersByTimeAsync(100)

        expect(loadsSince(created)).toEqual([[waveformPath('preview-3')]])
      })
    })

    // Each switch sets a new waveform up: the load still pending from the
    // previous one fetched the movie a second time, into the new waveform.
    it('loads the movie once on two quick switches', async () => {
      const created = waveSurfer.create.mock.results.length
      await showWaveform([movie, otherMovie])
      await goToNextShot()
      await vi.advanceTimersByTimeAsync(100)
      const loads = waveSurfer.create.mock.results
        .slice(created)
        .flatMap(({ value }) => value.load.mock.calls)
      expect(loads).toEqual([[waveformPath('preview-3')]])
    })

    it('loads nothing into the waveform it destroyed', async () => {
      const waveform = await showWaveform([movie, otherMovie])
      await vi.advanceTimersByTimeAsync(100)
      // No container left: no new waveform is set up.
      document.getElementById.mockReturnValue(null)
      await goToNextShot()
      await vi.advanceTimersByTimeAsync(100)
      expect(waveform.destroy).toHaveBeenCalled()
      expect(waveform.load).toHaveBeenCalledTimes(1)
    })

    // wavesurfer.js 8 sends 'interaction' from a click handler that only
    // logs what throws, which Sentry keeps as a mere breadcrumb.
    it('throws the error of a waveform click outside wavesurfer', async () => {
      const waveform = await showWaveform([movie])
      const [, onInteraction] = waveform.on.mock.calls.find(
        ([event]) => event === 'interaction'
      )
      const failure = new Error('No frame')
      vi.spyOn(
        wrapper.findComponent({ ref: 'raw-player' }).vm,
        'setCurrentFrame'
      ).mockImplementation(() => {
        throw failure
      })

      expect(() => onInteraction(1.5)).not.toThrow()
      expect(() => vi.advanceTimersByTime(1)).toThrow(failure)
    })
  })

  describe('sound', () => {
    const sound = { ...entity, preview_file_extension: 'mp3' }
    const otherSound = {
      id: 'shot-2',
      preview_file_id: 'preview-2',
      preview_file_extension: 'wav'
    }
    const picture = {
      id: 'shot-3',
      preview_file_id: 'preview-3',
      preview_file_extension: 'png'
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    const mountWithSound = async (entities, stubs = {}) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const soundViewer = { play: vi.fn(), setCurrentTime: vi.fn() }
      wrapper = mountPlayer({
        entities,
        stubs: {
          SoundViewer: {
            ...withMethods(['pause'], soundViewer),
            name: 'SoundViewer',
            props: { isMuted: Boolean, volume: Number }
          },
          ...stubs
        }
      })
      await flushPromises()
      return soundViewer
    }

    const playbackBar = () => wrapper.findComponent({ name: 'PlayerPlaybackBar' })
    const soundViewer = () => wrapper.findComponent({ name: 'SoundViewer' })
    const entityBar = () => wrapper.findComponent({ ref: 'video-progress' })
    const playlistBar = () => wrapper.findComponent({ name: 'PlaylistProgress' })

    const endSound = async () => {
      soundViewer().vm.$emit('play-ended')
      await flushPromises()
    }

    it('moves on to the next entity at the end of a sound', async () => {
      await mountWithSound([sound, picture])
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      await endSound()
      expect(soundViewer().exists()).toBe(false)
      expect(playbackBar().props('isPlaying')).toBe(true)
    })

    it('replays a sound at its end with repeat on', async () => {
      const { play } = await mountWithSound([sound, picture])
      playbackBar().vm.$emit('repeat-clicked')
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      await endSound()
      expect(play).toHaveBeenCalledTimes(2)
      expect(playbackBar().props('isPlaying')).toBe(true)
    })

    // The volume of the movies, the one kept between visits included.
    it('plays a sound at the volume and the mute of the movies', async () => {
      localStorage.setItem('player:volume', '30')
      await mountWithSound([sound, picture])
      expect(soundViewer().props('volume')).toBe(30)
      expect(soundViewer().props('isMuted')).toBe(false)

      playbackBar().vm.$emit('update:volume', 0)
      playbackBar().vm.$emit('update:isMuted', true)
      await flushPromises()
      expect(soundViewer().props('volume')).toBe(0)
      expect(soundViewer().props('isMuted')).toBe(true)
      localStorage.removeItem('player:volume')
    })

    // Like an entity without preview, it keeps its slot, 2 s here.
    it('moves on from a sound that cannot be read', async () => {
      await mountWithSound([sound, picture])
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      soundViewer().vm.$emit('play-failed')
      await vi.advanceTimersByTimeAsync(1900)
      expect(soundViewer().exists()).toBe(true)
      await vi.advanceTimersByTimeAsync(200)
      expect(soundViewer().exists()).toBe(false)
      expect(playbackBar().props('isPlaying')).toBe(true)
    })

    // A build holds the movies only, and plays its own sound.
    it('starts no sound under the movie of a build', async () => {
      const { play } = await mountWithSound([picture, sound])
      wrapper.vm.isFullMode = true
      await flushPromises()
      wrapper.vm.isPlaying = true
      playlistBar().vm.$emit('progress-playlist-changed', 75)
      await flushPromises()
      expect(play).not.toHaveBeenCalled()
    })

    it('starts the sound that playback reaches', async () => {
      const { play } = await mountWithSound([sound, otherSound])
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()
      expect(play).toHaveBeenCalledTimes(2)
    })

    it('stays paused when a pause follows the move to the sound', async () => {
      const { play } = await mountWithSound([picture, sound])
      playbackBar().vm.$emit('play-pause-clicked')
      await vi.advanceTimersByTimeAsync(200)

      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()

      expect(playbackBar().props('isPlaying')).toBe(false)
      expect(play).not.toHaveBeenCalled()
    })

    // A review room moves a paused playlist to the host's entry, then plays
    // it, in one call.
    it('plays the sound when a play follows the move to it', async () => {
      const { play } = await mountWithSound([picture, sound])

      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()

      expect(playbackBar().props('isPlaying')).toBe(true)
      expect(play).toHaveBeenCalledTimes(1)
    })

    // Zou keeps no duration for a sound: the entity bar takes the decoded
    // one, and the playlist bar spreads the sound over the slot it has.
    it('seeks the sound from the entity bar', async () => {
      const { setCurrentTime } = await mountWithSound([sound, picture])
      const setCurrentFrame = vi.spyOn(
        wrapper.findComponent({ ref: 'raw-player' }).vm,
        'setCurrentFrame'
      )
      soundViewer().vm.$emit('duration-changed', 3)
      await flushPromises()
      expect(entityBar().attributes('nb-frames')).toBe('75')

      entityBar().vm.$emit('progress-changed', 37)
      expect(setCurrentTime).toHaveBeenCalledTimes(1)
      expect(setCurrentTime.mock.calls[0][0]).toBeCloseTo(1.48)
      expect(setCurrentFrame).not.toHaveBeenCalled()
    })

    it('moves both bars with the sound', async () => {
      await mountWithSound([sound, picture])
      const updateProgressBar = vi.spyOn(entityBar().vm, 'updateProgressBar')
      soundViewer().vm.$emit('duration-changed', 3)
      soundViewer().vm.$emit('time-update', 1.5)
      await flushPromises()
      expect(updateProgressBar).toHaveBeenCalledWith(37.5)
      // Half of the sound, half of its 2 s slot, which starts at frame 1.
      expect(playlistBar().props('playlistProgress')).toBeCloseTo(1.04)
    })

    it('seeks the sound from its slot of the playlist bar', async () => {
      const { setCurrentTime } = await mountWithSound([sound, picture])
      soundViewer().vm.$emit('duration-changed', 3)
      await flushPromises()
      playlistBar().vm.$emit('progress-playlist-changed', 25)
      await flushPromises()
      expect(setCurrentTime).toHaveBeenCalledTimes(1)
      expect(setCurrentTime.mock.calls[0][0]).toBeCloseTo(1.5)
    })

    it('seeks a sound reached from the playlist bar once decoded', async () => {
      const { setCurrentTime } = await mountWithSound([picture, sound])
      playlistBar().vm.$emit('progress-playlist-changed', 75)
      await flushPromises()
      expect(setCurrentTime).not.toHaveBeenCalled()

      soundViewer().vm.$emit('duration-changed', 3)
      expect(setCurrentTime).toHaveBeenCalledTimes(1)
      expect(setCurrentTime.mock.calls[0][0]).toBeCloseTo(1.5)
    })

    it('seeks a sound being decoded to the last frame clicked', async () => {
      const { setCurrentTime } = await mountWithSound([picture, sound])
      playlistBar().vm.$emit('progress-playlist-changed', 75)
      await flushPromises()
      playlistBar().vm.$emit('progress-playlist-changed', 90)
      await flushPromises()
      expect(setCurrentTime).not.toHaveBeenCalled()

      soundViewer().vm.$emit('duration-changed', 3)
      expect(setCurrentTime).toHaveBeenCalledTimes(1)
      expect(setCurrentTime.mock.calls[0][0]).toBeCloseTo(2.4)
    })

    describe('frame waiting for a sound', () => {
      const twoFiles = {
        ...sound,
        preview_file_previews: [{ id: 'preview-1b', extension: 'wav' }]
      }

      // Next goes through the files of a revision first.
      it('is dropped on a move to another file', async () => {
        const { setCurrentTime } = await mountWithSound([picture, twoFiles])
        playlistBar().vm.$emit('progress-playlist-changed', 75)
        await flushPromises()
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(
            button => button.attributes('title') === 'playlists.actions.next_shot'
          )
          .vm.$emit('click')
        await flushPromises()
        expect(wrapper.vm.currentPreviewIndex).toBe(1)

        soundViewer().vm.$emit('duration-changed', 3)
        expect(setCurrentTime).not.toHaveBeenCalled()
      })

      // The hold of a sound that cannot be read moves on to the next file.
      it('is dropped when playback moves on to another file', async () => {
        const { setCurrentTime } = await mountWithSound([picture, twoFiles])
        playlistBar().vm.$emit('progress-playlist-changed', 75)
        await flushPromises()
        playbackBar().vm.$emit('play-pause-clicked')
        await flushPromises()
        soundViewer().vm.$emit('play-failed')
        await vi.advanceTimersByTimeAsync(2100)
        expect(wrapper.vm.currentPreviewIndex).toBe(1)

        soundViewer().vm.$emit('duration-changed', 3)
        expect(setCurrentTime).not.toHaveBeenCalled()
      })
    })

    // Like the shared playlist, by a frame of the playlist, up to its last
    // frame.
    describe('keys', () => {
      const press = async code => {
        window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }))
        await flushPromises()
      }

      it('steps a playing sound, not the hidden movie', async () => {
        const { setCurrentTime } = await mountWithSound([sound, picture])
        const pause = vi.spyOn(soundViewer().vm, 'pause')
        const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
        const goNextFrame = vi.spyOn(rawPlayer, 'goNextFrame')
        const goPreviousFrame = vi.spyOn(rawPlayer, 'goPreviousFrame')
        const setCurrentFrame = vi.spyOn(rawPlayer, 'setCurrentFrame')
        playbackBar().vm.$emit('play-pause-clicked')
        soundViewer().vm.$emit('duration-changed', 3)
        soundViewer().vm.$emit('time-update', 1.5)
        await flushPromises()

        await press('ArrowRight')
        await press('ArrowLeft')
        await press('Home')
        await press('End')
        const times = setCurrentTime.mock.calls.map(([time]) => time)
        expect(times).toHaveLength(4)
        expect(times[0]).toBeCloseTo(1.52)
        expect(times[1]).toBeCloseTo(1.44)
        expect(times[2]).toBe(0)
        expect(times[3]).toBeCloseTo(2.96)
        expect(goNextFrame).not.toHaveBeenCalled()
        expect(goPreviousFrame).not.toHaveBeenCalled()
        expect(setCurrentFrame).not.toHaveBeenCalled()
        expect(pause).not.toHaveBeenCalled()
        expect(playbackBar().props('isPlaying')).toBe(true)
      })

      it('keeps the sound between its first and last frames', async () => {
        const { setCurrentTime } = await mountWithSound([sound, picture])
        soundViewer().vm.$emit('duration-changed', 3)
        soundViewer().vm.$emit('time-update', 2.96)
        await flushPromises()
        await press('ArrowRight')
        soundViewer().vm.$emit('time-update', 0)
        await press('ArrowLeft')
        expect(setCurrentTime.mock.calls.map(([time]) => time)).toEqual([
          2.96, 0
        ])
      })

      it('leaves a sound being decoded where it is', async () => {
        const { setCurrentTime } = await mountWithSound([sound, picture])
        await press('ArrowRight')
        await press('End')
        expect(setCurrentTime).not.toHaveBeenCalled()
      })
    })

    describe('time', () => {
      const movie = {
        id: 'shot-4',
        preview_file_id: 'preview-4',
        preview_file_extension: 'mp4'
      }
      const rawPlayer = () => wrapper.findComponent({ ref: 'raw-player' })
      const goTo = async direction => {
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(
            button =>
              button.attributes('title') === `playlists.actions.${direction}_shot`
          )
          .vm.$emit('click')
        await flushPromises()
      }
      // A movie two seconds in, four seconds long.
      const mountOnMovie = async () => {
        await mountWithSound([movie, sound])
        rawPlayer().vm.$emit('max-duration-update', 4)
        rawPlayer().vm.$emit('frame-update', 50)
        await flushPromises()
        expect(playbackBar().props('currentTime')).toBe('00:00:02:00')
        expect(playbackBar().props('maxDuration')).toBe('00:00:04:00')
      }

      it('shows the time and the decoded duration of a sound', async () => {
        await mountWithSound([sound, picture])
        soundViewer().vm.$emit('duration-changed', 3)
        soundViewer().vm.$emit('time-update', 1.48)
        await flushPromises()
        expect(playbackBar().props('currentTime')).toBe('00:00:01:12')
        expect(playbackBar().props('maxDuration')).toBe('00:00:03:00')
      })

      // The sound viewer sends a duration of 0 as it starts each load.
      it('restarts the time on a move from a movie to a sound', async () => {
        await mountOnMovie()
        await goTo('next')
        soundViewer().vm.$emit('duration-changed', 0)
        await flushPromises()
        expect(playbackBar().props('currentTime')).toBe('00:00:00:00')
        expect(playbackBar().props('maxDuration')).toBe('00:00:00:00')

        soundViewer().vm.$emit('duration-changed', 3)
        await flushPromises()
        expect(playbackBar().props('maxDuration')).toBe('00:00:03:00')
      })

      // The decoder that holds the movie already knows its duration: it
      // sends it no more on the way back.
      it('gives a movie its own duration back after a sound', async () => {
        await mountOnMovie()
        await goTo('next')
        soundViewer().vm.$emit('duration-changed', 3)
        await goTo('previous')
        expect(playbackBar().props('maxDuration')).toBe('00:00:04:00')
      })

      // SMPTE: the frames field stays under 30 at 30 fps.
      it('labels the time of a movie as a timecode', async () => {
        await mountWithSound([
          { ...movie, fps: '30', preview_file_duration: 60 },
          sound
        ])
        rawPlayer().vm.$emit('max-duration-update', 60)
        rawPlayer().vm.$emit('frame-update', 30)
        await flushPromises()
        expect(playbackBar().props('currentTime')).toBe('00:00:01:00')
        expect(playbackBar().props('maxDuration')).toBe('00:01:00:00')
      })

      // A frame with a float error reads as its counter does.
      it('labels a stepped frame as its counter does', async () => {
        await mountOnMovie()
        rawPlayer().vm.$emit('frame-update', 28.999999999999996)
        await flushPromises()
        expect(playbackBar().props('currentFrameLabel')).toBe('030')
        expect(playbackBar().props('currentTime')).toBe('00:00:01:04')
      })

      // The label reads the frame the viewer numbers, as the counter does,
      // 10 minutes into a 30 fps movie.
      it('labels the frame the viewer sends', async () => {
        await mountWithSound([
          { ...movie, fps: '30', preview_file_duration: 1200 },
          sound
        ])
        rawPlayer().vm.$emit('max-duration-update', 1200)
        rawPlayer().vm.$emit('frame-update', 18000)
        await flushPromises()
        expect(playbackBar().props('currentFrameLabel')).toBe('18001')
        expect(playbackBar().props('currentTime')).toBe('00:10:00:00')
      })
    })

    // The waveform follows the width the comments panel leaves on its own.
    it('shows the comments of a sound', async () => {
      wrapper = mountPlayer({ entities: [sound] })
      await flushPromises()
      wrapper
        .findComponent({ name: 'PlayerAnnotationBar' })
        .vm.$emit('comment-clicked')
      await flushPromises()
      expect(
        wrapper.findComponent({ name: 'PlayerAnnotationBar' }).props()
          .isCommentsHidden
      ).toBe(false)
    })

    // Annotations go on movies and pictures only, as in the task panel: a
    // tool left on by a movie drew over the waveform, and nothing showed the
    // drawing again.
    describe('annotations', () => {
      const movie = {
        id: 'shot-0',
        preview_file_id: 'preview-0',
        preview_file_extension: 'mp4'
      }

      // As in the real one, the overlay sits in the element the player
      // shows or hides.
      const canvasStub = canvas => ({
        name: 'AnnotationCanvas',
        template: '<div><div ref="overlay"><canvas /></div></div>',
        setup: () => ({ canvas: markRaw(canvas), overlay: ref(null) })
      })

      const annotationBar = () =>
        wrapper.findComponent({ name: 'PlayerAnnotationBar' })
      const mainCanvas = () =>
        wrapper.findComponent({ ref: 'main-annotation-canvas' })
      const press = init =>
        window.dispatchEvent(new KeyboardEvent('keydown', init))

      const clickButton = title =>
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(button => button.attributes('title') === title)
          .vm.$emit('click')

      const goToNextShot = async () => {
        clickButton('playlists.actions.next_shot')
        // The pencil of the previous entity comes back after 100 ms.
        await vi.advanceTimersByTimeAsync(100)
      }

      afterEach(() => {
        clipboard.copyAnnotations([])
      })

      it.each([
        ['pencil', 'pencil-annotate-clicked', 'isDrawing'],
        ['eraser', 'erase-clicked', 'isEraserModeOn'],
        ['shape', 'shape-mode-clicked', 'isShapeMode'],
        ['text', 'type-clicked', 'isTyping']
      ])('turns the %s of a movie off on a sound', async (_, click, prop) => {
        await mountWithSound([movie, sound], {
          AnnotationCanvas: canvasStub(createFakeCanvas())
        })
        annotationBar().vm.$emit(click)
        await flushPromises()
        expect(annotationBar().props(prop)).toBe(true)

        await goToNextShot()

        expect(annotationBar().props(prop)).toBe(false)
      })

      // The next entity shows the file of the previous index until the index
      // goes back to 0: a movie read as no file for a moment.
      it('keeps the pencil from the last file of a revision to a movie', async () => {
        const twoFiles = {
          ...movie,
          preview_file_previews: [
            { id: 'preview-0b', extension: 'mp4', revision: 1, annotations: [] }
          ]
        }
        const nextMovie = { ...movie, id: 'shot-9', preview_file_id: 'preview-9' }
        await mountWithSound([twoFiles, nextMovie], {
          AnnotationCanvas: canvasStub(createFakeCanvas())
        })
        // Alt+K moves to the next file, then to the next entity.
        const pressNext = async () => {
          press({ key: 'k', code: 'KeyK', altKey: true })
          await vi.advanceTimersByTimeAsync(100)
        }
        await pressNext()
        annotationBar().vm.$emit('pencil-annotate-clicked')
        await flushPromises()
        expect(annotationBar().props('isDrawing')).toBe(true)

        await pressNext()

        expect(wrapper.vm.playingEntityIndex).toBe(1)
        expect(annotationBar().props('isDrawing')).toBe(true)
      })

      it('keeps the pencil off past a sound to a picture', async () => {
        await mountWithSound([movie, sound, picture], {
          AnnotationCanvas: canvasStub(createFakeCanvas())
        })
        annotationBar().vm.$emit('pencil-annotate-clicked')
        await flushPromises()

        // On to the picture before the 100 ms of the sound are over.
        clickButton('playlists.actions.next_shot')
        await flushPromises()
        await goToNextShot()

        expect(annotationBar().props('isDrawing')).toBe(false)
      })

      it('hides the annotations over a sound', async () => {
        await mountWithSound([movie, sound], {
          AnnotationCanvas: canvasStub(createFakeCanvas())
        })
        expect(mainCanvas().element.style.display).not.toBe('none')

        await goToNextShot()

        expect(mainCanvas().element.style.display).toBe('none')
      })

      it.each([
        ['d', 'isDrawing'],
        ['e', 'isEraserModeOn']
      ])('turns no tool on with the %s key on a sound', async (key, prop) => {
        await mountWithSound([sound], {
          AnnotationCanvas: canvasStub(createFakeCanvas())
        })
        press({ key })
        await flushPromises()
        expect(annotationBar().props(prop)).toBe(false)
      })

      it('pastes no annotation on a sound', async () => {
        const canvas = { ...createFakeCanvas(), setActiveObject: vi.fn() }
        await mountWithSound([sound], { AnnotationCanvas: canvasStub(canvas) })
        clipboard.copyAnnotations({
          mainObject: { clone: async () => ({ left: 0, top: 0, set: vi.fn() }) },
          subObjects: []
        })
        press({ key: 'v', ctrlKey: true })
        await flushPromises()
        expect(canvas.add).not.toHaveBeenCalled()
      })
    })

    it('offers the comments toggle on a sound in full screen', async () => {
      await mountWithSound([sound], { PlayerAnnotationBar: false })
      // jsdom has no full screen
      Object.defineProperty(document, 'fullscreen', {
        configurable: true,
        value: true
      })
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await flushPromises()
      delete document.fullscreen
      const toggle = () =>
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(button => button.attributes('icon') === 'comment')
      expect(toggle()).toBeDefined()

      toggle().vm.$emit('click')
      await flushPromises()

      expect(toggle().attributes('active')).toBe('true')
    })
  })

  it.each(['glb', 'pdf', 'blend'])(
    'offers the comments toggle on a %s file',
    async extension => {
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: extension }],
        stubs: { PlayerAnnotationBar: false }
      })
      await flushPromises()
      const toggle = () =>
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(button => button.attributes('icon') === 'comment')
      expect(toggle()).toBeDefined()

      toggle().vm.$emit('click')
      await flushPromises()

      expect(toggle().attributes('active')).toBe('true')
    }
  )

  // A picture holds its slot of 50 frames on a timer, like the shared
  // playlist.
  describe('picture progress', () => {
    const picture = {
      id: 'shot-3',
      preview_file_id: 'preview-3',
      preview_file_extension: 'png'
    }
    const sound = {
      id: 'shot-4',
      preview_file_id: 'preview-4',
      preview_file_extension: 'mp3'
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    const mountOnPicture = async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({
        entities: [picture, sound],
        stubs: {
          SoundViewer: { ...withMethods(['pause', 'play']), name: 'SoundViewer' }
        }
      })
      await flushPromises()
      const entityBar = wrapper.findComponent({ ref: 'video-progress' })
      const updateProgressBar = vi.spyOn(entityBar.vm, 'updateProgressBar')
      return {
        click: frame => entityBar.vm.$emit('progress-changed', frame),
        play: () =>
          wrapper
            .findComponent({ name: 'PlayerPlaybackBar' })
            .vm.$emit('play-pause-clicked'),
        lastFrame: () => updateProgressBar.mock.lastCall[0]
      }
    }

    const soundShown = () =>
      wrapper.findComponent({ name: 'SoundViewer' }).exists()

    it('plays a picture on from the frame clicked', async () => {
      const { click, play, lastFrame } = await mountOnPicture()
      play()
      await vi.advanceTimersByTimeAsync(200)
      expect(lastFrame()).toBeLessThanOrEqual(6)

      click(30)
      await vi.advanceTimersByTimeAsync(200)
      expect(lastFrame()).toBeGreaterThanOrEqual(33)
      await vi.advanceTimersByTimeAsync(500)
      expect(soundShown()).toBe(false)
      await vi.advanceTimersByTimeAsync(300)
      expect(soundShown()).toBe(true)
    })

    it('resumes a picture from the frame clicked while paused', async () => {
      const { click, play, lastFrame } = await mountOnPicture()
      click(30)
      play()
      await vi.advanceTimersByTimeAsync(200)
      expect(lastFrame()).toBeGreaterThanOrEqual(33)
      expect(lastFrame()).toBeLessThanOrEqual(37)
    })

    it('restarts a picture paused on its last frame', async () => {
      const { click, play, lastFrame } = await mountOnPicture()
      click(49)
      play()
      await vi.advanceTimersByTimeAsync(200)
      expect(lastFrame()).toBeLessThanOrEqual(6)
      expect(soundShown()).toBe(false)
    })
  })

  // A 3D model loads on screen, or in the hidden viewer when the playlist
  // left it while it loaded.
  describe('3D model animation', () => {
    const model = {
      id: 'shot-5',
      preview_file_id: 'preview-5',
      preview_file_extension: 'glb'
    }
    const picture = {
      id: 'shot-3',
      preview_file_id: 'preview-3',
      preview_file_extension: 'png'
    }
    const sound = {
      id: 'shot-4',
      preview_file_id: 'preview-4',
      preview_file_extension: 'mp3'
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    const mountOnModel = async (entities = [model, picture, sound]) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({
        entities,
        stubs: {
          ObjectViewer: withMethods(['pause', 'play'], {
            getAnimations: () => ['walk', 'run']
          }),
          SoundViewer: { ...withMethods(['pause', 'play']), name: 'SoundViewer' }
        }
      })
      await flushPromises()
    }

    const clickButton = async title => {
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.attributes('title') === title)
        .vm.$emit('click')
      await flushPromises()
    }
    const goToPicture = () => clickButton('playlists.actions.next_shot')
    const goBackToModel = () => clickButton('playlists.actions.previous_shot')

    const playbackBar = () => wrapper.findComponent({ name: 'PlayerPlaybackBar' })
    const modelViewer = () => wrapper.findComponent({ ref: 'object-player' })
    const landModel = async () => {
      modelViewer().vm.$emit('model-loaded')
      await flushPromises()
    }
    const soundViewer = () => wrapper.findComponent({ name: 'SoundViewer' })
    const soundShown = () => soundViewer().exists()

    it('keeps a model loaded on screen still while paused', async () => {
      await mountOnModel()
      const play = vi.spyOn(modelViewer().vm, 'play')

      await landModel()

      expect(playbackBar().props('isPlaying')).toBe(false)
      expect(play).not.toHaveBeenCalled()
    })

    it('plays the animation of a model loaded while playing', async () => {
      await mountOnModel()
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      const play = vi.spyOn(modelViewer().vm, 'play')

      await landModel()

      expect(playbackBar().props('isPlaying')).toBe(true)
      expect(play).toHaveBeenCalledWith('walk')
    })

    it('plays the animation picked in the bar while paused', async () => {
      await mountOnModel()
      await landModel()
      expect(playbackBar().props('isPlaying')).toBe(false)
      const play = vi.spyOn(modelViewer().vm, 'play')

      playbackBar().vm.$emit('update:current3DAnimation', 'run')
      await flushPromises()

      expect(playbackBar().props('isPlaying')).toBe(true)
      expect(play).toHaveBeenCalledWith('run')
    })

    // Back on the model, no load comes: its animations are kept for then.
    it('stays paused when the model lands while a picture is shown', async () => {
      await mountOnModel()
      await goToPicture()
      const play = vi.spyOn(modelViewer().vm, 'play')

      await landModel()

      expect(playbackBar().props('isPlaying')).toBe(false)
      expect(play).not.toHaveBeenCalled()
      expect(playbackBar().props('available3DAnimations')).toEqual([
        { label: 'walk', value: 'walk' },
        { label: 'run', value: 'run' }
      ])
    })

    // Paused, the return fires no load: the animation waits for Play.
    it('stays paused back on a model that landed while hidden', async () => {
      await mountOnModel()
      await goToPicture()
      await landModel()
      const play = vi.spyOn(modelViewer().vm, 'play')

      await goBackToModel()

      expect(playbackBar().props('isPlaying')).toBe(false)
      expect(play).not.toHaveBeenCalled()
    })

    it('goes on playing the picture when the model lands', async () => {
      await mountOnModel()
      await goToPicture()
      playbackBar().vm.$emit('play-pause-clicked')
      await vi.advanceTimersByTimeAsync(200)

      await landModel()
      await vi.advanceTimersByTimeAsync(2000)

      expect(soundShown()).toBe(true)
    })

    it('plays the animation when the playlist comes back to the model', async () => {
      await mountOnModel()
      await goToPicture()
      playbackBar().vm.$emit('play-pause-clicked')
      await vi.advanceTimersByTimeAsync(200)
      await landModel()
      await vi.advanceTimersByTimeAsync(2000)
      const play = vi.spyOn(modelViewer().vm, 'play')

      soundViewer().vm.$emit('play-ended')
      await flushPromises()

      expect(playbackBar().props('isPlaying')).toBe(true)
      expect(play).toHaveBeenCalledWith('walk')
    })

    it('stays on a model moved to by hand while a picture plays', async () => {
      await mountOnModel()
      await goToPicture()
      playbackBar().vm.$emit('play-pause-clicked')
      await vi.advanceTimersByTimeAsync(200)

      await goBackToModel()
      await vi.advanceTimersByTimeAsync(2000)

      expect(wrapper.vm.playingEntityIndex).toBe(0)
    })

    it('stays paused when a pause follows the move to the model', async () => {
      await mountOnModel()
      await goToPicture()
      await landModel()
      playbackBar().vm.$emit('play-pause-clicked')
      await vi.advanceTimersByTimeAsync(200)
      const play = vi.spyOn(modelViewer().vm, 'play')

      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button =>
            button.attributes('title') === 'playlists.actions.previous_shot'
        )
        .vm.$emit('click')
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()

      expect(playbackBar().props('isPlaying')).toBe(false)
      expect(play).not.toHaveBeenCalled()
    })

    // A playlist of one entry comes back to it at the end of its picture.
    it('keeps a hidden model still when the playlist comes back to its entry', async () => {
      await mountOnModel([
        {
          ...model,
          preview_file_previews: [{ id: 'preview-6', extension: 'png' }]
        }
      ])
      await goToPicture()
      expect(wrapper.vm.currentPreviewIndex).toBe(1)
      await landModel()
      const play = vi.spyOn(modelViewer().vm, 'play')

      playbackBar().vm.$emit('play-pause-clicked')
      await vi.advanceTimersByTimeAsync(2500)

      expect(play).not.toHaveBeenCalled()
    })
  })

  // Like an entity without preview, it keeps its slot on the strip, 3 s
  // here, then the playlist moves on, repeat on or not.
  describe('movie that cannot be read', () => {
    const movie = {
      ...entity,
      preview_file_extension: 'mp4',
      preview_file_duration: 3
    }
    const sound = {
      id: 'shot-2',
      preview_file_id: 'preview-2',
      preview_file_extension: 'mp3'
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    const mountOnMovie = async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({
        entities: [movie, sound],
        stubs: {
          SoundViewer: { ...withMethods(['pause', 'play']), name: 'SoundViewer' }
        }
      })
      await flushPromises()
    }

    const playbackBar = () => wrapper.findComponent({ name: 'PlayerPlaybackBar' })
    const soundShown = () =>
      wrapper.findComponent({ name: 'SoundViewer' }).exists()

    const failMovie = async () => {
      wrapper.findComponent({ ref: 'raw-player' }).vm.$emit('play-failed')
      await flushPromises()
    }

    it('moves on from a movie that cannot be read', async () => {
      await mountOnMovie()
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      await failMovie()
      await vi.advanceTimersByTimeAsync(2900)
      expect(soundShown()).toBe(false)
      expect(playbackBar().props('isPlaying')).toBe(true)
      await vi.advanceTimersByTimeAsync(200)
      expect(soundShown()).toBe(true)
      expect(playbackBar().props('isPlaying')).toBe(true)
    })

    it('moves on from it with repeat on', async () => {
      await mountOnMovie()
      playbackBar().vm.$emit('repeat-clicked')
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      await failMovie()
      await vi.advanceTimersByTimeAsync(3100)
      expect(soundShown()).toBe(true)
    })

    // The viewer sends the frame it pauses on before the playlist knows it
    // is paused: a movie of no length must not end on it.
    it('stays on a movie of no length paused during its slot', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({
        entities: [{ ...movie, preview_file_duration: 0 }, sound],
        stubs: {
          SoundViewer: { ...withMethods(['pause', 'play']), name: 'SoundViewer' }
        }
      })
      await flushPromises()
      const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
      rawPlayer.pause = () => rawPlayer.$emit('frame-update', 0)
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      await failMovie()
      await vi.advanceTimersByTimeAsync(1000)

      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()

      expect(soundShown()).toBe(false)
      expect(playbackBar().props('isPlaying')).toBe(false)
    })
  })

  // The comparison viewer shows movies only: on a picture, a comparison
  // movie still playing went on decoding, hidden.
  it('stops the comparison movie on a move to a picture', async () => {
    wrapper = mountPlayer({
      entities: [
        { ...entity, preview_file_extension: 'mp4' },
        { id: 'shot-2', preview_file_id: 'preview-2', preview_file_extension: 'png' }
      ]
    })
    await flushPromises()
    const pause = vi.spyOn(
      wrapper.findComponent({ ref: 'raw-player-comparison' }).vm,
      'pause'
    )

    wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.attributes('title') === 'playlists.actions.next_shot')
      .vm.$emit('click')
    await flushPromises()

    expect(pause).toHaveBeenCalled()
  })

  // Once closed, the comparison viewer kept its movies: it went on
  // downloading them, and loaded others on an HD switch or in the next
  // playlist, hidden.
  it('gives the comparison viewer no movie while the comparison is closed', async () => {
    wrapper = mountPlayer({
      entities: [comparedEntity('shot-1'), comparedEntity('shot-2')],
      taskTypeMap: comparedTaskTypeMap
    })
    await flushPromises()
    const comparisonViewer = wrapper.findComponent({ ref: 'raw-player-comparison' })
    const comparisonBar = wrapper.findComponent({ name: 'PlayerComparisonBar' })

    comparisonBar.vm.$emit('compare-clicked')
    await flushPromises()
    expect(comparisonViewer.props('entities')).toHaveLength(2)

    comparisonBar.vm.$emit('compare-clicked')
    await flushPromises()
    expect(comparisonViewer.props('entities')).toEqual([])

    await wrapper.setProps({ entities: [comparedEntity('shot-3')] })
    await flushPromises()
    expect(comparisonViewer.props('entities')).toEqual([])
  })

  // Firefox paints no frame for a second seek right after a first one: the
  // comparison movie, paused on its own frame then sent to the frame of the
  // main one, stayed a frame or two ahead.
  it('pauses the comparison movie on the frame of the main one', async () => {
    wrapper = mountPlayer({
      entities: [comparedEntity('shot-1')],
      taskTypeMap: comparedTaskTypeMap
    })
    await flushPromises()
    wrapper
      .findComponent({ name: 'PlayerComparisonBar' })
      .vm.$emit('compare-clicked')
    await flushPromises()
    const playPause = () =>
      window.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'Space', key: ' ' })
      )
    const main = wrapper.findComponent({ ref: 'raw-player' }).vm
    main.isPlaying = true
    playPause()
    await flushPromises()
    const comparison = wrapper.findComponent({ ref: 'raw-player-comparison' }).vm
    main.getCurrentFrame = () => 627
    comparison.pause = vi.fn()
    comparison.setCurrentTimeRaw = vi.fn()

    playPause()
    await flushPromises()

    expect(comparison.pause).toHaveBeenCalledWith(627)
    expect(comparison.setCurrentTimeRaw).not.toHaveBeenCalled()
  })

  // Zou leaves the annotations out of the revisions of a playlist: the
  // player fetched those of the playing revision only, so the compared one
  // showed none.
  describe('annotations of the compared revision', () => {
    const annotation = { time: 0, drawing: { objects: [] } }
    // The progress bar marks each annotation of the compared revision.
    const VideoProgressWithMarks = {
      ...withMethods(['updateProgressBar']),
      name: 'VideoProgress',
      props: {
        comparisonAnnotations: { type: Array, default: () => [] },
        handleIn: Number,
        handleOut: Number,
        readOnly: Boolean
      }
    }
    // The canvas over the compared movie, the others fake.
    const comparisonCanvasStub = canvas => ({
      name: 'AnnotationCanvas',
      template: '<div ref="overlay"><canvas /></div>',
      setup: (_, { attrs }) => ({
        canvas: markRaw(
          attrs['canvas-id'] === 'playlist-annotation-canvas-comparison'
            ? canvas
            : createFakeCanvas()
        ),
        overlay: ref(null)
      })
    })
    const openComparison = async (
      entities,
      loadAnnotations,
      canvas = createFakeCanvas(),
      options = {}
    ) => {
      wrapper = mountPlayer({
        ...options,
        entities,
        taskTypeMap: comparedTaskTypeMap,
        stubs: {
          AnnotationCanvas: comparisonCanvasStub(canvas),
          VideoProgress: VideoProgressWithMarks
        }
      })
      await flushPromises()
      wrapper.vm.$store.dispatch.mockImplementation((type, previewFileId) =>
        Promise.resolve(
          type === 'loadPreviewFileAnnotations'
            ? loadAnnotations(previewFileId)
            : undefined
        )
      )
      wrapper
        .findComponent({ name: 'PlayerComparisonBar' })
        .vm.$emit('compare-clicked')
      await flushPromises()
    }
    const loads = () =>
      wrapper.vm.$store.dispatch.mock.calls
        .filter(([type]) => type === 'loadPreviewFileAnnotations')
        .map(([, previewFileId]) => previewFileId)
    const marks = () =>
      wrapper
        .findComponent({ name: 'VideoProgress' })
        .props('comparisonAnnotations')
    const toggleComparison = () =>
      wrapper
        .findComponent({ name: 'PlayerComparisonBar' })
        .vm.$emit('compare-clicked')
    const playbackBar = () => wrapper.findComponent({ name: 'PlayerPlaybackBar' })
    // They come after the comparison opened, as from a server.
    const openWithLateAnswer = async canvas => {
      let answerLayout
      await openComparison(
        [comparedEntity('shot-1')],
        previewFileId =>
          previewFileId === 'shot-1-layout'
            ? new Promise(resolve => {
                answerLayout = resolve
              })
            : [],
        canvas
      )
      return answerLayout
    }

    it('fetches them when the revision comes without', async () => {
      await openComparison([comparedEntity('shot-1')], previewFileId =>
        previewFileId === 'shot-1-layout' ? [annotation] : []
      )

      expect(loads()).toContain('shot-1-layout')
      expect(marks()).toEqual([annotation])
    })

    // A timecode wipes the drawings of the frame left, and the compared one of
    // the frame to come came back only with a drawing of the main movie.
    // A timecode "(0)" points one frame before the first.
    it.each([
      ['in the movie', 30, 'layout-30'],
      ['before the start', -1, 'layout-start']
    ])('draws the one of the frame a timecode goes to, %s', async (_, frame, shown) => {
      const canvas = createFakeCanvas()
      await openComparison(
        [{ ...comparedEntity('shot-1'), preview_file_task_id: 'task-1' }],
        previewFileId =>
          previewFileId === 'shot-1-layout'
            ? [drawing(0, 'layout-start'), drawing(1.2, 'layout-30')]
            : [],
        canvas,
        { taskMap: new Map([['task-1', { id: 'task-1', task_type_id: 'tt-anim' }]]) }
      )
      expect(shownIds(canvas)).toEqual(['layout-start'])
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

      try {
        wrapper
          .findComponent({ ref: 'task-info' })
          .vm.$emit('time-code-clicked', { versionRevision: '1', frame })
        vi.advanceTimersByTime(100)
        await flushPromises()
      } finally {
        vi.useRealTimers()
      }

      expect(shownIds(canvas)).toEqual([shown])
    })

    // Drawn then, it would stay over the frames that follow.
    it('draws nothing over the playing compared movie on a resize', async () => {
      const canvas = createFakeCanvas()
      await openComparison(
        [comparedEntity('shot-1')],
        previewFileId =>
          previewFileId === 'shot-1-layout' ? [drawing(0, 'layout-start')] : [],
        canvas
      )
      expect(shownIds(canvas)).toEqual(['layout-start'])
      wrapper.findComponent({ ref: 'raw-player' }).vm.isPlaying = true
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      expect(playbackBar().props('isPlaying')).toBe(true)
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })

      try {
        // Past the throttle of the resizes the player went through.
        vi.setSystemTime(Date.now() + 1000)
        window.dispatchEvent(new Event('resize'))
        vi.advanceTimersByTime(200)
        await flushPromises()
      } finally {
        vi.useRealTimers()
      }

      expect(shownIds(canvas)).toEqual([])
    })

    it('draws them over the compared movie once they come', async () => {
      const canvas = createFakeCanvas()
      const answerLayout = await openWithLateAnswer(canvas)
      expect(shownIds(canvas)).toEqual([])

      answerLayout([drawing(0, 'layout-stroke')])
      await flushPromises()

      expect(shownIds(canvas)).toEqual(['layout-stroke'])
    })

    // Drawn on a playing movie, it would stay over the frames that follow.
    it('draws nothing over the playing compared movie', async () => {
      const canvas = createFakeCanvas()
      const answerLayout = await openWithLateAnswer(canvas)
      wrapper.findComponent({ ref: 'raw-player' }).vm.isPlaying = true
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()
      expect(playbackBar().props('isPlaying')).toBe(true)

      answerLayout([drawing(0, 'layout-stroke')])
      await flushPromises()

      expect(marks()).toEqual([drawing(0, 'layout-stroke')])
      expect(shownIds(canvas)).toEqual([])
    })

    // A refused or lost load leaves nothing kept: the next comparison asks
    // again.
    it('fetches them again after a failed load', async () => {
      const failure = new Error('Forbidden')
      markRequestFailure(failure)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      let layoutLoads = 0
      await openComparison([comparedEntity('shot-1')], previewFileId => {
        if (previewFileId !== 'shot-1-layout') return []
        layoutLoads++
        return layoutLoads === 1 ? Promise.reject(failure) : [annotation]
      })
      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(marks()).toEqual([])

      toggleComparison()
      await flushPromises()
      toggleComparison()
      await flushPromises()
      consoleError.mockRestore()

      expect(layoutLoads).toBe(2)
      expect(marks()).toEqual([annotation])
    })

    it('fetches those of the next entity compared', async () => {
      await openComparison(
        [comparedEntity('shot-1'), comparedEntity('shot-2')],
        previewFileId => [{ ...annotation, previewFileId }]
      )

      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button =>
            button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()

      expect(loads()).toEqual(
        expect.arrayContaining(['shot-1-layout', 'shot-2-layout'])
      )
      expect(marks()).toEqual([
        { ...annotation, previewFileId: 'shot-2-layout' }
      ])
    })

    it('reads them from a revision that holds them', async () => {
      const entity = comparedEntity('shot-1')
      entity.preview_files['tt-layout'][0].annotations = [annotation]
      await openComparison([entity], () => [])

      expect(loads()).not.toContain('shot-1-layout')
      expect(marks()).toEqual([annotation])
    })
  })

  describe('comparison movie of a picture', () => {
    const openComparison = async entities => {
      wrapper = mountPlayer({ entities, taskTypeMap: comparedTaskTypeMap })
      await flushPromises()
      wrapper
        .findComponent({ name: 'PlayerComparisonBar' })
        .vm.$emit('compare-clicked')
      await flushPromises()
      return wrapper.find({ ref: 'picture-video-player-comparison' })
    }

    it('plays in its video next to a picture', async () => {
      const video = await openComparison([comparedEntity('shot-1', 'png')])

      expect(video.attributes('src')).toBe(
        '/api/movies/originals/preview-files/shot-1-layout.mp4'
      )
    })

    // Next to a movie, the comparison viewer plays the compared movie: this
    // video also loaded its original, hidden, on every entity.
    it('is not loaded next to a movie', async () => {
      const video = await openComparison([comparedEntity('shot-1')])

      expect(video.exists()).toBe(false)
    })

    // The comparison stays open on a file no viewer shows, and so does
    // nothing of it.
    it('is not loaded next to a file', async () => {
      await openComparison([
        comparedEntity('shot-1'),
        comparedEntity('shot-2', 'blend')
      ])

      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.attributes('title') === 'playlists.actions.next_shot')
        .vm.$emit('click')
      await flushPromises()

      expect(
        wrapper.find({ ref: 'picture-video-player-comparison' }).exists()
      ).toBe(false)
    })
  })

  describe('movie warm-up', () => {
    const movie = id => ({
      id,
      preview_file_id: `${id}-movie`,
      preview_file_extension: 'mp4'
    })
    const original = id =>
      `/api/movies/originals/preview-files/${id}-movie.mp4`
    const stubFetch = () =>
      vi.spyOn(globalThis, 'fetch').mockResolvedValue({
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(0))
      })
    const warmedUrls = fetch => fetch.mock.calls.map(([url]) => url)
    const goToNextShot = async () => {
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()
    }
    // A task type change rebuilds the list through an empty one: the player
    // goes back to the entity it showed.
    const rebuildList = async () => {
      const entities = wrapper.props('entities')
      await wrapper.setProps({ entities: [] })
      await wrapper.setProps({
        entities: entities.map(entity => ({ ...entity }))
      })
      await flushPromises()
    }

    // The originals an HD switch plays were never asked for: the server had
    // to fetch them from its storage while the playback waited.
    it('warms the originals from the entity on screen on an HD switch', async () => {
      const fetch = stubFetch()
      wrapper = mountPlayer({
        entities: [movie('shot-1'), movie('shot-2'), movie('shot-3')]
      })
      await flushPromises()
      await goToNextShot()
      fetch.mockClear()

      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('update:isHd', true)
      await flushPromises()

      expect(warmedUrls(fetch)).toEqual([
        original('shot-2'),
        original('shot-3'),
        original('shot-1')
      ])
    })

    it('warms each movie once in a playlist opening in HD', async () => {
      const fetch = stubFetch()
      wrapper = mountPlayer({
        entities: [movie('shot-1'), movie('shot-2'), movie('shot-3')],
        organisation: { hd_by_default: true }
      })
      await flushPromises()

      expect(warmedUrls(fetch)).toEqual([
        original('shot-1'),
        original('shot-2'),
        original('shot-3')
      ])
    })

    it('warms the originals from the entity on screen once the list is rebuilt', async () => {
      const fetch = stubFetch()
      wrapper = mountPlayer({
        entities: [movie('shot-1'), movie('shot-2'), movie('shot-3')],
        organisation: { hd_by_default: true }
      })
      await flushPromises()
      await goToNextShot()
      fetch.mockClear()

      await rebuildList()

      expect(warmedUrls(fetch)).toEqual([
        original('shot-2'),
        original('shot-3'),
        original('shot-1')
      ])
    })

    // The waveform reads the low def movies, which an HD playback leaves
    // in the storage: the server fetched each one before sending a byte.
    describe('for the waveform', () => {
      const lowDef = id => `/api/movies/low/preview-files/${id}-movie.mp4`
      const entities = [movie('shot-1'), movie('shot-2'), movie('shot-3')]
      const toggleWaveform = async isDisplayed => {
        wrapper
          .findComponent({ name: 'PlayerPlaybackBar' })
          .vm.$emit('update:isWaveformDisplayed', isDisplayed)
        await flushPromises()
      }
      const showWaveform = () => toggleWaveform(true)
      // Requests that never end keep the warm-up waiting on them.
      const hangFetch = () =>
        vi.spyOn(globalThis, 'fetch').mockReturnValue(new Promise(() => {}))
      const mountInHd = async () => {
        wrapper = mountPlayer({
          entities,
          organisation: { hd_by_default: true }
        })
        await flushPromises()
      }

      // From the next clip on: the waveform of the clip on screen reads its
      // whole movie right away.
      it('warms the next low def movies once the waveform shows in HD', async () => {
        const fetch = stubFetch()
        await mountInHd()
        fetch.mockClear()

        await showWaveform()

        expect(warmedUrls(fetch)).toEqual([lowDef('shot-2'), lowDef('shot-3')])
      })

      it('warms the next low def movies once the list is rebuilt', async () => {
        const fetch = stubFetch()
        await mountInHd()
        await showWaveform()
        await goToNextShot()
        fetch.mockClear()

        await rebuildList()

        expect(
          warmedUrls(fetch).filter(url => url.includes('/movies/low/'))
        ).toEqual([lowDef('shot-3'), lowDef('shot-1')])
      })

      it('stops warming them once the waveform hides', async () => {
        const fetch = hangFetch()
        await mountInHd()
        fetch.mockClear()
        await showWaveform()

        await toggleWaveform(false)

        expect(
          fetch.mock.calls.map(([, { signal }]) => signal.aborted)
        ).toEqual([true, true])
      })

      it('stops warming them on a switch back to LD', async () => {
        const fetch = hangFetch()
        await mountInHd()
        fetch.mockClear()
        await showWaveform()
        const waveformCalls = [...fetch.mock.calls]

        wrapper
          .findComponent({ name: 'PlayerPlaybackBar' })
          .vm.$emit('update:isHd', false)
        await flushPromises()

        expect(
          waveformCalls.map(([url, { signal }]) => [url, signal.aborted])
        ).toEqual([
          [lowDef('shot-2'), true],
          [lowDef('shot-3'), true]
        ])
      })

      it('warms them on an HD switch under the waveform', async () => {
        const fetch = stubFetch()
        wrapper = mountPlayer({ entities })
        await flushPromises()
        await showWaveform()
        fetch.mockClear()

        wrapper
          .findComponent({ name: 'PlayerPlaybackBar' })
          .vm.$emit('update:isHd', true)
        await flushPromises()

        expect(
          warmedUrls(fetch).filter(url => url.includes('/movies/low/'))
        ).toEqual([lowDef('shot-2'), lowDef('shot-3')])
      })

      // The low def playback warmed them already.
      it('warms nothing more in LD', async () => {
        const fetch = stubFetch()
        wrapper = mountPlayer({ entities })
        await flushPromises()
        fetch.mockClear()

        await showWaveform()

        expect(warmedUrls(fetch)).toEqual([])
      })

      it('stops warming them once the player closes', async () => {
        const fetch = stubFetch()
        await mountInHd()
        fetch.mockClear()
        await showWaveform()

        wrapper.unmount()
        wrapper = null

        expect(
          fetch.mock.calls.map(([, { signal }]) => signal.aborted)
        ).toEqual([true, true])
      })
    })
  })

  // The player lays itself out, or turns the pencil back on, a little after
  // what asked for it: once closed, it has nothing left to work on.
  describe('timers of a closed player', () => {
    const picture = {
      id: 'shot-2',
      preview_file_id: 'preview-2',
      preview_file_extension: 'png'
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    const mountWithFakeTimers = async (entities, stubs) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      wrapper = mountPlayer({ entities, stubs })
      await flushPromises()
      return vi.getTimerCount()
    }

    const findButton = title =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.attributes('title') === title)

    // Checks that a timer was set, then that the closing cleared it.
    const expectClearedOnClose = pending => {
      expect(vi.getTimerCount()).toBeGreaterThan(pending)
      wrapper.unmount()
      wrapper = null
      expect(vi.getTimerCount()).toBe(0)
    }

    it('clears the layout after a window resize', async () => {
      const pending = await mountWithFakeTimers()
      window.dispatchEvent(new Event('resize'))
      expectClearedOnClose(pending)
    })

    it('clears the layout after a full screen change', async () => {
      const pending = await mountWithFakeTimers([picture])
      // jsdom has no full screen
      Object.defineProperty(document, 'fullscreen', {
        configurable: true,
        value: true
      })
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await flushPromises()
      delete document.fullscreen
      expectClearedOnClose(pending)
    })

    // One layout per change: the picture was laid out twice.
    it('lays a picture out once after a full screen change', async () => {
      await mountWithFakeTimers([picture])
      const onResize = vi.fn()
      window.addEventListener('resize', onResize)
      Object.defineProperty(document, 'fullscreen', {
        configurable: true,
        value: true
      })
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await flushPromises()
      delete document.fullscreen
      vi.advanceTimersByTime(300)
      window.removeEventListener('resize', onResize)
      expect(onResize).toHaveBeenCalledTimes(1)
    })

    it('clears the layout after the shot list toggle', async () => {
      const pending = await mountWithFakeTimers()
      findButton('playlists.actions.entity_list').vm.$emit('click')
      await flushPromises()
      expectClearedOnClose(pending)
    })

    // Enough of a fabric canvas for the pencil: the annotation composable
    // wires its handlers with on() and off().
    const AnnotationCanvas = {
      name: 'AnnotationCanvas',
      template: '<div />',
      setup: () => ({
        canvas: markRaw({
          contextContainer: {},
          freeDrawingBrush: { pressureManager: {} },
          add: () => {},
          clear: () => {},
          discardActiveObject: () => {},
          getActiveObject: () => null,
          getObjects: () => [],
          off: () => {},
          on: () => {},
          remove: () => {},
          renderAll: () => {},
          requestRenderAll: () => {}
        }),
        overlay: ref(null)
      })
    }

    it('clears the pencil restore after a move to a picture', async () => {
      await mountWithFakeTimers(
        [picture, { ...picture, id: 'shot-3', preview_file_id: 'preview-3' }],
        { AnnotationCanvas }
      )
      wrapper
        .findComponent({ name: 'PlayerAnnotationBar' })
        .vm.$emit('pencil-annotate-clicked')
      await flushPromises()
      const pending = vi.getTimerCount()
      findButton('playlists.actions.next_shot').vm.$emit('click')
      await flushPromises()
      expectClearedOnClose(pending)
    })

    it('clears the frame jump of a clicked timecode', async () => {
      const shot = {
        ...entity,
        preview_file_task_id: 'task-1',
        preview_files: {
          'task-type-1': [{ id: 'preview-1', revision: 2, extension: 'mp4' }]
        }
      }
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      wrapper = mountPlayer({
        entities: [shot],
        taskMap: new Map([['task-1', { id: 'task-1', task_type_id: 'task-type-1' }]]),
        stubs: {
          TaskInfo: { name: 'TaskInfo', ...withMethods(['focusCommentTextarea']) }
        }
      })
      await flushPromises()
      const pending = vi.getTimerCount()

      wrapper
        .findComponent({ name: 'TaskInfo' })
        .vm.$emit('time-code-clicked', { versionRevision: '2', frame: 12 })
      await flushPromises()

      expectClearedOnClose(pending)
    })
  })

  // The built movie keeps loading once the player is closed, and its end can
  // be queued right before the close.
  it('ignores the end of the built movie once closed', async () => {
    // jsdom plays no media
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    wrapper = mountPlayer()
    await flushPromises()
    wrapper.vm.isFullMode = true
    await flushPromises()
    const builtMovie = wrapper.find('video').element
    const errors = []
    const onError = event => {
      errors.push(event.error)
      event.preventDefault()
    }
    window.addEventListener('error', onError)
    wrapper.unmount()
    wrapper = null

    builtMovie.dispatchEvent(new Event('ended'))
    window.removeEventListener('error', onError)

    expect(errors).toEqual([])
  })

  // The mount hook adds its window and document listeners a tick later:
  // a player closed within that tick kept them, its Shift+Tab one included.
  it('adds no page listener once closed in the tick it opened', async () => {
    wrapper = mountPlayer()
    const onWindow = vi.spyOn(window, 'addEventListener')
    const onDocument = vi.spyOn(document, 'addEventListener')
    wrapper.unmount()
    wrapper = null

    await flushPromises()

    expect(onWindow).not.toHaveBeenCalled()
    expect(onDocument).not.toHaveBeenCalled()
  })

  // As the task panel does: a next visit comes back muted, and the volume
  // kept is not the 0 the mute set.
  describe('mute', () => {
    const movie = { ...entity, preview_file_extension: 'mp4' }
    const playbackBar = () =>
      wrapper.findComponent({ name: 'PlayerPlaybackBar' })

    it('keeps the mute for the next visit', async () => {
      wrapper = mountPlayer({ entities: [movie] })
      await flushPromises()

      playbackBar().vm.$emit('update:isMuted', true)
      await flushPromises()

      expect(localStorage.getItem('player:muted')).toBe('true')
    })

    it('comes back muted from the previous visit', async () => {
      localStorage.setItem('player:muted', 'true')
      localStorage.setItem('player:volume', '0')
      wrapper = mountPlayer({ entities: [movie] })
      await flushPromises()

      expect(playbackBar().props('isMuted')).toBe(true)
      expect(playbackBar().props('volume')).toBe(50)
    })

    // ButtonSound gives back 50 on an unmute, the volume the page already
    // has after a muted visit: no volume change follows.
    it('keeps the volume of an unmute for the next visit', async () => {
      localStorage.setItem('player:muted', 'true')
      localStorage.setItem('player:volume', '0')
      wrapper = mountPlayer({ entities: [movie] })
      await flushPromises()

      playbackBar().vm.$emit('update:isMuted', false)
      await flushPromises()

      expect(localStorage.getItem('player:muted')).toBe('false')
      expect(localStorage.getItem('player:volume')).toBe('50')
    })

    // The task panel shares both keys: a mute stored by another player must
    // not outlive a volume set here.
    it('stores the mute with the volume', async () => {
      wrapper = mountPlayer({ entities: [movie] })
      await flushPromises()
      localStorage.setItem('player:muted', 'true')

      playbackBar().vm.$emit('update:volume', 70)
      await flushPromises()

      expect(localStorage.getItem('player:volume')).toBe('70')
      expect(localStorage.getItem('player:muted')).toBe('false')
    })

    // Unmuted, a stored 0 can only be what an unmute left before it stored
    // its volume.
    it('reads an unmuted volume of 0 as the default', async () => {
      localStorage.setItem('player:muted', 'false')
      localStorage.setItem('player:volume', '0')
      wrapper = mountPlayer({ entities: [movie] })
      await flushPromises()

      expect(playbackBar().props('isMuted')).toBe(false)
      expect(playbackBar().props('volume')).toBe(50)
    })
  })

  // A temporary playlist the server could not generate.
  describe('loading error', () => {
    const loadingBlock = () => wrapper.find('.loading-wrapper')

    it('shows the error where the spinner was', async () => {
      wrapper = mountPlayer({
        entities: [],
        props: { loadingError: 'Could not generate.', tempMode: true }
      })
      await flushPromises()

      expect(loadingBlock().find('.error').text()).toBe('Could not generate.')
      expect(loadingBlock().findComponent({ name: 'Spinner' }).exists()).toBe(
        false
      )
      // The empty file block took half the row and pushed the text aside.
      expect(wrapper.find('.preview-standard-file').isVisible()).toBe(false)
    })

    it('shows the spinner alone while loading', async () => {
      wrapper = mountPlayer({
        entities: [],
        props: {
          isLoading: true,
          loadingError: 'Could not generate.',
          tempMode: true
        }
      })
      await flushPromises()

      expect(loadingBlock().findComponent({ name: 'Spinner' }).exists()).toBe(
        true
      )
      expect(loadingBlock().find('.error').exists()).toBe(false)
    })
  })

  // The save creates a playlist of the entities shown: an empty one while
  // they load or when they could not be loaded.
  describe('save button of a temporary playlist', () => {
    const saveButton = () =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.props('icon') === 'save')

    it.each([
      ['while the entities load', { isLoading: true }],
      ['when they could not be loaded', { loadingError: 'Could not generate.' }]
    ])('is off %s', async (_, props) => {
      wrapper = mountPlayer({
        entities: [],
        props: { tempMode: true, ...props }
      })
      await flushPromises()

      expect(saveButton().props('disabled')).toBe(true)
    })

    it('is on once the entities are loaded', async () => {
      wrapper = mountPlayer({ props: { tempMode: true } })
      await flushPromises()

      expect(saveButton().props('disabled')).toBe(false)
    })
  })

  // A plain link navigates the tab: the browser fires beforeunload, which
  // closes the socket in Firefox and asks about unsaved annotations.
  describe('downloads', () => {
    it.each([
      ['the current file', '/api/pictures/originals/preview-files/preview-1/download'],
      ['the playlist CSV', '/api/export/csv/playlists/playlist-1'],
      ['a built movie', '/api/data/playlists/playlist-1/jobs/job-1/build/mp4']
    ])('downloads %s without leaving the page', async (_, href) => {
      wrapper = mountPlayer()
      await flushPromises()
      expect(wrapper.get(`a[href="${href}"]`).attributes('download')).toBe('')
    })

    // Zou builds the zip while it answers: a new tab shows the wait and
    // keeps the player tab out of the navigation.
    it('opens the playlist zip in a new tab', async () => {
      wrapper = mountPlayer()
      await flushPromises()
      const zip = wrapper.get(
        'a[href="/api/data/playlists/playlist-1/download/zip"]'
      )
      expect(zip.attributes('target')).toBe('_blank')
      expect(zip.attributes('rel')).toBe('noopener noreferrer')
      expect(zip.attributes('download')).toBeUndefined()
    })
  })

  describe('header buttons', () => {
    const clientPlaylist = { ...playlist, for_client: true }

    // undefined when absent, else whether it is disabled.
    const isDisabled = isTarget =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button =>
            button.element.closest('.playlist-header') && isTarget(button)
        )
        ?.props('disabled')

    const readHeaderButtons = () => ({
      notify: isDisabled(button => button.props('icon') === 'bell'),
      share: isDisabled(button => button.props('icon') === 'link'),
      add: isDisabled(button => button.props('icon') === 'plus'),
      edit: isDisabled(button => button.classes('edit-button')),
      delete: isDisabled(button => button.classes('delete-button'))
    })

    const isAddPressed = () =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button =>
            button.element.closest('.playlist-header') &&
            button.props('icon') === 'plus'
        )
        .props('active')

    // A phone reads a playlist: the header keeps one line, with the way
    // back the page hands over, and none of the manager actions.
    it('leads with the slot of the page and marks what a phone hides', async () => {
      wrapper = mountPlayer({
        playlistProp: clientPlaylist,
        slots: { 'header-start': '<a class="way-back">back</a>' }
      })
      await flushPromises()
      const header = wrapper.get('.playlist-header')

      expect(header.element.firstElementChild.classList).toContain('way-back')
      const buttons = wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .filter(button => button.element.closest('.playlist-header'))
      const hidden = buttons
        .filter(button => button.classes('is-hidden-mobile'))
        .map(button => button.props('icon'))
      expect(hidden).toEqual(['bell', 'link', 'plus', 'edit', 'trash'])
      expect(
        buttons
          .filter(button => !button.classes('is-hidden-mobile'))
          .map(button => button.props('icon'))
      ).toEqual(['back', 'forward'])
    })

    it('enables them once the playlist is loaded', async () => {
      wrapper = mountPlayer({ playlistProp: clientPlaylist })
      await flushPromises()
      expect(readHeaderButtons()).toEqual({
        notify: false,
        share: false,
        add: false,
        edit: false,
        delete: false
      })
    })

    // During the load, the page still passes the playlist shown before, or
    // an empty one: the trash sent DELETE /api/data/playlists/undefined.
    it('disables them while a playlist loads', async () => {
      wrapper = mountPlayer({
        playlistProp: clientPlaylist,
        props: { isLoading: true }
      })
      await flushPromises()
      expect(readHeaderButtons()).toEqual({
        notify: true,
        share: true,
        add: true,
        edit: true,
        delete: true
      })
    })

    // The empty playlist of the Sentry event. The page opens the addition
    // panel for a playlist without entries: the add button must not look
    // pressed.
    it('disables them over the empty playlist of a load', async () => {
      wrapper = mountPlayer({
        playlistProp: { name: '' },
        entities: [],
        props: { isAddingEntity: true, isLoading: true }
      })
      await flushPromises()
      expect(readHeaderButtons()).toEqual({
        notify: undefined,
        share: true,
        add: true,
        edit: true,
        delete: true
      })
      expect(isAddPressed()).toBe(false)
    })

    it('shows the add button pressed while its panel is open', async () => {
      wrapper = mountPlayer({ props: { isAddingEntity: true } })
      await flushPromises()
      expect(isAddPressed()).toBe(true)
    })

    // The media would take the room of the panel, then give it back.
    it('leaves its room to the addition panel during a bulk addition', async () => {
      wrapper = mountPlayer({
        props: { isAddingEntity: true, isAddingInBulk: true, isLoading: true }
      })
      await flushPromises()
      expect(wrapper.classes()).not.toContain('full-height')
      expect(isAddPressed()).toBe(true)
      const [entry] = wrapper.findAllComponents({ name: 'PlaylistedEntity' })
      entry.vm.$emit('remove-entity', { entity: entry.props('entity') })
      expect(wrapper.emitted('remove-entity')).toBeUndefined()

      await wrapper.setProps({ isAddingInBulk: false })
      expect(wrapper.classes()).toContain('full-height')
    })
  })

  describe('footer actions', () => {
    const mountFooter = (props = {}) =>
      mountPlayer({ props, stubs: { PlayerPlaybackBar: PlaybackBarWithSlot } })

    // A new tab that cannot reach the page it comes from.
    it('opens the original file of an entity with several files in a new tab', async () => {
      wrapper = mountPlayer({
        entities: [
          {
            ...entity,
            preview_file_extension: 'png',
            preview_file_previews: [{ id: 'preview-1b', extension: 'png' }]
          }
        ],
        stubs: { PlayerPlaybackBar: PlaybackBarWithSlot }
      })
      await flushPromises()
      const link = wrapper.find(
        'a[title="playlists.actions.see_original_file"]'
      )
      expect(link.attributes('target')).toBe('_blank')
      expect(link.attributes('rel')).toBe('noopener noreferrer')
    })

    it('translates the message of a revision that cannot be compared', () => {
      wrapper = mountPlayer()
      expect(wrapper.find('span.picture-preview').text()).toBe(
        'playlists.not_a_picture'
      )
    })

    const footerButton = title =>
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(button => button.attributes('title') === title)
    const readFooterActions = () => ({
      taskType: footerButton('playlists.actions.change_task_type')?.props(
        'disabled'
      ),
      downloadMenu: footerButton('playlists.actions.download')?.props(
        'disabled'
      ),
      builds: wrapper
        .findAll('.mp4-button')
        .map(build => build.classes('disabled'))
    })
    const builds = () =>
      wrapper.vm.$store.dispatch.mock.calls.filter(
        ([action]) => action === 'runPlaylistBuild'
      )

    it('enables the task type change, the download menu and the builds once loaded', async () => {
      wrapper = mountFooter()
      await flushPromises()
      expect(readFooterActions()).toEqual({
        taskType: false,
        downloadMenu: false,
        builds: [false]
      })
      await wrapper.get('.mp4-button').trigger('click')
      expect(builds()).toEqual([['runPlaylistBuild', playlist]])
    })

    // During the load, the footer still belongs to the playlist shown before.
    it('disables them while a playlist loads', async () => {
      wrapper = mountFooter({ isLoading: true })
      await flushPromises()
      expect(readFooterActions()).toEqual({
        taskType: true,
        downloadMenu: true,
        builds: [true]
      })
      await wrapper.get('.mp4-button').trigger('click')
      expect(builds()).toEqual([])
    })

    // The menu only closes through its button, disabled during the load.
    it('closes the download menu when a load starts', async () => {
      wrapper = mountFooter()
      await flushPromises()
      const isMenuOpen = () => !wrapper.get('.build-options').classes('hidden')
      footerButton('playlists.actions.download').vm.$emit('click')
      await flushPromises()
      expect(isMenuOpen()).toBe(true)

      await wrapper.setProps({ isLoading: true })

      expect(isMenuOpen()).toBe(false)
    })
  })

  // Full screen with the comparison open overflows a 1440 px screen.
  describe('room in the footer', () => {
    let observed = []
    let resize = null

    beforeEach(() => {
      observed = []
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback) {
            resize = callback
          }

          observe(target) {
            observed.push(target)
          }

          disconnect() {}
        }
      )
      vi.stubGlobal('requestAnimationFrame', callback => callback())
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      delete document.fullscreen
      resetFullScreen()
    })

    // jsdom lays nothing out.
    const setContentWidth = (footer, content) => {
      Object.defineProperty(footer, 'clientWidth', { value: 1440 })
      Object.defineProperty(footer, 'scrollWidth', {
        get: () => content.width
      })
    }

    it('marks the footer as lacking room while its content overflows', async () => {
      wrapper = mountPlayer()
      await flushPromises()
      const footer = wrapper.get('.playlist-footer').element
      expect(observed).toEqual([footer, ...footer.children])

      setContentWidth(footer, { width: 1548 })
      resize([])

      expect(footer.classList).toContain('lacks-room')
    })

    // Full screen adds or removes the duration, hidden in a crowded footer,
    // and for an artist nothing else: the footer and its filler keep their
    // size.
    it('checks the room again when the full screen changes', async () => {
      wrapper = mountPlayer()
      await flushPromises()
      const footer = wrapper.get('.playlist-footer').element
      const content = { width: 1548 }
      setContentWidth(footer, content)
      resize([])
      expect(footer.classList).toContain('lacks-room')

      content.width = 1440
      Object.defineProperty(document, 'fullscreen', {
        configurable: true,
        value: true
      })
      setFullScreenElement(wrapper.element)
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await flushPromises()

      expect(footer.classList).not.toContain('lacks-room')
    })

    // The parts of the position, each with whether a crowded footer hides it.
    const positionParts = async extension => {
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: extension }],
        props: { tempMode: true }
      })
      await flushPromises()
      return wrapper
        .findAll('.comparison-buttons .time-indicator')
        .map(part => [part.text(), part.classes('narrow-hidden')])
    }

    // Next to a time, the arrows are enough.
    it.each([
      ['a movie', 'mp4'],
      ['a sound', 'mp3']
    ])(
      'lets a crowded footer hide the position next to the time of %s (%s)',
      async (_, extension) => {
        expect(await positionParts(extension)).toEqual([
          ['1', true],
          ['/', true],
          ['1', true]
        ])
      }
    )

    it.each([
      ['a picture', 'png'],
      ['a 3D model', 'glb'],
      ['a file no viewer plays', 'blend']
    ])(
      'keeps the position of %s (%s), which has no time',
      async (_, extension) => {
        expect(await positionParts(extension)).toEqual([
          ['1', false],
          ['/', false],
          ['1', false]
        ])
      }
    )

    // A hidden position that loses a digit, 10 / 12 to 9 / 12, may fit
    // again: neither the footer nor its filler resizes.
    it('checks the room again when the position changes', async () => {
      const shots = ['shot-1', 'shot-2', 'shot-3'].map(id => ({ ...entity, id }))
      wrapper = mountPlayer({
        entities: shots.slice(0, 2),
        props: { tempMode: true }
      })
      await flushPromises()
      const footer = wrapper.get('.playlist-footer').element
      const content = { width: 1548 }
      setContentWidth(footer, content)
      const isCrowded = () => footer.classList.contains('lacks-room')
      resize([])
      expect(isCrowded()).toBe(true)

      content.width = 1440
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()
      expect(wrapper.vm.playingEntityIndex).toBe(1)
      expect(isCrowded()).toBe(false)

      content.width = 1548
      resize([])
      expect(isCrowded()).toBe(true)
      content.width = 1440
      await wrapper.setProps({ entities: shots })
      await flushPromises()
      expect(isCrowded()).toBe(false)
    })
  })

  // The browser history opens another playlist under an open modal.
  describe('modals', () => {
    const isOpen = name => {
      const modal = wrapper.findComponent({ name })
      return modal.exists() && modal.props('active')
    }

    it.each([
      ['DeleteModal', button => button.classes('delete-button')],
      ['SharePlaylistModal', button => button.props('icon') === 'link'],
      ['NotifyClientModal', button => button.props('icon') === 'bell'],
      [
        'SelectTaskTypeModal',
        button =>
          button.attributes('title') === 'playlists.actions.change_task_type'
      ]
    ])('closes the %s when a load starts', async (name, isOpener) => {
      wrapper = mountPlayer({
        playlistProp: { ...playlist, for_client: true },
        stubs: { PlayerPlaybackBar: PlaybackBarWithSlot }
      })
      await flushPromises()
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(isOpener)
        .vm.$emit('click')
      await flushPromises()
      expect(isOpen(name)).toBe(true)

      await wrapper.setProps({ isLoading: true })

      expect(isOpen(name)).toBe(false)
    })
  })

  // Ctrl or Cmd+Shift+Left/Right moves the entry played. A drop puts the
  // dragged entry right after the one it lands on.
  describe('removal of another entry', () => {
    const entry = (id, extension, previewId = `preview-${id}`) => ({
      id,
      preview_file_id: previewId,
      preview_file_extension: extension
    })
    const strip = () => wrapper.findAllComponents({ name: 'PlaylistedEntity' })
    const playingPreviewId = () =>
      strip()
        .find(item => item.props('isPlaying'))
        ?.props('entity').preview_file_id
    // The page answers a removal with a new list.
    const selectThenRemove = async (entities, selected, removed) => {
      wrapper = mountPlayer({ entities })
      await flushPromises()
      resetOnNewList(wrapper, 'raw-player')
      strip()[selected].vm.$emit('play-click', selected)
      await flushPromises()
      await wrapper.setProps({
        entities: entities.filter((_, index) => index !== removed)
      })
      await flushPromises()
    }

    it.each([
      ['png', 'after', 3, 'preview-c'],
      ['png', 'before', 0, 'preview-c'],
      ['mp4', 'after', 3, 'preview-c'],
      ['blend', 'after', 3, 'preview-c']
    ])('keeps a selected %s when the entry %s it goes', async (extension, _, removed, kept) => {
      await selectThenRemove(
        ['a', 'b', 'c', 'd'].map(id => entry(id, extension)),
        2,
        removed
      )
      expect(playingPreviewId()).toBe(kept)
    })

    it('keeps the selected version of an entity listed twice', async () => {
      await selectThenRemove(
        [
          entry('a', 'png', 'a-v1'),
          entry('b', 'png'),
          entry('a', 'png', 'a-v2'),
          entry('c', 'png')
        ],
        2,
        3
      )
      expect(playingPreviewId()).toBe('a-v2')
    })
  })

  describe('reorder', () => {
    const entities = ['shot-1', 'shot-2', 'shot-3'].map((id, index) => ({
      ...entity,
      id,
      preview_file_id: `preview-${index + 1}`
    }))

    afterEach(() => {
      vi.useRealTimers()
    })

    const press = async code => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          code,
          key: code,
          ctrlKey: true,
          shiftKey: true
        })
      )
      await flushPromises()
    }

    const strip = () => wrapper.findAllComponents({ name: 'PlaylistedEntity' })
    const stripIds = () => strip().map(entry => entry.props('entity').id)
    const playingId = () =>
      strip()
        .find(entry => entry.props('isPlaying'))
        ?.props('entity').id

    const drop = async (draggedIndex, targetIndex) => {
      const orderEntry = index => {
        const { id, preview_file_id } = strip()[index].props('entity')
        return { entity_id: id, preview_file_id }
      }
      strip()[targetIndex].vm.$emit('entity-dropped', {
        before: orderEntry(targetIndex),
        after: orderEntry(draggedIndex)
      })
      await flushPromises()
    }

    // The page saves each move on the order it saved before, by putting
    // the `after` entry right after the `before` one.
    const savedIds = () => {
      const saved = {
        shots: entities.map(({ id, preview_file_id }) => ({
          entity_id: id,
          preview_file_id
        }))
      }
      wrapper.emitted('order-change').forEach(([info]) =>
        playlistStore.mutations.CHANGE_PLAYLIST_ORDER(
          {},
          { playlist: saved, info }
        )
      )
      return saved.shots.map(shot => shot.entity_id)
    }

    it('saves the moves the strip shows', async () => {
      wrapper = mountPlayer({ entities })
      await flushPromises()

      await press('ArrowRight')
      expect(stripIds()).toEqual(['shot-2', 'shot-1', 'shot-3'])
      expect(savedIds()).toEqual(stripIds())

      await press('ArrowRight')
      expect(stripIds()).toEqual(['shot-2', 'shot-3', 'shot-1'])
      expect(savedIds()).toEqual(stripIds())

      await press('ArrowLeft')
      expect(stripIds()).toEqual(['shot-2', 'shot-1', 'shot-3'])
      expect(savedIds()).toEqual(stripIds())
    })

    // The shortcut wraps at neither end: one put-after pair cannot take the
    // last entry to the start, and the first entry stops too, so that both
    // directions behave alike.
    it('stops at the ends of the playlist', async () => {
      wrapper = mountPlayer({ entities })
      await flushPromises()

      await press('ArrowLeft')
      expect(wrapper.emitted('order-change')).toBeUndefined()

      await press('ArrowRight')
      await press('ArrowRight')
      await press('ArrowRight')
      expect(wrapper.emitted('order-change')).toHaveLength(2)
      expect(stripIds()).toEqual(['shot-2', 'shot-3', 'shot-1'])
    })

    const movies = entities.map(entry => ({
      ...entry,
      preview_file_extension: 'mp4'
    }))

    const compare = async () => {
      wrapper
        .findComponent({ name: 'PlayerComparisonBar' })
        .vm.$emit('compare-clicked')
      await flushPromises()
    }

    it('shows the moved entry in the video, at the same time', async () => {
      wrapper = mountPlayer({ entities: movies })
      await flushPromises()
      const loadEntity = resetOnNewList(wrapper, 'raw-player', 1.2)

      await press('ArrowRight')

      expect(stripIds()).toEqual(['shot-2', 'shot-1', 'shot-3'])
      expect(loadEntity).toHaveBeenLastCalledWith(1, 1.2, true)
    })

    it('shows the moved entry in the comparison video, at the same time', async () => {
      wrapper = mountPlayer({
        entities: ['shot-1', 'shot-2', 'shot-3'].map(id => comparedEntity(id)),
        taskTypeMap: comparedTaskTypeMap
      })
      await flushPromises()
      await compare()
      resetOnNewList(wrapper, 'raw-player', 1.2)
      const loadEntity = resetOnNewList(wrapper, 'raw-player-comparison')

      await press('ArrowRight')

      expect(stripIds()).toEqual(['shot-2', 'shot-1', 'shot-3'])
      expect(loadEntity).toHaveBeenLastCalledWith(1, 1.2)
    })

    // The comparison shows movies only.
    it('loads no moved picture in the comparison video', async () => {
      wrapper = mountPlayer({
        entities: [
          comparedEntity('shot-1', 'png'),
          comparedEntity('shot-2'),
          comparedEntity('shot-3')
        ],
        taskTypeMap: comparedTaskTypeMap
      })
      await flushPromises()
      await compare()
      resetOnNewList(wrapper, 'raw-player')
      const loadEntity = resetOnNewList(wrapper, 'raw-player-comparison')

      await press('ArrowRight')

      expect(stripIds()).toEqual(['shot-2', 'shot-1', 'shot-3'])
      expect(loadEntity).toHaveBeenLastCalledWith(0)
    })

    it('keeps the moved entry playing at the same time', async () => {
      wrapper = mountPlayer({ entities: movies })
      await flushPromises()
      const viewer = wrapper.findComponent({ ref: 'raw-player' }).vm
      viewer.isPlaying = true
      const playbackBar = wrapper.findComponent({ name: 'PlayerPlaybackBar' })
      playbackBar.vm.$emit('play-pause-clicked')
      await flushPromises()
      const loadEntity = resetOnNewList(wrapper, 'raw-player', 1.2)
      const play = vi.spyOn(viewer, 'play')

      await press('ArrowRight')

      expect(loadEntity).toHaveBeenLastCalledWith(1, 1.2, true)
      expect(play).toHaveBeenCalled()
      expect(playbackBar.props('isPlaying')).toBe(true)
    })

    // The movie stood on frame 31 at 25 fps.
    const pauseAtFrame31 = () =>
      wrapper.findComponent({ ref: 'raw-player' }).vm.$emit('frame-update', 30)

    // The counter stops at the last frame of the movie.
    it('shows the frame of the moved entry in the counter', async () => {
      wrapper = mountPlayer({
        entities: movies.map(movie => ({ ...movie, preview_file_duration: 4 }))
      })
      await flushPromises()
      pauseAtFrame31()
      resetOnNewList(wrapper, 'raw-player', 1.2)

      await press('ArrowRight')

      expect(
        wrapper
          .findComponent({ name: 'PlayerPlaybackBar' })
          .props('currentFrameLabel')
      ).toBe('031')
    })

    it('draws the frame of the moved entry', async () => {
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        entities: [
          { ...movies[0], preview_file_annotations: [drawing(1.2, 'stroke')] },
          ...movies.slice(1)
        ],
        stubs: { AnnotationCanvas: mainCanvasStub(canvas) }
      })
      await flushPromises()
      pauseAtFrame31()
      resetOnNewList(wrapper, 'raw-player', 1.2)

      await press('ArrowRight')

      expect(shownIds(canvas)).toEqual(['stroke'])
    })

    // The viewers go back to the first file of the entry, where the time of
    // another file means nothing.
    it('starts the moved entry over from another of its files', async () => {
      wrapper = mountPlayer({
        entities: [
          {
            ...movies[0],
            preview_file_previews: [{ id: 'preview-1b', extension: 'mp4' }]
          },
          ...movies.slice(1)
        ]
      })
      await flushPromises()
      // Next goes through the files of a revision first.
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()
      const loadEntity = resetOnNewList(wrapper, 'raw-player', 1.2)

      await press('ArrowRight')

      expect(stripIds()).toEqual(['shot-2', 'shot-1', 'shot-3'])
      expect(loadEntity).toHaveBeenLastCalledWith(1, 0, true)
    })

    it('keeps the entry on screen dropped elsewhere at the same time', async () => {
      wrapper = mountPlayer({ entities: movies })
      await flushPromises()
      const loadEntity = resetOnNewList(wrapper, 'raw-player', 1.2)

      await drop(0, 2)

      expect(stripIds()).toEqual(['shot-2', 'shot-3', 'shot-1'])
      expect(playingId()).toBe('shot-1')
      expect(loadEntity).toHaveBeenLastCalledWith(2, 1.2, true)
    })

    // The drop area of an entry lies right after it.
    it('moves nothing on a drop where the entry already is', async () => {
      wrapper = mountPlayer({ entities: movies })
      await flushPromises()
      const loadEntity = resetOnNewList(wrapper, 'raw-player', 1.2)

      await drop(0, 0)

      expect(stripIds()).toEqual(['shot-1', 'shot-2', 'shot-3'])
      expect(wrapper.emitted('order-change')).toBeUndefined()
      expect(loadEntity).not.toHaveBeenCalled()
    })

    // The trim belongs to each shot: playing on, a dropped shot does not
    // start from the trim of the shot shown before.
    it('plays a dropped shot from its own start', async () => {
      wrapper = mountPlayer({
        playlistProp: { ...playlist, for_entity: 'shot' },
        entities: movies.map(movie => ({ ...movie, preview_file_duration: 4 })),
        shotMap: new Map([
          ['shot-1', { id: 'shot-1', data: { handle_in: 20 } }],
          ['shot-3', { id: 'shot-3', data: { handle_in: 10 } }]
        ])
      })
      await flushPromises()
      const viewer = wrapper.findComponent({ ref: 'raw-player' }).vm
      // The handles are set once the movie metadata gives the duration.
      viewer.$emit('max-duration-update', 4)
      viewer.isPlaying = true
      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('play-pause-clicked')
      await flushPromises()
      resetOnNewList(wrapper, 'raw-player')
      const setCurrentTimeRaw = vi.spyOn(viewer, 'setCurrentTimeRaw')

      await drop(2, 0)

      expect(playingId()).toBe('shot-3')
      // Frame 10 at 25 fps, a hair past its start.
      expect(setCurrentTimeRaw).toHaveBeenCalledTimes(1)
      expect(setCurrentTimeRaw.mock.calls[0][0]).toBeCloseTo(0.401, 6)
    })

    it('starts another entry dropped from its start', async () => {
      wrapper = mountPlayer({ entities: movies })
      await flushPromises()
      const loadEntity = resetOnNewList(wrapper, 'raw-player', 1.2)

      await drop(1, 2)

      expect(stripIds()).toEqual(['shot-1', 'shot-3', 'shot-2'])
      expect(playingId()).toBe('shot-2')
      expect(loadEntity).toHaveBeenLastCalledWith(2, 0, true)
    })

    // Two seconds, then four, then two, at 25 fps.
    const clips = [2, 4, 2].map((duration, index) => ({
      ...movies[index],
      preview_file_duration: duration
    }))
    const playlistBar = () =>
      wrapper.findComponent({ name: 'PlaylistProgress' })

    it('draws the playlist bar in the new order', async () => {
      wrapper = mountPlayer({ entities: clips })
      await flushPromises()

      await press('ArrowRight')

      const slots = playlistBar()
        .props('entityList')
        .map(entry => [entry.id, entry.playlist_start_frame])
      expect(slots).toEqual([
        ['shot-2', 0],
        ['shot-1', 100],
        ['shot-3', 150]
      ])
    })

    it('plays the entry clicked on the playlist bar in the new order', async () => {
      wrapper = mountPlayer({ entities: clips })
      await flushPromises()
      await press('ArrowRight')

      // Within the four seconds of shot-2, now first.
      playlistBar().vm.$emit('progress-playlist-changed', 75)
      await flushPromises()

      expect(playingId()).toBe('shot-2')
    })

    it('moves the playhead of the playlist bar with the entry on screen', async () => {
      wrapper = mountPlayer({ entities: clips })
      await flushPromises()
      resetOnNewList(wrapper, 'raw-player', 1.2)

      await press('ArrowRight')

      // Past the 100 frames of shot-2, shot-1 starts on frame 101.
      expect(playlistBar().props('playlistProgress')).toBeCloseTo(
        101 / 25 + 1.2
      )
    })

    // One second, then ten, then one, at 25 fps.
    const pictures = [25, 250, 25].map((frames, index) => ({
      ...entities[index],
      preview_file_extension: 'png',
      preview_nb_frames: frames
    }))

    const playFakeTimed = async (entries, stubs = {}) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({ entities: entries, stubs })
      await flushPromises()
      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('play-pause-clicked')
    }

    // A picture plays on a timer, which kept the place it started from.
    it('holds a moved picture for its own length', async () => {
      await playFakeTimed(pictures)
      await vi.advanceTimersByTimeAsync(300)

      await press('ArrowRight')
      expect(playingId()).toBe('shot-1')
      await vi.advanceTimersByTimeAsync(1000)

      expect(playingId()).toBe('shot-3')
    })

    // An entry without preview holds its slot on the same timer, once
    // playback reaches it.
    it('holds a moved entry without preview for its own length', async () => {
      await playFakeTimed([
        pictures[0],
        { ...entities[1], preview_file_id: '', preview_nb_frames: 25 },
        pictures[1],
        { ...pictures[2], id: 'shot-4', preview_file_id: 'preview-4' }
      ])
      await vi.advanceTimersByTimeAsync(1300)
      expect(playingId()).toBe('shot-2')

      await press('ArrowRight')
      await vi.advanceTimersByTimeAsync(1000)

      expect(playingId()).toBe('shot-4')
    })

    // The viewer goes back to the first entry of the new list for a moment:
    // the play the player lines up for a movie there comes once the entry
    // without preview is back.
    it('holds a moved entry without preview after a first movie', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({
        entities: [
          movies[0],
          { ...entities[1], preview_file_id: '', preview_nb_frames: 100 },
          movies[2],
          { ...movies[2], id: 'shot-4', preview_file_id: 'preview-4' }
        ]
      })
      await flushPromises()
      wrapper.findComponent({ ref: 'raw-player' }).vm.isPlaying = true
      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('play-pause-clicked')
      await flushPromises()
      strip()[1].vm.$emit('play-click', 1)
      await vi.advanceTimersByTimeAsync(400)
      resetOnNewList(wrapper, 'raw-player')

      await press('ArrowRight')
      expect(playingId()).toBe('shot-2')
      await vi.advanceTimersByTimeAsync(4000)

      expect(playingId()).toBe('shot-4')
    })

    // Ten seconds, then one, then four.
    const longPictures = [250, 25, 100].map((frames, index) => ({
      ...pictures[index],
      preview_nb_frames: frames
    }))

    // The picture on screen had held three of its ten seconds.
    it('holds a dropped picture for its own length', async () => {
      await playFakeTimed(longPictures)
      await vi.advanceTimersByTimeAsync(3000)

      await drop(2, 0)
      expect(playingId()).toBe('shot-3')
      await vi.advanceTimersByTimeAsync(3500)
      expect(playingId()).toBe('shot-3')
      await vi.advanceTimersByTimeAsync(700)

      expect(playingId()).toBe('shot-2')
    })

    const pictureFrame = () =>
      Number(
        wrapper
          .find('[title="playlists.actions.frame_number"]')
          .text()
          .split('/')[0]
      )

    // The counter of a picture sits in the extra controls of the bar.
    const pauseAfterThreeSeconds = async entries => {
      await playFakeTimed(entries, { PlayerPlaybackBar: PlaybackBarWithSlot })
      await vi.advanceTimersByTimeAsync(3000)
      wrapper
        .findComponent({ name: 'PlayerPlaybackBar' })
        .vm.$emit('play-pause-clicked')
      await flushPromises()
    }

    it('keeps the frame of a moved picture', async () => {
      await pauseAfterThreeSeconds(longPictures)
      const frame = pictureFrame()
      expect(frame).toBeGreaterThan(1)

      await press('ArrowRight')

      expect(playingId()).toBe('shot-1')
      expect(pictureFrame()).toBe(frame)
    })

    it('shows a dropped picture from its first frame', async () => {
      await pauseAfterThreeSeconds(longPictures)

      await drop(2, 0)

      expect(playingId()).toBe('shot-3')
      expect(pictureFrame()).toBe(1)
    })

    // Two seconds on its first file, then on to the second.
    it('starts a moved picture over from another of its files', async () => {
      await pauseAfterThreeSeconds([
        {
          ...longPictures[0],
          preview_nb_frames: 50,
          preview_file_previews: [{ id: 'preview-1b', extension: 'png' }]
        },
        ...longPictures.slice(1)
      ])
      expect(wrapper.vm.currentPreviewIndex).toBe(1)
      expect(pictureFrame()).toBeGreaterThan(1)

      await press('ArrowRight')

      expect(playingId()).toBe('shot-1')
      expect(wrapper.vm.currentPreviewIndex).toBe(0)
      expect(pictureFrame()).toBe(1)
    })

    // No load comes, as for a model loaded before: the reorder starts the
    // animation, as a click does.
    it('plays a model dropped while a picture plays', async () => {
      await playFakeTimed([
        longPictures[0],
        longPictures[1],
        { ...entities[2], preview_file_extension: 'glb' }
      ])
      await vi.advanceTimersByTimeAsync(3000)
      const play = vi.spyOn(
        wrapper.findComponent({ ref: 'object-player' }).vm,
        'play'
      )

      await drop(2, 0)
      await vi.advanceTimersByTimeAsync(8000)

      expect(play).toHaveBeenCalled()
      expect(playingId()).toBe('shot-3')
    })

    // The player of a sound comes back paused from a list change, which
    // takes it away or loads other sounds in it on the way.
    describe('of a sound', () => {
      const sound = { ...entities[1], preview_file_extension: 'mp3' }

      const mountPaused = async entries => {
        const soundPlay = vi.fn()
        wrapper = mountPlayer({
          entities: entries,
          stubs: {
            SoundViewer: withMethods(['pause', 'setCurrentTime'], {
              // A viewer the list change took away plays nothing.
              play() {
                if (!this.$.isUnmounted) soundPlay()
              }
            })
          }
        })
        await flushPromises()
        return soundPlay
      }

      const mountPlaying = async entries => {
        const soundPlay = await mountPaused(entries)
        wrapper.findComponent({ ref: 'raw-player' }).vm.isPlaying = true
        wrapper
          .findComponent({ name: 'PlayerPlaybackBar' })
          .vm.$emit('play-pause-clicked')
        await flushPromises()
        return soundPlay
      }

      it.each(['ArrowRight', 'ArrowLeft'])(
        'starts a sound moved with %s again',
        async code => {
          const soundPlay = await mountPlaying([movies[0], sound, movies[2]])
          strip()[1].vm.$emit('play-click', 1)
          await flushPromises()
          resetOnNewList(wrapper, 'raw-player')
          soundPlay.mockClear()

          await press(code)

          expect(playingId()).toBe('shot-2')
          expect(soundPlay).toHaveBeenCalled()
        }
      )

      it('starts a sound dropped while a movie plays', async () => {
        const soundPlay = await mountPlaying([
          movies[0],
          movies[1],
          { ...entities[2], preview_file_extension: 'mp3' }
        ])
        strip()[1].vm.$emit('play-click', 1)
        await flushPromises()
        resetOnNewList(wrapper, 'raw-player')

        await drop(2, 0)

        expect(playingId()).toBe('shot-3')
        expect(soundPlay).toHaveBeenCalled()
      })

      // A build holds the movies only, and plays its own sound.
      it('leaves the sound to a build', async () => {
        const soundPlay = await mountPlaying([movies[0], sound, movies[2]])
        wrapper.vm.isFullMode = true
        await flushPromises()
        wrapper.vm.isPlaying = true
        wrapper
          .findComponent({ name: 'PlaylistProgress' })
          .vm.$emit('progress-playlist-changed', 75)
        await flushPromises()
        expect(playingId()).toBe('shot-2')
        resetOnNewList(wrapper, 'raw-player')
        soundPlay.mockClear()

        await press('ArrowRight')

        expect(soundPlay).not.toHaveBeenCalled()
      })

      it('leaves a moved sound paused', async () => {
        const soundPlay = await mountPaused([movies[0], sound, movies[2]])
        strip()[1].vm.$emit('play-click', 1)
        await flushPromises()
        resetOnNewList(wrapper, 'raw-player')

        await press('ArrowRight')

        expect(playingId()).toBe('shot-2')
        expect(soundPlay).not.toHaveBeenCalled()
        expect(
          wrapper.findComponent({ name: 'PlayerPlaybackBar' }).props('isPlaying')
        ).toBe(false)
      })
    })

    it('leaves a moved picture paused', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({ entities: pictures })
      await flushPromises()

      await press('ArrowRight')
      await vi.advanceTimersByTimeAsync(2000)

      expect(
        wrapper.findComponent({ name: 'PlayerPlaybackBar' }).props('isPlaying')
      ).toBe(false)
      expect(playingId()).toBe('shot-1')
    })

    // During the load, the entries are still those of the playlist shown
    // before: the page saved its order.
    it.each(['ArrowLeft', 'ArrowRight'])(
      'ignores %s while a playlist loads',
      async code => {
        wrapper = mountPlayer({ entities })
        await flushPromises()
        // The middle entry, which can move either way.
        strip()[1].vm.$emit('play-click', 1)
        await flushPromises()
        expect(strip()[1].props('isPlaying')).toBe(true)
        await wrapper.setProps({ isLoading: true })

        await press(code)
        expect(wrapper.emitted('order-change')).toBeUndefined()
      }
    )
  })

  // The trim belongs to the shot, not to a revision: an end handle left at
  // the clip end must not pin the length of the revision on screen, or a
  // longer revision would stop at that length.
  describe('trim handles', () => {
    // 69 frames at 25 fps.
    const movie = {
      id: 'shot-1',
      preview_file_id: 'preview-1',
      preview_file_extension: 'mp4',
      preview_file_duration: 2.76,
      preview_file_task_id: 'task-1'
    }

    // The handles are set once the movie metadata gives the duration.
    const mountShotPlayer = async (data, options = {}) => {
      wrapper = mountPlayer({
        playlistProp: { ...playlist, for_entity: 'shot' },
        entities: [movie],
        shotMap: new Map([['shot-1', { id: 'shot-1', data }]]),
        ...options
      })
      await flushPromises()
      wrapper
        .findComponent({ ref: 'raw-player' })
        .vm.$emit('max-duration-update', movie.preview_file_duration)
      await flushPromises()
    }

    const savedData = () =>
      wrapper.vm.$store.dispatch.mock.calls.find(
        ([action]) => action === 'editShot'
      )?.[1].data

    const progressBar = () => wrapper.findComponent({ ref: 'video-progress' })

    const dragHandle = (event, frameNumber) =>
      progressBar().vm.$emit(event, { frameNumber, save: true })

    it('leaves the end untrimmed when only the start handle moves', async () => {
      await mountShotPlayer({ fps: 25 })
      dragHandle('handle-in-changed', 5)
      expect(savedData()).toEqual({ fps: 25, handle_in: 5 })
    })

    it('clears the end trim when its handle goes back to the clip end', async () => {
      await mountShotPlayer({ handle_in: 5, handle_out: 60 })
      dragHandle('handle-out-changed', 69)
      expect(savedData()).toEqual({ handle_in: 5, handle_out: null })
    })

    it('saves an end handle moved inside the clip', async () => {
      await mountShotPlayer({})
      dragHandle('handle-out-changed', 60)
      expect(savedData()).toEqual({ handle_out: 60 })
    })

    it('keeps an end trim when the start handle moves', async () => {
      await mountShotPlayer({ handle_out: 60 })
      dragHandle('handle-in-changed', 5)
      expect(savedData()).toEqual({ handle_in: 5, handle_out: 60 })
    })

    // A trim set on a longer revision lies past the end of this one.
    it('keeps an end trim set on a longer revision when the start handle moves', async () => {
      await mountShotPlayer({ handle_out: 80 })
      dragHandle('handle-in-changed', 5)
      expect(savedData()).toEqual({ handle_in: 5, handle_out: 80 })
    })

    // Zou lets admins, and the managers and department-less supervisors of
    // the production team, trim a shot.
    it.each([
      ['editable for a user who may trim the shot', true],
      ['frozen for a user Zou refuses the trim to', false]
    ])('keeps the handles %s', async (_, isAllowed) => {
      await mountShotPlayer({}, { canEditTrim: () => isAllowed })
      expect(progressBar().props('readOnly')).toBe(!isAllowed)
    })

    // The bar still ends a drag started before the handles froze.
    it.each([
      ['start', 'handle-in-changed', 5, 'handleIn', 0],
      ['end', 'handle-out-changed', 60, 'handleOut', 69]
    ])(
      'ignores the %s handle moved by a user Zou refuses the trim to',
      async (_, event, frameNumber, prop, value) => {
        await mountShotPlayer({}, { canEditTrim: () => false })
        dragHandle(event, frameNumber)
        await flushPromises()
        expect(savedData()).toBeUndefined()
        expect(progressBar().props(prop)).toBe(value)
      }
    )

    it('shows and saves the trim of an asset in an asset playlist', async () => {
      wrapper = mountPlayer({
        playlistProp: { ...playlist, for_entity: 'asset' },
        entities: [movie],
        assetMap: new Map([['shot-1', { id: 'shot-1', data: { handle_in: 5 } }]])
      })
      await flushPromises()
      wrapper
        .findComponent({ ref: 'raw-player' })
        .vm.$emit('max-duration-update', movie.preview_file_duration)
      await flushPromises()
      expect(progressBar().props('handleIn')).toBe(5)
      expect(progressBar().props('handleOut')).toBe(69)

      dragHandle('handle-out-changed', 60)

      expect(wrapper.vm.$store.dispatch).toHaveBeenCalledWith('editAsset', {
        id: 'shot-1',
        data: { handle_in: 5, handle_out: 60 }
      })
    })

    // A temporary playlist can mix shots of several productions.
    it('checks the trim right on the task of the shot on screen', async () => {
      const task = { id: 'task-1', project_id: 'production-2' }
      const canEditTrim = vi.fn(() => true)
      await mountShotPlayer(
        {},
        { canEditTrim, taskMap: new Map([[task.id, task]]) }
      )
      expect(canEditTrim).toHaveBeenCalledWith(task)
    })

    it('keeps a failed save from going unhandled', async () => {
      const rejections = []
      const onRejection = reason => rejections.push(reason)
      process.on('unhandledRejection', onRejection)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      await mountShotPlayer({})
      // Not a vi.fn: it handles the promises it returns, to record how they
      // settle, so a rejection from it never counts as unhandled.
      wrapper.vm.$store.dispatch = action =>
        action === 'editShot'
          ? Promise.reject(new Error('forbidden'))
          : Promise.resolve()

      dragHandle('handle-in-changed', 5)
      // Node reports a rejected promise once the microtask queue drained.
      await new Promise(resolve => setTimeout(resolve))
      process.off('unhandledRejection', onRejection)

      expect(rejections).toEqual([])
    })
  })

  // Zou builds the files of an uploaded preview in a job, and its picture
  // routes answer 404 until the preview file is ready.
  describe('previews being processed', () => {
    const picture = {
      id: 'shot-2',
      preview_file_id: 'preview-2',
      preview_file_extension: 'png'
    }

    const pictureWithExtra = {
      ...picture,
      preview_file_previews: [{ id: 'preview-3', extension: 'png' }]
    }

    const viewerStatuses = () =>
      wrapper
        .findComponent({ ref: 'picture-player' })
        .props('previews')
        .map(({ status }) => status)

    it('registers the statuses of the revisions its entries can play', async () => {
      const subPreview = { id: 'preview-3', status: 'processing' }
      const revision = {
        id: 'preview-2',
        status: 'processing',
        previews: [subPreview]
      }
      const olderRevision = { id: 'preview-4', status: 'ready', previews: [] }
      const otherTaskRevision = { id: 'preview-5', status: 'broken' }
      wrapper = mountPlayer({
        entities: [
          {
            ...picture,
            preview_files: {
              'task-type-1': [revision, olderRevision],
              'task-type-2': [otherTaskRevision]
            }
          },
          entity
        ]
      })
      await flushPromises()
      expect(wrapper.vm.$store.dispatch).toHaveBeenCalledWith(
        'registerPreviewFileStatuses',
        [revision, subPreview, olderRevision, otherTaskRevision]
      )
    })

    // The playlist page pushes an added entry into the list it handed over.
    it('registers the revisions of an entry added to the playlist', async () => {
      const entities = reactive([entity])
      wrapper = mountPlayer({ entities })
      await flushPromises()
      const revision = { id: 'preview-2', status: 'processing', previews: [] }
      entities.push({ ...picture, preview_files: { 'task-type-1': [revision] } })
      await flushPromises()
      expect(wrapper.vm.$store.dispatch).toHaveBeenCalledWith(
        'registerPreviewFileStatuses',
        [revision]
      )
    })

    it('gives the picture viewers the status the registry knows', async () => {
      const previewFileStatusMap = reactive(
        new Map([
          ['preview-2', 'processing'],
          ['preview-3', 'processing']
        ])
      )
      wrapper = mountPlayer({
        entities: [pictureWithExtra],
        previewFileStatusMap
      })
      await flushPromises()
      expect(viewerStatuses()).toEqual(['processing', 'processing'])

      previewFileStatusMap.set('preview-2', 'ready')
      await flushPromises()
      expect(viewerStatuses()).toEqual(['ready', 'processing'])
    })

    // The viewers take a preview without a status as ready.
    it('gives the picture viewers no status without a registry', async () => {
      wrapper = mountPlayer({ entities: [pictureWithExtra] })
      await flushPromises()
      expect(viewerStatuses()).toEqual([undefined, undefined])
    })
  })

  describe('finger gestures', () => {
    // panzoom moves the media; the bands around a picture belong to its
    // viewer.
    const movieViewer = panBy => ({
      ...movieViewerStub,
      template: '<div><canvas /></div>',
      methods: {
        ...movieViewerStub.methods,
        getDisplaySurface() {
          return this.$el.querySelector('canvas')
        },
        panBy
      }
    })
    const pictureViewer = zoomAt => ({
      ...pictureViewerStub,
      template: `
        <div class="multi-picture-player">
          <div class="picture-subwrapper">
            <div><img /></div>
          </div>
        </div>
      `,
      methods: {
        ...pictureViewerStub.methods,
        getPictureElement() {
          return this.$el.querySelector('img')
        },
        panBy: () => {},
        zoomAt
      }
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('pans a movie with one finger', async () => {
      const panBy = vi.fn()
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'mp4' }],
        stubs: { MultiVideoViewer: movieViewer(panBy) }
      })
      await flushPromises()
      const movie = wrapper
        .findComponent({ ref: 'raw-player' })
        .find('canvas').element

      pointer(movie, 'pointerdown', { id: 1, x: 100, y: 100 })
      pointer(movie, 'pointermove', { id: 1, x: 110, y: 95 })

      expect(panBy).toHaveBeenCalledWith(10, -5)
    })

    // A finger in the black band above or below a picture was left out of
    // the pinch, which panned instead.
    it('pinches a picture from a finger in the band around it', async () => {
      const zoomAt = vi.fn()
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'png' }],
        stubs: { MultiPictureViewer: pictureViewer(zoomAt) }
      })
      await flushPromises()
      const viewer = wrapper.findComponent({ ref: 'picture-player' })
      const band = viewer.find('.picture-subwrapper').element

      pointer(viewer.find('img').element, 'pointerdown', {
        id: 1,
        x: 100,
        y: 100
      })
      pointer(band, 'pointerdown', { id: 2, x: 200, y: 100 })
      pointer(band, 'pointermove', { id: 2, x: 300, y: 100 })

      expect(zoomAt).toHaveBeenCalledWith(200, 100, 2)
    })

    it.each([
      ['pencil', 'pencil-annotate-clicked'],
      ['eraser', 'erase-clicked'],
      ['shape', 'shape-mode-clicked'],
      ['text', 'type-clicked']
    ])('hands a finger on the annotations to the %s', async (tool, click) => {
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'mp4' }],
        stubs: { AnnotationCanvas: annotationCanvasStub(createFakeCanvas()) }
      })
      await flushPromises()
      wrapper.findComponent({ name: 'PlayerAnnotationBar' }).vm.$emit(click)
      await flushPromises()
      const upper = wrapper
        .findComponent({ ref: 'main-annotation-canvas' })
        .find('canvas').element
      const heard = []
      upper.addEventListener('pointerdown', event =>
        heard.push(event.pointerType)
      )

      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      pointer(upper, 'pointerdown', { id: 1, x: 100, y: 100 })
      pointer(upper, 'pointermove', { id: 1, x: 105, y: 100 })
      vi.advanceTimersByTime(300)

      expect(heard).toEqual(['touch'])
    })

    describe('in a comparison', () => {
      // The picture of Layout is the one compared.
      const pictures = {
        id: 'shot-1',
        preview_file_id: 'shot-1-anim',
        preview_file_extension: 'png',
        preview_files: {
          'tt-anim': [{ id: 'shot-1-anim', revision: 1, extension: 'png' }],
          'tt-layout': [{ id: 'shot-1-layout', revision: 1, extension: 'png' }]
        }
      }
      const movieWithPicture = {
        ...pictures,
        preview_file_extension: 'mp4',
        preview_files: {
          ...pictures.preview_files,
          'tt-anim': [{ id: 'shot-1-anim', revision: 1, extension: 'mp4' }]
        }
      }
      // panzoom moves the compared picture inside its own viewer.
      const comparedViewer = setPanZoom => ({
        name: 'PictureViewer',
        template: `
          <div class="picture-player">
            <div class="picture-subwrapper">
              <div><img /></div>
            </div>
          </div>
        `,
        methods: {
          getPictureElement() {
            return this.$el.querySelector('img')
          },
          setPanZoom
        }
      })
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
      const openComparison = async ({
        entities,
        zoomAt = () => {},
        setPanZoom = () => {}
      }) => {
        wrapper = mountPlayer({
          entities,
          taskTypeMap: comparedTaskTypeMap,
          stubs: {
            MultiPictureViewer: pictureViewer(zoomAt),
            PictureViewer: comparedViewer(setPanZoom)
          }
        })
        await flushPromises()
        wrapper
          .findComponent({ name: 'PlayerComparisonBar' })
          .vm.$emit('compare-clicked')
        await flushPromises()
        return wrapper.findComponent({ ref: 'picture-player-comparison' })
      }

      // A first finger on the compared picture and a second one on the main
      // picture made panzoom divide by a length it never measured ("zoom
      // requires valid numbers").
      it('keeps the fingers on the compared picture from panzoom', async () => {
        const compared = await openComparison({ entities: [pictures] })
        const image = compared.find('img').element
        const heard = vi.fn()
        image.parentElement.addEventListener('touchstart', heard)

        image.dispatchEvent(new Event('touchstart', { bubbles: true }))

        expect(heard).not.toHaveBeenCalled()
      })

      it('keeps the fingers on the compared movie from panzoom', async () => {
        wrapper = mountPlayer({
          entities: [comparedEntity('shot-1')],
          taskTypeMap: comparedTaskTypeMap,
          stubs: { MultiVideoViewer: movieViewer(() => {}) }
        })
        await flushPromises()
        wrapper
          .findComponent({ name: 'PlayerComparisonBar' })
          .vm.$emit('compare-clicked')
        await flushPromises()
        const movie = wrapper
          .findComponent({ ref: 'raw-player-comparison' })
          .find('canvas').element
        const heard = vi.fn()
        movie.parentElement.addEventListener('touchstart', heard)

        movie.dispatchEvent(new Event('touchstart', { bubbles: true }))

        expect(heard).not.toHaveBeenCalled()
      })

      // The compared picture mirrors the main one, which sits 20 px into its
      // viewer. Side by side, the compared viewer stands 500 px to the right,
      // its picture 30 px into it; laid over, it shares the box of the main
      // viewer, its picture elsewhere in it.
      const pinchCompared = async ({ viewerAt, imageAt }) => {
        const zoomAt = vi.fn()
        const compared = await openComparison({ entities: [pictures], zoomAt })
        const main = wrapper.findComponent({ ref: 'picture-player' })
        const image = compared.find('img').element
        placeAt(main.element, 0)
        placeAt(main.find('img').element, 20)
        placeAt(compared.element, viewerAt)
        placeAt(image, imageAt)

        pointer(image, 'pointerdown', { id: 1, x: imageAt + 100, y: 100 })
        pointer(image, 'pointerdown', { id: 2, x: imageAt + 200, y: 100 })
        pointer(image, 'pointermove', { id: 2, x: imageAt + 300, y: 100 })
        return zoomAt
      }

      it('zooms the main picture at the spot pinched beside it', async () => {
        const zoomAt = await pinchCompared({ viewerAt: 500, imageAt: 530 })
        expect(zoomAt.mock.calls).toEqual([[220, 100, 2]])
      })

      it('zooms the main picture at the spot pinched over it', async () => {
        const zoomAt = await pinchCompared({ viewerAt: 0, imageAt: 50 })
        expect(zoomAt.mock.calls).toEqual([[250, 100, 2]])
      })

      // The band around the compared picture belongs to its viewer.
      it('zooms the main picture from the band of the compared one', async () => {
        const zoomAt = vi.fn()
        const compared = await openComparison({ entities: [pictures], zoomAt })
        const main = wrapper.findComponent({ ref: 'picture-player' })
        const image = compared.find('img').element
        const band = compared.find('.picture-subwrapper').element
        placeAt(main.element, 0)
        placeAt(main.find('img').element, 20)
        placeAt(compared.element, 500)
        placeAt(image, 530)

        pointer(band, 'pointerdown', { id: 1, x: 600, y: 100 })
        pointer(image, 'pointerdown', { id: 2, x: 700, y: 100 })
        pointer(image, 'pointermove', { id: 2, x: 800, y: 100 })

        expect(zoomAt.mock.calls).toEqual([[190, 100, 2]])
      })

      // Only a compared movie followed a movie.
      it('moves a picture compared with a movie along with the movie', async () => {
        const setPanZoom = vi.fn()
        await openComparison({ entities: [movieWithPicture], setPanZoom })

        wrapper
          .findComponent({ ref: 'raw-player' })
          .vm.$emit('panzoom-changed', { x: 10, y: 20, scale: 2 })
        await flushPromises()

        expect(setPanZoom).toHaveBeenCalledWith(10, 20, 2)
      })
    })
  })

  // A new playlist has no entry: Previous wrapped around to index -1, which
  // the viewer read as an entity, and a shot added next was not selected.
  describe('entity buttons of an empty playlist', () => {
    it.each(['previous_shot', 'next_shot'])(
      'keeps the first entry for %s',
      async action => {
        const entities = reactive([])
        wrapper = mountPlayer({ entities })
        await flushPromises()
        const loadEntity = vi.fn()
        wrapper.findComponent({ ref: 'raw-player' }).vm.loadEntity = loadEntity

        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(
            button =>
              button.attributes('title') === `playlists.actions.${action}`
          )
          .vm.$emit('click')
        await flushPromises()

        expect(loadEntity).not.toHaveBeenCalled()

        entities.push({ ...entity, preview_file_extension: 'mp4' })
        await flushPromises()

        expect(
          wrapper.find('[title="playlists.actions.entity_index"]').text()
        ).toBe('1')
      }
    )
  })

  // On a phone the keyboard resizes the player as it opens: the canvas
  // reset ended the typing of the note at once.
  // The right arrow wipes the canvas, then the frame the movie steps to
  // reloads its drawing. The movie stops at its last frame: nothing reloaded
  // the drawing there.
  describe('right arrow', () => {
    // 69 frames at 25 fps.
    const mountOnFrame = async frame => {
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        entities: [
          {
            ...entity,
            preview_file_extension: 'mp4',
            preview_file_duration: 2.76
          }
        ],
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await flushPromises()
      const rawPlayer = wrapper.findComponent({ ref: 'raw-player' })
      rawPlayer.vm.getCurrentTimeRaw = () => frame * 0.04
      canvas.clear.mockClear()
      return { canvas, rawPlayer }
    }

    const press = () =>
      window.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'ArrowRight', key: 'ArrowRight' })
      )

    it('keeps the drawing of the last frame', async () => {
      const { canvas } = await mountOnFrame(68)

      press()

      expect(canvas.clear).not.toHaveBeenCalled()
    })

    it('steps a movie one frame', async () => {
      const { canvas, rawPlayer } = await mountOnFrame(10)
      const goNextFrame = vi.fn()
      rawPlayer.vm.goNextFrame = goNextFrame

      press()

      expect(goNextFrame).toHaveBeenCalledTimes(1)
      expect(canvas.clear).toHaveBeenCalled()
    })
  })

  // Home and End moved the movie without its annotations: the drawing of
  // the frame left stayed on the one reached. The drawing keys (, and .)
  // wiped the canvas even with no drawing to go to.
  describe('frame keys', () => {
    const drawingAt = (time, id) => ({
      time,
      drawing: {
        objects: [
          {
            id,
            type: 'path',
            path: 'M 0 0 L 10 10',
            left: 100,
            top: 50,
            scaleX: 1,
            scaleY: 1,
            stroke: '#ff0000',
            strokeWidth: 2,
            canvasWidth: 800,
            canvasHeight: 600
          }
        ]
      }
    })

    // 69 frames at 25 fps, drawn on the first and on the last one.
    const movie = {
      ...entity,
      preview_file_extension: 'mp4',
      preview_file_duration: 2.76,
      preview_file_annotations: [drawingAt(0, 'first'), drawingAt(2.72, 'last')]
    }

    const mountShowing = async shown => {
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        entities: [shown],
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await flushPromises()
      return canvas
    }

    const press = async code => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code }))
      await flushPromises()
    }

    const drawnIds = canvas => canvas.add.mock.calls.map(([object]) => object.id)

    it('shows the drawing of the last frame on End', async () => {
      const canvas = await mountShowing(movie)
      canvas.add.mockClear()
      canvas.clear.mockClear()

      await press('End')

      expect(canvas.clear).toHaveBeenCalled()
      expect(drawnIds(canvas)).toEqual(['last'])
    })

    it('shows the drawing of the first frame on Home', async () => {
      const canvas = await mountShowing(movie)
      await press('End')
      canvas.add.mockClear()
      canvas.clear.mockClear()

      await press('Home')

      expect(canvas.clear).toHaveBeenCalled()
      expect(drawnIds(canvas)).toEqual(['first'])
    })

    it.each([
      [',', 'Home'],
      ['.', 'End']
    ])('keeps the drawing with no other one to go to on %s', async (key, start) => {
      const canvas = await mountShowing(movie)
      await press(start)
      canvas.clear.mockClear()

      await press(key)

      expect(canvas.clear).not.toHaveBeenCalled()
    })

    it('takes a movie to its next drawing on .', async () => {
      const canvas = await mountShowing(movie)
      canvas.add.mockClear()

      await press('.')

      expect(drawnIds(canvas)).toEqual(['last'])
    })

    // Chromium can land an exact seek on the start of the last frame at the
    // very end of the movie, whose ended event started the next entry.
    it.each([
      ['.', '.', 68],
      [',', 'End', 30]
    ])('seeks a drawing like the progress bar on %s', async (key, start, frame) => {
      await mountShowing({
        ...movie,
        preview_file_annotations: [
          drawingAt(0, 'first'),
          drawingAt(1.2, 'middle'),
          drawingAt(2.72, 'last')
        ]
      })
      await press(start)
      const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
      rawPlayer.setCurrentFrame = vi.fn()
      rawPlayer.setCurrentTimeRaw = vi.fn()

      await press(key)

      expect(rawPlayer.setCurrentFrame).toHaveBeenCalledWith(frame)
      expect(rawPlayer.setCurrentTimeRaw).not.toHaveBeenCalledWith(frame / 25)
    })

    // A drawing is saved on frame * frameDuration, 0.0333 at 30 fps, which
    // runs 0.001 s a frame behind the movie time: 50 s in, a step showed
    // the drawing of 2 frames before.
    it.each(['ArrowRight', 'ArrowLeft'])(
      'shows the drawing of the frame reached on %s far into a movie',
      async key => {
        const canvas = await mountShowing({
          ...movie,
          fps: '30',
          preview_file_duration: 60,
          preview_file_annotations: [
            drawingAt(1498 * 0.0333, 'before'),
            drawingAt(1500 * 0.0333, 'reached')
          ]
        })
        const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
        const step = () => rawPlayer.$emit('frame-update', 1500)
        rawPlayer.goNextFrame = step
        rawPlayer.goPreviousFrame = step
        rawPlayer.getCurrentTime = () => 1500 / 30 + 0.001
        canvas.add.mockClear()

        await press(key)

        expect(drawnIds(canvas)).toEqual(['reached'])
      }
    )

    const togglePlayback = () =>
      window.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'Space', key: ' ' })
      )

    // The viewer pauses on the frame on screen and sends it: the movie
    // time can still read the frame before.
    it('shows the drawing of the frame the movie pauses on', async () => {
      const canvas = await mountShowing(movie)
      const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
      rawPlayer.getCurrentTime = () => 2.69
      rawPlayer.getCurrentTimeRaw = () => 2.69
      rawPlayer.pause = () => rawPlayer.$emit('frame-update', 68)
      rawPlayer.isPlaying = true
      togglePlayback()
      await flushPromises()
      canvas.add.mockClear()

      togglePlayback()
      await flushPromises()

      expect(drawnIds(canvas)).toEqual(['last'])
    })

    // A second seek, to the next frame boundary, landed after the one of
    // the viewer: the picture moved off the frame on the counter.
    it('leaves the pause of the movie to its viewer', async () => {
      await mountShowing(movie)
      const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
      rawPlayer.pause = vi.fn()
      rawPlayer.setCurrentTimeRaw = vi.fn()
      rawPlayer.isPlaying = true
      togglePlayback()
      await flushPromises()

      togglePlayback()
      await flushPromises()

      expect(rawPlayer.pause).toHaveBeenCalled()
      expect(rawPlayer.setCurrentTimeRaw).not.toHaveBeenCalled()
    })

    // As in the preview player: loading the drawing would pause the movie.
    it.each([
      ['Home', 0],
      ['End', 68]
    ])('keeps a movie playing on %s', async (key, frame) => {
      await mountShowing(movie)
      const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
      rawPlayer.isPlaying = true
      rawPlayer.pause = vi.fn()
      rawPlayer.setCurrentFrame = vi.fn()
      window.dispatchEvent(
        new KeyboardEvent('keydown', { code: 'Space', key: ' ' })
      )
      await flushPromises()

      await press(key)

      expect(rawPlayer.setCurrentFrame).toHaveBeenCalledWith(frame)
      expect(rawPlayer.pause).not.toHaveBeenCalled()
    })

    it.each(['Home', 'End'])('leaves a picture as it is on %s', async key => {
      const canvas = await mountShowing({
        ...entity,
        preview_file_extension: 'png',
        preview_file_annotations: [drawingAt(0, 'picture')]
      })
      canvas.clear.mockClear()

      await press(key)

      expect(canvas.clear).not.toHaveBeenCalled()
    })

    // The built movie of the playlist plays instead of the one of the entry.
    it.each(['Home', 'End'])('leaves the full mode as it is on %s', async key => {
      // jsdom plays no media
      vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
      const canvas = await mountShowing(movie)
      wrapper.vm.isFullMode = true
      await flushPromises()
      canvas.clear.mockClear()

      await press(key)

      expect(canvas.clear).not.toHaveBeenCalled()
    })
  })

  describe('client', () => {
    const zipLink = () =>
      wrapper.find(
        '.playlist-header a[href="/api/data/playlists/playlist-1/download/zip"]'
      )

    it('keeps the task type change and the download menu from a client', async () => {
      wrapper = mountPlayer({
        isClient: true,
        stubs: { PlayerPlaybackBar: PlaybackBarWithSlot }
      })
      await flushPromises()
      expect(
        wrapper.find('[title="playlists.actions.change_task_type"]').exists()
      ).toBe(false)
      expect(wrapper.find('[title="playlists.actions.download"]').exists()).toBe(
        false
      )
    })

    it('keeps the onion skin from a client', async () => {
      wrapper = mountPlayer({ isClient: true })
      await flushPromises()
      const bar = wrapper.findComponent({ name: 'PlayerAnnotationBar' })
      expect(bar.props('isOnionSkinOn')).toBeUndefined()
    })

    it('keeps the comparison bar from a client', async () => {
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'png' }],
        isClient: true
      })
      await flushPromises()
      expect(
        wrapper.findComponent({ name: 'PlayerComparisonBar' }).exists()
      ).toBe(false)
    })

    it('keeps the waveform and annotation toggles from a client', async () => {
      wrapper = mountPlayer({ isClient: true })
      await flushPromises()
      expect(
        wrapper
          .findComponent({ name: 'PlayerPlaybackBar' })
          .props('isWaveformDisplayed')
      ).toBeUndefined()
      expect(
        wrapper
          .findComponent({ name: 'PlayerAnnotationBar' })
          .props('isAnnotationsDisplayed')
      ).toBeUndefined()
    })

    // a tablet has no room for the whole bar: it takes the one of a client,
    // and keeps the drawing tools
    it('keeps the secondary controls off the bar of a tablet', async () => {
      window.matchMedia = query => ({
        matches: query === '(max-width: 1024px)',
        addEventListener: () => {},
        removeEventListener: () => {}
      })
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'mp4' }]
      })
      await flushPromises()
      const playbackBar = wrapper.findComponent({ name: 'PlayerPlaybackBar' })
      const annotationBar = wrapper.findComponent({ name: 'PlayerAnnotationBar' })

      expect(playbackBar.props('isWaveformDisplayed')).toBeUndefined()
      expect(
        playbackBar.props('isShowAnnotationsWhilePlaying')
      ).toBeUndefined()
      expect(annotationBar.props('isAnnotationsDisplayed')).toBeUndefined()
      expect(annotationBar.props('isOnionSkinOn')).toBeUndefined()
      expect(annotationBar.props('phone')).toBe(false)
      expect(
        wrapper.findComponent({ name: 'PlayerComparisonBar' }).exists()
      ).toBe(false)
      wrapper.unmount()

      wrapper = mountPlayer({
        stubs: { PlayerPlaybackBar: PlaybackBarWithSlot }
      })
      await flushPromises()
      delete window.matchMedia
      expect(
        wrapper.find('[title="playlists.actions.change_task_type"]').exists()
      ).toBe(false)
    })

    it('offers the playlist zip in the header to a client only', async () => {
      wrapper = mountPlayer({ isClient: true })
      await flushPromises()
      expect(zipLink().attributes('target')).toBe('_blank')
      wrapper.unmount()

      wrapper = mountPlayer()
      await flushPromises()
      expect(zipLink().exists()).toBe(false)
    })
  })

  describe('comment panel height', () => {
    // The panel is an async component: it mounts after the player has
    // sized its media once, as for a client, who gets it open on load.
    it('sizes a panel that mounts after the media', async () => {
      wrapper = mountPlayer({
        isClient: true,
        stubs: {
          TaskInfo: defineAsyncComponent(() =>
            Promise.resolve(withMethods(['focusCommentTextarea']))
          )
        }
      })
      // The first sizing reads the player root on the next tick.
      Object.defineProperty(wrapper.element, 'offsetHeight', {
        get: () => 600
      })
      await flushPromises()
      await flushPromises()

      expect(wrapper.find('.video-container').element.style.height).toBe(
        '600px'
      )
      expect(wrapper.find('.task-info-column').element.style.height).toBe(
        '600px'
      )
    })
  })

  // The temporary playlist leaves room for the margins of its modal, which
  // the browser does not show in full screen.
  describe('temporary playlist in full screen', () => {
    afterEach(() => {
      delete document.fullscreen
      resetFullScreen()
    })

    it('gives the media the whole screen', async () => {
      wrapper = mountPlayer({ props: { tempMode: true } })
      Object.defineProperty(wrapper.element, 'offsetHeight', {
        get: () => window.innerHeight
      })
      await flushPromises()

      Object.defineProperty(document, 'fullscreen', {
        configurable: true,
        value: true
      })
      setFullScreenElement(wrapper.element)
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await flushPromises()

      expect(wrapper.find('.video-container').element.style.height).toBe(
        `${window.innerHeight}px`
      )
    })
  })

  describe('window resize', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    const mountPicture = async () => {
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'png' }],
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await flushPromises()
      // A 1920 x 1080 picture in an 800 x 450 player.
      const videoContainer = wrapper.find('.video-container').element
      const size = { width: 800, height: 450 }
      Object.defineProperties(videoContainer, {
        offsetWidth: { get: () => size.width },
        offsetHeight: { get: () => size.height }
      })
      const anchor = wrapper.find('.main-content-anchor').element
      return { canvas, size, anchor }
    }

    // The player handles one resize per 100 ms.
    const resize = async () => {
      window.dispatchEvent(new Event('resize'))
      await vi.advanceTimersByTimeAsync(200)
      await flushPromises()
    }

    it('leaves a note being typed', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const { canvas } = await mountPicture()
      canvas.getActiveObject.mockReturnValue({ isEditing: true })
      canvas.clear.mockClear()

      await resize()

      expect(canvas.clear).not.toHaveBeenCalled()
    })

    it('keeps the overlay on the picture while a note is typed', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      const { canvas, size, anchor } = await mountPicture()
      await resize()
      const before = anchor.style.width
      canvas.getActiveObject.mockReturnValue({ isEditing: true })
      size.height = 225

      await vi.advanceTimersByTimeAsync(200)
      await resize()

      expect([before, anchor.style.width]).toEqual(['800px', '400px'])
    })
  })

  // Reloading the canvas under a note being typed ended the typing.
  describe('annotation updates', () => {
    const textareas = []

    afterEach(() => {
      textareas.splice(0).forEach(textarea => textarea.remove())
    })

    const emitAnnotationUpdate = async ({
      isEditing = false,
      isFocused = false
    } = {}) => {
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'png' }],
        previewFileMap: new Map([['preview-1', { id: 'preview-1' }]]),
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await flushPromises()
      const store = wrapper.vm.$store
      store.dispatch.mockImplementation(type =>
        Promise.resolve(
          type === 'refreshPreview'
            ? {
                id: 'preview-1',
                annotations: [{ time: 0, drawing: { objects: [] } }]
              }
            : undefined
        )
      )
      const [, onAnnotationUpdate] = store.$socket.on.mock.calls.find(
        ([event]) => event === 'preview-file:annotation-update'
      )
      // fabric types into a hidden textarea, focused while the note is typed.
      const hiddenTextarea = document.createElement('textarea')
      textareas.push(hiddenTextarea)
      document.body.appendChild(hiddenTextarea)
      if (isFocused) hiddenTextarea.focus()
      canvas.getActiveObject.mockReturnValue(
        isEditing ? { isEditing, hiddenTextarea } : null
      )
      canvas.clear.mockClear()

      onAnnotationUpdate({
        preview_file_id: 'preview-1',
        updated_at: '2026-11-03T10:00:00'
      })
      await flushPromises()
      return canvas
    }

    it('reloads the drawings another user saved', async () => {
      const canvas = await emitAnnotationUpdate()

      expect(canvas.clear).toHaveBeenCalled()
    })

    it('leaves a note being typed', async () => {
      const canvas = await emitAnnotationUpdate({
        isEditing: true,
        isFocused: true
      })

      expect(canvas.clear).not.toHaveBeenCalled()
    })

    // fabric keeps a note in editing when the user clicks outside the
    // canvas, into the comment box for instance.
    it('reloads under a note left in editing', async () => {
      const canvas = await emitAnnotationUpdate({ isEditing: true })

      expect(canvas.clear).toHaveBeenCalled()
    })
  })

  describe('review room pan/zoom', () => {
    const socketHandler = event => {
      const [, handler] = wrapper.vm.$store.$socket.on.mock.calls.find(
        ([name]) => name === event
      )
      return handler
    }

    it('moves the annotation overlays with a remote pan/zoom', async () => {
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'mp4' }]
      })
      await flushPromises()
      socketHandler('preview-room:room-people-updated')({ people: ['user-1'] })
      socketHandler('preview-room:panzoom-changed')({
        playlist_id: 'playlist-1',
        data: { local_id: 'other', user_id: 'user-2', x: 10, y: 20, zoom: 2 }
      })
      await flushPromises()
      const canvases = wrapper.findAllComponents({ name: 'AnnotationCanvas' })
      expect(canvases.length).toBeGreaterThan(0)
      canvases.forEach(canvas => {
        expect(canvas.props('panzoomTransform')).toEqual({
          x: 10,
          y: 20,
          scale: 2
        })
      })
    })

    it.each([
      ['mp4', 'raw-player'],
      ['png', 'picture-player']
    ])(
      'replays remote pan/zoom when the %s viewer becomes ready',
      async (extension, viewerRef) => {
        wrapper = mountPlayer({
          entities: [
            { ...entity, preview_file_extension: extension },
            {
              id: 'shot-2',
              preview_file_id: 'preview-2',
              preview_file_extension: extension
            }
          ]
        })
        await flushPromises()
        const viewer = wrapper.findComponent({ ref: viewerRef })
        const setPanZoom = vi.spyOn(viewer.vm, 'setPanZoom')
        socketHandler('preview-room:room-people-updated')({
          people: ['user-1']
        })
        socketHandler('preview-room:panzoom-changed')({
          playlist_id: 'playlist-1',
          data: { local_id: 'other', user_id: 'user-2', x: 10, y: 20, zoom: 2 }
        })
        await flushPromises()
        // The call before readiness is a no-op in the real viewer.
        setPanZoom.mockClear()
        viewer.vm.$emit('panzoom-ready')
        await flushPromises()
        expect(setPanZoom).toHaveBeenCalledExactlyOnceWith(10, 20, 2)
        expect(wrapper.vm.$store.$socket.emit).not.toHaveBeenCalledWith(
          'preview-room:panzoom-changed',
          expect.anything()
        )
        // The transform is cleared by the entity change: a ready
        // notification from the next viewer replays nothing.
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(
            button =>
              button.attributes('title') === 'playlists.actions.next_shot'
          )
          .vm.$emit('click')
        await flushPromises()
        setPanZoom.mockClear()
        viewer.vm.$emit('panzoom-ready')
        await flushPromises()
        expect(setPanZoom).not.toHaveBeenCalled()
      }
    )
  })

  // A switch of entry wipes the canvas once the new media renders.
  describe('drawing of a paused movie', () => {
    const movies = ['shot-1', 'shot-2'].map((id, index) => ({
      ...entity,
      id,
      preview_file_id: `preview-${index + 1}`,
      preview_file_extension: 'mp4'
    }))
    const drawnSecond = [
      movies[0],
      { ...movies[1], preview_file_annotations: [drawing(0, 'stroke')] }
    ]

    const mountDrawn = async entities => {
      const canvas = createFakeCanvas()
      wrapper = mountPlayer({
        entities,
        stubs: { AnnotationCanvas: mainCanvasStub(canvas) }
      })
      await flushPromises()
      return canvas
    }

    const playbackBar = () =>
      wrapper.findComponent({ name: 'PlayerPlaybackBar' })

    // A movie already loaded brings no drawing back: in a playlist of two
    // movies, both decoders hold them.
    it('draws the frame of the entry reached', async () => {
      const canvas = await mountDrawn(drawnSecond)

      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button => button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      await flushPromises()

      expect(shownIds(canvas)).toEqual(['stroke'])
    })

    // A drawing shows while playing only with its option, frame by frame.
    it('draws nothing once playback moves on', async () => {
      const canvas = await mountDrawn(drawnSecond)
      const viewer = wrapper.findComponent({ ref: 'raw-player' })
      viewer.vm.isPlaying = true
      playbackBar().vm.$emit('play-pause-clicked')
      await flushPromises()

      viewer.vm.$emit('entity-change', 1)
      await flushPromises()

      expect(playbackBar().props('isPlaying')).toBe(true)
      expect(shownIds(canvas)).toEqual([])
    })

    // In full screen with the strip and the comments folded, the bars hide
    // 2 s after the mouse stops, and the media takes their room.
    describe('in full screen', () => {
      afterEach(() => {
        vi.useRealTimers()
        resetFullScreen()
        delete document.fullscreen
      })

      const mountFullScreen = async () => {
        const canvas = await mountDrawn([drawnSecond[1]])
        // jsdom has no full screen
        Object.defineProperty(document, 'fullscreen', {
          configurable: true,
          value: true
        })
        setFullScreenElement(wrapper.element)
        wrapper.element.dispatchEvent(new Event('fullscreenchange'))
        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(
            button =>
              button.attributes('title') === 'playlists.actions.entity_list'
          )
          .vm.$emit('click')
        await flushPromises()
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        return canvas
      }

      const hideBars = async () => {
        wrapper.element.dispatchEvent(new MouseEvent('mousemove'))
        await vi.advanceTimersByTimeAsync(2000)
      }

      it('draws the paused frame again once the bars hide', async () => {
        const canvas = await mountFullScreen()

        await hideBars()

        expect(shownIds(canvas)).toEqual(['stroke'])
      })

      it('draws it again once the bars show', async () => {
        const canvas = await mountFullScreen()
        await hideBars()

        wrapper.element.dispatchEvent(new MouseEvent('mousemove'))
        await vi.advanceTimersByTimeAsync(0)

        expect(shownIds(canvas)).toEqual(['stroke'])
      })

      it('draws nothing on a playing movie', async () => {
        const canvas = await mountFullScreen()
        wrapper.findComponent({ ref: 'raw-player' }).vm.isPlaying = true
        playbackBar().vm.$emit('play-pause-clicked')
        await vi.advanceTimersByTimeAsync(0)

        await hideBars()

        expect(playbackBar().props('isPlaying')).toBe(true)
        expect(shownIds(canvas)).toEqual([])
      })

      it('leaves a note being typed', async () => {
        const canvas = await mountFullScreen()
        canvas.getActiveObject.mockReturnValue({ isEditing: true })
        canvas.clear.mockClear()

        await hideBars()

        expect(canvas.clear).not.toHaveBeenCalled()
      })
    })

    describe('once its movie loads', () => {
      afterEach(() => {
        vi.useRealTimers()
      })

      const drawnFirst = [
        {
          ...movies[0],
          preview_file_annotations: [drawing(0, 'start'), drawing(1.2, 'later')]
        },
        movies[1]
      ]

      // Like the real one, the movie stands a hair past the start of its
      // frame.
      const loadMovieAt = (frame, fps = 25) => {
        const viewer = wrapper.findComponent({ ref: 'raw-player' }).vm
        viewer.getCurrentFrame = () => frame
        viewer.getCurrentTimeRaw = () => frame / fps + 0.001
        const setCurrentFrame = vi.spyOn(viewer, 'setCurrentFrame')
        viewer.$emit('video-loaded')
        return setCurrentFrame
      }

      it('draws the first frame of a movie at its start', async () => {
        const canvas = await mountDrawn(drawnFirst)

        loadMovieAt(0)
        await flushPromises()

        expect(shownIds(canvas)).toEqual(['start'])
      })

      // The decoder that preloads the next movie tells it too.
      it('stays on the frame the movie stands on', async () => {
        const canvas = await mountDrawn(drawnFirst)

        const setCurrentFrame = loadMovieAt(30)
        await flushPromises()

        expect(shownIds(canvas)).toEqual(['later'])
        expect(setCurrentFrame).not.toHaveBeenCalledWith(0)
      })

      // A drawing sits on its frame times 1/fps rounded to 4 decimals: deep
      // in a 24 fps movie, that time drifts more than half a frame from the
      // movie's.
      it('draws the frame of a 24 fps movie deep in it', async () => {
        const at = frame => Math.round(frame * 0.0417 * 10000) / 10000
        const canvas = await mountDrawn([
          {
            ...movies[0],
            fps: '24',
            preview_file_annotations: [
              drawing(at(699), 'before'),
              drawing(at(700), 'on')
            ]
          },
          movies[1]
        ])

        loadMovieAt(700, 24)
        await flushPromises()

        expect(shownIds(canvas)).toEqual(['on'])
      })

      // An older drawing can hold the raw time of the movie.
      it.each([
        ['25', 1.21],
        ['60', 0.505]
      ])(
        'draws a drawing saved on an unrounded time of its frame at %s fps',
        async (fps, time) => {
          const canvas = await mountDrawn([
            {
              ...movies[0],
              fps,
              preview_file_annotations: [drawing(time, 'raw')]
            },
            movies[1]
          ])

          loadMovieAt(30, Number(fps))
          await flushPromises()

          expect(shownIds(canvas)).toEqual(['raw'])
        }
      )

      // Chromium can stand a new list a frame before its start, and strokes
      // drawn then were saved on that time.
      it.each([
        ['25', -0.04],
        ['60', -0.0167]
      ])(
        'draws a stroke saved before the start on the first frame at %s fps',
        async (fps, time) => {
          const canvas = await mountDrawn([
            {
              ...movies[0],
              fps,
              preview_file_annotations: [drawing(time, 'before')]
            },
            movies[1]
          ])

          const setCurrentFrame = loadMovieAt(0, Number(fps))
          await flushPromises()

          expect(shownIds(canvas)).toEqual(['before'])
          expect(setCurrentFrame).not.toHaveBeenCalledWith(-1)
          expect(playbackBar().props('currentFrameLabel')).toBe('001')
        }
      )

      it('draws the first frame from before the start', async () => {
        const canvas = await mountDrawn(drawnFirst)
        wrapper.findComponent({ ref: 'raw-player' }).vm.$emit('frame-update', -1)

        wrapper
          .findComponent({ ref: 'main-annotation-canvas' })
          .vm.$emit('resized')
        await flushPromises()

        expect(shownIds(canvas)).toEqual(['start'])
      })

      // A frame lasts 0.0167 s at 60 fps.
      const at60 = frame => Math.round(frame * 0.0167 * 10000) / 10000
      const drawnOn31 = [
        {
          ...movies[0],
          fps: '60',
          preview_file_annotations: [drawing(at60(31), 'next')]
        },
        movies[1]
      ]

      it('draws nothing on the frame before a drawn one at 60 fps', async () => {
        const canvas = await mountDrawn(drawnOn31)

        const setCurrentFrame = loadMovieAt(30, 60)
        await flushPromises()

        expect(shownIds(canvas)).toEqual([])
        expect(setCurrentFrame).not.toHaveBeenCalled()
      })

      // The composable saves the objects the canvas holds, which a clear
      // takes away.
      const mountDrawing = async entities => {
        const objects = []
        const canvas = {
          ...createFakeCanvas(),
          _objects: objects,
          add: vi.fn(object => objects.push(object)),
          clear: vi.fn(() => objects.splice(0)),
          getObjects: () => objects
        }
        wrapper = mountPlayer({
          entities,
          stubs: { AnnotationCanvas: mainCanvasStub(canvas) }
        })
        await flushPromises()
        return canvas
      }

      const drawStroke = (canvas, id) => {
        const fields = drawing(0, id).drawing.objects[0]
        const stroke = {
          ...fields,
          set(key, value) {
            if (typeof key === 'object') Object.assign(this, key)
            else this[key] = value
          },
          setControlsVisibility: () => {},
          toJSON: () => ({ ...fields })
        }
        canvas._objects.push(stroke)
        canvas.fire('object:added', { target: stroke })
        canvas.isDrawingMode = true
        canvas.fire('mouse:up', {})
      }

      it('leaves the drawing of the next frame on it at 60 fps', async () => {
        const canvas = await mountDrawing(drawnOn31)
        wrapper.findComponent({ ref: 'raw-player' }).vm.$emit('frame-update', 30)
        drawStroke(canvas, 'drawn-on-30')
        await flushPromises()

        loadMovieAt(31, 60)
        await flushPromises()

        expect(shownIds(canvas)).toEqual(['next'])
        expect(wrapper.vm.$store.commit).toHaveBeenCalledWith(
          'ADD_ANNOTATION',
          expect.objectContaining({
            annotation: expect.objectContaining({ time: at60(30) })
          })
        )
      })

      // Chromium can stand a new list a frame before its start: the stroke
      // goes to the first frame, where the player keeps its own copy.
      it('saves a stroke drawn before the start on the first frame', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        const canvas = await mountDrawing(movies)
        wrapper.findComponent({ ref: 'raw-player' }).vm.$emit('frame-update', -1)

        drawStroke(canvas, 'drawn-before')
        // The changes go out 3 s after the first one.
        await vi.advanceTimersByTimeAsync(3000)

        const [{ additions }] = wrapper.emitted('annotation-changed').at(-1)
        expect(additions).toEqual([
          expect.objectContaining({ time: 0, frame: 1 })
        ])
      })

      it('draws nothing on a playing movie', async () => {
        const canvas = await mountDrawn(drawnFirst)
        wrapper.findComponent({ ref: 'raw-player' }).vm.isPlaying = true
        playbackBar().vm.$emit('play-pause-clicked')
        await flushPromises()

        loadMovieAt(30)
        await flushPromises()

        expect(playbackBar().props('isPlaying')).toBe(true)
        expect(shownIds(canvas)).toEqual([])
      })

      it('leaves a note being typed', async () => {
        const canvas = await mountDrawn(drawnFirst)
        canvas.getActiveObject.mockReturnValue({ isEditing: true })
        canvas.clear.mockClear()

        loadMovieAt(30)
        await flushPromises()

        expect(canvas.clear).not.toHaveBeenCalled()
      })
    })
  })

  describe('on a phone', () => {
    const PORTRAIT = '(max-width: 768px)'
    const LANDSCAPE = '(max-height: 500px) and (orientation: landscape)'
    let mediaLists = {}

    const stubPhone = ({ portrait = false, landscape = false } = {}) => {
      const matches = { [PORTRAIT]: portrait, [LANDSCAPE]: landscape }
      mediaLists = {}
      window.matchMedia = query => {
        const listeners = []
        mediaLists[query] = {
          matches: Boolean(matches[query]),
          listeners,
          addEventListener: (name, listener) => listeners.push(listener),
          removeEventListener: () => {}
        }
        return mediaLists[query]
      }
    }

    const movie = { ...entity, preview_file_extension: 'mp4' }
    const mountTemp = (options = {}) =>
      mountPlayer({
        entities: [movie],
        ...options,
        props: { tempMode: true, ...options.props }
      })

    // The file controls live in the extra-controls slot of the bar.
    const PlaybackBarWithSlot = {
      name: 'PlayerPlaybackBar',
      template: '<div><slot name="extra-controls" /></div>',
      props: { isHd: Boolean, phone: Boolean }
    }

    afterEach(() => {
      delete window.matchMedia
      vi.useRealTimers()
    })

    it('shows the comments and plays the low definition', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp({ organisation: { hd_by_default: true } })
      await flushPromises()
      expect(wrapper.find('.task-info-column').isVisible()).toBe(true)
      expect(
        wrapper.findComponent({ name: 'PlayerPlaybackBar' }).props('isHd')
      ).toBe(false)
    })

    it('passes the phone mode to the bars', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp()
      await flushPromises()
      expect(
        wrapper.findComponent({ name: 'PlayerPlaybackBar' }).props('phone')
      ).toBe(true)
      expect(
        wrapper.findComponent({ name: 'PlayerAnnotationBar' }).props('phone')
      ).toBe(true)
      expect(wrapper.classes()).toContain('phone')
    })

    // its comments are open, and its bar has the entity buttons to fit
    it('keeps the comments toggle off the bar of a temporary playlist', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp()
      await flushPromises()
      expect(
        wrapper
          .findComponent({ name: 'PlayerAnnotationBar' })
          .props('showCommentsButton')
      ).toBe(false)
    })

    it('drops the comparison and the save', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp({ props: { canSave: true } })
      await flushPromises()
      expect(wrapper.findComponent({ name: 'PlayerComparisonBar' }).exists()).toBe(
        false
      )
      expect(wrapper.find('[icon="save"]').exists()).toBe(false)
    })

    it('keeps the file controls of a multi-file version', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp({
        entities: [{ ...movie, preview_file_previews: [{ id: 'preview-2' }] }],
        stubs: { PlayerPlaybackBar: PlaybackBarWithSlot }
      })
      await flushPromises()
      expect(wrapper.find('[icon="left"]').exists()).toBe(true)
      expect(wrapper.find('[icon="right"]').exists()).toBe(true)
    })

    it('drops the separators of the bar on a phone', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp({
        stubs: { PlayerPlaybackBar: PlaybackBarWithSlot }
      })
      await flushPromises()
      expect(wrapper.find('.playlist-footer .separator').exists()).toBe(false)
    })

    it('hides the entity strip in landscape', async () => {
      stubPhone({ landscape: true })
      wrapper = mountTemp()
      await flushPromises()
      expect(wrapper.find('.playlisted-entities').classes()).toContain('hidden')
      expect(wrapper.classes()).toEqual(
        expect.arrayContaining(['phone', 'phone-landscape'])
      )
    })

    describe('media height', () => {
      const mediaHeight = () =>
        wrapper.find('.video-container').element.style.height
      const RESIZE_WAIT = 350

      beforeEach(() => {
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(
          360
        )
      })

      it('sizes the media from the width in portrait', async () => {
        stubPhone({ portrait: true })
        wrapper = mountTemp()
        await flushPromises()
        expect(mediaHeight()).toBe('203px')
      })

      it('keeps the media height when the keyboard opens', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        stubPhone({ portrait: true })
        wrapper = mountTemp()
        await flushPromises()
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(
          720
        )
        window.dispatchEvent(new Event('resize'))
        await vi.advanceTimersByTimeAsync(RESIZE_WAIT)
        await flushPromises()
        expect(mediaHeight()).toBe('203px')
      })

      it('resizes the media when the strip opens in landscape', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
        stubPhone({ landscape: true })
        wrapper = mountTemp()
        await flushPromises()
        const innerHeight = window.innerHeight
        window.innerHeight = 500
        await wrapper.find('[icon="film"]').trigger('click')
        await vi.advanceTimersByTimeAsync(RESIZE_WAIT)
        await flushPromises()
        expect(mediaHeight()).toBe('500px')
        window.innerHeight = innerHeight
      })

      it('resizes the media and folds the strip on a rotation', async () => {
        stubPhone({ portrait: true })
        wrapper = mountTemp()
        await flushPromises()
        mediaLists[LANDSCAPE].matches = true
        mediaLists[LANDSCAPE].listeners.forEach(listener =>
          listener({ matches: true })
        )
        await flushPromises()
        expect(mediaHeight()).toBe(`${window.innerHeight}px`)
        expect(wrapper.find('.playlisted-entities').classes()).toContain(
          'hidden'
        )
      })
    })

    describe('full screen', () => {
      const fullScreenButton = () =>
        wrapper.find('[title="playlists.actions.fullscreen"]')
      // v-show writes the inline display: jsdom computes a detached
      // element as hidden after a toggle
      const isPanelShown = () =>
        wrapper.find('.task-info-column').element.style.display !== 'none'

      it('offers the full screen in both orientations', async () => {
        stubPhone({ portrait: true })
        wrapper = mountTemp()
        await flushPromises()
        expect(fullScreenButton().exists()).toBe(true)
        wrapper.unmount()

        stubPhone({ landscape: true })
        wrapper = mountTemp()
        await flushPromises()
        expect(fullScreenButton().exists()).toBe(true)
      })

      it('gives the media the whole height in portrait', async () => {
        stubPhone({ portrait: true })
        vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(
          360
        )
        wrapper = mountTemp()
        await flushPromises()
        await fullScreenButton().trigger('click')
        await flushPromises()
        expect(wrapper.classes()).toContain('phone-full-screen')
        expect(isPanelShown()).toBe(false)
        expect(wrapper.find('.video-container').element.style.height).toBe(
          `${window.innerHeight}px`
        )
      })

      it('goes full screen in the page', async () => {
        stubPhone({ landscape: true })
        wrapper = mountTemp()
        await flushPromises()

        await fullScreenButton().trigger('click')
        expect(wrapper.classes()).toContain('phone-full-screen')
        expect(isPanelShown()).toBe(false)

        await fullScreenButton().trigger('click')
        expect(wrapper.classes()).not.toContain('phone-full-screen')
        expect(isPanelShown()).toBe(true)
      })

      // a small tablet is a phone in portrait only: past 768px the button
      // asks the browser for the full screen, and no longer leaves this one
      it('leaves the full screen when the screen is no longer a phone', async () => {
        stubPhone({ portrait: true })
        wrapper = mountTemp()
        await flushPromises()
        await fullScreenButton().trigger('click')
        expect(wrapper.classes()).toContain('phone-full-screen')

        mediaLists[PORTRAIT].matches = false
        mediaLists[PORTRAIT].listeners.forEach(listener =>
          listener({ matches: false })
        )
        await flushPromises()
        expect(wrapper.classes()).not.toContain('phone-full-screen')
        expect(isPanelShown()).toBe(true)
      })

      it('leaves the full screen on a rotation to portrait', async () => {
        stubPhone({ landscape: true })
        wrapper = mountTemp()
        await flushPromises()
        await fullScreenButton().trigger('click')

        mediaLists[LANDSCAPE].matches = false
        mediaLists[LANDSCAPE].listeners.forEach(listener =>
          listener({ matches: false })
        )
        mediaLists[PORTRAIT].matches = true
        mediaLists[PORTRAIT].listeners.forEach(listener =>
          listener({ matches: true })
        )
        await flushPromises()
        expect(wrapper.classes()).not.toContain('phone-full-screen')
        expect(isPanelShown()).toBe(true)
      })
    })

    it('hides the entity counter on a phone', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp()
      await flushPromises()
      expect(
        wrapper.find('[title="playlists.actions.entity_index"]').exists()
      ).toBe(false)
      expect(
        wrapper.find('[title="playlists.actions.next_shot"]').exists()
      ).toBe(true)
    })

    it('hides the assignees of the comment panel on a phone', async () => {
      stubPhone({ portrait: true })
      wrapper = mountTemp()
      await flushPromises()
      expect(
        wrapper.find('.task-info-column').attributes('show-assignees')
      ).toBe('false')
    })

    describe('on the playlist page', () => {
      it('lays the player out for a phone too', async () => {
        stubPhone({ portrait: true })
        wrapper = mountPlayer({ entities: [movie] })
        await flushPromises()
        expect(wrapper.classes()).toContain('phone')
        expect(
          wrapper.findComponent({ name: 'PlayerPlaybackBar' }).props('phone')
        ).toBe(true)
        expect(
          wrapper.findComponent({ name: 'PlayerAnnotationBar' }).props('phone')
        ).toBe(true)
      })

      // the page reads first: its comments wait behind the button of the bar
      it('opens the comments from the button of the bar', async () => {
        stubPhone({ portrait: true })
        wrapper = mountPlayer({ entities: [movie] })
        await flushPromises()
        const bar = wrapper.findComponent({ name: 'PlayerAnnotationBar' })
        const panel = () => wrapper.find('.task-info-column')
        expect(bar.props('showCommentsButton')).toBe(true)
        expect(panel().attributes('silent')).toBe('true')

        bar.vm.$emit('comment-clicked')
        await flushPromises()
        expect(panel().attributes('silent')).toBe('false')
        expect(bar.props('isCommentsHidden')).toBe(false)
      })

      it('drops the controls that change the playlist', async () => {
        stubPhone({ portrait: true })
        wrapper = mountPlayer({
          entities: [movie],
          stubs: { PlayerPlaybackBar: PlaybackBarWithSlot }
        })
        await flushPromises()
        expect(wrapper.find('[icon="check"]').exists()).toBe(false)
        expect(wrapper.find('[icon="download"]').exists()).toBe(false)
        expect(
          wrapper.findComponent({ name: 'PlayerComparisonBar' }).exists()
        ).toBe(false)
      })

      // The page folds at 768px: wider, a phone held in landscape gets the
      // desktop page, and the desktop player with it.
      it('keeps the desktop player on a wide landscape phone', async () => {
        stubPhone({ landscape: true })
        wrapper = mountPlayer({ entities: [movie] })
        await flushPromises()
        expect(wrapper.classes()).not.toContain('phone')
        expect(wrapper.classes()).not.toContain('phone-landscape')
      })

      // the topbar and the header of the page stay above the player
      it('fills its own box, not the window, in full screen', async () => {
        stubPhone({ portrait: true })
        vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(
          0
        )
        wrapper = mountPlayer({ entities: [movie] })
        await flushPromises()
        Object.defineProperty(wrapper.element, 'offsetHeight', {
          get: () => 420
        })
        await wrapper
          .find('[title="playlists.actions.fullscreen"]')
          .trigger('click')
        await flushPromises()
        expect(wrapper.classes()).toContain('phone-full-screen')
        expect(wrapper.find('.video-container').element.style.height).toBe(
          '420px'
        )
      })
    })

    // resetHeight clears the canvas: a resize must load the drawings again
    it('reloads the annotations after a resize on a phone', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      stubPhone({ portrait: true })
      const canvas = createFakeCanvas()
      wrapper = mountTemp({
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      await flushPromises()
      await vi.advanceTimersByTimeAsync(350)
      canvas.clear.mockClear()
      window.dispatchEvent(new Event('resize'))
      await vi.advanceTimersByTimeAsync(350)
      await flushPromises()
      expect(canvas.clear).toHaveBeenCalled()
    })

    it('lays the player out again when the window turns into a phone', async () => {
      stubPhone()
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(360)
      wrapper = mountTemp()
      await flushPromises()
      mediaLists[PORTRAIT].matches = true
      mediaLists[PORTRAIT].listeners.forEach(listener =>
        listener({ matches: true })
      )
      await flushPromises()
      expect(wrapper.find('.video-container').element.style.height).toBe(
        '203px'
      )
    })

    // detached v-show toggles fool isVisible: read the bound flags instead
    it('opens the comments when the window turns into a phone', async () => {
      stubPhone()
      wrapper = mountTemp()
      await flushPromises()
      const panel = () => wrapper.find('.task-info-column')
      expect(panel().attributes('silent')).toBe('true')
      mediaLists[PORTRAIT].matches = true
      mediaLists[PORTRAIT].listeners.forEach(listener =>
        listener({ matches: true })
      )
      await flushPromises()
      expect(panel().attributes('silent')).toBe('false')
      expect(panel().attributes('style') || '').not.toContain('display: none')
    })

    it('renders as today off a phone', async () => {
      stubPhone()
      wrapper = mountPlayer({
        entities: [movie],
        props: { canSave: true, tempMode: true }
      })
      await flushPromises()
      expect(wrapper.classes()).not.toContain('phone')
      expect(wrapper.findComponent({ name: 'PlayerComparisonBar' }).exists()).toBe(
        true
      )
      expect(
        wrapper.findComponent({ name: 'PlayerPlaybackBar' }).props('phone')
      ).toBe(false)
    })
  })

  // The panel to add entities belongs to the page, outside the full screen:
  // the button leaves the full screen to show it.
  describe('add button in full screen', () => {
    afterEach(() => {
      delete document.fullscreen
      delete document.exitFullscreen
    })

    it.each([
      [false, true],
      [true, false]
    ])(
      'leaves the full screen, panel already open %s, asks the panel %s',
      async (isAddingEntity, isAsked) => {
        document.exitFullscreen = vi.fn(() => Promise.resolve())
        wrapper = mountPlayer({ props: { isAddingEntity } })
        await flushPromises()
        // jsdom has no full screen
        Object.defineProperty(document, 'fullscreen', {
          configurable: true,
          value: true
        })
        wrapper.element.dispatchEvent(new Event('fullscreenchange'))
        await flushPromises()

        wrapper
          .findAllComponents({ name: 'ButtonSimple' })
          .find(button => button.attributes('icon') === 'plus')
          .vm.$emit('click')

        expect(document.exitFullscreen).toHaveBeenCalled()
        expect(Boolean(wrapper.emitted('show-add-entities'))).toBe(isAsked)
      }
    )

    // The full screen ends once the panel shows: the media gets sized while
    // the panel hides it.
    it('sizes the media again as the panel closes', async () => {
      wrapper = mountPlayer({ props: { isAddingEntity: true } })
      await flushPromises()
      const resetHeight = vi.spyOn(
        wrapper.findComponent({ ref: 'raw-player' }).vm,
        'resetHeight'
      )

      await wrapper.setProps({ isAddingEntity: false })
      await flushPromises()

      expect(resetHeight).toHaveBeenCalled()
    })
  })

  // Shift+Tab goes from the player to a comment box. The browser shows the
  // player alone in full screen: a box of the page behind it, like the task
  // panel under a temporary playlist, would take the keys out of sight.
  describe('Shift+Tab', () => {
    let pageForm = null

    const goFullScreen = async () => {
      // jsdom has no full screen
      Object.defineProperty(document, 'fullscreen', {
        configurable: true,
        value: true
      })
      setFullScreenElement(wrapper.element)
      wrapper.element.dispatchEvent(new Event('fullscreenchange'))
      await flushPromises()
    }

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

    const isPanelShown = () =>
      wrapper.find('.task-info-column').element.style.display !== 'none'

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
    // app of its own: a second mount would swap the stubs of the player. Its
    // container tells what it holds: one holding the player stands for the
    // temporary playlist modal. Its parent is the player in full screen, the
    // page out of it.
    let closeModal = null
    const openModalHost = ({ container = null, parent = document.body } = {}) => {
      const element = parent.appendChild(document.createElement('div'))
      const app = createApp({
        setup: () => {
          useModal(ref(true), vi.fn(), container)
          return () => h('div', { class: 'modal' }, [h('button', 'Cancel')])
        }
      })
      app.mount(element)
      closeModal = () => {
        app.unmount()
        element.remove()
      }
      return flushPromises()
    }

    afterEach(() => {
      delete document.fullscreen
      resetFullScreen()
      pageForm?.remove()
      pageForm = null
      wrapper?.unmount()
      wrapper = null
      closeModal?.()
      closeModal = null
    })

    // The closed panel still holds its box, hidden.
    it('opens its comments in full screen, not a box of the page', async () => {
      const pageBox = addPageBox()
      wrapper = mountPlayer({
        stubs: {
          TaskInfo: {
            ...withMethods(['focusCommentTextarea']),
            template: '<div><div class="add-comment"><textarea /></div></div>'
          }
        }
      })
      await flushPromises()
      const focusCommentTextarea = vi.spyOn(
        wrapper.findComponent({ ref: 'task-info' }).vm,
        'focusCommentTextarea'
      )
      await goFullScreen()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement).not.toBe(pageBox)
      expect(isPanelShown()).toBe(true)
      expect(focusCommentTextarea).toHaveBeenCalled()
    })

    it('focuses the box of its open comments in full screen', async () => {
      const pageBox = addPageBox()
      wrapper = mountPlayer({
        stubs: {
          TaskInfo: {
            ...withMethods(['focusCommentTextarea']),
            template: '<div><div class="add-comment"><textarea /></div></div>'
          }
        }
      })
      await flushPromises()
      await goFullScreen()
      pressShiftTab()
      await flushPromises()
      expect(isPanelShown()).toBe(true)
      const panelBox = wrapper
        .findComponent({ ref: 'task-info' })
        .find('textarea').element
      // Shown with its comments: jsdom lays nothing out.
      Object.defineProperty(panelBox, 'offsetParent', { value: wrapper.element })
      const focus = vi.spyOn(panelBox, 'focus')

      const event = pressShiftTab()

      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement).not.toBe(pageBox)
      expect(focus).toHaveBeenCalled()
    })

    // In full screen, a modal over the player sits in it, like the save form
    // of a temporary playlist, and keeps its own Shift+Tab.
    it('leaves Shift+Tab to a modal over it', async () => {
      wrapper = mountPlayer()
      await flushPromises()
      await goFullScreen()
      await openModalHost({ parent: wrapper.element })

      pressShiftTab()
      await flushPromises()

      expect(isPanelShown()).toBe(false)
    })

    // A modal of the page keeps its own Shift+Tab too: its trap wraps the key
    // to its last button.
    it('leaves Shift+Tab to a modal of the page out of full screen', async () => {
      const pageBox = addPageBox()
      wrapper = mountPlayer()
      await flushPromises()
      await openModalHost()

      pressShiftTab()
      await flushPromises()

      expect(document.activeElement).not.toBe(pageBox)
      expect(document.activeElement).toBe(
        document.querySelector('.modal button')
      )
    })

    it('keeps Shift+Tab in a modal holding it, in full screen', async () => {
      wrapper = mountPlayer()
      await flushPromises()
      await goFullScreen()
      await openModalHost({ container: ref(wrapper.element.parentElement) })

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(true)
      expect(isPanelShown()).toBe(true)
    })

    // Like the comments button, which an artist does not get.
    it('leaves the comments closed for an artist who may not annotate', async () => {
      wrapper = mountPlayer({ isArtist: true, isManager: false })
      await flushPromises()
      await goFullScreen()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(false)
      expect(isPanelShown()).toBe(false)
    })

    // Commenting is a right of its own.
    it('opens the comments of a preview a supervisor may not annotate', async () => {
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_files: { 'tt-comp': [{ id: 'preview-1' }] } }],
        isManager: false,
        isSupervisor: true,
        taskTypeMap: new Map([['tt-comp', { id: 'tt-comp', department_id: 'comp' }]]),
        user: { id: 'user-1', timezone: 'Europe/Paris', departments: ['anim'] }
      })
      await flushPromises()
      await goFullScreen()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(true)
      expect(isPanelShown()).toBe(true)
    })

    // A temporary playlist can mix productions.
    it('opens the comments of a preview an artist may annotate elsewhere', async () => {
      wrapper = mountPlayer({
        entities: [
          {
            ...entity,
            preview_file_task_id: 'task-2',
            preview_files: { 'tt-anim': [{ id: 'preview-1' }] }
          }
        ],
        isArtist: true,
        isManager: false,
        roleForProduction: productionId =>
          productionId === 'production-2' ? 'supervisor' : 'user',
        taskMap: new Map([
          [
            'task-2',
            { id: 'task-2', project_id: 'production-2', task_type_id: 'tt-anim' }
          ]
        ]),
        taskTypeMap: new Map([['tt-anim', { id: 'tt-anim', department_id: 'anim' }]]),
        user: { id: 'user-1', timezone: 'Europe/Paris', departments: ['anim'] }
      })
      await flushPromises()
      const bar = wrapper.findComponent({ name: 'PlayerAnnotationBar' })
      expect(bar.props('readOnly')).toBe(false)
      expect(bar.props('canComment')).toBe(false)
      await goFullScreen()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(true)
      expect(isPanelShown()).toBe(true)
    })

    // Like the comments button, which the full mode of a build hides.
    it('leaves the comments closed in full mode', async () => {
      wrapper = mountPlayer()
      await flushPromises()
      wrapper.vm.isFullMode = true
      await goFullScreen()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(false)
      expect(isPanelShown()).toBe(false)
    })

    // A box posting its comment is disabled: Shift+Tab goes past it.
    it('focuses the comment box of the page out of full screen', async () => {
      addPageBox({ disabled: true })
      const pageBox = addPageBox()
      wrapper = mountPlayer()
      await flushPromises()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(pageBox)
    })

    it('leaves the comments closed out of full screen', async () => {
      wrapper = mountPlayer()
      await flushPromises()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(false)
      expect(isPanelShown()).toBe(false)
    })

    // Like the panel of an entity without a task, the stub holds no box.
    it('keeps the comments open when they hold no box', async () => {
      wrapper = mountPlayer()
      await flushPromises()
      await goFullScreen()
      pressShiftTab()
      await flushPromises()

      const event = pressShiftTab()
      await flushPromises()

      expect(event.defaultPrevented).toBe(false)
      expect(isPanelShown()).toBe(true)
    })
  })

  describe('switching the annotation tool', () => {
    let canvas, destroy
    const onError = vi.fn()

    const press = key =>
      window.dispatchEvent(new KeyboardEvent('keydown', { key }))
    // A finger on the toolbar, while the mouse is down on the canvas.
    const click = (...event) => {
      tapFinger()
      wrapper.findComponent({ name: 'PlayerAnnotationBar' }).vm.$emit(...event)
    }
    const send = (type, x, y) =>
      canvas.upperCanvasEl.dispatchEvent(mousePointer(type, x, y))

    beforeEach(async () => {
      ;({ canvas, destroy } = createFabricCanvas())
      window.addEventListener('error', onError)
      wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_extension: 'png' }],
        stubs: { AnnotationCanvas: mainCanvasStub(canvas) }
      })
      await flushPromises()
    })

    afterEach(() => {
      window.removeEventListener('error', onError)
      onError.mockClear()
      wrapper.unmount()
      wrapper = null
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
      ['a button picks the text', () => click('type-clicked')],
      ['a button turns the laser on', () => click('update:isLaserModeOn', true)]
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
      window.dispatchEvent(
        new KeyboardEvent('keydown', { code: key, key, ...modifiers })
      )
    const send = (type, x, y) =>
      canvas.upperCanvasEl.dispatchEvent(mousePointer(type, x, y))
    const strip = () => wrapper.findAllComponents({ name: 'PlaylistedEntity' })
    const savedEdits = () =>
      (wrapper.emitted('annotation-changed') || []).flatMap(
        ([{ preview: { id }, additions, updates, deletions }]) => [
          ...additions.map(({ time }) => ['drawn', id, time]),
          ...updates.map(({ time }) => ['erased', id, time]),
          ...deletions.map(({ time }) => ['deleted', id, time])
        ]
      )

    // The state another viewer of the room sends.
    const updateRoom = state => {
      const handle = (event, data) =>
        wrapper.vm.$store.$socket.on.mock.calls.find(
          ([name]) => name === `preview-room:${event}`
        )[1](data)
      handle('room-people-updated', { people: ['user-1', 'user-2'] })
      handle('room-updated', {
        playlist_id: playlist.id,
        local_id: 'other',
        user_id: 'user-2',
        is_playing: false,
        ...state
      })
    }

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      ;({ canvas, destroy } = createFabricCanvas())
    })

    afterEach(() => {
      wrapper.unmount()
      wrapper = null
      destroy()
      vi.useRealTimers()
    })

    const mountDrawing = async (entities, taskMap) => {
      wrapper = mountPlayer({
        entities,
        taskMap,
        stubs: { AnnotationCanvas: mainCanvasStub(canvas) }
      })
      await flushPromises()
      const rawPlayer = wrapper.findComponent({ ref: 'raw-player' }).vm
      const showFrame = frame => rawPlayer.$emit('frame-update', frame)
      rawPlayer.setCurrentFrame = showFrame
      rawPlayer.goNextFrame = () => showFrame(101)
      rawPlayer.goPreviousFrame = () => showFrame(99)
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

    // A timecode of the comments: the drawing of the frame left stayed over a
    // frame without one.
    it('shows nothing of the frame left on a timecode', async () => {
      await mountDrawing(
        [
          {
            ...entity,
            preview_file_extension: 'mp4',
            preview_file_duration: 10,
            preview_file_task_id: 'task-1',
            preview_files: {
              'tt-anim': [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
            },
            preview_file_annotations: [note(2), note(4, 'shown')]
          }
        ],
        new Map([['task-1', { id: 'task-1', task_type_id: 'tt-anim' }]])
      )
      wrapper
        .findComponent({ ref: 'video-progress' })
        .vm.$emit('progress-changed', 100)
      await flushPromises()
      expect(canvas.getObjects().map(({ id }) => id)).toEqual(['shown'])

      wrapper
        .findComponent({ ref: 'task-info' })
        .vm.$emit('time-code-clicked', { versionRevision: '1', frame: 30 })
      vi.advanceTimersByTime(100)
      await flushPromises()

      expect(canvas.getObjects()).toEqual([])
    })

    // Past the end, the player goes to the last frame.
    it('shows the drawing of the last frame on a timecode past the end', async () => {
      await mountDrawing(
        [
          {
            ...entity,
            preview_file_extension: 'mp4',
            preview_file_duration: 10,
            preview_file_task_id: 'task-1',
            preview_files: {
              'tt-anim': [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
            },
            preview_file_annotations: [note(4, 'left'), note(9.96, 'shown')]
          }
        ],
        new Map([['task-1', { id: 'task-1', task_type_id: 'tt-anim' }]])
      )
      wrapper
        .findComponent({ ref: 'video-progress' })
        .vm.$emit('progress-changed', 100)
      await flushPromises()
      expect(canvas.getObjects().map(({ id }) => id)).toEqual(['left'])

      wrapper
        .findComponent({ ref: 'task-info' })
        .vm.$emit('time-code-clicked', { versionRevision: '1', frame: 300 })
      vi.advanceTimersByTime(100)
      await flushPromises()

      expect(canvas.getObjects().map(({ id }) => id)).toEqual(['shown'])
    })

    const tools = [
      ['drawn', 'd'],
      ['erased', 'e']
    ]

    // Two shots, the first with a second file and a former version.
    const version = { id: 'old', extension: 'png', task_id: 'task-1' }
    const pictures = () => [
      {
        ...entity,
        preview_file_extension: 'png',
        preview_file_annotations: [note(0, 'first')],
        preview_file_previews: [
          { id: 'file-2', extension: 'png', annotations: [note(0, 'other')] }
        ],
        preview_files: {
          'tt-anim': [
            { id: 'preview-1', extension: 'png', previews: [] },
            { ...version, annotations: [note(0, 'other')], previews: [] }
          ]
        }
      },
      {
        id: 'shot-2',
        preview_file_id: 'preview-2',
        preview_file_extension: 'png',
        preview_file_annotations: [note(0, 'other')]
      }
    ]
    const anotherVersion = [
      'another version',
      () =>
        strip()[0].vm.$emit('preview-changed', {
          entity: { id: 'shot-1' },
          previewFile: pictures()[0].preview_files['tt-anim'][1],
          previousPreviewFileId: 'preview-1'
        })
    ]
    const otherPictures = [
      anotherVersion,
      ['the next file', () => press('k', { altKey: true })],
      ['a shot picked in the strip', () => strip()[1].vm.$emit('play-click', 1)],
      [
        'a click on the timeline of the playlist',
        () =>
          wrapper
            .findComponent({ name: 'PlaylistProgress' })
            .vm.$emit('progress-playlist-changed', 60)
      ],
      [
        'a shot picked by another viewer',
        () => updateRoom({ current_entity_index: 1 })
      ],
      [
        'a version picked by another viewer',
        () =>
          updateRoom({
            current_entity_id: 'shot-1',
            current_entity_index: 0,
            current_preview_file_id: 'old',
            current_preview_file_index: 0
          })
      ],
      [
        'a file picked by another viewer',
        () =>
          updateRoom({
            current_entity_id: 'shot-1',
            current_entity_index: 0,
            current_preview_file_id: 'file-2',
            current_preview_file_index: 1
          })
      ]
    ]

    it.each(
      tools.flatMap(tool => otherPictures.map(other => [...tool, ...other]))
    )(
      'saves what is %s (%s) on its preview on %s',
      async (edit, key, _, leave) => {
        await mountDrawing(pictures(), new Map([['task-1', { id: 'task-1' }]]))
        wrapper.findComponent({ ref: 'picture-player' }).vm.$emit('loaded')
        await flushPromises()
        press(key)
        await nextTick()

        await strokeInterruptedBy(leave)

        expect(savedEdits()).toEqual([[edit, 'preview-1', 0]])
        expect(canvas.getObjects().map(({ id }) => id)).toEqual(['other'])
        expect(canvas.getObjects()[0].eraser).toBeUndefined()
      }
    )

    it.each(
      tools.flatMap(tool =>
        [
          anotherVersion,
          ['the previous file', () => press('j', { altKey: true })]
        ].map(other => [...tool, ...other])
      )
    )(
      'saves what is %s (%s) on the second file on %s',
      async (edit, key, _, leave) => {
        await mountDrawing(pictures())
        press('k', { altKey: true })
        await flushPromises()
        press(key)
        await nextTick()

        await strokeInterruptedBy(leave)

        expect(savedEdits()).toEqual([[edit, 'file-2', 0]])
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
            .findComponent({ ref: 'video-progress' })
            .vm.$emit('progress-changed', 150)
      ],
      [
        'a click on the timeline of the playlist',
        () =>
          wrapper
            .findComponent({ name: 'PlaylistProgress' })
            .vm.$emit('progress-playlist-changed', 150)
      ],
      ['the playback', () => press(' ')],
      [
        'a frame picked by another viewer',
        () => updateRoom({ current_frame: 151 })
      ]
    ]

    it.each(
      tools.flatMap(tool => otherFrames.map(frame => [...tool, ...frame]))
    )(
      'saves what is %s (%s) on its frame on %s',
      async (edit, key, _, leave) => {
        await mountDrawing([
          {
            ...entity,
            preview_file_extension: 'mp4',
            preview_file_duration: 10,
            preview_file_annotations: [note(2), note(4), note(6)]
          }
        ])
        wrapper
          .findComponent({ ref: 'video-progress' })
          .vm.$emit('progress-changed', 100)
        await flushPromises()
        press(key)
        await nextTick()

        await strokeInterruptedBy(leave)

        expect(savedEdits()).toEqual([[edit, 'preview-1', 4]])
      }
    )

    const pickShapes = () =>
      wrapper
        .findComponent({ name: 'PlayerAnnotationBar' })
        .vm.$emit('shape-mode-clicked')

    it.each(otherPictures)(
      'saves a shape on its preview on %s',
      async (_, leave) => {
        await mountDrawing(pictures(), new Map([['task-1', { id: 'task-1' }]]))
        wrapper.findComponent({ ref: 'picture-player' }).vm.$emit('loaded')
        await flushPromises()
        pickShapes()
        await nextTick()

        await strokeInterruptedBy(leave)

        expect(savedEdits()).toEqual([['drawn', 'preview-1', 0]])
        expect(canvas.getObjects().map(({ id }) => id)).toEqual(['other'])
      }
    )

    it.each(otherFrames)('saves a shape on its frame on %s', async (_, leave) => {
      await mountDrawing([
        {
          ...entity,
          preview_file_extension: 'mp4',
          preview_file_duration: 10,
          preview_file_annotations: [note(2), note(4), note(6)]
        }
      ])
      wrapper
        .findComponent({ ref: 'video-progress' })
        .vm.$emit('progress-changed', 100)
      await flushPromises()
      pickShapes()
      await nextTick()

      await strokeInterruptedBy(leave)

      expect(savedEdits()).toEqual([['drawn', 'preview-1', 4]])
    })
  })

  // As the task panel and Zou: a supervisor annotates the previews of the
  // task types of their departments only. Zou refused the others with a 403
  // and the drawing was lost.
  describe('annotations of a supervisor', () => {
    const movieOf = (id, taskTypeId, extension = 'mp4') => ({
      id,
      preview_file_id: `${id}-preview`,
      preview_file_task_id: `${id}-task`,
      preview_file_extension: extension,
      preview_files: {
        [taskTypeId]: [{ id: `${id}-preview`, revision: 1, extension }]
      }
    })
    const animationShot = movieOf('shot-1', 'tt-anim')
    const compositingShot = movieOf('shot-2', 'tt-comp')
    const taskTypeMap = new Map([
      ['tt-anim', { id: 'tt-anim', name: 'Animation', department_id: 'anim' }],
      ['tt-comp', { id: 'tt-comp', name: 'Compositing', department_id: 'comp' }]
    ])
    const animationSupervisor = {
      id: 'user-1',
      timezone: 'Europe/Paris',
      departments: ['anim']
    }

    const annotationBar = () =>
      wrapper.findComponent({ name: 'PlayerAnnotationBar' })
    const press = init =>
      window.dispatchEvent(new KeyboardEvent('keydown', init))

    const mountAsSupervisor = async (entities, options = {}) => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      wrapper = mountPlayer({
        entities,
        isManager: false,
        isSupervisor: true,
        taskTypeMap,
        user: animationSupervisor,
        stubs: { AnnotationCanvas: annotationCanvasStub(createFakeCanvas()) },
        ...options
      })
      await flushPromises()
    }

    const goToNextShot = async () => {
      wrapper
        .findAllComponents({ name: 'ButtonSimple' })
        .find(
          button =>
            button.attributes('title') === 'playlists.actions.next_shot'
        )
        .vm.$emit('click')
      // The pencil of a picture comes back after 100 ms.
      await vi.advanceTimersByTimeAsync(100)
    }

    afterEach(() => {
      vi.useRealTimers()
      clipboard.copyAnnotations([])
    })

    it('lets them annotate a preview of their department', async () => {
      await mountAsSupervisor([animationShot])

      expect(annotationBar().props('readOnly')).toBe(false)
    })

    // Nothing saves a change of theirs on another department: Delete or a
    // drag of a stroke changed it on screen only.
    it.each([
      ['lets them select the strokes of their department', 'tt-anim', true],
      [
        'keeps them from selecting the strokes of another department',
        'tt-comp',
        false
      ]
    ])('%s', async (_, taskTypeId, isSelectable) => {
      const canvas = createFakeCanvas()
      const stroke = {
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
      await mountAsSupervisor(
        [
          {
            ...movieOf('shot-1', taskTypeId, 'png'),
            preview_file_annotations: [
              { time: 0, width: 800, height: 600, drawing: { objects: [stroke] } }
            ]
          }
        ],
        { stubs: { AnnotationCanvas: annotationCanvasStub(canvas) } }
      )

      const strokes = canvas.add.mock.calls.map(([object]) => object)
      expect(strokes.map(({ selectable }) => selectable)).toEqual([
        isSelectable
      ])
    })

    it('keeps them from annotating a preview of another department', async () => {
      await mountAsSupervisor([compositingShot])

      expect(annotationBar().props('readOnly')).toBe(true)
      // Commenting is a right of its own.
      expect(annotationBar().props('canComment')).toBe(true)
    })

    it('lets a supervisor without department annotate any preview', async () => {
      await mountAsSupervisor([compositingShot], {
        user: { ...animationSupervisor, departments: [] }
      })

      expect(annotationBar().props('readOnly')).toBe(false)
    })

    // A temp playlist can mix productions.
    it('reads the role held in the production of the task', async () => {
      await mountAsSupervisor([compositingShot], {
        isManager: true,
        isSupervisor: false,
        roleForProduction: productionId =>
          productionId === 'production-2' ? 'supervisor' : 'manager',
        taskMap: new Map([
          [
            'shot-2-task',
            { id: 'shot-2-task', project_id: 'production-2', task_type_id: 'tt-comp' }
          ]
        ])
      })

      expect(annotationBar().props('readOnly')).toBe(true)
    })

    // The laser of a review room turns the pencil on for everyone.
    it('turns the pencil off once the laser of the room stops', async () => {
      await mountAsSupervisor([compositingShot])
      annotationBar().vm.$emit('update:isLaserModeOn', true)
      await flushPromises()
      expect(annotationBar().props('isDrawing')).toBe(true)

      annotationBar().vm.$emit('update:isLaserModeOn', false)
      await flushPromises()

      expect(annotationBar().props('isDrawing')).toBe(false)
    })

    it('keeps the laser of the room on a preview of another department', async () => {
      await mountAsSupervisor([animationShot, compositingShot])
      annotationBar().vm.$emit('update:isLaserModeOn', true)
      await flushPromises()

      await goToNextShot()

      expect(wrapper.vm.playingEntityIndex).toBe(1)
      expect(annotationBar().props('isLaserModeOn')).toBe(true)
      expect(annotationBar().props('isDrawing')).toBe(true)

      annotationBar().vm.$emit('update:isLaserModeOn', false)
      await flushPromises()

      expect(annotationBar().props('isDrawing')).toBe(false)
    })

    it('turns the laser off on a document after a preview of another department', async () => {
      await mountAsSupervisor([
        animationShot,
        compositingShot,
        movieOf('shot-3', 'tt-comp', 'pdf')
      ])
      annotationBar().vm.$emit('update:isLaserModeOn', true)
      await flushPromises()
      await goToNextShot()
      expect(annotationBar().props('isDrawing')).toBe(true)

      await goToNextShot()

      expect(wrapper.vm.playingEntityIndex).toBe(2)
      expect(annotationBar().props('isDrawing')).toBe(false)
      expect(annotationBar().props('isLaserModeOn')).toBe(false)
    })

    it('keeps the pencil once the laser stops on a preview of their department', async () => {
      await mountAsSupervisor([animationShot])
      annotationBar().vm.$emit('update:isLaserModeOn', true)
      await flushPromises()
      annotationBar().vm.$emit('update:isLaserModeOn', false)
      await flushPromises()

      expect(annotationBar().props('isDrawing')).toBe(true)
    })

    it('turns the pencil off once the laser stops on a document', async () => {
      await mountAsSupervisor([movieOf('shot-3', 'tt-comp', 'pdf')])
      annotationBar().vm.$emit('update:isLaserModeOn', true)
      await flushPromises()
      expect(annotationBar().props('isDrawing')).toBe(true)

      annotationBar().vm.$emit('update:isLaserModeOn', false)
      await flushPromises()

      expect(annotationBar().props('isDrawing')).toBe(false)
    })

    it('lets D turn the pencil off on a preview of another department', async () => {
      await mountAsSupervisor([compositingShot])
      annotationBar().vm.$emit('update:isLaserModeOn', true)
      await flushPromises()

      press({ key: 'd' })
      await flushPromises()

      expect(annotationBar().props('isDrawing')).toBe(false)
    })

    it('turns the pencil off on a preview of another department', async () => {
      await mountAsSupervisor([animationShot, compositingShot])
      annotationBar().vm.$emit('pencil-annotate-clicked')
      await flushPromises()
      expect(annotationBar().props('isDrawing')).toBe(true)

      await goToNextShot()

      expect(wrapper.vm.playingEntityIndex).toBe(1)
      expect(annotationBar().props('isDrawing')).toBe(false)
    })

    it('keeps the pencil of a picture off on a picture of another department', async () => {
      await mountAsSupervisor([
        movieOf('shot-1', 'tt-anim', 'png'),
        movieOf('shot-2', 'tt-comp', 'png')
      ])
      annotationBar().vm.$emit('pencil-annotate-clicked')
      await flushPromises()

      await goToNextShot()

      expect(wrapper.vm.playingEntityIndex).toBe(1)
      expect(annotationBar().props('isDrawing')).toBe(false)
    })

    it('pastes no annotation on a preview of another department', async () => {
      const canvas = { ...createFakeCanvas(), setActiveObject: vi.fn() }
      await mountAsSupervisor([compositingShot], {
        stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
      })
      clipboard.copyAnnotations({
        mainObject: { clone: async () => ({ left: 0, top: 0, set: vi.fn() }) },
        subObjects: []
      })

      press({ key: 'v', ctrlKey: true })
      await flushPromises()

      expect(canvas.add).not.toHaveBeenCalled()
    })

    it.each([
      ['d', 'isDrawing'],
      ['e', 'isEraserModeOn']
    ])(
      'turns no tool on with the %s key on a preview of another department',
      async (key, prop) => {
        await mountAsSupervisor([compositingShot])

        press({ key })
        await flushPromises()

        expect(annotationBar().props(prop)).toBe(false)
      }
    )

    // A stroke drawn while they could annotate stays in the undo history,
    // with the preview: undoing it once the right went changed on screen what
    // nothing saved, and its deletion left with their next save.
    describe('once their departments change', () => {
      const drawStroke = canvas => {
        const stroke = {
          id: 'stroke-new',
          type: 'path',
          set(key, value) {
            if (typeof key === 'object') Object.assign(this, key)
            else this[key] = value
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

      const mountAndDraw = async () => {
        // The composable reads the objects of the canvas to save them.
        const objects = []
        const canvas = {
          ...createFakeCanvas(),
          _objects: objects,
          getObjects: () => objects
        }
        const user = reactive({ ...animationSupervisor })
        await mountAsSupervisor([animationShot], {
          user,
          stubs: { AnnotationCanvas: annotationCanvasStub(canvas) }
        })
        const stroke = drawStroke(canvas)
        const moveToAnotherDepartment = async () => {
          user.departments = ['comp']
          await flushPromises()
          expect(annotationBar().props('readOnly')).toBe(true)
        }
        return { canvas, stroke, moveToAnotherDepartment }
      }

      const undo = () => press({ key: 'z', ctrlKey: true })
      const redo = () => press({ key: 'r', code: 'KeyR', altKey: true })

      it('undoes a stroke before', async () => {
        const { canvas, stroke } = await mountAndDraw()

        undo()
        await flushPromises()

        expect(canvas.remove).toHaveBeenCalledWith(stroke)
      })

      it('undoes nothing after', async () => {
        const { canvas, moveToAnotherDepartment } = await mountAndDraw()
        await moveToAnotherDepartment()

        undo()
        await flushPromises()

        expect(canvas.remove).not.toHaveBeenCalled()
      })

      it('redoes a stroke before', async () => {
        const { canvas, stroke } = await mountAndDraw()
        undo()
        await flushPromises()
        canvas.add.mockClear()

        redo()
        await flushPromises()

        expect(canvas.add).toHaveBeenCalledWith(stroke)
      })

      it('redoes nothing after', async () => {
        const { canvas, moveToAnotherDepartment } = await mountAndDraw()
        undo()
        await flushPromises()
        await moveToAnotherDepartment()
        canvas.add.mockClear()

        redo()
        await flushPromises()

        expect(canvas.add).not.toHaveBeenCalled()
      })
    })
  })
})
