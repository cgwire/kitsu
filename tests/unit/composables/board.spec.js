// @vitest-environment node
import { createApp, ref } from 'vue'
import { createStore } from 'vuex'

import { useBoardStatuses } from '@/composables/board'

// The board also reads their color and whether an artist may set them. They
// belong to the store: the board must not write on them.
const approved = Object.freeze({
  id: 'approved',
  name: 'Approved',
  priority: 3,
  color: '#ab26ff',
  is_artist_allowed: false
})
const done = Object.freeze({
  id: 'done',
  name: 'Done',
  priority: 3,
  color: '#22d160',
  is_artist_allowed: false
})
const retake = Object.freeze({
  id: 'retake',
  name: 'Retake',
  priority: 2,
  color: '#ff3860',
  is_artist_allowed: true
})
const todo = Object.freeze({
  id: 'todo',
  name: 'Todo',
  priority: 1,
  color: '#f5f5f5',
  is_artist_allowed: true
})
const concept = Object.freeze({
  id: 'concept',
  name: 'Concept',
  priority: 1,
  color: '#3273dc',
  is_artist_allowed: true,
  for_concept: true
})

const forArtists = { priority: null, roles_for_board: ['user', 'supervisor'] }
const forManagers = { priority: null, roles_for_board: ['manager'] }

const setup = ({
  productions = [],
  selected,
  statusesByProduction = {},
  role = 'user'
}) => {
  const productionList = ref(productions)
  const selectedProduction = ref(selected)
  const store = createStore({
    state: () => ({
      role,
      statusesByProduction,
      // The store sorts them by name.
      taskStatuses: [approved, concept, done, retake, todo]
    }),
    getters: {
      // A production without a status list of its own gets the studio
      // statuses: here in reverse name order, to see the board sort them.
      getProductionTaskStatuses: state => id =>
        state.statusesByProduction[id] || [...state.taskStatuses].reverse(),
      taskStatuses: state => state.taskStatuses,
      user: state => ({ id: 'person-1', role: state.role })
    },
    mutations: {
      update: (state, changes) => Object.assign(state, changes)
    }
  })
  const { boardStatuses, getBoardStatusesByProduction } = createApp({})
    .use(store)
    .runWithContext(() => useBoardStatuses(productionList, selectedProduction))
  return {
    boardStatuses,
    getBoardStatusesByProduction,
    productionList,
    selectedProduction,
    store
  }
}

const getIds = boardStatuses => boardStatuses.value.map(({ id }) => id)

