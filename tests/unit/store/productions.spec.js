// @vitest-environment node

import { computed, effectScope } from 'vue'
import { createStore } from 'vuex'

// The shots store reaches lib/auth, which reads the app store.
vi.mock('@/store', () => ({ default: {} }))

import store from '@/store/modules/productions'
import assetTypeStore from '@/store/modules/assettypes'
import backgroundStore from '@/store/modules/backgrounds'
import shotsStore from '@/store/modules/shots'
import taskStatusStore from '@/store/modules/taskstatus'
import taskTypeStore from '@/store/modules/tasktypes'

import { removeMetadataField, renameMetadataField } from '@/lib/descriptors'
import { markRequestFailure } from '@/lib/errors'

import client from '@/store/api/client'
import assetsApi from '@/store/api/assets'
import playlistsApi from '@/store/api/playlists'
import productionApi from '@/store/api/productions.js'
import shotsApi from '@/store/api/shots'

import {
  ADD_METADATA_DESCRIPTOR_END,
  ADD_PRODUCTION,
  CLEAR_ASSETS,
  CLEAR_EDITS,
  CLEAR_SHOTS,
  DELETE_METADATA_DESCRIPTOR_END,
  LOAD_BACKGROUNDS_END,
  LOAD_OPEN_PRODUCTIONS_END,
  LOAD_PRODUCTION_STATUS_END,
  LOAD_PRODUCTION_STATUS_ERROR,
  LOAD_PRODUCTION_STATUS_START,
  LOAD_PRODUCTIONS_END,
  LOAD_PRODUCTIONS_ERROR,
  LOAD_PRODUCTIONS_START,
  LOAD_SHOTS_END,
  PRODUCTION_ADD_ASSET_TYPE,
  PRODUCTION_ADD_TASK_STATUS,
  PRODUCTION_ADD_TASK_TYPE,
  PRODUCTION_SET_TASK_STATUS_LINK,
  PRODUCTION_SET_TASK_TYPE_LINK,
  PRODUCTION_AVATAR_UPLOADED,
  PRODUCTION_REMOVE_ASSET_TYPE,
  PRODUCTION_REMOVE_TASK_STATUS,
  PRODUCTION_REMOVE_TASK_TYPE,
  RESET_ALL,
  SET_PRODUCTION_DELETION,
  SET_CURRENT_PRODUCTION,
  UPDATE_METADATA_DESCRIPTOR_END,
  UPDATE_PRODUCTION
} from '@/store/mutation-types'

