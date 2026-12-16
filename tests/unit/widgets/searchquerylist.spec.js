import {
  flushPromises,
  mount,
  RouterLinkStub,
  shallowMount
} from '@vue/test-utils'
import { h, nextTick, reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'

import { markRequestFailure } from '@/lib/errors'

import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import EditSearchFilterGroupModal from '@/components/modals/EditSearchFilterGroupModal.vue'
import EditSearchFilterModal from '@/components/modals/EditSearchFilterModal.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'

// Labels render as their locale keys.
const i18n = createI18n({
  legacy: false,
  locale: 'en',
  messages: {},
  missingWarn: false,
  fallbackWarn: false
})

const search = {
  id: 'search-1',
  name: 'wip',
  person_id: 'me',
  search_query: 'wip',
  search_filter_group_id: null,
  is_shared: false
}
const sharedSearch = { ...search, id: 'search-2', name: 'zz', is_shared: true }
const group = {
  id: 'group-1',
  name: 'Mine',
  color: '#ff3860',
  person_id: 'me',
  is_shared: false
}
const sharedGroup = { ...group, id: 'group-2', name: 'Team', is_shared: true }

const mountList = async ({
  type = 'shot',
  actions = {},
  attachTo,
  entityType,
  errorHandler,
  groups = [group],
  isAdmin = false,
  isClient = false,
  keptQueryKeys,
  productionId,
  queries = [search],
  role = 'manager',
  throughRef = false,
  url = '/',
  withRouteQuery = false
} = {}) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }]
  })
  await router.push(url)
  const store = createStore({
    getters: {
      currentProduction: () => ({ id: 'production-1' }),
      currentUserRoleForProduction: () => () => role,
      departmentMap: () => new Map(),
      isCurrentUserAdmin: () => isAdmin,
      isCurrentUserClient: () => isClient,
      isCurrentUserManager: () => isAdmin || role === 'manager',
      personMap: () => new Map(),
      user: () => ({ id: 'me' })
    },
    actions
  })
  const props = {
    type,
    queries,
    groups,
    isGroupEnabled: true,
    entityType,
    keptQueryKeys,
    productionId,
    withRouteQuery
  }
  const stubs = { RouterLink: RouterLinkStub }
  if (throughRef) {
    // A page holds the list by a template ref, which reaches only what the
    // list exposes.
    const page = { render: () => h(SearchQueryList, { ...props, ref: 'list' }) }
    return mount(page, {
      global: {
        plugins: [store, router, i18n],
        stubs: { ...stubs, EditSearchFilterModal: true }
      }
    })
  }
  return shallowMount(SearchQueryList, {
    attachTo,
    props,
    global: {
      config: errorHandler ? { errorHandler } : {},
      plugins: [store, router, i18n],
      stubs
    }
  })
}

const confirmation = wrapper => wrapper.findComponent(ConfirmModal)
const removeSearch = wrapper =>
  wrapper.find('.tag:not(.folder):not(.group) button.del').trigger('click')
const removeGroup = wrapper =>
  wrapper.find('.tag.group button.del').trigger('click')

describe('SearchQueryList, removals', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('keeps the confirmation open until the search is removed', async () => {
    let endRemoval
    const removeShotSearch = vi.fn(
      () =>
        new Promise(resolve => {
          endRemoval = resolve
        })
    )
    const wrapper = await mountList({ actions: { removeShotSearch } })

    await removeSearch(wrapper)
    await confirmation(wrapper).vm.$emit('confirm')
    await nextTick()

    expect(removeShotSearch).toHaveBeenCalledWith(expect.anything(), search)
    expect(confirmation(wrapper).props('isLoading')).toBe(true)
    endRemoval()
    await flushPromises()
    expect(confirmation(wrapper).exists()).toBe(false)
  })

  test('keeps the confirmation of a failed search removal open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountList({
      actions: { removeShotSearch: () => Promise.reject(new Error('down')) }
    })

    await removeSearch(wrapper)
    await confirmation(wrapper).vm.$emit('confirm')
    await flushPromises()

    expect(confirmation(wrapper).props()).toMatchObject({
      isError: true,
      isLoading: false,
      errorText: 'main.remove_search_query_error'
    })
    expect(console.error).toHaveBeenCalledWith(new Error('down'))
  })

  test('keeps the confirmation of a failed group removal open', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountList({
      actions: {
        removeShotSearchFilterGroup: () => Promise.reject(new Error('down'))
      }
    })

    await removeGroup(wrapper)
    await confirmation(wrapper).vm.$emit('confirm')
    await flushPromises()

    expect(confirmation(wrapper).props()).toMatchObject({
      isError: true,
      isLoading: false,
      errorText: 'main.remove_search_filter_group_error'
    })
  })

  test('opens a confirmation without the error of a failed one', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountList({
      actions: {
        removeShotSearchFilterGroup: () => Promise.reject(new Error('down'))
      }
    })
    await removeGroup(wrapper)
    await confirmation(wrapper).vm.$emit('confirm')
    await flushPromises()
    if (confirmation(wrapper).exists()) {
      await confirmation(wrapper).vm.$emit('cancel')
    }

    await removeSearch(wrapper)

    expect(confirmation(wrapper).props('isError')).toBe(false)
  })
})

// The lists whose removal action does not follow remove<Type>Search.
describe.each([
  ['allTasks', 'removeAllTasksSearch'],
  ['asset', 'removeAssetSearch'],
  ['person', 'removePersonTasksSearch'],
  ['sequenceStat', 'removeSequenceSearch'],
  ['taskType', 'removeTaskSearch'],
  ['todo', 'removeTodoSearch']
])('SearchQueryList of type %s', (type, action) => {
  test(`removes a search through ${action}`, async () => {
    const remove = vi.fn(() => Promise.resolve())
    const wrapper = await mountList({ type, actions: { [action]: remove } })

    await removeSearch(wrapper)
    await confirmation(wrapper).vm.$emit('confirm')
    await flushPromises()

    expect(remove).toHaveBeenCalledWith(expect.anything(), search)
  })
})

// The lists whose action does not follow save<Type>Search are listed too.
describe.each([
  ['allTasks', 'saveAllTasksSearch'],
  ['asset', 'saveAssetSearch'],
  ['breakdown', 'saveBreakdownSearch'],
  ['edit', 'saveEditSearch'],
  ['episode', 'saveEpisodeSearch'],
  ['people', 'savePeopleSearch'],
  ['person', 'savePersonTasksSearch'],
  ['sequence', 'saveSequenceSearch'],
  ['sequenceStat', 'saveSequenceSearch'],
  ['shot', 'saveShotSearch'],
  ['taskType', 'saveTaskSearch'],
  ['todo', 'saveTodoSearch']
])('SearchQueryList of type %s', (type, action) => {
  test(`saves a new search through ${action}`, async () => {
    const save = vi.fn(() => Promise.resolve())
    const wrapper = await mountList({ type, actions: { [action]: save } })

    wrapper.vm.addSearch('anim=wip')
    await nextTick()
    wrapper
      .findComponent(EditSearchFilterModal)
      .vm.$emit('confirm', { id: null, name: 'mine' })
    await flushPromises()

    expect(save.mock.calls[0][1]).toEqual({
      id: null,
      name: 'mine',
      entity_type: null
    })
  })
})

describe('SearchQueryList, additions', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const addSearch = async (wrapper, searchQuery = 'anim=wip') => {
    wrapper.vm.addSearch(searchQuery)
    await nextTick()
    return wrapper.findComponent(EditSearchFilterModal)
  }

  test('opens the search filter modal for a page holding the list', async () => {
    const wrapper = await mountList({ throughRef: true })

    wrapper.vm.$refs.list.addSearch('anim=wip')
    await nextTick()

    expect(
      wrapper.findComponent(EditSearchFilterModal).props('searchQueryToEdit')
    ).toEqual({ name: 'anim=wip', search_query: 'anim=wip' })
  })

  test('opens the search filter modal on the search', async () => {
    const wrapper = await mountList()

    const modal = await addSearch(wrapper)

    expect(modal.props('searchQueryToEdit')).toEqual({
      name: 'anim=wip',
      search_query: 'anim=wip'
    })
  })

  test('closes the modal once the search is saved', async () => {
    let endSave
    const saveShotSearch = vi.fn(
      () =>
        new Promise(resolve => {
          endSave = resolve
        })
    )
    const wrapper = await mountList({ actions: { saveShotSearch } })

    const modal = await addSearch(wrapper)
    modal.vm.$emit('confirm', { name: 'mine' })
    await nextTick()

    expect(modal.props('isLoading')).toBe(true)
    endSave()
    await flushPromises()
    expect(wrapper.findComponent(EditSearchFilterModal).exists()).toBe(false)
  })

  test('keeps the modal open on a failed save', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountList({
      actions: { saveShotSearch: () => Promise.reject(new Error('down')) }
    })

    const modal = await addSearch(wrapper)
    modal.vm.$emit('confirm', { name: 'mine' })
    await flushPromises()

    expect(modal.props('isError')).toBe(true)
    expect(console.error).toHaveBeenCalledWith(new Error('down'))
  })

  test('opens without the error of a failed save', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountList({
      actions: { saveShotSearch: () => Promise.reject(new Error('down')) }
    })
    const modal = await addSearch(wrapper)
    modal.vm.$emit('confirm', { name: 'mine' })
    await flushPromises()
    await modal.vm.$emit('cancel')

    const reopened = await addSearch(wrapper)

    expect(reopened.props('isError')).toBe(false)
    expect(console.error).toHaveBeenCalledWith(new Error('down'))
  })

  test('tells the modal the searches of the list', async () => {
    const wrapper = await mountList({ queries: [search, sharedSearch] })

    const modal = await addSearch(wrapper)

    expect(modal.props('queries').map(({ id }) => id)).toEqual([
      'search-1',
      'search-2'
    ])
  })

  // A client does not see the shared ones: their names stay free.
  test('tells the modal only the searches a client sees', async () => {
    const wrapper = await mountList({
      isClient: true,
      queries: [search, sharedSearch]
    })

    const modal = await addSearch(wrapper)

    expect(modal.props('queries').map(({ id }) => id)).toEqual(['search-1'])
  })

  test('tells the group modal the groups of the list', async () => {
    const wrapper = await mountList({ groups: [group, sharedGroup] })

    await wrapper.find('.tag.folder').trigger('click')

    expect(
      wrapper
        .findComponent(EditSearchFilterGroupModal)
        .props('groups')
        .map(({ id }) => id)
    // the shared one first, as the list shows them
    ).toEqual(['group-2', 'group-1'])
  })

  test('saves a search with the entity type of its list', async () => {
    const saveTaskSearch = vi.fn(() => Promise.resolve())
    const wrapper = await mountList({
      type: 'taskType',
      actions: { saveTaskSearch },
      entityType: 'Asset'
    })

    const modal = await addSearch(wrapper)
    modal.vm.$emit('confirm', { name: 'mine' })
    await flushPromises()

    expect(saveTaskSearch.mock.calls[0][1].entity_type).toBe('Asset')
  })
})

