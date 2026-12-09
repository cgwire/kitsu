// @vitest-environment node

import store from '@/store/modules/taskstatus'
import {
  EDIT_TASK_STATUS_END,
  LOAD_TASK_STATUSES_END
} from '@/store/mutation-types'

const statuses = [
  { id: 's1', name: 'Todo', is_client_allowed: false, is_artist_allowed: true },
  { id: 's2', name: 'Retake', is_client_allowed: true, is_artist_allowed: true }
]

const clientGetters = production => ({
  currentUserRoleForProduction: () => 'client',
  isCurrentUserClient: true,
  currentProduction: production,
  productionMap: new Map([[production.id, production]]),
  productionTaskStatuses: statuses,
  getProductionTaskStatuses: () => statuses
})

describe('taskstatus store', () => {
  describe('getters', () => {
    const production = {
      id: 'p1',
      task_statuses_link: {
        s1: { is_client_allowed: true },
        s2: { is_client_allowed: false }
      }
    }

    test('taskStatusForCurrentUser applies the production override for clients', () => {
      const result = store.getters.taskStatusForCurrentUser(
        {},
        {},
        {},
        clientGetters(production)
      )
      expect(result.map(s => s.id)).toEqual(['s1'])
    })

    test('getTaskStatusForCurrentUser uses the production of projectId', () => {
      const other = { id: 'p2', task_statuses_link: {} }
      const rootGetters = {
        ...clientGetters(production),
        currentProduction: other,
        productionMap: new Map([
          ['p1', production],
          ['p2', other]
        ])
      }
      const result = store.getters.getTaskStatusForCurrentUser(
        {},
        {},
        {},
        rootGetters
      )('p1')
      expect(result.map(s => s.id)).toEqual(['s1'])
    })

    // My Tasks lists the tasks of several productions: Zou checks a status
    // against the role of the user on the production of the task.
    test('getTaskStatusForCurrentUser follows the role on the production of projectId', () => {
      const done = {
        id: 's3',
        name: 'Done',
        is_client_allowed: false,
        is_artist_allowed: false
      }
      const roles = { p2: 'user', p3: 'admin', p4: 'manager' }
      const rootGetters = {
        currentUserRoleForProduction: productionId =>
          roles[productionId] || 'supervisor',
        getProductionTaskStatuses: () => [...statuses, done],
        productionMap: new Map()
      }
      const statusIdsOf = (projectId, rootState = {}) =>
        store.getters
          .getTaskStatusForCurrentUser({}, {}, rootState, rootGetters)(projectId)
          .map(status => status.id)

      expect(statusIdsOf('p1')).toEqual(['s1', 's2', 's3'])
      expect(statusIdsOf('p2')).toEqual(['s1', 's2'])
      expect(statusIdsOf('p3')).toEqual(['s1', 's2', 's3'])
      expect(statusIdsOf('p4')).toEqual(['s1', 's2', 's3'])
      expect(statusIdsOf(null, { route: { params: { production_id: 'p2' } } }))
        .toEqual(['s1', 's2'])
    })

    // The edit form of a concept comment gives no production.
    test('getTaskStatusForCurrentUser takes the production of the route without projectId', () => {
      const conceptStatuses = statuses.map(status => ({
        ...status,
        for_concept: true
      }))
      const result = store.getters.getTaskStatusForCurrentUser(
        {},
        { taskStatuses: conceptStatuses },
        { route: { params: { production_id: 'p1' } } },
        clientGetters(production)
      )(null, true)
      expect(result.map(s => s.id)).toEqual(['s1'])
    })

    test('getTaskStatusForCurrentUser lists the statuses of projectId, or of the route production without it', () => {
      const rootGetters = {
        currentUserRoleForProduction: () => 'supervisor',
        getProductionTaskStatuses: productionId =>
          ({ p1: [statuses[0]], p2: [statuses[1]] })[productionId] || statuses,
        productionMap: new Map()
      }
      const statusIdsOf = projectId =>
        store.getters
          .getTaskStatusForCurrentUser(
            {},
            {},
            { route: { params: { production_id: 'p1' } } },
            rootGetters
          )(projectId)
          .map(s => s.id)

      expect(statusIdsOf('')).toEqual(['s1'])
      expect(statusIdsOf('p2')).toEqual(['s2'])
    })

    test('clients fall back to the studio value without override', () => {
      const result = store.getters.taskStatusForCurrentUser(
        {},
        {},
        {},
        clientGetters({ id: 'p3' })
      )
      expect(result.map(s => s.id)).toEqual(['s2'])
    })

    // A task can hold a new status that the map has not loaded yet.
    test('isTaskStatusAllowedForCurrentUser refuses an artist or a client an unknown status', () => {
      const allowedFor = role =>
        store.getters.isTaskStatusAllowedForCurrentUser(
          {},
          {},
          {},
          {
            ...clientGetters(production),
            currentUserRoleForProduction: () => role
          }
        )('p1', undefined)

      expect(allowedFor('client')).toBe(false)
      expect(allowedFor('user')).toBe(false)
    })
  })

  describe('mutations', () => {
    const loadDefaults = () => {
      const state = {}
      store.mutations[LOAD_TASK_STATUSES_END](state, [
        { id: 't1', name: 'Todo', is_default: true, for_concept: false },
        { id: 'c1', name: 'Neutral', is_default: true, for_concept: true },
        { id: 't2', name: 'Ready', is_default: false, for_concept: false }
      ])
      return state
    }
    const defaults = state =>
      state.taskStatuses.filter(s => s.is_default).map(s => s.id)

    test('a new task default keeps the concept default', () => {
      const state = loadDefaults()
      store.mutations[EDIT_TASK_STATUS_END](state, {
        id: 't2',
        name: 'Ready',
        is_default: true,
        for_concept: false
      })
      expect(defaults(state).sort()).toEqual(['c1', 't2'])
    })

    test('a new concept default keeps the task default', () => {
      const state = loadDefaults()
      store.mutations[EDIT_TASK_STATUS_END](state, {
        id: 'c2',
        name: 'Approved',
        is_default: true,
        for_concept: true
      })
      expect(defaults(state).sort()).toEqual(['c2', 't1'])
    })
  })
})
