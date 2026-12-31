// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from 'vitest'

// The store modules pull in the root store: no Vuex store is needed here.
vi.mock('@/store', () => ({ default: {} }))
vi.mock('@/store/api/client', () => ({ default: { ppost: vi.fn() } }))

import client from '@/store/api/client'
import assetsStore from '@/store/modules/assets'
import editsStore from '@/store/modules/edits'
import episodesStore from '@/store/modules/episodes'
import sequencesStore from '@/store/modules/sequences'
import {
  EDIT_ASSET_END,
  NEW_EDIT_END,
  NEW_EPISODE_END,
  NEW_SEQUENCE_END
} from '@/store/mutation-types'

const TASK_TYPE_GETTERS = [
  'productionAssetTaskTypeIds',
  'productionEditTaskTypeIds',
  'productionEpisodeTaskTypeIds',
  'productionSequenceTaskTypeIds'
]

const gettersOf = (productionId, taskTypeIds, workflow = []) => ({
  assetTypeMap: new Map(),
  currentProduction: { id: productionId },
  episodeMap: new Map(),
  getAssetTypeWorkflow: () => workflow,
  isTVShow: false,
  ...Object.fromEntries(TASK_TYPE_GETTERS.map(name => [name, taskTypeIds]))
})

// Creates an entity in production-1. The top bar opens the production of
// `openedGetters`, if any, before Zou answers.
const createEntity = async (
  { actions, state },
  action,
  { rootGetters, openedGetters = {} }
) => {
  const commit = vi.fn()
  const dispatch = vi.fn(() => Promise.resolve())
  client.ppost.mockImplementationOnce(async () => {
    Object.assign(rootGetters, openedGetters)
    return { id: 'entity-1', name: 'New', project_id: 'production-1' }
  })
  const entity = await actions[action](
    { commit, dispatch, rootGetters, state },
    { name: 'New', project_id: 'production-1', entity_type_id: 'type-1' }
  )
  return {
    committed: commit.mock.calls.map(([mutation]) => mutation),
    entity,
    taskCreations: dispatch.mock.calls
      .filter(([name]) => name === 'createEntityTasks')
      .map(([, payload]) => payload)
  }
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe.each([
  ['newAsset', assetsStore, EDIT_ASSET_END],
  ['newEdit', editsStore, NEW_EDIT_END],
  ['newEpisode', episodesStore, NEW_EPISODE_END],
  ['newSequence', sequencesStore, NEW_SEQUENCE_END]
])('%s', (action, store, insertion) => {
  it('lists the entity and creates the tasks of its production', async () => {
    const { committed, entity, taskCreations } = await createEntity(
      store,
      action,
      { rootGetters: gettersOf('production-1', ['type-a']) }
    )

    expect(entity.id).toBe('entity-1')
    expect(committed).toContain(insertion)
    expect(taskCreations).toEqual([
      { entityId: 'entity-1', taskTypeIds: ['type-a'] }
    ])
  })

  it('leaves another production opened meanwhile alone', async () => {
    const { committed, entity, taskCreations } = await createEntity(
      store,
      action,
      {
        rootGetters: gettersOf('production-1', ['type-a']),
        openedGetters: gettersOf('production-2', ['type-b'])
      }
    )

    expect(entity.id).toBe('entity-1')
    expect(committed).not.toContain(insertion)
    expect(taskCreations).toEqual([
      { entityId: 'entity-1', taskTypeIds: ['type-a'] }
    ])
  })
})

it('newAsset follows the workflow of the production it creates in', async () => {
  const types = ['type-a', 'type-b']
  const { taskCreations } = await createEntity(assetsStore, 'newAsset', {
    rootGetters: gettersOf('production-1', types, ['type-a']),
    openedGetters: gettersOf('production-2', types, ['type-b'])
  })

  expect(taskCreations).toEqual([
    { entityId: 'entity-1', taskTypeIds: ['type-a'] }
  ])
})
