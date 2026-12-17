import {
  AlertCircleIcon,
  FileDownIcon,
  TrashIcon,
  UserCheckIcon
} from '@lucide/vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'

// Importing the panel transitively pulls in the root store: stub it so no
// Vuex store is built.
vi.mock('@/store', () => ({ default: {} }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

const playlistModal = vi.hoisted(() => ({ loaded: false }))

vi.mock('@/components/modals/ViewPlaylistModal.vue', async () => {
  const { defineComponent, h } = await import('vue')
  playlistModal.loaded = true
  return {
    default: defineComponent({
      name: 'ViewPlaylistModal',
      props: {
        active: { type: Boolean, default: false },
        sort: { type: Boolean, default: false },
        taskIds: { type: Array, default: () => [] }
      },
      emits: ['cancel'],
      setup: () => () => h('div')
    })
  }
})

import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import ActionPanel from '@/components/tops/ActionPanel.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ConceptFolderTile from '@/components/widgets/ConceptFolderTile.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import errors from '@/lib/errors'
import assetsStore from '@/store/modules/assets'
import taskStatusStore from '@/store/modules/taskstatus'

const assets = [
  { id: 'asset-1', name: 'Tree', asset_type_name: 'Props' },
  { id: 'asset-2', name: 'Rock', asset_type_name: 'Props' }
]

const buildConcept = (id, links = []) => ({
  id,
  created_by: 'user-1',
  entity_concept_links: links
})

const toSelection = items => new Map(items.map(item => [item.id, item]))

const folders = [
  { id: 'folder-1', name: 'Characters' },
  { id: 'folder-2', name: 'Sets' }
]

// A panel listens to the window keys: unmount every panel after its test.
const mountedPanels = []

afterEach(() => {
  mountedPanels
    .splice(0)
    .filter(wrapper => wrapper.exists())
    .forEach(wrapper => wrapper.unmount())
})

const mountPanel = async (
  concepts,
  {
    path = '/productions/production-1/concepts',
    role = 'manager',
    tasks = [],
    validations = 0,
    // Lines selected in the list of the page: assets, shots or edits.
    lines = [],
    customActions = [],
    statuses = [],
    // The productions of the tasks, with the statuses each one uses.
    productions = [],
    errorHandler = null,
    isAdmin = false,
    isArtist = false,
    projectRoles = {},
    departments = [],
    taskTypes = [],
    // The team of the production, offered by the assignation field.
    team = [],
    stubs = {}
  } = {}
) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: '/productions/:production_id/assets',
        name: 'assets',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/concepts',
        name: 'concepts',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/edits',
        name: 'edits',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/episodes',
        name: 'episodes',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/episodes/:episode_id/sequences',
        name: 'episode-sequences',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/sequences',
        name: 'sequences',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/shots',
        name: 'shots',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/shots/:shot_id',
        name: 'shot',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/edits/:edit_id',
        name: 'edit',
        component: { template: '<div />' }
      },
      {
        path: '/my-tasks',
        name: 'todos',
        component: { template: '<div />' }
      }
    ]
  })
  await router.push(path)
  await router.isReady()

  const store = createStore({
    state: {
      // A concept selected alone comes with its task.
      nbSelectedTasks: concepts.length === 1 ? 1 : tasks.length,
      // Empty cells: the cells of an entity list without a task.
      nbSelectedValidations: validations,
      selectedConcepts: toSelection(concepts),
      selectedLines: toSelection(lines),
      selectedTasks: toSelection(tasks),
      selectedValidations: new Map(
        Array.from({ length: validations }, (_, index) => [
          `cell-${index + 1}`,
          {}
        ])
      ),
      people: toSelection(team)
    },
    mutations: {
      EDIT_PEOPLE_END: (state, person) => state.people.set(person.id, person)
    },
    getters: {
      assetsByType: () => [assets],
      currentProduction: () => ({ id: 'production-1' }),
      conceptFolders: () => folders,
      currentUserRoleForProduction: () => productionId =>
        projectRoles[productionId] ?? role,
      getCustomActionsByType: () => () => customActions,
      getPerson: state => id => state.people.get(id),
      // No production of these tests lists its task types: the store then
      // gives them all.
      getProductionTaskTypes: () => () => taskTypes,
      // A production without a status list uses the statuses of the studio,
      // as in the store.
      getTaskStatusForCurrentUser: () => productionId => {
        const statusIds = toSelection(productions).get(productionId)
          ?.task_statuses
        return statusIds?.length
          ? statuses.filter(status => statusIds.includes(status.id))
          : statuses
      },
      isCurrentUserAdmin: () => isAdmin,
      isCurrentUserArtist: () => isArtist,
      isCurrentUserClient: () => false,
      isShowAssignations: () => true,
      // The rule of the store, on the roles and productions of the test.
      isTaskStatusAllowedForCurrentUser: (state, getters) =>
        taskStatusStore.getters.isTaskStatusAllowedForCurrentUser(
          {},
          {},
          {},
          getters
        ),
      nbSelectedTasks: state => state.nbSelectedTasks,
      nbSelectedValidations: state => state.nbSelectedValidations,
      productionMap: () => toSelection(productions),
      selectedAssets: state => state.selectedLines,
      selectedConcepts: state => state.selectedConcepts,
      selectedEdits: state => state.selectedLines,
      selectedShots: state => state.selectedLines,
      selectedTasks: state => state.selectedTasks,
      selectedValidations: state => state.selectedValidations,
      taskMap: () => toSelection(tasks),
      taskStatusForCurrentUser: () => statuses,
      taskStatusMap: () => new Map(statuses.map(status => [status.id, status])),
      taskTypeMap: () => toSelection(taskTypes),
      user: () => ({ id: 'user-1', departments })
    }
  })
  store.dispatch = vi.fn(() => Promise.resolve())

  const wrapper = shallowMount(ActionPanel, {
    props: { productionId: 'production-1', team },
    global: {
      plugins: [router, store],
      // The suggestion component wraps the comment field of the status bar.
      stubs: { AtTextarea: false, ...stubs },
      ...(errorHandler ? { config: { errorHandler } } : {})
    }
  })
  await flushPromises()
  mountedPanels.push(wrapper)
  return { store, wrapper }
}

// The menu opens no bar by itself on a single task.
const openStatusBar = wrapper =>
  wrapper.find('.menu-item[title="menu.change_status"]').trigger('click')

const openLinks = wrapper =>
  wrapper.find('[title="menu.edit_concepts"]').trigger('click')

const linkedTags = wrapper =>
  wrapper.findAll('.action-bar .tag').map(tag => tag.text())

const clickTag = (wrapper, selector, name) =>
  wrapper
    .findAll(selector)
    .find(tag => tag.text().startsWith(name))
    .trigger('click')

const pressEscape = target =>
  target.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Escape',
      keyCode: 27,
      bubbles: true,
      cancelable: true
    })
  )