describe('Productions store', () => {
  describe('Getters', () => {
    let rootState

    beforeEach(() => {
      rootState = {
        assetTypes: {
          assetTypes: [
            { id: 'asset-type-1', name: 'Asset type 1' },
            { id: 'asset-type-2', name: 'Asset type 2' },
            { id: 'asset-type-3', name: 'Asset type 3' }
          ],
          assetTypeMap: new Map(Object.entries({
            'asset-type-1': { id: 'asset-type-1', name: 'Asset type 1' },
            'asset-type-2': { id: 'asset-type-2', name: 'Asset type 2' },
            'asset-type-3': { id: 'asset-type-3', name: 'Asset type 3' }
          }))
        },
        taskStatus: {
          taskStatuses: [
            { id: 'task-status-1', name: 'Task status 1' },
            { id: 'task-status-2', name: 'Task status 2' },
            { id: 'task-status-3', name: 'Task status 3' }
          ],
          taskStatusMap: new Map(Object.entries({
            'task-status-1': { id: 'task-status-1', name: 'Task status 1' },
            'task-status-2': { id: 'task-status-2', name: 'Task status 2' },
            'task-status-3': { id: 'task-status-3', name: 'Task status 3' }
          }))
        },
        taskTypes: {
          taskTypes: [
            { id: 'task-type-1', name: 'Task type 1' },
            { id: 'task-type-2', name: 'Task type 2' },
            { id: 'task-type-3', name: 'Task type 3' }
          ],
          taskTypeMap: new Map(Object.entries({
            'task-type-1': { id: 'task-type-1', name: 'Task type 1' },
            'task-type-2': { id: 'task-type-2', name: 'Task type 2' },
            'task-type-3': { id: 'task-type-3', name: 'Task type 3' }
          }))
        },
        productions: {
          currentProduction: {
            id: 'production-1',
            name: 'Caminandes',
            task_types: []
          },
          productionMap: new Map(Object.entries({
            'production-1': {
              id: 'production-1',
              name: 'Caminandes',
              task_statuses: ['task-status-3', 'task-status-1']
            }
          }))
        }
      }
      assetTypeStore.cache.assetTypeMap = rootState.assetTypes.assetTypeMap
      taskStatusStore.cache.taskStatusMap = rootState.taskStatus.taskStatusMap
      taskTypeStore.cache.taskTypeMap = rootState.taskTypes.taskTypeMap
    })

    test('isTVShow', () => {
      let state = {
        currentProduction: {
          id: 'production-1',
          name: 'Caminandes',
          production_type: 'short'
        }
      }
      expect(store.getters.isTVShow(state)).toBeFalsy()
      state = {
        currentProduction: {
          id: 'production-1',
          name: 'Caminandes',
          production_type: 'tvshow'
        }
      }
      expect(store.getters.isTVShow(state)).toBeTruthy()
    })

    test('productionAssetTypes', () => {
      const productions = rootState.productions
      expect(store.getters.productionAssetTypes(productions, null, rootState))
        .toEqual(rootState.assetTypes.assetTypes)
      productions.currentProduction.asset_types =
        ['asset-type-3', 'asset-type-1']
      expect(store.getters.productionAssetTypes(productions, null, rootState))
        .toEqual([
          { id: 'asset-type-1', name: 'Asset type 1' },
          { id: 'asset-type-3', name: 'Asset type 3' }
        ])
    })

    test('productionTaskStatuses', () => {
      const productions = rootState.productions
      expect(store.getters.productionTaskStatuses(productions, null, rootState))
        .toEqual(rootState.taskStatus.taskStatuses)
      productions.currentProduction.task_statuses =
        ['task-status-3', 'task-status-1']
      expect(store.getters.productionTaskStatuses(productions, null, rootState))
        .toEqual([
          { id: 'task-status-1', name: 'Task status 1' },
          { id: 'task-status-3', name: 'Task status 3' }
        ])
    })

    test('getProductionTaskStatuses', () => {
      const productions = rootState.productions
      expect(store.getters.getProductionTaskStatuses(
        productions, null, rootState
      )('production-1'))
        .toEqual([
          { id: 'task-status-1', name: 'Task status 1' },
          { id: 'task-status-3', name: 'Task status 3' }
        ])
    })

    // A production without a status list, or missing from the map, uses the
    // statuses of the studio: the archived ones stay out.
    test('a production without a status list leaves out the archived statuses', () => {
      const productions = rootState.productions
      rootState.taskStatus.taskStatuses[1] = {
        ...rootState.taskStatus.taskStatuses[1],
        archived: true
      }
      const studioStatuses = [
        { id: 'task-status-1', name: 'Task status 1' },
        { id: 'task-status-3', name: 'Task status 3' }
      ]
      expect(store.getters.productionTaskStatuses(productions, null, rootState))
        .toEqual(studioStatuses)
      expect(store.getters.getProductionTaskStatuses(
        productions, null, rootState
      )('production-unknown'))
        .toEqual(studioStatuses)
    })

    test('productionTaskTypes', () => {
      const productions = rootState.productions
      expect(store.getters.productionTaskTypes(productions, null, rootState))
        .toEqual(rootState.taskTypes.taskTypes)
      productions.currentProduction.task_types = ['task-type-3', 'task-type-1']
      expect(store.getters.productionTaskTypes(productions, null, rootState))
        .toEqual([
          { id: 'task-type-1', name: 'Task type 1' },
          { id: 'task-type-3', name: 'Task type 3' }
        ])
    })

    // A task panel shows tasks of any production on My Tasks.
    test('getProductionDepartmentIds', () => {
      const getters = {
        getProductionTaskTypes: productionId =>
          productionId === 'production-2'
            ? [
                { id: 'task-type-1', department_id: 'department-2' },
                { id: 'task-type-2' },
                { id: 'task-type-3', department_id: 'department-1' },
                { id: 'task-type-4', department_id: 'department-2' }
              ]
            : [],
        productionTaskTypes: [
          { id: 'task-type-5', department_id: 'department-3' }
        ]
      }
      const getDepartmentIds = store.getters.getProductionDepartmentIds(
        {},
        getters
      )

      expect(getDepartmentIds('production-2')).toEqual([
        'department-2',
        'department-1'
      ])
      // Without a production, the current one.
      expect(getDepartmentIds(null)).toEqual(['department-3'])
    })

    test('currentProduction', () => {
      let state = {
        openProductions: []
      }
      expect(store.getters.currentProduction(state)).toBeNull()
      state = {
        openProductions: [
          { id: 'production-1', name: 'Caminandes' },
          { id: 'production-2', name: 'Agent 327' }
        ]
      }
      expect(store.getters.currentProduction(state)).toEqual(
        state.openProductions[0])
      state = {
        currentProduction: { id: 'production-2', name: 'Agent 327' },
        openProductions: [
          { id: 'production-1', name: 'Caminandes' },
          { id: 'production-2', name: 'Agent 327' }
        ]
      }
      expect(store.getters.currentProduction(state)).toEqual(
        state.openProductions[1])
    })

    test('metadataDescriptors', () => {
      const state = {
        currentProduction: {
          id: 'production-1',
          name: 'Caminandes',
          descriptors: [
            { id: 'desc-1', entity_type: 'Asset', name: 'Descriptor 1' },
            { id: 'desc-2', entity_type: 'Shot', name: 'Descriptor 2' },
            { id: 'desc-3', entity_type: 'Asset', name: 'Descriptor 3' }
          ]
        }
      }
      expect(store.getters.assetMetadataDescriptors(state)).toEqual([
        { id: 'desc-1', entity_type: 'Asset', name: 'Descriptor 1' },
        { id: 'desc-3', entity_type: 'Asset', name: 'Descriptor 3' }
      ])
      expect(store.getters.shotMetadataDescriptors(state)).toEqual([
        { id: 'desc-2', entity_type: 'Shot', name: 'Descriptor 2' }
      ])
    })

    test('productionStatusOptions', () => {
      const state = {
        productionStatus: [
          { id: 'production-status-1', name: 'Open' },
          { id: 'production-status-2', name: 'Closed' }
        ]
      }
      expect(store.getters.productionStatusOptions(state)).toEqual([
        { label: 'Open', value: 'production-status-1' },
        { label: 'Closed', value: 'production-status-2' }
      ])
    })

    test('openProductionOptions', () => {
      const state = {
        openProductions: [
          { id: 'production-1', name: 'Caminandes' },
          { id: 'production-2', name: 'Agent 327' }
        ]
      }
      expect(store.getters.openProductionOptions(state)).toEqual([
        { label: 'Caminandes', value: 'production-1' },
        { label: 'Agent 327', value: 'production-2' }
      ])
    })

    describe('client access', () => {
      const flags = {
        is_client_stats_visible: false,
        is_client_task_list_visible: false,
        is_client_task_panel_visible: false,
        task_type_links: { tt: { is_client_visible: false } }
      }
      const access = (production, isClient, id = 'p') =>
        store.getters.getClientAccess(
          { productionMap: new Map([['p', { id: 'p', ...production }]]) },
          {},
          {},
          { isCurrentUserClient: isClient }
        )(id)

      test('non-client sees everything', () => {
        const result = access(flags, false)
        expect(result.isStatsVisible).toBe(true)
        expect(result.isTaskListVisible).toBe(true)
        expect(result.isTaskPanelVisible).toBe(true)
        expect(result.isTaskTypeVisible('tt')).toBe(true)
      })

      test('client sees false per flag', () => {
        const result = access(flags, true)
        expect(result.isStatsVisible).toBe(false)
        expect(result.isTaskListVisible).toBe(false)
        expect(result.isTaskPanelVisible).toBe(false)
        expect(result.isTaskTypeVisible('tt')).toBe(false)
        expect(result.isTaskTypeVisible('other')).toBe(true)
      })

      test('flags are independent', () => {
        const result = access({ is_client_task_list_visible: false }, true)
        expect(result.isStatsVisible).toBe(true)
        expect(result.isTaskListVisible).toBe(false)
      })

      test('null, missing flags and unknown production are visible', () => {
        const nulls = access({ is_client_stats_visible: null }, true)
        expect(nulls.isStatsVisible).toBe(true)
        expect(nulls.isTaskListVisible).toBe(true)
        expect(nulls.isTaskTypeVisible('tt')).toBe(true)
        expect(access({}, true, 'unknown').isTaskPanelVisible).toBe(true)
      })

      test('a client changes playlist versions only when allowed', () => {
        const flag = 'is_client_playlist_version_change_allowed'
        const isAllowed = (production, isClient) =>
          access(production, isClient).isPlaylistVersionChangeAllowed
        expect(isAllowed({ [flag]: true }, true)).toBe(true)
        expect(isAllowed({ [flag]: null }, true)).toBe(false)
        expect(isAllowed({}, true)).toBe(false)
        expect(isAllowed({}, false)).toBe(true)
      })

      test('clientAccess reads the current production', () => {
        const getClientAccess = vi.fn(() => 'x')
        expect(
          store.getters.clientAccess(
            {},
            { getClientAccess, currentProduction: { id: 'p' } }
          )
        ).toBe('x')
        expect(getClientAccess).toHaveBeenCalledWith('p')
      })
    })

    test('productionTeamEmails lists those of the current production', () => {
      const teamEmails = { 'production-1': { 123: 'ann@example.com' } }
      const emails = id =>
        store.getters.productionTeamEmails({
          currentProduction: id && { id },
          teamEmails
        })
      expect(emails('production-1')).toEqual({ 123: 'ann@example.com' })
      expect(emails('production-2')).toEqual({})
      expect(emails(null)).toEqual({})
    })

    describe('team roles', () => {
      const state = {
        currentProduction: { id: 'production-1' },
        teamRoles: { 'production-1': { 123: 'supervisor' } }
      }

      test('productionTeamRoles lists those of the current production', () => {
        expect(store.getters.productionTeamRoles(state)).toEqual({
          123: 'supervisor'
        })
      })

      test('teamRolesForProduction lists those of given production', () => {
        const teamRolesFor = store.getters.teamRolesForProduction(state)
        expect(teamRolesFor('production-1')).toEqual({ 123: 'supervisor' })
        expect(teamRolesFor('production-2')).toEqual({})
        expect(teamRolesFor(undefined)).toEqual({})
      })
    })

    test('productionAssetTypeOptions', () => {
      const fakeGetters = {
        productionAssetTypes: rootState.assetTypes.assetTypes
      }
      expect(store.getters.productionAssetTypeOptions(rootState.productions, fakeGetters)).toEqual([
        { value: 'asset-type-1', label: 'Asset type 1' },
        { value: 'asset-type-2', label: 'Asset type 2' },
        { value: 'asset-type-3', label: 'Asset type 3' }
      ])
    })
  })

  describe('Actions', () => {
    describe('loadProductionOverview', () => {
      beforeEach(() => {
        shotsApi.getShots = vi.fn(() => Promise.resolve([{ id: 'shot-1' }]))
        assetsApi.getAssets = vi.fn(() => Promise.resolve([{ id: 'asset-1' }]))
        playlistsApi.getPlaylists = vi.fn(() =>
          Promise.resolve([{ id: 'playlist-1' }])
        )
        shotsApi.getEpisodes = vi.fn(() =>
          Promise.resolve([{ id: 'episode-1' }])
        )
      })

      test('loads the episodes of a tv show only', async () => {
        const tvshow = { id: 'production-1', production_type: 'tvshow' }
        const overview = await store.actions.loadProductionOverview({}, tvshow)
        expect(shotsApi.getEpisodes).toHaveBeenCalledWith(tvshow)
        expect(overview.episodes).toEqual([{ id: 'episode-1' }])
        shotsApi.getEpisodes.mockClear()
        const film = await store.actions.loadProductionOverview(
          {},
          { id: 'production-1', production_type: 'featurefilm' }
        )
        expect(shotsApi.getEpisodes).not.toHaveBeenCalled()
        expect(film.episodes).toEqual([])
      })

      test('loads the entities with their tasks, typed, and the latest playlists', async () => {
        const production = { id: 'production-1', production_type: 'featurefilm' }
        const overview = await store.actions.loadProductionOverview(
          {},
          production
        )
        expect(assetsApi.getAssets).toHaveBeenCalledWith(production, null, true)
        expect(shotsApi.getShots).toHaveBeenCalledWith(production)
        expect(playlistsApi.getPlaylists).toHaveBeenCalledWith(
          production,
          null,
          null,
          'updated_at',
          1
        )
        expect(overview).toEqual({
          entities: [{ id: 'shot-1' }, { id: 'asset-1', type: 'Asset' }],
          episodes: [],
          playlists: [{ id: 'playlist-1' }]
        })
      })

      test.each([
        ['assets', shotsApi, 'getShots'],
        ['shots', assetsApi, 'getAssets']
      ])(
        'skips the entities an %s production has none of',
        async (productionType, api, method) => {
          await store.actions.loadProductionOverview(
            {},
            { id: 'production-1', production_type: productionType }
          )
          expect(api[method]).not.toHaveBeenCalled()
        }
      )
    })

    test('loadProductionStatus', async () => {
      let mockCommit = vi.fn()
      productionApi.getProductionStatus = vi.fn(() => Promise.reject())
      await store.actions.loadProductionStatus({ commit: mockCommit })
      expect(productionApi.getProductionStatus).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(2)
      expect(mockCommit).toHaveBeenNthCalledWith(1, LOAD_PRODUCTION_STATUS_START)
      expect(mockCommit).toHaveBeenNthCalledWith(2, LOAD_PRODUCTION_STATUS_ERROR)

      mockCommit = vi.fn()
      productionApi.getProductionStatus = vi.fn(() => Promise.resolve(123))
      await store.actions.loadProductionStatus({ commit: mockCommit })
      expect(productionApi.getProductionStatus).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(2)
      expect(mockCommit).toHaveBeenNthCalledWith(1, LOAD_PRODUCTION_STATUS_START)
      expect(mockCommit).toHaveBeenNthCalledWith(2, LOAD_PRODUCTION_STATUS_END, 123)
    })

    test('loadProductions', async () => {
      let mockCommit = vi.fn()
      productionApi.getProductions = vi.fn(() => Promise.reject())
      await store.actions.loadProductions({ commit: mockCommit })
      expect(productionApi.getProductions).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(2)
      expect(mockCommit).toHaveBeenNthCalledWith(1, LOAD_PRODUCTIONS_START)
      expect(mockCommit).toHaveBeenNthCalledWith(2, LOAD_PRODUCTIONS_ERROR)

      mockCommit = vi.fn()
      const productions = [{ id: 'production-1' }]
      productionApi.getProductions = vi.fn(() => Promise.resolve(productions))
      await store.actions.loadProductions({ commit: mockCommit })
      expect(productionApi.getProductions).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(2)
      expect(mockCommit).toHaveBeenNthCalledWith(1, LOAD_PRODUCTIONS_START)
      expect(mockCommit).toHaveBeenNthCalledWith(
        2,
        LOAD_PRODUCTIONS_END,
        productions
      )
    })

    // The Productions page lists them again after a change made elsewhere:
    // the rows shown stay until the answer, and through a failure.
    test('loadProductions lists them again quietly', async () => {
      let mockCommit = vi.fn()
      const productions = [{ id: 'production-1' }]
      productionApi.getProductions = vi.fn(() => Promise.resolve(productions))
      await store.actions.loadProductions(
        { commit: mockCommit },
        { isQuiet: true }
      )
      expect(mockCommit.mock.calls).toEqual([
        [LOAD_PRODUCTIONS_END, productions]
      ])

      mockCommit = vi.fn()
      const error = new Error('Bad Gateway')
      productionApi.getProductions = vi.fn(() => Promise.reject(error))
      await expect(
        store.actions.loadProductions({ commit: mockCommit }, { isQuiet: true })
      ).rejects.toBe(error)
      expect(mockCommit).not.toHaveBeenCalled()
    })

    test('loadProduction', async () => {
      const state = {
        productionMap: new Map(Object.entries({
          1: { id: '1' }
        }))
      }
      let mockCommit = vi.fn()
      productionApi.getProduction = vi.fn(() => Promise.resolve({ id: '1' }))
      await store.actions.loadProduction({ commit: mockCommit, state }, 'production-id')
      expect(productionApi.getProduction).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, UPDATE_PRODUCTION, { id: '1' })

      mockCommit = vi.fn()
      productionApi.getProduction = vi.fn(() => Promise.resolve({ id: '5' }))
      await store.actions.loadProduction({ commit: mockCommit, state }, 'production-id')
      expect(productionApi.getProduction).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, ADD_PRODUCTION, { id: '5' })

      /*
      mockCommit = vi.fn()
      productionApi.getProduction = vi.fn(() => Promise.reject(new Error('error')))
      await store.actions.loadProduction({ commit: mockCommit, state }, 'production-id')
      expect(productionApi.getProduction).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(0)
      */
    })

    test('newProduction', async () => {
      // Zou copies the all-projects descriptors at creation: no
      // ensureProjectMetadataDescriptor dispatch anymore.
      let mockCommit = vi.fn()
      productionApi.newProduction = vi.fn(() => Promise.resolve({ id: '1' }))
      await store.actions.newProduction(
        { commit: mockCommit },
        'production-id'
      )
      expect(productionApi.newProduction).toBeCalledTimes(1)
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, ADD_PRODUCTION, { id: '1' })

      mockCommit = vi.fn()
      productionApi.newProduction = vi.fn(() => Promise.reject(new Error('error')))
      try {
        await store.actions.newProduction(
          { commit: mockCommit },
          'production-id'
        )
      } catch {
        expect(productionApi.newProduction).toBeCalledTimes(1)
        expect(mockCommit).toBeCalledTimes(0)
      }
    })

    test('ensureProjectMetadataDescriptor', async () => {
      const descriptor = {
        id: 'descriptor-1',
        entity_type: 'Project',
        name: 'Studio Location',
        field_name: 'studio_location',
        data_type: 'string',
        choices: [],
        for_client: false,
        departments: []
      }

      // Owned: resolves with the production's own copy, no creation.
      let mockDispatch = vi.fn()
      const owned = { ...descriptor, id: 'descriptor-2' }
      const result = await store.actions.ensureProjectMetadataDescriptor(
        { dispatch: mockDispatch },
        {
          production: { id: 'production-1', descriptors: [owned] },
          descriptor
        }
      )
      expect(result).toBe(owned)
      expect(mockDispatch).not.toHaveBeenCalled()

      // Missing: creates the descriptor once, even for concurrent calls. A
      // shot column of that field name keeps its values elsewhere.
      mockDispatch = vi.fn(() => Promise.resolve())
      const production = {
        id: 'production-2',
        descriptors: [{ ...descriptor, id: 'shot-column', entity_type: 'Shot' }]
      }
      await Promise.all([
        store.actions.ensureProjectMetadataDescriptor(
          { dispatch: mockDispatch },
          { production, descriptor }
        ),
        store.actions.ensureProjectMetadataDescriptor(
          { dispatch: mockDispatch },
          { production, descriptor }
        )
      ])
      expect(mockDispatch).toBeCalledTimes(1)
      expect(mockDispatch).toHaveBeenCalledWith('addMetadataDescriptor', {
        name: 'Studio Location',
        data_type: 'string',
        values: [],
        for_client: false,
        departments: [],
        entity_type: 'Project',
        projectId: 'production-2'
      })

      // Already owned server-side (e.g. project template): 400 is not a
      // failure, other errors still reject.
      mockDispatch = vi.fn(() =>
        Promise.reject({ response: { status: 400 } })
      )
      await expect(
        store.actions.ensureProjectMetadataDescriptor(
          { dispatch: mockDispatch },
          { production: { id: 'production-3', descriptors: [] }, descriptor }
        )
      ).resolves.toBeNull()

      mockDispatch = vi.fn(() =>
        Promise.reject({ response: { status: 500 } })
      )
      await expect(
        store.actions.ensureProjectMetadataDescriptor(
          { dispatch: mockDispatch },
          { production: { id: 'production-4', descriptors: [] }, descriptor }
        )
      ).rejects.toEqual({ response: { status: 500 } })
    })

    test('addProjectMetadataDescriptorToAllProductions applies the column in one request', async () => {
      const mockCommit = vi.fn()
      const state = {
        productions: [
          { id: 'production-1', descriptors: [] },
          { id: 'production-2', descriptors: [] }
        ],
        productionMap: new Map([
          ['production-1', { id: 'production-1', descriptors: [] }],
          ['production-2', { id: 'production-2', descriptors: [] }]
        ])
      }
      productionApi.addMetadataDescriptorToAllProjects = vi.fn(() =>
        Promise.resolve([
          { id: 'descriptor-1', project_id: 'production-1' },
          { id: 'descriptor-2', project_id: 'production-2' }
        ])
      )
      await store.actions.addProjectMetadataDescriptorToAllProductions(
        { commit: mockCommit, state },
        { name: 'Studio Location', data_type: 'string', projectId: 'x' }
      )
      expect(
        productionApi.addMetadataDescriptorToAllProjects
      ).toBeCalledTimes(1)
      // projectId is stripped from the payload before it is sent.
      expect(
        productionApi.addMetadataDescriptorToAllProjects
      ).toHaveBeenCalledWith({ name: 'Studio Location', data_type: 'string' })
      // One commit per created descriptor.
      expect(mockCommit).toHaveBeenCalledTimes(2)
    })

    describe('editProduction', () => {
      let updateProduction

      beforeEach(() => {
        updateProduction = vi
          .spyOn(productionApi, 'updateProduction')
          .mockResolvedValue({ id: '1' })
      })

      afterEach(() => {
        updateProduction.mockRestore()
      })

      test('dispatches API call and commits UPDATE_PRODUCTION', async () => {
        const state = {
          productionMap: new Map(),
          productions: [],
          openProductions: []
        }
        const mockCommit = vi.fn()
        await store.actions.editProduction(
          { commit: mockCommit, state },
          { id: '1', start_date: '2026-01-01' }
        )
        expect(updateProduction).toBeCalledTimes(1)
        expect(mockCommit).toBeCalledTimes(1)
        expect(mockCommit).toHaveBeenNthCalledWith(1, UPDATE_PRODUCTION, {
          id: '1'
        })
      })

      test('does not commit when API rejects', async () => {
        const state = {
          productionMap: new Map(),
          productions: [],
          openProductions: []
        }
        const mockCommit = vi.fn()
        updateProduction.mockRejectedValue(new Error('error'))
        await expect(
          store.actions.editProduction(
            { commit: mockCommit, state },
            { id: '1', start_date: '2026-01-01' }
          )
        ).rejects.toThrow('error')
        expect(updateProduction).toBeCalledTimes(1)
        expect(mockCommit).toBeCalledTimes(0)
      })

      test('merges data.data with cached metadata', async () => {
        const state = {
          productionMap: new Map([
            ['1', { id: '1', data: { existing: 'kept', other: 'kept' } }]
          ]),
          productions: [],
          openProductions: []
        }
        await store.actions.editProduction(
          { commit: vi.fn(), state },
          { id: '1', data: { existing: 'updated' } }
        )
        expect(updateProduction).toHaveBeenCalledWith({
          id: '1',
          data: { existing: 'updated', other: 'kept' }
        })
      })

      test('omits data when caller did not provide it', async () => {
        const state = {
          productionMap: new Map([
            ['1', { id: '1', data: { should: 'not_be_sent' } }]
          ]),
          productions: [],
          openProductions: []
        }
        await store.actions.editProduction(
          { commit: vi.fn(), state },
          { id: '1', start_date: '2026-01-01' }
        )
        expect(updateProduction).toHaveBeenCalledWith({
          id: '1',
          start_date: '2026-01-01'
        })
      })
    })

    test('setProduction', () => {
      let mockCommit = vi.fn()
      store.actions.setProduction({ commit: mockCommit }, 'production-id')
      expect(mockCommit).toBeCalledTimes(4)
      expect(mockCommit).toHaveBeenNthCalledWith(1, SET_CURRENT_PRODUCTION, 'production-id')
      expect(mockCommit).toHaveBeenNthCalledWith(2, CLEAR_ASSETS)
      expect(mockCommit).toHaveBeenNthCalledWith(3, CLEAR_SHOTS)
      expect(mockCommit).toHaveBeenNthCalledWith(4, CLEAR_EDITS)

      mockCommit = vi.fn()
      store.actions.setProduction({ commit: mockCommit }, null)
      expect(mockCommit).toBeCalledTimes(4)
      expect(mockCommit).toHaveBeenNthCalledWith(1, SET_CURRENT_PRODUCTION, null)
      expect(mockCommit).toHaveBeenNthCalledWith(2, CLEAR_ASSETS)
      expect(mockCommit).toHaveBeenNthCalledWith(3, CLEAR_SHOTS)
      expect(mockCommit).toHaveBeenNthCalledWith(4, CLEAR_EDITS)
    })

    // The home of the productions puts this one first, a reload included.
    test('setProduction keeps the production in the storage of the browser', () => {
      store.actions.setProduction({ commit: vi.fn() }, 'production-id')
      store.actions.setProduction({ commit: vi.fn() }, null)

      expect(localStorage.getItem('open-productions:last-viewed')).toBe(
        'production-id'
      )
      localStorage.removeItem('open-productions:last-viewed')
    })

    // Productions.vue stores the picture on selection and uploads it only
    // once the production is saved: a lost form data skips the upload.
    test('storeProductionPicture keeps the picture for uploadProductionAvatar', async () => {
      const state = { productionAvatarFormData: null }
      const commit = (type, payload) => store.mutations[type](state, payload)
      productionApi.postAvatar = vi.fn(() => Promise.resolve())

      store.actions.storeProductionPicture({ commit }, 'form-data')
      expect(store.getters.productionAvatarFormData(state)).toBe('form-data')

      await store.actions.uploadProductionAvatar(
        { commit: vi.fn(), state },
        'production-id'
      )
      expect(productionApi.postAvatar).toHaveBeenCalledWith(
        'production-id',
        'form-data'
      )
    })

    test('uploadProductionAvatar', async () => {
      let mockCommit = vi.fn()
      const state = {
        productionAvatarFormData: 'form-data'
      }
      productionApi.postAvatar = vi.fn(() => Promise.resolve())
      await store.actions.uploadProductionAvatar({ commit: mockCommit, state }, 'production-id')
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, PRODUCTION_AVATAR_UPLOADED, 'production-id')

      mockCommit = vi.fn()
      productionApi.postAvatar = vi.fn(() => Promise.reject())
      try {
        await store.actions.uploadProductionAvatar({ commit: mockCommit, state }, 'production-id')
      } catch {
        expect(productionApi.postAvatar).toBeCalledTimes(1)
        expect(mockCommit).toBeCalledTimes(0)
      }
    })

    // The list moves at once, and back when Zou refuses.
    describe('team changes', () => {
      const refusal = new Error('Refused')
      let state

      // Runs the action through the real mutations of the module, for a
      // user who is none of the members.
      const run = (action, params) =>
        store.actions[action](
          {
            commit: (type, payload) => store.mutations[type](state, payload),
            state,
            rootState: { user: { user: { id: '111' } } }
          },
          params
        )

      beforeEach(() => {
        state = {
          currentProduction: { id: '123', team: ['456'] },
          teamRoles: { 123: { 456: 'supervisor' } }
        }
      })

      test('addPersonToTeam lists the person before Zou answers', () => {
        productionApi.addPersonToTeam = vi.fn(() => new Promise(() => {}))
        run('addPersonToTeam', { id: '789' })
        expect(state.currentProduction.team).toEqual(['456', '789'])
        expect(productionApi.addPersonToTeam).toHaveBeenCalledWith('123', '789')
      })

      test('addPersonToTeam takes out a person Zou refuses', async () => {
        productionApi.addPersonToTeam = vi.fn(() => Promise.reject(refusal))
        await expect(run('addPersonToTeam', { id: '789' })).rejects.toBe(refusal)
        expect(state.currentProduction.team).toEqual(['456'])
      })

      // An import also adds the people already in the team.
      test('addPersonToTeam keeps a member Zou refuses to add again', async () => {
        productionApi.addPersonToTeam = vi.fn(() => Promise.reject(refusal))
        await expect(run('addPersonToTeam', { id: '456' })).rejects.toBe(refusal)
        expect(state.currentProduction.team).toEqual(['456'])
        expect(state.teamRoles).toEqual({ 123: { 456: 'supervisor' } })
      })

      test('removePersonFromTeam takes the member out before Zou answers', () => {
        productionApi.removePersonFromTeam = vi.fn(() => new Promise(() => {}))
        run('removePersonFromTeam', { id: '456' })
        expect(state.currentProduction.team).toEqual([])
        expect(productionApi.removePersonFromTeam).toHaveBeenCalledWith('123', '456')
      })

      test('removePersonFromTeam puts back a member Zou keeps, with their role', async () => {
        productionApi.removePersonFromTeam = vi.fn(() => Promise.reject(refusal))
        await expect(run('removePersonFromTeam', { id: '456' })).rejects.toBe(
          refusal
        )
        expect(state.currentProduction.team).toEqual(['456'])
        expect(state.teamRoles).toEqual({ 123: { 456: 'supervisor' } })
      })

      describe('with another production opened meanwhile', () => {
        let otherProduction

        beforeEach(() => {
          otherProduction = { id: '999', team: ['789'] }
        })

        const runAndSwitch = async (action, person) => {
          const running = run(action, person)
          state.currentProduction = otherProduction
          state.teamRoles[999] = { 789: 'manager' }
          await expect(running).rejects.toBe(refusal)
        }

        // Back on the production left, its list reads the team again only
        // with a reload of the page.
        test('addPersonToTeam takes the person out of their own production', async () => {
          productionApi.addPersonToTeam = vi.fn(() => Promise.reject(refusal))
          const production = state.currentProduction
          await runAndSwitch('addPersonToTeam', { id: '789' })
          expect(production.team).toEqual(['456'])
          expect(otherProduction.team).toEqual(['789'])
          expect(state.teamRoles[999]).toEqual({ 789: 'manager' })
        })

        test('removePersonFromTeam puts the member back in their own production', async () => {
          productionApi.removePersonFromTeam = vi.fn(() => Promise.reject(refusal))
          const production = state.currentProduction
          await runAndSwitch('removePersonFromTeam', { id: '456' })
          expect(production.team).toEqual(['456'])
          expect(state.teamRoles[123]).toEqual({ 456: 'supervisor' })
          expect(otherProduction.team).toEqual(['789'])
          expect(state.teamRoles[999]).toEqual({ 789: 'manager' })
        })

        // The member has a role in the other production too.
        test('setTeamMemberRole gives the member the new role in their own production', async () => {
          const link = { project_id: '123', person_id: '456', role: 'manager' }
          productionApi.updateTeamMemberRole = vi.fn(() => Promise.resolve(link))
          const running = run('setTeamMemberRole', {
            personId: '456',
            role: 'manager'
          })
          state.currentProduction = otherProduction
          state.teamRoles[999] = { 456: 'supervisor', 789: 'manager' }
          await running
          expect(productionApi.updateTeamMemberRole).toHaveBeenCalledWith(
            '123',
            '456',
            'manager'
          )
          expect(state.teamRoles[123]).toEqual({ 456: 'manager' })
          expect(state.teamRoles[999]).toEqual({
            456: 'supervisor',
            789: 'manager'
          })
        })

        test('setTeamMemberRole gives the user the new role in their own production', async () => {
          const link = { project_id: '123', person_id: '456', role: 'manager' }
          productionApi.updateTeamMemberRole = vi.fn(() => Promise.resolve(link))
          const commit = vi.fn()
          const rootState = { user: { user: { id: '456' } } }
          const running = store.actions.setTeamMemberRole(
            { commit, state, rootState },
            { personId: '456', role: 'manager' }
          )
          state.currentProduction = otherProduction
          await running
          expect(commit.mock.calls).toEqual([
            ['TEAM_MEMBER_ROLE_UPDATED', { productionId: '123', link }],
            ['SET_USER_PROJECT_ROLE', { projectId: '123', role: 'manager' }]
          ])
        })
      })
    })

    describe('team roles', () => {
      const team = [{ id: '456', project_role: 'client' }]

      beforeEach(() => {
        productionApi.getTeam = vi.fn(() => Promise.resolve(team))
      })

      // A team page opened after a missed socket event must not keep the
      // controls of a role the user lost.
      test('loadProductionTeam loads those of the current production with the role of the user', async () => {
        const commit = vi.fn()
        const state = { currentProduction: { id: '123' }, teamRoles: {} }
        const rootState = { user: { user: { id: '456' } } }
        await store.actions.loadProductionTeam({ commit, state, rootState })
        expect(productionApi.getTeam).toHaveBeenCalledWith('123')
        expect(commit.mock.calls).toEqual([
          ['TEAM_ROLES_LOADED', { productionId: '123', team }],
          ['SET_USER_PROJECT_ROLE', { projectId: '123', role: 'client' }]
        ])
      })

      // On a link to a closed production, the pages mount before the top bar
      // loads it, and their watchers load the team once it comes.
      test('loadProductionTeam does nothing without a current production', async () => {
        const commit = vi.fn()
        const state = { currentProduction: null, teamRoles: {} }
        const rootState = { user: { user: { id: '456' } } }
        await expect(
          store.actions.loadProductionTeam({ commit, state, rootState })
        ).resolves.toBeUndefined()
        expect(productionApi.getTeam).not.toHaveBeenCalled()
        expect(commit).not.toHaveBeenCalled()
      })

      test('loadTeamRolesOnce loads those of given production', async () => {
        const commit = vi.fn()
        const state = { currentProduction: { id: '123' }, teamRoles: {} }
        await store.actions.loadTeamRolesOnce({ commit, state }, '789')
        expect(productionApi.getTeam).toHaveBeenCalledWith('789')
        expect(commit).toHaveBeenCalledWith('TEAM_ROLES_LOADED', {
          productionId: '789',
          team
        })
      })

      test('loadTeamRolesOnce asks nothing without a production', async () => {
        const commit = vi.fn()
        await store.actions.loadTeamRolesOnce({ commit, state: { teamRoles: {} } })
        expect(productionApi.getTeam).not.toHaveBeenCalled()
      })

      // Every task opened asks for them.
      test('loadTeamRolesOnce keeps the roles it already holds', async () => {
        const commit = vi.fn()
        const state = { teamRoles: { 789: {} } }
        await store.actions.loadTeamRolesOnce({ commit, state }, '789')
        expect(productionApi.getTeam).not.toHaveBeenCalled()
        expect(commit).not.toHaveBeenCalled()
      })

      // Someone else may have changed the role of the user.
      describe('reloadTeamRoles', () => {
        const rootState = { user: { user: { id: '456' } } }

        const reload = async members => {
          productionApi.getTeam = vi.fn(() => Promise.resolve(members))
          const commit = vi.fn()
          await store.actions.reloadTeamRoles({ commit, rootState }, '789')
          return commit
        }

        test('reloads them with the role of the user', async () => {
          const members = [
            { id: '123', project_role: 'manager' },
            { id: '456', project_role: 'client' }
          ]
          const commit = await reload(members)
          expect(productionApi.getTeam).toHaveBeenCalledWith('789')
          expect(commit.mock.calls).toEqual([
            ['TEAM_ROLES_LOADED', { productionId: '789', team: members }],
            ['SET_USER_PROJECT_ROLE', { projectId: '789', role: 'client' }]
          ])
        })

        test('gives the user back the global role', async () => {
          const commit = await reload([
            { id: '123', project_role: 'manager' },
            { id: '456', project_role: null }
          ])
          expect(commit).toHaveBeenLastCalledWith('SET_USER_PROJECT_ROLE', {
            projectId: '789',
            role: null
          })
        })

        test('gives the global role to a user out of the team', async () => {
          const commit = await reload([{ id: '123', project_role: 'manager' }])
          expect(commit).toHaveBeenLastCalledWith('SET_USER_PROJECT_ROLE', {
            projectId: '789',
            role: null
          })
        })
      })
    })

    test('addAssetTypeToProduction', () => {
      const mockCommit = vi.fn()
      const state = {
        currentProduction: { id: '123' }
      }
      productionApi.addAssetTypeToProduction = vi.fn()
      store.actions.addAssetTypeToProduction({ commit: mockCommit, state }, '456')
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, PRODUCTION_ADD_ASSET_TYPE, {
        production: state.currentProduction,
        assetTypeId: '456'
      })
      expect(productionApi.addAssetTypeToProduction).toBeCalledTimes(1)
    })

    test('removeAssetTypeFromProduction', () => {
      const mockCommit = vi.fn()
      const state = {
        currentProduction: { id: '123' }
      }
      productionApi.removeAssetTypeFromProduction = vi.fn()
      store.actions.removeAssetTypeFromProduction({ commit: mockCommit, state }, '456')
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, PRODUCTION_REMOVE_ASSET_TYPE, {
        production: state.currentProduction,
        assetTypeId: '456'
      })
      expect(productionApi.removeAssetTypeFromProduction).toBeCalledTimes(1)
    })

    test('addTaskTypeToProduction', async () => {
      const mockCommit = vi.fn()
      const production = { id: '123' }
      productionApi.addTaskTypeToProduction = vi.fn(() => Promise.resolve())
      await store.actions.addTaskTypeToProduction(
        { commit: mockCommit },
        {
          production,
          taskTypeId: '456',
          priority: 1,
          hd_bitrate_compression: 20
        }
      )
      expect(mockCommit).toBeCalledTimes(2)
      expect(mockCommit).toHaveBeenNthCalledWith(
        1, PRODUCTION_ADD_TASK_TYPE,
        { production, taskTypeId: '456' }
      )
      expect(mockCommit).toHaveBeenNthCalledWith(
        2, PRODUCTION_SET_TASK_TYPE_LINK,
        { production, taskTypeId: '456', hd_bitrate_compression: 20 }
      )
      expect(productionApi.addTaskTypeToProduction).toHaveBeenCalledWith(
        '123', '456', 1, { hd_bitrate_compression: 20 }
      )
    })

    // A bitrate field saves on its way out of the settings of a production:
    // the next production is current by the time the answer comes back.
    test('addTaskTypeToProduction updates the production it saves', async () => {
      let answer
      productionApi.addTaskTypeToProduction = vi.fn(
        () => new Promise(resolve => (answer = resolve))
      )
      const production = { id: 'a', task_types: [], task_type_links: {} }
      const nextProduction = { id: 'b', task_types: [], task_type_links: {} }
      const state = { currentProduction: nextProduction }
      const commit = (type, payload) => store.mutations[type](state, payload)

      const saving = store.actions.addTaskTypeToProduction(
        { commit, state },
        { production, taskTypeId: '456', hd_bitrate_compression: 20 }
      )
      answer()
      await saving

      expect(productionApi.addTaskTypeToProduction).toHaveBeenCalledWith(
        'a', '456', null, { hd_bitrate_compression: 20 }
      )
      expect(production.task_type_links).toEqual({
        456: { hd_bitrate_compression: 20 }
      })
      expect(nextProduction.task_type_links).toEqual({})
    })

    test.each([
      ['takes back the task type Zou refused', [], []],
      ['keeps a task type already linked', ['456'], ['456']]
    ])('addTaskTypeToProduction %s', async (_, taskTypes, expected) => {
      const failure = new Error('refused')
      const production = { id: 'a', task_types: taskTypes }
      const nextProduction = { id: 'b', task_types: ['456'] }
      const state = { currentProduction: nextProduction }
      productionApi.addTaskTypeToProduction = vi.fn().mockRejectedValue(failure)
      const commit = (type, payload) => store.mutations[type](state, payload)

      await expect(
        store.actions.addTaskTypeToProduction(
          { commit, state },
          { production, taskTypeId: '456' }
        )
      ).rejects.toBe(failure)

      expect(production.task_types).toEqual(expected)
      expect(nextProduction.task_types).toEqual(['456'])
    })

    test('setTaskTypeClientVisibility sends the flag and updates the link', async () => {
      const production = {
        id: '123',
        task_type_links: { 456: { priority: 3 } }
      }
      const state = { currentProduction: production }
      const commit = (type, payload) => store.mutations[type](state, payload)
      productionApi.setTaskTypeClientVisibility = vi.fn(() => Promise.resolve())
      await store.actions.setTaskTypeClientVisibility(
        { commit, state },
        { taskTypeId: '456', isClientVisible: false }
      )
      expect(productionApi.setTaskTypeClientVisibility).toHaveBeenCalledWith(
        '123', '456', false
      )
      expect(production.task_type_links[456]).toEqual({
        priority: 3,
        is_client_visible: false
      })
    })

    test('setTaskStatusClientAllowed sends the value and updates the link', async () => {
      const production = {
        id: '123',
        task_statuses_link: { 456: { priority: 3, is_client_allowed: true } }
      }
      const state = { currentProduction: production }
      const commit = (type, payload) => store.mutations[type](state, payload)
      productionApi.setTaskStatusClientAllowed = vi.fn(() => Promise.resolve())
      await store.actions.setTaskStatusClientAllowed(
        { commit, state },
        { taskStatusId: '456', isClientAllowed: null }
      )
      expect(productionApi.setTaskStatusClientAllowed).toHaveBeenCalledWith(
        '123', '456', null
      )
      expect(production.task_statuses_link[456]).toEqual({
        priority: 3,
        is_client_allowed: null
      })

      const bare = { id: '789' }
      store.mutations[PRODUCTION_SET_TASK_STATUS_LINK](state, {
        production: bare,
        taskStatusId: '1',
        is_client_allowed: false
      })
      expect(bare.task_statuses_link).toEqual({ 1: { is_client_allowed: false } })
    })

    test('PRODUCTION_SET_TASK_TYPE_LINK keeps the other link fields', () => {
      const state = {
        currentProduction: {
          id: '123',
          task_type_links: { 456: { priority: 3, ld_bitrate_compression: 4 } }
        }
      }
      store.mutations[PRODUCTION_SET_TASK_TYPE_LINK](state, {
        production: state.currentProduction,
        taskTypeId: '456',
        hd_bitrate_compression: 20
      })
      expect(state.currentProduction.task_type_links['456']).toEqual({
        priority: 3,
        hd_bitrate_compression: 20,
        ld_bitrate_compression: 4
      })
    })

    // The top bar can open another production before Zou answers.
    test('addSettingsToProduction updates the production it is given', async () => {
      const production = {
        id: '123',
        task_types: ['old-1', 'kept-1'],
        task_statuses: [],
        asset_types: []
      }
      const other = {
        id: '456',
        task_types: ['old-1'],
        task_statuses: [],
        asset_types: []
      }
      const state = { currentProduction: production }
      productionApi.addSettingsToProduction = vi.fn(async () => {
        state.currentProduction = other
        return { id: '123' }
      })
      const settings = {
        taskTypes: [{ taskTypeId: 'kept-1' }, { taskTypeId: 'new-1', priority: 1 }],
        taskStatusIds: ['status-1'],
        assetTypeIds: ['asset-type-1'],
        replaceTaskTypes: true
      }

      await store.actions.addSettingsToProduction(
        {
          commit: (type, payload) => store.mutations[type](state, payload)
        },
        { production, ...settings }
      )

      expect(
        productionApi.addSettingsToProduction
      ).toHaveBeenCalledExactlyOnceWith('123', settings)
      // Replace mode drops the task type absent from the wanted set.
      expect(production).toMatchObject({
        task_types: ['kept-1', 'new-1'],
        task_statuses: ['status-1'],
        asset_types: ['asset-type-1']
      })
      expect(other).toEqual({
        id: '456',
        task_types: ['old-1'],
        task_statuses: [],
        asset_types: []
      })
    })

    test('removing a task type or asset type updates the workflows', () => {
      const state = {
        currentProduction: {
          asset_types: ['props', 'chars'],
          task_types: ['shading', 'rigging'],
          asset_type_workflows: {
            props: ['shading', 'rigging'],
            chars: ['shading']
          }
        }
      }
      store.mutations[PRODUCTION_REMOVE_TASK_TYPE](state, {
        production: state.currentProduction,
        taskTypeId: 'shading'
      })
      expect(state.currentProduction.asset_type_workflows).toEqual({
        props: ['rigging']
      })
      store.mutations[PRODUCTION_REMOVE_ASSET_TYPE](state, {
        production: state.currentProduction,
        assetTypeId: 'props'
      })
      expect(state.currentProduction.asset_type_workflows).toEqual({})
    })

    test('removing a task status or a task type updates the task type statuses', () => {
      const state = {
        currentProduction: {
          task_statuses: ['wip', 'done'],
          task_types: ['shading'],
          task_type_links: {
            shading: { priority: 1, task_status_ids: ['wip', 'done'] }
          }
        }
      }
      store.mutations[PRODUCTION_REMOVE_TASK_STATUS](state, {
        production: state.currentProduction,
        taskStatusId: 'done'
      })
      expect(
        state.currentProduction.task_type_links.shading.task_status_ids
      ).toEqual(['wip'])
      store.mutations[PRODUCTION_REMOVE_TASK_TYPE](state, {
        production: state.currentProduction,
        taskTypeId: 'shading'
      })
      expect(state.currentProduction.task_type_links).toEqual({})
    })

    test('setTaskTypeTaskStatuses', async () => {
      const mockCommit = vi.fn()
      const production = { id: 'production-1' }
      productionApi.setTaskTypeTaskStatuses = vi.fn().mockResolvedValue({})
      await store.actions.setTaskTypeTaskStatuses(
        { commit: mockCommit, state: { currentProduction: production } },
        { taskTypeId: 'shading', taskStatusIds: ['wip'] }
      )
      expect(productionApi.setTaskTypeTaskStatuses).toHaveBeenCalledWith(
        'production-1',
        'shading',
        ['wip']
      )
      expect(mockCommit).toHaveBeenCalledWith(PRODUCTION_SET_TASK_TYPE_LINK, {
        production,
        taskTypeId: 'shading',
        task_status_ids: ['wip']
      })
    })

    // Fast picks: the store follows each pick, and the server gets the
    // lists one after the other, ending with the last one.
    test('setTaskTypeTaskStatuses keeps the last pick', async () => {
      const mockCommit = vi.fn()
      const production = { id: 'production-fast' }
      let resolveFirst
      productionApi.setTaskTypeTaskStatuses = vi
        .fn()
        .mockImplementationOnce(
          () => new Promise(resolve => (resolveFirst = resolve))
        )
        .mockResolvedValue({})
      const context = { commit: mockCommit, state: { currentProduction: production } }
      const first = store.actions.setTaskTypeTaskStatuses(context, {
        taskTypeId: 'shading',
        taskStatusIds: ['wip']
      })
      store.actions.setTaskTypeTaskStatuses(context, {
        taskTypeId: 'shading',
        taskStatusIds: ['wip', 'done']
      })
      const last = store.actions.setTaskTypeTaskStatuses(context, {
        taskTypeId: 'shading',
        taskStatusIds: ['wip', 'done', 'retake']
      })
      expect(mockCommit).toHaveBeenCalledTimes(3)
      expect(mockCommit).toHaveBeenLastCalledWith(PRODUCTION_SET_TASK_TYPE_LINK, {
        production,
        taskTypeId: 'shading',
        task_status_ids: ['wip', 'done', 'retake']
      })
      resolveFirst({})
      await Promise.all([first, last])
      expect(productionApi.setTaskTypeTaskStatuses.mock.calls).toEqual([
        ['production-fast', 'shading', ['wip']],
        ['production-fast', 'shading', ['wip', 'done', 'retake']]
      ])
    })

    test('removeTaskTypeFromProduction', () => {
      const mockCommit = vi.fn()
      const production = { id: '123' }
      productionApi.removeTaskTypeFromProduction = vi.fn()
      store.actions.removeTaskTypeFromProduction(
        { commit: mockCommit, state: { currentProduction: { id: '789' } } },
        { production, taskTypeId: '456' }
      )
      expect(mockCommit).toHaveBeenCalledExactlyOnceWith(
        PRODUCTION_REMOVE_TASK_TYPE, { production, taskTypeId: '456' }
      )
      expect(
        productionApi.removeTaskTypeFromProduction
      ).toHaveBeenCalledExactlyOnceWith('123', '456')
    })

    test('addTaskStatusToProduction', () => {
      const mockCommit = vi.fn()
      const state = {
        currentProduction: { id: '123' }
      }
      productionApi.addTaskStatusToProduction = vi.fn()
      store.actions.addTaskStatusToProduction({ commit: mockCommit, state }, '456')
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, PRODUCTION_ADD_TASK_STATUS, {
        production: state.currentProduction,
        taskStatusId: '456'
      })
      expect(productionApi.addTaskStatusToProduction).toBeCalledTimes(1)
    })

    test('removeTaskStatusFromProduction', () => {
      const mockCommit = vi.fn()
      const state = {
        currentProduction: { id: '123' }
      }
      productionApi.removeTaskStatusFromProduction = vi.fn()
      store.actions.removeTaskStatusFromProduction({ commit: mockCommit, state }, '456')
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, PRODUCTION_REMOVE_TASK_STATUS, {
        production: state.currentProduction,
        taskStatusId: '456'
      })
      expect(productionApi.removeTaskStatusFromProduction).toBeCalledTimes(1)
    })

    // Someone else may rename the same column during the save: the lists then
    // hold its values under that other name.
    test('addMetadataDescriptor reads the old name once Zou answers', async () => {
      const mockCommit = vi.fn()
      const known = { id: 1, field_name: 'mood' }
      const state = {
        currentProduction: { id: '123', descriptors: [known] },
        productionMap: new Map(),
        openProductions: [],
        productions: []
      }
      let answer
      productionApi.updateMetadataDescriptor = vi.fn(
        () =>
          new Promise(resolve => {
            answer = resolve
          })
      )
      const saving = store.actions.addMetadataDescriptor(
        { commit: mockCommit, state },
        { id: 1, field_name: 'feel' }
      )
      known.field_name = 'tone'
      const descriptor = { id: 1, field_name: 'feel' }
      answer(descriptor)
      await saving

      expect(mockCommit).toHaveBeenCalledWith(UPDATE_METADATA_DESCRIPTOR_END, {
        production: state.currentProduction,
        previousDescriptorFieldName: 'tone',
        descriptor
      })
    })

    // The Clients tab of the settings stays open on a production switch.
    test('addMetadataDescriptor updates the production saved after a switch', async () => {
      const saved = {
        id: 'production-1',
        descriptors: [{ id: 1, field_name: 'mood', for_client: false }]
      }
      const other = { id: 'production-2', descriptors: [] }
      const state = {
        currentProduction: saved,
        productionMap: new Map([
          [saved.id, saved],
          [other.id, other]
        ]),
        openProductions: [saved, other],
        productions: [saved, other]
      }
      const commit = (type, payload) => store.mutations[type](state, payload)
      let answer
      productionApi.updateMetadataDescriptor = vi.fn(
        () =>
          new Promise(resolve => {
            answer = resolve
          })
      )
      const saving = store.actions.addMetadataDescriptor(
        { commit, state },
        { id: 1, field_name: 'mood', for_client: true }
      )
      state.currentProduction = other
      answer({ id: 1, field_name: 'mood', for_client: true })
      await saving

      expect(productionApi.updateMetadataDescriptor).toHaveBeenCalledWith(
        'production-1',
        { id: 1, field_name: 'mood', for_client: true }
      )
      expect(saved.descriptors).toEqual([
        { id: 1, field_name: 'mood', for_client: true }
      ])
      expect(other.descriptors).toEqual([])
    })

    // The lists rename the values of the column from its name in the
    // production saved.
    test('addMetadataDescriptor passes the old name of a column renamed before a switch', async () => {
      const mockCommit = vi.fn()
      const saved = {
        id: 'production-1',
        descriptors: [{ id: 1, field_name: 'mood' }]
      }
      const other = { id: 'production-2', descriptors: [] }
      const state = {
        currentProduction: saved,
        productionMap: new Map([
          [saved.id, saved],
          [other.id, other]
        ]),
        openProductions: [saved, other],
        productions: [saved, other]
      }
      let answer
      productionApi.updateMetadataDescriptor = vi.fn(
        () =>
          new Promise(resolve => {
            answer = resolve
          })
      )
      const saving = store.actions.addMetadataDescriptor(
        { commit: mockCommit, state },
        { id: 1, field_name: 'feel' }
      )
      state.currentProduction = other
      const descriptor = { id: 1, field_name: 'feel', project_id: saved.id }
      answer(descriptor)
      await saving

      expect(mockCommit).toHaveBeenCalledWith(UPDATE_METADATA_DESCRIPTOR_END, {
        production: saved,
        previousDescriptorFieldName: 'mood',
        descriptor
      })
    })

    // A logout during the save empties the store.
    test('addMetadataDescriptor ends a save answered after a logout', async () => {
      const mockCommit = vi.fn()
      const state = {
        currentProduction: { id: '123', descriptors: [{ id: 1, field_name: 'mood' }] }
      }
      let answer
      productionApi.updateMetadataDescriptor = vi.fn(
        () =>
          new Promise(resolve => {
            answer = resolve
          })
      )
      const saving = store.actions.addMetadataDescriptor(
        { commit: mockCommit, state },
        { id: 1, field_name: 'feel' }
      )
      state.currentProduction = null
      answer({ id: 1, field_name: 'feel' })

      await expect(saving).resolves.toBeUndefined()
    })

    test('addMetadataDescriptor', async () => {
      let mockCommit = vi.fn()
      const productionForMap = { id: '123', descriptors: [] }
      const state = {
        currentProduction: { id: '123', descriptors: [{ field_name: 'descriptor', id: 1 }] },
        productionMap: new Map([['123', productionForMap]]),
        openProductions: [],
        productions: []
      }

      const created = {
        id: 'new-desc',
        project_id: '123',
        field_name: 'new descriptor'
      }
      productionApi.addMetadataDescriptor = vi.fn(() => Promise.resolve(created))
      await store.actions.addMetadataDescriptor(
        { commit: mockCommit, state },
        { field_name: 'new descriptor' }
      )
      expect(productionApi.addMetadataDescriptor).toBeCalledTimes(1)
      expect(productionApi.addMetadataDescriptor).toHaveBeenNthCalledWith(1, '123', {
        field_name: 'new descriptor'
      })
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, ADD_METADATA_DESCRIPTOR_END, {
        production: productionForMap,
        descriptor: created
      })

      const existingDescriptor = { field_name: 'new descriptor name', id: 1 }
      mockCommit = vi.fn()
      productionApi.updateMetadataDescriptor = vi.fn((_, descriptor) => Promise.resolve(descriptor))
      await store.actions.addMetadataDescriptor({ commit: mockCommit, state }, existingDescriptor)
      expect(productionApi.updateMetadataDescriptor).toBeCalledTimes(1)
      expect(productionApi.updateMetadataDescriptor).toHaveBeenNthCalledWith(1, '123', existingDescriptor)
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, UPDATE_METADATA_DESCRIPTOR_END, { production: state.currentProduction, previousDescriptorFieldName: 'descriptor', descriptor: existingDescriptor })
    })

    // The column of the production on screen, read through it as Zou serves
    // it.
    test('refreshMetadataDescriptor', async () => {
      let mockCommit = vi.fn()
      const production = {
        id: '1',
        descriptors: [{ id: '456', field_name: 'descriptor name' }]
      }
      const state = {
        currentProduction: production,
        openProductions: [production],
        productionMap: new Map([['1', production]])
      }

      const descriptor = { id: '456', field_name: 'descriptor name', project_id: '1' }
      productionApi.getMetadataDescriptor = vi.fn(() => Promise.resolve(descriptor))
      await store.actions.refreshMetadataDescriptor(
        { commit: mockCommit, state },
        { productionId: '1', descriptorId: descriptor.id }
      )
      expect(productionApi.getMetadataDescriptor).toBeCalledTimes(1)
      expect(productionApi.getMetadataDescriptor).toHaveBeenNthCalledWith(1, '1', descriptor.id)
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, UPDATE_METADATA_DESCRIPTOR_END, { production, previousDescriptorFieldName: 'descriptor name', descriptor })

      descriptor.id = '789'
      mockCommit = vi.fn()
      productionApi.getMetadataDescriptor = vi.fn(() => Promise.resolve(descriptor))
      await store.actions.refreshMetadataDescriptor(
        { commit: mockCommit, state },
        { productionId: '1', descriptorId: descriptor.id }
      )
      expect(productionApi.getMetadataDescriptor).toBeCalledTimes(1)
      expect(productionApi.getMetadataDescriptor).toHaveBeenNthCalledWith(1, '1', descriptor.id)
      expect(mockCommit).toBeCalledTimes(1)
      expect(mockCommit).toHaveBeenNthCalledWith(1, ADD_METADATA_DESCRIPTOR_END, { production, descriptor })
    })

    test('refreshMetadataDescriptor leaves a production the tab has not loaded', async () => {
      const state = {
        currentProduction: { id: '123' },
        openProductions: [],
        productionMap: new Map()
      }
      productionApi.getMetadataDescriptor = vi.fn()
      const commit = vi.fn()
      await store.actions.refreshMetadataDescriptor(
        { commit, state },
        { productionId: '1', descriptorId: '456' }
      )
      expect(productionApi.getMetadataDescriptor).not.toHaveBeenCalled()
      expect(commit).not.toHaveBeenCalled()
    })

    // A rename made elsewhere reaches the lists with the name they hold.
    test('refreshMetadataDescriptor gives the old field name of a renamed column', async () => {
      const production = {
        id: 'p1',
        descriptors: [{ id: 'd1', entity_type: 'Shot', field_name: 'look' }]
      }
      const state = {
        currentProduction: production,
        openProductions: [production],
        productionMap: new Map([['p1', production]])
      }
      const renamed = {
        id: 'd1',
        entity_type: 'Shot',
        field_name: 'style',
        project_id: 'p1'
      }
      productionApi.getMetadataDescriptor = vi.fn(() => Promise.resolve(renamed))
      const commit = vi.fn()
      await store.actions.refreshMetadataDescriptor(
        { commit, state },
        { productionId: 'p1', descriptorId: 'd1' }
      )
      expect(commit).toHaveBeenCalledWith(UPDATE_METADATA_DESCRIPTOR_END, {
        production,
        previousDescriptorFieldName: 'look',
        descriptor: renamed
      })
    })

    describe('dropMetadataDescriptor', () => {
      // A column deleted elsewhere, in this production or another one. The
      // descriptors of a production come without its id.
      test('hands the column deleted elsewhere to the lists', () => {
        const column = { id: 'desc-1', entity_type: 'Shot', field_name: 'notes' }
        const production = { id: '123', descriptors: [column] }
        const state = {
          productions: [],
          openProductions: [production],
          productionMap: new Map([['123', production]])
        }
        const commit = vi.fn()
        store.actions.dropMetadataDescriptor(
          { commit, state },
          { productionId: '123', descriptorId: 'desc-1' }
        )
        expect(commit).toHaveBeenCalledWith(DELETE_METADATA_DESCRIPTOR_END, {
          id: 'desc-1',
          descriptor: { ...column, project_id: '123' }
        })
      })
    })

    describe('deleteMetadataDescriptor', () => {
      const notFound = Object.assign(new Error('Not Found'), { status: 404 })
      let production
      let state

      // Runs the action through the real mutations of the module.
      const run = descriptorId =>
        store.actions.deleteMetadataDescriptor(
          {
            commit: (type, payload) => store.mutations[type](state, payload),
            state
          },
          descriptorId
        )
      const columnIds = () => production.descriptors.map(({ id }) => id)

      beforeEach(() => {
        production = {
          id: '123',
          descriptors: [
            { id: 'desc-1', entity_type: 'Shot', field_name: 'notes' },
            { id: 'desc-2', entity_type: 'Shot', field_name: 'camera' }
          ]
        }
        state = {
          currentProduction: production,
          openProductions: [production],
          productionMap: new Map([['123', production]])
        }
      })

      test('removes the column Zou deletes', async () => {
        productionApi.deleteMetadataDescriptor = vi.fn(() => Promise.resolve())
        await run('desc-1')
        expect(productionApi.deleteMetadataDescriptor).toHaveBeenCalledWith(
          '123',
          'desc-1'
        )
        expect(columnIds()).toEqual(['desc-2'])
      })

      // Another tab or another person deleted it first.
      test('removes a column Zou no longer has', async () => {
        productionApi.deleteMetadataDescriptor = vi.fn(() =>
          Promise.reject(notFound)
        )
        await run('desc-1')
        expect(columnIds()).toEqual(['desc-2'])
      })

      test('resolves when a live update removed the column first', async () => {
        production.descriptors = production.descriptors.slice(1)
        productionApi.deleteMetadataDescriptor = vi.fn(() =>
          Promise.reject(notFound)
        )
        await expect(run('desc-1')).resolves.toBeUndefined()
        expect(columnIds()).toEqual(['desc-2'])
      })

      // A confirmation left open across a production switch sends the column
      // of the previous production, and Zou answers 404 for it too. A closed
      // production opened from a link is not among the open productions.
      test('keeps a column of another production', async () => {
        const other = { id: '456', descriptors: [] }
        state.currentProduction = other
        state.openProductions = [other]
        state.productionMap.set('456', other)
        productionApi.deleteMetadataDescriptor = vi.fn(() =>
          Promise.reject(notFound)
        )
        await expect(run('desc-1')).rejects.toBe(notFound)
        expect(productionApi.deleteMetadataDescriptor).toHaveBeenCalledWith(
          '456',
          'desc-1'
        )
        expect(columnIds()).toEqual(['desc-1', 'desc-2'])
      })

      // The lists drop the values of the column with it. The descriptors of a
      // production come without its id.
      test.each([
        ['deletes it', () => Promise.resolve()],
        ['no longer has it', () => Promise.reject(notFound)]
      ])('hands the column to the lists when Zou %s', async (_, answer) => {
        const column = production.descriptors[0]
        const commits = []
        productionApi.deleteMetadataDescriptor = vi.fn(answer)
        await store.actions.deleteMetadataDescriptor(
          { commit: (type, payload) => commits.push([type, payload]), state },
          'desc-1'
        )
        expect(commits).toEqual([
          [
            DELETE_METADATA_DESCRIPTOR_END,
            { id: 'desc-1', descriptor: { ...column, project_id: '123' } }
          ]
        ])
      })

      // A reload of the production can leave the column out meanwhile.
      test('hands the column to the lists once the store lost it', async () => {
        const column = production.descriptors[0]
        const commits = []
        productionApi.deleteMetadataDescriptor = vi.fn(() => {
          production.descriptors = production.descriptors.slice(1)
          return Promise.resolve()
        })
        await store.actions.deleteMetadataDescriptor(
          { commit: (type, payload) => commits.push([type, payload]), state },
          'desc-1'
        )
        expect(commits).toEqual([
          [
            DELETE_METADATA_DESCRIPTOR_END,
            { id: 'desc-1', descriptor: { ...column, project_id: '123' } }
          ]
        ])
      })

      test('keeps a column Zou refuses to delete', async () => {
        const refusal = Object.assign(new Error('Forbidden'), { status: 403 })
        productionApi.deleteMetadataDescriptor = vi.fn(() =>
          Promise.reject(refusal)
        )
        await expect(run('desc-1')).rejects.toBe(refusal)
        expect(columnIds()).toEqual(['desc-1', 'desc-2'])
      })
    })

    // Zou deletes or renames a column of all productions on the open ones
    // only.
    describe('Project columns of all productions', () => {
      const budget = productionId => ({
        id: `budget-${productionId}`,
        project_id: productionId,
        entity_type: 'Project',
        field_name: 'budget'
      })
      let open
      let closed
      let state

      // Runs an action through the real mutations of the module.
      const run = (action, payload) =>
        store.actions[action](
          {
            commit: (type, value) => store.mutations[type](state, value),
            state
          },
          payload
        )

      // The save of a production sends its cached data along.
      const sentDataOfNextEdit = async () => {
        const updateProduction = vi
          .spyOn(productionApi, 'updateProduction')
          .mockResolvedValue({ id: 'open' })
        await store.actions.editProduction(
          { commit: vi.fn(), state },
          { id: 'open', data: { studio: 'B' } }
        )
        return updateProduction.mock.calls[0][0].data
      }

      beforeEach(() => {
        open = {
          id: 'open',
          descriptors: [budget('open')],
          data: { budget: '100 k', studio: 'A' }
        }
        closed = {
          id: 'closed',
          descriptors: [budget('closed')],
          data: { budget: '200 k' }
        }
        state = {
          productions: [open, closed],
          openProductions: [open],
          productionMap: new Map([
            ['open', open],
            ['closed', closed]
          ])
        }
      })

      afterEach(() => vi.restoreAllMocks())

      // The Productions page loads its list after the context: the open
      // production is then both the map entry and a list entry, each with
      // its own descriptors, and they share one data object.
      const listOpenProductionApart = () => {
        const listEntry = { ...open, descriptors: [budget('open')] }
        state.productions = [listEntry, closed]
        return listEntry
      }

      describe('deleteProjectMetadataByFieldName', () => {
        beforeEach(() => {
          vi.spyOn(
            productionApi,
            'deleteMetadataDescriptorOnAllProjects'
          ).mockResolvedValue(['budget-open'])
        })

        test('clears the values of the column with it', async () => {
          await run('deleteProjectMetadataByFieldName', 'budget')
          expect(
            productionApi.deleteMetadataDescriptorOnAllProjects
          ).toHaveBeenCalledWith('budget', 'Project')
          expect(open.descriptors).toEqual([])
          expect(open.data).toEqual({ studio: 'A' })
        })

        test('keeps the column and the values Zou keeps', async () => {
          await run('deleteProjectMetadataByFieldName', 'budget')
          expect(closed.descriptors).toEqual([budget('closed')])
          expect(closed.data).toEqual({ budget: '200 k' })
        })

        test('sends no deleted value back with the next edit', async () => {
          await run('deleteProjectMetadataByFieldName', 'budget')
          expect(await sentDataOfNextEdit()).toEqual({ studio: 'B' })
        })

        test('clears the column from the list entry too', async () => {
          const listEntry = listOpenProductionApart()
          await run('deleteProjectMetadataByFieldName', 'budget')
          expect(open.descriptors).toEqual([])
          expect(listEntry.descriptors).toEqual([])
          expect(listEntry.data).toEqual({ studio: 'A' })
        })
      })

      describe('updateProjectMetadataOnAll', () => {
        const cost = productionId => ({
          ...budget(productionId),
          name: 'Cost',
          field_name: 'cost'
        })
        const rename = () =>
          run('updateProjectMetadataOnAll', {
            fieldName: 'budget',
            form: { name: 'Cost' }
          })

        beforeEach(() => {
          vi.spyOn(
            productionApi,
            'updateMetadataDescriptorOnAllProjects'
          ).mockResolvedValue([cost('open')])
        })

        test('moves the values of a renamed column', async () => {
          await rename()
          expect(
            productionApi.updateMetadataDescriptorOnAllProjects
          ).toHaveBeenCalledWith('budget', {
            name: 'Cost',
            entity_type: 'Project'
          })
          expect(open.descriptors).toEqual([cost('open')])
          expect(open.data).toEqual({ cost: '100 k', studio: 'A' })
        })

        test('keeps the column and the values Zou keeps', async () => {
          await rename()
          expect(closed.descriptors).toEqual([budget('closed')])
          expect(closed.data).toEqual({ budget: '200 k' })
        })

        test('sends the value under its new name with the next edit', async () => {
          await rename()
          expect(await sentDataOfNextEdit()).toEqual({
            cost: '100 k',
            studio: 'B'
          })
        })

        test('moves the value once for the list entry too', async () => {
          const listEntry = listOpenProductionApart()
          await rename()
          expect(open.descriptors).toEqual([cost('open')])
          expect(listEntry.descriptors).toEqual([cost('open')])
          expect(listEntry.data).toEqual({ cost: '100 k', studio: 'A' })
        })
      })
    })
  })

  describe('Mutations', () => {
    let state
    beforeEach(() => {
      state = {
        productions: [
          { id: 'production-1', name: 'caminandes' }
        ],
        openProductions: [],
        productionMap: new Map()
      }
    })

    test('RESET_ALL', () => {
      store.mutations.RESET_ALL(state)
      expect(state.productions).toEqual([])
    })

    // The map is filled in place, so a reset must not hand back the very
    // Map the initial state holds, filled since the last reset.
    test('RESET_ALL empties the production map', () => {
      store.mutations.RESET_ALL(state)
      state.productionMap.set('production-1', { id: 'production-1' })

      store.mutations.RESET_ALL(state)

      expect(state.productionMap.size).toBe(0)
    })

    test('LOAD_PRODUCTIONS_END', () => {
      store.mutations.LOAD_PRODUCTIONS_END(state, [{ id: 1, project_status_name: 'Status 1' }, { id: 2, project_status_name: 'Status 2' }])
      expect(state.productions).toHaveLength(2)
      expect(state.productionMap.get(1)).toEqual({ id: 1, project_status_name: 'Status 1' })
      expect(state.productionMap.get(2)).toEqual({ id: 2, project_status_name: 'Status 2' })
    })

    // An entry loaded in full keeps its object and takes the listed fields.
    // It also keeps its other descriptors: before Zou 1.1.3, the
    // all-productions listing carried no relations and the Project
    // descriptors only.
    test('LOAD_PRODUCTIONS_END keeps a production loaded in full', () => {
      const projectDescriptor = {
        id: 'descriptor-project',
        entity_type: 'Project'
      }
      const full = {
        id: 'production-closed',
        name: 'Archive',
        project_status_name: 'Closed',
        task_types: ['task-type-id'],
        descriptors: [
          projectDescriptor,
          { id: 'descriptor-asset', entity_type: 'Asset' }
        ]
      }
      state.productionMap = new Map([[full.id, full]])

      store.mutations.LOAD_PRODUCTIONS_END(state, [
        {
          id: 'production-closed',
          name: 'Archive 2',
          project_status_name: 'Closed',
          descriptors: [projectDescriptor]
        }
      ])

      expect(state.productionMap.get('production-closed')).toBe(full)
      expect(full.name).toBe('Archive 2')
      expect(full.task_types).toEqual(['task-type-id'])
      expect(full.descriptors).toHaveLength(2)
    })

    // Productions.vue feeds both flags to the list: a failed load must show
    // the error, and a reload must clear it. Each step starts from the
    // opposite flag values, so every assignment is checked.
    describe('productions loading flags', () => {
      test('START shows the loading state and drops the list', () => {
        state.isProductionsLoading = false
        state.isProductionsLoadingError = true

        store.mutations.LOAD_PRODUCTIONS_START(state)

        expect(state.productions).toEqual([])
        expect(state.isProductionsLoading).toBe(true)
        expect(state.isProductionsLoadingError).toBe(false)
      })

      test('ERROR shows the error and drops the list', () => {
        state.isProductionsLoading = true
        state.isProductionsLoadingError = false

        store.mutations.LOAD_PRODUCTIONS_ERROR(state)

        expect(state.productions).toEqual([])
        expect(state.isProductionsLoading).toBe(false)
        expect(state.isProductionsLoadingError).toBe(true)
      })

      test('END clears both flags', () => {
        state.isProductionsLoading = true
        state.isProductionsLoadingError = true

        store.mutations.LOAD_PRODUCTIONS_END(state, [])

        expect(state.isProductionsLoading).toBe(false)
        expect(state.isProductionsLoadingError).toBe(false)
      })
    })

    test('LOAD_OPEN_PRODUCTIONS_END', () => {
      state.currentProduction = null
      store.mutations.LOAD_OPEN_PRODUCTIONS_END(state, [{ id: 1, name: 'Name 1' }, { id: 2, name: 'Name 2' }])
      expect(state.openProductions).toHaveLength(2)
      expect(state.productionMap.get(1)).toEqual({ id: 1, name: 'Name 1' })
      expect(state.productionMap.get(2)).toEqual({ id: 2, name: 'Name 2' })
      expect(state.currentProduction).toEqual({ id: 1, name: 'Name 1' })
    })

    // A context reload lists the open productions only: the map keeps its
    // objects, an open one taking the listed fields, a closed one, the
    // current one among others, staying as loaded.
    test('LOAD_OPEN_PRODUCTIONS_END keeps the known productions', () => {
      const open = {
        id: 'production-open',
        name: 'Open',
        task_types: ['task-type-id']
      }
      const closed = { id: 'production-closed', name: 'Archive' }
      state.currentProduction = closed
      state.openProductions = [open]
      state.productionMap = new Map([
        [open.id, open],
        [closed.id, closed]
      ])

      store.mutations.LOAD_OPEN_PRODUCTIONS_END(state, [
        { id: 'production-open', name: 'Renamed', task_types: ['task-type-id'] }
      ])

      expect(state.openProductions[0]).toBe(open)
      expect(state.productionMap.get('production-open')).toBe(open)
      expect(open.name).toBe('Renamed')
      expect(state.productionMap.get('production-closed')).toBe(closed)
      expect(state.currentProduction).toBe(closed)
    })

    test('LOAD_PRODUCTION_STATUS_END', () => {
      store.mutations.LOAD_PRODUCTION_STATUS_END(state, [{ id: 1, status: 'status' }])
      expect(state.productionStatus).toEqual([{ id: 1, status: 'status' }])
      expect(state.productionStatusMap.get(1)).toEqual({ id: 1, status: 'status' })
    })

    test('ADD_PRODUCTION', () => {
      state.productionMap = new Map()
      state.productionStatusMap = new Map(Object.entries({
        1: { name: 'old status' },
        2: { name: 'Open' }
      }))
      store.mutations.ADD_PRODUCTION(state, { id: 123, name: 'new production', project_status_id: '2' })
      expect(state.productions).toHaveLength(2)
      expect(state.openProductions).toHaveLength(1)
      expect(state.productionMap.get(123)).toEqual({ id: 123, name: 'new production', project_status_id: '2', project_status_name: 'Open' })
    })

    test('UPDATE_PRODUCTION', () => {
      state.productions = [{ id: '123', name: 'old production', project_status_id: '1' }]
      state.productionMap = new Map(state.productions.map(p => [p.id, p]))
      state.productionStatusMap = new Map(Object.entries({
        1: { name: 'old status' },
        2: { name: 'new status' }
      }))
      state.openProductions = [{ id: '123', name: 'old production', project_status_id: '1' }]
      store.mutations.UPDATE_PRODUCTION(state, { id: '123', name: 'new production', project_status_id: '2' })
      expect(state.openProductions).toHaveLength(0)
      expect(state.productionMap.get('123')).toEqual({ id: '123', name: 'new production', project_status_id: '2', project_status_name: 'new status' })
    })

    test('REMOVE_PRODUCTION', () => {
      const production = { id: '123', name: 'old production', project_status_id: '1' }
      state.productionMap = new Map(Object.entries({
        123: production
      }))
      state.productions = [production]
      state.openProductions = [production]
      store.mutations.REMOVE_PRODUCTION(state, production)
      expect(state.productions).toHaveLength(0)
      expect(state.openProductions).toHaveLength(0)
      expect(state.productionMap).toEqual(new Map())
    })

    test('PRODUCTION_AVATAR_UPLOADED', () => {
      state.productionMap = new Map()
      state.productionMap.set('production-id', { id: 'production-id' })
      store.mutations.PRODUCTION_AVATAR_UPLOADED(state, 'production-id')
      expect(state.productionMap.get('production-id').has_avatar).toBeTruthy()
    })

    test('SET_CURRENT_PRODUCTION', () => {
      state.productionMap = new Map()
      state.currentProduction = null
      state.productionMap.set('production-id', { id: 'production-id' })
      store.mutations.SET_CURRENT_PRODUCTION(state, 'production-id')
      expect(state.currentProduction).toEqual({ id: 'production-id' })
    })

    // The team changes in the production given, which may not be the
    // current one anymore.
    test('TEAM_ADD_PERSON', () => {
      const production = { id: 'production-1', team: [] }
      state.currentProduction = { id: 'production-2', team: [] }
      state.teamRoles = {}
      store.mutations.TEAM_ADD_PERSON(state, { production, personId: 123 })
      expect(production.team).toEqual([123])
      expect(state.currentProduction.team).toEqual([])
      expect(state.teamRoles).toEqual({})
    })

    // A refused removal brings the member back with their project role.
    test('TEAM_ADD_PERSON with a role', () => {
      const production = { id: 'production-1', team: [] }
      state.currentProduction = { id: 'production-2', team: [] }
      state.teamRoles = { 'production-1': { 456: 'client' } }
      store.mutations.TEAM_ADD_PERSON(state, {
        production,
        personId: 123,
        role: 'manager'
      })
      expect(production.team).toEqual([123])
      expect(state.teamRoles).toEqual({
        'production-1': { 123: 'manager', 456: 'client' }
      })
    })

    test('TEAM_REMOVE_PERSON', () => {
      const production = { id: 'production-1', team: [123] }
      state.currentProduction = { id: 'production-2', team: [123] }
      state.teamRoles = {
        'production-1': { 123: 'manager' },
        'production-2': { 123: 'supervisor' }
      }
      store.mutations.TEAM_REMOVE_PERSON(state, { production, personId: 123 })
      expect(production.team).toHaveLength(0)
      expect(state.currentProduction.team).toEqual([123])
      expect(state.teamRoles).toEqual({
        'production-1': {},
        'production-2': { 123: 'supervisor' }
      })
    })

    // The roles are kept per production: the comments of a task read those
    // of its production, which is not always the current one.
    test('TEAM_ROLES_LOADED', () => {
      state.teamRoles = { 'production-2': { 789: 'client' } }
      store.mutations.TEAM_ROLES_LOADED(state, {
        productionId: 'production-1',
        team: [
          { id: 123, project_role: 'supervisor' },
          { id: 456, project_role: null }
        ]
      })
      expect(state.teamRoles).toEqual({
        'production-1': { 123: 'supervisor', 456: null },
        'production-2': { 789: 'client' }
      })
    })

    test('TEAM_ROLES_LOADED keeps the emails of the team', () => {
      state.teamEmails = { 'production-2': { 789: 'cat@example.com' } }
      store.mutations.TEAM_ROLES_LOADED(state, {
        productionId: 'production-1',
        team: [{ id: 123, email: 'ann@example.com', project_role: null }]
      })
      expect(state.teamEmails).toEqual({
        'production-1': { 123: 'ann@example.com' },
        'production-2': { 789: 'cat@example.com' }
      })
    })

    test('RESET_ALL forgets the team roles and emails', () => {
      store.mutations.RESET_ALL(state)
      store.mutations.TEAM_ROLES_LOADED(state, {
        productionId: 'production-1',
        team: [
          { id: 123, email: 'ann@example.com', project_role: 'supervisor' }
        ]
      })
      store.mutations.RESET_ALL(state)
      expect(state.teamRoles).toEqual({})
      expect(state.teamEmails).toEqual({})
    })

    test('RESET_ALL forgets the production access error', () => {
      store.mutations.SET_PRODUCTION_ACCESS_ERROR(state, {
        reason: 'forbidden',
        path: '/productions/production-1/playlists'
      })

      store.mutations.RESET_ALL(state)

      expect(state.productionAccessError).toBeNull()
    })

    test('TEAM_MEMBER_ROLE_UPDATED', () => {
      state.teamRoles = { 'production-1': { 123: 'supervisor' } }
      store.mutations.TEAM_MEMBER_ROLE_UPDATED(state, {
        productionId: 'production-1',
        link: { person_id: 123, role: 'manager' }
      })
      expect(state.teamRoles['production-1'][123]).toEqual('manager')
      store.mutations.TEAM_MEMBER_ROLE_UPDATED(state, {
        productionId: 'production-1',
        link: { person_id: 123, role: null }
      })
      expect(state.teamRoles['production-1'][123]).toBeNull()
    })

    test('PRODUCTION_ADD_ASSET_TYPE', () => {
      state.currentProduction = {
        asset_types: []
      }
      store.mutations.PRODUCTION_ADD_ASSET_TYPE(state, {
        production: state.currentProduction,
        assetTypeId: 123
      })
      expect(state.currentProduction.asset_types[0]).toEqual(123)
    })

    test('PRODUCTION_REMOVE_ASSET_TYPE', () => {
      state.currentProduction = {
        asset_types: [123]
      }
      store.mutations.PRODUCTION_REMOVE_ASSET_TYPE(state, {
        production: state.currentProduction,
        assetTypeId: 123
      })
      expect(state.currentProduction.asset_types).toHaveLength(0)
    })

    test('PRODUCTION_ADD_TASK_STATUS', () => {
      state.currentProduction = {
        task_statuses: []
      }
      store.mutations.PRODUCTION_ADD_TASK_STATUS(state, {
        production: state.currentProduction,
        taskStatusId: 123
      })
      expect(state.currentProduction.task_statuses[0]).toEqual(123)
    })

    test('PRODUCTION_REMOVE_TASK_STATUS', () => {
      state.currentProduction = {
        task_statuses: [123]
      }
      store.mutations.PRODUCTION_REMOVE_TASK_STATUS(state, {
        production: state.currentProduction,
        taskStatusId: 123
      })
      expect(state.currentProduction.task_statuses).toHaveLength(0)
    })

    test('PRODUCTION_ADD_TASK_TYPE', () => {
      state.currentProduction = {
        task_types: []
      }
      store.mutations.PRODUCTION_ADD_TASK_TYPE(state, {
        production: state.currentProduction,
        taskTypeId: 123
      })
      expect(state.currentProduction.task_types[0]).toEqual(123)
    })

    test('PRODUCTION_REMOVE_TASK_TYPE', () => {
      state.currentProduction = {
        task_types: [123]
      }
      store.mutations.PRODUCTION_REMOVE_TASK_TYPE(state, {
        production: state.currentProduction,
        taskTypeId: 123
      })
      expect(state.currentProduction.task_types).toHaveLength(0)
    })

    test('ADD_METADATA_DESCRIPTOR_END', () => {
      const production = { id: 'production-id', descriptors: [] }
      const descriptor = { id: 'descriptor', field_name: 'new descriptor' }
      store.mutations.ADD_METADATA_DESCRIPTOR_END(state, { production, descriptor })
      expect(production.descriptors[0]).toEqual(descriptor)
    })

    test('UPDATE_METADATA_DESCRIPTOR_END', () => {
      const production = { id: 'production-id', descriptors: [{ id: 'descriptor', field_name: 'old descriptor' }] }
      const descriptor = { id: 'descriptor', field_name: 'new descriptor' }
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, { production, descriptor })
      expect(production.descriptors[0]).toEqual(descriptor)
    })

    // The live update of a rename commits the new descriptor alone.
    test('UPDATE_METADATA_DESCRIPTOR_END on a renamed production column', () => {
      const budget = {
        id: 'descriptor',
        entity_type: 'Project',
        field_name: 'budget'
      }
      const production = {
        id: 'production-id',
        descriptors: [budget],
        data: { budget: '100 k', studio: 'A' }
      }
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, {
        production,
        descriptor: { ...budget, field_name: 'cost' }
      })
      expect(production.data).toEqual({ cost: '100 k', studio: 'A' })
    })

    // Zou moves every value but null.
    test.each([
      ['an empty text', ''],
      ['0', 0],
      ['false', false]
    ])('UPDATE_METADATA_DESCRIPTOR_END on a renamed production column holding %s', (_, value) => {
      const budget = {
        id: 'descriptor',
        entity_type: 'Project',
        field_name: 'budget'
      }
      const production = {
        id: 'production-id',
        descriptors: [budget],
        data: { budget: value }
      }
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, {
        production,
        descriptor: { ...budget, field_name: 'cost' }
      })
      expect(production.data).toEqual({ cost: value })
    })

    // A column named "Constructor" has the field name of a property every
    // object inherits.
    test('UPDATE_METADATA_DESCRIPTOR_END on a renamed production column the data does not hold', () => {
      const builder = {
        id: 'descriptor',
        entity_type: 'Project',
        field_name: 'constructor'
      }
      const production = {
        id: 'production-id',
        descriptors: [builder],
        data: { studio: 'A' }
      }
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, {
        production,
        descriptor: { ...builder, field_name: 'builder' }
      })
      expect(production.data).toEqual({ studio: 'A' })
    })

    // The live update of a rename made in this tab comes after the action.
    // A column added in this tab is one object in every copy of the
    // production, and a reload of the context gives the copies their own data.
    test('UPDATE_METADATA_DESCRIPTOR_END on copies that share the column', () => {
      const budget = {
        id: 'descriptor',
        entity_type: 'Project',
        field_name: 'budget'
      }
      const inMap = {
        id: 'production-id',
        descriptors: [budget],
        data: { budget: '100 k' }
      }
      const inList = {
        id: 'production-id',
        descriptors: [budget],
        data: { budget: '100 k' }
      }
      state.productions = [inList]
      state.productionMap.set('production-id', inMap)
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, {
        production: inMap,
        descriptor: { ...budget, field_name: 'cost' }
      })
      expect(inMap.data).toEqual({ cost: '100 k' })
      expect(inList.data).toEqual({ cost: '100 k' })
    })

    test('UPDATE_METADATA_DESCRIPTOR_END twice for the same rename', () => {
      const budget = {
        id: 'descriptor',
        entity_type: 'Project',
        field_name: 'budget'
      }
      const production = {
        id: 'production-id',
        descriptors: [budget],
        data: { budget: '100 k' }
      }
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, {
        production,
        descriptor: { ...budget, field_name: 'cost' }
      })
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, {
        production,
        descriptor: { ...budget, field_name: 'cost' }
      })
      expect(production.data).toEqual({ cost: '100 k' })
    })

    // A shot column keeps its values on the shots, even when the production
    // data holds a key of the same name for a Project column.
    test('UPDATE_METADATA_DESCRIPTOR_END on a renamed shot column', () => {
      const budget = {
        id: 'descriptor',
        entity_type: 'Shot',
        field_name: 'budget'
      }
      const production = {
        id: 'production-id',
        descriptors: [budget],
        data: { budget: '100 k' }
      }
      store.mutations.UPDATE_METADATA_DESCRIPTOR_END(state, {
        production,
        descriptor: { ...budget, field_name: 'cost' }
      })
      expect(production.data).toEqual({ budget: '100 k' })
    })

    test('DELETE_METADATA_DESCRIPTOR_END', () => {
      const descriptor = { id: 'descriptor', field_name: 'new descriptor' }
      state.openProductions = [{ id: 'production-id', descriptors: [descriptor] }]
      store.mutations.DELETE_METADATA_DESCRIPTOR_END(state, descriptor)
      expect(state.openProductions[0].descriptors).toHaveLength(0)
    })

    // The live update of a deletion commits the id of the column alone.
    test('DELETE_METADATA_DESCRIPTOR_END on a production column', () => {
      const production = {
        id: 'production-id',
        descriptors: [
          { id: 'descriptor', entity_type: 'Project', field_name: 'budget' }
        ],
        data: { budget: '100 k', studio: 'A' }
      }
      state.openProductions = [production]
      store.mutations.DELETE_METADATA_DESCRIPTOR_END(state, { id: 'descriptor' })
      expect(production.descriptors).toHaveLength(0)
      expect(production.data).toEqual({ studio: 'A' })
    })

    // A shot column keeps its values on the shots, even when the production
    // data holds a key of the same name for a Project column.
    test('DELETE_METADATA_DESCRIPTOR_END on a shot column', () => {
      const descriptor = {
        id: 'descriptor',
        entity_type: 'Shot',
        field_name: 'budget'
      }
      const production = {
        id: 'production-id',
        descriptors: [descriptor],
        data: { budget: '100 k' }
      }
      state.openProductions = [production]
      store.mutations.DELETE_METADATA_DESCRIPTOR_END(state, descriptor)
      expect(production.descriptors).toHaveLength(0)
      expect(production.data).toEqual({ budget: '100 k' })
    })

    test('ASSIGN_TASKS', () => {
      state.currentProduction = {
        team: []
      }
      store.mutations.ASSIGN_TASKS(state, { personId: 123 })
      expect(state.currentProduction.team[0]).toEqual(123)
    })
  })

  describe('Helpers', () => {
    test('getProductionComponentPath', () => {
      const productionPath = store.helpers.getProductionComponentPath('base-route', 'production-id', null)
      const episodePath = store.helpers.getProductionComponentPath('base-route', 'production-id', 'episode-id')
      const entityPath = store.helpers.getProductionComponentPath('assets', null, null)
      expect(productionPath).toEqual({
        name: 'base-route',
        params: {
          production_id: 'production-id'
        }
      })
      expect(episodePath).toEqual({
        name: 'episode-base-route',
        params: {
          production_id: 'production-id',
          episode_id: 'episode-id'
        }
      })
      expect(entityPath).toEqual({
        name: 'open-productions',
        query: { search: '' }
      })
    })

    test('isEmptyArray', () => {
      expect(store.helpers.isEmptyArray(null, 'arrayName')).toBeTruthy()
      expect(store.helpers.isEmptyArray({}, 'arrayName')).toBeTruthy()
      expect(store.helpers.isEmptyArray({ arrayName: null }, 'arrayName')).toBeTruthy()
      expect(store.helpers.isEmptyArray({ arrayName: [] }, 'arrayName')).toBeTruthy()
      expect(store.helpers.isEmptyArray({ arrayName: [1] }, 'arrayName')).toBeFalsy()
    })
  })

  describe('API', () => {
    // The columns of a production that the role of the user on it shows.
    test('getMetadataDescriptors reads the columns of a production', async () => {
      const pget = vi.spyOn(client, 'pget').mockResolvedValue([])

      await productionApi.getMetadataDescriptors('production-1')

      expect(pget).toHaveBeenCalledWith(
        '/api/data/projects/production-1/metadata-descriptors'
      )
      pget.mockRestore()
    })

    // Every production, closed ones included, without the rest of its data.
    it('reads the studio items each production uses', async () => {
      const productions = [{ id: 'production-1', task_types: ['layout'] }]
      const pget = vi.spyOn(client, 'pget').mockResolvedValue(productions)

      expect(await store.actions.loadProductionLinks()).toBe(productions)

      const [url, query] = pget.mock.calls[0][0].split('?')
      pget.mockRestore()
      const params = new URLSearchParams(query)
      expect(url).toBe('/api/data/projects')
      expect(params.get('relations')).toBe('true')
      expect(params.get('fields').split(',').sort()).toEqual([
        'asset_types',
        'has_avatar',
        'id',
        'name',
        'preview_background_files',
        'project_status_name',
        'status_automations',
        'task_statuses',
        'task_types',
        'updated_at'
      ])
    })

    // Unlike a read, the listing answers a production out of the user's
    // teams with none rather than a refusal.
    describe('getListedProduction', () => {
      let pget

      afterEach(() => {
        pget.mockRestore()
      })

      test('reads the listing filtered on the production', async () => {
        pget = vi.spyOn(client, 'pget').mockResolvedValue([{ id: '1' }])

        const production = await productionApi.getListedProduction('1')

        expect(pget).toHaveBeenCalledWith('/api/data/projects?id=1')
        expect(production).toEqual({ id: '1' })
      })

      test('resolves to nothing when the listing leaves it out', async () => {
        pget = vi.spyOn(client, 'pget').mockResolvedValue([])

        expect(await productionApi.getListedProduction('1')).toBeUndefined()
      })
    })

    describe('updateProduction', () => {
      let pput

      beforeEach(() => {
        pput = vi.spyOn(client, 'pput').mockResolvedValue({ id: '1' })
      })

      afterEach(() => {
        pput.mockRestore()
      })

      test('coerces string boolean fields to real booleans', () => {
        productionApi.updateProduction({
          id: '1',
          is_clients_isolated: 'true',
          is_preview_download_allowed: 'false',
          is_set_preview_automated: true,
          is_publish_default_for_artists: false
        })
        expect(pput).toHaveBeenCalledWith('/api/data/projects/1', {
          is_clients_isolated: true,
          is_preview_download_allowed: false,
          is_set_preview_automated: true,
          is_publish_default_for_artists: false
        })
      })

      test('omits boolean fields the caller did not provide', () => {
        productionApi.updateProduction({
          id: '1',
          start_date: '2026-01-01'
        })
        expect(pput).toHaveBeenCalledWith('/api/data/projects/1', {
          start_date: '2026-01-01'
        })
      })

      // Guards the original bug: an explicitly `undefined` boolean must not be
      // coerced to `false`, otherwise a partial spread with missing flags
      // would silently reset them server-side.
      test('does not coerce explicitly undefined booleans', () => {
        productionApi.updateProduction({
          id: '1',
          is_clients_isolated: true,
          is_preview_download_allowed: undefined,
          is_set_preview_automated: undefined,
          is_publish_default_for_artists: undefined
        })
        const [, payload] = pput.mock.calls[0]
        expect(payload.is_clients_isolated).toBe(true)
        expect(payload.is_preview_download_allowed).toBeUndefined()
        expect(payload.is_set_preview_automated).toBeUndefined()
        expect(payload.is_publish_default_for_artists).toBeUndefined()
      })
    })
  })
})

