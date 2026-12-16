import { flushPromises, shallowMount } from '@vue/test-utils'
import { defineComponent, h, nextTick, ref } from 'vue'
import { createStore } from 'vuex'

import SharedPlaylistButtonBar from '@/components/players/bars/SharedPlaylistButtonBar.vue'
import SharedPlaylistHeader from '@/components/players/headers/SharedPlaylistHeader.vue'
import SharedPlaylistPlayer from '@/components/players/players/SharedPlaylistPlayer.vue'
import SharedCommentsPanel from '@/components/players/sides/SharedCommentsPanel.vue'

import { resetFullScreen, setFullScreenElement } from '../fixtures/full-screen'

const entity = {
  id: 'entity-1',
  name: 'SH01',
  parent_name: 'SQ01',
  preview_file_id: 'preview-1',
  preview_file_extension: 'mp4',
  preview_file_duration: 4,
  preview_file_width: 1920,
  preview_file_height: 1080
}

const shot = {
  id: 'shot-1',
  name: 'SH010',
  preview_file_id: 'preview-v2',
  preview_file_extension: 'mp4',
  preview_file_duration: 30,
  preview_file_revision: 2,
  preview_file_task_id: 'task-1'
}

const sound = (id, extension) => ({
  id,
  name: id,
  parent_name: 'SQ01',
  preview_file_id: `preview-${id}`,
  preview_file_extension: extension
})

const picture = {
  id: 'picture-1',
  name: 'picture-1',
  preview_file_id: 'preview-picture-1',
  preview_file_extension: 'png'
}

const mountPlayer = ({
  attached = false,
  config = {},
  entities = [entity],
  getCurrentFrame = () => 0,
  isMovieBroken = false,
  movieFrameOnPause = null,
  goNextFrame = () => {},
  goPreviousFrame = () => {},
  loadEntity = () => {},
  panMovieBy = () => {},
  props = {},
  setCurrentFrame = () => {},
  playSound = () => {},
  setSoundTime = () => {},
  stubs = {},
  updateProgressBar = () => {},
  zoomMovieAt = () => {}
} = {}) => {
  const store = createStore({
    getters: { user: () => ({ id: 'guest-1', is_guest: true }) }
  })
  return shallowMount(SharedPlaylistPlayer, {
    // The window hears the events of an attached player only.
    ...(attached ? { attachTo: document.body } : {}),
    props: {
      entities,
      playlist: { name: 'Dailies', project_fps: 25 },
      token: 'token',
      ...props
    },
    global: {
      config,
      plugins: [store],
      stubs: {
        // The player drives these through refs; the default stubs have none
        // of their methods.
        MultiVideoViewer: {
          name: 'MultiVideoViewer',
          template: '<div><canvas class="playlist-movie" /></div>',
          data: () => ({ isBroken: isMovieBroken }),
          methods: {
            getCurrentFrame,
            getNaturalDimensions: () => ({ width: 1920, height: 1080 }),
            goNextFrame,
            goPreviousFrame,
            loadEntity,
            // Like the viewer, it sends the frame it pauses on.
            pause() {
              if (movieFrameOnPause !== null) {
                this.$emit('frame-update', movieFrameOnPause)
              }
            },
            panBy: panMovieBy,
            play: () => {},
            resetHeight: () => {},
            resetPanZoom: () => {},
            resumePanZoom: () => {},
            setCurrentFrame,
            setVolume: () => {},
            zoomAt: zoomMovieAt
          }
        },
        SoundViewer: {
          name: 'SoundViewer',
          template: '<div />',
          props: { isMuted: Boolean, previewUrl: String, volume: Number },
          methods: {
            pause: () => {},
            play: playSound,
            setCurrentTime: setSoundTime
          }
        },
        VideoProgress: {
          name: 'VideoProgress',
          template: '<div />',
          methods: { updateProgressBar }
        },
        ...stubs
      }
    }
  })
}

// A finger on a tablet: a touch pointer, bubbling like the real one.
const finger = (
  target,
  type,
  { id = 1, x = 0, y = 100, isPrimary = id === 1 } = {}
) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      isPrimary,
      pointerId: id,
      pointerType: 'touch'
    })
  )