describe('SearchQueryList, links', () => {
  const lastLink = wrapper =>
    wrapper.findAllComponents(RouterLinkStub).at(-1).props('to')
  const pageSearch = wrapper =>
    wrapper.vm.$router.currentRoute.value.query.search

  // The store edits a search in place, as UPDATE_USER_FILTER does: neither the
  // number of searches nor the route changes.
  const mountEditableList = async url => {
    const queries = reactive([{ ...search, search_query: 'old' }])
    const wrapper = await mountList({
      queries,
      url,
      actions: {
        updateSearchFilter: (_, searchFilter) => {
          Object.assign(queries[0], searchFilter)
        }
      }
    })
    await flushPromises()
    return wrapper
  }
  const editQuery = async (wrapper, searchQuery) => {
    await wrapper
      .find('.tag:not(.folder):not(.group) button.edit')
      .trigger('click')
    wrapper
      .findComponent(EditSearchFilterModal)
      .vm.$emit('confirm', { id: search.id, search_query: searchQuery })
    await flushPromises()
  }
  const clickTag = async wrapper => {
    await wrapper.find('.tag:not(.folder):not(.group)').trigger('click')
    await flushPromises()
  }

  test('links a search to its query', async () => {
    const wrapper = await mountEditableList('/')

    expect(lastLink(wrapper).query.search).toBe('old')
  })

  test('links a search added to the list', async () => {
    const queries = reactive([search])
    const wrapper = await mountList({ queries })
    await flushPromises()

    queries.push({
      ...search,
      id: 'search-3',
      name: 'zz',
      search_query: 'added'
    })
    await flushPromises()

    expect(lastLink(wrapper).query.search).toBe('added')
  })

  test('links an edited search to its new query', async () => {
    const wrapper = await mountEditableList('/')

    await editQuery(wrapper, 'new')

    expect(lastLink(wrapper).query.search).toBe('new')
  })

  test('runs the new query of an edited search', async () => {
    const wrapper = await mountEditableList('/?search=other')
    await editQuery(wrapper, 'new')

    await clickTag(wrapper)

    expect(pageSearch(wrapper)).toBe('new')
  })

  // The old link leads to the page as it is: the click would do nothing.
  test('runs the new query of a search edited on its old one', async () => {
    const wrapper = await mountEditableList('/?search=old')
    await editQuery(wrapper, 'new')

    await clickTag(wrapper)

    expect(pageSearch(wrapper)).toBe('new')
  })
})

// A page whose filters all live in its URL query saves that query whole.
describe('SearchQueryList, searches of the page query', () => {
  const pageSearch = { ...search, search_query: 'task_type_id=type-1' }
  const url = '/?project_id=production-1&view=burndown'
  const addButton = wrapper => wrapper.find('.tag.add')
  const modal = wrapper => wrapper.findComponent(EditSearchFilterModal)
  const mountPageList = async (options = {}) => {
    const wrapper = await mountList({
      queries: [pageSearch],
      url,
      withRouteQuery: true,
      ...options
    })
    await flushPromises()
    return wrapper
  }

  test('offers no such saving to a list of text searches', async () => {
    const wrapper = await mountList({ url })

    expect(addButton(wrapper).exists()).toBe(false)
  })

  test('names the query of the page in the modal', async () => {
    const wrapper = await mountPageList()

    await addButton(wrapper).trigger('click')

    expect(modal(wrapper).props('isQueryEditable')).toBe(false)
    expect(modal(wrapper).props('searchQueryToEdit')).toEqual({
      name: '',
      search_query: 'project_id=production-1&view=burndown'
    })
  })

  test('saves nothing while the page has no filter', async () => {
    const wrapper = await mountPageList({ url: '/' })

    expect(addButton(wrapper).attributes('aria-disabled')).toBe('true')
    await addButton(wrapper).trigger('click')
    expect(modal(wrapper).exists()).toBe(false)
  })

  test('keeps the query of a saved search out of its modal', async () => {
    const wrapper = await mountPageList()

    await wrapper
      .find('.tag:not(.folder):not(.group) button.edit')
      .trigger('click')

    expect(modal(wrapper).props('isQueryEditable')).toBe(false)
  })

  // The filters the search leaves unset must not stay from the page.
  test('links a search to its query in place of the one of the page', async () => {
    const wrapper = await mountPageList()
    const link = wrapper.findAllComponents(RouterLinkStub).at(-1)

    expect(link.props('to').query).toEqual({ task_type_id: 'type-1' })
  })

  test('runs its query', async () => {
    const wrapper = await mountPageList()

    await wrapper.find('.tag:not(.folder):not(.group)').trigger('click')
    await flushPromises()

    expect(wrapper.vm.$router.currentRoute.value.query).toEqual({
      task_type_id: 'type-1'
    })
  })

  // Nothing else on a phone leaves a search: its reset button is hidden.
  test('leaves the query of the search the page runs', async () => {
    const wrapper = await mountPageList({ url: '/?task_type_id=type-1' })

    await wrapper.find('.tag.active').trigger('click')
    await flushPromises()

    expect(wrapper.vm.$router.currentRoute.value.query).toEqual({})
  })

  // In a browser the push of the link lands before its click reaches the
  // tag: the tag must not take it for a second click and leave the search.
  test('stays on the search its link just opened', async () => {
    const wrapper = await mountPageList()
    const link = wrapper.findAllComponents(RouterLinkStub).at(-1)

    await wrapper.vm.$router.push(link.props('to'))
    await link.trigger('click')
    await flushPromises()

    expect(wrapper.vm.$router.currentRoute.value.query).toEqual({
      task_type_id: 'type-1'
    })
  })

  test('links the search the page runs to the page without its query', async () => {
    const wrapper = await mountPageList({ url: '/?task_type_id=type-1' })
    const link = wrapper.find('.tag.active').findComponent(RouterLinkStub)

    expect(link.props('to').query).toEqual({})
  })

  test('marks the search the page runs, whatever the order', async () => {
    const both = {
      ...pageSearch,
      id: 'search-2',
      search_query: 'task_type_id=type-1&project_id=production-1'
    }
    const wrapper = await mountPageList({
      queries: [pageSearch, both],
      url: '/?project_id=production-1&task_type_id=type-1'
    })
    const tags = () => wrapper.findAll('.tag:not(.folder):not(.group)')

    expect(tags().map(tag => tag.classes('active'))).toEqual([false, true])

    await wrapper.vm.$router.push('/?task_type_id=type-1')
    await flushPromises()

    expect(tags().map(tag => tag.classes('active'))).toEqual([true, false])
  })

  // Concepts keeps its folder and its selection in its query, next to its
  // filters: a search neither holds nor changes them.
  describe('with query keys it leaves alone', () => {
    const keptQueryKeys = ['folder', 'concept-id']
    const tag = wrapper => wrapper.find('.tag:not(.folder):not(.group)')

    test('saves the query without them', async () => {
      const wrapper = await mountPageList({
        keptQueryKeys,
        url: '/?folder=folder-1&project_id=production-1&concept-id=concept-1'
      })

      await addButton(wrapper).trigger('click')

      expect(modal(wrapper).props('searchQueryToEdit').search_query).toBe(
        'project_id=production-1'
      )
    })

    test('saves nothing while the page holds only them', async () => {
      const wrapper = await mountPageList({
        keptQueryKeys,
        url: '/?folder=folder-1'
      })

      expect(addButton(wrapper).attributes('aria-disabled')).toBe('true')
    })

    test('runs its query and keeps them', async () => {
      const wrapper = await mountPageList({
        keptQueryKeys,
        url: '/?folder=folder-1&view=burndown'
      })

      await tag(wrapper).trigger('click')
      await flushPromises()

      expect(wrapper.vm.$router.currentRoute.value.query).toEqual({
        folder: 'folder-1',
        task_type_id: 'type-1'
      })
    })

    test('leaves its query and keeps them', async () => {
      const wrapper = await mountPageList({
        keptQueryKeys,
        url: '/?folder=folder-1&task_type_id=type-1'
      })

      await tag(wrapper).trigger('click')
      await flushPromises()

      expect(wrapper.vm.$router.currentRoute.value.query).toEqual({
        folder: 'folder-1'
      })
    })

    test('marks the search the page runs, whatever they hold', async () => {
      const wrapper = await mountPageList({
        keptQueryKeys,
        url: '/?folder=folder-1&task_type_id=type-1'
      })

      expect(tag(wrapper).classes('active')).toBe(true)
    })
  })
})