describe('Productions store, production paths', () => {
  // The paths follow the current production and episode: a state set once by
  // a mutation went stale whenever the episode moved through another road
  // (episode list load, store fallbacks, F5) and sent the back links to the
  // route without episode.
  const pathOf = (name, currentProduction, currentEpisode) =>
    store.getters[name](
      { currentProduction },
      {
        currentProduction,
        isTVShow: currentProduction?.production_type === 'tvshow'
      },
      {},
      { currentEpisode }
    )

  test('point to the open productions without a production', () => {
    expect(pathOf('assetsPath', null, null)).toMatchObject({
      name: 'open-productions'
    })
  })

  test('carry the current episode of a TV show', () => {
    const production = { id: 'production-id', production_type: 'tvshow' }
    expect(pathOf('assetsPath', production, { id: 'episode-id' })).toEqual({
      name: 'episode-assets',
      params: { episode_id: 'episode-id', production_id: 'production-id' },
      query: { search: '' }
    })
    expect(pathOf('shotsPath', production, { id: 'episode-id' })).toEqual({
      name: 'episode-shots',
      params: { episode_id: 'episode-id', production_id: 'production-id' },
      query: { search: '' }
    })
    expect(pathOf('breakdownPath', production, { id: 'episode-id' })).toEqual({
      name: 'episode-breakdown',
      params: { episode_id: 'episode-id', production_id: 'production-id' }
    })
  })

  test('follow the production getter, which can fall back to the first open production', () => {
    const production = { id: 'production-id', production_type: 'tvshow' }
    const path = store.getters.assetsPath(
      { currentProduction: null },
      { isTVShow: true, currentProduction: production },
      {},
      { currentEpisode: { id: 'episode-id' } }
    )
    expect(path).toEqual({
      name: 'episode-assets',
      params: { episode_id: 'episode-id', production_id: 'production-id' },
      query: { search: '' }
    })
  })

  test.each([
    ['assetTypesPath', 'episode-production-asset-types', false],
    ['editsPath', 'episode-edits', true],
    ['sequenceStatsPath', 'episode-sequence-stats', false],
    ['playlistsPath', 'episode-playlists', false]
  ])('%s carries the episode', (name, routeName, hasSearch) => {
    const production = { id: 'production-id', production_type: 'tvshow' }
    const expected = {
      name: routeName,
      params: { episode_id: 'episode-id', production_id: 'production-id' }
    }
    if (hasSearch) expected.query = { search: '' }
    expect(pathOf(name, production, { id: 'episode-id' })).toEqual(expected)
  })

  test('drop the episode on a production without episodes', () => {
    const production = { id: 'production-id', production_type: 'short' }
    expect(pathOf('sequencesPath', production, { id: 'episode-id' })).toEqual({
      name: 'sequences',
      params: { production_id: 'production-id' }
    })
  })

  test('keep the episode list and the team outside the episode context', () => {
    const production = { id: 'production-id', production_type: 'tvshow' }
    expect(pathOf('episodesPath', production, { id: 'episode-id' })).toEqual({
      name: 'episodes',
      params: { production_id: 'production-id' }
    })
    expect(pathOf('teamPath', production, { id: 'episode-id' })).toEqual({
      name: 'team',
      params: { production_id: 'production-id' }
    })
    expect(
      pathOf('episodeStatsPath', production, { id: 'episode-id' })
    ).toEqual({
      name: 'episode-stats',
      params: { production_id: 'production-id' }
    })
  })
})

