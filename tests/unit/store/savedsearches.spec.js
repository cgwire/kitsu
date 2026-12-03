// @vitest-environment node

import { vi } from 'vitest'
import { computed } from 'vue'
import { createStore } from 'vuex'

vi.mock('@/store', () => ({ default: {} }))

vi.mock('@/store/api/client', () => ({
  default: {
    pdel: vi.fn(),
    pget: vi.fn(),
    ppost: vi.fn(),
    pput: vi.fn()
  }
}))

import client from '@/store/api/client'
import breakdownStore from '@/store/modules/breakdown'
import editsStore from '@/store/modules/edits'
import episodesStore from '@/store/modules/episodes'
import peopleStore from '@/store/modules/people'
import sequencesStore from '@/store/modules/sequences'
import shotsStore from '@/store/modules/shots'
import tasksStore from '@/store/modules/tasks'
import userStore from '@/store/modules/user'
import {
  LOAD_ASSETS_END,
  LOAD_EDITS_END,
  LOAD_PEOPLE_END,
  LOAD_PERSON_TASKS_END,
  LOAD_SEQUENCES_END,
  LOAD_SHOTS_END,
  LOAD_USER_FILTER_GROUPS_END,
  LOAD_USER_FILTERS_END,
  RESET_ALL,
  SET_EPISODES_WITH_TASKS,
  USER_LOAD_TODOS_END
} from '@/store/mutation-types'

const production = { id: 'p1' }
const names = list => list.map(({ name }) => name)
const search = (name, fields) => ({ name, search_query: name, ...fields })

// A list load reads the lists of the user store before its requests:
// readLists stands for that early read.
const loadShots = (store, readLists = store.getters) =>
  store.commit(LOAD_SHOTS_END, {
    production,
    shots: [],
    userFilters: readLists.userFilters,
    userFilterGroups: readLists.userFilterGroups,
    taskMap: new Map(),
    taskTypeMap: new Map(),
    personMap: new Map(),
    episodeMap: new Map(),
    sequenceMap: new Map()
  })

const loadBreakdown = store =>
  store.commit(LOAD_ASSETS_END, {
    production,
    userFilters: store.getters.userFilters,
    userFilterGroups: store.getters.userFilterGroups
  })