describe('players/SharedPlaylistPlayer', () => {
  it('hands the zip url to the header on a link allowing downloads', async () => {
    const wrapper = mountPlayer()
    const header = wrapper.findComponent(SharedPlaylistHeader)
    expect(header.props('zipUrl')).toBe('')

    await wrapper.setProps({ canDownload: true })
    expect(header.props('zipUrl')).toBe(
      '/api/shared/playlists/token/download/zip'
    )
    wrapper.unmount()
  })

  it('links to a file it cannot show only if the link allows it', async () => {
    const archive = { ...picture, preview_file_extension: 'zip' }
    const wrapper = mountPlayer({ entities: [archive] })
    await flushPromises()
    expect(wrapper.find('.other-file-link').exists()).toBe(false)
    expect(wrapper.find('.other-file').text()).toBe('.zip')

    await wrapper.setProps({ canDownload: true })
    expect(wrapper.find('.other-file-link').exists()).toBe(true)
    wrapper.unmount()
  })

  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    // jsdom has no Element.scrollTo: the strip follows the playing entity.
    Element.prototype.scrollTo = () => {}
  })

  afterAll(() => {
    vi.unstubAllGlobals()
    delete Element.prototype.scrollTo
  })

  // The comments panel offers the frame of a movie only.
  it('tells the comments panel whether the preview is a movie', async () => {
    const isMovieFor = async entities => {
      const wrapper = mountPlayer({ entities })
      await nextTick()
      try {
        return wrapper.findComponent(SharedCommentsPanel).props('isMovie')
      } finally {
        wrapper.unmount()
      }
    }

    expect(await isMovieFor([entity])).toBe(true)
    expect(await isMovieFor([picture])).toBe(false)
  })

  it('counts the frames from the preview duration, like the studio player', async () => {
    // The decoder duration floored to the frame plus the Chromium offset
    // read one frame more than the studio player on the same clip.
    vi.stubGlobal('chrome', {})
    const wrapper = mountPlayer()
    await nextTick()
    wrapper.findComponent({ name: 'MultiVideoViewer' }).vm.$emit(
      'max-duration-update',
      4.02
    )
    await nextTick()
    const bar = wrapper.findComponent({ name: 'SharedPlaylistButtonBar' })
    expect(bar.props('nbFramesDisplay')).toBe('100')
    wrapper.unmount()
  })

  // Like the movie, by a frame of the playlist, up to its last frame.
  describe('sound keys', () => {
    const press = async code => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code }))
      await nextTick()
    }

    it('steps the sound, not the hidden movie', async () => {
      const goNextFrame = vi.fn()
      const goPreviousFrame = vi.fn()
      const setCurrentFrame = vi.fn()
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), picture],
        goNextFrame,
        goPreviousFrame,
        setCurrentFrame,
        setSoundTime
      })
      const soundViewer = wrapper.findComponent({ name: 'SoundViewer' })
      soundViewer.vm.$emit('duration-changed', 3)
      soundViewer.vm.$emit('time-update', 1.5)
      await nextTick()

      await press('ArrowRight')
      await press('ArrowLeft')
      await press('Home')
      await press('End')
      const times = setSoundTime.mock.calls.map(([time]) => time)
      expect(times).toHaveLength(4)
      expect(times[0]).toBeCloseTo(1.52)
      expect(times[1]).toBeCloseTo(1.44)
      expect(times[2]).toBe(0)
      expect(times[3]).toBeCloseTo(2.96)
      expect(goNextFrame).not.toHaveBeenCalled()
      expect(goPreviousFrame).not.toHaveBeenCalled()
      expect(setCurrentFrame).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('keeps the sound between its first and last frames', async () => {
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), picture],
        setSoundTime
      })
      const soundViewer = wrapper.findComponent({ name: 'SoundViewer' })
      soundViewer.vm.$emit('duration-changed', 3)
      soundViewer.vm.$emit('time-update', 2.96)
      await nextTick()
      await press('ArrowRight')
      soundViewer.vm.$emit('time-update', 0)
      await press('ArrowLeft')
      expect(setSoundTime.mock.calls.map(([time]) => time)).toEqual([2.96, 0])
      wrapper.unmount()
    })

    it('still steps a movie', async () => {
      const goNextFrame = vi.fn()
      const setCurrentFrame = vi.fn()
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({ goNextFrame, setCurrentFrame, setSoundTime })
      await press('ArrowRight')
      await press('End')
      expect(goNextFrame).toHaveBeenCalledTimes(1)
      expect(setCurrentFrame).toHaveBeenCalledWith(99)
      expect(setSoundTime).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  describe('sound', () => {
    const entities = [sound('sound-1', 'mp3'), sound('sound-2', 'wav')]

    afterEach(() => {
      vi.useRealTimers()
    })

    const startPlaying = async wrapper => {
      wrapper.findComponent(SharedPlaylistButtonBar).vm.$emit('play')
      await nextTick()
    }

    const endSound = async wrapper => {
      wrapper.findComponent({ name: 'SoundViewer' }).vm.$emit('play-ended')
      await nextTick()
      await nextTick()
    }

    it('moves on to the next entity at the end of a sound', async () => {
      const playSound = vi.fn()
      const wrapper = mountPlayer({ entities, playSound })
      await startPlaying(wrapper)
      await endSound(wrapper)
      expect(
        wrapper.findComponent({ name: 'SoundViewer' }).props('previewUrl')
      ).toContain('preview-sound-2')
      expect(playSound).toHaveBeenCalledTimes(2)
      expect(
        wrapper.findComponent(SharedPlaylistButtonBar).props('isPlaying')
      ).toBe(true)
      wrapper.unmount()
    })

    // Like a picture, it keeps its slot, 2 s.
    it('moves on from a sound that cannot be read', async () => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance'] })
      const playSound = vi.fn()
      const wrapper = mountPlayer({ entities, playSound })
      await startPlaying(wrapper)
      wrapper.findComponent({ name: 'SoundViewer' }).vm.$emit('play-failed')
      await vi.advanceTimersByTimeAsync(1900)
      expect(
        wrapper.findComponent({ name: 'SoundViewer' }).props('previewUrl')
      ).toContain('preview-sound-1')
      await vi.advanceTimersByTimeAsync(200)
      await nextTick()
      expect(
        wrapper.findComponent({ name: 'SoundViewer' }).props('previewUrl')
      ).toContain('preview-sound-2')
      expect(playSound).toHaveBeenCalledTimes(2)
      wrapper.unmount()
    })

    it('plays a sound at the volume and the mute of the movies', async () => {
      const wrapper = mountPlayer({ entities })
      const bar = wrapper.findComponent(SharedPlaylistButtonBar)
      const soundViewer = () => wrapper.findComponent({ name: 'SoundViewer' })
      expect(soundViewer().props('volume')).toBe(100)
      bar.vm.$emit('update:volume', 0)
      bar.vm.$emit('update:isMuted', true)
      await nextTick()
      expect(soundViewer().props('volume')).toBe(0)
      expect(soundViewer().props('isMuted')).toBe(true)
      wrapper.unmount()
    })

    it('replays a sound at its end with repeat on', async () => {
      const playSound = vi.fn()
      const wrapper = mountPlayer({ entities, playSound })
      wrapper
        .findComponent(SharedPlaylistButtonBar)
        .vm.$emit('update:isRepeating', true)
      await startPlaying(wrapper)
      await endSound(wrapper)
      expect(
        wrapper.findComponent({ name: 'SoundViewer' }).props('previewUrl')
      ).toContain('preview-sound-1')
      expect(playSound).toHaveBeenCalledTimes(2)
      wrapper.unmount()
    })
  })

  // The stub declares no fileName prop: the name lands on its root element.
  describe('sound file name', () => {
    const fileName = wrapper =>
      wrapper.findComponent({ name: 'SoundViewer' }).attributes('file-name')

    it('names the sound on the waveform, like the task panel', async () => {
      const wrapper = mountPlayer({
        entities: [
          { ...sound('sound-1', 'mp3'), preview_file_original_name: 'tone_a' }
        ]
      })
      await nextTick()
      expect(fileName(wrapper)).toBe('tone_a.mp3')
      wrapper.unmount()
    })

    it('names the other files of the revision', async () => {
      const wrapper = mountPlayer({
        entities: [
          {
            ...sound('sound-1', 'mp3'),
            preview_file_original_name: 'tone_a',
            preview_file_previews: [
              { id: 'preview-sound-1b', extension: 'wav', original_name: 'tone_b' }
            ]
          }
        ]
      })
      await nextTick()
      wrapper.findComponent(SharedPlaylistButtonBar).vm.$emit('next-preview')
      await nextTick()
      expect(fileName(wrapper)).toBe('tone_b.wav')
      wrapper.unmount()
    })

    it('shows no name when Zou sends none', async () => {
      const wrapper = mountPlayer({ entities: [sound('sound-1', 'mp3')] })
      await nextTick()
      expect(fileName(wrapper)).toBeFalsy()
      wrapper.unmount()
    })
  })

  // The guest may move to another file or shot while the save runs. The
  // entities given here are not reactive: a file is read again once shown.
  describe('annotations saved by the guest', () => {
    const saved = [
      {
        time: 0,
        width: 1920,
        height: 1080,
        drawing: { objects: [{ id: 'stroke-1' }] }
      }
    ]
    const overlay = wrapper =>
      wrapper.findComponent({ name: 'SharedAnnotationOverlay' })
    const shownIds = wrapper =>
      overlay(wrapper)
        .props('annotations')
        .flatMap(({ drawing }) => drawing.objects.map(({ id }) => id))

    it('go to the file of the revision they were saved on', async () => {
      const wrapper = mountPlayer({
        entities: [
          {
            ...entity,
            preview_file_annotations: [],
            preview_file_previews: [
              { id: 'preview-1b', extension: 'mp4', annotations: [] }
            ]
          }
        ]
      })
      const bar = wrapper.findComponent(SharedPlaylistButtonBar)
      await nextTick()
      bar.vm.$emit('next-preview')
      await nextTick()
      expect(overlay(wrapper).props('previewFileId')).toBe('preview-1b')
      overlay(wrapper).vm.$emit('saved', saved, 'preview-1b')

      bar.vm.$emit('next-preview')
      await nextTick()
      expect(overlay(wrapper).props('previewFileId')).toBe('preview-1')
      expect(shownIds(wrapper)).toEqual([])

      bar.vm.$emit('next-preview')
      await nextTick()
      expect(shownIds(wrapper)).toEqual(['stroke-1'])
      wrapper.unmount()
    })

    it('go to the shot saved when the guest moved on meanwhile', async () => {
      const wrapper = mountPlayer({
        entities: [
          { ...entity, preview_file_annotations: [] },
          { ...shot, preview_file_annotations: [] }
        ]
      })
      await nextTick()
      const strip = wrapper.findAllComponents({ name: 'PlaylistedEntity' })
      strip[1].vm.$emit('play-click', 1)
      await nextTick()
      expect(overlay(wrapper).props('previewFileId')).toBe('preview-v2')
      overlay(wrapper).vm.$emit('saved', saved, 'preview-1')

      strip[0].vm.$emit('play-click', 0)
      await nextTick()
      expect(shownIds(wrapper)).toEqual(['stroke-1'])

      strip[1].vm.$emit('play-click', 1)
      await nextTick()
      expect(shownIds(wrapper)).toEqual([])
      wrapper.unmount()
    })

    // The overlay answers once the guest is on the PDF of the revision.
    it('go to their file when the save ends on a file without drawing', async () => {
      const wrapper = mountPlayer({
        entities: [
          {
            ...entity,
            preview_file_annotations: [],
            preview_file_previews: [
              { id: 'preview-1b', extension: 'pdf', annotations: [] }
            ]
          }
        ]
      })
      const bar = wrapper.findComponent(SharedPlaylistButtonBar)
      await nextTick()
      const saving = overlay(wrapper)

      bar.vm.$emit('next-preview')
      await nextTick()
      saving.vm.$emit('saved', saved, 'preview-1')

      bar.vm.$emit('next-preview')
      await nextTick()
      expect(overlay(wrapper).props('previewFileId')).toBe('preview-1')
      expect(shownIds(wrapper)).toEqual(['stroke-1'])
      wrapper.unmount()
    })
  })

  describe('drawing overlay on a file the guest cannot draw on', () => {
    const withoutPreview = { id: 'shot-2', name: 'SH020', parent_name: 'SQ01' }

    it.each([
      ['a sound', sound('sound-1', 'mp3')],
      ['a shot without preview', withoutPreview]
    ])('stays, hidden, with the strokes left unsaved, on %s', async (_, other) => {
      const wrapper = mountPlayer({
        attached: true,
        entities: [picture, other],
        stubs: {
          SharedAnnotationOverlay: {
            name: 'SharedAnnotationOverlay',
            template: '<div />',
            data: () => ({ unsaved: [] })
          }
        }
      })
      await nextTick()
      const overlay = () =>
        wrapper.findComponent({ name: 'SharedAnnotationOverlay' })
      overlay().vm.unsaved.push('stroke-1')
      const strip = wrapper.findAllComponents({ name: 'PlaylistedEntity' })

      strip[1].vm.$emit('play-click', 1)
      await nextTick()
      expect(overlay().exists()).toBe(true)
      expect(overlay().isVisible()).toBe(false)

      strip[0].vm.$emit('play-click', 0)
      await nextTick()
      expect(overlay().isVisible()).toBe(true)
      expect(overlay().vm.unsaved).toEqual(['stroke-1'])
      wrapper.unmount()
    })
  })

  // Like a picture, it keeps its slot on the strip, 4 s here, then the
  // playlist moves on, or stops at its end.
  describe('movie that cannot be read', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    const playAndFail = async (entities, options = {}) => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance'] })
      const loadEntity = vi.fn()
      const wrapper = mountPlayer({
        entities,
        isMovieBroken: true,
        loadEntity,
        ...options
      })
      wrapper.findComponent(SharedPlaylistButtonBar).vm.$emit('play')
      await nextTick()
      wrapper.findComponent({ name: 'MultiVideoViewer' }).vm.$emit('play-failed')
      return { wrapper, loadEntity }
    }

    it('moves on from a movie that cannot be read', async () => {
      const { wrapper, loadEntity } = await playAndFail([entity, picture])
      await vi.advanceTimersByTimeAsync(3900)
      expect(loadEntity).not.toHaveBeenCalledWith(1)
      await vi.advanceTimersByTimeAsync(200)
      expect(loadEntity).toHaveBeenCalledWith(1)
      expect(
        wrapper.findComponent(SharedPlaylistButtonBar).props('isPlaying')
      ).toBe(true)
      wrapper.unmount()
    })

    // Pausing the movie left sends its frame: the hold started from there.
    it('holds the whole slot when reached from another movie', async () => {
      const broken = { ...entity, id: 'entity-2', preview_file_duration: 0 }
      const { wrapper } = await playAndFail([entity, broken], {
        movieFrameOnPause: 25
      })
      wrapper.findComponent(SharedPlaylistHeader).vm.$emit('next-entity')
      await nextTick()
      wrapper.findComponent({ name: 'MultiVideoViewer' }).vm.$emit('play-failed')
      await vi.advanceTimersByTimeAsync(1900)
      expect(
        wrapper.findComponent(SharedPlaylistButtonBar).props('isPlaying')
      ).toBe(true)
      await vi.advanceTimersByTimeAsync(200)
      expect(
        wrapper.findComponent(SharedPlaylistButtonBar).props('isPlaying')
      ).toBe(false)
      wrapper.unmount()
    })

    it('stops on it at the end of the playlist', async () => {
      const { wrapper } = await playAndFail([entity])
      await vi.advanceTimersByTimeAsync(4100)
      expect(
        wrapper.findComponent(SharedPlaylistButtonBar).props('isPlaying')
      ).toBe(false)
      wrapper.unmount()
    })
  })

  // Zou keeps no duration for a sound: the entity bar takes the decoded one,
  // and the playlist bar spreads the sound over the 2 s slot it gives it.
  describe('sound progress', () => {
    const soundViewer = wrapper => wrapper.findComponent({ name: 'SoundViewer' })
    const entityBar = wrapper => wrapper.findComponent({ name: 'VideoProgress' })
    const playlistBar = wrapper =>
      wrapper.findComponent({ name: 'PlaylistProgress' })

    const decodeSound = async (wrapper, duration) => {
      soundViewer(wrapper).vm.$emit('duration-changed', duration)
      await nextTick()
    }

    it('seeks the sound from the entity bar', async () => {
      const setCurrentFrame = vi.fn()
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), picture],
        setCurrentFrame,
        setSoundTime
      })
      await decodeSound(wrapper, 3)
      expect(entityBar(wrapper).attributes('nb-frames')).toBe('75')

      entityBar(wrapper).vm.$emit('progress-changed', 37)
      expect(setSoundTime).toHaveBeenCalledTimes(1)
      expect(setSoundTime.mock.calls[0][0]).toBeCloseTo(1.48)
      expect(setCurrentFrame).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('moves both bars with the sound', async () => {
      const updateProgressBar = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), picture],
        updateProgressBar
      })
      await decodeSound(wrapper, 3)
      soundViewer(wrapper).vm.$emit('time-update', 1.5)
      await nextTick()
      expect(updateProgressBar).toHaveBeenLastCalledWith(37.5)
      // Half of the sound, half of its 2 s slot, which starts at frame 1.
      expect(playlistBar(wrapper).props('playlistProgress')).toBeCloseTo(1.04)
      wrapper.unmount()
    })

    it('seeks the sound from its slot of the playlist bar', async () => {
      const setCurrentFrame = vi.fn()
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), picture],
        setCurrentFrame,
        setSoundTime
      })
      await decodeSound(wrapper, 3)
      playlistBar(wrapper).vm.$emit('progress-playlist-changed', 25)
      await nextTick()
      expect(setSoundTime).toHaveBeenCalledTimes(1)
      expect(setSoundTime.mock.calls[0][0]).toBeCloseTo(1.5)
      expect(setCurrentFrame).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('seeks a sound reached from the playlist bar once decoded', async () => {
      const setCurrentFrame = vi.fn()
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({
        entities: [entity, sound('sound-1', 'mp3')],
        setCurrentFrame,
        setSoundTime
      })
      await nextTick()
      // The movie takes 100 frames, the sound the next 50.
      playlistBar(wrapper).vm.$emit('progress-playlist-changed', 125)
      await nextTick()
      await nextTick()
      expect(setSoundTime).not.toHaveBeenCalled()

      await decodeSound(wrapper, 3)
      expect(setSoundTime).toHaveBeenCalledTimes(1)
      expect(setSoundTime.mock.calls[0][0]).toBeCloseTo(1.5)
      expect(setCurrentFrame).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    // A frame clicked on a sound not decoded yet is no frame of another file.
    describe('frame waiting for a sound', () => {
      const twoFiles = {
        ...sound('sound-1', 'mp3'),
        preview_file_previews: [{ id: 'preview-sound-1b', extension: 'wav' }]
      }

      afterEach(() => {
        vi.useRealTimers()
      })

      it('is dropped on a move to another file', async () => {
        const setSoundTime = vi.fn()
        const wrapper = mountPlayer({
          entities: [twoFiles, picture],
          setSoundTime
        })
        await nextTick()
        playlistBar(wrapper).vm.$emit('progress-playlist-changed', 25)
        await nextTick()
        wrapper.findComponent(SharedPlaylistButtonBar).vm.$emit('next-preview')
        await nextTick()

        await decodeSound(wrapper, 3)
        expect(setSoundTime).not.toHaveBeenCalled()
        wrapper.unmount()
      })

      // The hold of a sound that cannot be read moves on to the next file.
      it('is dropped when playback moves on to another file', async () => {
        vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance'] })
        const setSoundTime = vi.fn()
        const wrapper = mountPlayer({
          entities: [twoFiles, picture],
          setSoundTime
        })
        await nextTick()
        playlistBar(wrapper).vm.$emit('progress-playlist-changed', 25)
        await nextTick()
        wrapper.findComponent(SharedPlaylistButtonBar).vm.$emit('play')
        await nextTick()
        soundViewer(wrapper).vm.$emit('play-failed')
        await vi.advanceTimersByTimeAsync(2100)
        expect(soundViewer(wrapper).props('previewUrl')).toContain(
          'preview-sound-1b'
        )

        await decodeSound(wrapper, 3)
        expect(setSoundTime).not.toHaveBeenCalled()
        wrapper.unmount()
      })
    })

    it('restarts the sound on screen when its card is clicked', async () => {
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), picture],
        setSoundTime
      })
      await decodeSound(wrapper, 3)
      expect(entityBar(wrapper).attributes('nb-frames')).toBe('75')

      // Same entity, same file: the viewer neither reloads nor sends its
      // duration again.
      wrapper
        .findAllComponents({ name: 'PlaylistedEntity' })[0]
        .vm.$emit('play-click', 0)
      await nextTick()
      expect(entityBar(wrapper).attributes('nb-frames')).toBe('75')
      expect(setSoundTime).toHaveBeenLastCalledWith(0)
      wrapper.unmount()
    })

    it('times a sound from 00:00 to its decoded duration', async () => {
      const wrapper = mountPlayer({ entities: [entity, sound('sound-1', 'mp3')] })
      const bar = () => wrapper.findComponent(SharedPlaylistButtonBar)
      const movie = wrapper.findComponent({ name: 'MultiVideoViewer' })
      movie.vm.$emit('max-duration-update', 4)
      movie.vm.$emit('frame-update', 50)
      await nextTick()
      expect(bar().props('currentTimeFormatted')).toBe('00:00:02:00')
      expect(bar().props('maxDurationFormatted')).toBe('00:00:04:00')

      wrapper.findComponent(SharedPlaylistHeader).vm.$emit('next-entity')
      await nextTick()
      expect(bar().props('currentTimeFormatted')).toBe('00:00:00:00')
      expect(bar().props('maxDurationFormatted')).toBe('00:00:00:00')

      await decodeSound(wrapper, 3)
      soundViewer(wrapper).vm.$emit('time-update', 1.2)
      await nextTick()
      expect(bar().props('currentTimeFormatted')).toBe('00:00:01:05')
      expect(bar().props('maxDurationFormatted')).toBe('00:00:03:00')
      wrapper.unmount()
    })

    // SMPTE: the frames field stays under 30 at 30 fps.
    it('labels the time of a movie as a timecode', async () => {
      const wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_duration: 60 }]
      })
      await wrapper.setProps({ playlist: { name: 'Dailies', project_fps: 30 } })
      const bar = () => wrapper.findComponent(SharedPlaylistButtonBar)
      const movie = wrapper.findComponent({ name: 'MultiVideoViewer' })
      movie.vm.$emit('max-duration-update', 60)
      movie.vm.$emit('frame-update', 30)
      await nextTick()
      expect(bar().props('currentTimeFormatted')).toBe('00:00:01:00')
      expect(bar().props('maxDurationFormatted')).toBe('00:01:00:00')
      wrapper.unmount()
    })

    // The label reads the frame the viewer numbers, as the counter does,
    // 10 minutes into a 30 fps movie.
    it('labels the frame the viewer sends', async () => {
      const wrapper = mountPlayer({
        entities: [{ ...entity, preview_file_duration: 1200 }]
      })
      await wrapper.setProps({ playlist: { name: 'Dailies', project_fps: 30 } })
      const bar = () => wrapper.findComponent(SharedPlaylistButtonBar)
      const movie = wrapper.findComponent({ name: 'MultiVideoViewer' })
      movie.vm.$emit('max-duration-update', 1200)
      movie.vm.$emit('frame-update', 18000)
      await nextTick()
      expect(bar().props('currentFrameDisplay')).toBe('18001')
      expect(bar().props('currentTimeFormatted')).toBe('00:10:00:00')
      wrapper.unmount()
    })

    // A fake of the movie viewer: the frame it was sought to.
    const movieViewer = () => {
      let frame = 0
      return {
        getCurrentFrame: () => frame,
        loadEntity: () => {
          frame = 0
        },
        setCurrentFrame: vi.fn(f => {
          frame = f
        })
      }
    }

    // The movie loads after the seek, and the other decoder preloading the
    // next movie sends the event again.
    it('shows the frame of a movie reached from the playlist bar', async () => {
      const viewer = movieViewer()
      const updateProgressBar = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), entity],
        ...viewer,
        updateProgressBar
      })
      await decodeSound(wrapper, 3)
      // The sound takes 50 frames, the movie the next 100.
      playlistBar(wrapper).vm.$emit('progress-playlist-changed', 90)
      await nextTick()
      await nextTick()
      const movie = wrapper.findComponent({ name: 'MultiVideoViewer' })
      movie.vm.$emit('video-loaded')
      movie.vm.$emit('video-loaded')
      await nextTick()
      expect(viewer.setCurrentFrame).toHaveBeenLastCalledWith(40)
      expect(updateProgressBar).toHaveBeenLastCalledWith(40)
      expect(
        wrapper
          .findComponent(SharedPlaylistButtonBar)
          .props('currentFrameDisplay')
      ).toBe('041')
      expect(playlistBar(wrapper).props('playlistProgress')).toBeCloseTo(3.64)
      wrapper.unmount()
    })

    it('still opens a movie on its first frame', async () => {
      const updateProgressBar = vi.fn()
      const wrapper = mountPlayer({
        entities: [sound('sound-1', 'mp3'), entity],
        ...movieViewer(),
        updateProgressBar
      })
      await decodeSound(wrapper, 3)
      playlistBar(wrapper).vm.$emit('progress-playlist-changed', 90)
      await nextTick()
      wrapper.findComponent(SharedPlaylistHeader).vm.$emit('previous-entity')
      wrapper.findComponent(SharedPlaylistHeader).vm.$emit('next-entity')
      await nextTick()
      wrapper
        .findComponent({ name: 'MultiVideoViewer' })
        .vm.$emit('video-loaded')
      await nextTick()
      expect(updateProgressBar).toHaveBeenLastCalledWith(0)
      expect(
        wrapper
          .findComponent(SharedPlaylistButtonBar)
          .props('currentFrameDisplay')
      ).toBe('001')
      wrapper.unmount()
    })

    it('still seeks a movie from both bars', async () => {
      const setCurrentFrame = vi.fn()
      const setSoundTime = vi.fn()
      const wrapper = mountPlayer({
        entities: [entity, sound('sound-1', 'mp3')],
        setCurrentFrame,
        setSoundTime
      })
      await nextTick()
      entityBar(wrapper).vm.$emit('progress-changed', 40)
      playlistBar(wrapper).vm.$emit('progress-playlist-changed', 60)
      await nextTick()
      expect(setCurrentFrame.mock.calls).toEqual([[40], [60]])
      expect(setSoundTime).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  // A picture keeps its slot of the playlist bar, 2 s by default.
  describe('picture progress', () => {
    const entityBar = wrapper => wrapper.findComponent({ name: 'VideoProgress' })
    const playlistBar = wrapper =>
      wrapper.findComponent({ name: 'PlaylistProgress' })
    const nextEntity = async wrapper => {
      wrapper.findComponent(SharedPlaylistHeader).vm.$emit('next-entity')
      await nextTick()
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    it('spans the slot of a picture from its start', async () => {
      const updateProgressBar = vi.fn()
      const wrapper = mountPlayer({
        entities: [
          entity,
          picture,
          { ...picture, id: 'picture-2', preview_nb_frames: 30 }
        ],
        updateProgressBar
      })
      const movie = wrapper.findComponent({ name: 'MultiVideoViewer' })
      movie.vm.$emit('max-duration-update', 4.02)
      movie.vm.$emit('frame-update', 60)
      await nextTick()

      await nextEntity(wrapper)
      expect(entityBar(wrapper).attributes('nb-frames')).toBe('50')
      expect(updateProgressBar).toHaveBeenLastCalledWith(0)

      entityBar(wrapper).vm.$emit('progress-changed', 20)
      await nextTick()
      await nextEntity(wrapper)
      expect(entityBar(wrapper).attributes('nb-frames')).toBe('30')
      expect(updateProgressBar).toHaveBeenLastCalledWith(0)
      wrapper.unmount()
    })

    it('seeks a picture from the entity bar', async () => {
      const setCurrentFrame = vi.fn()
      const updateProgressBar = vi.fn()
      const wrapper = mountPlayer({
        entities: [picture, sound('sound-1', 'mp3')],
        setCurrentFrame,
        updateProgressBar
      })
      await nextTick()
      entityBar(wrapper).vm.$emit('progress-changed', 25)
      await nextTick()
      expect(updateProgressBar).toHaveBeenLastCalledWith(25)
      // Half of the 2 s slot, which starts at frame 1.
      expect(playlistBar(wrapper).props('playlistProgress')).toBeCloseTo(1.04)
      expect(setCurrentFrame).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('plays a picture on from the frame clicked', async () => {
      vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'performance'] })
      const updateProgressBar = vi.fn()
      const wrapper = mountPlayer({
        entities: [picture, sound('sound-1', 'mp3')],
        updateProgressBar
      })
      const lastFrame = () => updateProgressBar.mock.lastCall[0]
      wrapper.findComponent(SharedPlaylistButtonBar).vm.$emit('play')
      await vi.advanceTimersByTimeAsync(200)
      expect(lastFrame()).toBeLessThanOrEqual(5)

      entityBar(wrapper).vm.$emit('progress-changed', 40)
      await vi.advanceTimersByTimeAsync(200)
      expect(lastFrame()).toBeGreaterThanOrEqual(44)
      await vi.advanceTimersByTimeAsync(250)
      await nextTick()
      expect(
        wrapper.findComponent({ name: 'SoundViewer' }).props('previewUrl')
      ).toContain('preview-sound-1')
      wrapper.unmount()
    })
  })

  describe('timecode navigation', () => {
    const clickTimeCode = async (wrapper, versionRevision) => {
      wrapper
        .findComponent(SharedCommentsPanel)
        .vm.$emit('time-code-clicked', { versionRevision, frame: 420 })
      await nextTick()
    }
    const frameDisplay = wrapper =>
      wrapper.findComponent(SharedPlaylistButtonBar).props('currentFrameDisplay')

    it('seeks to a timecode of the shared version', async () => {
      const setCurrentFrame = vi.fn()
      const wrapper = mountPlayer({ entities: [shot], setCurrentFrame })
      await clickTimeCode(wrapper, '2')
      expect(setCurrentFrame).toHaveBeenCalledWith(420)
      expect(frameDisplay(wrapper)).toBe('421')
      wrapper.unmount()
    })

    it('ignores a timecode of a version the link does not share', async () => {
      const setCurrentFrame = vi.fn()
      const wrapper = mountPlayer({ entities: [shot], setCurrentFrame })
      await clickTimeCode(wrapper, '1')
      expect(setCurrentFrame).not.toHaveBeenCalledWith(420)
      expect(frameDisplay(wrapper)).toBe('001')
      wrapper.unmount()
    })
  })

  // On a tablet, two fingers pan and zoom the media, over the drawing too,
  // as in the studio players.
  describe('fingers', () => {
    // panzoom moves the image; the bands around it belong to its wrapper.
    const pictureViewer = ({ zoomAt = () => {} } = {}) => ({
      name: 'PictureViewer',
      template: `
        <div class="picture-player">
          <div class="picture-subwrapper">
            <div><img class="picture" /></div>
          </div>
        </div>
      `,
      methods: { panBy: () => {}, resetPanZoom: () => {}, zoomAt }
    })

    // The surface fabric draws on, with the toolbar beside it.
    const AnnotationOverlay = defineComponent({
      name: 'SharedAnnotationOverlay',
      setup(props, { expose }) {
        const overlay = ref(null)
        expose({ overlay, undo: () => {} })
        return () =>
          h('div', { class: 'annotation-overlay' }, [
            h('div', { class: 'annotation-surface', ref: overlay }, [
              h('canvas', { class: 'upper-canvas' })
            ]),
            h('div', { class: 'annotation-toolbar' })
          ])
      }
    })

    const mountDrawing = async options => {
      const wrapper = mountPlayer({
        props: { canComment: true, guestId: 'guest-1' },
        stubs: { SharedAnnotationOverlay: AnnotationOverlay },
        ...options
      })
      wrapper
        .findComponent(SharedPlaylistButtonBar)
        .vm.$emit('update:isAnnotating', true)
      await nextTick()
      return wrapper
    }

    // fabric listens on its canvas.
    const listenLikeFabric = wrapper => {
      const heard = []
      wrapper
        .find('.upper-canvas')
        .element.addEventListener('pointerdown', event =>
          heard.push(event.pointerId)
        )
      return heard
    }

    // A second finger lands beside the first one, then moves away: the
    // length between them doubles.
    const pinch = (first, second) => {
      finger(first, 'pointerdown', { id: 1, x: 100 })
      finger(second, 'pointerdown', { id: 2, x: 200 })
      finger(second, 'pointermove', { id: 2, x: 300 })
    }

    const nextEntity = async wrapper => {
      wrapper.findComponent(SharedPlaylistHeader).vm.$emit('next-entity')
      await nextTick()
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    // panzoom measures a pinch on a two-finger touchstart on the parent of
    // what it moves: a second finger landing beside the image never got
    // there ("zoom requires valid numbers").
    it.each([
      ['picture', [picture], 'img.picture'],
      ['movie', [entity], 'canvas.playlist-movie']
    ])('keeps the fingers on the %s from panzoom', (kind, entities, media) => {
      const wrapper = mountPlayer({
        entities,
        stubs: { PictureViewer: pictureViewer() }
      })
      const element = wrapper.find(media).element
      const heard = vi.fn()
      element.parentElement.addEventListener('touchstart', heard)
      element.dispatchEvent(new Event('touchstart', { bubbles: true }))
      expect(heard).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('pinches a picture from a finger beside it', () => {
      const zoomAt = vi.fn()
      const wrapper = mountPlayer({
        entities: [picture],
        stubs: { PictureViewer: pictureViewer({ zoomAt }) }
      })
      pinch(
        wrapper.find('img.picture').element,
        wrapper.find('.picture-subwrapper').element
      )
      expect(zoomAt).toHaveBeenCalledWith(200, 100, 2)
      wrapper.unmount()
    })

    it('pans the media with one finger', () => {
      const panMovieBy = vi.fn()
      const wrapper = mountPlayer({ panMovieBy })
      const movie = wrapper.find('canvas.playlist-movie').element
      finger(movie, 'pointerdown', { x: 100, y: 100 })
      finger(movie, 'pointermove', { x: 110, y: 95 })
      expect(panMovieBy).toHaveBeenCalledWith(10, -5)
      wrapper.unmount()
    })

    // The class carries touch-action: none, a style jsdom does not apply.
    it.each([
      ['sound', 'mp3'],
      ['3D model', 'glb'],
      ['PDF', 'pdf'],
      ['markdown file', 'md'],
      ['diff', 'diff'],
      ['file to download', 'zip']
    ])(
      'sets the touch-navigation class on a movie or a picture, not on a %s',
      async (kind, extension) => {
        const other = {
          id: 'other-1',
          name: 'other-1',
          preview_file_id: 'preview-other-1',
          preview_file_extension: extension
        }
        const wrapper = mountPlayer({ entities: [entity, other, picture] })
        const isMarked = () =>
          wrapper.find('.video-container').classes('touch-navigation')
        expect(isMarked()).toBe(true)
        await nextEntity(wrapper)
        expect(isMarked()).toBe(false)
        await nextEntity(wrapper)
        expect(isMarked()).toBe(true)
        wrapper.unmount()
      }
    )

    describe('in draw mode', () => {
      it('pinches a movie from beside it onto the drawing', async () => {
        const zoomMovieAt = vi.fn()
        const wrapper = await mountDrawing({ zoomMovieAt })
        pinch(
          wrapper.find('canvas.playlist-movie').element.parentElement,
          wrapper.find('.upper-canvas').element
        )
        expect(zoomMovieAt).toHaveBeenCalledWith(200, 100, 2)
        wrapper.unmount()
      })

      it('pinches over the drawing, out of reach of the tool', async () => {
        vi.useFakeTimers()
        const zoomMovieAt = vi.fn()
        const wrapper = await mountDrawing({ zoomMovieAt })
        const heard = listenLikeFabric(wrapper)
        const drawing = wrapper.find('.upper-canvas').element
        pinch(drawing, drawing)
        vi.advanceTimersByTime(300)
        expect(zoomMovieAt).toHaveBeenCalledWith(200, 100, 2)
        expect(heard).toEqual([])
        wrapper.unmount()
      })

      it('hands one finger on the drawing to the tool', async () => {
        vi.useFakeTimers()
        const wrapper = await mountDrawing()
        const heard = listenLikeFabric(wrapper)
        finger(wrapper.find('.upper-canvas').element, 'pointerdown', {
          x: 100
        })
        // It waits a moment for a second finger.
        expect(heard).toEqual([])
        vi.advanceTimersByTime(300)
        expect(heard).toEqual([1])
        wrapper.unmount()
      })
    })
  })

  describe('full screen', () => {
    const bar = wrapper => wrapper.findComponent(SharedPlaylistButtonBar)
    const toggleFullScreen = async wrapper => {
      bar(wrapper).vm.$emit('toggle-full-screen')
      await flushPromises()
    }
    const changeFullScreen = async (wrapper, element) => {
      setFullScreenElement(element)
      wrapper.element.dispatchEvent(
        new Event('fullscreenchange', { bubbles: true })
      )
      await nextTick()
    }

    afterEach(() => {
      resetFullScreen()
      delete document.exitFullscreen
    })

    it('puts the player full screen, and leaves it on the next click', async () => {
      const wrapper = mountPlayer({ attached: true })
      const requestFullscreen = vi.fn(() => Promise.resolve())
      wrapper.element.requestFullscreen = requestFullscreen
      document.exitFullscreen = vi.fn(() => Promise.resolve())
      await toggleFullScreen(wrapper)
      expect(requestFullscreen).toHaveBeenCalledTimes(1)
      await changeFullScreen(wrapper, wrapper.element)
      expect(bar(wrapper).props('isFullScreen')).toBe(true)
      await toggleFullScreen(wrapper)
      expect(document.exitFullscreen).toHaveBeenCalledTimes(1)
      expect(requestFullscreen).toHaveBeenCalledTimes(1)
      await changeFullScreen(wrapper, null)
      expect(bar(wrapper).props('isFullScreen')).toBe(false)
      wrapper.unmount()
    })

    // The browser refuses without a user gesture, in an iframe without
    // allowfullscreen, or by policy: the button then does nothing.
    it('takes a refusal of the browser as no error', async () => {
      const errorHandler = vi.fn()
      const wrapper = mountPlayer({ config: { errorHandler } })
      // A spy would handle the rejection it returns: a plain function leaves
      // it to the player.
      const requestFullscreen = vi.fn()
      wrapper.element.requestFullscreen = () => {
        requestFullscreen()
        return Promise.reject(new TypeError('Fullscreen request denied'))
      }
      await toggleFullScreen(wrapper)
      expect(requestFullscreen).toHaveBeenCalledTimes(1)
      expect(errorHandler).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  describe('on a phone', () => {
    const PORTRAIT = '(max-width: 768px)'
    const LANDSCAPE = '(max-height: 500px) and (orientation: landscape)'

    const stubScreen = matched => {
      const lists = {}
      globalThis.matchMedia = query => {
        lists[query] = {
          matches: matched.includes(query),
          addEventListener: (name, listener) => {
            lists[query].listener = listener
          },
          removeEventListener: () => {}
        }
        return lists[query]
      }
      return lists
    }
    const bar = wrapper => wrapper.findComponent(SharedPlaylistButtonBar)
    const header = wrapper => wrapper.findComponent(SharedPlaylistHeader)
    const panel = wrapper => wrapper.findComponent(SharedCommentsPanel)
    const strip = wrapper => wrapper.find('.playlisted-entities')
    const toggleFullScreen = async wrapper => {
      bar(wrapper).vm.$emit('toggle-full-screen')
      await nextTick()
    }

    afterEach(() => {
      delete globalThis.matchMedia
    })

    it('leaves the desktop layout alone', () => {
      stubScreen([])
      const wrapper = mountPlayer()
      expect(wrapper.classes()).not.toContain('phone')
      expect(bar(wrapper).props('phone')).toBe(false)
      wrapper.unmount()
    })

    it('keeps the comments open and the strip shown in portrait', () => {
      stubScreen([PORTRAIT])
      const wrapper = mountPlayer()
      expect(wrapper.classes()).toContain('phone')
      expect(wrapper.classes()).not.toContain('phone-landscape')
      expect(bar(wrapper).props('phone')).toBe(true)
      expect(panel(wrapper).exists()).toBe(true)
      expect(strip(wrapper).classes()).not.toContain('hidden')
      wrapper.unmount()
    })

    it('folds the strip in landscape, the comments staying open', () => {
      stubScreen([LANDSCAPE])
      const wrapper = mountPlayer()
      expect(wrapper.classes()).toContain('phone-landscape')
      expect(panel(wrapper).exists()).toBe(true)
      expect(strip(wrapper).classes()).toContain('hidden')
      wrapper.unmount()
    })

    it('folds the strip on a rotation, and unfolds it on the way back', async () => {
      const lists = stubScreen([PORTRAIT])
      const wrapper = mountPlayer()
      lists[LANDSCAPE].matches = true
      lists[LANDSCAPE].listener()
      await nextTick()
      expect(strip(wrapper).classes()).toContain('hidden')
      lists[LANDSCAPE].matches = false
      lists[LANDSCAPE].listener()
      await nextTick()
      expect(strip(wrapper).classes()).not.toContain('hidden')
      wrapper.unmount()
    })

    // iPhones cannot put an element full screen.
    it('fills the page with the media instead of the browser full screen', async () => {
      stubScreen([PORTRAIT])
      const wrapper = mountPlayer()
      const requestFullscreen = vi.fn()
      wrapper.element.requestFullscreen = requestFullscreen
      await toggleFullScreen(wrapper)
      expect(requestFullscreen).not.toHaveBeenCalled()
      expect(wrapper.classes()).toContain('phone-full-screen')
      expect(bar(wrapper).props('isFullScreen')).toBe(true)
      expect(header(wrapper).exists()).toBe(false)
      expect(panel(wrapper).exists()).toBe(false)
      expect(strip(wrapper).classes()).toContain('hidden')
      wrapper.unmount()
    })

    it('gives the panels back on the way out of the full screen', async () => {
      stubScreen([PORTRAIT])
      const wrapper = mountPlayer()
      bar(wrapper).vm.$emit('update:isEntitiesHidden', true)
      await nextTick()
      await toggleFullScreen(wrapper)
      await toggleFullScreen(wrapper)
      expect(wrapper.classes()).not.toContain('phone-full-screen')
      expect(header(wrapper).exists()).toBe(true)
      expect(panel(wrapper).exists()).toBe(true)
      expect(strip(wrapper).classes()).toContain('hidden')
      wrapper.unmount()
    })

    describe('in the landscape full screen', () => {
      const tap = async (wrapper, moved = 0) => {
        const media = wrapper.find('.video-container').element
        const send = (type, clientX) =>
          media.dispatchEvent(new PointerEvent(type, { clientX, clientY: 100 }))
        send('pointerdown', 100)
        send('pointerup', 100 + moved)
        await nextTick()
      }
      const mountFullScreen = async () => {
        stubScreen([LANDSCAPE])
        const wrapper = mountPlayer({ attached: true })
        await toggleFullScreen(wrapper)
        return wrapper
      }

      it('shows only the media', async () => {
        const wrapper = await mountFullScreen()
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      it('keeps the bars of the portrait full screen', async () => {
        stubScreen([PORTRAIT])
        const wrapper = mountPlayer()
        await toggleFullScreen(wrapper)
        expect(wrapper.classes()).not.toContain('bars-hidden')
        wrapper.unmount()
      })

      it('brings the bars back on a tap, and folds them on the next', async () => {
        const wrapper = await mountFullScreen()
        await tap(wrapper)
        expect(wrapper.classes()).not.toContain('bars-hidden')
        await tap(wrapper)
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      it('brings the bars back on a finger tap on the media', async () => {
        const wrapper = await mountFullScreen()
        const movie = wrapper.find('canvas.playlist-movie').element
        finger(movie, 'pointerdown', { x: 100 })
        finger(movie, 'pointerup', { x: 100 })
        await nextTick()
        expect(wrapper.classes()).not.toContain('bars-hidden')
        wrapper.unmount()
      })

      // The second finger of the pinch stays still: its release looked like
      // a tap.
      it('leaves the bars alone after a pinch', async () => {
        const wrapper = await mountFullScreen()
        const movie = wrapper.find('canvas.playlist-movie').element
        finger(movie, 'pointerdown', { id: 1, x: 100 })
        finger(movie, 'pointerdown', { id: 2, x: 200 })
        finger(movie, 'pointermove', { id: 1, x: 50 })
        finger(movie, 'pointerup', { id: 1, x: 50 })
        finger(movie, 'pointerup', { id: 2, x: 200 })
        await nextTick()
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      it('brings the bars back on a tap after a cancelled finger', async () => {
        const wrapper = await mountFullScreen()
        const movie = wrapper.find('canvas.playlist-movie').element
        finger(movie, 'pointerdown', { id: 1, x: 100 })
        finger(movie, 'pointercancel', { id: 1, x: 100 })
        finger(movie, 'pointerdown', { id: 2, x: 100, isPrimary: true })
        finger(movie, 'pointerup', { id: 2, x: 100 })
        await nextTick()
        expect(wrapper.classes()).not.toContain('bars-hidden')
        wrapper.unmount()
      })

      // A release can get lost on the way when the element under the finger
      // leaves the page: sent to that element, it never reaches the window.
      // The next finger to land alone forgets the fingers on such an
      // element, and only those.
      it('brings the bars back on a tap after a lost release', async () => {
        const wrapper = await mountFullScreen()
        const media = wrapper.find('.video-container').element
        const movie = wrapper.find('canvas.playlist-movie').element
        const viewer = media.appendChild(document.createElement('div'))
        const picture = viewer.appendChild(document.createElement('img'))
        finger(picture, 'pointerdown', { id: 1, x: 100 })
        viewer.remove()
        finger(picture, 'pointerup', { id: 1, x: 100 })
        finger(movie, 'pointerdown', { id: 2, x: 100, isPrimary: true })
        finger(movie, 'pointerup', { id: 2, x: 100 })
        await nextTick()
        expect(wrapper.classes()).not.toContain('bars-hidden')
        wrapper.unmount()
      })

      it('brings the bars back on a tap after a pinch whose last release got lost', async () => {
        const wrapper = await mountFullScreen()
        const media = wrapper.find('.video-container').element
        const movie = wrapper.find('canvas.playlist-movie').element
        const viewer = media.appendChild(document.createElement('div'))
        const picture = viewer.appendChild(document.createElement('img'))
        finger(movie, 'pointerdown', { id: 1, x: 100 })
        finger(picture, 'pointerdown', { id: 2, x: 200 })
        finger(movie, 'pointerup', { id: 1, x: 100 })
        viewer.remove()
        finger(picture, 'pointerup', { id: 2, x: 200 })
        finger(movie, 'pointerdown', { id: 3, x: 100, isPrimary: true })
        finger(movie, 'pointerup', { id: 3, x: 100 })
        await nextTick()
        expect(wrapper.classes()).not.toContain('bars-hidden')
        wrapper.unmount()
      })

      // In Chrome, a finger whose element left the page lives on: its next
      // events go to what lies under it.
      it('leaves the bars alone after a pinch with a finger whose element left the page while it was down', async () => {
        const wrapper = await mountFullScreen()
        const media = wrapper.find('.video-container').element
        const movie = wrapper.find('canvas.playlist-movie').element
        const viewer = media.appendChild(document.createElement('div'))
        const picture = viewer.appendChild(document.createElement('img'))
        finger(picture, 'pointerdown', { id: 1, x: 100 })
        viewer.remove()
        finger(movie, 'pointerdown', { id: 2, x: 200 })
        finger(movie, 'pointerup', { id: 2, x: 200 })
        finger(movie, 'pointerup', { id: 1, x: 100 })
        await nextTick()
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      // Firefox can flag a finger landing beside another primary: before 126
      // by its place in the list of touches, and on Android per bug 1909197.
      it('leaves the bars alone after a pinch whose finger put back comes flagged primary', async () => {
        const wrapper = await mountFullScreen()
        const movie = wrapper.find('canvas.playlist-movie').element
        finger(movie, 'pointerdown', { id: 1, x: 100 })
        finger(movie, 'pointerdown', { id: 2, x: 200 })
        finger(movie, 'pointerup', { id: 1, x: 100 })
        finger(movie, 'pointerdown', { id: 3, x: 100, isPrimary: true })
        finger(movie, 'pointerup', { id: 3, x: 100 })
        finger(movie, 'pointerup', { id: 2, x: 200 })
        await nextTick()
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      it('brings the bars back on a tap after a pinch', async () => {
        const wrapper = await mountFullScreen()
        const movie = wrapper.find('canvas.playlist-movie').element
        finger(movie, 'pointerdown', { id: 1, x: 100 })
        finger(movie, 'pointerdown', { id: 2, x: 200 })
        finger(movie, 'pointerup', { id: 1, x: 100 })
        finger(movie, 'pointerup', { id: 2, x: 200 })
        finger(movie, 'pointerdown', { id: 3, x: 100, isPrimary: true })
        finger(movie, 'pointerup', { id: 3, x: 100 })
        await nextTick()
        expect(wrapper.classes()).not.toContain('bars-hidden')
        wrapper.unmount()
      })

      it('leaves the bars alone on a release away from the media', async () => {
        const wrapper = await mountFullScreen()
        const media = wrapper.find('.video-container').element
        const send = (target, type) =>
          target.dispatchEvent(
            new PointerEvent(type, { bubbles: true, clientX: 100 })
          )
        send(media, 'pointerdown')
        send(wrapper.find('.player-row').element, 'pointerup')
        await nextTick()
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      it('leaves the bars alone when the finger pans the media', async () => {
        const wrapper = await mountFullScreen()
        await tap(wrapper, 40)
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      it('hides the bars again on the next full screen', async () => {
        const wrapper = await mountFullScreen()
        await tap(wrapper)
        await toggleFullScreen(wrapper)
        await toggleFullScreen(wrapper)
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })

      it('keeps the bars and ignores the taps while drawing', async () => {
        const wrapper = await mountFullScreen()
        bar(wrapper).vm.$emit('update:isAnnotating', true)
        await nextTick()
        expect(wrapper.classes()).not.toContain('bars-hidden')
        await tap(wrapper)
        bar(wrapper).vm.$emit('update:isAnnotating', false)
        await nextTick()
        expect(wrapper.classes()).toContain('bars-hidden')
        wrapper.unmount()
      })
    })

    it('leaves the full screen on a rotation', async () => {
      const lists = stubScreen([PORTRAIT])
      const wrapper = mountPlayer()
      await toggleFullScreen(wrapper)
      lists[LANDSCAPE].matches = true
      lists[LANDSCAPE].listener()
      await nextTick()
      expect(wrapper.classes()).not.toContain('phone-full-screen')
      expect(panel(wrapper).exists()).toBe(true)
      expect(strip(wrapper).classes()).toContain('hidden')
      wrapper.unmount()
    })
  })
})