// The page may be left and opened again while Zou deletes.
describe('Productions store, deletions', () => {
  const alpha = { id: 'alpha', name: 'Alpha' }
  const beta = { id: 'beta', name: 'Beta' }
  let vuexStore

  const statuses = () => vuexStore.getters.productionDeletions
  const listed = () => vuexStore.getters.productions.map(({ id }) => id)

  beforeEach(() => {
    vuexStore = createStore({ modules: { productions: store } })
    vuexStore.commit(RESET_ALL)
    vuexStore.commit(LOAD_PRODUCTIONS_END, [{ ...alpha }, { ...beta }])
  })
  afterEach(() => {
    vuexStore.commit(RESET_ALL)
    vi.restoreAllMocks()
  })

  test.each([
    ['the answer of Zou', () => Promise.resolve()],
    // From another tab, or by a request Kitsu stopped waiting for.
    ['a 404', () => Promise.reject(Object.assign(new Error(), { status: 404 }))]
  ])('removes the production after %s', async (_, answer) => {
    vi.spyOn(productionApi, 'deleteProduction').mockImplementation(answer)
    const deletion = vuexStore.dispatch('deleteProduction', alpha)
    expect(statuses()).toEqual({ alpha: 'running' })
    expect(listed()).toEqual(['alpha', 'beta'])

    await deletion
    expect(statuses()).toEqual({ alpha: 'deleted' })
    expect(listed()).toEqual(['beta'])
  })

  test.each([
    ['failed', { status: 500 }],
    ['refused', { status: 400 }],
    ['refused', { status: 403 }],
    ['unconfirmed', { status: 502 }],
    ['unconfirmed', { isTimeout: true }]
  ])('keeps the production of a deletion %s with %o', async (status, fields) => {
    const failure = Object.assign(new Error('Failure'), fields)
    vi.spyOn(productionApi, 'deleteProduction').mockRejectedValue(failure)

    await expect(vuexStore.dispatch('deleteProduction', alpha)).rejects.toBe(
      failure
    )
    expect(statuses()).toEqual({ alpha: status })
    expect(listed()).toEqual(['alpha', 'beta'])
  })

  test('counts as deleted once Zou tells it, even without an answer', async () => {
    let cut
    vi.spyOn(productionApi, 'deleteProduction').mockImplementation(
      () => new Promise((resolve, reject) => (cut = reject))
    )
    const deletion = vuexStore.dispatch('deleteProduction', alpha)
    vuexStore.commit(SET_PRODUCTION_DELETION, {
      productionId: 'alpha',
      status: 'deleted'
    })

    cut(new Error('Request has been terminated'))
    await deletion
    expect(statuses()).toEqual({ alpha: 'deleted' })
    expect(listed()).toEqual(['beta'])
  })

  test('starts over with another session', async () => {
    vi.spyOn(productionApi, 'deleteProduction').mockResolvedValue()
    await vuexStore.dispatch('deleteProduction', alpha)
    vuexStore.commit(RESET_ALL)
    expect(statuses()).toEqual({})
  })
})