// Each list takes its searches from the user store when it loads, and holds
// an array of its own while its production has none there.
const lists = [
  {
    name: 'Shots',
    modules: { shots: shotsStore },
    listType: 'shot',
    queries: 'shotSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('saveShotSearch', search(...fields)),
    remove: (store, query) => store.dispatch('removeShotSearch', query),
    load: loadShots
  },
  {
    name: 'Edits',
    modules: { edits: editsStore },
    listType: 'edit',
    queries: 'editSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('saveEditSearch', search(...fields)),
    remove: (store, query) => store.dispatch('removeEditSearch', query),
    load: store =>
      store.commit(LOAD_EDITS_END, {
        production,
        edits: [],
        userFilters: store.getters.userFilters,
        taskMap: new Map(),
        taskTypeMap: new Map(),
        personMap: new Map()
      })
  },
  {
    name: 'Sequences',
    modules: { sequences: sequencesStore },
    listType: 'sequence',
    queries: 'sequenceSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('saveSequenceSearch', search(...fields)),
    remove: (store, query) => store.dispatch('removeSequenceSearch', query),
    load: store =>
      store.commit(LOAD_SEQUENCES_END, {
        sequences: [],
        episodeMap: new Map(),
        production,
        userFilters: store.getters.userFilters
      })
  },
  {
    name: 'Episodes',
    modules: { episodes: episodesStore },
    listType: 'episode',
    queries: 'episodeSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('saveEpisodeSearch', search(...fields)),
    remove: (store, query) => store.dispatch('removeEpisodeSearch', query),
    load: store =>
      store.commit(SET_EPISODES_WITH_TASKS, {
        production,
        episodes: [],
        routeEpisodeId: null,
        personMap: new Map(),
        userFilters: store.getters.userFilters,
        taskMap: new Map(),
        taskTypeMap: new Map(),
        taskStatusMap: new Map()
      })
  },
  {
    name: 'Breakdown',
    modules: { breakdown: breakdownStore },
    listType: 'breakdown',
    queries: 'breakdownSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('saveBreakdownSearch', search(...fields)),
    remove: (store, query) => store.dispatch('removeBreakdownSearch', query),
    load: loadBreakdown
  },
  {
    name: 'Task type',
    modules: { tasks: tasksStore },
    listType: 'task',
    queries: 'taskSearchQueries',
    save: (store, name, fields) =>
      store.dispatch('saveTaskSearch', {
        ...search(name, fields),
        entity_type: 'Shot'
      }),
    remove: (store, query) => store.dispatch('removeTaskSearch', query),
    // read from the user store: no load refreshes them
    load: () => {}
  },
  {
    name: 'People',
    modules: { people: peopleStore },
    listType: 'people',
    key: 'all',
    queries: 'peopleSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('savePeopleSearch', search(...fields)),
    remove: (store, query) => store.dispatch('removePeopleSearch', query),
    load: store =>
      store.commit(LOAD_PEOPLE_END, {
        people: [],
        userFilters: store.getters.userFilters
      })
  },
  {
    name: 'Person tasks',
    modules: { people: peopleStore },
    listType: 'persontasks',
    key: 'all',
    queries: 'personTaskSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('savePersonTasksSearch', search(...fields)),
    remove: (store, query) =>
      store.dispatch('removePersonTasksSearch', query),
    load: store =>
      store.commit(LOAD_PERSON_TASKS_END, {
        personId: 'person-1',
        tasks: [],
        userFilters: store.getters.userFilters,
        taskTypeMap: new Map()
      })
  },
  {
    name: 'My tasks',
    modules: {},
    listType: 'todos',
    key: 'all',
    queries: 'todoSearchQueries',
    save: (store, ...fields) =>
      store.dispatch('saveTodoSearch', search(...fields)),
    remove: (store, query) => store.dispatch('removeTodoSearch', query),
    load: store =>
      store.commit(USER_LOAD_TODOS_END, {
        tasks: [],
        userFilters: store.getters.userFilters,
        taskTypeMap: new Map()
      })
  }
]

const buildStore = modules =>
  createStore({
    modules: { ...modules, user: userStore },
    getters: { currentProduction: () => production }
  })

beforeEach(() => {
  Object.values(client).forEach(fn => fn.mockReset())
  userStore.state.userFilters = {}
  userStore.state.userFilterGroups = {}
})