// The list cuts a long name.
describe('SearchQueryList, tooltips', () => {
  const tag = wrapper => wrapper.find('.tag:not(.folder):not(.group)')

  test('gives the whole name of a search', async () => {
    const wrapper = await mountList()

    expect(tag(wrapper).attributes('title')).toBe('wip')
  })

  test('adds who shared a search', async () => {
    const wrapper = await mountList({ queries: [sharedSearch] })

    expect(tag(wrapper).attributes('title')).toBe('zz\nmain.shared_by')
  })

  test('gives the whole name of a group', async () => {
    const wrapper = await mountList()

    expect(wrapper.find('.tag.group .filter-label').attributes('title')).toBe(
      'Mine'
    )
  })
})

describe('SearchQueryList, group buttons', () => {
  // A group holds the edit and delete buttons of the edit mode, and the
  // filters it lists when open: their names would join its own.
  test('names a group after itself alone', async () => {
    const held = { ...search, search_filter_group_id: group.id }
    const wrapper = await mountList({ queries: [held] })
    await wrapper.find('.tag.folder[title="main.edit_mode_on"]').trigger('click')
    await wrapper.find('.tag.group').trigger('click')
    const tag = wrapper.find('.tag.group')

    expect(tag.classes()).toContain('is-editing')
    expect(tag.find('.group-header button.edit').exists()).toBe(true)
    expect(tag.find('.group-list .filter-label').text()).toBe('wip')
    expect(tag.attributes('aria-label')).toBe('Mine')
  })

  test('tells whether a group is open', async () => {
    const wrapper = await mountList({ groups: [group, sharedGroup] })
    const tags = () => wrapper.findAll('.tag.group')
    const expanded = () => tags().map(tag => tag.attributes('aria-expanded'))
    expect(expanded()).toEqual(['false', 'false'])

    await tags()[0].trigger('click')
    expect(tags()[0].find('.group-list').exists()).toBe(true)
    expect(expanded()).toEqual(['true', 'false'])

    await tags()[1].trigger('click')
    expect(expanded()).toEqual(['false', 'true'])

    await tags()[1].trigger('keydown', { key: 'Enter' })
    expect(expanded()).toEqual(['false', 'false'])
  })

  test.each([
    ['Enter', 'Enter'],
    ['Space', ' ']
  ])('opens a group with %s pressed on it', async (_, key) => {
    const wrapper = await mountList()
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true
    })

    wrapper.find('.tag.group').element.dispatchEvent(event)
    await nextTick()

    expect(event.defaultPrevented).toBe(true)
    expect(wrapper.find('.tag.group').attributes('aria-expanded')).toBe('true')
  })

  // The group answers only the keys pressed on itself, and leaves the others
  // to the filters and buttons it holds. In a browser, the click that Enter
  // fires on a filter then closes the group, as a mouse click does: jsdom
  // fires none, so the group stays open here.
  test.each([
    ['Enter on a filter', '.group-list .filter-name', 'Enter'],
    ['Enter on the edit button of a filter', '.group-list button.edit', 'Enter'],
    ['Enter on its edit button', '.group-header button.edit', 'Enter'],
    ['Space on its edit button', '.group-header button.edit', ' ']
  ])('leaves %s to the browser', async (_, selector, key) => {
    const held = { ...search, search_filter_group_id: group.id }
    const wrapper = await mountList({ queries: [held] })
    await wrapper.find('.tag.folder[title="main.edit_mode_on"]').trigger('click')
    await wrapper.find('.tag.group').trigger('click')
    const event = new KeyboardEvent('keydown', {
      key,
      bubbles: true,
      cancelable: true
    })

    wrapper.find(`.tag.group ${selector}`).element.dispatchEvent(event)
    await nextTick()

    expect(event.defaultPrevented).toBe(false)
    expect(wrapper.find('.tag.group').attributes('aria-expanded')).toBe('true')
  })

  // Applying a filter closes its group: the focus, which the filter held,
  // goes back to the group instead of falling to the page.
  test('gives the focus back to a group closed by one of its filters', async () => {
    const held = { ...search, search_filter_group_id: group.id }
    const wrapper = await mountList({
      attachTo: document.body,
      queries: [held]
    })
    onTestFinished(() => wrapper.unmount())
    await wrapper.find('.tag.group').trigger('click')
    // The stub renders its link without href: a tabindex makes it focusable,
    // as the real link is.
    const link = wrapper.find('.tag.group .filter-name')
    link.element.tabIndex = 0
    link.element.focus()
    expect(document.activeElement).toBe(link.element)

    await link.trigger('click')
    await flushPromises()

    expect(wrapper.find('.tag.group .group-list').exists()).toBe(false)
    expect(document.activeElement).toBe(wrapper.find('.tag.group').element)
  })

  test('leaves the focus on a button of its header when it closes', async () => {
    const held = { ...search, search_filter_group_id: group.id }
    const wrapper = await mountList({
      attachTo: document.body,
      queries: [held]
    })
    onTestFinished(() => wrapper.unmount())
    await wrapper.find('.tag.folder[title="main.edit_mode_on"]').trigger('click')
    await wrapper.find('.tag.group').trigger('click')
    const edit = wrapper.find('.tag.group .group-header button.edit')
    edit.element.focus()

    await wrapper.find('.tag.group').trigger('click')
    await flushPromises()

    expect(wrapper.find('.tag.group .group-list').exists()).toBe(false)
    expect(document.activeElement).toBe(edit.element)
  })

  // A held key repeats its keydown: only the first one toggles the group.
  test('toggles a group once for a held key', async () => {
    const wrapper = await mountList()
    const press = repeat => {
      const event = new KeyboardEvent('keydown', {
        key: 'Enter',
        repeat,
        bubbles: true,
        cancelable: true
      })
      wrapper.find('.tag.group').element.dispatchEvent(event)
      return event
    }

    press(false)
    const repeated = press(true)
    await nextTick()

    expect(repeated.defaultPrevented).toBe(true)
    expect(wrapper.find('.tag.group').attributes('aria-expanded')).toBe('true')
  })
})

describe('SearchQueryList, buttons of a row', () => {
  const buttonsOf = node => [
    node.find('button.edit').exists(),
    node.find('button.del').exists()
  ]

  // A filter alone, a filter in a group, a group holding it, and an empty
  // group, all of the given owner.
  const mountRows = async (personId, isShared, who) => {
    const row = { is_shared: isShared, person_id: personId }
    const wrapper = await mountList({
      ...who,
      productionId: 'production-1',
      queries: [
        { ...search, ...row, id: 'alone', name: 'alone' },
        {
          ...search,
          ...row,
          id: 'held',
          name: 'held',
          search_filter_group_id: 'holding'
        }
      ],
      groups: [
        { ...group, ...row, id: 'holding', name: 'A' },
        { ...group, ...row, id: 'empty', name: 'B' }
      ]
    })
    const [holding, empty] = wrapper.findAll('.tag.group')
    await holding.trigger('click')
    return {
      alone: buttonsOf(
        wrapper.find('.search-queries > .tag:not(.folder):not(.group)')
      ),
      held: buttonsOf(holding.find('.group-list .tag')),
      holding: buttonsOf(holding.find('.group-header')),
      empty: buttonsOf(empty.find('.group-header'))
    }
  }

  const visible = {
    alone: [true, true],
    held: [true, true],
    // A group holding filters cannot be removed.
    holding: [true, false],
    empty: [true, true]
  }
  const hidden = {
    alone: [false, false],
    held: [false, false],
    holding: [false, false],
    empty: [false, false]
  }

  test.each([
    ['its owner, a manager', 'me', { role: 'manager' }, visible],
    ['a manager who does not own it', 'other', { role: 'manager' }, hidden],
    ['an admin who does not own it', 'other', { isAdmin: true }, visible],
    ['its owner, no longer a manager', 'me', { role: 'user' }, hidden],
    ['an artist who does not own it', 'other', { role: 'user' }, hidden]
  ])('on a shared row, for %s', async (_, personId, who, expected) => {
    expect(await mountRows(personId, true, who)).toEqual(expected)
  })

  test('on a private row, for an artist', async () => {
    expect(await mountRows('me', false, { role: 'user' })).toEqual(visible)
  })

  // A filter of someone else in a shared group turns private with the group,
  // and stays in the list of its owner until a reload.
  test.each([
    ['a manager', { role: 'manager' }, hidden],
    ['an admin', { isAdmin: true }, visible]
  ])('on a private row of someone else, for %s', async (_, who, expected) => {
    expect(await mountRows('other', false, who)).toEqual(expected)
  })

  const theirs = { is_shared: true, person_id: 'other' }
  const held = { search_filter_group_id: sharedGroup.id }

  test.each([
    ['nothing in the list', [], [], {}, false],
    ['a filter of their own', [sharedSearch], [], {}, true],
    ['a group of their own', [], [sharedGroup], {}, true],
    ['only the filter of a colleague', [{ ...sharedSearch, ...theirs }], [], {}, false],
    ['only the group of a colleague', [], [{ ...sharedGroup, ...theirs }], {}, false],
    [
      'their filter in the group of a colleague',
      [{ ...sharedSearch, ...held }],
      [{ ...sharedGroup, ...theirs }],
      {},
      true
    ],
    [
      'an admin, on the rows of others',
      [{ ...sharedSearch, ...theirs }],
      [],
      { isAdmin: true },
      true
    ],
    ['an artist, on a shared row', [{ ...sharedSearch, ...theirs }], [], { role: 'user' }, false]
  ])('the edit mode, with %s', async (_, queries, groups, who, expected) => {
    const wrapper = await mountList({
      ...who,
      groups,
      productionId: 'production-1',
      queries
    })

    expect(
      wrapper.find('.tag.folder[title="main.edit_mode_on"]').exists()
    ).toBe(expected)
  })

  test('leaves the edit mode with the last row it can change', async () => {
    const pencil = wrapper =>
      wrapper.find('.tag.folder[title="main.edit_mode_on"]')
    const theirs = { ...sharedSearch, person_id: 'other' }
    const wrapper = await mountList({ groups: [], queries: [search, theirs] })
    await pencil(wrapper).trigger('click')
    expect(pencil(wrapper).classes()).toContain('active')

    await wrapper.setProps({ queries: [theirs] })
    expect(pencil(wrapper).exists()).toBe(false)

    const saved = { ...search, id: 'search-3', name: 'new' }
    await wrapper.setProps({ queries: [saved, theirs] })
    expect(pencil(wrapper).classes()).not.toContain('active')
    expect(wrapper.find('.tag.is-editing').exists()).toBe(false)
  })
})

