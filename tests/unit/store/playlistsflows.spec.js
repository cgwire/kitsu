// @vitest-environment node

import { vi } from 'vitest'
import { computed } from 'vue'
import { createStore } from 'vuex'

import { DEFAULT_NB_FRAMES_PICTURE, getPlaylistListKey } from '@/lib/playlist'
import client from '@/store/api/client'

vi.mock('@/store/api/client', () => ({
  default: {
    pdel: vi.fn(),
    pget: vi.fn(),
    ppost: vi.fn(),
    ppostFile: vi.fn(),
    pput: vi.fn()
  }
}))

// lib/models pulls the root store in through lib/time.
vi.mock('@/store', () => ({ default: {} }))

const note = { time: 1.2, drawing: { objects: [] } }

// The module reads the production context of other modules, and the shared
// playlist context commits into them: a stand-in holds both.
const buildAppModule = context => ({
  state: {
    currentEpisode: null,
    currentProduction: { id: 'production-1' },
    isCurrentUserClient: false,
    isTVShow: false,
    productions: [],
    sharedProductionId: null,
    ...context
  },
  getters: {
    currentEpisode: state => state.currentEpisode,
    currentProduction: state => state.currentProduction,
    isCurrentUserClient: state => state.isCurrentUserClient,
    isTVShow: state => state.isTVShow,
    taskStatusMap: () => new Map(),
    taskTypeMap: () => new Map()
  },
  mutations: {
    LOAD_PRODUCTIONS_END(state, productions) {
      state.productions = productions
    },
    SET_CURRENT_PRODUCTION(state, productionId) {
      state.sharedProductionId = productionId
    }
  }
})

// The module keeps its state and its pending requests at module level.
const buildStore = async (context = {}) => {
  vi.resetModules()
  const { default: playlists } = await import('@/store/modules/playlists')
  return createStore({
    modules: { app: buildAppModule(context), playlists }
  })
}

// One revision of a task, as Zou nests it under an entry.
const file = (id, revision, fields = {}) => ({
  id,
  revision,
  task_id: `task-of-${id}`,
  extension: 'mp4',
  width: 1920,
  height: 1080,
  duration: 2.5,
  previews: [],
  created_at: `2026-01-0${revision}T10:00:00`,
  ...fields
})

// An entry as Zou serves it: a gone preview leaves no preview_file_id key.
const buildEntry = (entityId, previewFileId, previewFiles = {}) => ({
  id: entityId,
  entity_id: entityId,
  ...(previewFileId && { preview_file_id: previewFileId }),
  preview_files: previewFiles
})

const listPlaylists = (store, playlists) =>
  store.commit('LOAD_PLAYLISTS_END', playlists)

// The answer is the object the page keeps and edits.
const openPlaylist = (store, shots, fields = {}) => {
  client.pget.mockResolvedValueOnce({
    id: 'playlist-1',
    build_jobs: [],
    shots,
    ...fields
  })
  return store.dispatch('loadPlaylist', { id: 'playlist-1' })
}

const ids = list => list.map(({ id }) => id)
const entryKeys = store => [...store.getters.playlistEntryMap.keys()].sort()
const previewIds = playlist =>
  playlist.shots.map(entry => entry.preview_file_id)
const savedEntries = () => client.pput.mock.lastCall[1].shots

