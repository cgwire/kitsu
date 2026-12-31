// @vitest-environment node

import { vi } from 'vitest'
import { computed } from 'vue'
import { createStore } from 'vuex'

// Importing the assets module transitively pulls in the root store: stub
// it so no Vuex store is built.
vi.mock('@/store', () => ({ default: {} }))
vi.mock('@sentry/vue', () => ({ captureException: vi.fn() }))

vi.mock('@/store/api/client', () => ({
  default: {
    getModel: vi.fn(),
    pdel: vi.fn(),
    pget: vi.fn(),
    pgetNdjson: vi.fn(),
    ppost: vi.fn(),
    pput: vi.fn()
  }
}))

import * as Sentry from '@sentry/vue'

import assetsStore from '@/store/modules/assets'
import assetTypesStore from '@/store/modules/assettypes'
import assetsApi from '@/store/api/assets'
import client from '@/store/api/client'
import entitiesApi from '@/store/api/entities'
import assetTypeStore from '@/store/modules/assettypes'
import episodeStore from '@/store/modules/episodes'
import productionsStore from '@/store/modules/productions'
import tasksStore from '@/store/modules/tasks'
import taskStatusStore from '@/store/modules/taskstatus'
import { buildAssetIndex } from '@/lib/indexing'
import { PAGE_SIZE } from '@/lib/pagination'

import { buildRefusal } from '../fixtures/refusal'

const baseRootGetters = () => ({
  assetTypeMap: new Map(),
  currentProduction: { id: 'p1' },
  currentEpisode: null,
  isTVShow: false,
  userFilters: {},
  userFilterGroups: {},
  personMap: new Map(),
  taskTypeMap: new Map(),
  taskMap: new Map(),
  episodes: []
})

// Run the real mutation against the shared state so the loading flag actually
// flips, reproducing what a live concurrent dispatch would see.
const realCommit = state =>
  vi.fn((type, payload) => assetsStore.mutations[type]?.(state, payload))