describe('SearchQueryList, edits', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  const editSearch = async wrapper => {
    await wrapper
      .find('.tag:not(.folder):not(.group) button.edit')
      .trigger('click')
    return wrapper.findComponent(EditSearchFilterModal)
  }

  test('saves a search in the production of its list', async () => {
    const updateSearchFilter = vi.fn()
    const wrapper = await mountList({
      actions: { updateSearchFilter },
      productionId: 'production-2'
    })

    const modal = await editSearch(wrapper)
    modal.vm.$emit('confirm', { id: search.id, name: 'renamed' })
    await flushPromises()

    expect(updateSearchFilter.mock.calls[0][1]).toEqual({
      id: search.id,
      name: 'renamed',
      project_id: 'production-2'
    })
  })

  // My Tasks, People, and Person read the searches saved out of any
  // production: one sent with the current production leaves their list.
  test('leaves a search out of any production where it is', async () => {
    const updateSearchFilter = vi.fn()
    const wrapper = await mountList({
      type: 'todo',
      actions: { updateSearchFilter }
    })

    const modal = await editSearch(wrapper)
    modal.vm.$emit('confirm', { id: search.id, name: 'renamed' })
    await flushPromises()

    expect(updateSearchFilter.mock.calls[0][1]).toEqual({
      id: search.id,
      name: 'renamed',
      project_id: null
    })
  })

  test('tells the modal the production of the list', async () => {
    const wrapper = await mountList({ productionId: 'production-2' })

    const modal = await editSearch(wrapper)

    expect(modal.props('productionId')).toBe('production-2')
  })

  test('saves a group in the production of its list', async () => {
    const updateSearchFilterGroup = vi.fn()
    const wrapper = await mountList({
      actions: { updateSearchFilterGroup },
      productionId: 'production-2'
    })

    await wrapper.find('.tag.group button.edit').trigger('click')
    wrapper
      .findComponent(EditSearchFilterGroupModal)
      .vm.$emit('confirm', { id: group.id, name: 'renamed' })
    await flushPromises()

    expect(updateSearchFilterGroup.mock.calls[0][1]).toEqual({
      id: group.id,
      name: 'renamed',
      project_id: 'production-2'
    })
  })

  test('leaves the forms of its modals as they came', async () => {
    const updateSearchFilter = vi.fn(() => Promise.resolve())
    const updateSearchFilterGroup = vi.fn(() => Promise.resolve())
    const wrapper = await mountList({
      actions: { updateSearchFilter, updateSearchFilterGroup },
      productionId: 'production-2'
    })
    const groupForm = { id: group.id, name: 'renamed' }
    const searchForm = { id: search.id, name: 'renamed' }

    await wrapper.find('.tag.group button.edit').trigger('click')
    wrapper
      .findComponent(EditSearchFilterGroupModal)
      .vm.$emit('confirm', groupForm)
    await wrapper
      .find('.tag:not(.folder):not(.group) button.edit')
      .trigger('click')
    wrapper.findComponent(EditSearchFilterModal).vm.$emit('confirm', searchForm)
    await flushPromises()

    expect(updateSearchFilter.mock.calls[0][1].project_id).toBe('production-2')
    expect(groupForm).toEqual({ id: group.id, name: 'renamed' })
    expect(searchForm).toEqual({ id: search.id, name: 'renamed' })
  })

  test('opens a search without the error of a failed save', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountList({
      actions: { updateSearchFilter: () => Promise.reject(new Error('down')) }
    })
    const modal = await editSearch(wrapper)
    modal.vm.$emit('confirm', { id: search.id })
    await flushPromises()
    expect(modal.props('isError')).toBe(true)
    await modal.vm.$emit('cancel')

    const reopened = await editSearch(wrapper)

    expect(reopened.props('isError')).toBe(false)
    expect(console.error).toHaveBeenCalledWith(new Error('down'))
  })

  test('opens a group without the error of a failed save', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountList({
      actions: {
        updateSearchFilterGroup: () => Promise.reject(new Error('down'))
      }
    })
    const editGroup = async () => {
      await wrapper.find('.tag.group button.edit').trigger('click')
      return wrapper.findComponent(EditSearchFilterGroupModal)
    }
    const modal = await editGroup()
    modal.vm.$emit('confirm', { id: group.id })
    await flushPromises()
    expect(modal.props('isError')).toBe(true)
    await modal.vm.$emit('cancel')

    const reopened = await editGroup()

    expect(reopened.props('isError')).toBe(false)
    expect(console.error).toHaveBeenCalledWith(new Error('down'))
  })
})