describe('Productions store, production backgrounds', () => {
  const background = (id, name) => ({ id, name, extension: 'hdr' })

  let vuexStore
  let scope

  const loadBackgrounds = () =>
    vuexStore.commit(LOAD_BACKGROUNDS_END, [
      background('background-2', 'Studio'),
      background('background-1', 'Forest'),
      background('background-3', 'Attic')
    ])

  beforeEach(() => {
    vuexStore = createStore({
      modules: {
        productions: {
          state: {
            currentProduction: null,
            openProductions: [],
            productionMap: new Map()
          },
          getters: store.getters,
          mutations: store.mutations
        },
        backgrounds: {
          state: { backgrounds: [] },
          getters: backgroundStore.getters,
          mutations: backgroundStore.mutations
        }
      }
    })
    backgroundStore.cache.backgroundMap.clear()
    vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
      {
        id: 'production-1',
        name: 'Caminandes',
        preview_background_files: ['background-2', 'unknown', 'background-1']
      }
    ])
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
  })

  test('list the backgrounds of a production by name', () => {
    loadBackgrounds()
    const names = list => list.map(({ name }) => name)
    expect(names(vuexStore.getters.productionBackgrounds)).toEqual([
      'Forest',
      'Studio'
    ])
    expect(
      names(vuexStore.getters.getProductionBackgrounds('production-1'))
    ).toEqual(['Forest', 'Studio'])
    expect(vuexStore.getters.getProductionBackgrounds('production-2')).toEqual(
      []
    )
  })

  // The top bar can open another production before Zou answers.
  test.each([
    [
      'addBackgroundToProduction',
      'background-3',
      { preview_background_files: ['background-1', 'background-3'] }
    ],
    [
      'removeBackgroundFromProduction',
      'background-1',
      { preview_background_files: [] }
    ],
    [
      'setDefaultBackgroundToProduction',
      'background-1',
      { default_preview_background_file_id: 'background-1' }
    ]
  ])('%s updates the production it was asked in', async (name, id, expected) => {
    const build = productionId => ({
      id: productionId,
      default_preview_background_file_id: null,
      preview_background_files: ['background-1']
    })
    const production = build('production-1')
    const nextProduction = build('production-2')
    const state = { currentProduction: production }
    productionApi[name] = vi.fn(async () => {
      state.currentProduction = nextProduction
    })

    await store.actions[name](
      {
        commit: (type, payload) => store.mutations[type](state, payload),
        state
      },
      id
    )

    expect(productionApi[name]).toHaveBeenCalledExactlyOnceWith(
      'production-1',
      id
    )
    expect(production).toMatchObject(expected)
    expect(nextProduction).toEqual(build('production-2'))
  })

  test('follow a load of the background list', () => {
    scope.run(() => {
      const names = computed(() =>
        vuexStore.getters.productionBackgrounds.map(({ name }) => name)
      )
      expect(names.value).toEqual([])

      loadBackgrounds()

      expect(names.value).toEqual(['Forest', 'Studio'])
    })
  })
})

describe('Productions store, closed production', () => {
  // A closed production loaded for a link must not show among the open ones.
  test('adds a closed production to the map only', () => {
    const state = {
      productions: [],
      openProductions: [],
      productionMap: new Map(),
      productionStatusMap: new Map([
        ['status-closed', { id: 'status-closed', name: 'Closed' }]
      ])
    }

    store.mutations.ADD_PRODUCTION(state, {
      id: 'production-closed',
      name: 'Archive',
      project_status_id: 'status-closed'
    })

    expect(state.productionMap.has('production-closed')).toBe(true)
    expect(state.openProductions).toEqual([])
  })

  // Listed by the productions page of a Zou older than 1.1.3, without its
  // relations and with the Project descriptors only, a closed production is
  // reloaded in full before it becomes the current one. An edit must reach
  // that copy, and must not narrow it down to the listed one.
  test('keeps the current production whole and up to date after an edit', () => {
    const projectDescriptor = {
      id: 'descriptor-project',
      entity_type: 'Project'
    }
    const listed = {
      id: 'production-closed',
      name: 'Archive',
      project_status_id: 'status-closed',
      descriptors: [projectDescriptor]
    }
    const current = {
      ...listed,
      task_types: ['task-type-id'],
      descriptors: [
        projectDescriptor,
        { id: 'descriptor-asset', entity_type: 'Asset' }
      ]
    }
    const state = {
      currentProduction: current,
      productions: [listed],
      openProductions: [],
      productionMap: new Map([[current.id, current]]),
      productionStatusMap: new Map([
        ['status-closed', { id: 'status-closed', name: 'Closed' }]
      ])
    }

    store.mutations.UPDATE_PRODUCTION(state, {
      id: 'production-closed',
      name: 'Archive',
      project_status_id: 'status-closed',
      description: 'New brief'
    })

    expect(state.currentProduction).toBe(
      state.productionMap.get('production-closed')
    )
    expect(state.currentProduction.description).toBe('New brief')
    expect(state.currentProduction.task_types).toEqual(['task-type-id'])
    expect(state.currentProduction.descriptors).toHaveLength(2)
    expect(listed.description).toBe('New brief')
  })
})