describe('ActionPanel, concept links', () => {
  beforeEach(() => {
    localStorage.clear()
    assets.forEach(asset => assetsStore.cache.assetMap.set(asset.id, asset))
  })

  afterEach(() => {
    assetsStore.cache.assetMap.clear()
  })

  test('offers the links on a selection of several concepts', async () => {
    const { wrapper } = await mountPanel([
      buildConcept('concept-1'),
      buildConcept('concept-2')
    ])

    expect(wrapper.find('[title="menu.edit_concepts"]').exists()).toBe(true)
  })

  test('tells the assets linked to a part of the selection', async () => {
    const { wrapper } = await mountPanel([
      buildConcept('concept-1', ['asset-1', 'asset-2']),
      buildConcept('concept-2', ['asset-2'])
    ])
    await openLinks(wrapper)

    expect(linkedTags(wrapper)).toEqual(['Tree (1/2)', 'Rock'])
    expect(
      wrapper.find('.action-bar .tag').attributes('title')
    ).toBe('concepts.actions.remove_link')
  })

  test('links an asset to every selected concept missing it', async () => {
    const { store, wrapper } = await mountPanel([
      buildConcept('concept-1', ['asset-1']),
      buildConcept('concept-2'),
      buildConcept('concept-3')
    ])
    await openLinks(wrapper)
    store.dispatch.mockClear()

    await clickTag(wrapper, '.concept-links .tag', 'Tree')
    await flushPromises()

    expect(store.dispatch.mock.calls).toEqual([
      ['editConcept', { id: 'concept-2', entity_concept_links: ['asset-1'] }],
      ['editConcept', { id: 'concept-3', entity_concept_links: ['asset-1'] }]
    ])
  })

  test('stops offering an asset every selected concept is linked to', async () => {
    const { wrapper } = await mountPanel([
      buildConcept('concept-1', ['asset-1']),
      buildConcept('concept-2', ['asset-1'])
    ])
    await openLinks(wrapper)

    expect(
      wrapper.findAll('.concept-links .tag').map(tag => tag.text())
    ).toEqual(['Rock'])
  })

  test('unlinks an asset from every selected concept carrying it', async () => {
    const { store, wrapper } = await mountPanel([
      buildConcept('concept-1', ['asset-1', 'asset-2']),
      buildConcept('concept-2', ['asset-2']),
      buildConcept('concept-3', ['asset-1'])
    ])
    await openLinks(wrapper)
    store.dispatch.mockClear()

    await clickTag(wrapper, '.action-bar .tag', 'Rock')
    await flushPromises()

    expect(store.dispatch.mock.calls).toEqual([
      ['editConcept', { id: 'concept-1', entity_concept_links: ['asset-1'] }],
      ['editConcept', { id: 'concept-2', entity_concept_links: [] }]
    ])
  })

  // Each request sends the whole link list of a concept: a second click
  // must wait for the answer to the first one, or it erases its link.
  test('keeps both links when two assets are picked back to back', async () => {
    const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
    const { store, wrapper } = await mountPanel(concepts)
    await openLinks(wrapper)
    store.dispatch.mockImplementation(
      (type, { id, entity_concept_links: links }) =>
        new Promise(resolve => {
          setTimeout(() => {
            store.state.selectedConcepts.get(id).entity_concept_links = links
            resolve()
          })
        })
    )

    await clickTag(wrapper, '.concept-links .tag', 'Tree')
    await clickTag(wrapper, '.concept-links .tag', 'Rock')

    await vi.waitFor(() =>
      expect(
        concepts.map(concept =>
          store.state.selectedConcepts.get(concept.id).entity_concept_links
        )
      ).toEqual([
        ['asset-1', 'asset-2'],
        ['asset-1', 'asset-2']
      ])
    )
  })

  test('keeps the links open while the selection grows', async () => {
    const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
    const { store, wrapper } = await mountPanel([concepts[0]])
    await openLinks(wrapper)

    store.state.nbSelectedTasks = 0
    store.state.selectedConcepts = toSelection(concepts)
    await flushPromises()

    expect(wrapper.find('.concept-links').exists()).toBe(true)
  })
})

describe('ActionPanel, Escape', () => {
  const concept = buildConcept('concept-1')
  const pageElements = []
  let store
  let wrapper

  const addToPage = (tag, className = '') => {
    const element = document.createElement(tag)
    element.className = className
    document.body.appendChild(element)
    pageElements.push(element)
    return element
  }

  beforeEach(async () => {
    localStorage.clear()
    ;({ store, wrapper } = await mountPanel([concept]))
    store.commit = vi.fn()
  })

  afterEach(() => {
    pageElements.splice(0).forEach(element => element.remove())
  })

  test('clears the task selection on an Escape on the page', () => {
    pressEscape(addToPage('a'))

    expect(store.commit).toHaveBeenCalledWith('CLEAR_SELECTED_TASKS')
  })

  test('clears the task selection on an Escape from an empty field', () => {
    // The comment box of the task panel takes the focus by itself.
    pressEscape(addToPage('textarea'))

    expect(store.commit).toHaveBeenCalledWith('CLEAR_SELECTED_TASKS')
  })

  test('clears the task selection on an Escape from a checkbox', () => {
    const checkbox = addToPage('input')
    checkbox.type = 'checkbox'

    pressEscape(checkbox)

    expect(store.commit).toHaveBeenCalledWith('CLEAR_SELECTED_TASKS')
  })

  test('keeps the selection on an Escape typed in a field holding text', () => {
    const textarea = addToPage('textarea')
    textarea.value = 'Draft comment'

    pressEscape(textarea)

    expect(store.commit).not.toHaveBeenCalled()
  })

  test('keeps the selection on an Escape a list took to close', () => {
    const combobox = addToPage('div')
    combobox.addEventListener('keydown', event => event.preventDefault())

    pressEscape(combobox)

    expect(store.commit).not.toHaveBeenCalled()
  })

  test('keeps the selection on an Escape that closes a modal', () => {
    addToPage('div', 'modal is-active')

    pressEscape(document.body)

    expect(store.commit).not.toHaveBeenCalled()
  })

  test('clears the selection once per Escape after selection changes', async () => {
    store.state.selectedConcepts = toSelection([
      concept,
      buildConcept('concept-2')
    ])
    await flushPromises()
    store.state.selectedConcepts = toSelection([concept])
    await flushPromises()

    pressEscape(document.body)

    expect(store.commit).toHaveBeenCalledTimes(1)
  })

  test('stops listening once the selection is gone', async () => {
    store.state.nbSelectedTasks = 0
    store.state.selectedConcepts = toSelection([])
    await flushPromises()

    pressEscape(document.body)

    expect(store.commit).not.toHaveBeenCalled()
  })

  test('stops listening once closed', () => {
    wrapper.unmount()

    pressEscape(document.body)

    expect(store.commit).not.toHaveBeenCalled()
  })
})

// The task panel shows the action panel once something is selected: it
// opens with its selection already made.
describe('ActionPanel, opened on a task selection', () => {
  const task = {
    id: 'task-1',
    project_id: 'production-1',
    task_type_id: 'task-type-1'
  }

  const otherTask = { ...task, id: 'task-2' }

  const mountOnShots = (tasks = [task]) =>
    mountPanel([], { path: '/productions/production-1/shots', tasks })

  const confirmButtons = wrapper =>
    wrapper.findAll('.action-bar .confirm-button').map(button => button.text())

  const select = async (store, tasks) => {
    store.state.selectedTasks = toSelection(tasks)
    store.state.nbSelectedTasks = tasks.length
    await flushPromises()
  }

  beforeEach(() => {
    localStorage.clear()
  })

  test('clears the task selection on an Escape on the page', async () => {
    const { store } = await mountOnShots()
    store.commit = vi.fn()

    pressEscape(document.body)

    expect(store.commit).toHaveBeenCalledWith('CLEAR_SELECTED_TASKS')
  })

  test('opens no bar on a single task', async () => {
    localStorage.setItem('entities--selected-bar', 'priorities')

    const { wrapper } = await mountOnShots()

    expect(wrapper.find('.menu').exists()).toBe(true)
    expect(wrapper.find('.action-bar').exists()).toBe(false)
  })

  test('keeps the bar opened on a task for the next one', async () => {
    const { store, wrapper } = await mountOnShots()
    await openStatusBar(wrapper)

    await select(store, [otherTask])

    expect(confirmButtons(wrapper)).toEqual(['tasks.change_task_status'])
  })

  test('opens a bar once a second task joins the selection', async () => {
    const { store, wrapper } = await mountOnShots()

    await select(store, [task, otherTask])

    expect(confirmButtons(wrapper)).toEqual(['tasks.change_task_status'])
  })

  test('opens the bar used last on several tasks', async () => {
    localStorage.setItem('entities--selected-bar', 'priorities')

    const { wrapper } = await mountOnShots([task, otherTask])

    expect(confirmButtons(wrapper)).toEqual(['tasks.change_priority'])
  })

  // The assets, shots and edits pages share the bar used last, which may
  // also come from a selection of lines or of empty cells.
  test.each(['delete-assets', 'delete-shots', 'create-tasks'])(
    'opens the status bar rather than %s, used last but not offered',
    async lastBar => {
      localStorage.setItem('entities--selected-bar', lastBar)

      const { wrapper } = await mountOnShots([task, otherTask])

      expect(confirmButtons(wrapper)).toEqual(['tasks.change_task_status'])
    }
  )

  test('draws the assignment, priority and export entries with Lucide', async () => {
    const { wrapper } = await mountOnShots()

    expect(
      wrapper
        .find('.menu-item[title="menu.assign_tasks"]')
        .findComponent(UserCheckIcon)
        .exists()
    ).toBe(true)
    expect(
      wrapper
        .find('.menu-item[title="menu.change_priority"]')
        .findComponent(AlertCircleIcon)
        .exists()
    ).toBe(true)
    expect(
      wrapper
        .find('.menu-item[title="main.csv.export_file"]')
        .findComponent(FileDownIcon)
        .exists()
    ).toBe(true)
  })

  test('offers no task creation without empty cells', async () => {
    const { wrapper } = await mountPanel([], {
      path: '/productions/production-1/shots',
      tasks: [task, { ...task, id: 'task-2' }]
    })

    expect(wrapper.find('.menu > [title="menu.create_tasks"]').exists()).toBe(
      false
    )
  })

  // The store of these tests offers no status, like a selection of tasks
  // whose productions share none.
  test('changes nothing without a status to apply', async () => {
    const { store, wrapper } = await mountOnShots()
    await openStatusBar(wrapper)
    store.dispatch.mockClear()

    const button = wrapper.find('.action-bar .confirm-button')
    await button.trigger('click')
    await flushPromises()

    expect(store.dispatch.mock.calls).toEqual([])
    expect(button.classes()).not.toContain('is-loading')
  })

  // Without episodes, these pages carry no episode in their route.
  test.each([
    ['shot', '/productions/production-1/shots/shot-1'],
    ['edit', '/productions/production-1/edits/edit-1']
  ])(
    'clears the task selection on an Escape on the %s page',
    async (name, path) => {
      const { store } = await mountPanel([], { path, tasks: [task] })
      store.commit = vi.fn()

      pressEscape(document.body)

      expect(store.commit).toHaveBeenCalledWith('CLEAR_SELECTED_TASKS')
    }
  )
})