// Zou sends no event for the saved searches: a save can name a search or a
// group deleted from another tab, and Zou answers 404.
describe('SearchQueryList, a save meeting a row deleted elsewhere', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const refusal = Object.assign(new Error('Not Found'), { status: 404 })
  // What Zou lists once the list loads again.
  const listed = ({ filters = [search], groups = [group] } = {}) => ({
    searchFilters: { shot: { 'production-1': filters } },
    searchFilterGroups: { shot: { 'production-1': groups } }
  })
  const editSearch = async wrapper => {
    await wrapper
      .find('.tag:not(.folder):not(.group) button.edit')
      .trigger('click')
    return wrapper.findComponent(EditSearchFilterModal)
  }
  const editGroup = async wrapper => {
    await wrapper.find('.tag.group button.edit').trigger('click')
    return wrapper.findComponent(EditSearchFilterGroupModal)
  }
  const saveSearch = async (wrapper, form) => {
    const modal = await editSearch(wrapper)
    modal.vm.$emit('confirm', { id: search.id, name: 'renamed', ...form })
    await flushPromises()
    return modal
  }

  test('says the search it saves was deleted', async () => {
    const loadUserSearchFilters = vi.fn(() => listed({ filters: [] }))
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters,
        updateSearchFilter: () => Promise.reject(refusal)
      }
    })

    const modal = await saveSearch(wrapper)

    expect(loadUserSearchFilters).toHaveBeenCalledTimes(1)
    expect(modal.props()).toMatchObject({
      isError: true,
      isDeleted: true,
      isGroupDeleted: false,
      isLoading: false
    })
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  // Zou deletes the searches a group holds of its owner with the group.
  test('says the search it saves was deleted with its group', async () => {
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed({ filters: [], groups: [] }),
        updateSearchFilter: () => Promise.reject(refusal)
      }
    })

    const modal = await saveSearch(wrapper, {
      search_filter_group_id: group.id
    })

    expect(modal.props()).toMatchObject({
      isDeleted: true,
      isGroupDeleted: false
    })
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  // The bug still reaches the error handler of the app, which reports it.
  test('shows the error of a save whose reload breaks', async () => {
    const bug = new TypeError('broken reload')
    const errorHandler = vi.fn()
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => Promise.reject(bug),
        updateSearchFilter: () => Promise.reject(refusal)
      },
      errorHandler
    })

    const modal = await saveSearch(wrapper)

    expect(modal.props()).toMatchObject({ isError: true, isDeleted: false })
    expect(errorHandler.mock.calls[0][0]).toBe(bug)
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  test('says the group chosen for a search was deleted', async () => {
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed({ groups: [] }),
        updateSearchFilter: () => Promise.reject(refusal)
      }
    })

    const modal = await saveSearch(wrapper, {
      search_filter_group_id: group.id
    })

    expect(modal.props()).toMatchObject({
      isError: true,
      isDeleted: false,
      isGroupDeleted: true
    })
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  test('says the group chosen for a new search was deleted', async () => {
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed({ groups: [] }),
        saveShotSearch: () => Promise.reject(refusal)
      }
    })
    wrapper.vm.addSearch('anim=wip')
    await nextTick()
    const modal = wrapper.findComponent(EditSearchFilterModal)

    modal.vm.$emit('confirm', {
      name: 'mine',
      search_query: 'anim=wip',
      search_filter_group_id: group.id
    })
    await flushPromises()

    expect(modal.props()).toMatchObject({
      isError: true,
      isDeleted: false,
      isGroupDeleted: true
    })
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  test('says the group it saves was deleted', async () => {
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed({ groups: [] }),
        updateSearchFilterGroup: () => Promise.reject(refusal)
      }
    })

    const modal = await editGroup(wrapper)
    modal.vm.$emit('confirm', { id: group.id, name: 'renamed' })
    await flushPromises()

    expect(modal.props()).toMatchObject({ isError: true, isDeleted: true })
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  // A department deleted meanwhile also gets a 404.
  test('keeps the plain error when Zou still lists the rows', async () => {
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed(),
        updateSearchFilter: () => Promise.reject(refusal),
        updateSearchFilterGroup: () => Promise.reject(refusal)
      }
    })

    const searchModal = await saveSearch(wrapper, {
      search_filter_group_id: group.id
    })
    expect(searchModal.props()).toMatchObject({
      isError: true,
      isDeleted: false,
      isGroupDeleted: false
    })
    await searchModal.vm.$emit('cancel')

    const groupModal = await editGroup(wrapper)
    groupModal.vm.$emit('confirm', { id: group.id, name: 'renamed' })
    await flushPromises()
    expect(groupModal.props()).toMatchObject({ isError: true, isDeleted: false })
    expect(console.error.mock.calls).toEqual([[refusal], [refusal]])
  })

  test('keeps the plain error of a search out of any group', async () => {
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed(),
        updateSearchFilter: () => Promise.reject(refusal)
      }
    })

    const modal = await saveSearch(wrapper, { search_filter_group_id: null })

    expect(modal.props()).toMatchObject({
      isError: true,
      isDeleted: false,
      isGroupDeleted: false
    })
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  test('keeps the plain error when the list cannot load again', async () => {
    const offline = new Error('Request has been terminated')
    markRequestFailure(offline)
    const errorHandler = vi.fn()
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => Promise.reject(offline),
        updateSearchFilter: () => Promise.reject(refusal)
      },
      errorHandler
    })

    const modal = await saveSearch(wrapper)

    expect(modal.props()).toMatchObject({ isError: true, isDeleted: false })
    expect(console.error.mock.calls).toEqual([[refusal], [offline]])
    expect(errorHandler).not.toHaveBeenCalled()
  })

  test('loads nothing again on another failure', async () => {
    const loadUserSearchFilters = vi.fn(() => listed({ filters: [] }))
    const forbidden = Object.assign(new Error('Forbidden'), { status: 403 })
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters,
        updateSearchFilter: () => Promise.reject(forbidden)
      }
    })

    const modal = await saveSearch(wrapper)

    expect(loadUserSearchFilters).not.toHaveBeenCalled()
    expect(modal.props()).toMatchObject({ isError: true, isDeleted: false })
    expect(console.error).toHaveBeenCalledWith(forbidden)
  })

  // Its production or its department went.
  test('keeps the plain error of a new group', async () => {
    const loadUserSearchFilters = vi.fn(() => listed({ groups: [] }))
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters,
        saveShotSearchFilterGroup: () => Promise.reject(refusal)
      }
    })
    await wrapper.find('.tag.folder').trigger('click')
    const modal = wrapper.findComponent(EditSearchFilterGroupModal)

    modal.vm.$emit('confirm', { name: 'Lighting' })
    await flushPromises()

    expect(loadUserSearchFilters).not.toHaveBeenCalled()
    expect(modal.props()).toMatchObject({ isError: true, isDeleted: false })
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  test('opens again without the mark of a deleted row', async () => {
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed({ filters: [], groups: [] }),
        updateSearchFilter: () => Promise.reject(refusal),
        updateSearchFilterGroup: () => Promise.reject(refusal)
      }
    })
    const searchModal = await saveSearch(wrapper)
    await searchModal.vm.$emit('cancel')
    const groupModal = await editGroup(wrapper)
    groupModal.vm.$emit('confirm', { id: group.id, name: 'renamed' })
    await flushPromises()
    await groupModal.vm.$emit('cancel')

    expect((await editSearch(wrapper)).props('isDeleted')).toBe(false)
    expect((await editGroup(wrapper)).props('isDeleted')).toBe(false)
    expect(console.error.mock.calls).toEqual([[refusal], [refusal]])
  })

  // The modal takes the filter out of the group each time the mark comes.
  test('marks again a second group found deleted', async () => {
    let endSecondSave
    const saves = [
      () => Promise.reject(refusal),
      () =>
        new Promise((resolve, reject) => {
          endSecondSave = () => reject(refusal)
        })
    ]
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => listed({ groups: [] }),
        updateSearchFilter: () => saves.shift()()
      }
    })
    const modal = await saveSearch(wrapper, {
      search_filter_group_id: group.id
    })
    expect(modal.props('isGroupDeleted')).toBe(true)

    modal.vm.$emit('confirm', {
      id: search.id,
      name: 'renamed',
      search_filter_group_id: 'group-2'
    })
    await nextTick()
    expect(modal.props('isGroupDeleted')).toBe(false)
    endSecondSave()
    await flushPromises()

    expect(modal.props('isGroupDeleted')).toBe(true)
    expect(console.error.mock.calls).toEqual([[refusal], [refusal]])
  })
})

// Zou answers 400 to a name its list holds: a search or a group saved
// meanwhile, from another tab for instance, that the list does not show yet.
describe('SearchQueryList, a save meeting a name taken elsewhere', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  const refusal = Object.assign(new Error('Bad Request'), { status: 400 })
  const searchForm = {
    name: 'anim=wip',
    search_query: 'anim=wip',
    search_filter_group_id: null,
    is_shared: false,
    department_id: null
  }
  const savedSearch = { ...search, ...searchForm, id: 'search-9' }
  const groupForm = {
    name: 'Lighting',
    color: '#00b242',
    is_shared: false,
    department_id: null
  }
  const savedGroup = { ...group, ...groupForm, id: 'group-9' }

  // The list holds the very arrays a new load of the store fills.
  const mountRefused = async ({ searches = [], groups = [], actions }) => {
    const queries = reactive([search])
    const listGroups = reactive([group])
    const loadUserSearchFilters = vi.fn(() => {
      queries.push(...searches)
      listGroups.push(...groups)
      return {
        searchFilters: { shot: { 'production-1': queries } },
        searchFilterGroups: { shot: { 'production-1': listGroups } }
      }
    })
    const wrapper = await mountList({
      actions: { loadUserSearchFilters, ...actions },
      groups: listGroups,
      queries
    })
    return { loadUserSearchFilters, wrapper }
  }
  const addSearch = async (wrapper, form = searchForm) => {
    wrapper.vm.addSearch(form.search_query)
    await nextTick()
    const modal = wrapper.findComponent(EditSearchFilterModal)
    modal.vm.$emit('confirm', form)
    await flushPromises()
    return modal
  }
  const addGroup = async (wrapper, form = groupForm) => {
    await wrapper.find('.tag.folder').trigger('click')
    const modal = wrapper.findComponent(EditSearchFilterGroupModal)
    modal.vm.$emit('confirm', form)
    await flushPromises()
    return modal
  }

  test('closes on a new search the list now holds as asked', async () => {
    const { loadUserSearchFilters, wrapper } = await mountRefused({
      searches: [savedSearch],
      actions: { saveShotSearch: () => Promise.reject(refusal) }
    })

    await addSearch(wrapper)

    expect(loadUserSearchFilters).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent(EditSearchFilterModal).exists()).toBe(false)
    expect(console.error).toHaveBeenCalledWith(refusal)
  })

  test.each([
    ['query', { search_query: 'anim=done' }, {}],
    ['group', { search_filter_group_id: group.id }, {}],
    ['sharing', { is_shared: true }, {}],
    ['owner', { is_shared: true, person_id: 'colleague' }, { is_shared: true }],
    [
      'department',
      { is_shared: true, department_id: 'compositing' },
      { is_shared: true, department_id: 'lighting' }
    ]
  ])(
    'shows the name taken by a search of another %s',
    async (_, values, formValues) => {
      const taken = { ...savedSearch, ...values }
      const { loadUserSearchFilters, wrapper } = await mountRefused({
        searches: [taken],
        actions: { saveShotSearch: () => Promise.reject(refusal) }
      })

      const modal = await addSearch(wrapper, { ...searchForm, ...formValues })

      expect(loadUserSearchFilters).toHaveBeenCalledTimes(1)
      expect(modal.props()).toMatchObject({ isError: true, isLoading: false })
      expect(modal.props('queries')).toContainEqual(taken)
      expect(console.error).toHaveBeenCalledWith(refusal)
    }
  )

  test('stays open when the same query is saved under another name', async () => {
    const { wrapper } = await mountRefused({
      searches: [{ ...savedSearch, name: 'In progress' }],
      actions: { saveShotSearch: () => Promise.reject(refusal) }
    })

    const modal = await addSearch(wrapper)

    expect(modal.props()).toMatchObject({ isError: true, isLoading: false })
  })

  // Zou gives a search with no department the one of its group.
  test.each([
    ['of its group', null, 'compositing'],
    ['of its own', 'lighting', 'lighting']
  ])(
    'closes on a new search saved in a department %s',
    async (_, asked, saved) => {
      const values = { is_shared: true, search_filter_group_id: 'group-9' }
      const { wrapper } = await mountRefused({
        groups: [
          { ...savedGroup, is_shared: true, department_id: 'compositing' }
        ],
        searches: [{ ...savedSearch, ...values, department_id: saved }],
        actions: { saveShotSearch: () => Promise.reject(refusal) }
      })

      await addSearch(wrapper, {
        ...searchForm,
        ...values,
        department_id: asked
      })

      expect(wrapper.findComponent(EditSearchFilterModal).exists()).toBe(false)
    }
  )

  test('keeps a renamed search unsaved and shows the name taken', async () => {
    const renamed = { ...search, name: 'renamed' }
    const taken = { ...renamed, id: 'search-9' }
    const { loadUserSearchFilters, wrapper } = await mountRefused({
      searches: [taken],
      actions: { updateSearchFilter: () => Promise.reject(refusal) }
    })
    await wrapper
      .find('.tag:not(.folder):not(.group) button.edit')
      .trigger('click')
    const modal = wrapper.findComponent(EditSearchFilterModal)

    modal.vm.$emit('confirm', renamed)
    await flushPromises()

    expect(loadUserSearchFilters).toHaveBeenCalledTimes(1)
    expect(modal.props()).toMatchObject({ isError: true, isLoading: false })
    expect(modal.props('queries')).toContainEqual(taken)
  })

  test('closes on a new group the list now holds as asked', async () => {
    const { loadUserSearchFilters, wrapper } = await mountRefused({
      groups: [savedGroup],
      actions: { saveShotSearchFilterGroup: () => Promise.reject(refusal) }
    })

    await addGroup(wrapper)

    expect(loadUserSearchFilters).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent(EditSearchFilterGroupModal).exists()).toBe(
      false
    )
  })

  test.each([
    ['color', { color: '#ff3860' }, {}],
    [
      'department',
      { is_shared: true, department_id: 'compositing' },
      { is_shared: true, department_id: 'lighting' }
    ]
  ])('shows the name taken by a group of another %s', async (_, values, form) => {
    const { wrapper } = await mountRefused({
      groups: [{ ...savedGroup, ...values }],
      actions: { saveShotSearchFilterGroup: () => Promise.reject(refusal) }
    })

    const modal = await addGroup(wrapper, { ...groupForm, ...form })

    expect(modal.props()).toMatchObject({ isError: true, isLoading: false })
    expect(modal.props('groups').map(({ id }) => id)).toContain('group-9')
  })

  test('keeps a renamed group unsaved and shows the name taken', async () => {
    const renamed = { ...group, name: 'Renamed' }
    const { loadUserSearchFilters, wrapper } = await mountRefused({
      groups: [{ ...renamed, id: 'group-9' }],
      actions: { updateSearchFilterGroup: () => Promise.reject(refusal) }
    })
    await wrapper.find('.tag.group button.edit').trigger('click')
    const modal = wrapper.findComponent(EditSearchFilterGroupModal)

    modal.vm.$emit('confirm', renamed)
    await flushPromises()

    expect(loadUserSearchFilters).toHaveBeenCalledTimes(1)
    expect(modal.props()).toMatchObject({ isError: true, isLoading: false })
    expect(modal.props('groups').map(({ id }) => id)).toContain('group-9')
  })

  test('keeps the plain error when the list cannot load again', async () => {
    const offline = new Error('Request has been terminated')
    markRequestFailure(offline)
    const errorHandler = vi.fn()
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => Promise.reject(offline),
        saveShotSearch: () => Promise.reject(refusal)
      },
      errorHandler
    })

    const modal = await addSearch(wrapper)

    expect(modal.props()).toMatchObject({ isError: true, isLoading: false })
    expect(console.error).toHaveBeenCalledWith(refusal)
    expect(console.error).toHaveBeenCalledWith(offline)
    expect(errorHandler).not.toHaveBeenCalled()
  })

  // The bug still reaches the error handler of the app, which reports it.
  test('shows the error of a save whose reload breaks', async () => {
    const bug = new TypeError('broken reload')
    const errorHandler = vi.fn()
    const wrapper = await mountList({
      actions: {
        loadUserSearchFilters: () => Promise.reject(bug),
        saveShotSearch: () => Promise.reject(refusal)
      },
      errorHandler
    })

    const modal = await addSearch(wrapper)

    expect(modal.props()).toMatchObject({ isError: true, isLoading: false })
    expect(errorHandler.mock.calls[0][0]).toBe(bug)
  })
})