describe.each(lists)(
  '$name list, saved searches',
  ({ key = production.id, listType, load, modules, queries, remove, save }) => {
    const savedSearch = (id, name) => ({
      id,
      name,
      list_type: listType,
      project_id: key === 'all' ? null : key
    })

    test('keeps the first search of a production across a load', async () => {
      const store = buildStore(modules)
      load(store)
      client.ppost.mockResolvedValueOnce(savedSearch('f1', 'wip'))

      await save(store, 'wip')
      expect(names(store.getters[queries])).toEqual(['wip'])
      load(store)

      expect(names(store.getters[queries])).toEqual(['wip'])
    })

    test('keeps a removed search out of the next load', async () => {
      const store = buildStore(modules)
      load(store)
      client.ppost.mockResolvedValueOnce(savedSearch('f1', 'wip'))
      client.pdel.mockResolvedValueOnce()

      await save(store, 'wip')
      await remove(store, store.getters[queries][0])
      expect(store.getters[queries]).toEqual([])
      load(store)

      expect(store.getters[queries]).toEqual([])
    })

    // The list then shares the array of the user store.
    test('lists a search once in a production that has some', async () => {
      userStore.state.userFilters = {
        [listType]: { [key]: [savedSearch('f1', 'done')] }
      }
      const store = buildStore(modules)
      load(store)
      client.ppost.mockResolvedValueOnce(savedSearch('f2', 'wip'))

      await save(store, 'wip')
      load(store)

      expect(names(store.getters[queries])).toEqual(['done', 'wip'])
    })

    test('saves all that the search filter modal asks for', async () => {
      const store = buildStore(modules)
      load(store)
      client.ppost.mockResolvedValueOnce(savedSearch('f1', 'mine'))

      await save(store, 'mine', {
        search_query: 'anim=wip',
        is_shared: true,
        search_filter_group_id: 'g1',
        department_id: 'd1'
      })

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/data/user/filters',
        expect.objectContaining({
          list_type: listType,
          name: 'mine',
          query: 'anim=wip',
          is_shared: true,
          search_filter_group_id: 'g1',
          department_id: 'd1'
        })
      )
    })

    // Two searches can share a name, in different filter groups.
    test('saves a name the list already holds', async () => {
      const store = buildStore(modules)
      load(store)
      client.ppost
        .mockResolvedValueOnce(savedSearch('f1', 'wip'))
        .mockResolvedValueOnce(savedSearch('f2', 'wip'))

      await save(store, 'wip')
      await save(store, 'wip', { search_filter_group_id: 'g1' })

      expect(store.getters[queries].map(({ id }) => id)).toEqual(['f1', 'f2'])
    })

    // Two searches can share a name, in different filter groups.
    test('removes only the search asked for', async () => {
      userStore.state.userFilters = {
        [listType]: {
          [key]: [
            { ...savedSearch('f1', 'wip'), search_filter_group_id: 'g1' },
            savedSearch('f2', 'wip')
          ]
        }
      }
      const store = buildStore(modules)
      load(store)
      client.pdel.mockResolvedValueOnce()

      await remove(store, store.getters[queries][1])

      expect(store.getters[queries].map(({ id }) => id)).toEqual(['f1'])
    })

    // The settings pages reload the context, and the list can outlive that:
    // a page with its rows in cache does not load them again on its return.
    describe('through a reload of the context', () => {
      const reloadContext = (store, name) =>
        store.commit(LOAD_USER_FILTERS_END, {
          [listType]: { [key]: [savedSearch('f1', name)] }
        })

      beforeEach(() => {
        userStore.state.userFilters = {
          [listType]: { [key]: [savedSearch('f1', 'wip')] }
        }
      })

      test('follows a later edit', async () => {
        const store = buildStore(modules)
        load(store)
        reloadContext(store, 'wip')
        client.pput.mockResolvedValueOnce()

        await store.dispatch('updateSearchFilter', { id: 'f1', name: 'mine' })

        expect(names(store.getters[queries])).toEqual(['mine'])
      })

      test('takes the values of the reload', () => {
        const store = buildStore(modules)
        load(store)

        reloadContext(store, 'renamed elsewhere')

        expect(names(store.getters[queries])).toEqual(['renamed elsewhere'])
      })

      test('drops a search deleted from another tab', () => {
        const store = buildStore(modules)
        load(store)

        store.commit(LOAD_USER_FILTERS_END, { [listType]: { [key]: [] } })

        expect(store.getters[queries]).toEqual([])
      })

      // Zou leaves out a list that has no search left.
      test('drops the last search of a list the reload leaves out', () => {
        const store = buildStore(modules)
        load(store)

        store.commit(LOAD_USER_FILTERS_END, {})

        expect(store.getters[queries]).toEqual([])
      })

      test('lists a search saved from another tab', () => {
        const store = buildStore(modules)
        load(store)

        store.commit(LOAD_USER_FILTERS_END, {
          [listType]: {
            [key]: [savedSearch('f1', 'wip'), savedSearch('f2', 'retake')]
          }
        })

        expect(names(store.getters[queries])).toEqual(['wip', 'retake'])
      })

      test('follows a second reload', () => {
        const store = buildStore(modules)
        load(store)

        store.commit(LOAD_USER_FILTERS_END, {})
        store.commit(LOAD_USER_FILTERS_END, {
          [listType]: { [key]: [savedSearch('f2', 'retake')] }
        })

        expect(names(store.getters[queries])).toEqual(['retake'])
      })

      // A page shows its list through a computed, which a change made out of
      // reach of the reactivity would leave on its first value.
      test('updates a computed over the list', () => {
        const store = buildStore(modules)
        load(store)
        const shown = computed(() => names(store.getters[queries]))
        expect(shown.value).toEqual(['wip'])

        store.commit(LOAD_USER_FILTERS_END, {})
        expect(shown.value).toEqual([])

        store.commit(LOAD_USER_FILTERS_END, {
          [listType]: { [key]: [savedSearch('f2', 'retake')] }
        })
        expect(shown.value).toEqual(['retake'])
      })
    })

    // The list holds the array the user store adds for that production.
    describe('from a production without searches at its load', () => {
      test('drops a search saved then deleted from another tab', async () => {
        const store = buildStore(modules)
        load(store)
        client.ppost.mockResolvedValueOnce(savedSearch('f1', 'wip'))
        await save(store, 'wip')

        store.commit(LOAD_USER_FILTERS_END, {})

        expect(store.getters[queries]).toEqual([])
      })

      test('lists a search saved from another tab', () => {
        const store = buildStore(modules)
        load(store)

        store.commit(LOAD_USER_FILTERS_END, {
          [listType]: { [key]: [savedSearch('f2', 'retake')] }
        })

        expect(names(store.getters[queries])).toEqual(['retake'])
      })
    })

    test('lists once a search a reload listed before its save answered', async () => {
      const store = buildStore(modules)
      load(store)
      let answer
      client.ppost.mockReturnValueOnce(
        new Promise(resolve => {
          answer = resolve
        })
      )

      const saving = save(store, 'wip')
      store.commit(LOAD_USER_FILTERS_END, {
        [listType]: { [key]: [savedSearch('f1', 'wip')] }
      })
      answer(savedSearch('f1', 'wip'))
      await saving

      expect(names(store.getters[queries])).toEqual(['wip'])
    })
  }
)