describe('ActionPanel, status change', () => {
  const tasks = ['task-1', 'task-2', 'task-3'].map(id => ({
    id,
    project_id: 'production-1',
    task_type_id: 'task-type-1',
    task_status_id: 'status-wip'
  }))
  const statuses = [
    { id: 'status-retake', name: 'Retake', short_name: 'retake' },
    { id: 'status-wip', name: 'Work In Progress', short_name: 'wip' }
  ]

  const mountOnStatusBar = async options => {
    const mounted = await mountPanel([], options)
    if (options.tasks.length === 1) await openStatusBar(mounted.wrapper)
    return mounted
  }

  const mountOnShots = (selection = tasks, options = {}) =>
    mountOnStatusBar({
      path: '/productions/production-1/shots',
      statuses,
      tasks: selection,
      ...options
    })

  const chooseStatus = async (wrapper, statusId) => {
    wrapper
      .findComponent(ComboboxStatus)
      .vm.$emit('update:model-value', statusId)
    await flushPromises()
  }

  const confirmButton = wrapper => wrapper.find('.action-bar .confirm-button')
  const barError = wrapper => wrapper.find('.action-bar p.is-danger')
  const commentField = wrapper => wrapper.find('.action-bar textarea')
  const modal = wrapper => wrapper.findComponent(ConfirmModal)
  const statusCombo = wrapper => wrapper.findComponent(ComboboxStatus)
  const isButtonDisabled = wrapper =>
    confirmButton(wrapper).attributes('aria-disabled') === 'true' &&
    confirmButton(wrapper).classes().includes('is-disabled')
  const pressCtrlEnter = wrapper =>
    commentField(wrapper).trigger('keydown', { key: 'Enter', ctrlKey: true })
  // `trigger` cannot set the click count: `detail` is read-only on its event.
  const clickButtonAtCount = async (wrapper, clickCount) => {
    confirmButton(wrapper).element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: clickCount })
    )
    await flushPromises()
  }

  const statusChanges = store =>
    store.dispatch.mock.calls
      .filter(([action]) => action === 'changeSelectedTaskStatus')
      .map(([, payload]) => payload)

  const refusal = () => {
    const err = new Error('Refused')
    errors.markRequestFailure(err)
    return err
  }

  beforeEach(() => {
    localStorage.clear()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('with one task', () => {
    const mountOnOneTask = options => mountOnShots([tasks[0]], options)

    test('tells when the change fails', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { store, wrapper } = await mountOnOneTask()
      const failure = refusal()
      store.dispatch.mockRejectedValueOnce(failure)
      await chooseStatus(wrapper, 'status-retake')
      await commentField(wrapper).setValue('Check the timing')

      await confirmButton(wrapper).trigger('click')
      await flushPromises()

      expect(barError(wrapper).text()).toBe('tasks.change_task_status_error')
      expect(confirmButton(wrapper).classes()).not.toContain('is-loading')
      expect(commentField(wrapper).element.value).toBe('Check the timing')
      expect(consoleError).toHaveBeenCalledWith(failure)
    })

    test('clears the failure on the next try', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { store, wrapper } = await mountOnOneTask()
      store.dispatch.mockRejectedValueOnce(refusal())
      await chooseStatus(wrapper, 'status-retake')
      await confirmButton(wrapper).trigger('click')
      await flushPromises()
      expect(barError(wrapper).exists()).toBe(true)

      await confirmButton(wrapper).trigger('click')

      expect(barError(wrapper).exists()).toBe(false)
    })

    test('forgets the failure once the selection changes', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { store, wrapper } = await mountOnOneTask()
      store.dispatch.mockRejectedValueOnce(refusal())
      await chooseStatus(wrapper, 'status-retake')
      await confirmButton(wrapper).trigger('click')
      await flushPromises()
      expect(barError(wrapper).exists()).toBe(true)

      store.state.selectedTasks.set('task-2', tasks[1])
      await flushPromises()

      expect(barError(wrapper).exists()).toBe(false)
    })

    // A failed request is already reported: anything else is a bug that must
    // reach Sentry.
    test('leaves a bug unhandled', async () => {
      const errorHandler = vi.fn()
      const { store, wrapper } = await mountOnOneTask({ errorHandler })
      const bug = new TypeError('Not a request failure')
      store.dispatch.mockRejectedValueOnce(bug)
      await chooseStatus(wrapper, 'status-retake')

      await confirmButton(wrapper).trigger('click')
      await flushPromises()

      expect(errorHandler.mock.calls[0][0]).toBe(bug)
      expect(barError(wrapper).exists()).toBe(true)
      expect(confirmButton(wrapper).classes()).not.toContain('is-loading')
    })

    test('changes the task without asking', async () => {
      const { store, wrapper } = await mountOnOneTask()
      await chooseStatus(wrapper, 'status-retake')

      await confirmButton(wrapper).trigger('click')
      await flushPromises()

      expect(modal(wrapper).props('active')).toBe(false)
      expect(statusChanges(store)).toEqual([
        { taskStatusId: 'status-retake', comment: '' }
      ])
    })

    // The list of statuses lies over the button: the second click of a double
    // click on a status lands on it.
    test('ignores the second click of a double click', async () => {
      const { store, wrapper } = await mountOnOneTask()
      await chooseStatus(wrapper, 'status-retake')

      await clickButtonAtCount(wrapper, 2)

      expect(statusChanges(store)).toEqual([])
      expect(statusCombo(wrapper).props('modelValue')).toBe('status-retake')
    })

    test('answers the click after a double click', async () => {
      const { store, wrapper } = await mountOnOneTask()
      await chooseStatus(wrapper, 'status-retake')
      await clickButtonAtCount(wrapper, 2)

      await clickButtonAtCount(wrapper, 1)

      expect(statusChanges(store)).toEqual([
        { taskStatusId: 'status-retake', comment: '' }
      ])
    })

    test('sends the change once on a key pressed twice', async () => {
      const { store, wrapper } = await mountOnOneTask()
      await chooseStatus(wrapper, 'status-retake')
      await commentField(wrapper).setValue('Check the timing')
      let finish = null
      store.dispatch.mockReturnValueOnce(
        new Promise(resolve => {
          finish = resolve
        })
      )

      await pressCtrlEnter(wrapper)
      await pressCtrlEnter(wrapper)
      finish()
      await flushPromises()

      expect(statusChanges(store)).toHaveLength(1)
    })
  })

  describe('with several tasks', () => {
    test('asks before changing them', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')

      await confirmButton(wrapper).trigger('click')

      expect(modal(wrapper).props('active')).toBe(true)
      expect(statusChanges(store)).toEqual([])
    })

    test('does not ask on the second click of a double click', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')

      await clickButtonAtCount(wrapper, 2)

      expect(modal(wrapper).props('active')).toBe(false)
      expect(statusChanges(store)).toEqual([])

      await clickButtonAtCount(wrapper, 1)

      expect(modal(wrapper).props('active')).toBe(true)
    })

    test.each(['ctrl', 'meta'])('asks on %s+Enter', async modifier => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')

      await commentField(wrapper).trigger('keydown', {
        key: 'Enter',
        [`${modifier}Key`]: true
      })

      expect(modal(wrapper).props('active')).toBe(true)
      expect(statusChanges(store)).toEqual([])
    })

    test('changes them once confirmed', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')
      await commentField(wrapper).setValue('Check the timing')
      await confirmButton(wrapper).trigger('click')

      modal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(statusChanges(store)).toEqual([
        { taskStatusId: 'status-retake', comment: 'Check the timing' }
      ])
      expect(modal(wrapper).props('active')).toBe(false)
      expect(commentField(wrapper).element.value).toBe('')
    })

    test('shows the change running in the modal', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')
      let finish = null
      store.dispatch.mockReturnValueOnce(
        new Promise(resolve => {
          finish = resolve
        })
      )
      await confirmButton(wrapper).trigger('click')

      modal(wrapper).vm.$emit('confirm')
      await flushPromises()
      expect(modal(wrapper).props('isLoading')).toBe(true)

      finish()
      await flushPromises()
      expect(modal(wrapper).props('isLoading')).toBe(false)
    })

    test('stays open on a cancel while the change runs', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')
      let finish = null
      store.dispatch.mockReturnValueOnce(
        new Promise(resolve => {
          finish = resolve
        })
      )
      await confirmButton(wrapper).trigger('click')
      modal(wrapper).vm.$emit('confirm')
      await flushPromises()

      modal(wrapper).vm.$emit('cancel')
      await flushPromises()

      expect(modal(wrapper).props('active')).toBe(true)

      finish()
      await flushPromises()

      expect(modal(wrapper).props('active')).toBe(false)
    })

    test('changes nothing on a cancel, and keeps what was typed', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')
      await commentField(wrapper).setValue('Check the timing')
      await confirmButton(wrapper).trigger('click')

      modal(wrapper).vm.$emit('cancel')
      await flushPromises()

      expect(modal(wrapper).props('active')).toBe(false)
      expect(statusChanges(store)).toEqual([])
      expect(commentField(wrapper).element.value).toBe('Check the timing')
      expect(statusCombo(wrapper).props('modelValue')).toBe('status-retake')
    })

    test('keeps the modal open on a failure', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { store, wrapper } = await mountOnShots()
      store.dispatch.mockRejectedValueOnce(refusal())
      await chooseStatus(wrapper, 'status-retake')
      await commentField(wrapper).setValue('Check the timing')
      await confirmButton(wrapper).trigger('click')

      modal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(modal(wrapper).props('active')).toBe(true)
      expect(modal(wrapper).props('isError')).toBe(true)
      expect(modal(wrapper).props('isLoading')).toBe(false)
      expect(commentField(wrapper).element.value).toBe('Check the timing')
    })

    test('reopens without the past failure', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { store, wrapper } = await mountOnShots()
      store.dispatch.mockRejectedValueOnce(refusal())
      await chooseStatus(wrapper, 'status-retake')
      await confirmButton(wrapper).trigger('click')
      modal(wrapper).vm.$emit('confirm')
      await flushPromises()
      modal(wrapper).vm.$emit('cancel')
      await flushPromises()
      expect(barError(wrapper).exists()).toBe(true)

      await confirmButton(wrapper).trigger('click')

      expect(modal(wrapper).props('active')).toBe(true)
      expect(modal(wrapper).props('isError')).toBe(false)
    })

    // The same status often goes to one batch of tasks after another.
    test('keeps the status sent for the next tasks', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')
      await commentField(wrapper).setValue('Check the timing')
      await confirmButton(wrapper).trigger('click')
      modal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(statusCombo(wrapper).props('modelValue')).toBe('status-retake')
      expect(commentField(wrapper).element.value).toBe('')

      store.state.selectedTasks.delete('task-3')
      store.state.nbSelectedTasks = 2
      await flushPromises()
      await confirmButton(wrapper).trigger('click')
      modal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(statusChanges(store)).toEqual([
        { taskStatusId: 'status-retake', comment: 'Check the timing' },
        { taskStatusId: 'status-retake', comment: '' }
      ])
    })

    test('keeps the chosen status after a failure', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { store, wrapper } = await mountOnShots()
      store.dispatch.mockRejectedValueOnce(refusal())
      await chooseStatus(wrapper, 'status-retake')
      await confirmButton(wrapper).trigger('click')

      modal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(statusCombo(wrapper).props('modelValue')).toBe('status-retake')
    })

    test('keeps the chosen status while the selection changes', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseStatus(wrapper, 'status-retake')

      store.state.selectedTasks.delete('task-3')
      await flushPromises()

      expect(statusCombo(wrapper).props('modelValue')).toBe('status-retake')
    })
  })

  describe('with no status chosen', () => {
    test('invites to select a status, out of the list of statuses', async () => {
      const { wrapper } = await mountOnShots()

      const combo = statusCombo(wrapper)
      expect(combo.props('modelValue')).toBe('')
      expect(combo.props('placeholder')).toBe('tasks.select_status')
      expect(combo.props('taskStatusList')).toEqual(statuses)
    })

    // Disabled in the look and for assistive technologies only: a native
    // disabled would drop the focus the modal gives back to the button.
    test('sends nothing without a comment', async () => {
      const { store, wrapper } = await mountOnShots()

      expect(isButtonDisabled(wrapper)).toBe(true)
      expect(confirmButton(wrapper).attributes('disabled')).toBeUndefined()
      await confirmButton(wrapper).trigger('click')
      await pressCtrlEnter(wrapper)
      await flushPromises()

      expect(modal(wrapper).props('active')).toBe(false)
      expect(statusChanges(store)).toEqual([])
    })

    test('takes a blank comment for no comment', async () => {
      const { wrapper } = await mountOnShots()

      await commentField(wrapper).setValue('  \n ')

      expect(isButtonDisabled(wrapper)).toBe(true)
      expect(confirmButton(wrapper).text()).toBe('tasks.change_task_status')
    })

    test('posts a comment alone once confirmed', async () => {
      const { store, wrapper } = await mountOnShots()
      await commentField(wrapper).setValue('Check the timing')
      expect(confirmButton(wrapper).text()).toBe('tasks.post_comment_on_tasks')

      await confirmButton(wrapper).trigger('click')
      expect(modal(wrapper).props('active')).toBe(true)
      expect(modal(wrapper).props('text')).toBe('tasks.confirm_post_comment')
      expect(statusChanges(store)).toEqual([])

      modal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(statusChanges(store)).toEqual([
        { taskStatusId: '', comment: 'Check the timing' }
      ])
    })

    test('posts a comment on one task without asking', async () => {
      const { store, wrapper } = await mountOnShots([tasks[0]])
      await commentField(wrapper).setValue('Check the timing')

      await confirmButton(wrapper).trigger('click')
      await flushPromises()

      expect(modal(wrapper).props('active')).toBe(false)
      expect(statusChanges(store)).toEqual([
        { taskStatusId: '', comment: 'Check the timing' }
      ])
    })

    test('changes nothing with a list of statuses left empty', async () => {
      const { store, wrapper } = await mountOnShots(tasks, { statuses: [] })

      await pressCtrlEnter(wrapper)
      await flushPromises()

      expect(statusChanges(store)).toEqual([])
    })
  })

  // Zou refuses an artist a status they cannot use, even the one the task
  // already holds. An artist there is the role user on the production of each
  // task, whatever `isCurrentUserArtist` says: it holds vendors, and reads the
  // global role out of a production page.
  describe('as an artist', () => {
    const artistStatuses = [
      {
        id: 'status-retake',
        name: 'Retake',
        short_name: 'retake',
        is_artist_allowed: false
      },
      {
        id: 'status-wip',
        name: 'Work In Progress',
        short_name: 'wip',
        is_artist_allowed: true
      }
    ]
    const taskOn = (id, statusId, projectId = 'production-1') => ({
      id,
      project_id: projectId,
      task_type_id: 'task-type-1',
      task_status_id: statusId
    })
    const mountAsArtist = (selection, options = {}) =>
      mountOnShots(selection, {
        isArtist: true,
        role: 'user',
        statuses: artistStatuses,
        ...options
      })

    test('keeps a status they can use', async () => {
      const { wrapper } = await mountAsArtist([
        taskOn('task-1', 'status-wip'),
        taskOn('task-2', 'status-wip')
      ])

      await commentField(wrapper).setValue('Check the timing')

      expect(isButtonDisabled(wrapper)).toBe(false)
    })

    test('asks for a status when a task holds one they cannot use', async () => {
      const { store, wrapper } = await mountAsArtist([
        taskOn('task-1', 'status-wip'),
        taskOn('task-2', 'status-retake')
      ])

      await commentField(wrapper).setValue('Check the timing')

      expect(isButtonDisabled(wrapper)).toBe(true)
      expect(confirmButton(wrapper).text()).toBe('tasks.change_task_status')
      await pressCtrlEnter(wrapper)
      await flushPromises()
      expect(modal(wrapper).props('active')).toBe(false)
      expect(statusChanges(store)).toEqual([])

      await chooseStatus(wrapper, 'status-wip')

      expect(isButtonDisabled(wrapper)).toBe(false)
    })

    test.each([
      ['a vendor', { role: 'vendor' }],
      ['a supervisor of this production', { role: 'supervisor' }],
      ['an admin listed as an artist on this production', { isAdmin: true }]
    ])('lets %s post a comment alone', async (_, options) => {
      const { wrapper } = await mountAsArtist(
        ['task-1', 'task-2'].map(id => taskOn(id, 'status-retake')),
        options
      )

      await commentField(wrapper).setValue('Check the timing')

      expect(isButtonDisabled(wrapper)).toBe(false)
    })

    test('stops a manager elsewhere who is an artist here', async () => {
      const { wrapper } = await mountAsArtist(
        ['task-1', 'task-2'].map(id => taskOn(id, 'status-retake')),
        { isArtist: false }
      )

      await commentField(wrapper).setValue('Check the timing')

      expect(isButtonDisabled(wrapper)).toBe(true)
    })

    test.each([
      ['status-retake', 'status-wip', false],
      ['status-wip', 'status-retake', true]
    ])(
      'reads the role per production, on %s and %s',
      async (statusHere, statusThere, isStopped) => {
        const { wrapper } = await mountAsArtist(
          [
            taskOn('task-1', statusHere),
            taskOn('task-2', statusThere, 'production-2')
          ],
          { role: 'supervisor', projectRoles: { 'production-2': 'user' } }
        )

        await commentField(wrapper).setValue('Check the timing')

        expect(isButtonDisabled(wrapper)).toBe(isStopped)
      }
    )
  })

  // On My Tasks, the panel follows the role on the studio: a person may be a
  // client on the production of a selected task. Zou refuses them a status
  // that production closes to clients, even the one the task already holds.
  // The setting of the production wins over the one of the studio.
  describe('as a client of the production of a task, on My Tasks', () => {
    const clientStatuses = [
      {
        id: 'status-retake',
        name: 'Retake',
        short_name: 'retake',
        is_client_allowed: true
      },
      {
        id: 'status-wip',
        name: 'Work In Progress',
        short_name: 'wip',
        is_client_allowed: false
      }
    ]
    const productions = [
      {
        id: 'production-2',
        task_statuses_link: {
          'status-retake': { is_client_allowed: false },
          'status-wip': { is_client_allowed: true }
        }
      }
    ]
    const taskOn = (id, statusId) => ({
      id,
      project_id: 'production-2',
      task_type_id: 'task-type-1',
      task_status_id: statusId
    })
    const mountAsClient = selection => {
      localStorage.setItem('todos--selected-bar', 'change-status')
      return mountOnStatusBar({
        path: '/my-tasks',
        role: 'user',
        projectRoles: { 'production-2': 'client' },
        statuses: clientStatuses,
        productions,
        tasks: selection
      })
    }

    test('keeps a status the production of the task opens to clients', async () => {
      const { wrapper } = await mountAsClient([taskOn('task-1', 'status-wip')])

      await commentField(wrapper).setValue('Check the timing')

      expect(isButtonDisabled(wrapper)).toBe(false)
    })

    test('asks for a status when the production of a task closes its status to clients', async () => {
      const { store, wrapper } = await mountAsClient([
        taskOn('task-1', 'status-wip'),
        taskOn('task-2', 'status-retake')
      ])

      await commentField(wrapper).setValue('Check the timing')

      expect(isButtonDisabled(wrapper)).toBe(true)
      await pressCtrlEnter(wrapper)
      await flushPromises()
      expect(statusChanges(store)).toEqual([])
    })
  })

  // My Tasks lists the tasks of several productions: the bar offers the
  // statuses they all use.
  describe('on My Tasks', () => {
    const productions = [
      { id: 'production-1', task_statuses: ['status-retake', 'status-wip'] },
      { id: 'production-2', task_statuses: ['status-wip'] }
    ]
    const otherTask = { ...tasks[0], id: 'task-4', project_id: 'production-2' }

    const mountOnMyTasks = selection => {
      localStorage.setItem('todos--selected-bar', 'change-status')
      return mountOnStatusBar({
        path: '/my-tasks',
        productions,
        statuses,
        tasks: selection
      })
    }

    const select = async (store, selection) => {
      store.state.selectedTasks = toSelection(selection)
      store.state.nbSelectedTasks = selection.length
      await flushPromises()
    }

    // A click on a task replaces the selection, whose size stays.
    test('offers the statuses of a task clicked in place of another', async () => {
      const { store, wrapper } = await mountOnMyTasks([tasks[0]])
      expect(statusCombo(wrapper).props('taskStatusList')).toEqual(statuses)

      await select(store, [otherTask])

      expect(statusCombo(wrapper).props('taskStatusList')).toEqual([
        statuses[1]
      ])
    })

    test('drops a chosen status a selected task does not use', async () => {
      const { store, wrapper } = await mountOnMyTasks([tasks[0]])
      await chooseStatus(wrapper, 'status-retake')

      await select(store, [tasks[0], otherTask])

      expect(statusCombo(wrapper).props('modelValue')).toBe('')
      expect(isButtonDisabled(wrapper)).toBe(true)
    })

    test('keeps a chosen status every selected task uses', async () => {
      const { store, wrapper } = await mountOnMyTasks([tasks[0]])
      await chooseStatus(wrapper, 'status-wip')

      await select(store, [otherTask])

      expect(statusCombo(wrapper).props('modelValue')).toBe('status-wip')
    })
  })
})