describe('Productions store, production status', () => {
  const makeState = ({ open = [], others = [] } = {}) => ({
    productions: [],
    openProductions: [...open],
    productionMap: new Map([...open, ...others].map(p => [p.id, p])),
    productionStatusMap: new Map(
      [
        { id: 'status-open', name: 'Open' },
        { id: 'status-active', name: 'Active' },
        { id: 'status-closed', name: 'Closed' }
      ].map(status => [status.id, status])
    )
  })

  // The context loads the statuses once: one created later through the API
  // is missing from the map. A read of the production serves its name.
  test('adds a production with a status created after the context', () => {
    const state = makeState()

    store.mutations.ADD_PRODUCTION(state, {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-new',
      project_status_name: 'Bidding'
    })

    expect(state.productionMap.get('production-1').project_status_name).toBe(
      'Bidding'
    )
    expect(state.openProductions).toEqual([])
  })

  test('updates a production to a status created after the context', () => {
    const production = {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-open',
      project_status_name: 'Open'
    }
    const state = makeState({ open: [production] })

    store.mutations.UPDATE_PRODUCTION(state, {
      id: 'production-1',
      project_status_id: 'status-new',
      project_status_name: 'Bidding'
    })

    expect(production.project_status_name).toBe('Bidding')
    expect(state.openProductions).toEqual([])
  })

  // An edit answers with the status id only.
  test('keeps through an edit the status name a read served', () => {
    const production = {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-new',
      project_status_name: 'Bidding'
    }
    const state = makeState({ others: [production] })

    store.mutations.UPDATE_PRODUCTION(state, {
      id: 'production-1',
      name: 'Forest 2',
      project_status_id: 'status-new'
    })

    expect(production.name).toBe('Forest 2')
    expect(production.project_status_name).toBe('Bidding')
  })

  test('forgets the status name when an edit moves to an unknown status', () => {
    const production = {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-open',
      project_status_name: 'Open'
    }
    const state = makeState({ open: [production] })

    store.mutations.UPDATE_PRODUCTION(state, {
      id: 'production-1',
      project_status_id: 'status-new'
    })

    expect(production.project_status_name).toBeUndefined()
    expect(state.openProductions).toEqual([])
  })

  // The user context lists the Open productions only, though some Zou
  // routes also count Active and open: a reload would drop the others.
  test('adds an Active production to the map only', () => {
    const state = makeState()

    store.mutations.ADD_PRODUCTION(state, {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-active'
    })

    expect(state.productionMap.has('production-1')).toBe(true)
    expect(state.openProductions).toEqual([])
  })

  test('removes a production switched to Active from the open ones', () => {
    const production = {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-open'
    }
    const state = makeState({ open: [production] })

    store.mutations.UPDATE_PRODUCTION(state, {
      id: 'production-1',
      project_status_id: 'status-active'
    })

    expect(state.openProductions).toEqual([])
  })

  // Only the productions page, the timesheets and the logs load the
  // all-productions listing.
  test('removes a production closed live from the open ones', () => {
    const production = {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-open'
    }
    const state = makeState({ open: [production] })

    store.mutations.UPDATE_PRODUCTION(state, {
      id: 'production-1',
      project_status_id: 'status-closed'
    })

    expect(state.openProductions).toEqual([])
  })

  test('adds a production reopened live to the open ones', () => {
    const production = {
      id: 'production-1',
      name: 'Forest',
      project_status_id: 'status-closed'
    }
    const state = makeState({ others: [production] })

    store.mutations.UPDATE_PRODUCTION(state, {
      id: 'production-1',
      project_status_id: 'status-open'
    })

    expect(state.openProductions).toHaveLength(1)
    expect(state.openProductions[0]).toBe(production)
  })
})

// Zou announces the update of a production to every user: one missing from
// the store joins it once the user enters its team, or once it reopens.
describe('Productions store, production opened to the user', () => {
  const state = {
    productionStatusMap: new Map([
      ['status-open', { id: 'status-open', name: 'Open' }],
      ['status-closed', { id: 'status-closed', name: 'Closed' }]
    ])
  }
  let getListedProduction

  beforeEach(() => {
    getListedProduction = vi.spyOn(productionApi, 'getListedProduction')
  })

  afterEach(() => {
    getListedProduction.mockRestore()
  })

  test('loads a production the user lists', async () => {
    getListedProduction.mockResolvedValue({
      id: 'production-1',
      project_status_id: 'status-open'
    })
    const dispatch = vi.fn()

    await store.actions.loadProductionIfOpen({ dispatch, state }, 'production-1')

    expect(getListedProduction).toHaveBeenCalledWith('production-1')
    expect(dispatch).toHaveBeenCalledWith('loadProduction', 'production-1')
  })

  test('leaves out a production the user does not list', async () => {
    getListedProduction.mockResolvedValue(undefined)
    const dispatch = vi.fn()

    await store.actions.loadProductionIfOpen({ dispatch, state }, 'production-1')

    expect(dispatch).not.toHaveBeenCalled()
  })

  // Admins list every production, the closed ones too.
  test('leaves out a closed production', async () => {
    getListedProduction.mockResolvedValue({
      id: 'production-1',
      project_status_id: 'status-closed'
    })
    const dispatch = vi.fn()

    await store.actions.loadProductionIfOpen({ dispatch, state }, 'production-1')

    expect(dispatch).not.toHaveBeenCalled()
  })

  test('fails with the load of the production', async () => {
    getListedProduction.mockResolvedValue({
      id: 'production-1',
      project_status_id: 'status-open'
    })
    const failure = new Error('Request has been terminated')
    const dispatch = () => Promise.reject(failure)

    await expect(
      store.actions.loadProductionIfOpen({ dispatch, state }, 'production-1')
    ).rejects.toBe(failure)
  })
})