describe('Playlists flows', () => {
  beforeEach(() => {
    Object.values(client).forEach(method => method.mockReset())
    client.pput.mockImplementation(async (path, data) => ({
      id: path.split('/').pop(),
      ...data
    }))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('list', () => {
    test('loads the list of the current episode with its filters', async () => {
      const store = await buildStore({
        currentEpisode: { id: 'episode-1' },
        isTVShow: true
      })
      client.pget.mockResolvedValueOnce([
        { id: 'playlist-1' },
        { id: 'playlist-2', entities: [{ id: 'shot-1' }] }
      ])

      const playlists = await store.dispatch('loadPlaylists', {
        sortBy: 'name',
        page: 2,
        taskTypeId: 'task-type-1',
        forEntity: 'asset'
      })

      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/projects/production-1/episodes/episode-1/playlists' +
          '?sort_by=name&page=2&task_type_id=task-type-1&for_entity=asset'
      )
      expect(ids(playlists)).toEqual(['playlist-1', 'playlist-2'])
      expect(ids(store.getters.playlists)).toEqual([
        'playlist-1',
        'playlist-2'
      ])
      const { playlistMap } = store.getters
      expect(playlistMap.get('playlist-1').entities).toEqual([])
      expect(playlistMap.get('playlist-2').entities).toEqual([{ id: 'shot-1' }])
    })

    // The current episode of a movie is whatever a previous page left.
    test.each([
      ['loadPlaylists', {}],
      ['loadMorePlaylists', {}]
    ])('%s reads the whole production of a movie', async (action, query) => {
      const store = await buildStore({ currentEpisode: { id: 'stale' } })
      listPlaylists(store, [{ id: 'playlist-1' }])
      client.pget.mockResolvedValueOnce([])

      await store.dispatch(action, { ...query, taskTypeId: '' })

      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/projects/production-1/playlists' +
          '?sort_by=updated_at&page=1'
      )
    })

    test.each(['loadPlaylists', 'loadMorePlaylists'])(
      '%s waits for the episode of a TV show',
      async action => {
        const store = await buildStore({ isTVShow: true })
        listPlaylists(store, [{ id: 'playlist-1' }])

        await expect(store.dispatch(action, {})).resolves.toEqual([])

        expect(client.pget).not.toHaveBeenCalled()
        expect(ids(store.getters.playlists)).toEqual(['playlist-1'])
      }
    )

    test('empties the list while the next one loads', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }])
      let land
      client.pget.mockReturnValueOnce(
        new Promise(resolve => {
          land = resolve
        })
      )

      const load = store.dispatch('loadPlaylists', {})

      expect(store.getters.playlists).toEqual([])
      land([{ id: 'playlist-2' }])
      await load
      expect(ids(store.getters.playlists)).toEqual(['playlist-2'])
      expect(store.getters.playlistMap.has('playlist-1')).toBe(false)
    })

    test('adds the next page of an episode under the list', async () => {
      const store = await buildStore({
        currentEpisode: { id: 'episode-1' },
        isTVShow: true
      })
      listPlaylists(store, [{ id: 'playlist-1' }])
      client.pget.mockResolvedValueOnce([
        { id: 'playlist-2' },
        { id: 'playlist-3', entities: [{ id: 'shot-1' }] }
      ])

      const page = await store.dispatch('loadMorePlaylists', {
        sortBy: 'name',
        page: 2,
        forEntity: 'shot'
      })

      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/projects/production-1/episodes/episode-1/playlists' +
          '?sort_by=name&page=2&for_entity=shot'
      )
      // The page counts the answer to know whether a next page exists.
      expect(ids(page)).toEqual(['playlist-2', 'playlist-3'])
      expect(ids(store.getters.playlists)).toEqual([
        'playlist-1',
        'playlist-2',
        'playlist-3'
      ])
      const { playlistMap } = store.getters
      expect(playlistMap.get('playlist-2').entities).toEqual([])
      expect(playlistMap.get('playlist-3').entities).toEqual([{ id: 'shot-1' }])
    })

    // Zou pages by offset: a playlist created or moved up during the scroll
    // pushes the last row of a page into the next one.
    test('lists once a playlist the next page repeats', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }, { id: 'playlist-2' }])
      client.pget.mockResolvedValueOnce([
        { id: 'playlist-2' },
        { id: 'playlist-3' }
      ])

      const page = await store.dispatch('loadMorePlaylists', { page: 2 })

      expect(page).toHaveLength(2)
      expect(ids(store.getters.playlists)).toEqual([
        'playlist-1',
        'playlist-2',
        'playlist-3'
      ])
      store.commit('EDIT_PLAYLIST_END', { id: 'playlist-2', name: 'Weeklies' })
      expect(store.getters.playlists[1].name).toBe('Weeklies')
    })

    test('asks no further page of an empty list', async () => {
      const store = await buildStore()

      await expect(
        store.dispatch('loadMorePlaylists', { page: 2 })
      ).resolves.toEqual([])

      expect(client.pget).not.toHaveBeenCalled()
    })
  })

  describe('opened playlist', () => {
    test('indexes the previews and the entries it holds', async () => {
      const store = await buildStore()
      const hasPreview = computed(() =>
        store.getters.previewFileMap.has('comp-1')
      )
      expect(hasPreview.value).toBe(false)
      listPlaylists(store, [{ id: 'playlist-1' }])
      const buildJobs = [{ id: 'job-1', status: 'running' }]

      const playlist = await openPlaylist(
        store,
        [
          buildEntry('shot-1', 'anim-2', {
            'task-type-anim': [file('anim-2', 2), file('anim-1', 1)],
            'task-type-comp': [file('comp-1', 1)]
          }),
          // Zou serves a list, not a map, for an entity without previews.
          buildEntry('shot-2', 'gone-1', [])
        ],
        { build_jobs: buildJobs }
      )

      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/projects/production-1/playlists/playlist-1'
      )
      expect(ids(playlist.shots)).toEqual(['shot-1', 'shot-2'])
      expect([...store.getters.previewFileMap.keys()].sort()).toEqual([
        'anim-1',
        'anim-2',
        'comp-1'
      ])
      expect(entryKeys(store)).toEqual(['shot-1-anim-2', 'shot-2-gone-1'])
      expect(store.getters.playlistMap.get('playlist-1').build_jobs).toEqual(
        buildJobs
      )
      expect(hasPreview.value).toBe(true)
    })

    test('forgets the previews of the playlist opened before', async () => {
      const store = await buildStore()
      await openPlaylist(store, [
        buildEntry('shot-1', 'anim-1', { 'task-type-1': [file('anim-1', 1)] })
      ])

      await openPlaylist(store, undefined, { id: 'playlist-2' })

      expect(store.getters.previewFileMap.size).toBe(0)
      expect(store.getters.playlistEntryMap.size).toBe(0)
    })

    test('leaves the list alone when the playlist is not listed', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-2' }])

      await openPlaylist(store, [buildEntry('shot-1', 'anim-1')])

      expect(ids(store.getters.playlists)).toEqual(['playlist-2'])
      expect(store.getters.playlistMap.has('playlist-1')).toBe(false)
    })

    test('logs a failed load and keeps what is open', async () => {
      const store = await buildStore()
      await openPlaylist(store, [buildEntry('shot-1', 'anim-1')])
      const failure = new Error('Server error')
      client.pget.mockRejectedValueOnce(failure)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})

      await expect(
        store.dispatch('loadPlaylist', { id: 'playlist-2' })
      ).resolves.toEqual({})

      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(entryKeys(store)).toEqual(['shot-1-anim-1'])
    })

    test.each([
      ['joins the list inside its scope', 'episode-1', ['new', 'playlist-1']],
      ['stays out of another scope', 'episode-2', ['playlist-1']]
    ])('a new playlist %s', async (_, episodeId, expected) => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }])
      const playlist = {
        id: 'new',
        project_id: 'production-1',
        episode_id: 'episode-1'
      }
      client.pget.mockResolvedValueOnce(playlist)

      const refreshed = await store.dispatch('refreshPlaylist', {
        id: 'new',
        scope: { productionId: 'production-1', episodeId }
      })

      expect(refreshed).toEqual(playlist)
      expect(ids(store.getters.playlists)).toEqual(expected)
    })

    test('refreshes a listed playlist in place', async () => {
      const store = await buildStore()
      listPlaylists(store, [
        { id: 'playlist-1', name: 'Dailies', for_client: false }
      ])
      client.pget.mockResolvedValueOnce({ id: 'playlist-1', name: 'Weeklies' })

      await store.dispatch('refreshPlaylist', { id: 'playlist-1' })

      expect(store.getters.playlists).toEqual([
        {
          id: 'playlist-1',
          name: 'Weeklies',
          for_client: false,
          entities: []
        }
      ])
    })
  })

  describe('annotations', () => {
    const previewFetches = id =>
      client.pget.mock.calls.filter(
        ([path]) => path === `/api/data/preview-files/${id}`
      )

    const openWithPreview = async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-2', {
          'task-type-anim': [file('anim-2', 2), file('anim-1', 1)]
        })
      ])
      return { store, entry: playlist.shots[0] }
    }

    test('asks nothing without a preview', async () => {
      const store = await buildStore()

      await expect(
        store.dispatch('loadPreviewFileAnnotations', null)
      ).resolves.toEqual([])

      expect(client.pget).not.toHaveBeenCalled()
    })

    test('fetches a preview once for its concurrent readers', async () => {
      const { store, entry } = await openWithPreview()
      client.pget.mockResolvedValueOnce({ id: 'anim-2', annotations: [note] })

      const answers = await Promise.all([
        store.dispatch('loadPreviewFileAnnotations', 'anim-2'),
        store.dispatch('loadPreviewFileAnnotations', 'anim-2')
      ])

      expect(answers).toEqual([[note], [note]])
      expect(previewFetches('anim-2')).toHaveLength(1)
      expect(store.getters.previewFileMap.get('anim-2').annotations).toEqual([
        note
      ])
      expect(entry.preview_file_annotations).toEqual([note])
    })

    test('reads loaded annotations from the preview map', async () => {
      const { store } = await openWithPreview()
      client.pget.mockResolvedValueOnce({ id: 'anim-2', annotations: [] })
      await store.dispatch('loadPreviewFileAnnotations', 'anim-2')

      await expect(
        store.dispatch('loadPreviewFileAnnotations', 'anim-2')
      ).resolves.toEqual([])

      expect(previewFetches('anim-2')).toHaveLength(1)
    })

    test('asks again after a failure', async () => {
      const { store } = await openWithPreview()
      client.pget.mockRejectedValueOnce(new Error('Timeout'))

      await expect(
        store.dispatch('loadPreviewFileAnnotations', 'anim-2')
      ).rejects.toThrow('Timeout')

      client.pget.mockResolvedValueOnce({ id: 'anim-2', annotations: null })
      await expect(
        store.dispatch('loadPreviewFileAnnotations', 'anim-2')
      ).resolves.toEqual([])
      expect(previewFetches('anim-2')).toHaveLength(2)
    })

    test('hands back the annotations of a preview left behind', async () => {
      const { store, entry } = await openWithPreview()
      client.pget.mockResolvedValueOnce({ id: 'other', annotations: [note] })

      await expect(
        store.dispatch('loadPreviewFileAnnotations', 'other')
      ).resolves.toEqual([note])

      expect(store.getters.previewFileMap.has('other')).toBe(false)
      expect(entry.preview_file_annotations).toBeUndefined()
    })

    test('shows the annotations saved on the preview of an entry', async () => {
      const { store, entry } = await openWithPreview()

      store.commit('UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview: { id: 'anim-2' },
        annotations: [note]
      })

      expect(entry.preview_file_annotations).toEqual([note])
      expect(store.getters.previewFileMap.get('anim-2').annotations).toEqual([
        note
      ])
    })

    test('keeps the entry of a preview that is not its own', async () => {
      const { store, entry } = await openWithPreview()

      store.commit('UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview: { id: 'anim-1' },
        annotations: [note]
      })

      expect(entry.preview_file_annotations).toBeUndefined()
      expect(store.getters.previewFileMap.get('anim-1').annotations).toEqual([
        note
      ])
    })

    test('ignores the annotations of a preview of another page', async () => {
      const { store, entry } = await openWithPreview()

      store.commit('UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview: { id: 'other' },
        annotations: [note]
      })

      expect(entry.preview_file_annotations).toBeUndefined()
      expect(store.getters.previewFileMap.has('other')).toBe(false)
    })
  })

  describe('creation, save, and deletion', () => {
    test('creates a playlist on top of the list it was created in', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }])
      store.commit(
        'SET_PLAYLIST_LIST_KEY',
        getPlaylistListKey('production-1', 'episode-1')
      )
      client.ppost.mockResolvedValueOnce({ id: 'playlist-2', name: 'Dailies' })

      const playlist = await store.dispatch('newPlaylist', {
        name: 'Dailies',
        production_id: 'production-1',
        episode_id: 'episode-1',
        for_client: true,
        for_entity: 'asset',
        is_for_all: false,
        task_type_id: 'task-type-1'
      })

      expect(client.ppost).toHaveBeenCalledWith('/api/data/playlists/', {
        name: 'Dailies',
        project_id: 'production-1',
        episode_id: 'episode-1',
        for_client: true,
        for_entity: 'asset',
        is_for_all: false,
        task_type_id: 'task-type-1'
      })
      expect(playlist.id).toBe('playlist-2')
      expect(ids(store.getters.playlists)).toEqual(['playlist-2', 'playlist-1'])
      expect(store.getters.playlistMap.get('playlist-2').name).toBe('Dailies')
    })

    test('saves the fields of the edit form', async () => {
      const store = await buildStore()
      const buildJobs = [{ id: 'job-1' }]
      listPlaylists(store, [
        { id: 'playlist-1', name: 'Dailies', build_jobs: buildJobs }
      ])

      const playlist = await store.dispatch('editPlaylist', {
        data: {
          id: 'playlist-1',
          name: 'Weeklies',
          for_client: false,
          for_entity: 'asset',
          task_type_id: 'task-type-1'
        }
      })

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/playlists/playlist-1',
        {
          name: 'Weeklies',
          for_client: false,
          for_entity: 'asset',
          task_type_id: 'task-type-1'
        }
      )
      expect(playlist.name).toBe('Weeklies')
      const listed = store.getters.playlistMap.get('playlist-1')
      expect(listed.name).toBe('Weeklies')
      // The answer of Zou to a save carries no build jobs.
      expect(listed.build_jobs).toEqual(buildJobs)
    })

    test('clears the task type with the All choice of the form', async () => {
      const store = await buildStore()

      await store.dispatch('editPlaylist', {
        data: { id: 'playlist-1', task_type_id: '' }
      })

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/playlists/playlist-1',
        { task_type_id: null }
      )
    })

    test('logs a refused save and keeps the listed playlist', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1', name: 'Dailies' }])
      const failure = { status: 403 }
      client.pput.mockRejectedValueOnce(failure)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})

      await expect(
        store.dispatch('editPlaylist', {
          data: { id: 'playlist-1', name: 'Weeklies' }
        })
      ).resolves.toBeNull()

      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(store.getters.playlistMap.get('playlist-1').name).toBe('Dailies')
    })

    test('saves nothing for a client', async () => {
      const store = await buildStore({ isCurrentUserClient: true })

      await expect(
        store.dispatch('editPlaylist', { data: { id: 'playlist-1' } })
      ).resolves.toBeUndefined()

      expect(client.pput).not.toHaveBeenCalled()
    })

    test('deletes a playlist from the list', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }, { id: 'playlist-2' }])

      const playlist = await store.dispatch('deletePlaylist', {
        playlist: { id: 'playlist-1' }
      })

      expect(client.pdel).toHaveBeenCalledWith(
        '/api/data/playlists/playlist-1'
      )
      expect(playlist).toEqual({ id: 'playlist-1' })
      expect(ids(store.getters.playlists)).toEqual(['playlist-2'])
      expect(store.getters.playlistMap.has('playlist-1')).toBe(false)
    })

    test('keeps a playlist Zou refused to delete', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }])
      const failure = { status: 403 }
      client.pdel.mockRejectedValueOnce(failure)

      await expect(
        store.dispatch('deletePlaylist', { playlist: { id: 'playlist-1' } })
      ).rejects.toBe(failure)

      expect(ids(store.getters.playlists)).toEqual(['playlist-1'])
      expect(store.getters.playlistMap.has('playlist-1')).toBe(true)
    })
  })

  describe('adding entities', () => {
    const buildPreviewFiles = () => ({
      'task-type-anim': [file('anim-1', 1), file('anim-2', 2)],
      'task-type-comp': [
        file('comp-1', 1, { created_at: '2026-02-01T10:00:00' })
      ]
    })

    const addEntity = (store, playlist, entity, previewFiles, entityMap = {}) =>
      store.dispatch('pushEntityToPlaylist', {
        playlist,
        entity,
        previewFiles,
        entityMap
      })

    test('takes the latest preview of the playlist task type', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(
        store,
        [buildEntry('shot-1', 'preview-1')],
        { task_type_id: 'task-type-anim' }
      )
      const entity = { id: 'shot-2', nb_frames: 30 }
      const previewFiles = buildPreviewFiles()

      const added = await addEntity(store, playlist, entity, previewFiles)

      expect(added).toBe(entity)
      expect(playlist.shots[1]).toMatchObject({
        entity_id: 'shot-2',
        preview_file_id: 'anim-2',
        preview_file_task_id: 'task-of-anim-2',
        preview_file_extension: 'mp4',
        preview_file_revision: 2,
        preview_file_width: 1920,
        preview_file_height: 1080,
        preview_file_duration: 2.5,
        preview_files: previewFiles,
        preview_nb_frames: 30
      })
      expect(savedEntries()).toEqual([
        { entity_id: 'shot-1', preview_file_id: 'preview-1' },
        { entity_id: 'shot-2', preview_file_id: 'anim-2' }
      ])
      expect(store.getters.playlistEntryMap.has('shot-2-anim-2')).toBe(true)
    })

    test('takes the latest preview of any type without a task type', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [])
      const entity = { id: 'shot-2' }

      await addEntity(store, playlist, entity, buildPreviewFiles())

      expect(previewIds(playlist)).toEqual(['comp-1'])
      expect(entity.preview_files['task-type-comp'][0].task_type_id).toBe(
        'task-type-comp'
      )
      expect(playlist.shots[0].preview_nb_frames).toBe(
        DEFAULT_NB_FRAMES_PICTURE
      )
    })

    test('takes the next revision of an entity already in', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(
        store,
        [buildEntry('shot-2', 'anim-2')],
        { task_type_id: 'task-type-anim' }
      )

      await addEntity(store, playlist, { id: 'shot-2' }, buildPreviewFiles(), {
        'shot-2': {}
      })

      expect(previewIds(playlist)).toEqual(['anim-2', 'anim-1'])
    })

    test('adds nothing once every revision of the entity is in', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(
        store,
        [buildEntry('shot-2', 'comp-1')],
        { task_type_id: 'task-type-comp' }
      )

      const added = await addEntity(
        store,
        playlist,
        { id: 'shot-2' },
        buildPreviewFiles(),
        { 'shot-2': {} }
      )

      expect(added).toBeNull()
      expect(playlist.shots).toHaveLength(1)
      expect(client.pput).not.toHaveBeenCalled()
    })

    test('adds an entity with no preview of the task type', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [], {
        task_type_id: 'task-type-fx'
      })
      const entity = { id: 'shot-2', preview_file_id: 'main-preview' }

      await addEntity(store, playlist, entity, buildPreviewFiles())

      expect(savedEntries()).toEqual([
        { entity_id: 'shot-2', preview_file_id: null }
      ])
    })

    test('adds an entity without any preview', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [])

      await addEntity(store, playlist, { id: 'shot-2' }, {})

      expect(savedEntries()).toEqual([
        { entity_id: 'shot-2', preview_file_id: null }
      ])
    })

    test('starts the entries of a playlist that has none', async () => {
      const store = await buildStore()
      const playlist = { id: 'playlist-1' }

      await addEntity(store, playlist, { id: 'shot-2' }, buildPreviewFiles())

      expect(previewIds(playlist)).toEqual(['comp-1'])
    })

    test('hands the entities of a group addition to Zou', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }])
      const shots = [{ entity_id: 'shot-1', preview_file_id: 'preview-1' }]
      client.ppost.mockResolvedValueOnce({ id: 'playlist-1', shots })

      const playlist = await store.dispatch('addEntitiesToPlaylist', {
        playlist: { id: 'playlist-1' },
        entityIds: ['shot-1', 'shot-2']
      })

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/actions/playlists/playlist-1/add-entities',
        { entities: [{ entity_id: 'shot-1' }, { entity_id: 'shot-2' }] }
      )
      expect(playlist.shots).toEqual(shots)
      expect(store.getters.playlistMap.get('playlist-1').shots).toEqual(shots)
    })
  })

  describe('removing an entry', () => {
    test('removes one revision of an entity and saves the rest', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-2'),
        buildEntry('shot-1', 'anim-1'),
        buildEntry('shot-2', 'anim-1')
      ])

      await store.dispatch('removeEntityPreviewFromPlaylist', {
        playlist,
        entity: { id: 'shot-1' },
        previewFileId: 'anim-1'
      })

      expect(savedEntries()).toEqual([
        { entity_id: 'shot-1', preview_file_id: 'anim-2' },
        { entity_id: 'shot-2', preview_file_id: 'anim-1' }
      ])
      expect(entryKeys(store)).toEqual(['shot-1-anim-2', 'shot-2-anim-1'])
    })

    test.each([
      ['another entity', 'shot-2', 'anim-1'],
      ['another revision', 'shot-1', 'anim-2']
    ])('leaves the entries of %s alone', async (_, entityId, previewFileId) => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-1')
      ])

      await store.dispatch('removeEntityPreviewFromPlaylist', {
        playlist,
        entity: { id: entityId },
        previewFileId
      })

      expect(previewIds(playlist)).toEqual(['anim-1'])
      expect(entryKeys(store)).toEqual(['shot-1-anim-1'])
    })

    test('saves a playlist that had no entries', async () => {
      const store = await buildStore()
      const playlist = { id: 'playlist-1' }

      await store.dispatch('removeEntityPreviewFromPlaylist', {
        playlist,
        entity: { id: 'shot-1' },
        previewFileId: 'anim-1'
      })

      expect(savedEntries()).toEqual([])
    })
  })

  describe('order of the entries', () => {
    const order = () => savedEntries().map(entry => entry.entity_id)
    const reference = entityId => ({
      entity_id: entityId,
      preview_file_id: `preview-${entityId}`
    })
    const open = store =>
      openPlaylist(
        store,
        ['shot-1', 'shot-2', 'shot-3'].map(id =>
          buildEntry(id, `preview-${id}`)
        )
      )

    test('puts an entry moved back right after its target', async () => {
      const store = await buildStore()
      const playlist = await open(store)

      await store.dispatch('changePlaylistOrder', {
        playlist,
        info: { before: reference('shot-1'), after: reference('shot-3') }
      })

      expect(order()).toEqual(['shot-1', 'shot-3', 'shot-2'])
    })

    test.each([
      ['entry moved', 'shot-1', 'shot-9'],
      ['target', 'shot-9', 'shot-2']
    ])('moves nothing without its %s', async (_, before, after) => {
      const store = await buildStore()
      const playlist = await open(store)

      await store.dispatch('changePlaylistOrder', {
        playlist,
        info: { before: reference(before), after: reference(after) }
      })

      expect(order()).toEqual(['shot-1', 'shot-2', 'shot-3'])
    })

    test('ignores a move without a playlist', async () => {
      const store = await buildStore()

      await expect(
        store.dispatch('changePlaylistOrder', { playlist: null, info: {} })
      ).resolves.toBeNull()

      expect(client.pput).not.toHaveBeenCalled()
    })
  })

  describe('revision of an entry', () => {
    test('saves the revision picked and tells the strip', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-2')
      ])
      const isTaken = computed(() =>
        store.getters.playlistEntryMap.has('shot-1-anim-1')
      )
      expect(isTaken.value).toBe(false)

      await store.dispatch('changePlaylistPreview', {
        playlist,
        entity: { id: 'shot-1' },
        previewFileId: 'anim-1',
        previousPreviewFileId: 'anim-2'
      })

      expect(savedEntries()).toEqual([
        { entity_id: 'shot-1', preview_file_id: 'anim-1' }
      ])
      expect(entryKeys(store)).toEqual(['shot-1-anim-1'])
      expect(isTaken.value).toBe(true)
    })

    // A temporary playlist is not saved, and its entries only know their id.
    test.each([
      ['a pinned entry', 'anim-2', 'anim-2'],
      ['an entry without preview', '', undefined]
    ])(
      'changes %s of a temporary playlist locally',
      async (_, stored, previous) => {
        const store = await buildStore()
        const playlist = {
          shots: [{ id: 'shot-1', preview_file_id: stored }]
        }

        await store.dispatch('changePlaylistPreview', {
          playlist,
          entity: { id: 'shot-1' },
          previewFileId: 'anim-1',
          previousPreviewFileId: previous,
          remote: false
        })

        expect(previewIds(playlist)).toEqual(['anim-1'])
        expect(entryKeys(store)).toEqual(['shot-1-anim-1'])
        expect(client.pput).not.toHaveBeenCalled()
      }
    )

    test('pins an entry that only knows its id', async () => {
      const store = await buildStore()
      const entry = { id: 'shot-1' }

      store.commit('PIN_PLAYLIST_ENTRY', {
        entry,
        previewFile: file('anim-2', 2)
      })

      expect(entry.preview_file_id).toBe('anim-2')
      expect(entryKeys(store)).toEqual(['shot-1-anim-2'])
    })
  })

  describe('task type of a playlist', () => {
    const buildPreviewFiles = () => ({
      'task-type-anim': [file('anim-2', 2), file('anim-1', 1)],
      'task-type-comp': [
        file('comp-2', 2, {
          task_id: 'task-comp',
          extension: 'png',
          width: 1280,
          height: 720,
          duration: 0,
          annotations: [note]
        }),
        file('comp-1', 1)
      ]
    })

    const changeType = (store, playlist, taskTypeId) =>
      store.dispatch('changePlaylistType', { playlist, taskTypeId })

    test('moves the entries to the latest preview of the type', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-1', buildPreviewFiles()),
        buildEntry('shot-2', 'layout-1', {
          'task-type-layout': [file('layout-1', 1)]
        })
      ])

      await changeType(store, playlist, 'task-type-comp')

      expect(playlist.shots[0]).toMatchObject({
        preview_file_id: 'comp-2',
        preview_file_task_id: 'task-comp',
        preview_file_extension: 'png',
        preview_file_revision: 2,
        preview_file_width: 1280,
        preview_file_height: 720,
        preview_file_duration: 0,
        preview_file_annotations: [note],
        extension: 'png',
        revision: 2,
        width: 1280,
        height: 720,
        duration: 0,
        annotations: [note]
      })
      expect(savedEntries()).toEqual([
        { entity_id: 'shot-1', preview_file_id: 'comp-2' },
        { entity_id: 'shot-2', preview_file_id: 'layout-1' }
      ])
      expect(entryKeys(store)).toEqual(['shot-1-comp-2', 'shot-2-layout-1'])
    })

    test('gives two entries of an entity two revisions', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-2', buildPreviewFiles()),
        buildEntry('shot-1', 'anim-1', buildPreviewFiles())
      ])

      await changeType(store, playlist, 'task-type-comp')

      expect(previewIds(playlist)).toEqual(['comp-2', 'comp-1'])
    })

    test('keeps an entry when another one holds the revision', async () => {
      const store = await buildStore()
      const previewFiles = {
        'task-type-anim': [file('anim-1', 1)],
        'task-type-comp': [file('comp-1', 1)]
      }
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'comp-1', previewFiles),
        buildEntry('shot-1', 'anim-1', previewFiles)
      ])

      await changeType(store, playlist, 'task-type-comp')

      expect(previewIds(playlist)).toEqual(['comp-1', 'anim-1'])
      expect(entryKeys(store)).toEqual(['shot-1-anim-1', 'shot-1-comp-1'])
    })

    // Aligning a mixed playlist on one type goes through the same modal: the
    // entries already on that type must not step back a revision.
    test('keeps an entry on the latest preview of the type', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'comp-1', buildPreviewFiles()),
        buildEntry('shot-2', 'anim-2', buildPreviewFiles())
      ])

      await changeType(store, playlist, 'task-type-anim')

      expect(savedEntries()).toEqual([
        { entity_id: 'shot-1', preview_file_id: 'anim-2' },
        { entity_id: 'shot-2', preview_file_id: 'anim-2' }
      ])
      expect(entryKeys(store)).toEqual(['shot-1-anim-2', 'shot-2-anim-2'])
    })

    // A revision of several files keeps the others in its previews, and the
    // strip is rebuilt from the entries once the change is saved.
    test('takes the other files of the new revision', async () => {
      const store = await buildStore()
      const page = file('comp-2-page-2', 2)
      const playlist = await openPlaylist(store, [
        {
          ...buildEntry('shot-1', 'anim-1', {
            'task-type-anim': [file('anim-1', 1)],
            'task-type-comp': [file('comp-2', 2, { previews: [page] })]
          }),
          preview_file_previews: [file('anim-1-page-2', 1)]
        }
      ])

      await changeType(store, playlist, 'task-type-comp')

      expect(playlist.shots[0].preview_file_previews).toEqual([page])
    })

    test('keeps two entries of an entity on their revisions', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-2', buildPreviewFiles()),
        buildEntry('shot-1', 'anim-1', buildPreviewFiles())
      ])

      await changeType(store, playlist, 'task-type-anim')

      expect(previewIds(playlist)).toEqual(['anim-2', 'anim-1'])
      expect(entryKeys(store)).toEqual(['shot-1-anim-1', 'shot-1-anim-2'])
    })

    test.each(['CHANGE_PLAYLIST_TYPE', 'UPDATE_PLAYLIST_TO_LATEST_VERSION'])(
      '%s ignores a missing playlist',
      async mutation => {
        const store = await buildStore()

        expect(() =>
          store.commit(mutation, { taskTypeId: 'task-type-anim' })
        ).not.toThrow()
      }
    )
  })

  describe('latest version', () => {
    const updateToLatest = (store, playlist) =>
      store.dispatch('updatePlaylistToLatestVersion', { playlist })

    test('moves each entry to the latest revision of its type', async () => {
      const store = await buildStore()
      const previewFiles = {
        'task-type-anim': [
          file('anim-1', 1),
          file('anim-3', 3, { extension: 'png', annotations: [note] }),
          file('anim-2', 2)
        ],
        'task-type-comp': [file('comp-9', 9), file('comp-8', 8)]
      }
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-1', previewFiles),
        buildEntry('shot-2', 'comp-8', previewFiles)
      ])

      await updateToLatest(store, playlist)

      expect(playlist.shots[0]).toMatchObject({
        preview_file_id: 'anim-3',
        preview_file_task_id: 'task-of-anim-3',
        preview_file_extension: 'png',
        preview_file_revision: 3,
        preview_file_width: 1920,
        preview_file_height: 1080,
        preview_file_duration: 2.5,
        preview_file_annotations: [note],
        extension: 'png',
        revision: 3
      })
      expect(savedEntries()).toEqual([
        { entity_id: 'shot-1', preview_file_id: 'anim-3' },
        { entity_id: 'shot-2', preview_file_id: 'comp-9' }
      ])
      expect(entryKeys(store)).toEqual(['shot-1-anim-3', 'shot-2-comp-9'])
    })

    test('takes the other files of the latest revision', async () => {
      const store = await buildStore()
      const page = file('anim-1-page-2', 1)
      const playlist = await openPlaylist(store, [
        {
          ...buildEntry('shot-1', 'anim-1', {
            'task-type-anim': [
              file('anim-2', 2),
              file('anim-1', 1, { previews: [page] })
            ]
          }),
          preview_file_previews: [page]
        }
      ])

      await updateToLatest(store, playlist)

      expect(playlist.shots[0].preview_file_previews).toEqual([])
    })

    test('leaves the entries already up to date', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'anim-2', {
          'task-type-anim': [file('anim-1', 1), file('anim-2', 2)]
        })
      ])

      await updateToLatest(store, playlist)

      expect(previewIds(playlist)).toEqual(['anim-2'])
      expect(playlist.shots[0].revision).toBeUndefined()
      expect(entryKeys(store)).toEqual(['shot-1-anim-2'])
    })

    test('leaves an entry whose preview is no longer known', async () => {
      const store = await buildStore()
      const playlist = await openPlaylist(store, [
        buildEntry('shot-1', 'gone-1', {
          'task-type-anim': [file('anim-2', 2)]
        }),
        buildEntry('shot-2', undefined, [])
      ])

      await updateToLatest(store, playlist)

      expect(previewIds(playlist)).toEqual(['gone-1', undefined])
    })
  })

  describe('build jobs', () => {
    test('deletes a job from Zou and from the listed playlist', async () => {
      const store = await buildStore()
      listPlaylists(store, [
        { id: 'playlist-1', build_jobs: [{ id: 'job-1' }, { id: 'job-2' }] }
      ])

      await store.dispatch('removeBuildJob', {
        id: 'job-1',
        playlist_id: 'playlist-1'
      })

      expect(client.pdel).toHaveBeenCalledWith(
        '/api/data/playlists/playlist-1/jobs/job-1'
      )
      expect(store.getters.playlistMap.get('playlist-1').build_jobs).toEqual([
        { id: 'job-2' }
      ])
    })
  })

  describe('preview files', () => {
    test('shows a validation status before Zou answers', async () => {
      const store = await buildStore()
      const previewFile = { id: 'preview-1', validation_status: 'neutral' }

      const save = store.dispatch('updatePreviewFileValidationStatus', {
        previewFile,
        status: 'validated'
      })

      expect(previewFile.validation_status).toBe('validated')
      await save
      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/preview-files/preview-1',
        { validation_status: 'validated' }
      )
    })
  })

  describe('requests handed to Zou', () => {
    const playlist = { id: 'playlist-1' }
    const data = { key: 'value' }
    const shareToken = 'token'
    const comments = '/api/shared/playlists/token/comments'
    const tempPlaylist = '/api/data/projects/production-1/playlists/temp'
    const running = '/api/data/playlists/preview-files/running'

    test.each([
      [
        'loadEntityPreviewFiles',
        { id: 'shot-1' },
        'pget',
        ['/api/data/playlists/entities/shot-1/preview-files']
      ],
      [
        'getRunningPreviewFiles',
        { limit: 50 },
        'pget',
        [`${running}?limit=50`]
      ],
      [
        'getRunningPreviewFiles',
        { limit: 50, lastPreviewFileId: 'preview-9' },
        'pget',
        [`${running}?limit=50&cursor_preview_file_id=preview-9`]
      ],
      [
        'markPreviewFileAsBroken',
        'preview-1',
        'pput',
        ['/api/data/preview-files/preview-1', { status: 'broken' }]
      ],
      [
        'runPlaylistBuild',
        { playlist },
        'pget',
        ['/api/data/playlists/playlist-1/build/mp4']
      ],
      [
        'runPlaylistBuild',
        { playlist, full: true },
        'pget',
        ['/api/data/playlists/playlist-1/build/mp4?full=true']
      ],
      [
        'loadTempPlaylist',
        { taskIds: ['task-1'] },
        'ppost',
        [tempPlaylist, { task_ids: ['task-1'] }]
      ],
      [
        'loadTempPlaylist',
        { taskIds: ['task-1'], sort: true },
        'ppost',
        [`${tempPlaylist}?sort=true`, { task_ids: ['task-1'] }]
      ],
      [
        'loadTempPlaylistFromEntities',
        { entityIds: ['shot-1'] },
        'ppost',
        [tempPlaylist, { entity_ids: ['shot-1'] }]
      ],
      [
        'loadTempPlaylistFromEntities',
        { entityIds: ['shot-1'], sort: true },
        'ppost',
        [`${tempPlaylist}?sort=true`, { entity_ids: ['shot-1'] }]
      ],
      [
        'notifyClients',
        { playlist, studioId: 'studio-1', departmentId: 'department-1' },
        'ppost',
        [
          '/api/data/playlists/playlist-1/notify-clients',
          { studio_id: 'studio-1', department_id: 'department-1' }
        ]
      ],
      [
        'loadPlaylistShareLinks',
        'playlist-1',
        'pget',
        ['/api/data/playlists/playlist-1/share']
      ],
      [
        'createPlaylistShareLink',
        { playlistId: 'playlist-1', data },
        'ppost',
        ['/api/data/playlists/playlist-1/share', data]
      ],
      [
        'revokePlaylistShareLink',
        { playlistId: 'playlist-1', token: 'token' },
        'pdel',
        ['/api/data/playlists/playlist-1/share/token']
      ],
      [
        'sendPlaylistShareInvitations',
        { playlistId: 'playlist-1', token: 'token', data },
        'ppost',
        ['/api/data/playlists/playlist-1/share/token/invite', data]
      ],
      [
        'postSharedPlaylistGuest',
        { shareToken, data },
        'ppost',
        ['/api/shared/playlists/token/guest', data]
      ],
      ['loadSharedPlaylist', 'token', 'pget', ['/api/shared/playlists/token']],
      [
        'saveSharedPlaylistAnnotations',
        { shareToken, data },
        'pput',
        ['/api/shared/playlists/token/annotations', data]
      ],
      ['loadSharedPlaylistComments', 'token', 'pget', [comments]],
      [
        'postSharedPlaylistComment',
        { shareToken, data },
        'ppost',
        [comments, data]
      ],
      [
        'editSharedPlaylistComment',
        { shareToken, commentId: 'comment-1', data },
        'pput',
        [`${comments}/comment-1`, data]
      ],
      [
        'deleteSharedPlaylistComment',
        { shareToken, commentId: 'comment-1', guestId: 'guest-1' },
        'pdel',
        [`${comments}/comment-1?guest_id=guest-1`]
      ],
      [
        'deleteSharedPlaylistCommentAttachment',
        {
          shareToken,
          commentId: 'comment-1',
          attachmentId: 'file-1',
          guestId: 'guest-1'
        },
        'pdel',
        [`${comments}/comment-1/attachments/file-1?guest_id=guest-1`]
      ]
    ])('%s with %j', async (action, payload, method, request) => {
      const store = await buildStore()
      const answer = { id: 'answer' }
      client[method].mockResolvedValueOnce(answer)

      await expect(store.dispatch(action, payload)).resolves.toBe(answer)

      expect(client[method]).toHaveBeenCalledTimes(1)
      expect(client[method]).toHaveBeenCalledWith(...request)
    })

    test('uploads the files of a guest comment without a time limit', async () => {
      const store = await buildStore()
      const answer = { id: 'answer' }
      client.ppostFile.mockReturnValueOnce({ promise: Promise.resolve(answer) })

      await expect(
        store.dispatch('postSharedPlaylistCommentAttachments', {
          shareToken,
          commentId: 'comment-1',
          formData: data
        })
      ).resolves.toBe(answer)

      expect(client.ppostFile).toHaveBeenCalledExactlyOnceWith(
        `${comments}/comment-1/attachments`,
        data
      )
    })
  })

  describe('shared playlist', () => {
    test.each([
      ['its message', { message: 'Expired', error: 'Ignored' }, 'Expired'],
      ['its error', { error: 'Name missing' }, 'Name missing'],
      ['a plain text answer', 'Too many guests', 'Too many guests'],
      ['nothing for blank text', '   ', ''],
      ['nothing for an unknown answer', { code: 12 }, ''],
      ['nothing without an answer', undefined, '']
    ])('words a refused guest with %s', async (_, body, message) => {
      const store = await buildStore()
      const failure = { status: 400, body }
      client.ppost.mockRejectedValueOnce(failure)

      const error = await store
        .dispatch('postSharedPlaylistGuest', {
          shareToken: 'token',
          data: { first_name: 'Ada' }
        })
        .catch(err => err)

      expect(error).toBeInstanceOf(Error)
      expect(error.message).toBe(message)
      expect(error.cause).toBe(failure)
    })

    test('makes the production of the link the current one', async () => {
      const store = await buildStore()
      const project = { id: 'production-9', name: 'Shared' }
      client.pget.mockResolvedValueOnce({ project })

      const context = await store.dispatch(
        'loadSharedPlaylistContext',
        'token'
      )

      expect(client.pget).toHaveBeenCalledWith(
        '/api/shared/playlists/token/context'
      )
      expect(context.project).toEqual(project)
      expect(store.state.app.productions).toEqual([project])
      expect(store.state.app.sharedProductionId).toBe('production-9')
    })

    test('keeps the productions when the link names none', async () => {
      const store = await buildStore()
      client.pget.mockResolvedValueOnce({})

      await store.dispatch('loadSharedPlaylistContext', 'token')

      expect(store.state.app.productions).toEqual([])
      expect(store.state.app.sharedProductionId).toBeNull()
    })
  })

  describe('end of a session', () => {
    test('forgets the lists and the opened playlist', async () => {
      const store = await buildStore()
      listPlaylists(store, [{ id: 'playlist-1' }])
      await openPlaylist(store, [
        buildEntry('shot-1', 'anim-1', { 'task-type-1': [file('anim-1', 1)] })
      ])

      store.commit('RESET_ALL')

      expect(store.getters.playlists).toEqual([])
      expect(store.getters.playlistMap.size).toBe(0)
      expect(store.getters.previewFileMap.size).toBe(0)
      expect(store.getters.playlistEntryMap.size).toBe(0)
      expect(store.state.playlists.previewFileEntityMap.size).toBe(0)
    })

    // Both maps were swapped for new ones during the session: the reset must
    // not bring back the first ones with what they held.
    test('forgets the maps replaced during the session', async () => {
      const store = await buildStore()
      client.ppost.mockResolvedValueOnce({ id: 'playlist-1' })
      await store.dispatch('newPlaylist', {})
      await openPlaylist(store, [buildEntry('shot-1', 'anim-1')])
      listPlaylists(store, [])
      store.commit('SET_PLAYLIST_ENTRY_MAP', {})

      store.commit('RESET_ALL')

      expect(store.getters.playlistMap.size).toBe(0)
      expect(store.getters.playlistEntryMap.size).toBe(0)
    })
  })

  describe('entries of a temporary playlist', () => {
    test('the entry map follows the playlist built by the modal', async () => {
      const store = await buildStore()
      const isTaken = computed(() =>
        store.getters.playlistEntryMap.has('shot-1-anim-1')
      )
      expect(isTaken.value).toBe(false)

      store.commit('SET_PLAYLIST_ENTRY_MAP', {
        'shot-1-anim-1': buildEntry('shot-1', 'anim-1')
      })

      expect(isTaken.value).toBe(true)
    })

    test('an entity added next skips the revision it holds', async () => {
      const store = await buildStore()
      store.commit('SET_PLAYLIST_ENTRY_MAP', {
        'shot-1-anim-2': buildEntry('shot-1', 'anim-2')
      })
      const playlist = { id: 'playlist-1', shots: [] }

      await store.dispatch('pushEntityToPlaylist', {
        playlist,
        entity: { id: 'shot-1' },
        previewFiles: { 'task-type-1': [file('anim-1', 1), file('anim-2', 2)] },
        entityMap: {}
      })

      expect(previewIds(playlist)).toEqual(['anim-1'])
    })
  })
})
