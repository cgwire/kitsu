// @vitest-environment node

import { vi } from 'vitest'

import scheduleStore from '@/store/modules/schedule'
import scheduleApi from '@/store/api/schedule'
import { SET_SCHEDULE_VERSION } from '@/store/mutation-types'

describe('Schedule store', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // The page reloads for the production switched to: the response of the
  // production left must not replace its items.
  test.each([
    ['loadScheduleItems', 'getScheduleItems'],
    ['loadAllScheduleItems', 'getAllScheduleItems']
  ])(
    '%s ignores the items of a production left during the fetch',
    async (action, route) => {
      const rootGetters = { currentProduction: { id: 'p1' } }
      vi.spyOn(scheduleApi, route).mockImplementation(async () => {
        rootGetters.currentProduction = { id: 'p2' }
        return [{ id: 'item-1' }]
      })
      const commit = vi.fn()

      const items = await scheduleStore.actions[action](
        { commit, rootGetters },
        { id: 'p1' }
      )

      expect(items).toEqual([{ id: 'item-1' }])
      expect(commit).not.toHaveBeenCalled()
    }
  )

  // A schedule puts back a bar whose change Zou refuses, and says so: the
  // refusal has to reach it.
  test('rejects a schedule item change Zou refuses, the items untouched', async () => {
    const refusal = Object.assign(new Error('Forbidden'), { status: 403 })
    vi.spyOn(scheduleApi, 'updateScheduleItem').mockRejectedValue(refusal)
    const commit = vi.fn()
    const state = { currentScheduleItems: [{ id: 'item-1' }] }

    await expect(
      scheduleStore.actions.saveScheduleItem(
        { commit, state },
        { id: 'item-1' }
      )
    ).rejects.toBe(refusal)
    expect(commit).not.toHaveBeenCalled()
  })

  describe('createScheduleItem', () => {
    // Zou can still hold the bar of a task type removed from a production,
    // after an import from another production for one, and refuses a second
    // one when the task type is added back.
    test('skips the creation of a task type bar the production already has', async () => {
      const bar = {
        id: 'item-1',
        project_id: 'p1',
        task_type_id: 'tt1',
        object_id: null
      }
      const create = vi
        .spyOn(scheduleApi, 'createScheduleItem')
        .mockRejectedValue(new Error('A similar schedule item already exists'))
      const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
      const commit = vi.fn()
      const state = { currentScheduleItems: [bar] }

      const item = await scheduleStore.actions.createScheduleItem(
        { commit, state },
        { project_id: 'p1', task_type_id: 'tt1' }
      )

      expect(create).not.toHaveBeenCalled()
      expect(logError).not.toHaveBeenCalled()
      expect(commit).not.toHaveBeenCalled()
      expect(item).toBe(bar)
    })

    // The loaded items also hold the bars the task type has on sequences,
    // episodes, asset types, and edits, which do not stand for its own bar.
    test('creates the task type bar when only an entity bar of it is loaded', async () => {
      const sequenceBar = {
        id: 'item-1',
        project_id: 'p1',
        task_type_id: 'tt1',
        object_id: 'seq1'
      }
      const newBar = {
        id: 'item-2',
        project_id: 'p1',
        task_type_id: 'tt1',
        object_id: null
      }
      const create = vi
        .spyOn(scheduleApi, 'createScheduleItem')
        .mockResolvedValue(newBar)
      const commit = vi.fn()
      const state = { currentScheduleItems: [sequenceBar] }

      const item = await scheduleStore.actions.createScheduleItem(
        { commit, state },
        { project_id: 'p1', task_type_id: 'tt1' }
      )

      expect(create).toHaveBeenCalledTimes(1)
      expect(commit).toHaveBeenCalledWith('SET_CURRENT_SCHEDULE_ITEMS', [
        sequenceBar,
        newBar
      ])
      expect(item).toBe(newBar)
    })

    // Productions share their task types, and the items loaded can still be
    // those of the production left until the reload ends.
    test('creates the task type bar when only another production has one', async () => {
      const otherBar = {
        id: 'item-1',
        project_id: 'p2',
        task_type_id: 'tt1',
        object_id: null
      }
      const newBar = {
        id: 'item-2',
        project_id: 'p1',
        task_type_id: 'tt1',
        object_id: null
      }
      const create = vi
        .spyOn(scheduleApi, 'createScheduleItem')
        .mockResolvedValue(newBar)
      const commit = vi.fn()
      const state = { currentScheduleItems: [otherBar] }

      const item = await scheduleStore.actions.createScheduleItem(
        { commit, state },
        { project_id: 'p1', task_type_id: 'tt1' }
      )

      expect(create).toHaveBeenCalledTimes(1)
      expect(commit).toHaveBeenCalledWith('SET_CURRENT_SCHEDULE_ITEMS', [
        otherBar,
        newBar
      ])
      expect(item).toBe(newBar)
    })
  })

  // The version modal only sends the fields it edits: the version list is
  // sorted on created_at, which must survive a rename or a lock.
  test('keeps the fields a version update does not send', () => {
    const state = {
      scheduleVersions: [
        {
          id: 'v1',
          name: 'Draft',
          locked: false,
          created_at: '2026-09-01T10:00:00',
          project_id: 'p1'
        }
      ]
    }

    scheduleStore.mutations[SET_SCHEDULE_VERSION](state, {
      id: 'v1',
      name: 'Final',
      locked: true
    })

    expect(state.scheduleVersions).toEqual([
      {
        id: 'v1',
        name: 'Final',
        locked: true,
        created_at: '2026-09-01T10:00:00',
        project_id: 'p1'
      }
    ])
  })

  describe('milestones', () => {
    const { mutations, getters } = scheduleStore

    // Two milestones on one day used to overwrite each other: the store was
    // keyed by date.
    test('keeps several milestones on the same day', () => {
      const state = { milestones: {} }
      mutations.ADD_MILESTONES(state, [
        { id: 'm1', date: '2026-10-20', name: 'Review' },
        { id: 'm2', date: '2026-10-20', name: 'Delivery' },
        { id: 'm3', date: '2026-10-21', name: 'Kickoff' }
      ])

      expect(Object.keys(state.milestones)).toHaveLength(3)
      const byDate = getters.milestonesByDate(state)
      expect(byDate['2026-10-20'].map(m => m.id)).toEqual(['m2', 'm1'])
      expect(byDate['2026-10-21'].map(m => m.id)).toEqual(['m3'])
    })

    test('adds, updates and removes milestones by id', () => {
      const state = { milestones: {} }
      mutations.ADD_MILESTONE(state, { id: 'm1', date: '2026-10-20' })
      mutations.ADD_MILESTONE(state, { id: 'm2', date: '2026-10-20' })
      mutations.ADD_MILESTONE(state, {
        id: 'm1',
        date: '2026-10-22',
        name: 'Moved'
      })

      expect(state.milestones.m1).toEqual({
        id: 'm1',
        date: '2026-10-22',
        name: 'Moved'
      })
      mutations.REMOVE_MILESTONE(state, { id: 'm1' })
      expect(Object.keys(state.milestones)).toEqual(['m2'])
    })
  })
})