describe('Assets store', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    assetsStore.cache.assetsLoadingPromise = null
  })

  describe('loadAssets race conditions', () => {
    test('dedups concurrent calls: the second call resolves to the in-flight assets, not the cleared cache (BUG-2)', async () => {
      const sentinel = [{ id: 'a1', asset_type_id: 't1', name: 'A1' }]
      const getAssets = vi
        .spyOn(assetsApi, 'getAssets')
        .mockResolvedValue(sentinel)
      const state = { isAssetsLoading: false, isAssetsLoadingError: false }
      const commit = realCommit(state)
      const rootGetters = baseRootGetters()
      const ctx = { commit, dispatch: vi.fn(), state, rootGetters }

      const p1 = assetsStore.actions.loadAssets(ctx, { withShared: false })
      expect(state.isAssetsLoading).toBe(true)
      expect(assetsStore.cache.assetsLoadingPromise).toBeTruthy()

      // Second concurrent dispatch while the first is still loading. The guard
      // must hand back the in-flight promise (yielding the real assets), not
      // refetch and not return the freshly-cleared cache — the historical
      // `loadAssets → []` bug returned the emptied cache here.
      const p2 = assetsStore.actions.loadAssets(ctx, { withShared: false })
      // Switch away so the response short-circuits before the heavy
      // LOAD_ASSETS_END commit; both calls still resolve to the loaded assets.
      rootGetters.currentProduction = { id: 'p2' }
      assetsStore.mutations.CLEAR_ASSETS(state)

      const [r1, r2] = await Promise.all([p1, p2])
      expect(getAssets).toHaveBeenCalledTimes(1)
      expect(r1).toEqual(sentinel)
      expect(r2).toEqual(sentinel) // buggy guard resolved to [] instead
    })

    test('does not adopt an in-flight load made for another episode', async () => {
      const buildAsset = id => ({
        id,
        name: id,
        asset_type_id: 't1',
        asset_type_name: 'Char',
        canceled: false,
        tasks: [],
        data: {}
      })
      const assetsA = [buildAsset('a-ep-a')]
      const assetsB = [buildAsset('a-ep-b')]
      let releaseA = () => {}
      const getAssets = vi
        .spyOn(assetsApi, 'getAssets')
        .mockImplementation((production, episode) =>
          episode?.id === 'ep-a'
            ? new Promise(resolve => {
                releaseA = () => resolve(assetsA)
              })
            : Promise.resolve(assetsB)
        )
      const state = {
        isAssetsLoading: false,
        isAssetsLoadingError: false,
        assetsLoadingKey: null,
        assetSearchText: ''
      }
      const commit = realCommit(state)
      const rootGetters = {
        ...baseRootGetters(),
        isTVShow: true,
        currentEpisode: { id: 'ep-a' },
        episodes: [{ id: 'ep-a' }, { id: 'ep-b' }]
      }
      const ctx = { commit, state, rootGetters }
      ctx.dispatch = vi.fn((name, payload) =>
        assetsStore.actions[name](ctx, payload)
      )

      const promiseA = assetsStore.actions.loadAssets(ctx, {
        withShared: false
      })
      // The user picks another episode while the first load is still running.
      rootGetters.currentEpisode = { id: 'ep-b' }
      const promiseB = assetsStore.actions.loadAssets(ctx, {
        withShared: false
      })
      releaseA()

      const [, resultB] = await Promise.all([promiseA, promiseB])
      expect(getAssets).toHaveBeenCalledTimes(2)
      // The episode-B caller must get episode B's assets, not the ones the
      // episode-A load was already fetching.
      expect(resultB.map(asset => asset.id)).toEqual(['a-ep-b'])
    })

    test('a second queued caller resolves with the episode that was loaded', async () => {
      const buildAsset = id => ({
        id,
        name: id,
        asset_type_id: 't1',
        asset_type_name: 'Char',
        canceled: false,
        tasks: [],
        data: {}
      })
      const assetsA = [buildAsset('a-ep-a')]
      let releaseA = () => {}
      const getAssets = vi
        .spyOn(assetsApi, 'getAssets')
        .mockImplementation((production, episode) =>
          episode?.id === 'ep-a'
            ? new Promise(resolve => {
                releaseA = () => resolve(assetsA)
              })
            : Promise.resolve([buildAsset(`a-${episode?.id}`)])
        )
      const state = {
        isAssetsLoading: false,
        isAssetsLoadingError: false,
        assetsLoadingKey: null,
        assetSearchText: ''
      }
      const commit = realCommit(state)
      const rootGetters = {
        ...baseRootGetters(),
        isTVShow: true,
        currentEpisode: { id: 'ep-a' },
        episodes: [{ id: 'ep-a' }, { id: 'ep-b' }, { id: 'ep-c' }]
      }
      const ctx = { commit, state, rootGetters }
      ctx.dispatch = vi.fn((name, payload) =>
        assetsStore.actions[name](ctx, payload)
      )

      // The user clicks through two more episodes while ep-a is still in
      // flight: both queue behind it.
      const promiseA = assetsStore.actions.loadAssets(ctx, {
        withShared: false
      })
      rootGetters.currentEpisode = { id: 'ep-b' }
      const promiseB = assetsStore.actions.loadAssets(ctx, {
        withShared: false
      })
      rootGetters.currentEpisode = { id: 'ep-c' }
      const promiseC = assetsStore.actions.loadAssets(ctx, {
        withShared: false
      })
      releaseA()

      const [, , resultC] = await Promise.all([promiseA, promiseB, promiseC])
      // Once the first queued caller requeues for ep-c, the second must join
      // that load instead of being handed the ep-a assets it merely awaited.
      expect(getAssets).toHaveBeenCalledTimes(2)
      expect(resultC.map(asset => asset.id)).toEqual(['a-ep-c'])
    })

    test('records the loaded scope and clears it with the assets', () => {
      const state = { isAssetsLoading: false, isAssetsLoadingError: false }

      assetsStore.mutations.LOAD_ASSETS_START(state, {
        loadingKey: 'p1/ep-a'
      })
      expect(state.assetsLoadingKey).toEqual('p1/ep-a')
      expect(assetsStore.getters.assetsLoadingKey(state)).toEqual('p1/ep-a')

      assetsStore.mutations.CLEAR_ASSETS(state)
      expect(state.assetsLoadingKey).toBeNull()
    })

    test('ignores a response for a production the user already switched away from (BUG-3)', async () => {
      const sentinel = [{ id: 'a1', asset_type_id: 't1', name: 'A1' }]
      vi.spyOn(assetsApi, 'getAssets').mockResolvedValue(sentinel)
      const state = { isAssetsLoading: false, isAssetsLoadingError: false }
      const commit = realCommit(state)
      const rootGetters = baseRootGetters()
      const ctx = { commit, dispatch: vi.fn(), state, rootGetters }

      const promise = assetsStore.actions.loadAssets(ctx, { withShared: false })
      // User navigates to another production before the response lands, and
      // the load of that production records its own scope.
      rootGetters.currentProduction = { id: 'p2' }
      state.assetsLoadingKey = 'p2/'
      const result = await promise

      expect(result).toEqual(sentinel)
      // Stale response must NOT overwrite the current production's assets...
      expect(commit.mock.calls.map(c => c[0])).not.toContain('LOAD_ASSETS_END')
      // ...and must leave the loading flag to the newer load (reset by CLEAR).
      expect(state.isAssetsLoading).toBe(true)
    })

    // A production switch and back forgets the load in flight, and the load
    // started on return records its own scope: the late response must not
    // land under that newer key.
    test('drops a response whose scope a newer load replaced', async () => {
      vi.spyOn(assetsApi, 'getAssets').mockResolvedValue([
        { id: 'a1', asset_type_id: 't1', name: 'A1' }
      ])
      const state = { isAssetsLoading: false, isAssetsLoadingError: false }
      const commit = realCommit(state)

      const loading = assetsStore.actions.loadAssets(
        { commit, dispatch: vi.fn(), state, rootGetters: baseRootGetters() },
        { withShared: false }
      )
      state.assetsLoadingKey = 'p1/all#partial'
      await loading

      const types = commit.mock.calls.map(([type]) => type)
      expect(types).not.toContain('LOAD_ASSETS_END')
    })

    // The schedule under the all pseudo-episode loads without tasks nor
    // shared assets: a breakdown opened meanwhile must wait for that load,
    // then fetch its own dataset instead of adopting it.
    test('does not join a partial load in flight for a production-wide one', async () => {
      vi.spyOn(assetsApi, 'getAssets').mockResolvedValue([])
      const state = { isAssetsLoading: false, isAssetsLoadingError: false }
      const rootGetters = {
        ...baseRootGetters(),
        isTVShow: true,
        currentEpisode: { id: 'all' }
      }
      const ctx = { commit: realCommit(state), dispatch: vi.fn(), state, rootGetters }

      assetsStore.actions.loadAssets(ctx, { withTasks: false, withShared: false })
      const loading = assetsStore.actions.loadAssets(ctx, { all: true })
      // Switch away so the response short-circuits before LOAD_ASSETS_END.
      state.assetsLoadingKey = 'p2/'
      await loading

      expect(ctx.dispatch).toHaveBeenCalledWith('loadAssets', {
        all: true,
        withShared: true,
        withTasks: true
      })
    })

    // Its flag raised for the production left, no response would ever lower
    // it, and every later load would queue behind it in a loop.
    test('gives up when the production changed while it waited for the episodes', async () => {
      vi.spyOn(assetsApi, 'getAssets').mockResolvedValue([])
      const state = { isAssetsLoading: false, isAssetsLoadingError: false }
      const commit = realCommit(state)
      const rootGetters = { ...baseRootGetters(), isTVShow: true }
      // Like the real loadEpisodes, the fetch also resolves an episode:
      // without one the load stops on the no episode path, guard or not.
      const dispatch = vi.fn(async () => {
        rootGetters.currentProduction = { id: 'p2' }
        rootGetters.currentEpisode = { id: 'ep-a' }
      })

      const result = await assetsStore.actions.loadAssets({
        commit,
        dispatch,
        state,
        rootGetters
      })

      expect(result).toEqual([])
      expect(commit).not.toHaveBeenCalled()
    })
  })

  describe('cache.result aliasing on creation', () => {
    const makeAsset = (id, name) => ({
      id,
      name,
      asset_type_name: 'Char',
      canceled: false,
      timeSpent: 0,
      estimation: 0,
      tasks: [],
      data: {}
    })

    const searchPayload = assetSearch => ({
      assetSearch,
      production: { id: 'p1', descriptors: [] },
      taskStatusMap: new Map(),
      taskTypeMap: new Map(),
      persons: []
    })

    const makeState = () => ({
      assetSorting: [],
      assetTypes: [],
      displayedAssets: [],
      displayedAssetsTimeSpent: 0,
      displayedAssetsEstimation: 0
    })

    beforeEach(() => {
      const existing = makeAsset('a1', 'Existing')
      assetsStore.cache.assets = [existing]
      assetsStore.cache.assetMap = new Map([['a1', existing]])
      assetsStore.cache.assetIndex = {}
      assetsStore.cache.result = []
    })

    test('EDIT_ASSET_END does not duplicate the created asset when cache.result aliases cache.assets', () => {
      const state = makeState()

      // As the load mutations leave them: the SAME array reference.
      assetsStore.cache.result = assetsStore.cache.assets

      assetsStore.mutations.EDIT_ASSET_END(state, {
        newAsset: makeAsset('a2', 'Created'),
        assetTypeMap: new Map()
      })

      // The next rebuild copies cache.result into displayedAssets: the
      // created asset must appear exactly once, not twice.
      assetsStore.mutations.SET_ASSET_SEARCH(state, searchPayload(''))
      expect(state.displayedAssets.filter(a => a.id === 'a2')).toHaveLength(1)
      expect(
        assetsStore.cache.assets.filter(a => a.id === 'a2')
      ).toHaveLength(1)
    })

    test('EDIT_ASSET_END still records the created asset in a distinct cache.result (active search)', () => {
      const state = makeState()

      // Non-empty query: indexSearch returns a fresh array, cache.result is
      // NOT aliased and must keep receiving the created asset.
      assetsStore.mutations.SET_ASSET_SEARCH(state, searchPayload('existing'))
      expect(assetsStore.cache.result).not.toBe(assetsStore.cache.assets)

      assetsStore.mutations.EDIT_ASSET_END(state, {
        newAsset: makeAsset('a2', 'Created'),
        assetTypeMap: new Map()
      })

      expect(
        assetsStore.cache.result.filter(a => a.id === 'a2')
      ).toHaveLength(1)
      expect(
        assetsStore.cache.assets.filter(a => a.id === 'a2')
      ).toHaveLength(1)
    })
  })

  describe('SET_ASSET_SEARCH paging', () => {
    const searchPayload = (assetSearch, options = {}) => ({
      assetSearch,
      production: { id: 'p1', descriptors: [] },
      taskStatusMap: new Map(),
      taskTypeMap: new Map(),
      persons: [],
      ...options
    })

    const makeState = displayedAssets => ({
      assetSorting: [],
      assetTypes: [],
      displayedAssets,
      displayedAssetsTimeSpent: 0,
      displayedAssetsEstimation: 0
    })

    beforeEach(() => {
      assetsStore.cache.assets = Array.from(
        { length: PAGE_SIZE * 3 },
        (_, index) => ({
          id: `a${index}`,
          name: `Asset ${index}`,
          asset_type_name: 'Char',
          canceled: false,
          timeSpent: 0,
          estimation: 0,
          tasks: [],
          data: {}
        })
      )
      assetsStore.cache.assetIndex = {}
      assetsStore.cache.result = []
    })

    // The Assets page keeps its scroll depth across searches.
    test('keeps the number of displayed assets by default', () => {
      const state = makeState(assetsStore.cache.assets.slice(0, PAGE_SIZE * 2))

      assetsStore.mutations.SET_ASSET_SEARCH(state, searchPayload(''))

      expect(state.displayedAssets).toHaveLength(PAGE_SIZE * 2)
    })

    test('comes back to one page when asked to', () => {
      const state = makeState(assetsStore.cache.assets.slice(0, PAGE_SIZE * 2))

      assetsStore.mutations.SET_ASSET_SEARCH(
        state,
        searchPayload('', { isPageReset: true })
      )

      expect(state.displayedAssets).toHaveLength(PAGE_SIZE)
    })
  })

  describe('SET_ASSET_SEARCH ready for filter', () => {
    const makeAsset = (id, readyFor) => ({
      id,
      name: id,
      asset_type_name: 'Char',
      canceled: false,
      ready_for: readyFor,
      timeSpent: 0,
      estimation: 0,
      tasks: [],
      validations: new Map(),
      data: {}
    })

    const taskTypeMap = new Map(
      [
        { id: 'tt-modeling', name: 'Modeling', for_entity: 'Asset' },
        { id: 'tt-lighting', name: 'Lighting', for_entity: 'Shot' },
        { id: 'tt-animation', name: 'Animation', for_entity: 'Shot' }
      ].map(taskType => [taskType.id, taskType])
    )

    beforeEach(() => {
      assetsStore.cache.assets = [
        makeAsset('a1', 'tt-lighting'),
        makeAsset('a2', 'tt-animation'),
        // Zou serializes an unset ready_for with str(None).
        makeAsset('a3', 'None')
      ]
      assetsStore.cache.assetIndex = {}
      assetsStore.cache.result = []
    })

    // An asset is ready for a shot task type, while the task status filters
    // of the page only resolve asset task types.
    test('keeps the assets ready for the given shot task type', () => {
      const state = {
        assetSorting: [],
        assetTypes: [],
        displayedAssets: [],
        displayedAssetsTimeSpent: 0,
        displayedAssetsEstimation: 0
      }

      assetsStore.mutations.SET_ASSET_SEARCH(state, {
        assetSearch: 'readyfor=[lighting]',
        production: { id: 'p1', descriptors: [] },
        taskStatusMap: new Map(),
        taskTypeMap,
        persons: []
      })

      expect(state.displayedAssets.map(asset => asset.id)).toEqual(['a1'])
    })
  })

  describe('LOAD_ASSETS_END', () => {
    test('keeps the task own metadata (task descriptors) on reload', () => {
      taskStatusStore.cache.taskStatusMap = new Map([
        ['ts1', { id: 'ts1', short_name: 'wip' }]
      ])
      const task = {
        id: 't1',
        task_type_id: 'tt1',
        task_status_id: 'ts1',
        assignees: [],
        duration: 0,
        estimation: 0,
        data: { revision_note: 'keep me' }
      }
      const asset = {
        id: 'a1',
        name: 'A1',
        asset_type_id: 'type1',
        asset_type_name: 'Char',
        canceled: false,
        data: { color: 'blue' },
        tasks: [task]
      }
      const taskMap = new Map()

      assetsStore.mutations.LOAD_ASSETS_END(
        { assetSearchText: '' },
        {
          production: { id: 'p1' },
          assets: [asset],
          userFilters: {},
          userFilterGroups: {},
          personMap: new Map(),
          taskMap,
          taskTypeMap: new Map([
            ['tt1', { id: 'tt1', name: 'Modeling', priority: 1 }]
          ])
        }
      )

      expect(taskMap.get('t1').data).toEqual({ revision_note: 'keep me' })
    })

    test('lists the asset types the loaded assets use', () => {
      const state = { assetSearchText: '' }
      assetsStore.mutations.LOAD_ASSETS_END(state, {
        production: { id: 'p1' },
        assets: [
          {
            id: 'a1',
            name: 'A1',
            asset_type_id: 'type1',
            asset_type_name: 'Char',
            tasks: []
          }
        ],
        userFilters: {},
        userFilterGroups: {},
        personMap: new Map(),
        taskMap: new Map(),
        taskTypeMap: new Map()
      })

      const names = assetsStore.getters
        .usedAssetTypes(state)
        .map(assetType => assetType.name)
      expect(names).toEqual(['Char'])
      expect(state.displayedAssetTypes).toBeUndefined()
    })
  })

  describe('COMPUTE_ASSET_TYPE_STATS', () => {
    test('counts the assets of each type along with the task stats', () => {
      assetsStore.cache.assets = [
        { id: 'a1', asset_type_id: 'chars', tasks: [] },
        { id: 'a2', asset_type_id: 'chars', tasks: [] },
        { id: 'a3', asset_type_id: 'props', tasks: [], canceled: true }
      ]
      const state = {}
      assetsStore.mutations.COMPUTE_ASSET_TYPE_STATS(state, {
        taskStatusMap: new Map(),
        taskMap: new Map()
      })
      expect(state.assetTypeAssetCounts).toEqual({ chars: 2 })
      expect(assetsStore.getters.assetTypeAssetCounts(state)).toEqual({
        chars: 2
      })
    })

    test('leaves out the tasks outside the workflow', () => {
      assetsStore.cache.assets = [
        { id: 'a1', asset_type_id: 'chars', tasks: ['t1', 't2'] }
      ]
      const state = {}
      assetsStore.mutations.COMPUTE_ASSET_TYPE_STATS(state, {
        taskStatusMap: new Map([['wip', { id: 'wip', color: '#000000' }]]),
        taskMap: new Map([
          ['t1', { id: 't1', task_type_id: 'modeling', task_status_id: 'wip' }],
          ['t2', { id: 't2', task_type_id: 'rigging', task_status_id: 'wip' }]
        ]),
        isInWorkflow: (_, taskTypeId) => taskTypeId === 'modeling'
      })
      expect(state.assetTypeStats.chars.modeling).toBeDefined()
      expect(state.assetTypeStats.chars.rigging).toBeUndefined()
      expect(state.assetTypeStats.chars.all.wip.count).toBe(1)
    })
  })

  describe('getAssetsCsvLines', () => {
    test('exports the full name for person descriptors, not the id', () => {
      const asset = {
        id: 'a1',
        name: 'A1',
        asset_type_name: 'Char',
        description: '',
        ready_for: 'None',
        data: { reviewer: 'person-1' },
        validations: new Map()
      }
      assetsStore.cache.assets = [asset]
      assetsStore.cache.result = []
      const rootGetters = baseRootGetters()
      rootGetters.currentProduction = {
        id: 'p1',
        descriptors: [
          {
            name: 'Reviewer',
            field_name: 'reviewer',
            data_type: 'person',
            entity_type: 'Asset'
          }
        ]
      }
      rootGetters.personMap = new Map([
        ['person-1', { id: 'person-1', full_name: 'John Doe' }]
      ])
      const state = { assetValidationColumns: [] }

      const lines = assetsStore.actions.getAssetsCsvLines({
        state,
        rootGetters
      })

      expect(lines[0]).toContain('John Doe')
      expect(lines[0]).not.toContain('person-1')
    })

    test('exports the base columns when the production has no descriptors key', () => {
      assetsStore.cache.assets = [
        { id: 'a1', name: 'A1', asset_type_name: 'Char', description: '' }
      ]
      assetsStore.cache.result = []
      const rootGetters = baseRootGetters()
      rootGetters.currentProduction = { id: 'p1' }
      const state = { assetValidationColumns: [] }

      const lines = assetsStore.actions.getAssetsCsvLines({
        state,
        rootGetters
      })

      expect(lines).toEqual([['Char', 'A1', '', '']])
    })

    // Imported back, their lines would copy them into the production.
    test.each([
      ['the list', [], [['Char', 'A1', '', '']]],
      ['a search', ['a1', 'a2'], [['Char', 'A1', '', '']]],
      ['a search that finds nothing else', ['a2'], []]
    ])('leaves the library assets out of %s', (label, resultIds, expected) => {
      assetsStore.cache.assets = [
        { id: 'a1', name: 'A1', asset_type_name: 'Char', description: '' },
        { id: 'a2', name: 'A2', asset_type_name: 'Char', shared: true }
      ]
      assetsStore.cache.result = assetsStore.cache.assets.filter(asset =>
        resultIds.includes(asset.id)
      )
      const rootGetters = baseRootGetters()
      rootGetters.currentProduction = { id: 'p1' }
      const state = { assetValidationColumns: [] }

      const lines = assetsStore.actions.getAssetsCsvLines({
        state,
        rootGetters
      })

      expect(lines).toEqual(expected)
    })

    test('orders the descriptor columns by name and skips the other entity types', () => {
      const asset = {
        id: 'a1',
        name: 'A1',
        asset_type_name: 'Char',
        description: '',
        data: { zeta: 'z', alpha: 'a', other: 'x' },
        validations: new Map()
      }
      assetsStore.cache.assets = [asset]
      assetsStore.cache.result = []
      const rootGetters = baseRootGetters()
      rootGetters.currentProduction = {
        id: 'p1',
        descriptors: [
          {
            name: 'Zeta',
            field_name: 'zeta',
            data_type: 'string',
            entity_type: 'Asset'
          },
          {
            name: 'Alpha',
            field_name: 'alpha',
            data_type: 'string',
            entity_type: 'Asset'
          },
          {
            name: 'Other',
            field_name: 'other',
            data_type: 'string',
            entity_type: 'Shot'
          }
        ]
      }
      const state = { assetValidationColumns: [] }

      const lines = assetsStore.actions.getAssetsCsvLines({
        state,
        rootGetters
      })

      expect(lines[0].slice(4)).toEqual(['a', 'z'])
    })

    // A column named "Constructor" has the field name of a property every
    // object inherits.
    test.each([
      ['boolean', false],
      ['person', ''],
      ['string', undefined]
    ])(
      'exports an empty %s Constructor cell for an asset without a value',
      (dataType, cell) => {
        assetsStore.cache.assets = [
          {
            id: 'a1',
            name: 'A1',
            asset_type_name: 'Char',
            description: '',
            data: {},
            validations: new Map()
          }
        ]
        assetsStore.cache.result = []
        const rootGetters = baseRootGetters()
        rootGetters.currentProduction = {
          id: 'p1',
          descriptors: [
            {
              name: 'Constructor',
              field_name: 'constructor',
              data_type: dataType,
              entity_type: 'Asset'
            }
          ]
        }
        const state = { assetValidationColumns: [] }

        const lines = assetsStore.actions.getAssetsCsvLines({
          state,
          rootGetters
        })

        expect(lines[0].slice(4)).toEqual([cell])
      }
    )
  })

  describe('cache.result maintenance', () => {
    test('REMOVE_ASSET drops the asset from cache.result so it cannot reappear on "show more" (BUG-10)', () => {
      const asset = { id: 'a1', name: 'A1', asset_type_name: 'Char', tasks: [] }
      const other = { id: 'a2', name: 'A2', asset_type_name: 'Char', tasks: [] }
      assetsStore.cache.assetMap = new Map([
        ['a1', asset],
        ['a2', other]
      ])
      assetsStore.cache.assets = [asset, other]
      assetsStore.cache.result = [asset, other]
      const state = {
        displayedAssets: [asset, other],
        displayedAssetsTimeSpent: 0,
        displayedAssetsEstimation: 0
      }

      assetsStore.mutations.REMOVE_ASSET(state, asset)

      expect(assetsStore.cache.result.map(a => a.id)).toEqual(['a2'])
      expect(assetsStore.cache.assets.map(a => a.id)).toEqual(['a2'])
    })
  })

  describe('batched deletion (PERF-4)', () => {
    const buildAsset = (id, options = {}) => ({
      id,
      name: id,
      asset_type_name: 'Char',
      tasks: [],
      canceled: false,
      timeSpent: 10,
      estimation: 20,
      ...options
    })

    const buildState = assets => {
      assetsStore.cache.assetMap = new Map(
        assets.map(asset => [asset.id, asset])
      )
      assetsStore.cache.assets = [...assets]
      assetsStore.cache.result = [...assets]
      assetsStore.cache.assetIndex = buildAssetIndex(assets)
      return {
        displayedAssets: [...assets],
        displayedAssetsTimeSpent: 0,
        displayedAssetsEstimation: 0,
        displayedAssetsLength: assets.length
      }
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    test('REMOVE_ASSETS removes, cancels and recomputes stats in one pass', () => {
      const assets = [
        buildAsset('asset-1'),
        buildAsset('asset-2', { tasks: ['task-1'] }),
        buildAsset('asset-3')
      ]
      const state = buildState(assets)

      assetsStore.mutations.REMOVE_ASSETS(state, {
        removedAssets: [assets[0], assets[2]],
        canceledAssets: [assets[1]]
      })

      expect(assetsStore.cache.assets.map(a => a.id)).toEqual(['asset-2'])
      expect(assetsStore.cache.result.map(a => a.id)).toEqual(['asset-2'])
      expect(state.displayedAssets.map(a => a.id)).toEqual(['asset-2'])
      expect([...assetsStore.cache.assetMap.keys()]).toEqual(['asset-2'])
      expect(assets[1].canceled).toBe(true)
      // Stats recomputed once from the remaining, non-canceled assets.
      expect(state.displayedAssetsTimeSpent).toEqual(0)
      expect(state.displayedAssetsEstimation).toEqual(0)
      expect(state.displayedAssetsLength).toEqual(0)
    })

    test('deleteSelectedAssets deletes in one request and commits once', async () => {
      const assetToRemove = buildAsset('asset-1')
      const assetToCancel = buildAsset('asset-2', { tasks: ['task-1'] })
      buildState([assetToRemove, assetToCancel])
      const state = {
        selectedAssets: new Map([
          ['asset-1', assetToRemove],
          ['asset-2', assetToCancel]
        ])
      }
      const rootGetters = { currentProduction: { id: 'p1' } }

      vi.spyOn(entitiesApi, 'deleteEntities').mockResolvedValue()
      const commit = vi.fn()

      await assetsStore.actions.deleteSelectedAssets({
        state,
        commit,
        rootGetters
      })

      expect(entitiesApi.deleteEntities).toHaveBeenCalledTimes(1)
      expect(entitiesApi.deleteEntities).toHaveBeenCalledWith(
        'p1',
        ['asset-1', 'asset-2'],
        false
      )
      expect(commit).toHaveBeenCalledTimes(1)
      expect(commit).toHaveBeenCalledWith('REMOVE_ASSETS', {
        removedAssets: [assetToRemove],
        canceledAssets: [assetToCancel]
      })
    })

    test('deleteSelectedAssets forces the deletion of an already canceled selection', async () => {
      const canceledAsset = buildAsset('asset-1', {
        canceled: true,
        tasks: ['task-1']
      })
      buildState([canceledAsset])
      const state = {
        selectedAssets: new Map([['asset-1', canceledAsset]])
      }
      const rootGetters = { currentProduction: { id: 'p1' } }

      vi.spyOn(entitiesApi, 'deleteEntities').mockResolvedValue()
      const commit = vi.fn()

      await assetsStore.actions.deleteSelectedAssets({
        state,
        commit,
        rootGetters
      })

      expect(entitiesApi.deleteEntities).toHaveBeenCalledWith(
        'p1',
        ['asset-1'],
        true
      )
      // Really deleted server-side, so it leaves the list instead of staying
      // struck through.
      expect(commit).toHaveBeenCalledWith('REMOVE_ASSETS', {
        removedAssets: [canceledAsset],
        canceledAssets: []
      })
    })
  })
})