describe.each([
  {
    name: 'Shots',
    modules: { shots: shotsStore },
    listType: 'shot',
    groups: 'shotSearchFilterGroups',
    saveGroup: 'saveShotSearchFilterGroup',
    load: loadShots
  },
  {
    name: 'Breakdown',
    modules: { breakdown: breakdownStore },
    listType: 'breakdown',
    groups: 'breakdownSearchFilterGroups',
    saveGroup: 'saveBreakdownSearchFilterGroup',
    load: loadBreakdown
  }
])('$name list, filter groups', ({
  groups,
  listType,
  load,
  modules,
  saveGroup
}) => {
  const group = (id, name) => ({ id, name, list_type: listType })

  beforeEach(() => {
    userStore.state.userFilterGroups = {
      [listType]: { [production.id]: [group('g1', 'Layout')] }
    }
  })

  test('drops a group deleted from another tab', () => {
    const store = buildStore(modules)
    load(store)

    store.commit(LOAD_USER_FILTER_GROUPS_END, {})

    expect(store.getters[groups]).toEqual([])
  })

  test('lists a group added from another tab', () => {
    const store = buildStore(modules)
    load(store)

    store.commit(LOAD_USER_FILTER_GROUPS_END, {
      [listType]: {
        [production.id]: [group('g1', 'Layout'), group('g2', 'Lighting')]
      }
    })

    expect(names(store.getters[groups])).toEqual(['Layout', 'Lighting'])
  })

  test('updates a computed over the groups', () => {
    const store = buildStore(modules)
    load(store)
    const shown = computed(() => names(store.getters[groups]))
    expect(shown.value).toEqual(['Layout'])

    store.commit(LOAD_USER_FILTER_GROUPS_END, {})
    expect(shown.value).toEqual([])

    store.commit(LOAD_USER_FILTER_GROUPS_END, {
      [listType]: { [production.id]: [group('g2', 'Lighting')] }
    })
    expect(shown.value).toEqual(['Lighting'])
  })

  test('lists a group added from another tab to a production without groups at its load', () => {
    userStore.state.userFilterGroups = {}
    const store = buildStore(modules)
    load(store)

    store.commit(LOAD_USER_FILTER_GROUPS_END, {
      [listType]: { [production.id]: [group('g2', 'Lighting')] }
    })

    expect(names(store.getters[groups])).toEqual(['Lighting'])
  })

  test('lists once a group a reload listed before its save answered', async () => {
    const store = buildStore(modules)
    load(store)
    let answer
    client.ppost.mockReturnValueOnce(
      new Promise(resolve => {
        answer = resolve
      })
    )

    const saving = store.dispatch(saveGroup, {
      name: 'Lighting',
      color: '#000000',
      is_shared: false
    })
    store.commit(LOAD_USER_FILTER_GROUPS_END, {
      [listType]: {
        [production.id]: [group('g1', 'Layout'), group('g2', 'Lighting')]
      }
    })
    answer(group('g2', 'Lighting'))
    await saving

    expect(names(store.getters[groups])).toEqual(['Layout', 'Lighting'])
  })
})