describe('ActionPanel, opened on empty cells', () => {
  const task = {
    id: 'task-1',
    project_id: 'production-1',
    task_type_id: 'task-type-1'
  }

  const mountOnShots = options =>
    mountPanel([], { path: '/productions/production-1/shots', ...options })

  const confirmButtons = wrapper =>
    wrapper.findAll('.action-bar .confirm-button').map(button => button.text())

  beforeEach(() => {
    localStorage.clear()
  })

  test.each([
    ['the status bar', null],
    ['the bar used last', 'priorities']
  ])('opens the task creation rather than %s', async (name, lastBar) => {
    if (lastBar) localStorage.setItem('entities--selected-bar', lastBar)

    const { wrapper } = await mountOnShots({ validations: 2 })

    expect(confirmButtons(wrapper)).toEqual(['tasks.create_for_selection'])
  })

  test('offers the task creation beside selected tasks', async () => {
    const { wrapper } = await mountOnShots({
      tasks: [task, { ...task, id: 'task-2' }],
      validations: 2
    })

    expect(wrapper.find('.menu > [title="menu.create_tasks"]').exists()).toBe(
      true
    )
  })

  test('opens no bar to a user who cannot create tasks', async () => {
    const { wrapper } = await mountOnShots({
      role: 'supervisor',
      validations: 2
    })

    expect(wrapper.find('.menu').exists()).toBe(true)
    expect(wrapper.find('.action-bar').exists()).toBe(false)
  })

  test('leaves the status bar once the last task is unselected', async () => {
    const { store, wrapper } = await mountOnShots({
      tasks: [task],
      validations: 2
    })
    expect(confirmButtons(wrapper)).toEqual(['tasks.change_task_status'])

    store.state.nbSelectedTasks = 0
    store.state.selectedTasks = toSelection([])
    await flushPromises()

    expect(confirmButtons(wrapper)).toEqual(['tasks.create_for_selection'])
  })

  // The created tasks take the place of the empty cells in the selection.
  test('leaves the task creation once its cells hold tasks', async () => {
    const tasks = [task, { ...task, id: 'task-2' }]
    const { store, wrapper } = await mountOnShots({ tasks, validations: 1 })
    await wrapper.find('.menu > [title="menu.create_tasks"]').trigger('click')
    expect(confirmButtons(wrapper)).toEqual(['tasks.create_for_selection'])

    store.state.nbSelectedValidations = 0
    store.state.nbSelectedTasks = 3
    store.state.selectedTasks = toSelection([...tasks, { ...task, id: 'task-3' }])
    await flushPromises()

    expect(confirmButtons(wrapper)).toEqual(['tasks.change_task_status'])
  })

  test('closes the task creation of the sequences once its cells hold tasks', async () => {
    const { store, wrapper } = await mountPanel([], {
      path: '/productions/production-1/sequences',
      validations: 2
    })
    expect(confirmButtons(wrapper)).toEqual(['tasks.create_for_selection'])

    store.state.nbSelectedValidations = 0
    store.state.nbSelectedTasks = 2
    store.state.selectedTasks = toSelection([task, { ...task, id: 'task-2' }])
    await flushPromises()

    expect(wrapper.find('.menu').exists()).toBe(true)
    expect(wrapper.find('.action-bar').exists()).toBe(false)
  })

  // Regression: the bar was chosen before the custom actions of the tasks
  // joining the selection were listed, so the status bar opened instead.
  test('reopens the custom actions used last once tasks join the cells', async () => {
    localStorage.setItem('entities--selected-bar', 'custom-actions')
    const { store, wrapper } = await mountOnShots({
      customActions: [{ id: 'action-1', name: 'Render', url: 'https://a.test' }],
      validations: 1
    })

    store.state.nbSelectedValidations = 0
    store.state.nbSelectedTasks = 2
    store.state.selectedTasks = toSelection([task, { ...task, id: 'task-2' }])
    await flushPromises()

    expect(wrapper.find('.custom-action-combobox').exists()).toBe(true)
  })
})

