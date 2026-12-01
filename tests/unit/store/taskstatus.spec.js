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

    test('clients fall back to the studio value without override', () => {
      const result = store.getters.taskStatusForCurrentUser(
        {},
        {},
        {},
        clientGetters({ id: 'p3' })
      )
      expect(result.map(s => s.id)).toEqual(['s2'])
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