describe('Assets store, loadAsset live insertion', () => {
  // A socket event announces an asset created elsewhere: a fresh asset is
  // cast nowhere yet, so its episode alone says whether the loaded dataset
  // should hold it. The single-asset payload carries `episode_id` as a
  // string, empty for the main pack, and no `source_id`. The scope comes from
  // the key the store recorded, not from the topbar: Breakdown loads every
  // asset under a real episode.
  const rootGetters = () => ({
    ...baseRootGetters(),
    isTVShow: true,
    currentEpisode: { id: 'ep-a' },
    people: [],
    taskStatusMap: new Map()
  })

  const committedTypes = async (payload, assetsLoadingKey, asset) => {
    vi.spyOn(assetsApi, 'getAsset').mockResolvedValue({ tasks: [], ...asset })
    const commit = vi.fn()
    await assetsStore.actions.loadAsset(
      { commit, state: { assetsLoadingKey }, rootGetters: rootGetters() },
      payload
    )
    return commit.mock.calls.map(([type]) => type)
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('skips an asset of another episode when asked to stay in scope', async () => {
    const types = await committedTypes(
      { assetId: 'a-scope-1', onlyInScope: true },
      'p1/ep-a',
      { id: 'a-scope-1', episode_id: 'ep-b' }
    )
    expect(types).not.toContain('ADD_ASSET')
  })

  test('adds an asset of the loaded episode', async () => {
    const types = await committedTypes(
      { assetId: 'a-scope-2', onlyInScope: true },
      'p1/ep-a',
      { id: 'a-scope-2', episode_id: 'ep-a' }
    )
    expect(types).toContain('ADD_ASSET')
  })

  test('adds only the assets without episode on the main pack', async () => {
    const inPack = await committedTypes(
      { assetId: 'a-scope-3', onlyInScope: true },
      'p1/main',
      { id: 'a-scope-3', episode_id: '' }
    )
    const inEpisode = await committedTypes(
      { assetId: 'a-scope-4', onlyInScope: true },
      'p1/main',
      { id: 'a-scope-4', episode_id: 'ep-a' }
    )
    expect(inPack).toContain('ADD_ASSET')
    expect(inEpisode).not.toContain('ADD_ASSET')
  })

  test('adds any asset to a production-wide dataset, whatever the topbar shows', async () => {
    const full = await committedTypes(
      { assetId: 'a-scope-5', onlyInScope: true },
      'p1/all',
      { id: 'a-scope-5', episode_id: 'ep-b' }
    )
    const partial = await committedTypes(
      { assetId: 'a-scope-6', onlyInScope: true },
      'p1/all#partial',
      { id: 'a-scope-6', episode_id: 'ep-b' }
    )
    expect(full).toContain('ADD_ASSET')
    expect(partial).toContain('ADD_ASSET')
  })

  // A production switch during the second the handler waits leaves the store
  // on another production: the payload says which one the asset belongs to.
  test('skips an asset of another production', async () => {
    const types = await committedTypes(
      { assetId: 'a-scope-9', onlyInScope: true },
      'p1/all',
      { id: 'a-scope-9', episode_id: 'ep-b', project_id: 'p2' }
    )
    expect(types).not.toContain('ADD_ASSET')
  })

  test('still adds an out-of-scope asset loaded by id', async () => {
    // The detail page reads the map after the load: a deep link to a main
    // pack asset cast in the displayed episode must keep working.
    const types = await committedTypes('a-scope-7', 'p1/ep-a', {
      id: 'a-scope-7',
      episode_id: ''
    })
    expect(types).toContain('ADD_ASSET')
  })

  test('reads the episode from source_id when a payload carries it', async () => {
    const types = await committedTypes(
      { assetId: 'a-scope-8', onlyInScope: true },
      'p1/ep-a',
      { id: 'a-scope-8', source_id: 'ep-a' }
    )
    expect(types).toContain('ADD_ASSET')
  })

  // An update then a deletion within one round trip: the refresh must not
  // bring back the row the deletion removed.
  test('marks the list partial for an asset loaded by id out of its scope', async () => {
    expect(
      await committedTypes('a-other', 'p1/ep-a', {
        id: 'a-other',
        episode_id: 'ep-b',
        project_id: 'p1'
      })
    ).toContain('MARK_ASSETS_PARTIAL')
  })

  test('keeps out a displayed asset deleted during its refresh', async () => {
    assetsStore.cache.assetMap.set('a-gone', { id: 'a-gone' })
    vi.spyOn(assetsApi, 'getAsset').mockImplementation(async () => {
      assetsStore.cache.assetMap.delete('a-gone')
      return { id: 'a-gone', episode_id: 'ep-a', project_id: 'p1', tasks: [] }
    })
    const commit = vi.fn()

    await assetsStore.actions.loadAsset(
      {
        commit,
        state: { assetsLoadingKey: 'p1/ep-a' },
        rootGetters: rootGetters()
      },
      { assetId: 'a-gone', onlyInScope: true }
    )

    expect(commit).not.toHaveBeenCalled()
  })
})

describe('Assets store, loadAsset failure', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The asset page tells a missing asset from a failed load by the error.
  test('hands a failed read to its caller', async () => {
    const failure = Object.assign(new Error('HTTP 404'), { status: 404 })
    vi.spyOn(assetsApi, 'getAsset').mockRejectedValue(failure)
    const commit = vi.fn()

    await expect(
      assetsStore.actions.loadAsset(
        { commit, state: {}, rootGetters: baseRootGetters() },
        'a-missing'
      )
    ).rejects.toBe(failure)
    expect(commit).not.toHaveBeenCalled()
  })
})