// Zou announces a new production to every user, and refuses its read to
// those out of its team, whatever its status.
describe('Productions store, new production shared with the user', () => {
  const admin = { isCurrentUserAdmin: true }
  const nonAdmin = { isCurrentUserAdmin: false }
  let getProductions

  beforeEach(() => {
    getProductions = vi.spyOn(productionApi, 'getProductions')
  })

  afterEach(() => {
    getProductions.mockRestore()
  })

  test('loads it for an admin, who reads every production', async () => {
    const dispatch = vi.fn()

    await store.actions.loadProductionIfShared(
      { dispatch, rootGetters: admin },
      'production-1'
    )

    expect(getProductions).not.toHaveBeenCalled()
    expect(dispatch).toHaveBeenCalledWith('loadProduction', 'production-1')
  })

  // Unlike the listing filtered on it, the productions of the user's teams
  // hold the closed ones too.
  test('loads it for a member of its team, even closed', async () => {
    getProductions.mockResolvedValue([
      { id: 'production-2', project_status_id: 'status-open' },
      { id: 'production-1', project_status_id: 'status-closed' }
    ])
    const dispatch = vi.fn()

    await store.actions.loadProductionIfShared(
      { dispatch, rootGetters: nonAdmin },
      'production-1'
    )

    expect(dispatch).toHaveBeenCalledWith('loadProduction', 'production-1')
  })

  test('leaves it out for a user out of its team', async () => {
    getProductions.mockResolvedValue([
      { id: 'production-2', project_status_id: 'status-open' }
    ])
    const dispatch = vi.fn()

    await store.actions.loadProductionIfShared(
      { dispatch, rootGetters: nonAdmin },
      'production-1'
    )

    expect(getProductions).toHaveBeenCalledTimes(1)
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('fails with the listing of the productions', async () => {
    const failure = new Error('Request has been terminated')
    getProductions.mockRejectedValue(failure)
    const dispatch = vi.fn()

    await expect(
      store.actions.loadProductionIfShared(
        { dispatch, rootGetters: nonAdmin },
        'production-1'
      )
    ).rejects.toBe(failure)
    expect(dispatch).not.toHaveBeenCalled()
  })

  test('fails with the load of the production', async () => {
    const failure = new Error('Request has been terminated')
    const dispatch = () => Promise.reject(failure)

    await expect(
      store.actions.loadProductionIfShared(
        { dispatch, rootGetters: admin },
        'production-1'
      )
    ).rejects.toBe(failure)
  })
})

describe('Productions store, asset type workflow', () => {
  let vuexStore
  let scope
  // A production per test: a save a failed test leaves running holds the
  // next saves of its production.
  let productionNumber = 0
  let productionId

  // The production as Zou sends it, with the given workflows.
  const zouProduction = workflows => ({
    id: productionId,
    project_status_id: 'status-open',
    asset_type_workflows: workflows
  })

  const getWorkflow = () => vuexStore.getters.getAssetTypeWorkflow('character')

  const setWorkflow = taskTypeIds =>
    vuexStore.dispatch('setAssetTypeWorkflow', {
      assetTypeId: 'character',
      taskTypeIds
    })

  beforeEach(() => {
    assetTypeStore.cache.assetTypeMap.set('character', {
      id: 'character',
      task_types: ['modeling']
    })
    productionId = `production-${++productionNumber}`
    const production = {
      ...zouProduction({}),
      project_status_name: 'Open'
    }
    vuexStore = createStore({
      modules: {
        productions: {
          state: {
            currentProduction: production,
            openProductions: [production],
            productionMap: new Map([[production.id, production]]),
            productions: [production],
            productionStatusMap: new Map([
              ['status-open', { id: 'status-open', name: 'Open' }]
            ])
          },
          getters: store.getters,
          mutations: store.mutations,
          actions: store.actions
        }
      }
    })
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    assetTypeStore.cache.assetTypeMap.delete('character')
    vi.restoreAllMocks()
  })

  test('a production workflow replaces the studio one until it is reset', async () => {
    const workflow = scope.run(() =>
      computed(() => vuexStore.getters.getAssetTypeWorkflow('character'))
    )
    expect(workflow.value).toEqual(['modeling'])

    const api = vi
      .spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockResolvedValue({})
    await vuexStore.dispatch('setAssetTypeWorkflow', {
      assetTypeId: 'character',
      taskTypeIds: ['rigging']
    })
    expect(api).toHaveBeenCalledWith(productionId, 'character', ['rigging'])
    expect(workflow.value).toEqual(['rigging'])

    await vuexStore.dispatch('setAssetTypeWorkflow', {
      assetTypeId: 'character',
      taskTypeIds: []
    })
    expect(workflow.value).toEqual(['modeling'])
  })

  // Fast picks: each one shows at once and builds on the previous one, and
  // Zou gets them one after the other, ending with the last one. Crossing
  // saves made Zou answer 500.
  test('saves the picks one after the other, the last one winning', async () => {
    let saveFirst
    const api = vi
      .spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockImplementationOnce(
        () => new Promise(resolve => (saveFirst = resolve))
      )
      .mockResolvedValue({})
    const workflow = scope.run(() => computed(getWorkflow))

    const saves = [setWorkflow(['modeling', 'rigging'])]
    expect(workflow.value).toEqual(['modeling', 'rigging'])
    saves.push(setWorkflow(['modeling', 'rigging', 'shading']))
    saves.push(setWorkflow(['rigging', 'shading']))
    expect(workflow.value).toEqual(['rigging', 'shading'])

    saveFirst({})
    await Promise.all(saves)
    expect(api.mock.calls).toEqual([
      [productionId, 'character', ['modeling', 'rigging']],
      [productionId, 'character', ['rigging', 'shading']]
    ])
  })

  // Each save makes Zou announce a production update, which reloads it.
  test('a production read during a save keeps the pick', async () => {
    let save
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockImplementation(
      () => new Promise(resolve => (save = resolve))
    )
    const getProduction = vi
      .spyOn(productionApi, 'getProduction')
      .mockResolvedValue(zouProduction({}))

    const saving = setWorkflow(['rigging'])
    await vuexStore.dispatch('loadProduction', productionId)
    expect(getWorkflow()).toEqual(['rigging'])

    save({})
    await saving
    getProduction.mockResolvedValue(zouProduction({ character: ['shading'] }))
    await vuexStore.dispatch('loadProduction', productionId)
    expect(getWorkflow()).toEqual(['shading'])
  })

  test('a production read sent before the end of a save keeps the pick', async () => {
    let save
    let answer
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockImplementation(
      () => new Promise(resolve => (save = resolve))
    )
    vi.spyOn(productionApi, 'getProduction').mockImplementation(
      () => new Promise(resolve => (answer = resolve))
    )

    const saving = setWorkflow(['rigging'])
    const reading = vuexStore.dispatch('loadProduction', productionId)
    save({})
    await saving
    answer(zouProduction({}))
    await reading
    expect(getWorkflow()).toEqual(['rigging'])
  })

  test('a refused pick gives way to the workflow of Zou', async () => {
    const failure = new Error('refused')
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockRejectedValue(failure)
    const getProduction = vi
      .spyOn(productionApi, 'getProduction')
      .mockResolvedValue(zouProduction({ character: ['shading'] }))

    await expect(setWorkflow(['rigging'])).rejects.toBe(failure)
    expect(getProduction).toHaveBeenCalledWith(productionId)
    expect(getWorkflow()).toEqual(['shading'])

    getProduction.mockResolvedValue(zouProduction({}))
    await vuexStore.dispatch('loadProduction', productionId)
    expect(getWorkflow()).toEqual(['modeling'])
  })

  // The read of an earlier save answers after the read of the last one.
  test('a late read from before the last save keeps the pick', async () => {
    let saveFirst
    vi.spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockImplementationOnce(
        () => new Promise(resolve => (saveFirst = resolve))
      )
      .mockResolvedValue({})
    const answers = []
    vi.spyOn(productionApi, 'getProduction').mockImplementation(
      () => new Promise(resolve => answers.push(resolve))
    )

    const picks = [
      setWorkflow(['rigging']),
      setWorkflow(['rigging', 'shading'])
    ]
    const earlyRead = vuexStore.dispatch('loadProduction', productionId)
    saveFirst({})
    await Promise.all(picks)
    const lastRead = vuexStore.dispatch('loadProduction', productionId)
    answers[1](zouProduction({ character: ['rigging', 'shading'] }))
    await lastRead
    answers[0](zouProduction({ character: ['rigging'] }))
    await earlyRead
    expect(getWorkflow()).toEqual(['rigging', 'shading'])
  })

  // A failed request is reported by the API client.
  const requestFailure = () => {
    const failure = new Error('offline')
    markRequestFailure(failure)
    return failure
  }

  test('a refused pick shows the workflow before it when the production cannot be read', async () => {
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockRejectedValue(
      requestFailure()
    )
    vi.spyOn(productionApi, 'getProduction').mockRejectedValue(
      requestFailure()
    )

    await expect(setWorkflow(['rigging'])).rejects.toThrow('offline')
    expect(getWorkflow()).toEqual(['modeling'])
  })

  test('a refused pick shows the last saved one when the production cannot be read', async () => {
    let saveFirst
    vi.spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockImplementationOnce(
        () => new Promise(resolve => (saveFirst = resolve))
      )
      .mockRejectedValueOnce(requestFailure())
    vi.spyOn(productionApi, 'getProduction').mockRejectedValue(
      requestFailure()
    )

    const saves = [
      setWorkflow(['modeling', 'rigging']),
      setWorkflow(['rigging'])
    ]
    saveFirst({})
    await Promise.allSettled(saves)
    expect(getWorkflow()).toEqual(['modeling', 'rigging'])
  })

  // A read sent before a saved pick answers after the refusal of the next.
  test('a refused pick keeps the saved one against an older read', async () => {
    vi.spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new Error('refused'))
    let answerOlder
    vi.spyOn(productionApi, 'getProduction')
      .mockImplementationOnce(
        () => new Promise(resolve => (answerOlder = resolve))
      )
      .mockResolvedValue(zouProduction({ character: ['rigging'] }))

    const olderRead = vuexStore.dispatch('loadProduction', productionId)
    await setWorkflow(['rigging'])
    await expect(setWorkflow(['rigging', 'shading'])).rejects.toThrow(
      'refused'
    )
    answerOlder(zouProduction({}))
    await olderRead
    expect(getWorkflow()).toEqual(['rigging'])
  })

  test('a series whose last pick is saved ends on it, though an earlier one failed', async () => {
    const failure = new Error('refused')
    let refuseFirst
    vi.spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockImplementationOnce(
        () => new Promise((resolve, reject) => (refuseFirst = reject))
      )
      .mockResolvedValue({})
    let answerOlder
    vi.spyOn(productionApi, 'getProduction')
      .mockImplementationOnce(
        () => new Promise(resolve => (answerOlder = resolve))
      )
      .mockResolvedValue(zouProduction({ character: ['shading'] }))

    const olderRead = vuexStore.dispatch('loadProduction', productionId)
    const picks = [setWorkflow(['rigging']), setWorkflow(['shading'])]
    refuseFirst(failure)
    const results = await Promise.allSettled(picks)
    expect(results.map(({ reason }) => reason)).toEqual([failure, failure])
    expect(getWorkflow()).toEqual(['shading'])
    answerOlder(zouProduction({}))
    await olderRead
    expect(getWorkflow()).toEqual(['shading'])
  })

  // Another user changed the workflow between two refused series.
  test('a second refused series falls back on the workflow read since the first', async () => {
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockRejectedValue(
      requestFailure()
    )
    const getProduction = vi
      .spyOn(productionApi, 'getProduction')
      .mockResolvedValue(zouProduction({}))

    await expect(setWorkflow(['rigging'])).rejects.toThrow('offline')
    getProduction.mockResolvedValue(zouProduction({ character: ['shading'] }))
    await vuexStore.dispatch('loadProduction', productionId)
    getProduction.mockRejectedValue(requestFailure())
    await expect(setWorkflow(['shading', 'rigging'])).rejects.toThrow(
      'offline'
    )
    expect(getWorkflow()).toEqual(['shading'])
  })

  test('picks on two asset types are saved side by side', async () => {
    const saves = []
    const api = vi
      .spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockImplementation(() => new Promise(resolve => saves.push(resolve)))

    vi.spyOn(productionApi, 'getProduction').mockResolvedValue(
      zouProduction({})
    )

    const picks = [
      setWorkflow(['rigging']),
      vuexStore.dispatch('setAssetTypeWorkflow', {
        assetTypeId: 'prop',
        taskTypeIds: ['shading']
      })
    ]
    expect(api.mock.calls).toEqual([
      [productionId, 'character', ['rigging']],
      [productionId, 'prop', ['shading']]
    ])
    await vuexStore.dispatch('loadProduction', productionId)
    expect(getWorkflow()).toEqual(['rigging'])
    expect(vuexStore.getters.getAssetTypeWorkflow('prop')).toEqual(['shading'])
    saves.forEach(save => save({}))
    await Promise.all(picks)
  })

  test('a return to the studio workflow is kept during its save', async () => {
    let save
    vi.spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockResolvedValueOnce({})
      .mockImplementationOnce(() => new Promise(resolve => (save = resolve)))
    vi.spyOn(productionApi, 'getProduction').mockResolvedValue(
      zouProduction({ character: ['rigging'] })
    )

    await setWorkflow(['rigging'])
    const restoring = setWorkflow([])
    await vuexStore.dispatch('loadProduction', productionId)
    expect(getWorkflow()).toEqual(['modeling'])
    save({})
    await restoring
  })

  test('a pick stays on its production', async () => {
    let save
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockImplementation(
      () => new Promise(resolve => (save = resolve))
    )
    const otherId = `${productionId}-other`
    vi.spyOn(productionApi, 'getProduction').mockImplementation(id =>
      Promise.resolve({ ...zouProduction({}), id })
    )
    const other = { ...zouProduction({}), id: otherId }
    vuexStore.state.productions.productionMap.set(otherId, other)
    vuexStore.state.productions.productions.push(other)

    const saving = setWorkflow(['rigging'])
    vuexStore.commit(SET_CURRENT_PRODUCTION, otherId)
    await vuexStore.dispatch('loadProduction', otherId)
    await vuexStore.dispatch('loadProduction', productionId)
    expect(getWorkflow()).toEqual(['modeling'])
    vuexStore.commit(SET_CURRENT_PRODUCTION, productionId)
    expect(getWorkflow()).toEqual(['rigging'])

    save({})
    await saving
  })

  test('a pick refused after a production switch leaves the other one', async () => {
    let refuse
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockImplementation(
      () => new Promise((resolve, reject) => (refuse = reject))
    )
    const otherId = `${productionId}-other`
    vi.spyOn(productionApi, 'getProduction').mockRejectedValue(
      requestFailure()
    )
    const other = {
      ...zouProduction({ character: ['shading'] }),
      id: otherId
    }
    vuexStore.state.productions.productionMap.set(otherId, other)
    vuexStore.state.productions.productions.push(other)

    const saving = setWorkflow(['rigging'])
    vuexStore.commit(SET_CURRENT_PRODUCTION, otherId)
    refuse(new Error('refused'))
    await expect(saving).rejects.toThrow('refused')
    expect(getWorkflow()).toEqual(['shading'])
    vuexStore.commit(SET_CURRENT_PRODUCTION, productionId)
    expect(getWorkflow()).toEqual(['modeling'])
  })

  // Another user changed the workflow between two series of picks.
  test('a refused pick falls back on the workflow read since the last save', async () => {
    const api = vi
      .spyOn(productionApi, 'setAssetTypeWorkflow')
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(requestFailure())
    const getProduction = vi
      .spyOn(productionApi, 'getProduction')
      .mockResolvedValue(zouProduction({ character: ['shading'] }))

    await setWorkflow(['rigging'])
    await vuexStore.dispatch('loadProduction', productionId)
    getProduction.mockRejectedValue(requestFailure())
    await expect(setWorkflow(['shading', 'rigging'])).rejects.toThrow(
      'offline'
    )
    expect(api).toHaveBeenCalledTimes(2)
    expect(getWorkflow()).toEqual(['shading'])
  })

  test('refused picks read the production once', async () => {
    const failure = new Error('refused')
    vi.spyOn(productionApi, 'setAssetTypeWorkflow').mockRejectedValue(failure)
    const getProduction = vi
      .spyOn(productionApi, 'getProduction')
      .mockResolvedValue(zouProduction({}))

    const results = await Promise.allSettled([
      setWorkflow(['rigging']),
      setWorkflow(['rigging', 'shading'])
    ])
    expect(results.map(({ reason }) => reason)).toEqual([failure, failure])
    expect(getProduction).toHaveBeenCalledTimes(1)
  })

  test('an asset type with no workflow accepts everything', () => {
    expect(vuexStore.getters.getAssetTypeWorkflow('unknown')).toEqual([])
    expect(vuexStore.getters.isInAssetTypeWorkflow('unknown', 'any')).toBe(true)
  })

  test('a workflow accepts its task types only', () => {
    const { isInAssetTypeWorkflow } = vuexStore.getters
    expect(isInAssetTypeWorkflow('character', 'modeling')).toBe(true)
    expect(isInAssetTypeWorkflow('character', 'rigging')).toBe(false)
  })
})

// A production page whose production cannot be loaded sends the user to the
// home page, which tells why.
describe('Productions store, production access error', () => {
  let vuexStore

  beforeEach(() => {
    vuexStore = createStore({
      modules: {
        productions: {
          state: { productionAccessError: null },
          getters: store.getters,
          mutations: store.mutations,
          actions: store.actions
        }
      }
    })
  })

  test('keeps the reason until the home page clears it', async () => {
    const accessError = {
      reason: 'failed',
      path: '/productions/production-1/playlists'
    }
    await vuexStore.dispatch('setProductionAccessError', accessError)
    expect(vuexStore.getters.productionAccessError).toEqual(accessError)

    await vuexStore.dispatch('setProductionAccessError', null)
    expect(vuexStore.getters.productionAccessError).toBeNull()
  })
})

// Zou sends the column events of every production. A production off screen
// reads its columns again once it is on screen, rather than a column per
// event: a change made on the Productions page sends one per production.
describe('Productions store, columns changed elsewhere', () => {
  const column = (id, name, fieldName = name.toLowerCase()) => ({
    id,
    name,
    field_name: fieldName,
    entity_type: 'Shot',
    data_type: 'string',
    choices: [],
    for_client: false,
    departments: []
  })
  const projectColumn = (id, name, fieldName) => ({
    ...column(id, name, fieldName),
    entity_type: 'Project'
  })
  // As the list stores: the values move with a rename and go with a
  // deletion, and a production switch empties the lists.
  let shots
  const listMutations = {
    [ADD_METADATA_DESCRIPTOR_END]: vi.fn(),
    [UPDATE_METADATA_DESCRIPTOR_END]: vi.fn(
      (state, { descriptor, previousDescriptorFieldName }) => {
        if (
          descriptor.entity_type === 'Shot' &&
          previousDescriptorFieldName &&
          previousDescriptorFieldName !== descriptor.field_name
        ) {
          renameMetadataField(shots, descriptor, previousDescriptorFieldName)
        }
      }
    ),
    [DELETE_METADATA_DESCRIPTOR_END]: vi.fn((state, { descriptor }) => {
      if (descriptor?.entity_type === 'Shot') {
        removeMetadataField(shots, descriptor)
      }
    }),
    [CLEAR_ASSETS]: vi.fn(),
    [CLEAR_SHOTS]: vi.fn(() => {
      shots = []
    }),
    [CLEAR_EDITS]: vi.fn()
  }
  const deferred = () => {
    let settle
    let fail
    const promise = new Promise((resolve, reject) => {
      settle = resolve
      fail = reject
    })
    return { promise, resolve: settle, reject: fail }
  }
  let vuexStore

  const productionOf = id => vuexStore.state.productions.productionMap.get(id)
  const descriptorsOf = id => productionOf(id).descriptors
  const idsOf = id => descriptorsOf(id).map(descriptor => descriptor.id)
  const showProduction = id => vuexStore.commit(SET_CURRENT_PRODUCTION, id)

  beforeEach(() => {
    Object.values(listMutations).forEach(mutation => mutation.mockClear())
    shots = []
    vuexStore = createStore({
      modules: {
        productions: {
          state: {
            currentProduction: null,
            productions: [],
            openProductions: [],
            productionMap: new Map(),
            productionStatusMap: new Map()
          },
          getters: store.getters,
          mutations: store.mutations,
          actions: store.actions
        },
        lists: { mutations: listMutations }
      }
    })
    vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
      {
        id: 'alpha',
        name: 'Alpha',
        descriptors: [
          column('notes', 'Notes'),
          column('camera', 'Camera'),
          column('mood', 'Mood')
        ]
      },
      { id: 'beta', name: 'Beta', descriptors: [column('light', 'Light')] }
    ])
    showProduction('alpha')
  })

  afterEach(async () => {
    // The productions left stale stay so in the module: read them now.
    vi.restoreAllMocks()
    vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([])
    await Promise.all(
      ['alpha', 'beta'].map(id =>
        vuexStore.dispatch('loadStaleMetadataDescriptors', id)
      )
    )
    vi.restoreAllMocks()
  })

  test('shows the column created meanwhile once the production is on screen', async () => {
    const camera = { ...column('beta-camera', 'Camera'), project_id: 'beta' }
    const getMetadataDescriptor = vi
      .spyOn(productionApi, 'getMetadataDescriptor')
      .mockResolvedValue(camera)
    const getMetadataDescriptors = vi
      .spyOn(productionApi, 'getMetadataDescriptors')
      .mockResolvedValue([
        { ...column('light', 'Light'), project_id: 'beta' },
        camera
      ])

    await vuexStore.dispatch('refreshMetadataDescriptor', {
      productionId: 'beta',
      descriptorId: 'beta-camera'
    })
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'alpha')
    expect(getMetadataDescriptor).not.toHaveBeenCalled()
    expect(getMetadataDescriptors).not.toHaveBeenCalled()

    showProduction('beta')
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

    expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
    expect(getMetadataDescriptors).toHaveBeenCalledWith('beta')
    expect(idsOf('beta')).toEqual(['light', 'beta-camera'])
    expect(vuexStore.getters.currentProduction.descriptors).toContainEqual(
      camera
    )
  })

  // Two renames in a row: the read of the first gives way to the second,
  // whose read fails. The column modal or a way back reads them all.
  test('reads the columns again once the read of a changed column fails', async () => {
    const failure = Object.assign(new Error('HTTP 502'), { status: 502 })
    const firstRead = deferred()
    vi.spyOn(productionApi, 'getMetadataDescriptor')
      .mockReturnValueOnce(firstRead.promise)
      .mockRejectedValueOnce(failure)
    const getMetadataDescriptors = vi
      .spyOn(productionApi, 'getMetadataDescriptors')
      .mockResolvedValue([
        column('notes', 'Total'),
        column('camera', 'Camera'),
        column('mood', 'Mood')
      ])
    const refresh = () =>
      vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'notes'
      })

    const firstRefresh = refresh()
    await expect(refresh()).rejects.toBe(failure)
    firstRead.resolve(column('notes', 'Cost'))
    await firstRefresh
    expect(descriptorsOf('alpha')[0].field_name).toBe('notes')

    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'alpha')

    expect(getMetadataDescriptors).toHaveBeenCalledWith('alpha')
    expect(descriptorsOf('alpha')[0].field_name).toBe('total')
  })

  // The lists of a production load again once it is on screen: their
  // values already follow the columns of Zou.
  test('leaves the values of the lists to their next load', async () => {
    vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
      {
        id: 'beta',
        name: 'Beta',
        descriptors: [column('light', 'Light'), column('mood', 'Mood')]
      }
    ])
    // the two columns swapped their names while Beta was off screen
    const shot = { project_id: 'beta', data: { light: 'calm', mood: 'warm' } }
    shots.push(shot)
    vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
      column('light', 'Mood'),
      column('mood', 'Light')
    ])
    await vuexStore.dispatch('refreshMetadataDescriptor', {
      productionId: 'beta',
      descriptorId: 'light'
    })

    showProduction('beta')
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

    expect(descriptorsOf('beta').map(d => d.field_name)).toEqual([
      'mood',
      'light'
    ])
    expect(shot.data).toEqual({ light: 'calm', mood: 'warm' })
  })

  test('keeps the values of a column named as a deleted one', async () => {
    // Light deleted and created again while Beta was off screen
    const shot = { project_id: 'beta', data: { light: 'warm' } }
    shots.push(shot)
    vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
      column('light-2', 'Light')
    ])
    await vuexStore.dispatch('refreshMetadataDescriptor', {
      productionId: 'beta',
      descriptorId: 'light-2'
    })

    showProduction('beta')
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

    expect(idsOf('beta')).toEqual(['light-2'])
    expect(shot.data).toEqual({ light: 'warm' })
  })

  // A column of another entity type may hold the same field name.
  test('renames no column whose field name stays', async () => {
    const assetLight = {
      ...column('asset-light', 'Light'),
      entity_type: 'Asset'
    }
    vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
      {
        id: 'beta',
        name: 'Beta',
        descriptors: [column('light', 'Light'), assetLight]
      }
    ])
    vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
      { ...column('light', 'Light'), position: 2 },
      { ...assetLight, position: 1 }
    ])
    await vuexStore.dispatch('refreshMetadataDescriptor', {
      productionId: 'beta',
      descriptorId: 'light'
    })

    showProduction('beta')
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

    expect(
      listMutations[UPDATE_METADATA_DESCRIPTOR_END].mock.calls.map(
        ([, { descriptor }]) => [descriptor.id, descriptor.field_name]
      )
    ).toEqual([
      ['light', 'light'],
      ['asset-light', 'light']
    ])
  })

  // Zou moves the values of a Project column in the data of the production,
  // which the store holds as it read it.
  test('moves the values of swapped Project columns in the production', async () => {
    const budget = { ...column('budget', 'Budget'), entity_type: 'Project' }
    const cost = { ...column('cost', 'Cost'), entity_type: 'Project' }
    vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
      {
        id: 'beta',
        name: 'Beta',
        descriptors: [budget, cost],
        data: { budget: 10, cost: 20 }
      }
    ])
    vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
      { ...budget, name: 'Cost', field_name: 'cost' },
      { ...cost, name: 'Budget', field_name: 'budget' }
    ])
    await vuexStore.dispatch('refreshMetadataDescriptor', {
      productionId: 'beta',
      descriptorId: 'budget'
    })

    showProduction('beta')
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

    expect(productionOf('beta').data).toEqual({ cost: 10, budget: 20 })
  })

  test('keeps a production stale until a read of its columns succeeds', async () => {
    const error = new Error('Bad Gateway')
    const getMetadataDescriptors = vi
      .spyOn(productionApi, 'getMetadataDescriptors')
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce([
        column('light', 'Light'),
        column('beta-lens', 'Lens')
      ])
    await vuexStore.dispatch('refreshMetadataDescriptor', {
      productionId: 'beta',
      descriptorId: 'beta-lens'
    })
    showProduction('beta')

    await expect(
      vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')
    ).rejects.toBe(error)
    await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

    expect(getMetadataDescriptors).toHaveBeenCalledTimes(2)
    expect(idsOf('beta')).toEqual(['light', 'beta-lens'])
  })

  // Zou refuses a second copy of a Project column in a production. The
  // Productions page passes the object of its listing.
  test('reads the columns of a production off screen before adding a Project column to it', async () => {
    const location = projectColumn('beta-location', 'Location')
    vuexStore.commit(LOAD_PRODUCTIONS_END, [
      { id: 'beta', name: 'Beta', descriptors: [] }
    ])
    const listed = vuexStore.state.productions.productions[0]
    vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
      column('light', 'Light'),
      location
    ])
    const addMetadataDescriptor = vi
      .spyOn(productionApi, 'addMetadataDescriptor')
      .mockResolvedValue({ ...location, id: 'beta-location-2' })
    await vuexStore.dispatch('refreshMetadataDescriptor', {
      productionId: 'beta',
      descriptorId: 'beta-location'
    })

    const owned = await vuexStore.dispatch('ensureProjectMetadataDescriptor', {
      production: listed,
      descriptor: { ...location, id: 'alpha-location' }
    })

    expect(listed).not.toBe(productionOf('beta'))
    expect(addMetadataDescriptor).not.toHaveBeenCalled()
    expect(owned).toMatchObject({ id: 'beta-location' })
  })

  // Zou stores the data of a production as Kitsu sends it, and moves the
  // values of a renamed Project column there.
  describe('values of the Project columns', () => {
    // The store updates a column in place: each step gets its own copy.
    const budget = () => projectColumn('beta-budget', 'Budget')
    const remarks = () => projectColumn('beta-remarks', 'Remarks')
    const renamedBudget = () =>
      projectColumn('beta-budget', 'Budget 2025', 'budget_2025')
    let updateProduction

    beforeEach(() => {
      vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [column('light', 'Light'), budget(), remarks()],
          data: { budget: 100, remarks: 'old' }
        }
      ])
      // Zou answers with the production saved, which the store then changes.
      updateProduction = vi
        .spyOn(productionApi, 'updateProduction')
        .mockImplementation(production =>
          Promise.resolve({ ...production, data: { ...production.data } })
        )
    })

    test('reads the columns of a stale production before saving its values', async () => {
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockResolvedValue([
          column('light', 'Light'),
          renamedBudget(),
          remarks()
        ])
      // Budget renamed Budget 2025 elsewhere: Zou moved its values
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'beta',
        descriptorId: 'beta-budget'
      })

      await Promise.all([
        vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { remarks: 'new' }
        }),
        vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { remarks: 'newer' }
        })
      ])

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
      expect(updateProduction.mock.calls.map(([{ data }]) => data)).toEqual([
        { budget_2025: 100, remarks: 'new' },
        { budget_2025: 100, remarks: 'newer' }
      ])
    })

    // A read made again after an event of the production holds the saves
    // typed meanwhile: they go out in their order, and Zou keeps the last.
    test('keeps the order of the saves through a read made again', async () => {
      const firstRead = deferred()
      const secondRead = deferred()
      vi.spyOn(productionApi, 'getMetadataDescriptors')
        .mockReturnValueOnce(firstRead.promise)
        .mockReturnValueOnce(secondRead.promise)
      const changeBudget = () =>
        vuexStore.dispatch('refreshMetadataDescriptor', {
          productionId: 'beta',
          descriptorId: 'beta-budget'
        })
      const save = value =>
        vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { remarks: value }
        })
      await changeBudget()

      const saves = [save('a'), save('ab')]
      await changeBudget()
      firstRead.resolve([column('light', 'Light'), budget(), remarks()])
      await new Promise(resolve => setTimeout(resolve))
      saves.push(save('abc'))
      secondRead.resolve([column('light', 'Light'), budget(), remarks()])
      await Promise.all(saves)

      expect(
        updateProduction.mock.calls.map(([{ data }]) => data.remarks)
      ).toEqual(['a', 'ab', 'abc'])
    })

    // A column renamed elsewhere keeps its id: a value typed in its cell goes
    // under its new field name, and the production gets no second copy.
    test('gives the column renamed elsewhere with its new field name', async () => {
      vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
        column('light', 'Light'),
        renamedBudget(),
        remarks()
      ])
      const addMetadataDescriptor = vi
        .spyOn(productionApi, 'addMetadataDescriptor')
        .mockResolvedValue(projectColumn('beta-budget-2', 'Budget'))
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'beta',
        descriptorId: 'beta-budget'
      })

      const owned = await vuexStore.dispatch(
        'ensureProjectMetadataDescriptor',
        { production: productionOf('beta'), descriptor: budget() }
      )

      expect(owned).toMatchObject({
        id: 'beta-budget',
        field_name: 'budget_2025'
      })
      expect(addMetadataDescriptor).not.toHaveBeenCalled()
    })

    // The listing of every production gives its Project columns with the
    // values Zou moved there.
    test('takes the Project columns of the listing with its values', async () => {
      const cost = projectColumn('beta-cost', 'Cost')
      vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [column('light', 'Light'), budget(), { ...cost }],
          data: { budget: 10, cost: 20 }
        }
      ])
      // Budget and Cost swapped their names elsewhere
      const swapped = () => [
        { ...budget(), name: 'Cost', field_name: 'cost' },
        { ...cost, name: 'Budget', field_name: 'budget' }
      ]
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'beta',
        descriptorId: 'beta-budget'
      })
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: swapped(),
          data: { cost: 10, budget: 20 }
        }
      ])
      vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
        column('light', 'Light'),
        ...swapped()
      ])

      await vuexStore.dispatch('loadProductions')
      showProduction('beta')
      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

      expect(descriptorsOf('beta').map(d => d.field_name)).toEqual([
        'light',
        'cost',
        'budget'
      ])
      expect(productionOf('beta').data).toEqual({ cost: 10, budget: 20 })
    })

    // The listing may predate a column event received during its request.
    test('reads the columns again before a save once the listing predates an event', async () => {
      const listing = deferred()
      vi.spyOn(productionApi, 'getProductions').mockReturnValue(
        listing.promise
      )
      vi.spyOn(productionApi, 'getMetadataDescriptor').mockResolvedValue(
        renamedBudget()
      )
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockResolvedValue([
          column('light', 'Light'),
          renamedBudget(),
          remarks()
        ])
      showProduction('beta')

      const load = vuexStore.dispatch('loadProductions')
      // Budget renamed Budget 2025 meanwhile
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'beta',
        descriptorId: 'beta-budget'
      })
      listing.resolve([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 100, remarks: 'old' }
        }
      ])
      await load
      await vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
      expect(updateProduction).toHaveBeenCalledWith({
        id: 'beta',
        data: { budget_2025: 100, remarks: 'new' }
      })
    })

    // Zou may read the productions before a change the store took for one of
    // them during the listing: the listing would put older values back, and
    // the next save sends the whole data, which Zou stores as is.
    test.each([
      [
        'a save',
        () =>
          vuexStore.dispatch('editProduction', {
            id: 'beta',
            data: { remarks: 'new' }
          })
      ],
      [
        'a read of the production',
        () => {
          vi.spyOn(productionApi, 'getProduction').mockResolvedValue({
            id: 'beta',
            name: 'Beta',
            data: { budget: 100, remarks: 'new' }
          })
          return vuexStore.dispatch('loadProduction', 'beta')
        }
      ]
    ])(
      'keeps the values of %s answered during a listing',
      async (_, change) => {
        const listing = deferred()
        vi.spyOn(productionApi, 'getProductions').mockReturnValue(
          listing.promise
        )
        const getMetadataDescriptors = vi
          .spyOn(productionApi, 'getMetadataDescriptors')
          .mockResolvedValue([column('light', 'Light'), budget(), remarks()])

        const load = vuexStore.dispatch('loadProductions', { isQuiet: true })
        await change()
        listing.resolve([
          {
            id: 'beta',
            name: 'Beta',
            descriptors: [budget(), remarks()],
            data: { budget: 100, remarks: 'old' }
          }
        ])
        await load
        const listed = vuexStore.getters.productions.find(
          ({ id }) => id === 'beta'
        )
        expect(listed.data).toEqual({ budget: 100, remarks: 'new' })

        await vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { budget: 120 }
        })
        expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
        expect(updateProduction).toHaveBeenLastCalledWith({
          id: 'beta',
          data: { budget: 120, remarks: 'new' }
        })
      }
    )

    test('keeps the values of a save sent before a listing and answered during it', async () => {
      const save = deferred()
      updateProduction.mockReturnValueOnce(save.promise)
      const listing = deferred()
      vi.spyOn(productionApi, 'getProductions').mockReturnValue(
        listing.promise
      )

      const saving = vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })
      const load = vuexStore.dispatch('loadProductions', { isQuiet: true })
      save.resolve({
        id: 'beta',
        name: 'Beta',
        data: { budget: 100, remarks: 'new' }
      })
      await saving
      // Zou read the productions before that save went in
      listing.resolve([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 100, remarks: 'old' }
        }
      ])
      await load

      expect(productionOf('beta').data).toEqual({ budget: 100, remarks: 'new' })
    })

    test('takes the values of a listing sent once the saves answered', async () => {
      await vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 100, remarks: 'theirs' }
        }
      ])

      await vuexStore.dispatch('loadProductions', { isQuiet: true })

      expect(productionOf('beta').data).toEqual({
        budget: 100,
        remarks: 'theirs'
      })
    })

    test('takes the values of a listing sent once a failed save ended', async () => {
      const failure = new Error('Bad Gateway')
      updateProduction.mockRejectedValueOnce(failure)
      await expect(
        vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { remarks: 'new' }
        })
      ).rejects.toBe(failure)
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 100, remarks: 'theirs' }
        }
      ])

      await vuexStore.dispatch('loadProductions', { isQuiet: true })

      expect(productionOf('beta').data).toEqual({
        budget: 100,
        remarks: 'theirs'
      })
    })

    // A save still running when a listing answers may have gone in before a
    // rename made elsewhere: its answer then gives the values under the old
    // field names, which the columns of the listing no longer hold.
    test('leaves a production with a save in flight to the answer of that save', async () => {
      const save = deferred()
      updateProduction.mockReturnValueOnce(save.promise)
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [renamedBudget(), remarks()],
          data: { budget_2025: 100, remarks: 'new' }
        }
      ])
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockResolvedValue([
          column('light', 'Light'),
          renamedBudget(),
          remarks()
        ])

      const saving = vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })
      // Budget renamed Budget 2025 elsewhere, after that save went in
      await vuexStore.dispatch('loadProductions', { isQuiet: true })
      save.resolve({
        id: 'beta',
        name: 'Beta',
        data: { budget: 100, remarks: 'new' }
      })
      await saving
      await vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'newer' }
      })

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
      expect(updateProduction).toHaveBeenLastCalledWith({
        id: 'beta',
        data: { budget_2025: 100, remarks: 'newer' }
      })
    })

    // Saves that all fail bring no answer, while a listing answered meanwhile
    // may hold values changed elsewhere: the next save sends the whole data,
    // which Zou stores as is.
    test('takes the last listing answered during a save that then failed', async () => {
      const save = deferred()
      updateProduction.mockReturnValueOnce(save.promise)
      const getProductions = vi.spyOn(productionApi, 'getProductions')
      const listing = budgetValue => [
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: budgetValue, remarks: 'old' }
        }
      ]
      vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
        column('light', 'Light'),
        budget(),
        remarks()
      ])

      const saving = vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })
      // Budget changed elsewhere, twice, while the socket was down
      getProductions.mockResolvedValueOnce(listing(150))
      await vuexStore.dispatch('loadProductions', { isQuiet: true })
      getProductions.mockResolvedValueOnce(listing(175))
      await vuexStore.dispatch('loadProductions', { isQuiet: true })
      expect(productionOf('beta').data).toEqual({ budget: 100, remarks: 'old' })
      const failure = new Error('Bad Gateway')
      save.reject(failure)
      await expect(saving).rejects.toBe(failure)

      expect(productionOf('beta').data).toEqual({ budget: 175, remarks: 'old' })
      expect(
        vuexStore.getters.productions.find(({ id }) => id === 'beta').data
      ).toEqual({ budget: 175, remarks: 'old' })
      expect(idsOf('beta')).toEqual(['light', 'beta-budget', 'beta-remarks'])
      await vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'retry' }
      })
      expect(updateProduction).toHaveBeenLastCalledWith({
        id: 'beta',
        data: { budget: 175, remarks: 'retry' }
      })
    })

    // A save that answers wins over the listing answered while it ran, which
    // may predate that save.
    test.each([
      [
        'answers',
        second =>
          second.resolve({
            id: 'beta',
            name: 'Beta',
            data: { budget: 100, remarks: 'newer' }
          }),
        { budget: 100, remarks: 'newer' }
      ],
      [
        'fails',
        second => second.reject(new Error('Bad Gateway')),
        { budget: 150, remarks: 'old' }
      ]
    ])(
      'waits for the last save of a production to take a listing: that save %s',
      async (_, settle, expected) => {
        const first = deferred()
        const second = deferred()
        updateProduction
          .mockReturnValueOnce(first.promise)
          .mockReturnValueOnce(second.promise)
        vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
          {
            id: 'beta',
            name: 'Beta',
            descriptors: [budget(), remarks()],
            data: { budget: 150, remarks: 'old' }
          }
        ])

        const firstSave = vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { remarks: 'new' }
        })
        const secondSave = vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { remarks: 'newer' }
        })
        await vuexStore.dispatch('loadProductions', { isQuiet: true })
        const failure = new Error('Bad Gateway')
        first.reject(failure)
        await expect(firstSave).rejects.toBe(failure)
        expect(productionOf('beta').data).toEqual({
          budget: 100,
          remarks: 'old'
        })
        settle(second)
        await secondSave.catch(() => {})

        expect(productionOf('beta').data).toEqual(expected)
      }
    )

    test('keeps a read of the production answered after a listing once its saves fail', async () => {
      const save = deferred()
      updateProduction.mockReturnValueOnce(save.promise)
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 150, remarks: 'old' }
        }
      ])
      vi.spyOn(productionApi, 'getProduction').mockResolvedValue({
        id: 'beta',
        name: 'Beta',
        descriptors: [column('light', 'Light'), budget(), remarks()],
        data: { budget: 175, remarks: 'old' }
      })

      const saving = vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })
      await vuexStore.dispatch('loadProductions', { isQuiet: true })
      // Budget changed again elsewhere, as a project update announced
      await vuexStore.dispatch('loadProduction', 'beta')
      const failure = new Error('Bad Gateway')
      save.reject(failure)
      await expect(saving).rejects.toBe(failure)

      expect(productionOf('beta').data).toEqual({ budget: 175, remarks: 'old' })
    })

    test('reads the columns again before the next save once a failed save took a listing', async () => {
      const save = deferred()
      updateProduction.mockReturnValueOnce(save.promise)
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 150, remarks: 'old' }
        }
      ])
      vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
        column('light', 'Light'),
        renamedBudget(),
        remarks()
      ])

      const saving = vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })
      await vuexStore.dispatch('loadProductions', { isQuiet: true })
      // Budget renamed Budget 2025 elsewhere once Zou read the productions
      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')
      const failure = new Error('Bad Gateway')
      save.reject(failure)
      await expect(saving).rejects.toBe(failure)
      await vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'retry' }
      })

      expect(updateProduction).toHaveBeenLastCalledWith({
        id: 'beta',
        data: { budget_2025: 150, remarks: 'retry' }
      })
    })

    test('leaves out a production removed during a failed save', async () => {
      const save = deferred()
      updateProduction.mockReturnValueOnce(save.promise)
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 150, remarks: 'old' }
        }
      ])
      vi.spyOn(productionApi, 'deleteProduction').mockResolvedValue()

      const saving = vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'new' }
      })
      await vuexStore.dispatch('loadProductions', { isQuiet: true })
      await vuexStore.dispatch('deleteProduction', { id: 'beta' })
      const failure = new Error('Not Found')
      save.reject(failure)

      await expect(saving).rejects.toBe(failure)
      expect(productionOf('beta')).toBeUndefined()
    })

    test('leaves a production as it is after a failed save no listing answered during', async () => {
      vi.spyOn(productionApi, 'getProductions').mockResolvedValue([
        {
          id: 'beta',
          name: 'Beta',
          descriptors: [budget(), remarks()],
          data: { budget: 100, remarks: 'old' }
        }
      ])
      vi.spyOn(productionApi, 'getMetadataDescriptor').mockResolvedValue(
        renamedBudget()
      )
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockResolvedValue([
          column('light', 'Light'),
          renamedBudget(),
          remarks()
        ])
      await vuexStore.dispatch('loadProductions', { isQuiet: true })
      // Budget renamed Budget 2025 elsewhere: Zou moved its values
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'beta',
        descriptorId: 'beta-budget'
      })
      const failure = new Error('Bad Gateway')
      updateProduction.mockRejectedValueOnce(failure)

      await expect(
        vuexStore.dispatch('editProduction', {
          id: 'beta',
          data: { remarks: 'new' }
        })
      ).rejects.toBe(failure)
      expect(productionOf('beta').data).toEqual({
        budget_2025: 100,
        remarks: 'old'
      })
      await vuexStore.dispatch('editProduction', {
        id: 'beta',
        data: { remarks: 'retry' }
      })
      expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
    })
  })

  describe('after a socket drop', () => {
    const renamed = [
      column('notes', 'Notes'),
      column('camera', 'Lens'),
      column('mood', 'Mood')
    ]

    // A list loaded before the drop holds the values where they were, one
    // loaded during the drop where Zou moved them: a rename moves them only
    // when no other column held its field names, the values of the other
    // renamed columns are cleared rather than moved twice, and those of a
    // deleted column go.
    test.each([
      [
        'a rename',
        renamed,
        { notes: 'note', camera: 'wide', mood: 'calm' },
        { notes: 'note', lens: 'wide', mood: 'calm' },
        { notes: 'note', lens: 'wide', mood: 'calm' }
      ],
      [
        'a swap',
        [
          column('notes', 'Mood'),
          column('camera', 'Camera'),
          column('mood', 'Notes')
        ],
        { notes: 'note', camera: 'wide', mood: 'calm' },
        { mood: 'note', camera: 'wide', notes: 'calm' },
        { camera: 'wide' }
      ],
      [
        'a chain of renames',
        [
          column('notes', 'Camera'),
          column('camera', 'Lens'),
          column('mood', 'Mood')
        ],
        { notes: 'note', camera: 'wide', mood: 'calm' },
        { camera: 'note', lens: 'wide', mood: 'calm' },
        { mood: 'calm' }
      ],
      [
        'a rename whose field name a new column took',
        [...renamed, column('camera-2', 'Camera')],
        { notes: 'note', camera: 'wide', mood: 'calm' },
        { notes: 'note', lens: 'wide', camera: 'close', mood: 'calm' },
        { notes: 'note', mood: 'calm' }
      ],
      [
        'a deletion',
        [column('notes', 'Notes'), column('mood', 'Mood')],
        { notes: 'note', camera: 'wide', mood: 'calm' },
        { notes: 'note', mood: 'calm' },
        { notes: 'note', mood: 'calm' }
      ],
      [
        'a deletion whose field name a new column took',
        [
          column('notes', 'Notes'),
          column('mood', 'Mood'),
          column('camera-2', 'Camera')
        ],
        { notes: 'note', camera: 'wide', mood: 'calm' },
        { notes: 'note', camera: 'close', mood: 'calm' },
        { notes: 'note', mood: 'calm' }
      ],
      [
        'a rename to the field name of a deleted column',
        [column('notes', 'Camera'), column('mood', 'Mood')],
        { notes: 'note', camera: 'wide', mood: 'calm' },
        { camera: 'note', mood: 'calm' },
        { mood: 'calm' }
      ]
    ])(
      'passes on to the lists %s made during the drop',
      async (_, listed, before, during, expected) => {
        const loadedBefore = { project_id: 'alpha', data: { ...before } }
        const loadedDuring = { project_id: 'alpha', data: { ...during } }
        shots.push(loadedBefore, loadedDuring)
        const getMetadataDescriptors = vi
          .spyOn(productionApi, 'getMetadataDescriptors')
          .mockResolvedValue(listed)

        await vuexStore.dispatch('resyncMetadataDescriptors')

        expect(getMetadataDescriptors.mock.calls).toEqual([['alpha']])
        expect(idsOf('alpha')).toEqual(listed.map(({ id }) => id))
        expect(loadedBefore.data).toEqual(expected)
        expect(loadedDuring.data).toEqual(expected)
      }
    )

    // A read gives the dates the context lacks.
    test('updates only the columns changed during the drop', async () => {
      vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
        column('notes', 'Notes'),
        column('camera', 'Lens'),
        { ...column('mood', 'Mood'), updated_at: '2026-11-17T08:00:00' }
      ])

      await vuexStore.dispatch('resyncMetadataDescriptors')

      expect(
        listMutations[UPDATE_METADATA_DESCRIPTOR_END].mock.calls.map(
          ([, { descriptor }]) => descriptor.id
        )
      ).toEqual(['camera'])
    })

    test('reads the other productions once on screen', async () => {
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockResolvedValue([column('light', 'Light')])

      await vuexStore.dispatch('resyncMetadataDescriptors')
      showProduction('beta')
      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')

      expect(getMetadataDescriptors.mock.calls).toEqual([['alpha'], ['beta']])
    })

    test('reads no columns until a production is on screen', async () => {
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockResolvedValue([column('light', 'Light')])
      showProduction(null)

      await vuexStore.dispatch('resyncMetadataDescriptors')
      expect(getMetadataDescriptors).not.toHaveBeenCalled()

      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'alpha')
      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'beta')
      expect(getMetadataDescriptors.mock.calls).toEqual([['alpha'], ['beta']])
    })

    // The column modal or a save may ask for the columns during the
    // catch-up: they wait for it.
    test('moves the values once whichever call reads the columns', async () => {
      const read = deferred()
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockReturnValueOnce(read.promise)
        .mockResolvedValue(renamed)
      const shot = { project_id: 'alpha', data: { camera: 'wide' } }
      shots.push(shot)

      const resync = vuexStore.dispatch('resyncMetadataDescriptors')
      const otherRead = vuexStore.dispatch(
        'loadStaleMetadataDescriptors',
        'alpha'
      )
      read.resolve(renamed)
      await Promise.all([resync, otherRead])

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
      expect(shot.data).toEqual({ lens: 'wide' })
    })

    // A read sent during the drop may predate a change made since.
    test('reads the columns again after a read sent during the drop', async () => {
      const read = deferred()
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockReturnValueOnce(read.promise)
        .mockResolvedValue(renamed)
      const shot = { project_id: 'alpha', data: { camera: 'wide' } }
      shots.push(shot)

      const earlierRead = vuexStore.dispatch('syncMetadataDescriptors', {
        productionId: 'alpha'
      })
      const resync = vuexStore.dispatch('resyncMetadataDescriptors')
      read.resolve([
        column('notes', 'Notes'),
        column('camera', 'Camera'),
        column('mood', 'Mood')
      ])
      await Promise.all([earlierRead, resync])

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(2)
      expect(descriptorsOf('alpha')[1].field_name).toBe('lens')
      expect(shot.data).toEqual({ lens: 'wide' })
    })

    // The socket may come back before the API.
    test('moves the values with the next read after a failed catch-up', async () => {
      const error = new Error('Bad Gateway')
      vi.spyOn(productionApi, 'getMetadataDescriptors')
        .mockRejectedValueOnce(error)
        .mockResolvedValue(renamed)
      const shot = { project_id: 'alpha', data: { camera: 'wide' } }
      shots.push(shot)

      await expect(
        vuexStore.dispatch('resyncMetadataDescriptors')
      ).rejects.toBe(error)
      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'alpha')

      expect(shot.data).toEqual({ lens: 'wide' })
    })

    test('moves the values after a column event during the catch-up', async () => {
      const read = deferred()
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockReturnValueOnce(read.promise)
        .mockResolvedValue(renamed)
      vi.spyOn(productionApi, 'getMetadataDescriptor').mockResolvedValue(
        column('mood', 'Mood')
      )
      const shot = { project_id: 'alpha', data: { camera: 'wide' } }
      shots.push(shot)

      const resync = vuexStore.dispatch('resyncMetadataDescriptors')
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'mood'
      })
      read.resolve([
        column('notes', 'Notes'),
        column('camera', 'Camera'),
        column('mood', 'Mood')
      ])
      await resync

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(2)
      expect(shot.data).toEqual({ lens: 'wide' })
    })

    // The lists may load again afterwards, with the values where Zou keeps
    // them.
    test('moves the values with the first read only', async () => {
      vi.spyOn(productionApi, 'getMetadataDescriptors')
        .mockResolvedValueOnce(renamed)
        .mockResolvedValue([
          column('notes', 'Mood'),
          column('camera', 'Lens'),
          column('mood', 'Notes')
        ])
      shots.push({ project_id: 'alpha', data: { camera: 'wide' } })
      await vuexStore.dispatch('resyncMetadataDescriptors')

      // Notes and Mood swap their names while Alpha is off screen
      showProduction('beta')
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'notes'
      })
      showProduction('alpha')
      shots = []
      const shot = {
        project_id: 'alpha',
        data: { mood: 'note', lens: 'wide', notes: 'calm' }
      }
      shots.push(shot)
      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'alpha')

      expect(shot.data).toEqual({ mood: 'note', lens: 'wide', notes: 'calm' })
    })

    // A switch empties the lists, which load again with the values where
    // Zou keeps them.
    test('leaves in place the values of the lists loaded after a switch', async () => {
      const error = new Error('Bad Gateway')
      vi.spyOn(productionApi, 'getMetadataDescriptors')
        .mockRejectedValueOnce(error)
        .mockResolvedValue([
          column('notes', 'Mood'),
          column('camera', 'Camera'),
          column('mood', 'Notes')
        ])
      await expect(
        vuexStore.dispatch('resyncMetadataDescriptors')
      ).rejects.toBe(error)

      await vuexStore.dispatch('setProduction', 'beta')
      await vuexStore.dispatch('setProduction', 'alpha')
      const shot = {
        project_id: 'alpha',
        data: { mood: 'note', camera: 'wide', notes: 'calm' }
      }
      shots.push(shot)
      await vuexStore.dispatch('loadStaleMetadataDescriptors', 'alpha')

      expect(shot.data).toEqual({ mood: 'note', camera: 'wide', notes: 'calm' })
    })
  })

  describe('answers overtaken', () => {
    // The answer may predate the column event received meanwhile.
    test.each([
      [
        'a column read',
        () =>
          vuexStore.dispatch('refreshMetadataDescriptor', {
            productionId: 'alpha',
            descriptorId: 'lens'
          })
      ],
      [
        'a column deletion',
        () =>
          vuexStore.dispatch('dropMetadataDescriptor', {
            productionId: 'alpha',
            descriptorId: 'camera'
          })
      ]
    ])(
      'reads the columns again after %s during the read',
      async (_, columnEvent) => {
        const first = deferred()
        const lens = column('lens', 'Lens')
        vi.spyOn(productionApi, 'getMetadataDescriptor').mockResolvedValue(
          lens
        )
        const getMetadataDescriptors = vi
          .spyOn(productionApi, 'getMetadataDescriptors')
          .mockReturnValueOnce(first.promise)
          .mockResolvedValueOnce([
            column('notes', 'Notes'),
            column('mood', 'Mood'),
            lens
          ])

        const sync = vuexStore.dispatch('syncMetadataDescriptors', {
          productionId: 'alpha'
        })
        await columnEvent()
        first.resolve([
          column('notes', 'Notes'),
          column('camera', 'Camera'),
          column('mood', 'Mood')
        ])
        await sync

        expect(getMetadataDescriptors).toHaveBeenCalledTimes(2)
        expect(idsOf('alpha')).toEqual(['notes', 'mood', 'lens'])
      }
    )

    test('makes a read again only after an event of its production', async () => {
      const read = deferred()
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockReturnValueOnce(read.promise)
        .mockResolvedValue([])

      const sync = vuexStore.dispatch('syncMetadataDescriptors', {
        productionId: 'alpha'
      })
      // a column changed in Beta, off screen
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'beta',
        descriptorId: 'light'
      })
      read.resolve([
        column('notes', 'Notes'),
        column('camera', 'Camera'),
        column('mood', 'Mood')
      ])
      await sync

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
      expect(idsOf('alpha')).toEqual(['notes', 'camera', 'mood'])
    })

    // A switch and a save, for instance, may ask for the same columns.
    test('sends one read of the columns of a production at a time', async () => {
      const read = deferred()
      const known = [
        column('notes', 'Notes'),
        column('camera', 'Camera'),
        column('mood', 'Mood')
      ]
      const getMetadataDescriptors = vi
        .spyOn(productionApi, 'getMetadataDescriptors')
        .mockReturnValueOnce(read.promise)
        .mockResolvedValue(known)

      const reads = [
        vuexStore.dispatch('syncMetadataDescriptors', { productionId: 'alpha' }),
        vuexStore.dispatch('syncMetadataDescriptors', { productionId: 'alpha' })
      ]
      read.resolve([...known, column('lens', 'Lens')])
      await Promise.all(reads)

      expect(getMetadataDescriptors).toHaveBeenCalledTimes(1)
      expect(idsOf('alpha')).toEqual(['notes', 'camera', 'mood', 'lens'])
    })

    test('drops the read of a column after a later event on it', async () => {
      const first = deferred()
      vi.spyOn(productionApi, 'getMetadataDescriptor')
        .mockReturnValueOnce(first.promise)
        .mockResolvedValueOnce(column('camera', 'Zoom'))

      const firstRead = vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'camera'
      })
      await vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'camera'
      })
      first.resolve(column('camera', 'Lens'))
      await firstRead

      expect(descriptorsOf('alpha')[1].name).toBe('Zoom')
    })

    test('keeps a column deleted during its read deleted', async () => {
      const read = deferred()
      vi.spyOn(productionApi, 'getMetadataDescriptor').mockReturnValueOnce(
        read.promise
      )

      const refresh = vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'camera'
      })
      await vuexStore.dispatch('dropMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'camera'
      })
      read.resolve(column('camera', 'Lens'))
      await refresh

      expect(idsOf('alpha')).toEqual(['notes', 'mood'])
    })

    test('drops the read of a column once a later read of the columns applied', async () => {
      const read = deferred()
      vi.spyOn(productionApi, 'getMetadataDescriptor').mockReturnValueOnce(
        read.promise
      )
      vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
        column('notes', 'Notes'),
        column('camera', 'Zoom'),
        column('mood', 'Mood')
      ])

      const refresh = vuexStore.dispatch('refreshMetadataDescriptor', {
        productionId: 'alpha',
        descriptorId: 'camera'
      })
      await vuexStore.dispatch('syncMetadataDescriptors', {
        productionId: 'alpha'
      })
      read.resolve(column('camera', 'Lens'))
      await refresh

      expect(descriptorsOf('alpha')[1].name).toBe('Zoom')
    })
  })
})