describe('ActionPanel, task creation', () => {
  const createButton = wrapper => wrapper.find('.action-bar .confirm-button')

  beforeEach(() => {
    localStorage.clear()
  })

  // The sequences went through the episode route, whatever the production.
  test.each([
    ['/productions/production-1/assets', 'assets'],
    ['/productions/production-1/shots', 'shots'],
    ['/productions/production-1/edits', 'edits'],
    ['/productions/production-1/sequences', 'sequences'],
    ['/productions/production-1/episodes/episode-1/sequences', 'sequences'],
    ['/productions/production-1/episodes', 'episodes']
  ])('creates the tasks of %s as %s', async (path, type) => {
    const { store, wrapper } = await mountPanel([], { path, validations: 1 })

    await createButton(wrapper).trigger('click')

    expect(store.dispatch).toHaveBeenCalledWith('createSelectedTasks', {
      type,
      projectId: 'production-1'
    })
  })

  describe('after a failure', () => {
    const error = new Error('HTTP 500')
    const failure = wrapper => wrapper.find('.action-bar .task-creation-error')
    let consoleError

    const mountFailing = async ({ validations = 1 } = {}) => {
      const mounted = await mountPanel([], {
        path: '/productions/production-1/sequences',
        validations
      })
      mounted.store.dispatch.mockImplementation(action =>
        action === 'createSelectedTasks'
          ? Promise.reject(error)
          : Promise.resolve()
      )
      return mounted
    }

    beforeEach(() => {
      consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      consoleError.mockRestore()
    })

    test('shows the failure in the task creation bar', async () => {
      const { wrapper } = await mountFailing()

      await createButton(wrapper).trigger('click')
      await flushPromises()

      expect(failure(wrapper).text()).toBe('tasks.create_tasks_sequence_failed')
      expect(consoleError).toHaveBeenCalledWith(error)
    })

    test('announces the failure to screen readers', async () => {
      const { wrapper } = await mountFailing()

      await createButton(wrapper).trigger('click')
      await flushPromises()

      expect(failure(wrapper).attributes('role')).toBe('alert')
    })

    test('hides the failure once a new attempt starts', async () => {
      const { store, wrapper } = await mountFailing()
      await createButton(wrapper).trigger('click')
      await flushPromises()
      expect(failure(wrapper).exists()).toBe(true)

      store.dispatch.mockImplementation(() => new Promise(() => {}))
      await createButton(wrapper).trigger('click')

      expect(failure(wrapper).exists()).toBe(false)
    })

    // A click on another cell swaps the selection at the same count.
    test.each([
      [
        'another cell',
        store => {
          store.state.selectedValidations = new Map([['cell-2', {}]])
        }
      ],
      [
        'one more cell',
        store => {
          store.state.selectedValidations.set('cell-2', {})
          store.state.nbSelectedValidations = 2
        }
      ]
    ])('hides the failure once %s is selected', async (name, select) => {
      const { store, wrapper } = await mountFailing()
      await createButton(wrapper).trigger('click')
      await flushPromises()
      expect(failure(wrapper).exists()).toBe(true)

      select(store)
      await flushPromises()

      expect(createButton(wrapper).exists()).toBe(true)
      expect(failure(wrapper).exists()).toBe(false)
    })

    // After a partial failure, the store unselects the cells it created
    // before the failure reaches the panel.
    test('keeps the failure of a partial creation', async () => {
      const { store, wrapper } = await mountFailing({ validations: 2 })
      store.dispatch.mockImplementation(async action => {
        if (action === 'createSelectedTasks') {
          store.state.selectedValidations.delete('cell-1')
          store.state.nbSelectedValidations = 1
          throw error
        }
      })

      await createButton(wrapper).trigger('click')
      await flushPromises()

      expect(failure(wrapper).text()).toBe('tasks.create_tasks_sequence_failed')
    })
  })
})