// A save that met a row deleted from another tab loads the list again.
test('loads the saved filters and groups again into the lists', async () => {
  userStore.state.userFilters = {
    shot: { p1: [{ id: 'f1', name: 'wip' }, { id: 'f2', name: 'gone' }] }
  }
  userStore.state.userFilterGroups = {
    shot: { p1: [{ id: 'g1', name: 'Layout' }] }
  }
  const store = buildStore({ shots: shotsStore })
  loadShots(store)
  const searchFilters = { shot: { p1: [{ id: 'f1', name: 'wip' }] } }
  const searchFilterGroups = {}
  client.pget.mockImplementation(path =>
    Promise.resolve(
      {
        '/api/data/user/filters': searchFilters,
        '/api/data/user/filter-groups': searchFilterGroups
      }[path]
    )
  )

  const loaded = await store.dispatch('loadUserSearchFilters')

  expect(loaded).toEqual({ searchFilters, searchFilterGroups })
  expect(names(store.getters.shotSearchQueries)).toEqual(['wip'])
  expect(store.getters.shotSearchFilterGroups).toEqual([])
})

// A task type of sequences, episodes or edits loads no asset and no shot.
test('lists the task type searches of the current production only', () => {
  userStore.state.userFilters = {
    task: {
      p1: [{ id: 'f1', name: 'wip', project_id: 'p1' }],
      p2: [{ id: 'f2', name: 'done', project_id: 'p2' }]
    }
  }
  const store = createStore({
    modules: { tasks: tasksStore, user: userStore },
    state: { production },
    getters: { currentProduction: state => state.production }
  })
  expect(names(store.getters.taskSearchQueries)).toEqual(['wip'])

  store.state.production = { id: 'p2' }
  expect(names(store.getters.taskSearchQueries)).toEqual(['done'])

  store.state.production = { id: 'p3' }
  expect(store.getters.taskSearchQueries).toEqual([])
})

test('saves a search of a task type with its entity type', async () => {
  const store = buildStore({ tasks: tasksStore })
  client.ppost.mockResolvedValueOnce({ id: 'f1', name: 'wip' })

  await store.dispatch('saveTaskSearch', {
    ...search('wip'),
    entity_type: 'Asset'
  })

  expect(client.ppost).toHaveBeenCalledWith(
    '/api/data/user/filters',
    expect.objectContaining({ list_type: 'task', entity_type: 'Asset' })
  )
})

// Zou ignores the department asked by someone who can no longer share.
describe('what Zou answers to an edit', () => {
  const rows = {
    filter: { id: 'f1', name: 'wip', department_id: 'animation' },
    group: { id: 'g1', name: 'Mine', department_id: 'animation' }
  }
  const buildSavedStore = () => {
    const filter = {
      ...rows.filter,
      search_filter_group_id: 'g1',
      is_shared: true
    }
    const group = { ...rows.group, is_shared: true }
    userStore.state.userFilters = { shot: { p1: [filter] } }
    userStore.state.userFilterGroups = { shot: { p1: [group] } }
    return buildStore({})
  }

  test('wins over the search sent', async () => {
    const store = buildSavedStore()
    client.pput.mockResolvedValueOnce({ ...rows.filter, name: 'mine' })

    await store.dispatch('updateSearchFilter', {
      id: 'f1',
      name: 'mine',
      department_id: null
    })

    expect(store.getters.userFilters.shot.p1[0]).toMatchObject({
      name: 'mine',
      department_id: 'animation'
    })
  })

  test('wins over the group sent, for its searches too', async () => {
    const store = buildSavedStore()
    client.pput.mockResolvedValueOnce({ ...rows.group, is_shared: true })

    await store.dispatch('updateSearchFilterGroup', {
      id: 'g1',
      is_shared: true,
      department_id: null
    })

    expect(store.getters.userFilterGroups.shot.p1[0].department_id).toBe(
      'animation'
    )
    expect(store.getters.userFilters.shot.p1[0].department_id).toBe('animation')
  })
})