describe('Assets store, ADD_ASSET', () => {
  // The episode column and the scope checks read asset.episode_id. The
  // single-asset payload of a TV show carries it as a string, empty for the
  // main pack, and carries no source_id: the list payloads are the ones that
  // carry source_id.
  const addAsset = payload => {
    const state = {
      assetSearchText: '',
      assetSelectionGrid: new Set(),
      displayedAssets: []
    }
    // The mutation completes the asset in place, so it is the object the
    // store keeps: assert on it, not on the fixture.
    const asset = {
      tasks: [],
      project_id: 'p1',
      asset_type_name: 'Character',
      description: '',
      data: {},
      ...payload
    }
    assetsStore.mutations.ADD_ASSET(state, {
      taskStatusMap: new Map(),
      taskTypeMap: new Map(),
      taskMap: new Map(),
      persons: [],
      personMap: new Map(),
      production: { id: 'p1', name: 'Prod', descriptors: [] },
      asset
    })
    return asset
  }

  test('keeps the episode of a single-asset payload', () => {
    const asset = addAsset({ id: 'a-add-1', name: 'A1', episode_id: 'ep-a' })
    expect(asset.episode_id).toEqual('ep-a')
  })

  test('resolves the main pack to no episode', () => {
    const asset = addAsset({ id: 'a-add-2', name: 'A2', episode_id: '' })
    expect(asset.episode_id).toBeNull()
  })

  test('falls back to the source_id the list payloads carry', () => {
    const asset = addAsset({ id: 'a-add-3', name: 'A3', source_id: 'ep-b' })
    expect(asset.episode_id).toEqual('ep-b')
  })

  // An asset created by someone else reaches the list through the socket
  // handler.
  describe('in a loaded list', () => {
    const buildAsset = (id, name) => ({
      id,
      name,
      project_id: 'p1',
      asset_type_name: 'Character',
      description: '',
      data: {},
      tasks: []
    })
    const names = assets => assets.map(({ name }) => name)

    // A list load leaves the result and the list as the same array.
    const loadList = (assets, assetSearchText = '', result = assets) => {
      assetsStore.cache.assets = assets
      assetsStore.cache.result = result
      assetsStore.cache.assetMap = new Map(
        assets.map(asset => [asset.id, asset])
      )
      assetsStore.cache.assetIndex = {}
      return {
        assetSearchText,
        displayedAssets: [...result],
        displayedAssetsCount: result.length,
        displayedAssetsLength: result.length,
        assetSelectionGrid: new Set()
      }
    }

    const add = (state, asset) =>
      assetsStore.mutations.ADD_ASSET(state, {
        taskStatusMap: new Map(),
        taskTypeMap: new Map(),
        taskMap: new Map(),
        persons: [],
        personMap: new Map(),
        production: { id: 'p1', name: 'Prod', descriptors: [] },
        asset
      })

    test('shows the asset with no search', () => {
      const state = loadList([buildAsset('a1', 'Rock')])

      add(state, buildAsset('a2', 'Tree'))

      expect(names(state.displayedAssets)).toEqual(['Rock', 'Tree'])
      expect(names(assetsStore.cache.assets)).toEqual(['Rock', 'Tree'])
      expect(names(assetsStore.cache.result)).toEqual(['Rock', 'Tree'])
      expect(state.displayedAssetsCount).toBe(2)
      expect(state.displayedAssetsLength).toBe(2)
    })

    test('shows the asset once a deletion parted the result from the list', () => {
      const state = loadList([
        buildAsset('a1', 'Boat'),
        buildAsset('a2', 'Rock')
      ])
      assetsStore.mutations.REMOVE_ASSET(state, buildAsset('a1', 'Boat'))

      add(state, buildAsset('a3', 'Tree'))

      expect(names(state.displayedAssets)).toEqual(['Rock', 'Tree'])
      expect(names(assetsStore.cache.assets)).toEqual(['Rock', 'Tree'])
      expect(names(assetsStore.cache.result)).toEqual(['Rock', 'Tree'])
      expect(state.displayedAssetsCount).toBe(2)
    })

    // Between a list load and its search, the result is the whole list.
    test('lists the asset once when the search has not run yet', () => {
      const state = loadList([buildAsset('a1', 'Rock')], 'r')

      add(state, buildAsset('a2', 'Rope'))

      expect(names(assetsStore.cache.assets)).toEqual(['Rock', 'Rope'])
    })

    test('counts the search, not the list, for an asset it asks for', () => {
      const assets = [buildAsset('a1', 'Boat'), buildAsset('a2', 'Rock')]
      const state = loadList(assets, 'ro', [assets[1]])

      add(state, buildAsset('a3', 'Rope'))

      expect(names(state.displayedAssets)).toEqual(['Rock', 'Rope'])
      expect(names(assetsStore.cache.result)).toEqual(['Rock', 'Rope'])
      expect(assetsStore.cache.assets).toHaveLength(3)
      expect(state.displayedAssetsCount).toBe(2)
    })

    test('keeps the rows of a search that does not ask for the asset', () => {
      const assets = [buildAsset('a1', 'Boat'), buildAsset('a2', 'Rock')]
      const state = loadList(assets, 'ro', [assets[1]])

      add(state, buildAsset('a3', 'Tree'))

      expect(names(state.displayedAssets)).toEqual(['Rock'])
      expect(names(assetsStore.cache.result)).toEqual(['Rock'])
      expect(assetsStore.cache.assets).toHaveLength(3)
      expect(state.displayedAssetsCount).toBe(1)
    })

    // The cells of a list are keyed by their position.
    test('keeps the selected cells on their rows', () => {
      const state = loadList([
        buildAsset('a1', 'Boat'),
        buildAsset('a2', 'Tree')
      ])
      state.assetSelectionGrid = new Set(['0-1', '1-1'])

      add(state, buildAsset('a3', 'Rock'))

      expect([...state.assetSelectionGrid]).toEqual(['0-1', '2-1'])
    })

    // The list reads its search with the asset task types, and its ready
    // for filter with the shot ones.
    describe('with the task types of its list', () => {
      const addWithTaskTypes = (state, asset) =>
        assetsStore.mutations.ADD_ASSET(state, {
          taskStatusMap: new Map([
            ['ts-todo', { id: 'ts-todo', name: 'Todo', short_name: 'todo' }]
          ]),
          taskTypeMap: new Map([
            ['tt-anim', { id: 'tt-anim', name: 'Animation', for_entity: 'Shot' }],
            ['tt-model', { id: 'tt-model', name: 'Modeling', for_entity: 'Asset' }]
          ]),
          taskMap: new Map(),
          persons: [],
          personMap: new Map(),
          production: { id: 'p1', name: 'Prod', descriptors: [] },
          asset
        })

      test('ignores a status filter on a shot task type, as the list does', () => {
        const state = loadList([buildAsset('a1', 'Rock')], 'animation=todo')

        addWithTaskTypes(state, buildAsset('a2', 'Tree'))

        expect(names(state.displayedAssets)).toEqual(['Rock', 'Tree'])
      })

      test('still applies a status filter on an asset task type', () => {
        const state = loadList([], 'modeling=todo', [])

        addWithTaskTypes(state, buildAsset('a2', 'Tree'))

        expect(state.displayedAssets).toEqual([])
      })

      test('ignores a ready for filter on an asset task type, as the list does', () => {
        const state = loadList([], 'readyfor=[Modeling]', [])

        addWithTaskTypes(state, {
          ...buildAsset('a2', 'Tree'),
          ready_for: 'tt-other'
        })

        expect(names(state.displayedAssets)).toEqual(['Tree'])
      })

      test('still applies a ready for filter on a shot task type', () => {
        const state = loadList([], 'readyfor=[Animation]', [])

        addWithTaskTypes(state, {
          ...buildAsset('a2', 'Tree'),
          ready_for: 'tt-other'
        })

        expect(state.displayedAssets).toEqual([])
      })
    })

    describe('on a full page', () => {
      const loadPage = () => {
        const assets = Array.from({ length: PAGE_SIZE + 5 }, (_, index) =>
          buildAsset(`a${index}`, `A${String(index + 1).padStart(3, '0')}`)
        )
        return {
          ...loadList(assets),
          displayedAssets: assets.slice(0, PAGE_SIZE),
          assetFilledColumns: 'columns of the page',
          assetSelectionGrid: new Set(['1-0'])
        }
      }

      test('leaves an asset sorted past the page to the next page', () => {
        const state = loadPage()

        add(state, buildAsset('a-new', 'A999'))

        expect(state.displayedAssets).toHaveLength(PAGE_SIZE)
        expect(state.displayedAssets.map(({ id }) => id)).not.toContain('a-new')
        expect(state.assetFilledColumns).toBe('columns of the page')
        expect([...state.assetSelectionGrid]).toEqual(['1-0'])
        expect(state.displayedAssetsCount).toBe(PAGE_SIZE + 6)

        assetsStore.mutations.DISPLAY_MORE_ASSETS(state)

        expect(state.displayedAssets).toHaveLength(PAGE_SIZE + 6)
        expect(state.displayedAssets.at(-1).id).toBe('a-new')
      })

      test('stays full with an asset sorted among its rows', () => {
        const state = loadPage()
        const lastRow = state.displayedAssets.at(-1)

        add(state, buildAsset('a-new', 'A000'))

        expect(state.displayedAssets).toHaveLength(PAGE_SIZE)
        expect(state.displayedAssets[0].id).toBe('a-new')
        expect(state.displayedAssets).not.toContain(lastRow)
        expect([...state.assetSelectionGrid]).toEqual(['2-0'])
      })

      test('moves the selected cells of the next pages along', () => {
        const state = loadPage()
        state.assetSelectionGrid = new Set(['1-0', '103-0'])

        add(state, buildAsset('a-new', 'A102b'))

        expect(state.displayedAssets).toHaveLength(PAGE_SIZE)
        expect([...state.assetSelectionGrid]).toEqual(['1-0', '104-0'])
      })

      test('leaves an asset sorted past the rows of a list holding more', () => {
        const state = loadPage()
        state.displayedAssets = state.displayedAssets.slice(0, PAGE_SIZE - 1)

        add(state, buildAsset('a-new', 'A999'))

        expect(state.displayedAssets).toHaveLength(PAGE_SIZE - 1)
      })
    })

    describe('with a search on the asset types', () => {
      const addCharacter = assetSearchText => {
        const state = {
          ...loadList([], assetSearchText, []),
          assetTypes: [{ id: 'at-char', name: 'Character' }]
        }
        add(state, { ...buildAsset('a1', 'Rock'), asset_type_id: 'at-char' })
        return state
      }

      test('shows an asset of the type asked for', () => {
        expect(names(addCharacter('type=Character').displayedAssets)).toEqual([
          'Rock'
        ])
      })

      test('keeps out an asset of the type left out', () => {
        expect(addCharacter('type=-Character').displayedAssets).toEqual([])
      })
    })

    describe('through loadAsset', () => {
      const load = (state, asset) => {
        vi.spyOn(assetsApi, 'getAsset').mockResolvedValue(asset)
        return assetsStore.actions.loadAsset(
          {
            commit: (type, payload) =>
              assetsStore.mutations[type]?.(state, payload),
            state,
            rootGetters: {
              currentProduction: { id: 'p1', descriptors: [] },
              people: [],
              personMap: new Map(),
              taskMap: new Map(),
              taskStatusMap: new Map(),
              taskTypeMap: new Map()
            }
          },
          asset.id
        )
      }

      afterEach(() => {
        vi.restoreAllMocks()
      })

      test('shows an asset of the loaded list', async () => {
        const state = {
          ...loadList([buildAsset('a1', 'Rock')]),
          assetsLoadingKey: 'p1/'
        }

        await load(state, buildAsset('a2', 'Tree'))

        expect(names(state.displayedAssets)).toEqual(['Rock', 'Tree'])
      })

      // A detail page loads its asset whatever the list holds, and the
      // playlist page reads no row as no list.
      test.each([
        ['no list is loaded', null, 'ep-1'],
        ['the list holds another episode', 'p1/ep-2', 'ep-1']
      ])('leaves the rows alone when %s', async (_, loadingKey, episodeId) => {
        const state = { ...loadList([]), assetsLoadingKey: loadingKey }

        await load(state, { ...buildAsset('a2', 'Tree'), episode_id: episodeId })

        expect(state.displayedAssets).toEqual([])
        expect(state.displayedAssetsCount).toBe(0)
        expect(assetsStore.cache.assetMap.has('a2')).toBe(true)
      })
    })
  })
})

describe('Assets store, partial loads', () => {
  // The schedule loads the assets without tasks nor shared assets: that
  // dataset cannot stand in for the one the list pages display, so its scope
  // must not match theirs.
  const startLoad = options => {
    vi.spyOn(assetsApi, 'getUsedSharedAssets').mockResolvedValue([])
    const state = { isAssetsLoading: false, isAssetsLoadingError: false }
    // The response lands after a production switch, which forgets the scope:
    // it short-circuits before LOAD_ASSETS_END.
    vi.spyOn(assetsApi, 'getAssets').mockImplementation(() =>
      Promise.resolve().then(() => {
        assetsStore.mutations.CLEAR_ASSETS(state)
        return []
      })
    )
    const rootGetters = baseRootGetters()
    const ctx = { commit: realCommit(state), dispatch: vi.fn(), state, rootGetters }
    const loading = assetsStore.actions.loadAssets(ctx, options)
    return { state, loading }
  }

  afterEach(() => {
    vi.restoreAllMocks()
    assetsStore.cache.assetsLoadingPromise = null
  })

  test('a full load records the plain scope', async () => {
    const { state, loading } = startLoad({})
    expect(state.assetsLoadingKey).toBe('p1/')
    await loading
  })

  // Breakdown and Concepts load every asset with the shared assets of the
  // whole instance, the Assets page under all only the ones the production
  // uses: two datasets, two scopes.
  test('a production-wide load records its own scope', async () => {
    vi.spyOn(assetsApi, 'getSharedAssets').mockResolvedValue([])
    const { state, loading } = startLoad({ all: true })
    expect(state.assetsLoadingKey).toBe('p1/all#shared')
    await loading
  })

  test('a partial production-wide load stays partial', async () => {
    const { state, loading } = startLoad({
      all: true,
      withTasks: false,
      withShared: false
    })
    expect(state.assetsLoadingKey).toBe('p1/all#partial')
    await loading
  })

  test('a load without tasks or shared assets records a partial scope', async () => {
    const { state, loading } = startLoad({ withTasks: false, withShared: false })
    expect(state.assetsLoadingKey).not.toBe('p1/')
    expect(state.assetsLoadingKey.startsWith('p1/')).toBe(true)
    await loading
  })
})

describe('Assets store, partial load over the full list', () => {
  // The full list of a scope, the one the Assets page displays, holds every
  // asset a partial load of that scope would fetch, with their tasks: a
  // partial load (the schedule) must not replace it with a poorer dataset.
  const buildAsset = id => ({
    id,
    name: id,
    asset_type_id: 't1',
    asset_type_name: 'Char',
    canceled: false,
    tasks: [],
    data: {}
  })

  afterEach(() => {
    vi.restoreAllMocks()
    assetsStore.cache.assetsLoadingPromise = null
    assetsStore.cache.assets = []
  })

  test('takes the full list of its scope', async () => {
    const getAssets = vi.spyOn(assetsApi, 'getAssets').mockResolvedValue([])
    const assets = [buildAsset('a1')]
    assetsStore.cache.assets = assets
    const state = {
      isAssetsLoading: false,
      isAssetsLoadingError: false,
      assetsLoadingKey: 'p1/'
    }
    const commit = realCommit(state)

    const result = await assetsStore.actions.loadAssets(
      { commit, dispatch: vi.fn(), state, rootGetters: baseRootGetters() },
      { withTasks: false, withShared: false }
    )

    expect(getAssets).not.toHaveBeenCalled()
    expect(commit).not.toHaveBeenCalled()
    expect(state.assetsLoadingKey).toBe('p1/')
    expect(result).toBe(assets)
  })

  test('joins the full list of its scope on its way', async () => {
    let release = () => {}
    const getAssets = vi.spyOn(assetsApi, 'getAssets').mockImplementation(
      () =>
        new Promise(resolve => {
          release = () => resolve([buildAsset('a1')])
        })
    )
    vi.spyOn(assetsApi, 'getUsedSharedAssets').mockResolvedValue([])
    const state = {
      isAssetsLoading: false,
      isAssetsLoadingError: false,
      assetsLoadingKey: null,
      assetSearchText: ''
    }
    const ctx = {
      commit: realCommit(state),
      dispatch: vi.fn(),
      state,
      rootGetters: baseRootGetters()
    }

    const full = assetsStore.actions.loadAssets(ctx)
    const partial = assetsStore.actions.loadAssets(ctx, {
      withTasks: false,
      withShared: false
    })
    release()
    const [, result] = await Promise.all([full, partial])

    expect(getAssets).toHaveBeenCalledTimes(1)
    expect(ctx.dispatch).not.toHaveBeenCalled()
    expect(state.assetsLoadingKey).toBe('p1/')
    expect(result.map(asset => asset.id)).toEqual(['a1'])
  })

  test('still loads the episode the full list does not cover', async () => {
    const getAssets = vi.spyOn(assetsApi, 'getAssets').mockResolvedValue([])
    const state = {
      isAssetsLoading: false,
      isAssetsLoadingError: false,
      assetsLoadingKey: 'p1/ep-a',
      assetSearchText: ''
    }
    const rootGetters = {
      ...baseRootGetters(),
      isTVShow: true,
      currentEpisode: { id: 'ep-b' },
      episodes: [{ id: 'ep-a' }, { id: 'ep-b' }]
    }

    await assetsStore.actions.loadAssets(
      { commit: realCommit(state), dispatch: vi.fn(), state, rootGetters },
      { withTasks: false, withShared: false }
    )

    expect(getAssets).toHaveBeenCalledTimes(1)
    expect(state.assetsLoadingKey).toBe('p1/ep-b#partial')
  })
})