describe('ActionPanel, entity deletion', () => {
  const deletions = [
    ['assets', 'menu.delete_assets'],
    ['shots', 'menu.delete_shots'],
    ['edits', 'menu.delete_edits']
  ]

  beforeEach(() => {
    localStorage.clear()
  })

  test.each(deletions)(
    'offers the deletion of the %s selected in the list',
    async (page, title) => {
      const { wrapper } = await mountPanel([], {
        path: `/productions/production-1/${page}`,
        lines: [{ id: 'line-1', canceled: false }]
      })

      expect(wrapper.find(`.menu > [title="${title}"]`).exists()).toBe(true)
    }
  )

  test.each(deletions)(
    'draws the Lucide trash on the deletion of %s',
    async (page, title) => {
      const { wrapper } = await mountPanel([], {
        path: `/productions/production-1/${page}`,
        lines: [{ id: 'line-1', canceled: false }]
      })

      expect(
        wrapper.find(`.menu > [title="${title}"]`).findComponent(TrashIcon).exists()
      ).toBe(true)
    }
  )
  test.each(deletions)(
    'offers no deletion of %s on empty cells only',
    async (page, title) => {
      const { wrapper } = await mountPanel([], {
        path: `/productions/production-1/${page}`,
        validations: 2
      })

      expect(wrapper.find(`.menu > [title="${title}"]`).exists()).toBe(false)
    }
  )
})