const groupLists = [
  {
    name: 'Shots',
    modules: { shots: shotsStore },
    listType: 'shot',
    groups: 'shotSearchFilterGroups',
    save: (store, group) => store.dispatch('saveShotSearchFilterGroup', group),
    remove: (store, group) =>
      store.dispatch('removeShotSearchFilterGroup', group),
    load: loadShots
  },
  {
    name: 'Breakdown',
    modules: { breakdown: breakdownStore },
    listType: 'breakdown',
    groups: 'breakdownSearchFilterGroups',
    save: (store, group) =>
      store.dispatch('saveBreakdownSearchFilterGroup', group),
    remove: (store, group) =>
      store.dispatch('removeBreakdownSearchFilterGroup', group),
    load: loadBreakdown
  }
]

describe.each(groupLists)(
  '$name list, filter groups',
  ({ groups, listType, load, modules, remove, save }) => {
    const group = {
      name: 'Mine',
      color: '#ff0000',
      is_shared: false,
      department_id: null
    }

    test('follows a later edit through a reload of the context', async () => {
      const rows = () => ({
        [listType]: { [production.id]: [{ id: 'g1', ...group }] }
      })
      userStore.state.userFilterGroups = rows()
      const store = buildStore(modules)
      load(store)
      store.commit(LOAD_USER_FILTER_GROUPS_END, rows())
      client.pput.mockResolvedValueOnce()

      await store.dispatch('updateSearchFilterGroup', {
        id: 'g1',
        name: 'Ours'
      })

      expect(names(store.getters[groups])).toEqual(['Ours'])
    })

    test('keeps the first group of a production across a load', async () => {
      const store = buildStore(modules)
      load(store)
      client.ppost.mockResolvedValueOnce({ id: 'g1', ...group })

      await save(store, group)
      expect(names(store.getters[groups])).toEqual(['Mine'])
      load(store)

      expect(names(store.getters[groups])).toEqual(['Mine'])
    })

    test('keeps a removed group out of the next load', async () => {
      const store = buildStore(modules)
      load(store)
      client.ppost.mockResolvedValueOnce({ id: 'g1', ...group })
      client.pdel.mockResolvedValueOnce()

      await save(store, group)
      await remove(store, store.getters[groups][0])
      expect(store.getters[groups]).toEqual([])
      load(store)

      expect(store.getters[groups]).toEqual([])
    })

    test('removes only the group asked for', async () => {
      const store = buildStore(modules)
      load(store)
      client.ppost.mockResolvedValueOnce({ id: 'g1', ...group })
      client.ppost.mockResolvedValueOnce({ id: 'g2', ...group })
      client.pdel.mockResolvedValueOnce()

      await save(store, group)
      await save(store, { ...group, name: 'Other' })
      store.getters[groups][1].name = 'Mine'
      await remove(store, store.getters[groups][1])

      expect(store.getters[groups].map(({ id }) => id)).toEqual(['g1'])
    })
  }
)

// A new load of the filters can land while a list loads.
test('reaches a list whose load read the lists before a new load', () => {
  const store = buildStore({ shots: shotsStore })
  const readLists = {
    userFilters: store.getters.userFilters,
    userFilterGroups: store.getters.userFilterGroups
  }
  store.commit(LOAD_USER_FILTERS_END, {})
  store.commit(LOAD_USER_FILTER_GROUPS_END, {})
  loadShots(store, readLists)

  store.commit(LOAD_USER_FILTERS_END, {
    shot: { p1: [{ id: 'f1', name: 'retake' }] }
  })
  store.commit(LOAD_USER_FILTER_GROUPS_END, {
    shot: { p1: [{ id: 'g1', name: 'Layout' }] }
  })

  expect(names(store.getters.shotSearchQueries)).toEqual(['retake'])
  expect(names(store.getters.shotSearchFilterGroups)).toEqual(['Layout'])
})

test('starts each session on empty lists', () => {
  const store = buildStore({})
  store.commit(RESET_ALL)
  store.commit(LOAD_USER_FILTERS_END, {
    shot: { p1: [{ id: 'f1', name: 'wip' }] }
  })
  store.commit(LOAD_USER_FILTER_GROUPS_END, {
    shot: { p1: [{ id: 'g1', name: 'Layout' }] }
  })

  store.commit(RESET_ALL)

  expect(store.getters.userFilters).toEqual({})
  expect(store.getters.userFilterGroups).toEqual({})
})