describe('Assets store, LOAD_ASSETS_ERROR', () => {
  // The store logs the failed load: keep that expected error out of the
  // test output.
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The pages decide from the recorded scope whether a reload is needed: a
  // failed load must not leave its scope behind an empty dataset, or they
  // never retry.
  test('forgets the scope of the failed load', () => {
    const state = { assetsLoadingKey: 'p1/ep-a' }
    assetsStore.mutations.LOAD_ASSETS_ERROR(state)
    expect(state.assetsLoadingKey).toBeNull()
  })

  // A production switch starts a new load before the previous one fails:
  // that rejection must not forget the scope of the load running now.
  const failingLoad = () => {
    const rootGetters = { ...baseRootGetters(), currentProduction: { id: 'p1' } }
    let rejectLoad
    vi.spyOn(assetsApi, 'getAssets').mockReturnValue(
      new Promise((resolve, reject) => {
        rejectLoad = reject
      })
    )
    const state = { isAssetsLoading: false }
    const commit = realCommit(state)
    const loading = assetsStore.actions.loadAssets({
      commit,
      dispatch: vi.fn(),
      state,
      rootGetters
    })
    return {
      rootGetters,
      state,
      types: async () => {
        rejectLoad(new Error('down'))
        await loading
        return commit.mock.calls.map(([type]) => type)
      }
    }
  }

  test('forgets the scope when the displayed load fails', async () => {
    const { types } = failingLoad()
    expect(await types()).toContain('LOAD_ASSETS_ERROR')
  })

  test('keeps the scope when the failure comes from the production left', async () => {
    const { rootGetters, state, types } = failingLoad()
    rootGetters.currentProduction = { id: 'p2' }
    assetsStore.mutations.CLEAR_ASSETS(state)
    expect(await types()).not.toContain('LOAD_ASSETS_ERROR')
  })
})
const BUG = new TypeError("Cannot read properties of undefined (reading 'id')")

// The callers count on the load to end: a bug goes to Sentry, which the
// console alone never reached, without a rejection.
describe.each([
  ['a request Zou refuses', buildRefusal(502), []],
  ['a bug', BUG, [[BUG]]]
])('Assets store, a load ended by %s', (_, err, sentToSentry) => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    Sentry.captureException.mockClear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    assetsStore.cache.assetsLoadingPromise = null
  })

  test('logs it, records the failure, and ends', async () => {
    vi.spyOn(assetsApi, 'getAssets').mockRejectedValue(err)
    const state = { isAssetsLoading: false }
    const commit = realCommit(state)
    await expect(assetsStore.actions.loadAssets({
        commit,
        dispatch: vi.fn(),
        state,
        rootGetters: baseRootGetters()
      })).resolves.toEqual([])
    expect(commit.mock.calls.map(([type]) => type)).toContain('LOAD_ASSETS_ERROR')
    expect(console.error.mock.calls).toEqual([['an error occurred while loading assets', err]])
    expect(Sentry.captureException.mock.calls).toEqual(sentToSentry)
  })
})

describe('Assets store, live insertion during a list load', () => {
  afterEach(() => {
    assetsStore.cache.assetsLoadingPromise = null
    assetsStore.cache.assetMap.delete('a-flight-3')
    vi.restoreAllMocks()
  })

  // The list load replaces the whole dataset: inserting before its response
  // lands drops the asset, and no second event announces it again.
  test('waits for the list in flight before inserting', async () => {
    vi.spyOn(assetsApi, 'getAsset').mockResolvedValue({
      id: 'a-flight-1',
      episode_id: 'ep-a',
      project_id: 'p1',
      tasks: []
    })
    let endList
    const state = { isAssetsLoading: true, assetsLoadingKey: 'p1/ep-a' }
    assetsStore.cache.assetsLoadingPromise = new Promise(resolve => {
      endList = () => {
        state.isAssetsLoading = false
        resolve([])
      }
    })
    const commit = vi.fn()

    const loading = assetsStore.actions.loadAsset(
      {
        commit,
        state,
        rootGetters: {
          ...baseRootGetters(),
          isTVShow: true,
          currentEpisode: { id: 'ep-a' },
          people: [],
          taskStatusMap: new Map()
        }
      },
      { assetId: 'a-flight-1', onlyInScope: true }
    )
    await Promise.resolve()
    expect(commit.mock.calls.map(([type]) => type)).not.toContain('ADD_ASSET')

    endList()
    await loading
    expect(commit.mock.calls.map(([type]) => type)).toContain('ADD_ASSET')
  })

  // The fetch waits for the list response: issued after it, the payload is
  // the younger one and refreshes the row the list rebuilt.
  test('fetches once the list load settled and refreshes the row', async () => {
    vi.spyOn(assetsApi, 'getAsset').mockResolvedValue({
      id: 'a-flight-3',
      episode_id: 'ep-a',
      project_id: 'p1',
      name: 'from-socket',
      tasks: []
    })
    let endList
    const state = { isAssetsLoading: true, assetsLoadingKey: 'p1/ep-a' }
    assetsStore.cache.assetsLoadingPromise = new Promise(resolve => {
      endList = () => {
        state.isAssetsLoading = false
        assetsStore.cache.assetMap.set('a-flight-3', {
          id: 'a-flight-3',
          name: 'from-list'
        })
        resolve([])
      }
    })
    const commit = vi.fn()

    const loading = assetsStore.actions.loadAsset(
      {
        commit,
        state,
        rootGetters: {
          ...baseRootGetters(),
          isTVShow: true,
          currentEpisode: { id: 'ep-a' },
          people: [],
          taskStatusMap: new Map()
        }
      },
      { assetId: 'a-flight-3', onlyInScope: true }
    )
    await Promise.resolve()
    expect(assetsApi.getAsset).not.toHaveBeenCalled()
    endList()
    await loading

    expect(assetsApi.getAsset).toHaveBeenCalledWith('a-flight-3')
    expect(commit.mock.calls).toEqual([
      ['UPDATE_ASSET', expect.objectContaining({ name: 'from-socket' })]
    ])
  })

  // An update of an asset the page displayed must not recreate it under the
  // list of the episode switched to meanwhile: the handlers pass onlyInScope.
  test('drops an updated asset once the list in flight replaced its episode', async () => {
    vi.spyOn(assetsApi, 'getAsset').mockResolvedValue({
      id: 'a-flight-2',
      episode_id: 'ep-a',
      project_id: 'p1',
      tasks: []
    })
    let endList
    const state = { isAssetsLoading: true, assetsLoadingKey: 'p1/ep-a' }
    assetsStore.cache.assetsLoadingPromise = new Promise(resolve => {
      endList = () => {
        state.isAssetsLoading = false
        state.assetsLoadingKey = 'p1/ep-b'
        resolve([])
      }
    })
    const commit = vi.fn()

    const loading = assetsStore.actions.loadAsset(
      {
        commit,
        state,
        rootGetters: {
          ...baseRootGetters(),
          isTVShow: true,
          currentEpisode: { id: 'ep-b' },
          people: [],
          taskStatusMap: new Map()
        }
      },
      { assetId: 'a-flight-2', onlyInScope: true }
    )
    await Promise.resolve()
    endList()
    await loading

    expect(commit.mock.calls.map(([type]) => type)).not.toContain('ADD_ASSET')
  })
})

describe('Assets store, UPDATE_ASSET', () => {
  afterEach(() => {
    assetsStore.cache.assetMap.delete('a-upd')
  })

  // A colleague's edit refetches the full entity, whose tasks are objects:
  // the cached ids must survive it, or the task lists come out empty.
  test('keeps the cached task ids', () => {
    const asset = {
      id: 'a-upd',
      name: 'old',
      asset_type_name: 'Props',
      tasks: ['t1']
    }
    assetsStore.cache.assetMap.set('a-upd', asset)
    const state = { displayedAssets: [asset] }
    assetsStore.mutations.UPDATE_ASSET(state, {
      id: 'a-upd',
      name: 'new',
      tasks: [{ id: 't1' }]
    })
    expect(state.displayedAssets[0]).toMatchObject({
      name: 'new',
      tasks: ['t1']
    })
  })
})

describe('Assets store, through a store', () => {
  const buildStore = async (getters = {}) => {
    vi.resetModules()
    const { default: module } = await import('@/store/modules/assets')
    const store = createStore({
      modules: { assets: module },
      getters: {
        assetTypeMap: () => new Map([['at-1', { id: 'at-1', name: 'Props' }]]),
        productionMap: () =>
          new Map([['p1', { id: 'p1', name: 'Caminandes' }]]),
        ...getters
      }
    })
    return { module, store }
  }

  const names = list => list.map(({ name }) => name)

  const cacheAssets = (module, assets) => {
    assets.forEach(asset => module.cache.assetMap.set(asset.id, asset))
    module.cache.result = assets
  }

  beforeEach(() => {
    Object.values(client).forEach(fn => fn.mockReset())
  })

  test('cancels a deleted asset that has tasks', async () => {
    const { module, store } = await buildStore()
    const tree = { id: 'a1', name: 'Tree', tasks: ['t1'] }
    const rock = { id: 'a2', name: 'Rock', tasks: ['t2'] }
    cacheAssets(module, [tree, rock])
    client.pdel.mockResolvedValueOnce()

    await store.dispatch('deleteAsset', { id: 'a1' })

    expect(client.pdel).toHaveBeenCalledWith('/api/data/assets/a1')
    expect(tree.canceled).toBe(true)
    expect(store.state.assets.displayedAssetsLength).toBe(1)
  })

  test('restores a canceled asset', async () => {
    const { module, store } = await buildStore()
    const tree = { id: 'a1', name: 'Tree', tasks: [], canceled: true }
    cacheAssets(module, [tree, { id: 'a2', name: 'Rock', tasks: [] }])
    client.pput.mockResolvedValueOnce({})

    const asset = await store.dispatch('restoreAsset', { id: 'a1' })

    expect(asset).toEqual({ id: 'a1' })
    expect(client.pput).toHaveBeenCalledWith('/api/data/entities/a1', {
      canceled: false
    })
    expect(tree.canceled).toBe(false)
    expect(store.state.assets.displayedAssetsLength).toBe(2)
  })

  test('shares the assets of an asset type, then unshares them', async () => {
    const { store } = await buildStore()
    client.ppost.mockResolvedValue({})

    await store.dispatch('shareAssets', {
      production: { id: 'p1' },
      assetType: { id: 'at-1' },
      assetIds: ['a1']
    })
    await store.dispatch('unshareAssets', { assetIds: ['a1'] })

    expect(client.ppost.mock.calls).toEqual([
      [
        '/api/actions/projects/p1/asset-types/at-1/assets/share/',
        { asset_ids: ['a1'], is_shared: true }
      ],
      ['/api/actions/assets/share/', { asset_ids: ['a1'], is_shared: false }]
    ])
  })

  test('loads the shared assets, then searches them', async () => {
    const { store } = await buildStore()
    client.pget.mockResolvedValueOnce([
      { id: 'a1', name: 'Tree', project_id: 'p1', entity_type_id: 'at-1' },
      { id: 'a2', name: 'Bush', project_id: 'p1', entity_type_id: 'at-1' }
    ])

    await store.dispatch('loadSharedAssets', { production: { id: 'p1' } })

    expect(client.pget).toHaveBeenCalledWith(
      '/api/data/assets?is_shared=true&project_id=p1'
    )
    const shared = store.getters.displayedSharedAssets
    expect(shared.map(({ full_name }) => full_name)).toEqual([
      'Props / Bush',
      'Props / Tree'
    ])
    expect(shared[0].production.name).toBe('Caminandes')
    expect(store.getters.displayedSharedAssetsByType.map(names)).toEqual([
      ['Bush', 'Tree']
    ])

    await store.dispatch('setSharedAssetSearch', 'tree')
    expect(names(store.getters.displayedSharedAssets)).toEqual(['Tree'])
  })

  test('loads the assets a production does not share', async () => {
    const { store } = await buildStore()
    client.pget.mockResolvedValueOnce([
      { id: 'a3', name: 'Rock', project_id: 'p1', entity_type_id: 'at-1' }
    ])

    await store.dispatch('loadUnsharedAssets', { production: { id: 'p1' } })

    expect(client.pget).toHaveBeenCalledWith(
      '/api/data/assets?is_shared=false&project_id=p1'
    )
    expect(store.getters.unsharedAssets).toMatchObject([
      { name: 'Rock', asset_type_name: 'Props', full_name: 'Props / Rock' }
    ])
  })

  test('reports a failed shared asset load', async () => {
    const { store } = await buildStore()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    client.pget.mockRejectedValue(new Error('Server error'))

    await expect(
      store.dispatch('loadSharedAssets', { production: { id: 'p1' } })
    ).rejects.toThrow('Server error')
    await expect(
      store.dispatch('loadUnsharedAssets', { production: { id: 'p1' } })
    ).rejects.toThrow('Server error')

    expect(consoleError).toHaveBeenCalledTimes(2)
    consoleError.mockRestore()
  })

  test('selects assets, then clears the selection', async () => {
    const { store } = await buildStore()
    const tree = { id: 'a1', name: 'Tree' }
    store.state.assets.assetSelectionGrid.add('0-0')

    await store.dispatch('setAssetSelection', { asset: tree, selected: true })
    expect([...store.getters.selectedAssets.keys()]).toEqual(['a1'])
    expect(store.getters.assetSelectionGrid.size).toBe(0)

    await store.dispatch('setAssetSelection', { asset: tree, selected: false })
    expect(store.getters.selectedAssets.size).toBe(0)

    await store.dispatch('setAssetSelection', { asset: tree, selected: true })
    await store.dispatch('clearSelectedAssets')
    expect(store.getters.selectedAssets.size).toBe(0)
  })

  test('keeps the selected CSV file until the import ends', async () => {
    const { store } = await buildStore()
    const formData = { file: 'assets.csv' }

    store.commit('ASSET_CSV_FILE_SELECTED', formData)
    expect(store.getters.assetsCsvFormData).toEqual(formData)

    store.commit('IMPORT_ASSETS_START')
    store.commit('IMPORT_ASSETS_END')
    expect(store.getters.assetsCsvFormData).toBeNull()
  })

  test('locks an asset once per pending save', async () => {
    const { module, store } = await buildStore()
    const tree = { id: 'a1', name: 'Tree' }
    cacheAssets(module, [tree])

    store.commit('LOCK_ASSET', { id: 'a1' })
    store.commit('LOCK_ASSET', { id: 'a1' })
    expect(tree.lock).toBe(2)

    store.commit('UNLOCK_ASSET', { id: 'a1' })
    expect(tree.lock).toBe(1)
    store.commit('UNLOCK_ASSET', { id: 'a1' })
    store.commit('UNLOCK_ASSET', { id: 'a1' })
    expect(tree.lock).toBe(0)
  })

  test('keeps the scroll position of the list', async () => {
    const { store } = await buildStore()

    store.commit('SET_ASSET_LIST_SCROLL_POSITION', 240)

    expect(store.getters.assetListScrollPosition).toBe(240)
  })
})