describe('SearchQueryList, a request ending after its modal closed', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // An action whose requests end when the test says so.
  const heldAction = () => {
    const requests = []
    const action = vi.fn(
      () =>
        new Promise((resolve, reject) => {
          requests.push({ resolve, reject })
        })
    )
    return { action, requests }
  }

  // Confirms a new search, closes its modal during the request, then opens
  // the modal of another search.
  const saveThenAddAnother = async wrapper => {
    const modal = () => wrapper.findComponent(EditSearchFilterModal)
    wrapper.vm.addSearch('first')
    await nextTick()
    modal().vm.$emit('confirm', { id: null, name: 'first' })
    await nextTick()
    modal().vm.$emit('cancel')
    await nextTick()
    wrapper.vm.addSearch('second')
    await nextTick()
    return modal
  }

  test('holds the next filter modal while it saves, then leaves it open', async () => {
    const save = heldAction()
    const wrapper = await mountList({
      actions: { saveShotSearch: save.action }
    })
    const modal = await saveThenAddAnother(wrapper)
    expect(modal().props('isLoading')).toBe(true)

    save.requests[0].resolve()
    await flushPromises()

    expect(modal().exists()).toBe(true)
    expect(modal().props('searchQueryToEdit').name).toBe('second')
    expect(modal().props('isLoading')).toBe(false)
  })

  // Two saves of a name could cross in Zou and both get in.
  test('saves from the next filter modal only once it ends', async () => {
    const save = heldAction()
    const wrapper = await mountList({
      actions: { saveShotSearch: save.action }
    })
    const modal = await saveThenAddAnother(wrapper)
    modal().vm.$emit('confirm', { id: null, name: 'second' })
    await nextTick()

    expect(save.action).toHaveBeenCalledTimes(1)

    save.requests[0].resolve()
    await flushPromises()
    modal().vm.$emit('confirm', { id: null, name: 'second' })
    await nextTick()

    expect(save.action).toHaveBeenCalledTimes(2)
    expect(modal().props('isLoading')).toBe(true)
    save.requests[1].resolve()
    await flushPromises()
    expect(modal().exists()).toBe(false)
  })

  test('keeps its failure out of the next filter modal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const save = heldAction()
    const wrapper = await mountList({
      actions: { saveShotSearch: save.action }
    })
    const modal = await saveThenAddAnother(wrapper)

    save.requests[0].reject(new Error('down'))
    await flushPromises()

    expect(modal().props()).toMatchObject({ isError: false, isLoading: false })
    expect(console.error).toHaveBeenCalledWith(new Error('down'))
  })

  test('holds the next group modal while it saves, then leaves it open', async () => {
    const save = heldAction()
    const wrapper = await mountList({
      actions: { saveShotSearchFilterGroup: save.action }
    })
    const modal = () => wrapper.findComponent(EditSearchFilterGroupModal)
    const addGroup = () =>
      wrapper
        .find('.tag.folder[title="main.filter_group_add"]')
        .trigger('click')
    await addGroup()
    modal().vm.$emit('confirm', { name: 'first' })
    await nextTick()
    modal().vm.$emit('cancel')
    await nextTick()
    await addGroup()
    expect(modal().props('isLoading')).toBe(true)

    save.requests[0].resolve()
    await flushPromises()

    expect(modal().exists()).toBe(true)
    expect(modal().props('isLoading')).toBe(false)
  })

  test('holds the next removal confirmation while it removes, then leaves it open', async () => {
    const removal = heldAction()
    const other = { ...search, id: 'search-3', name: 'other' }
    const wrapper = await mountList({
      actions: { removeShotSearch: removal.action },
      queries: [search, other]
    })
    const trashes = () =>
      wrapper.findAll('.tag:not(.folder):not(.group) button.del')
    await trashes()[0].trigger('click')
    confirmation(wrapper).vm.$emit('confirm')
    await nextTick()
    confirmation(wrapper).vm.$emit('cancel')
    await nextTick()
    await trashes()[1].trigger('click')
    expect(confirmation(wrapper).props('isLoading')).toBe(true)

    removal.requests[0].resolve()
    await flushPromises()

    expect(confirmation(wrapper).exists()).toBe(true)
    expect(confirmation(wrapper).props('isLoading')).toBe(false)
  })

  // Removes the first row, closes the confirmation during the request, then
  // opens it again for the same row.
  const removeTwice = async (wrapper, removeRow) => {
    await removeRow(wrapper)
    confirmation(wrapper).vm.$emit('confirm')
    await nextTick()
    confirmation(wrapper).vm.$emit('cancel')
    await nextTick()
    await removeRow(wrapper)
  }

  test('closes the next removal confirmation of the filter it removed', async () => {
    const removal = heldAction()
    const wrapper = await mountList({
      actions: { removeShotSearch: removal.action }
    })
    await removeTwice(wrapper, removeSearch)
    expect(confirmation(wrapper).exists()).toBe(true)

    removal.requests[0].resolve()
    await flushPromises()

    expect(confirmation(wrapper).exists()).toBe(false)
    expect(removal.action).toHaveBeenCalledTimes(1)
  })

  test('closes the next removal confirmation of the group it removed', async () => {
    const removal = heldAction()
    const wrapper = await mountList({
      actions: { removeShotSearchFilterGroup: removal.action }
    })
    await removeTwice(wrapper, removeGroup)
    expect(confirmation(wrapper).exists()).toBe(true)

    removal.requests[0].resolve()
    await flushPromises()

    expect(confirmation(wrapper).exists()).toBe(false)
    expect(removal.action).toHaveBeenCalledTimes(1)
  })

  // Saves the first row, closes its modal during the request, then opens the
  // modal of the row given, which Zou changes in place for the first one, as
  // the store does.
  const editTwice = async ({ modal, buttons, rows, changes, next }) => {
    await buttons()[0].trigger('click')
    modal().vm.$emit('confirm', { ...rows[0], ...changes })
    await nextTick()
    modal().vm.$emit('cancel')
    await nextTick()
    await buttons()[next].trigger('click')
    Object.assign(rows[0], changes)
  }

  // The modal fills its form again when it gets a new row.
  test('shows a filter as saved in its modal opened again during the save', async () => {
    const save = heldAction()
    const rows = [reactive({ ...search })]
    const wrapper = await mountList({
      actions: { updateSearchFilter: save.action },
      queries: rows
    })
    const modal = () => wrapper.findComponent(EditSearchFilterModal)
    await editTwice({
      modal,
      buttons: () => wrapper.findAll('.tag:not(.folder):not(.group) button.edit'),
      rows,
      changes: { name: 'renamed' },
      next: 0
    })

    save.requests[0].resolve()
    await flushPromises()

    expect(modal().props('searchQueryToEdit')).not.toBe(rows[0])
    expect(modal().props('searchQueryToEdit').name).toBe('renamed')
  })

  test('leaves the modal of another filter as it was', async () => {
    const save = heldAction()
    // Sorted by name, the other filter comes second.
    const rows = [
      reactive({ ...search }),
      reactive({ ...search, id: 'search-3', name: 'zz other' })
    ]
    const wrapper = await mountList({
      actions: { updateSearchFilter: save.action },
      queries: rows
    })
    const modal = () => wrapper.findComponent(EditSearchFilterModal)
    await editTwice({
      modal,
      buttons: () => wrapper.findAll('.tag:not(.folder):not(.group) button.edit'),
      rows,
      changes: { name: 'renamed' },
      next: 1
    })

    save.requests[0].resolve()
    await flushPromises()

    expect(modal().props('searchQueryToEdit').name).toBe('zz other')
  })

  test('shows a group as saved in its modal opened again during the save', async () => {
    const save = heldAction()
    const groups = [reactive({ ...group })]
    const wrapper = await mountList({
      actions: { updateSearchFilterGroup: save.action },
      groups
    })
    const modal = () => wrapper.findComponent(EditSearchFilterGroupModal)
    await editTwice({
      modal,
      buttons: () => wrapper.findAll('.tag.group button.edit'),
      rows: groups,
      changes: { name: 'Renamed' },
      next: 0
    })

    save.requests[0].resolve()
    await flushPromises()

    expect(modal().props('groupToEdit').name).toBe('Renamed')
  })

  test('leaves the modal of another group as it was', async () => {
    const save = heldAction()
    const groups = [
      reactive({ ...group }),
      reactive({ ...group, id: 'group-3', name: 'Other' })
    ]
    const wrapper = await mountList({
      actions: { updateSearchFilterGroup: save.action },
      groups
    })
    const modal = () => wrapper.findComponent(EditSearchFilterGroupModal)
    await editTwice({
      modal,
      buttons: () => wrapper.findAll('.tag.group button.edit'),
      rows: groups,
      changes: { name: 'Renamed' },
      next: 1
    })
    const shown = modal().props('groupToEdit')

    save.requests[0].resolve()
    await flushPromises()

    expect(modal().props('groupToEdit')).toBe(shown)
    expect(shown.name).toBe('Other')
  })
})