describe('ActionPanel, more actions menu', () => {
  const task = {
    id: 'task-1',
    project_id: 'production-1',
    task_type_id: 'task-type-1'
  }

  const mountOnShots = role =>
    mountPanel([], {
      path: '/productions/production-1/shots',
      role,
      tasks: [task]
    })

  const moreButton = wrapper => wrapper.find('[title="menu.more_actions"]')

  const openMoreActions = async wrapper => {
    await moreButton(wrapper).trigger('click')
    return wrapper.findAll('.more-actions-list [role="option"]')
  }

  beforeEach(() => {
    localStorage.clear()
  })

  test('moves the secondary actions out of the bar', async () => {
    const { wrapper } = await mountOnShots('manager')

    expect(wrapper.find('.menu > [title="menu.subscribe"]').exists()).toBe(
      false
    )
    expect(wrapper.find('.menu > [title="menu.delete_tasks"]').exists()).toBe(
      false
    )
    const items = await openMoreActions(wrapper)
    expect(items.map(item => item.text())).toEqual([
      'menu.subscribe',
      'menu.delete_tasks'
    ])
  })

  test('keeps the manager actions for managers', async () => {
    const { wrapper } = await mountOnShots('supervisor')

    const items = await openMoreActions(wrapper)
    expect(items.map(item => item.text())).toEqual(['menu.subscribe'])
  })

  test('opens the bar of the chosen action', async () => {
    const { wrapper } = await mountOnShots('manager')

    const items = await openMoreActions(wrapper)
    await items[0].trigger('click')

    expect(wrapper.find('.more-actions-list').exists()).toBe(false)
    expect(moreButton(wrapper).classes()).toContain('active')
    expect(
      wrapper.findAll('.action-bar .confirm-button').map(button => button.text())
    ).toEqual(['tasks.subscribe_to_tasks'])
  })

  test('hides the menu without any secondary action', async () => {
    const { wrapper } = await mountPanel([buildConcept('concept-1')])

    expect(moreButton(wrapper).exists()).toBe(false)
  })
})

describe('ActionPanel, client comments copy', () => {
  const task = {
    id: 'task-1',
    project_id: 'production-1',
    task_type_id: 'task-type-1'
  }

  const mountOnShots = role =>
    mountPanel([], {
      path: '/productions/production-1/shots',
      role,
      tasks: [task]
    })

  const copyButton = wrapper =>
    wrapper.find('.menu [title="menu.copy_client_comments"]')

  const openCopyBar = async wrapper => {
    await copyButton(wrapper).trigger('click')
    return wrapper.find('.copy-client-comments')
  }

  beforeEach(() => {
    localStorage.clear()
  })

  test('is a manager action', async () => {
    const manager = await mountOnShots('manager')
    expect(copyButton(manager.wrapper).exists()).toBe(true)

    const supervisor = await mountOnShots('supervisor')
    expect(copyButton(supervisor.wrapper).exists()).toBe(false)
  })

  test('copies with the typed prefix and tells the result', async () => {
    const { store, wrapper } = await mountOnShots('manager')
    store.dispatch = vi.fn(() => Promise.resolve({ nbCopied: 2, nbSkipped: 1 }))

    const bar = await openCopyBar(wrapper)
    await bar.find('input').setValue('Client:')
    await bar.find('.confirm-button').trigger('click')
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('copyLastClientComments', {
      prefix: 'Client:'
    })
    expect(bar.find('.result').text()).toBe('tasks.client_comments_copied')
    expect(bar.find('.is-danger').exists()).toBe(false)
  })

  test('keeps the last prefix for the next copy', async () => {
    const first = await mountOnShots('manager')
    first.store.dispatch = vi.fn(() =>
      Promise.resolve({ nbCopied: 1, nbSkipped: 0 })
    )
    const bar = await openCopyBar(first.wrapper)
    await bar.find('input').setValue('Client:')
    await bar.find('.confirm-button').trigger('click')
    await flushPromises()

    const second = await mountOnShots('manager')
    const secondBar = await openCopyBar(second.wrapper)
    expect(secondBar.find('input').element.value).toBe('Client:')
  })

  test('tells when the copy fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { store, wrapper } = await mountOnShots('manager')
    store.dispatch = vi.fn(() => Promise.reject(new Error('refused')))

    const bar = await openCopyBar(wrapper)
    await bar.find('.confirm-button').trigger('click')
    await flushPromises()

    expect(bar.find('.is-danger').text()).toBe(
      'tasks.copy_client_comments_error'
    )
    expect(bar.find('.result').exists()).toBe(false)
    vi.restoreAllMocks()
  })
})

describe('ActionPanel, concept folders', () => {
  const openFolders = wrapper =>
    wrapper.find('[title="concepts.folders.move"]').trigger('click')

  // The targets wear the folder tile of the concepts page, not the tag of
  // the linked assets.
  const folderTiles = wrapper =>
    wrapper
      .find('.concept-folders')
      .findAllComponents(ConceptFolderTile)
      .map(tile => tile.props('name'))

  const clickFolder = (wrapper, name) =>
    wrapper
      .findAll('.concept-folders [role="button"]')
      [folderTiles(wrapper).indexOf(name)].trigger('click')

  beforeEach(() => {
    localStorage.clear()
  })

  test('moves the selected concepts to the picked folder', async () => {
    const { store, wrapper } = await mountPanel([
      buildConcept('concept-1'),
      buildConcept('concept-2')
    ])
    await openFolders(wrapper)

    await clickFolder(wrapper, 'Sets')
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('moveConcepts', {
      conceptIds: ['concept-1', 'concept-2'],
      folderId: 'folder-2'
    })
    expect(store.dispatch).toHaveBeenCalledWith('clearSelectedConcepts')
  })

  test('offers the way out of a folder to the concepts sorted in one', async () => {
    const sorted = { ...buildConcept('concept-1'), parent_id: 'folder-1' }
    const { store, wrapper } = await mountPanel([sorted])
    await openFolders(wrapper)
    expect(folderTiles(wrapper)).toEqual(['concepts.folders.none', 'Sets'])

    await clickFolder(wrapper, 'concepts.folders.none')
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('moveConcepts', {
      conceptIds: ['concept-1'],
      folderId: null
    })
  })

  test('offers only the folders to the unsorted concepts', async () => {
    const { wrapper } = await mountPanel([buildConcept('concept-1')])
    await openFolders(wrapper)

    expect(folderTiles(wrapper)).toEqual(['Characters', 'Sets'])
  })

  test('keeps the folders away from a publisher', async () => {
    const { wrapper } = await mountPanel([buildConcept('concept-1')], {
      role: 'user'
    })

    expect(wrapper.find('[title="concepts.folders.move"]').exists()).toBe(false)
    expect(wrapper.find('[title="menu.edit_concepts"]').exists()).toBe(true)
  })
})