describe('Assets store, list workflow', () => {
  const production = { id: 'p1', name: 'Caminandes', descriptors: [] }
  const characters = {
    id: 'at-char',
    name: 'Characters',
    task_types: ['tt-model']
  }
  const props = { id: 'at-prop', name: 'Props', task_types: [] }
  const assetTypeMap = new Map([
    [characters.id, characters],
    [props.id, props]
  ])
  const taskTypeMap = new Map([
    ['tt-model', { id: 'tt-model', name: 'Modeling', priority: 1 }],
    ['tt-rig', { id: 'tt-rig', name: 'Rigging', priority: 2 }]
  ])
  const todo = { id: 'ts-todo', short_name: 'todo', color: '#ccc' }
  const feedback = {
    id: 'ts-wfa',
    short_name: 'wfa',
    color: '#f00',
    is_feedback_request: true
  }
  const taskStatusMap = new Map([
    [todo.id, todo],
    [feedback.id, feedback]
  ])
  const personMap = new Map([
    ['person-1', { id: 'person-1', full_name: 'John Doe' }]
  ])
  const propsType = {
    asset_type_id: props.id,
    asset_type_name: props.name,
    entity_type_id: props.id
  }
  // The store and its helpers read the task map of the tasks store.
  const taskMap = tasksStore.state.taskMap

  let rootActions
  let userFilters
  let userFilterGroups

  const buildState = () => ({
    assetValidationColumns: [],
    filteredAssets: [],
    displayedAssets: [],
    displayedAssetsCount: 0,
    displayedAssetsLength: 0,
    displayedAssetsTimeSpent: 0,
    displayedAssetsEstimation: 0,
    assetFilledColumns: {},
    assetSearchText: '',
    assetSelectionGrid: new Set(),
    assetSearchQueries: [],
    assetSearchFilterGroups: [],
    assetSorting: [],
    assetTypeStats: {},
    assetTypeAssetCounts: {},
    assetTypes: [],
    isAssetsLoading: false,
    isAssetsLoadingError: false,
    assetsLoadingKey: null,
    isAssetDescription: false,
    isAssetEstimation: false,
    isAssetResolution: false,
    isAssetTime: false,
    assetsCsvFormData: null,
    assetCreated: '',
    personTasks: [],
    assetListScrollPosition: 0,
    selectedAssets: new Map(),
    displayedSharedAssets: [],
    sharedAssets: [],
    sharedAssetSearchText: '',
    unsharedAssets: []
  })

  const buildStore = ({
    assetTaskTypeIds = ['tt-model', 'tt-rig'],
    isTVShow = false,
    episode = null
  } = {}) =>
    createStore({
      modules: {
        assets: {
          // The actions read the module state directly, as in the app.
          state: assetsStore.state,
          getters: assetsStore.getters,
          actions: assetsStore.actions,
          mutations: assetsStore.mutations
        },
        productions: {
          state: productionsStore.state,
          getters: {
            getAssetTypeWorkflow: productionsStore.getters.getAssetTypeWorkflow,
            isInAssetTypeWorkflow:
              productionsStore.getters.isInAssetTypeWorkflow
          }
        }
      },
      getters: {
        assetTypeMap: () => assetTypeMap,
        currentEpisode: () => episode,
        currentProduction: () => production,
        episodes: () => (episode ? [episode] : []),
        isTVShow: () => isTVShow,
        organisation: () => ({ hours_by_day: 8 }),
        people: () => [],
        personMap: () => personMap,
        productionAssetTaskTypeIds: () => assetTaskTypeIds,
        taskMap: () => taskMap,
        taskStatus: () => [...taskStatusMap.values()],
        taskStatusMap: () => taskStatusMap,
        taskTypeMap: () => taskTypeMap,
        userFilterGroups: () => userFilterGroups,
        userFilters: () => userFilters
      },
      actions: rootActions
    })

  const buildTask = (id, taskTypeId, fields = {}) => ({
    id,
    task_type_id: taskTypeId,
    task_status_id: todo.id,
    duration: 0,
    estimation: 0,
    assignees: [],
    ...fields
  })

  const buildAsset = (id, name, fields = {}) => ({
    id,
    name,
    asset_type_id: characters.id,
    asset_type_name: characters.name,
    entity_type_id: characters.id,
    project_id: production.id,
    description: '',
    data: {},
    tasks: [],
    ...fields
  })

  // What Zou answers to a creation: the entity, without tasks.
  const newAssetPayload = (id, name, fields = {}) => {
    const asset = buildAsset(id, name, fields)
    delete asset.tasks
    return asset
  }

  const newAssetForm = (name, fields = {}) => ({
    name,
    description: '',
    data: {},
    is_shared: false,
    source_id: 'null',
    project_id: production.id,
    entity_type_id: characters.id,
    ...fields
  })

  const load = (store, assets) =>
    store.commit('LOAD_ASSETS_END', {
      production,
      assets,
      userFilters,
      userFilterGroups,
      personMap,
      taskMap,
      taskTypeMap
    })

  const names = list => list.map(({ name }) => name)

  beforeEach(() => {
    Object.values(client).forEach(fn => fn.mockReset())
    Object.assign(assetsStore.state, buildState())
    assetTypeMap.forEach(assetType =>
      assetTypeStore.cache.assetTypeMap.set(assetType.id, assetType)
    )
    taskStatusMap.forEach(status =>
      taskStatusStore.cache.taskStatusMap.set(status.id, status)
    )
    rootActions = { createEntityTasks: vi.fn(), deleteAllTasks: vi.fn() }
    userFilters = {}
    userFilterGroups = {}
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    taskMap.clear()
    assetTypeStore.cache.assetTypeMap.clear()
    taskStatusStore.cache.taskStatusMap.clear()
    episodeStore.cache.episodeMap.clear()
    productionsStore.state.currentProduction = null
    Object.assign(assetsStore.cache, {
      assets: [],
      assetIndex: {},
      assetsLoadingPromise: null,
      result: [],
      sharedAssetIndex: {}
    })
    assetsStore.cache.assetMap.clear()
    assetsStore.cache.removedAssetIds.clear()
  })

  describe('list load', () => {
    test('computes the totals, flags, and columns of the assets', () => {
      userFilters = { asset: { p1: [{ id: 'f1', name: 'props' }] } }
      userFilterGroups = { asset: { p1: [{ id: 'g1', name: 'Mine' }] } }
      const store = buildStore()

      load(store, [
        buildAsset('a2', 'Tree', {
          ...propsType,
          canceled: true,
          tasks: [buildTask('t2', 'tt-rig', { duration: 30 })]
        }),
        buildAsset('a1', 'Rock', {
          tasks: [
            buildTask('t1', 'tt-model', { duration: 60, estimation: 120 })
          ]
        }),
        buildAsset('a3', 'Bush', {
          ...propsType,
          description: 'Green',
          data: { resolution: '2048x858' }
        })
      ])

      expect(names(store.getters.displayedAssets)).toEqual([
        'Rock',
        'Bush',
        'Tree'
      ])
      expect(store.getters.displayedAssetsByType.map(names)).toEqual([
        ['Rock'],
        ['Bush', 'Tree']
      ])
      expect(store.getters.assetsByType.map(names)).toEqual([
        ['Rock'],
        ['Bush']
      ])
      expect(store.getters.displayedAssetsCount).toBe(3)
      expect(store.state.assets.displayedAssetsLength).toBe(2)
      expect(store.getters.isAssetTime).toBe(true)
      expect(store.getters.isAssetEstimation).toBe(true)
      expect(store.getters.isAssetDescription).toBe(true)
      expect(store.getters.isAssetResolution).toBe(true)
      expect(store.getters.assetValidationColumns).toEqual([
        'tt-model',
        'tt-rig'
      ])
      expect(store.getters.assetMap.get('a1').tasks).toEqual(['t1'])
      expect(store.getters.isAssetsLoading).toBe(false)
      expect(store.getters.isAssetsLoadingError).toBe(false)
      expect(store.getters.assetSearchText).toBe('')
      expect(store.state.assets.assetSearchQueries).toEqual([
        { id: 'f1', name: 'props' }
      ])
      expect(store.state.assets.assetSearchFilterGroups).toEqual([
        { id: 'g1', name: 'Mine' }
      ])
    })

    test('loads the assets with the shared assets of the other productions', async () => {
      const store = buildStore()
      client.pgetNdjson.mockResolvedValueOnce([buildAsset('a1', 'Rock')])
      client.pget.mockResolvedValueOnce([
        buildAsset('a1', 'Rock'),
        buildAsset('a9', 'Lamp', { project_id: 'p2' })
      ])

      await store.dispatch('loadAssets')

      expect(client.pgetNdjson).toHaveBeenCalledWith(
        '/api/data/assets/with-tasks?project_id=p1'
      )
      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/projects/p1/assets/shared-used'
      )
      // The shared assets come after the own ones of their type.
      expect(names(store.getters.displayedAssets)).toEqual(['Rock', 'Lamp'])
      expect(store.getters.assetMap.get('a9').shared).toBe(true)
      expect(store.getters.assetMap.get('a1').shared).toBeUndefined()
    })

    test('shows the first page, then the next one', () => {
      const store = buildStore()
      load(
        store,
        Array.from({ length: PAGE_SIZE + 5 }, (_, index) =>
          buildAsset(`a${index}`, `A${String(index).padStart(3, '0')}`)
        )
      )
      expect(store.getters.displayedAssets).toHaveLength(PAGE_SIZE)

      store.dispatch('displayMoreAssets')

      expect(store.getters.displayedAssets).toHaveLength(PAGE_SIZE + 5)
    })

    test('counts the assets and their task statuses by asset type', () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', { tasks: [buildTask('t1', 'tt-model')] }),
        buildAsset('a2', 'Tree', {
          ...propsType,
          tasks: [buildTask('t2', 'tt-model', { task_status_id: 'ts-wfa' })]
        }),
        buildAsset('a3', 'Bush', { ...propsType, canceled: true })
      ])

      store.dispatch('computeAssetTypeStats')

      const stats = store.getters.assetTypeStats
      expect(stats['at-char']['tt-model']['ts-todo'].count).toBe(1)
      expect(stats['at-prop']['tt-model']['ts-wfa'].count).toBe(1)
      expect(stats.all.all['ts-wfa']).toMatchObject({ name: 'wfa', count: 1 })
      expect(store.getters.assetTypeAssetCounts).toEqual({
        'at-char': 1,
        'at-prop': 1
      })
    })

    test('marks the list of a scope partial once', () => {
      const store = buildStore()

      store.state.assets.assetsLoadingKey = 'p1/'
      store.commit('MARK_ASSETS_PARTIAL')
      store.commit('MARK_ASSETS_PARTIAL')
      expect(store.getters.assetsLoadingKey).toBe('p1/#partial')

      store.state.assets.assetsLoadingKey = 'p1/all#shared'
      store.commit('MARK_ASSETS_PARTIAL')
      expect(store.getters.assetsLoadingKey).toBe('p1/all#shared')
    })

    // The list load replaces the whole list, and commits its answer only
    // under the scope it started with.
    test('leaves the scope of a list load started during a read by id', async () => {
      const store = buildStore({ isTVShow: true, episode: { id: 'ep-a' } })
      client.getModel.mockResolvedValueOnce(
        buildAsset('a9', 'Lamp', { episode_id: 'ep-b' })
      )
      let answerList
      client.pgetNdjson.mockImplementationOnce(
        () =>
          new Promise(resolve => {
            answerList = resolve
          })
      )
      client.pget.mockResolvedValueOnce([])

      const reading = store.dispatch('loadAsset', 'a9')
      const loading = store.dispatch('loadAssets')
      await reading
      answerList([buildAsset('a1', 'Rock', { episode_id: 'ep-a' })])
      await loading

      expect(store.getters.isAssetsLoading).toBe(false)
      expect(store.getters.assetsLoadingKey).toBe('p1/ep-a')
      expect(names(store.getters.displayedAssets)).toEqual(['Rock'])
    })

    test('adds an asset loaded by id with its tasks', async () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])
      client.getModel.mockResolvedValueOnce(
        buildAsset('a5', 'Lamp', {
          tasks: [buildTask('t5', 'tt-model', { entity_id: 'a5' })]
        })
      )

      await store.dispatch('loadAsset', 'a5')

      expect(client.getModel).toHaveBeenCalledWith('assets', 'a5', true)
      expect(store.getters.assetMap.get('a5').tasks).toEqual(['t5'])
      expect(taskMap.get('t5').entity_name).toBe('Characters / Lamp')
    })
  })

  describe('creation and edition', () => {
    test('creates an asset, then the tasks its type takes', async () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])
      client.ppost.mockResolvedValueOnce(newAssetPayload('a3', 'Hero'))
      rootActions.createEntityTasks.mockResolvedValueOnce([])

      const asset = await store.dispatch('newAsset', newAssetForm('Hero'))

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/data/projects/p1/asset-types/at-char/assets/new',
        { name: 'Hero', description: '', data: {}, is_shared: false }
      )
      // Modeling only: the Characters workflow leaves Rigging out.
      expect(rootActions.createEntityTasks).toHaveBeenCalledWith(
        expect.anything(),
        { entityId: 'a3', taskTypeIds: ['tt-model'] }
      )
      expect(asset.id).toBe('a3')
      expect(store.getters.assetCreated).toBe('Hero')
      expect(names(store.getters.displayedAssets)).toEqual(['Hero', 'Rock'])
    })

    test('lists the tasks created with a new asset', async () => {
      // As the tasks store does once the tasks are created.
      rootActions.createEntityTasks = ({ commit }, { entityId, taskTypeIds }) =>
        taskTypeIds.map(taskTypeId => {
          const task = buildTask(`t-${taskTypeId}`, taskTypeId, {
            entity_id: entityId
          })
          commit('NEW_TASK_END', { task })
          return task
        })
      const store = buildStore()
      client.ppost.mockResolvedValueOnce(newAssetPayload('a3', 'Hero'))

      await store.dispatch('newAsset', newAssetForm('Hero'))

      expect(store.getters.assetMap.get('a3').tasks).toEqual(['t-tt-model'])
    })

    test('creates no task for a production without asset task types', async () => {
      const store = buildStore({ assetTaskTypeIds: [] })
      client.ppost.mockResolvedValueOnce(
        newAssetPayload('a4', 'Chair', propsType)
      )

      const asset = await store.dispatch(
        'newAsset',
        newAssetForm('Chair', { entity_type_id: props.id })
      )

      expect(asset.id).toBe('a4')
      expect(rootActions.createEntityTasks).not.toHaveBeenCalled()
      expect(store.getters.assetMap.get('a4').asset_type_name).toBe('Props')
    })

    test('refuses an asset named like a listed one', async () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])

      await expect(
        store.dispatch('newAsset', newAssetForm('Rock'))
      ).rejects.toThrow('Asset already exists')

      expect(client.ppost).not.toHaveBeenCalled()
    })

    test('keeps a new asset whose tasks fail to be created', async () => {
      const store = buildStore()
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      client.ppost.mockResolvedValueOnce(newAssetPayload('a3', 'Hero'))
      rootActions.createEntityTasks.mockRejectedValueOnce(
        new Error('Server error')
      )

      await store.dispatch('newAsset', newAssetForm('Hero'))

      expect(consoleError).toHaveBeenCalledWith(new Error('Server error'))
      expect(names(store.getters.displayedAssets)).toEqual(['Hero'])
    })

    test('edits an asset, merges its data, and unlocks it after the save', async () => {
      vi.useFakeTimers()
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          data: { mood: 'calm', resolution: '2048x858' }
        })
      ])
      const rock = store.getters.assetMap.get('a1')
      client.pput.mockResolvedValueOnce({})

      const saving = store.dispatch('editAsset', {
        id: 'a1',
        name: 'Boulder',
        description: 'Big',
        data: { mood: 'angry' },
        entity_type_id: characters.id,
        project_id: production.id
      })
      expect(rock.lock).toBe(1)
      await saving

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/entities/a1',
        expect.objectContaining({ name: 'Boulder', description: 'Big' })
      )
      expect(rock).toMatchObject({
        name: 'Boulder',
        description: 'Big',
        data: { mood: 'angry', resolution: '2048x858' }
      })
      expect(store.getters.displayedAssets[0].name).toBe('Boulder')
      vi.advanceTimersByTime(2000)
      expect(rock.lock).toBe(0)
    })

    test('refuses to give an asset the name of another one', async () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock'), buildAsset('a2', 'Tree')])

      await expect(
        store.dispatch('editAsset', { id: 'a2', name: 'Rock' })
      ).rejects.toThrow('Asset already exists')

      expect(client.pput).not.toHaveBeenCalled()
    })

    // Zou checks the name again only when the name, the type, the project, or
    // the parent changes, and per type: two assets of different types may
    // share a name. Its asset list gives asset_type_id, not entity_type_id.
    const loadTwoTrees = store =>
      load(store, [
        buildAsset('a1', 'Tree', { entity_type_id: undefined }),
        buildAsset('a2', 'Tree', { ...propsType, entity_type_id: undefined })
      ])

    test.each([
      [
        'from its modal',
        {
          name: 'Tree',
          description: 'Tall',
          entity_type_id: props.id,
          project_id: production.id
        }
      ],
      ['from a cell', { description: 'Tall' }]
    ])(
      'saves an asset keeping a name another asset shares, %s',
      async (_, edit) => {
        const store = buildStore()
        loadTwoTrees(store)
        client.pput.mockResolvedValueOnce({})

        await store.dispatch('editAsset', { id: 'a2', ...edit })

        expect(client.pput).toHaveBeenCalledWith(
          '/api/data/entities/a2',
          expect.objectContaining({ description: 'Tall' })
        )
      }
    )

    test.each([
      ['with its name', { name: 'Tree', entity_type_id: characters.id }],
      ['sent alone', { entity_type_id: characters.id }]
    ])(
      'refuses to give an asset the type of another one of its name, %s',
      async (_, edit) => {
        const store = buildStore()
        loadTwoTrees(store)

        await expect(
          store.dispatch('editAsset', { id: 'a2', ...edit })
        ).rejects.toThrow('Asset already exists')

        expect(client.pput).not.toHaveBeenCalled()
      }
    )

    // Deleted for good from another session while its modal was open.
    test('saves an asset gone from the list without listing it again', async () => {
      vi.useFakeTimers()
      // editAsset reads the asset types of their store, as in the app.
      assetTypesStore.cache.assetTypeMap.set(characters.id, characters)
      onTestFinished(() => assetTypesStore.cache.assetTypeMap.clear())
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock'), buildAsset('a2', 'Tree')])
      store.commit('REMOVE_ASSET', { id: 'a2' })
      client.pput.mockRejectedValueOnce(new Error('Entity not found'))

      await expect(
        store.dispatch('editAsset', newAssetForm('Tree v2', { id: 'a2' }))
      ).rejects.toThrow('Entity not found')

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/entities/a2',
        expect.objectContaining({ name: 'Tree v2' })
      )
      expect(names(store.getters.displayedAssets)).toEqual(['Rock'])
      expect(store.getters.assetMap.has('a2')).toBe(false)
    })

    // The list and the pages show an edit before Zou answers.
    test('puts back what an edit Zou refuses changed', async () => {
      vi.useFakeTimers()
      // editAsset reads the asset types of their store, as in the app.
      assetTypeMap.forEach(type =>
        assetTypesStore.cache.assetTypeMap.set(type.id, type)
      )
      onTestFinished(() => assetTypesStore.cache.assetTypeMap.clear())
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock', { data: { mood: 'calm' } })])
      const rock = store.getters.assetMap.get('a1')
      client.pput.mockRejectedValueOnce(new Error('Bad Request'))

      await expect(
        store.dispatch('editAsset', {
          id: 'a1',
          name: 'Boulder',
          description: 'Big',
          data: { mood: 'angry', size: 'XL' },
          entity_type_id: props.id
        })
      ).rejects.toThrow('Bad Request')

      expect(rock).toMatchObject({
        name: 'Rock',
        description: '',
        asset_type_name: 'Characters',
        data: { mood: 'calm' }
      })
      expect(rock.data.size).toBeUndefined()
      expect(store.getters.displayedAssets[0]).toMatchObject({
        name: 'Rock',
        asset_type_name: 'Characters'
      })
    })

    // A text cell of the list saves the asset at each keystroke.
    test('puts back the value typed over by saves Zou refuses in turn', async () => {
      vi.useFakeTimers()
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])
      const rock = store.getters.assetMap.get('a1')
      const refusals = []
      client.pput.mockImplementation(
        () =>
          new Promise((resolve, reject) => {
            refusals.push(reject)
          })
      )

      const saves = ['B', 'Bi', 'Big'].map(description =>
        store.dispatch('editAsset', { id: 'a1', description }).catch(err => err)
      )
      refusals.forEach(refuse => refuse(new Error('Bad Request')))
      await Promise.all(saves)

      expect(rock.description).toBe('')
      expect(store.getters.displayedAssets[0].description).toBe('')
    })
  })

  // The rows read the assets of the displayed list: a row that missed the
  // change kept the look and the buttons of an active asset.
  describe('cancel and restore', () => {
    test('shows a canceled asset as canceled in its row, then restored', async () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          canceled: false,
          tasks: [buildTask('t1', 'tt-model')]
        }),
        buildAsset('a2', 'Tree', {
          canceled: false,
          tasks: [buildTask('t2', 'tt-model')]
        })
      ])
      // A row keeps the entry it renders.
      const row = store.getters.displayedAssets[1]
      const isCanceled = computed(() => row.canceled)
      expect(isCanceled.value).toBe(false)
      client.pdel.mockResolvedValueOnce()
      client.pput.mockResolvedValueOnce({})

      await store.dispatch('deleteAsset', { id: 'a2' })
      expect(isCanceled.value).toBe(true)

      await store.dispatch('restoreAsset', { id: 'a2' })
      expect(isCanceled.value).toBe(false)
    })

    // A save leaves a copy of the asset in the displayed list.
    test('shows an asset saved then canceled as canceled', async () => {
      vi.useFakeTimers()
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          canceled: false,
          tasks: [buildTask('t1', 'tt-model')]
        })
      ])
      client.pput.mockResolvedValueOnce({})
      client.pdel.mockResolvedValueOnce()

      await store.dispatch('editAsset', { id: 'a1', name: 'Boulder' })
      await store.dispatch('deleteAsset', { id: 'a1' })

      expect(store.getters.displayedAssets[0]).toMatchObject({
        name: 'Boulder',
        canceled: true
      })
    })

    test('shows the canceled assets of a deleted selection as canceled', async () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          canceled: false,
          tasks: [buildTask('t1', 'tt-model')]
        })
      ])
      // A row keeps the entry it renders.
      const row = store.getters.displayedAssets[0]
      const isCanceled = computed(() => row.canceled)
      expect(isCanceled.value).toBe(false)
      store.dispatch('setAssetSelection', {
        asset: store.getters.displayedAssets[0],
        selected: true
      })
      client.ppost.mockResolvedValueOnce({})

      await store.dispatch('deleteSelectedAssets')

      expect(isCanceled.value).toBe(true)
    })
  })

  describe('tasks', () => {
    test('adds created tasks to the task columns of their assets', () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])

      store.commit('CREATE_TASKS_END', {
        tasks: [
          buildTask('t1', 'tt-model', { entity_id: 'a1' }),
          null,
          buildTask('t2', 'tt-model', { entity_id: 'a9' })
        ]
      })

      const rock = store.getters.assetMap.get('a1')
      expect(rock.validations.get('tt-model')).toBe('t1')
      expect(store.getters.displayedAssets[0].validations.get('tt-model')).toBe(
        't1'
      )
    })

    test('adds the column of a new task type', () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])

      store.commit('NEW_TASK_END', {
        task: buildTask('t1', 'tt-rig', { entity_id: 'a1' })
      })

      expect(store.getters.assetValidationColumns).toEqual(['tt-rig'])
      expect(store.state.assets.assetFilledColumns['tt-rig']).toBe(true)
      expect(store.getters.displayedAssets[0].validations.get('tt-rig')).toBe(
        't1'
      )
    })

    // The asset page lists the tasks of an asset through their ids.
    test('lists the new tasks of an asset by their ids', () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock'), buildAsset('a2', 'Tree')])

      store.commit('NEW_TASK_END', {
        task: buildTask('t1', 'tt-model', { entity_id: 'a1' })
      })
      store.commit('CREATE_TASKS_END', {
        tasks: [buildTask('t2', 'tt-rig', { entity_id: 'a2' })]
      })

      expect(store.getters.assetMap.get('a1').tasks).toEqual(['t1'])
      expect(store.getters.assetMap.get('a2').tasks).toEqual(['t2'])
    })

    test('drops a deleted task from its asset', () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          tasks: [buildTask('t1', 'tt-model'), buildTask('t2', 'tt-rig')]
        })
      ])

      store.commit('DELETE_TASK_END', {
        id: 't1',
        entity_id: 'a1',
        task_type_id: 'tt-model'
      })

      expect(store.getters.displayedAssets[0].tasks).toEqual(['t2'])
    })

    test('keeps the tasks of an asset when a task it does not list is deleted', () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          tasks: [buildTask('t1', 'tt-model'), buildTask('t2', 'tt-rig')]
        })
      ])

      store.commit('DELETE_TASK_END', {
        id: 't9',
        entity_id: 'a1',
        task_type_id: 'tt-fx'
      })

      expect(store.getters.displayedAssets[0].tasks).toEqual(['t1', 't2'])
    })

    test('sums the time spent and estimation of an asset when a task reloads', () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          tasks: [
            buildTask('t1', 'tt-model', { duration: 60 }),
            buildTask('t2', 'tt-rig')
          ]
        })
      ])
      const rock = store.getters.assetMap.get('a1')
      rock.tasks.push('t-gone')
      taskMap.get('t1').duration = 90
      taskMap.get('t2').estimation = 30

      store.commit('LOAD_TASK_END', { id: 't1', entity_id: 'a1' })
      store.commit('LOAD_TASK_END', { id: 't9', entity_id: 'a9' })

      expect(rock).toMatchObject({ timeSpent: 90, estimation: 30 })
    })

    test('deletes the tasks of a task type for the listed assets only', async () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', { tasks: [buildTask('t1', 'tt-model')] }),
        buildAsset('a2', 'Tree', { tasks: [buildTask('t2', 'tt-rig')] })
      ])
      const payload = { projectId: 'p1', taskTypeId: 'tt-model' }

      await store.dispatch('deleteAllAssetTasks', {
        ...payload,
        selectionOnly: true
      })
      await store.dispatch('deleteAllAssetTasks', {
        ...payload,
        selectionOnly: false
      })

      expect(rootActions.deleteAllTasks.mock.calls.map(([, p]) => p)).toEqual([
        { ...payload, taskIds: ['t1'] },
        { ...payload, taskIds: undefined }
      ])
    })

    test('lists the assets with a task waiting for feedback', async () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-11-04T12:00:00'))
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', {
          tasks: [
            buildTask('t1', 'tt-model', {
              task_status_id: feedback.id,
              last_comment_date: '2026-11-04T09:00:00'
            })
          ]
        }),
        buildAsset('a2', 'Tree', {
          tasks: [
            buildTask('t2', 'tt-model', {
              task_status_id: feedback.id,
              last_comment_date: '2026-10-20T09:00:00'
            })
          ]
        }),
        buildAsset('a3', 'Bush', { tasks: [buildTask('t3', 'tt-model')] })
      ])

      expect(names(await store.dispatch('getPendingAssets'))).toEqual([
        'Rock',
        'Tree'
      ])
      // The daily list keeps the requests of the last day.
      expect(names(await store.dispatch('getPendingAssets', true))).toEqual([
        'Rock'
      ])
    })

    test('unselects the task cell of its row and column', () => {
      const store = buildStore()
      store.state.assets.assetSelectionGrid.add('0-0')
      store.state.assets.assetSelectionGrid.add('1-0')

      store.commit('REMOVE_SELECTED_TASK', { x: 1, y: 0 })
      expect([...store.getters.assetSelectionGrid]).toEqual(['0-0'])
    })
  })

  describe('search, sort, and saved searches', () => {
    test('filters the list on a search', () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock'), buildAsset('a2', 'Tree')])

      store.dispatch('setAssetSearch', 'rock')

      expect(names(store.getters.displayedAssets)).toEqual(['Rock'])
      expect(store.getters.assetSearchText).toBe('rock')
    })

    test('sorts the list on a field, then back to the name order', () => {
      const store = buildStore()
      load(store, [
        buildAsset('a1', 'Rock', { description: 'b' }),
        buildAsset('a2', 'Tree', { description: 'a' })
      ])
      const sortInfo = { column: 'description', type: 'field', name: 'Desc' }

      store.dispatch('changeAssetSort', sortInfo)
      expect(store.getters.assetSorting).toEqual([sortInfo])
      expect(names(store.getters.displayedAssets)).toEqual(['Tree', 'Rock'])

      store.dispatch('changeAssetSort', null)
      expect(store.getters.assetSorting).toEqual([])
      expect(names(store.getters.displayedAssets)).toEqual(['Rock', 'Tree'])
    })

    test('saves a search, then removes it', async () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])
      const filter = { id: 'f1', name: 'props', search_query: 'props' }
      client.ppost.mockResolvedValueOnce(filter)
      client.pdel.mockResolvedValue()

      await store.dispatch('saveAssetSearch', {
        name: 'props',
        search_query: 'props'
      })

      expect(client.ppost).toHaveBeenCalledWith('/api/data/user/filters', {
        list_type: 'asset',
        name: 'props',
        query: 'props',
        entity_type: null,
        project_id: 'p1'
      })
      expect(store.state.assets.assetSearchQueries).toEqual([filter])

      await store.dispatch('removeAssetSearch', { id: 'f9', name: 'props' })
      expect(store.state.assets.assetSearchQueries).toEqual([filter])

      await store.dispatch('removeAssetSearch', filter)
      expect(client.pdel).toHaveBeenLastCalledWith('/api/data/user/filters/f1')
      expect(store.state.assets.assetSearchQueries).toEqual([])
    })

    test('saves a filter group, then removes it', async () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock')])
      const group = { id: 'g1', name: 'Mine', color: '#f00' }
      client.ppost.mockResolvedValueOnce(group)
      client.pdel.mockResolvedValue()

      await store.dispatch('saveAssetSearchFilterGroup', {
        name: 'Mine',
        color: '#f00',
        is_shared: false,
        department_id: null
      })

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/data/user/filter-groups',
        {
          list_type: 'asset',
          name: 'Mine',
          color: '#f00',
          is_shared: false,
          project_id: 'p1',
          department_id: null
        }
      )
      expect(store.state.assets.assetSearchFilterGroups).toEqual([group])

      await store.dispatch('removeAssetSearchFilterGroup', {
        id: 'g9',
        name: 'Mine'
      })
      expect(store.state.assets.assetSearchFilterGroups).toEqual([group])

      await store.dispatch('removeAssetSearchFilterGroup', group)
      expect(client.pdel).toHaveBeenLastCalledWith(
        '/api/data/user/filter-groups/g1'
      )
      expect(store.state.assets.assetSearchFilterGroups).toEqual([])
    })
  })

  describe('import, export, and descriptors', () => {
    test('exports the status, the assignees, and the priority of each task column', async () => {
      episodeStore.cache.episodeMap.set('ep-1', { id: 'ep-1', name: 'E01' })
      const store = buildStore({ isTVShow: true })
      load(store, [
        buildAsset('a1', 'Rock', {
          episode_id: 'ep-1',
          tasks: [
            buildTask('t1', 'tt-model', {
              assignees: ['person-1', 'person-gone'],
              priority: 2
            })
          ]
        }),
        buildAsset('a2', 'Tree', { tasks: [buildTask('t2', 'tt-rig')] })
      ])

      const lines = await store.dispatch('getAssetsCsvLines')

      expect(lines).toEqual([
        ['E01', 'Characters', 'Rock', '', '', 'todo', 'John Doe', 2, '', '', ''],
        ['MP', 'Characters', 'Tree', '', '', '', '', '', 'todo', '', 0]
      ])
    })

    // The current production may have changed since the import started.
    test.each([
      [{}, ''],
      [{ toUpdate: true }, '?update=true']
    ])('imports the selected CSV file into the given production, then forgets it, %o', async (options, query) => {
      productionsStore.state.currentProduction = production
      const store = buildStore()
      const formData = { file: 'assets.csv' }
      client.ppost.mockResolvedValueOnce({})

      store.commit('ASSET_CSV_FILE_SELECTED', formData)
      await store.dispatch('uploadAssetFile', {
        production: { id: 'p2' },
        ...options
      })

      expect(client.ppost).toHaveBeenCalledWith(
        `/api/import/csv/projects/p2/assets${query}`,
        formData
      )
      expect(store.getters.assetsCsvFormData).toBeNull()
    })

    test('moves the data of a renamed asset descriptor to its new field', () => {
      const store = buildStore()
      load(store, [buildAsset('a1', 'Rock', { data: { mood: 'calm' } })])
      const rename = entityType => ({
        descriptor: {
          entity_type: entityType,
          field_name: 'tone',
          project_id: 'p1'
        },
        previousDescriptorFieldName: 'mood'
      })

      store.commit('UPDATE_METADATA_DESCRIPTOR_END', rename('Shot'))
      expect(store.getters.assetMap.get('a1').data).toEqual({ mood: 'calm' })

      store.commit('UPDATE_METADATA_DESCRIPTOR_END', rename('Asset'))
      expect(store.getters.assetMap.get('a1').data).toEqual({ tone: 'calm' })
    })

    test('drops the data of a deleted asset descriptor of its production', () => {
      const store = buildStore()
      load(store, [
        // Zou lists the assets of a production without its id.
        buildAsset('a1', 'Rock', {
          project_id: undefined,
          data: { mood: 'calm', size: 'big' }
        }),
        // A shared asset of another production shows in this list.
        buildAsset('a2', 'Tree', {
          project_id: 'p2',
          shared: true,
          data: { mood: 'wild' }
        })
      ])
      const drop = (entityType, projectId) =>
        store.commit('DELETE_METADATA_DESCRIPTOR_END', {
          id: 'd1',
          descriptor: {
            id: 'd1',
            entity_type: entityType,
            field_name: 'mood',
            project_id: projectId
          }
        })
      const dataOf = id => store.getters.assetMap.get(id).data

      drop('Shot', 'p1')
      expect(dataOf('a1')).toEqual({ mood: 'calm', size: 'big' })

      drop('Asset', 'p1')
      expect(dataOf('a1')).toEqual({ size: 'big' })
      expect(dataOf('a2')).toEqual({ mood: 'wild' })

      drop('Asset', 'p2')
      expect(dataOf('a2')).toEqual({})
    })

    // Someone else deletes or renames a column while the list loads: Zou may
    // have built its answer before.
    test('replays the column changes made during a list load', async () => {
      const store = buildStore()
      let answerList
      vi.spyOn(assetsApi, 'getAssets').mockReturnValue(
        new Promise(resolve => {
          answerList = resolve
        })
      )

      const loading = store.dispatch('loadAssets', { withShared: false })
      store.commit('UPDATE_METADATA_DESCRIPTOR_END', {
        descriptor: { entity_type: 'Asset', field_name: 'tone', project_id: 'p1' },
        previousDescriptorFieldName: 'mood'
      })
      store.commit('DELETE_METADATA_DESCRIPTOR_END', {
        id: 'd2',
        descriptor: { id: 'd2', entity_type: 'Asset', field_name: 'notes', project_id: 'p1' }
      })
      answerList([
        // Zou lists the assets of a production without its id.
        buildAsset('a1', 'Rock', {
          project_id: undefined,
          data: { mood: 'calm', notes: 'n', size: 'big' }
        }),
        buildAsset('a2', 'Tree', {
          project_id: 'p2',
          shared: true,
          data: { notes: 'wild' }
        })
      ])
      await loading

      expect(store.getters.assetMap.get('a1').data).toEqual({
        tone: 'calm',
        size: 'big'
      })
      expect(store.getters.assetMap.get('a2').data).toEqual({ notes: 'wild' })
    })

    // A load started after a change gets what Zou wrote since, such as a
    // column created again under the old name.
    test('replays no column change made before a list load', async () => {
      const store = buildStore()
      store.commit('DELETE_METADATA_DESCRIPTOR_END', {
        id: 'd2',
        descriptor: { id: 'd2', entity_type: 'Asset', field_name: 'notes', project_id: 'p1' }
      })
      vi.spyOn(assetsApi, 'getAssets').mockResolvedValue([
        buildAsset('a1', 'Rock', { data: { notes: 'new column' } })
      ])

      await store.dispatch('loadAssets', { withShared: false })

      expect(store.getters.assetMap.get('a1').data).toEqual({
        notes: 'new column'
      })
    })

    test('sorts the task columns by task type priority', () => {
      const store = buildStore()
      store.state.assets.assetValidationColumns = ['tt-rig', 'tt-model']

      store.commit('SORT_VALIDATION_COLUMNS', taskTypeMap)

      expect(store.getters.assetValidationColumns).toEqual([
        'tt-model',
        'tt-rig'
      ])
    })
  })
})