describe('SearchQueryList, order', () => {
  // Zou lists a row it never placed with an empty position.
  const named = (row, id, extra = {}) => ({
    position: null,
    ...row,
    id,
    name: id,
    ...extra
  })
  const searchTags = wrapper =>
    wrapper.findAll('.search-queries > .tag:not(.folder):not(.group)')
  const groupTags = wrapper => wrapper.findAll('.tag.group')
  const labels = tags => tags.map(tag => tag.find('.filter-label').text())
  const edit = wrapper =>
    wrapper.find('.tag.folder[title="main.edit_mode_on"]').trigger('click')
  // jsdom lays nothing out: every tag starts at 0 and has no width
  const before = { clientX: -1, clientY: -1 }
  const after = { clientX: 1, clientY: 1 }
  // The data a drag carries, as a drop would read it
  const dataTransfer = (data = {}) => ({
    data,
    clearData() {
      Object.keys(data).forEach(type => delete data[type])
    },
    setData(type, value) {
      data[type] = value
    }
  })
  // A drag that starts on selected text starts on its text node, and the
  // browser fills in the text before the page sees the drag.
  const dragText = (tag, transfer) => {
    const textNode = tag.find('.filter-label').element.firstChild
    expect(textNode.nodeType).toBe(Node.TEXT_NODE)
    const dragStart = new Event('dragstart', { bubbles: true })
    dragStart.dataTransfer = transfer
    textNode.dispatchEvent(dragStart)
  }
  const drag = async (tag, target, side) => {
    await tag.trigger('dragstart', { dataTransfer: dataTransfer() })
    await target.trigger('dragover', side)
    await target.trigger('drop')
  }
  const mountOrdered = async (options = {}) => {
    const saveSearchPositions = vi.fn(() => Promise.resolve())
    const wrapper = await mountList({
      actions: { saveSearchPositions },
      queries: ['a', 'b', 'c'].map(id => named(search, id)),
      ...options
    })
    await edit(wrapper)
    const saved = () =>
      saveSearchPositions.mock.calls.map(([, { rows, isGroup }]) => ({
        rows: rows.map(row => row.id),
        isGroup
      }))
    return { saved, wrapper }
  }

  test('lists the placed rows first, then the others by name', async () => {
    const wrapper = await mountList({
      queries: [
        named(search, 'a'),
        named(search, 'b', { position: 1 }),
        named(search, 'c', { position: 0 }),
        named(sharedSearch, 'shared')
      ],
      groups: [
        named(group, 'mine'),
        named(group, 'placed', { position: 0 }),
        named(sharedGroup, 'team')
      ]
    })

    // the shared rows lead, as the groups lead the searches
    expect(labels(searchTags(wrapper))).toEqual(['shared', 'c', 'b', 'a'])
    expect(labels(groupTags(wrapper))).toEqual(['team', 'placed', 'mine'])
  })

  test('lets the rows move in the edit mode only', async () => {
    const wrapper = await mountList({
      queries: ['a', 'b'].map(id => named(search, id))
    })
    const draggable = () =>
      searchTags(wrapper).map(tag => tag.attributes('draggable'))

    expect(draggable()).toEqual(['false', 'false'])
    await edit(wrapper)

    expect(draggable()).toEqual(['true', 'true'])
  })

  // Zou takes a position only from who can change the row, and a move
  // changes the position of its neighbours.
  test('keeps in place the rows listed with one of someone else', async () => {
    const { saved, wrapper } = await mountOrdered({
      queries: [
        named(sharedSearch, 'a'),
        named(sharedSearch, 'b', { person_id: 'other' })
      ]
    })
    const [a, b] = searchTags(wrapper)

    expect(a.attributes('draggable')).toBe('false')
    await drag(a, b, after)
    await a.trigger('keydown', { key: 'ArrowRight', shiftKey: true })

    expect(saved()).toEqual([])
  })

  test.each([
    ['before', before, ['c', 'a', 'b']],
    ['after', after, ['a', 'c', 'b']]
  ])('saves the order of a search dropped %s another', async (_, side, ids) => {
    const { saved, wrapper } = await mountOrdered()
    const [a, , c] = searchTags(wrapper)

    await drag(c, a, side)

    expect(saved()).toEqual([{ rows: ids, isGroup: false }])
  })

  // The dragged tag is the placeholder of the move: it takes the place the
  // drop would give it.
  test('shows a dragged search in its new place before the drop', async () => {
    const { saved, wrapper } = await mountOrdered()
    const [a, , c] = searchTags(wrapper)

    await c.trigger('dragstart', { dataTransfer: dataTransfer() })
    await a.trigger('dragover', before)

    expect(labels(searchTags(wrapper))).toEqual(['c', 'a', 'b'])
    expect(searchTags(wrapper).map(tag => tag.classes('dragged'))).toEqual([
      true,
      false,
      false
    ])
    expect(saved()).toEqual([])

    // released between two tags: the list takes the drop
    await wrapper.find('.search-queries').trigger('drop')

    expect(saved()).toEqual([{ rows: ['c', 'a', 'b'], isGroup: false }])
    expect(searchTags(wrapper).some(tag => tag.classes('dragged'))).toBe(false)
  })

  test('puts a dragged search back when the drag is given up', async () => {
    const { saved, wrapper } = await mountOrdered()
    const [a, , c] = searchTags(wrapper)

    await c.trigger('dragstart', { dataTransfer: dataTransfer() })
    await a.trigger('dragover', before)
    await c.trigger('dragend')

    expect(labels(searchTags(wrapper))).toEqual(['a', 'b', 'c'])
    expect(saved()).toEqual([])
  })

  test('saves nothing for a search dropped where it was', async () => {
    const { saved, wrapper } = await mountOrdered()
    const [a, b] = searchTags(wrapper)

    await drag(a, b, before)

    expect(saved()).toEqual([])
  })

  test('moves a search with Shift and an arrow', async () => {
    const { saved, wrapper } = await mountOrdered()
    const [a, b] = searchTags(wrapper)

    await a.trigger('keydown', { key: 'ArrowRight', shiftKey: true })
    await b.trigger('keydown', { key: 'ArrowLeft', shiftKey: true })
    // nowhere to go
    await a.trigger('keydown', { key: 'ArrowLeft', shiftKey: true })
    // the arrow alone moves nothing
    await a.trigger('keydown', { key: 'ArrowRight' })

    expect(saved()).toEqual([
      { rows: ['b', 'a', 'c'], isGroup: false },
      { rows: ['b', 'a', 'c'], isGroup: false }
    ])
  })

  test('keeps a shared search among the shared ones', async () => {
    const { saved, wrapper } = await mountOrdered({
      queries: [
        named(sharedSearch, 'shared-1'),
        named(sharedSearch, 'shared-2'),
        named(search, 'mine')
      ]
    })
    const [shared, , mine] = searchTags(wrapper)

    await drag(mine, shared, before)
    expect(saved()).toEqual([])
    await shared.trigger('keydown', { key: 'ArrowRight', shiftKey: true })

    expect(saved()).toEqual([{ rows: ['shared-2', 'shared-1'], isGroup: false }])
  })

  test('saves the order of the groups', async () => {
    const { saved, wrapper } = await mountOrdered({
      groups: ['g1', 'g2'].map(id => named(group, id))
    })
    const [g1, g2] = groupTags(wrapper)

    await drag(g2, g1, before)

    expect(saved()).toEqual([{ rows: ['g2', 'g1'], isGroup: true }])
  })

  test('orders the searches of a group among themselves', async () => {
    const held = { search_filter_group_id: group.id }
    const { saved, wrapper } = await mountOrdered({
      queries: [
        named(search, 'h1', held),
        named(search, 'h2', held),
        named(search, 'out')
      ]
    })
    await groupTags(wrapper)[0].trigger('click')
    const [h1, h2] = wrapper.findAll('.group-list .tag')

    await drag(h2, h1, before)

    // the group that holds them stays where it is
    expect(saved()).toEqual([{ rows: ['h2', 'h1'], isGroup: false }])
  })

  test('moves a search dragged by its selected name', async () => {
    const { saved, wrapper } = await mountOrdered()
    const [a, , c] = searchTags(wrapper)
    const transfer = dataTransfer({ 'text/plain': 'c' })

    dragText(c, transfer)
    await a.trigger('dragover', before)
    await a.trigger('drop')

    expect(saved()).toEqual([{ rows: ['c', 'a', 'b'], isGroup: false }])
    // the name would drop in a field
    expect(transfer.data).toEqual({ 'application/x-kitsu-search': 'c' })
  })

  test('moves a search of a group dragged by its selected name', async () => {
    const held = { search_filter_group_id: group.id }
    const { saved, wrapper } = await mountOrdered({
      queries: [named(search, 'h1', held), named(search, 'h2', held)],
      groups: [named(group, group.id), named(group, 'other')]
    })
    await groupTags(wrapper)[0].trigger('click')
    const [h1, h2] = wrapper.findAll('.group-list .tag')

    dragText(h2, dataTransfer())
    await h1.trigger('dragover', before)
    await h1.trigger('drop')

    // the group that holds it leaves it the drag
    expect(saved()).toEqual([{ rows: ['h2', 'h1'], isGroup: false }])
  })

  // Its PUT drops a position it does not know, and before its 1.0.27 takes
  // a search out of its group.
  test('keeps in place the rows of a Zou that lists no position', async () => {
    const { saved, wrapper } = await mountOrdered({
      queries: ['a', 'b'].map(id => ({ ...search, id, name: id }))
    })
    const [a, b] = searchTags(wrapper)

    expect(a.attributes('draggable')).toBe('false')
    await drag(a, b, after)
    await a.trigger('keydown', { key: 'ArrowRight', shiftKey: true })

    expect(saved()).toEqual([])
  })

  test('saves one order at a time', async () => {
    let endSave
    const saveSearchPositions = vi.fn(
      () =>
        new Promise(resolve => {
          endSave = resolve
        })
    )
    const { wrapper } = await mountOrdered({ actions: { saveSearchPositions } })
    const [a, , c] = searchTags(wrapper)
    const move = (tag, key, options) =>
      tag.trigger('keydown', { key, shiftKey: true, ...options })

    await move(a, 'ArrowRight')
    await move(c, 'ArrowLeft')
    await drag(c, a, before)
    expect(saveSearchPositions).toHaveBeenCalledTimes(1)

    endSave()
    await flushPromises()
    // a held key repeats its keydown
    await move(c, 'ArrowLeft', { repeat: true })
    expect(saveSearchPositions).toHaveBeenCalledTimes(1)
    await move(c, 'ArrowLeft')

    expect(saveSearchPositions).toHaveBeenCalledTimes(2)
  })

  // Zou sends no event for the saved searches: a move can meet one deleted
  // from another tab.
  describe('on a refused move', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    test.each([
      [404, 1],
      [403, 0]
    ])('loads the list again after a %i only', async (status, loads) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const refusal = Object.assign(new Error('Refused'), { status })
      const loadUserSearchFilters = vi.fn(() => ({
        searchFilters: {},
        searchFilterGroups: {}
      }))
      const { wrapper } = await mountOrdered({
        actions: {
          loadUserSearchFilters,
          saveSearchPositions: () => Promise.reject(refusal)
        }
      })

      await searchTags(wrapper)[0].trigger('keydown', {
        key: 'ArrowRight',
        shiftKey: true
      })
      await flushPromises()

      expect(loadUserSearchFilters).toHaveBeenCalledTimes(loads)
      expect(console.error).toHaveBeenCalledWith(refusal)
    })

    test('ignores a move until the list loaded again', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const refusal = Object.assign(new Error('Not Found'), { status: 404 })
      const saveSearchPositions = vi.fn(() => Promise.reject(refusal))
      let endLoad
      const { wrapper } = await mountOrdered({
        actions: {
          loadUserSearchFilters: () =>
            new Promise(resolve => {
              endLoad = () =>
                resolve({ searchFilters: {}, searchFilterGroups: {} })
            }),
          saveSearchPositions
        }
      })
      const move = async () => {
        await searchTags(wrapper)[0].trigger('keydown', {
          key: 'ArrowRight',
          shiftKey: true
        })
        await flushPromises()
      }

      await move()
      await move()
      expect(saveSearchPositions).toHaveBeenCalledTimes(1)
      endLoad()
      await flushPromises()
      await move()

      expect(saveSearchPositions).toHaveBeenCalledTimes(2)
      expect(console.error).toHaveBeenCalledWith(refusal)
    })
  })

  // In a tag that moves, the link would be dragged in its place.
  test('lets the link of a search drag out of the edit mode', async () => {
    const wrapper = await mountList({
      queries: ['a', 'b'].map(id => named(search, id))
    })
    const links = () =>
      searchTags(wrapper).map(tag => tag.find('a').attributes('draggable'))

    expect(links()).toEqual([undefined, undefined])
    await edit(wrapper)

    expect(links()).toEqual(['false', 'false'])
  })

  test('starts a drag that drops no text in a field', async () => {
    const { wrapper } = await mountOrdered()
    const transfer = dataTransfer()

    await searchTags(wrapper)[0].trigger('dragstart', {
      dataTransfer: transfer
    })

    expect(transfer.data).toEqual({ 'application/x-kitsu-search': 'a' })
  })

  test('tells how to move a row, and where a move put it', async () => {
    const wrapper = await mountList({
      actions: { saveSearchPositions: () => Promise.resolve() },
      queries: ['a', 'b'].map(id => named(search, id))
    })
    const tag = () => searchTags(wrapper)[0]
    const status = wrapper.find('[aria-live="polite"]')

    expect(tag().attributes('title')).toBe('a')
    expect(tag().attributes('aria-keyshortcuts')).toBeUndefined()
    await edit(wrapper)

    expect(tag().attributes('title')).toBe('main.search_query_move_hint')
    expect(tag().attributes('aria-keyshortcuts')).toBe(
      'Shift+ArrowLeft Shift+ArrowRight'
    )
    expect(status.text()).toBe('')
    await tag().trigger('keydown', { key: 'ArrowRight', shiftKey: true })

    expect(status.text()).toBe('main.search_query_moved')
  })

  // Its rank counted among the rows it leaves.
  test.each([
    ['joins a group', { search_filter_group_id: group.id }, null],
    ['gets shared', { is_shared: true }, null],
    ['keeps its place', { name: 'renamed' }, undefined]
  ])('saves the rank of a search that %s', async (_, change, position) => {
    const updateSearchFilter = vi.fn()
    const wrapper = await mountList({
      actions: { updateSearchFilter },
      queries: [named(search, 'a', { position: 2 })]
    })

    await wrapper
      .find('.tag:not(.folder):not(.group) button.edit')
      .trigger('click')
    wrapper
      .findComponent(EditSearchFilterModal)
      .vm.$emit('confirm', { id: 'a', ...change })
    await flushPromises()

    expect(updateSearchFilter.mock.calls[0][1].position).toBe(position)
  })

  test('gives up the rank of a group that gets shared', async () => {
    const updateSearchFilterGroup = vi.fn()
    const wrapper = await mountList({
      actions: { updateSearchFilterGroup },
      groups: [named(group, 'g1', { position: 2 })]
    })

    await wrapper.find('.tag.group button.edit').trigger('click')
    wrapper
      .findComponent(EditSearchFilterGroupModal)
      .vm.$emit('confirm', { id: 'g1', is_shared: true })
    await flushPromises()

    expect(updateSearchFilterGroup.mock.calls[0][1].position).toBeNull()
  })
})