describe('ActionPanel, assignation', () => {
  // Tasks of a department of the user, which let an empty field through.
  const tasks = ['task-1', 'task-2'].map(id => ({
    id,
    project_id: 'production-1',
    task_type_id: 'task-type-1'
  }))
  const person = { id: 'person-2', name: 'Jane Doe', departments: [] }

  const mountOnShots = (options = {}) => {
    localStorage.setItem('entities--selected-bar', 'assignation')
    return mountPanel([], {
      path: '/productions/production-1/shots',
      tasks,
      departments: ['department-1'],
      taskTypes: [{ id: 'task-type-1', department_id: 'department-1' }],
      stubs: { PeopleField: false },
      ...options
    })
  }

  const assignButton = wrapper => wrapper.find('.action-bar .confirm-button')
  const isButtonDisabled = wrapper =>
    assignButton(wrapper).attributes('aria-disabled') === 'true' &&
    assignButton(wrapper).classes().includes('is-disabled')
  const choosePerson = async wrapper => {
    wrapper.findComponent(PeopleField).vm.$emit('update:model-value', person)
    await flushPromises()
  }
  const assign = async wrapper => {
    await assignButton(wrapper).trigger('click')
    await flushPromises()
  }
  const assignations = store =>
    store.dispatch.mock.calls
      .filter(([action]) => action === 'assignSelectedTasks')
      .map(([, payload]) => payload)

  beforeEach(() => {
    localStorage.clear()
  })

  test('assigns the chosen person', async () => {
    const { store, wrapper } = await mountOnShots()
    await choosePerson(wrapper)

    await assign(wrapper)

    expect(assignations(store)).toEqual([{ personId: 'person-2' }])
  })

  test.each(['manager', 'supervisor'])(
    'assigns nobody for a %s with no chosen person',
    async role => {
      const { store, wrapper } = await mountOnShots({ role })

      await assign(wrapper)

      expect(assignations(store)).toEqual([])
      expect(isButtonDisabled(wrapper)).toBe(true)
    }
  )

  // An inactive account cannot log in: a task given to it would look staffed.
  describe('with an inactive person', () => {
    const inactivePerson = {
      id: 'person-3',
      name: 'John Gone',
      active: false,
      departments: []
    }
    const chooseInactivePerson = async wrapper => {
      wrapper
        .findComponent(PeopleField)
        .vm.$emit('update:model-value', inactivePerson)
      await flushPromises()
    }

    test('lists them with the rest of the team', async () => {
      const team = [person, inactivePerson]
      const { wrapper } = await mountOnShots({ team })

      expect(wrapper.findComponent(PeopleField).props('people')).toEqual(team)
    })

    test('refuses to assign them, and says why', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseInactivePerson(wrapper)

      await assign(wrapper)

      expect(assignations(store)).toEqual([])
      expect(isButtonDisabled(wrapper)).toBe(true)
      expect(wrapper.find('.assignation-inactive').text()).toBe(
        'tasks.assign_inactive'
      )
    })

    // Taking back the tasks of someone who left goes through this field.
    test('still unassigns them from the selected tasks', async () => {
      const { store, wrapper } = await mountOnShots()
      await chooseInactivePerson(wrapper)

      await wrapper.find('.clear-assignation-button.filler').trigger('click')
      await flushPromises()

      expect(
        store.dispatch.mock.calls
          .filter(([action]) => action === 'unassignPersonFromTasks')
          .map(([, { person }]) => person.id)
      ).toEqual(['person-3'])
    })

    test('says why to screen readers', async () => {
      const { wrapper } = await mountOnShots()
      const status = () => wrapper.find('.assignation-status')
      // A live region added with its text is not always announced.
      expect(status().attributes('role')).toBe('status')
      expect(status().text()).toBe('')

      await chooseInactivePerson(wrapper)

      expect(status().text()).toBe('tasks.assign_inactive')
      expect(assignButton(wrapper).attributes('aria-describedby')).toBe(
        status().attributes('id')
      )
    })

    test('says nothing for an active person', async () => {
      const { wrapper } = await mountOnShots()
      wrapper
        .findComponent(PeopleField)
        .vm.$emit('update:model-value', { ...person, active: true })
      await flushPromises()

      expect(wrapper.find('.assignation-inactive').exists()).toBe(false)
      expect(assignButton(wrapper).attributes('aria-describedby')).toBe(
        undefined
      )
    })

    // An admin may change the account while the person stays chosen: the
    // field keeps the object of the pick, and the team is not built again.
    test.each([
      ['turns inactive', true, false, true],
      ['comes back', false, true, false]
    ])(
      'follows the account of the chosen person when it %s',
      async (_, wasActive, isActive, isRefused) => {
        const chosen = { ...person, active: wasActive }
        const { store, wrapper } = await mountOnShots({ team: [chosen] })
        wrapper.findComponent(PeopleField).vm.$emit('update:model-value', chosen)
        await flushPromises()

        store.commit('EDIT_PEOPLE_END', { ...person, active: isActive })
        await flushPromises()

        expect(isButtonDisabled(wrapper)).toBe(isRefused)
      }
    )
  })

  test('assigns nobody on a second click, the field emptied', async () => {
    const { store, wrapper } = await mountOnShots()
    await choosePerson(wrapper)
    expect(isButtonDisabled(wrapper)).toBe(false)
    await assign(wrapper)

    await assign(wrapper)

    expect(assignations(store)).toEqual([{ personId: 'person-2' }])
    expect(isButtonDisabled(wrapper)).toBe(true)
  })

  // Nothing in the bar handles an artist or a vendor any more. The page of an
  // entity offers the bar to every other role: the role check alone hides it.
  test.each(['user', 'vendor'])('is hidden from the %s role', async role => {
    const { wrapper } = await mountOnShots({
      role,
      isArtist: true,
      path: '/productions/production-1/shots/shot-1'
    })

    expect(wrapper.find('[title="menu.assign_tasks"]').exists()).toBe(false)
    expect(wrapper.findComponent(PeopleField).exists()).toBe(false)
  })

  // Out of the department of the tasks, which closes the bar on a list.
  test('is offered to a supervisor on the page of an entity', async () => {
    const options = { role: 'supervisor', departments: ['department-2'] }
    const { wrapper: listPanel } = await mountOnShots(options)
    const { wrapper } = await mountOnShots({
      ...options,
      path: '/productions/production-1/shots/shot-1'
    })

    expect(listPanel.find('[title="menu.assign_tasks"]').exists()).toBe(false)
    expect(wrapper.find('[title="menu.assign_tasks"]').exists()).toBe(true)
  })
})

describe('ActionPanel, thumbnail from the preview', () => {
  test('sets the current frame once its switch is on', async () => {
    const { wrapper } = await mountPanel([], {
      path: '/productions/production-1/shots',
      tasks: [
        {
          id: 'task-1',
          project_id: 'production-1',
          task_type_id: 'task-type-1'
        }
      ],
      stubs: { ToggleButton: false }
    })
    await wrapper.setProps({ isMoviePreview: true })
    await wrapper.find('[title="menu.set_thumbnails"]').trigger('click')

    await wrapper.find('.confirm-button').trigger('click')
    await wrapper.find('[role="switch"]').trigger('click')
    await wrapper.find('.confirm-button').trigger('click')

    expect(wrapper.emitted('set-frame-thumbnail')).toEqual([[false], [true]])
  })
})

// The playlist player weighs more than the rest of the panel.
describe('ActionPanel, playlist of the selection', () => {
  const task = {
    id: 'task-1',
    project_id: 'production-1',
    task_type_id: 'task-type-1'
  }

  beforeEach(() => {
    localStorage.clear()
  })

  // Keep this test last: the modal stays loaded once a test opens a playlist.
  test('loads the playlist when it opens, not with the panel', async () => {
    const { wrapper } = await mountPanel([], {
      path: '/productions/production-1/shots',
      tasks: [task]
    })
    expect(playlistModal.loaded).toBe(false)

    await wrapper
      .find('.menu-item[title="menu.generate_playlist"]')
      .trigger('click')
    await wrapper.find('.confirm-button').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(playlistModal.loaded).toBe(true)
    expect(wrapper.findComponent({ name: 'ViewPlaylistModal' }).exists()).toBe(
      true
    )
  })
})