// Zou keeps a column name unique within one entity type only: the shots can
// have a column of the same name, with other choices, listed first.
describe('Assets store, a column a shot column shares the name of', () => {
  const production = {
    id: 'p1',
    name: 'Prod',
    descriptors: [
      {
        id: 'd-shot-tags',
        entity_type: 'Shot',
        name: 'Tags',
        field_name: 'tags',
        data_type: 'taglist',
        choices: ['LAYOUT']
      },
      {
        id: 'd-asset-tags',
        entity_type: 'Asset',
        name: 'Tags',
        field_name: 'tags',
        data_type: 'taglist',
        choices: ['REUT']
      }
    ]
  }

  const buildAsset = (id, name, data = {}) => ({
    id,
    name,
    project_id: 'p1',
    asset_type_name: 'Character',
    canceled: false,
    description: '',
    timeSpent: 0,
    estimation: 0,
    tasks: [],
    data
  })
  const names = assets => assets.map(({ name }) => name)

  const loadList = (assets, assetSearchText = '') => {
    assetsStore.cache.assets = assets
    assetsStore.cache.result = assets
    assetsStore.cache.assetMap = new Map(
      assets.map(asset => [asset.id, asset])
    )
    assetsStore.cache.assetIndex = {}
    return {
      assetSorting: [],
      assetTypes: [],
      assetSearchText,
      displayedAssets: [...assets],
      displayedAssetsCount: assets.length,
      displayedAssetsLength: assets.length,
      assetSelectionGrid: new Set()
    }
  }

  const addAsset = (state, asset) =>
    assetsStore.mutations.ADD_ASSET(state, {
      taskStatusMap: new Map(),
      taskTypeMap: new Map(),
      taskMap: new Map(),
      persons: [],
      personMap: new Map(),
      production,
      asset
    })

  // A choice of the shot column only leaves the cell of an asset empty.
  test('filters the list on the choices of the asset column', () => {
    const state = loadList([
      buildAsset('a1', 'Rock'),
      buildAsset('a2', 'Tree', { tags: 'REUT' }),
      buildAsset('a3', 'Bush', { tags: 'LAYOUT' })
    ])
    const search = assetSearch => {
      assetsStore.mutations.SET_ASSET_SEARCH(state, {
        assetSearch,
        production,
        taskStatusMap: new Map(),
        taskTypeMap: new Map(),
        persons: []
      })
      return names(state.displayedAssets)
    }

    expect(search('[Tags]=[REUT]')).toEqual(['Tree'])
    expect(search('[Tags]=[LAYOUT]')).toEqual([])
  })

  test('shows an added asset that holds the choice asked for', () => {
    const state = loadList([], '[Tags]=[REUT]')

    addAsset(state, buildAsset('a1', 'Tree', { tags: 'REUT' }))

    expect(names(state.displayedAssets)).toEqual(['Tree'])
  })

  test('keeps out an added asset that holds a choice of the shot column only', () => {
    const state = loadList([], '[Tags]=[LAYOUT]')

    addAsset(state, buildAsset('a1', 'Bush', { tags: 'LAYOUT' }))

    expect(state.displayedAssets).toEqual([])
  })
})