// A list store replays on a load in flight the column changes made since the
// load started: Zou may have built its answer before them.
describe('Productions store, catch-up during a list load', () => {
  const column = (id, name) => ({
    id,
    name,
    field_name: name.toLowerCase(),
    entity_type: 'Shot',
    data_type: 'string',
    choices: [],
    for_client: false,
    departments: []
  })
  let vuexStore

  beforeEach(() => {
    vuexStore = createStore({
      modules: {
        productions: {
          state: {
            currentProduction: null,
            productions: [],
            openProductions: [],
            productionMap: new Map(),
            productionStatusMap: new Map()
          },
          getters: store.getters,
          mutations: store.mutations,
          actions: store.actions
        },
        shots: {
          state: shotsStore.state,
          getters: shotsStore.getters,
          mutations: shotsStore.mutations
        }
      }
    })
    vuexStore.commit(LOAD_OPEN_PRODUCTIONS_END, [
      {
        id: 'alpha',
        name: 'Alpha',
        descriptors: [
          column('notes', 'Notes'),
          column('camera', 'Camera'),
          column('mood', 'Mood')
        ]
      }
    ])
    vuexStore.commit(SET_CURRENT_PRODUCTION, 'alpha')
  })

  afterEach(() => vi.restoreAllMocks())

  // The answer, built during the drop, holds the values where Zou moved
  // them: those of the swapped columns are cleared rather than moved twice.
  test('clears in the shots loaded during the drop the values of a swap', async () => {
    vi.spyOn(productionApi, 'getMetadataDescriptors').mockResolvedValue([
      column('notes', 'Mood'),
      column('camera', 'Camera'),
      column('mood', 'Notes')
    ])
    // as loadShots, once it sends its request
    const columnChangesSeen = shotsStore.cache.columnChanges.count

    await vuexStore.dispatch('resyncMetadataDescriptors')
    vuexStore.commit(LOAD_SHOTS_END, {
      production: { id: 'alpha', name: 'Alpha' },
      shots: [
        {
          id: 'shot-1',
          name: 'SH010',
          project_id: 'alpha',
          data: { mood: 'note', camera: 'wide', notes: 'calm' },
          tasks: []
        }
      ],
      columnChangesSeen,
      userFilters: {},
      userFilterGroups: {},
      taskMap: new Map(),
      taskTypeMap: new Map(),
      personMap: new Map(),
      episodeMap: new Map(),
      sequenceMap: new Map()
    })

    expect(vuexStore.getters.shotMap.get('shot-1').data).toEqual({
      camera: 'wide'
    })
  })
})