describe('useBoardStatuses', () => {
  describe('with a selected production', () => {
    test('keeps the statuses open to the role of the user', () => {
      const selected = {
        id: 'production-1',
        task_statuses_link: {
          done: forManagers,
          retake: forArtists,
          todo: forArtists
        }
      }

      expect(getIds(setup({ selected }).boardStatuses)).toEqual([
        'todo',
        'retake'
      ])
      expect(
        getIds(setup({ selected, role: 'manager' }).boardStatuses)
      ).toEqual(['done'])
    })

    test('hides a status without a link or without board roles', () => {
      const { boardStatuses } = setup({
        selected: {
          id: 'production-1',
          task_statuses_link: {
            approved: { priority: 3, roles_for_board: [] },
            retake: { priority: 2, roles_for_board: null },
            todo: forArtists
          }
        }
      })

      expect(getIds(boardStatuses)).toEqual(['todo'])
    })

    test('shows no status for a production without links', () => {
      const { boardStatuses } = setup({ selected: { id: 'production-1' } })

      expect(boardStatuses.value).toEqual([])
    })

    test('hides a concept status open to the role of the user', () => {
      const { boardStatuses } = setup({
        selected: {
          id: 'production-1',
          task_statuses_link: { concept: forArtists, todo: forArtists }
        }
      })

      expect(getIds(boardStatuses)).toEqual(['todo'])
    })

    // The store keeps the link until the production reloads.
    test('hides a status removed from the production', () => {
      const { boardStatuses } = setup({
        selected: {
          id: 'production-1',
          task_statuses_link: { done: forArtists, todo: forArtists }
        },
        statusesByProduction: { 'production-1': [todo] }
      })

      expect(getIds(boardStatuses)).toEqual(['todo'])
    })

    test('sorts by production priority, else studio priority, then name', () => {
      const { boardStatuses } = setup({
        selected: {
          id: 'production-1',
          task_statuses_link: {
            approved: forArtists,
            done: forArtists,
            retake: { ...forArtists, priority: 4 },
            todo: forArtists
          }
        }
      })

      expect(getIds(boardStatuses)).toEqual([
        'todo',
        'approved',
        'done',
        'retake'
      ])
    })

    test('follows a change of the selected production', () => {
      const productions = [
        { id: 'production-1', task_statuses_link: { todo: forArtists } },
        { id: 'production-2', task_statuses_link: { done: forArtists } }
      ]
      const { boardStatuses, selectedProduction } = setup({
        productions,
        selected: productions[0]
      })
      expect(getIds(boardStatuses)).toEqual(['todo'])

      selectedProduction.value = productions[1]
      expect(getIds(boardStatuses)).toEqual(['done'])

      selectedProduction.value = undefined
      expect(getIds(boardStatuses)).toEqual(['todo', 'done'])
    })

    // The pages ask for each production while one is selected.
    test('gives the columns of the production asked for', () => {
      const productions = [
        { id: 'production-1', task_statuses_link: { todo: forArtists } },
        { id: 'production-2', task_statuses_link: { todo: forManagers } }
      ]
      const { getBoardStatusesByProduction } = setup({
        productions,
        selected: productions[1]
      })

      expect(getBoardStatusesByProduction(productions[0])).toEqual([todo])
      expect(getBoardStatusesByProduction(productions[1])).toEqual([])
    })

    // Kitsu reloads a production or a user edited elsewhere.
    test('follows a change of the store', () => {
      const { boardStatuses, store } = setup({
        selected: {
          id: 'production-1',
          task_statuses_link: { done: forArtists, todo: forArtists }
        },
        statusesByProduction: { 'production-1': [todo] }
      })
      expect(getIds(boardStatuses)).toEqual(['todo'])

      store.commit('update', {
        statusesByProduction: { 'production-1': [todo, done] }
      })
      expect(getIds(boardStatuses)).toEqual(['todo', 'done'])

      store.commit('update', { role: 'manager' })
      expect(boardStatuses.value).toEqual([])
    })
  })

  describe('without a selected production', () => {
    test('lists each status once with the productions that show it', () => {
      const { boardStatuses } = setup({
        productions: [
          {
            id: 'production-1',
            task_statuses_link: { retake: forArtists, todo: forArtists }
          },
          {
            id: 'production-2',
            task_statuses_link: { retake: forManagers, todo: forArtists }
          }
        ]
      })

      expect(boardStatuses.value).toEqual([
        { ...todo, productions: ['production-1', 'production-2'] },
        { ...retake, productions: ['production-1'] }
      ])
    })

    // The Person page has no production to give until its person loads.
    test('follows a change of the productions', () => {
      const { boardStatuses, productionList } = setup({ productions: [] })
      expect(boardStatuses.value).toEqual([])

      productionList.value = [
        { id: 'production-1', task_statuses_link: { todo: forArtists } }
      ]
      expect(getIds(boardStatuses)).toEqual(['todo'])
    })

    // Kitsu reloads a status edited elsewhere.
    test('follows a change of the studio statuses', () => {
      const { boardStatuses, store } = setup({
        productions: [
          {
            id: 'production-1',
            task_statuses_link: { done: forArtists, todo: forArtists }
          }
        ]
      })
      expect(getIds(boardStatuses)).toEqual(['todo', 'done'])

      store.commit('update', {
        taskStatuses: [
          approved,
          concept,
          { ...done, priority: 0 },
          retake,
          todo
        ]
      })
      expect(getIds(boardStatuses)).toEqual(['done', 'todo'])
    })

    // The pages show their Board tab when one production has a column.
    test('gives the columns of each production', () => {
      const productions = [
        { id: 'production-1', task_statuses_link: { todo: forArtists } },
        { id: 'production-2', task_statuses_link: { todo: forManagers } }
      ]
      const { getBoardStatusesByProduction } = setup({ productions })

      expect(getBoardStatusesByProduction(productions[0])).toEqual([todo])
      expect(getBoardStatusesByProduction(productions[1])).toEqual([])
    })

    test('hides the statuses no production shows', () => {
      const { boardStatuses } = setup({
        productions: [
          {
            id: 'production-1',
            task_statuses_link: {
              concept: forArtists,
              done: forManagers,
              todo: forArtists
            }
          }
        ]
      })

      expect(getIds(boardStatuses)).toEqual(['todo'])
    })

    test('keeps the name order of equal priorities', () => {
      const { boardStatuses } = setup({
        productions: [
          {
            id: 'production-1',
            task_statuses_link: { approved: forArtists, done: forArtists }
          }
        ]
      })

      expect(getIds(boardStatuses)).toEqual(['approved', 'done'])
    })

    // The productions can disagree: none of their orders applies to all.
    test('sorts by studio priority, whatever the production ones', () => {
      const { boardStatuses } = setup({
        productions: [
          {
            id: 'production-1',
            task_statuses_link: {
              done: { ...forArtists, priority: 1 },
              retake: { ...forArtists, priority: 2 },
              todo: { ...forArtists, priority: 3 }
            }
          },
          {
            id: 'production-2',
            task_statuses_link: {
              done: { ...forArtists, priority: 2 },
              retake: { ...forArtists, priority: 1 },
              todo: { ...forArtists, priority: 3 }
            }
          }
        ]
      })

      expect(getIds(boardStatuses)).toEqual(['todo', 'retake', 'done'])
    })
  })
})
