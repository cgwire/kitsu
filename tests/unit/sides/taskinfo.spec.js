import { flushPromises, shallowMount } from '@vue/test-utils'
import { nextTick, reactive, shallowRef, TransitionGroup } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

// Pre-load the real store to avoid a circular-import race from child components.
import '@/lib/auth'

import { taskNavigation } from '@/composables/taskNavigation'

import TaskInfo from '@/components/sides/TaskInfo.vue'
import ActionPanel from '@/components/tops/ActionPanel.vue'
import PreviewPlayer from '@/components/players/players/PreviewPlayer.vue'
import AddPreviewModal from '@/components/modals/AddPreviewModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditCommentModal from '@/components/modals/EditCommentModal.vue'
import AddComment from '@/components/widgets/AddComment.vue'
import Comment from '@/components/widgets/Comment.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import RevisionTabs from '@/components/widgets/RevisionTabs.vue'
import drafts from '@/lib/drafts'
import { markRequestFailure } from '@/lib/errors'
import i18n, { loadLocaleMessages } from '@/lib/i18n'
import { DEFAULT_FPS } from '@/lib/video'
import shotStore from '@/store/modules/shots'
import tasksStore from '@/store/modules/tasks'

import { resetFullScreen, setFullScreenElement } from '../fixtures/full-screen'
import { recordUnhandledRejections } from '../fixtures/unhandled-rejections'

// The eleven events the panel declares through its socketEvents table.
const SOCKET_EVENTS = [
  'preview-file:add-file',
  'preview-file:update',
  'preview-file:annotation-update',
  'task:update',
  'comment:new',
  'comment:update',
  'comment:acknowledge',
  'comment:unacknowledge',
  'comment:reply',
  'comment:delete',
  'comment:delete-reply'
]

const TASK_ID = 'task-1'
const USER_ID = 'user-1'
const ENTITY_ID = 'entity-1'

const taskType = {
  id: 'task-type-1',
  name: 'Animation',
  for_entity: 'Shot',
  department_id: 'department-1'
}

const buildTask = (overrides = {}) => ({
  id: TASK_ID,
  entity_id: ENTITY_ID,
  entity_type_name: 'Shot',
  entity_name: 'SH01',
  task_type_id: taskType.id,
  project_id: 'production-1',
  assignees: [],
  entity: { id: ENTITY_ID },
  data: {},
  ...overrides
})

// The default stub swallows its slot, which holds the panel title.
const RouterLinkStub = { props: ['to'], template: '<a><slot /></a>' }

const mountPanel = async ({
  task = buildTask(),
  props = {},
  getterOverrides = {},
  stubs = {},
  comments = [],
  previews = [],
  slots = {},
  mocks = {},
  path = '/'
} = {}) => {
  const socket = { on: vi.fn(), off: vi.fn() }

  const page = { template: '<div />' }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: page },
      { path: '/productions/:production_id/:section', component: page },
      {
        path: '/productions/:production_id/episodes/:episode_id/:section',
        component: page
      }
    ]
  })
  await router.push(path)
  await router.isReady()

  const store = createStore({
    getters: {
      currentEpisode: () => null,
      currentProduction: () => ({
        id: 'production-1',
        team: [],
        task_types: [taskType.id],
        fps: 25
      }),
      canReadPreviewFiles: () => () => true,
      currentUserRoleForProduction: () => () => 'user',
      getTaskComment: () => () => null,
      getTaskComments: () => () => comments,
      getTaskEntityPreviews: () => () => ({}),
      getTaskPreviews: () => () => previews,
      getTaskStatus: () => () => undefined,
      getTaskStatusForCurrentUser: () => () => [],
      isCurrentUserAdmin: () => false,
      isCurrentUserArtist: () => true,
      isCurrentUserClient: () => false,
      isSavingCommentPreview: () => false,
      isTaskStatusAllowedForCurrentUser: () => () => true,
      isTVShow: () => false,
      nbSelectedTasks: () => 0,
      nbSelectedValidations: () => 0,
      personMap: () => new Map(),
      productionMap: () => new Map([['production-1', { fps: 30 }]]),
      selectedAssets: () => new Map(),
      selectedConcepts: () => new Map(),
      selectedEdits: () => new Map(),
      selectedShots: () => new Map(),
      selectedTasks: () => new Map(),
      shotMap: () => new Map(),
      taskMap: () => new Map([[TASK_ID, task]]),
      taskTypeMap: () => new Map([[taskType.id, taskType]]),
      teamRolesForProduction: () => () => ({}),
      user: () => ({ id: USER_ID, departments: [] }),
      ...getterOverrides
    }
  })
  // Record every dispatch while letting the unregistered ones resolve.
  store.dispatch = vi.fn(() => Promise.resolve())
  // The panel clears the upload progress through a real mutation, which
  // this getter-only store does not carry.
  store.commit = vi.fn()

  const wrapper = shallowMount(TaskInfo, {
    props: { task, ...props },
    slots,
    global: {
      mocks,
      stubs: {
        // Each task the panel opens picks its status again in the comment box;
        // the default stub has no such method.
        AddComment: {
          props: AddComment.props,
          template: '<div />',
          methods: { resetStatus: () => {} }
        },
        // reset() runs after every load; the default stub has no such method
        // and the resulting throw would cut the reset short.
        AddPreviewModal: { template: '<div />', methods: { reset: () => {} } },
        // reset() focuses the player and the timecode handler seeks it;
        // the default stub carries neither method.
        PreviewPlayer: {
          props: ['canComment', 'fps', 'isClient', 'previews', 'readOnly'],
          template: '<div />',
          methods: { focus: () => {}, setCurrentFrame: () => {} }
        },
        RouterLink: RouterLinkStub,
        // The shallow stub drops the modals the player opens: they stay in
        // the panel, or go into the player in full screen.
        teleport: false,
        ...stubs
      },
      plugins: [
        router,
        store,
        {
          install: app => {
            app.config.globalProperties.$socket = socket
          }
        }
      ]
    }
  })
  await flushPromises()
  return { wrapper, socket, store }
}

const dispatchedTypes = store => store.dispatch.mock.calls.map(([type]) => type)

describe('TaskInfo.vue', () => {
  // jsdom has no hit test: nothing is under the head of the panel.
  beforeEach(() => {
    document.elementFromPoint = () => null
  })

  describe('socket subscriptions', () => {
    it('subscribes to every task event on mount', async () => {
      const { socket } = await mountPanel()
      expect(socket.on.mock.calls.map(([event]) => event)).toEqual(
        SOCKET_EVENTS
      )
    })

    it('unsubscribes from the very same handlers on unmount', async () => {
      const { wrapper, socket } = await mountPanel()
      wrapper.unmount()
      // A handler left behind keeps a destroyed panel reacting to events.
      expect(socket.off.mock.calls).toEqual(socket.on.mock.calls)
    })
  })

  describe('task loading', () => {
    it('loads the comments of the task it displays', async () => {
      const { store } = await mountPanel()
      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: TASK_ID,
        entityId: ENTITY_ID,
        withEntityPreviews: true
      })
    })

    // Beside a playlist, the panel shows no player.
    it('loads no revisions to compare without a player', async () => {
      const { store } = await mountPanel({ props: { isPreview: false } })
      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: TASK_ID,
        entityId: ENTITY_ID,
        withEntityPreviews: false
      })
    })

    it('loads nothing while the panel is silent', async () => {
      const { store } = await mountPanel({ props: { silent: true } })
      expect(dispatchedTypes(store)).not.toContain('loadTaskComments')
    })

    it('loads once the panel stops being silent', async () => {
      const { wrapper, store } = await mountPanel({ props: { silent: true } })
      await wrapper.setProps({ silent: false })
      expect(dispatchedTypes(store)).toContain('loadTaskComments')
    })

    it('loads nothing for another task while the panel is silent', async () => {
      const { wrapper, store } = await mountPanel({ props: { silent: true } })
      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()
      expect(dispatchedTypes(store)).not.toContain('loadTaskComments')
    })

    it('reloads when it is handed another task', async () => {
      const { wrapper, store } = await mountPanel()
      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()
      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: 'task-2',
        entityId: ENTITY_ID,
        withEntityPreviews: true
      })
    })

    // Notifications and the News Feed call it through a ref when another row
    // brings the task the panel already shows.
    it('lets the page load the comments again after a failed load', async () => {
      const failure = new Error('Request has been terminated')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store } = await mountPanel({ props: { silent: true } })
      let isServerDown = true
      store.dispatch.mockImplementation(type =>
        type === 'loadTaskComments' && isServerDown
          ? Promise.reject(failure)
          : Promise.resolve()
      )
      await wrapper.setProps({ silent: false })
      await flushPromises()
      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(wrapper.find('.empty-text').text()).toBe('main.loading_error')

      isServerDown = false
      wrapper.vm.$.exposed.openTask()
      await flushPromises()
      expect(wrapper.find('.empty-text').text()).toBe('tasks.no_comment')
      consoleError.mockRestore()
    })

    // The comments of an earlier load may answer last.
    describe('of an earlier load answered after a later one', () => {
      const failure = new Error('Request has been terminated')
      let wrapper
      let loads

      // The loads in the order the panel sent them.
      const settle = (index, outcome) => {
        loads[index][outcome]()
        return flushPromises()
      }
      const skeletonShown = () => wrapper.findComponent(LinesLoadingSkeleton).exists()
      const showTask = id => wrapper.setProps({ task: buildTask({ id }) })

      beforeEach(async () => {
        loads = []
        const mounted = await mountPanel({ props: { silent: true } })
        wrapper = mounted.wrapper
        mounted.store.dispatch.mockImplementation(type => {
          if (type !== 'loadTaskComments') return Promise.resolve()
          return new Promise((resolve, reject) => {
            loads.push({ resolve, reject: () => reject(failure) })
          })
        })
        await wrapper.setProps({ silent: false })
        await showTask('task-2')
      })

      afterEach(() => {
        vi.restoreAllMocks()
      })

      it('keeps the skeleton until the comments of the task shown come', async () => {
        await settle(0, 'resolve')
        expect(skeletonShown()).toBe(true)

        await settle(1, 'resolve')
        expect(skeletonShown()).toBe(false)
      })

      it('shows no loading error of the task left', async () => {
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})

        await settle(0, 'reject')
        expect(consoleError).toHaveBeenCalledWith(failure)
        expect(skeletonShown()).toBe(true)

        await settle(1, 'resolve')
        expect(wrapper.find('.empty-text').text()).toBe('tasks.no_comment')
      })

      it('shows no loading error of an earlier load of the task shown', async () => {
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        await showTask(TASK_ID)
        await settle(2, 'resolve')

        await settle(0, 'reject')

        expect(consoleError).toHaveBeenCalledWith(failure)
        expect(skeletonShown()).toBe(false)
        expect(wrapper.find('.empty-text').text()).toBe('tasks.no_comment')
      })
    })

    // Back on a task before its comments came: the answer of its first load
    // can bring the revisions of its shot while the panel still shows the
    // previews of the task before.
    it('compares the previews shown with the revisions of their shot only', async () => {
      const previewOf = taskId => ({
        id: `preview-${taskId}`,
        revision: 1,
        extension: 'png',
        task_id: taskId
      })
      const listOf = entityId => ({
        [taskType.id]: [{ id: `revision-of-${entityId}` }]
      })
      // The store holds the revisions of one shot at a time.
      const listed = shallowRef({ entityId: ENTITY_ID, list: listOf(ENTITY_ID) })
      const loads = []
      const { wrapper, store } = await mountPanel({
        props: { silent: true },
        getterOverrides: {
          getTaskEntityPreviews: () => entityId =>
            listed.value.entityId === entityId ? listed.value.list : {},
          getTaskPreviews: () => taskId => [previewOf(taskId)]
        },
        stubs: {
          PreviewPlayer: {
            props: [
              'canComment',
              'entityPreviewFiles',
              'fps',
              'lastPreviewFiles',
              'previews',
              'readOnly'
            ],
            template: '<div />',
            methods: { focus: () => {}, setCurrentFrame: () => {} }
          }
        }
      })
      store.dispatch.mockImplementation(type =>
        type === 'loadTaskComments'
          ? new Promise(resolve => loads.push(resolve))
          : Promise.resolve()
      )
      const player = () => wrapper.findComponent(PreviewPlayer)
      const showTask = (id, entityId) =>
        wrapper.setProps({ task: buildTask({ id, entity_id: entityId }) })
      const settle = index => {
        loads[index]()
        return flushPromises()
      }
      await wrapper.setProps({ silent: false })
      await settle(0)
      expect(player().props('entityPreviewFiles')).toEqual(listOf(ENTITY_ID))

      await showTask('task-2', 'entity-2')
      await showTask(TASK_ID, ENTITY_ID)
      await showTask('task-2', 'entity-2')
      listed.value = { entityId: 'entity-2', list: listOf('entity-2') }
      await settle(1)

      expect(player().props('lastPreviewFiles')).toEqual([previewOf(TASK_ID)])
      expect(player().props('entityPreviewFiles')).toEqual({})

      await settle(3)
      expect(player().props('lastPreviewFiles')).toEqual([previewOf('task-2')])
      expect(player().props('entityPreviewFiles')).toEqual(listOf('entity-2'))
    })

    // The previews of the task before stay until the comments of the next
    // one come, with the revisions of their shot.
    it('refreshes the revisions of the shot shown while another task loads', async () => {
      const loads = []
      const { wrapper, store, socket } = await mountPanel({
        props: { silent: true }
      })
      store.dispatch.mockImplementation(type =>
        type === 'loadTaskComments'
          ? new Promise(resolve => loads.push(resolve))
          : Promise.resolve()
      )
      await wrapper.setProps({ silent: false })
      loads[0]()
      await flushPromises()
      await wrapper.setProps({
        task: buildTask({ id: 'task-2', entity_id: 'entity-2' })
      })
      await flushPromises()
      const [, onCommentDelete] = socket.on.mock.calls.find(
        ([event]) => event === 'comment:delete'
      )

      onCommentDelete({ comment_id: 'comment-elsewhere', task_id: 'task-3' })
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith(
        'refreshTaskEntityPreviewFiles',
        { entityId: ENTITY_ID, taskId: 'task-3' }
      )
    })

    // Beside a playlist, the panel shows no player.
    it('refreshes no revisions to compare without a player', async () => {
      const { store, socket } = await mountPanel({
        props: { isPreview: false }
      })
      const [, onCommentDelete] = socket.on.mock.calls.find(
        ([event]) => event === 'comment:delete'
      )

      onCommentDelete({ comment_id: 'comment-elsewhere', task_id: 'task-3' })
      await flushPromises()

      expect(dispatchedTypes(store)).not.toContain(
        'refreshTaskEntityPreviewFiles'
      )
    })
  })

  describe('task loading failure', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('drops the skeleton and reports the error', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store } = await mountPanel({ props: { silent: true } })
      store.dispatch.mockImplementation(type =>
        type === 'loadTaskComments'
          ? Promise.reject(new Error('Request has been terminated'))
          : Promise.resolve()
      )

      await wrapper.setProps({ silent: false })
      await flushPromises()

      expect(wrapper.findComponent(LinesLoadingSkeleton).exists()).toBe(false)
      expect(wrapper.find('.empty-text').text()).toBe('main.loading_error')
    })
  })

  describe('entity selection', () => {
    const selectedConcepts = () =>
      new Map([
        ['concept-1', { id: 'concept-1', full_name: 'Concept' }],
        ['concept-2', { id: 'concept-2', full_name: 'Concept' }]
      ])

    it('counts the selected entities', async () => {
      const { wrapper } = await mountPanel({
        task: null,
        props: { entityType: 'Concept' },
        getterOverrides: { selectedConcepts }
      })
      expect(wrapper.find('h2').text()).toBe('tasks.selected_entities (2)')
    })

    it('lets the parent describe the selection', async () => {
      const { wrapper } = await mountPanel({
        task: null,
        props: { entityType: 'Concept' },
        getterOverrides: { selectedConcepts },
        slots: { selection: '<div class="custom-selection" />' }
      })
      expect(wrapper.find('.custom-selection').exists()).toBe(true)
      expect(wrapper.find('.entity-line').exists()).toBe(false)
    })
  })

  describe('empty cell selection', () => {
    afterEach(() => {
      i18n.global.locale.value = 'en'
    })

    // Korean puts the count after the noun, with a counter.
    it('lets the language place the number of empty cells', async () => {
      await loadLocaleMessages('ko')
      i18n.global.locale.value = 'ko'
      const { wrapper } = await mountPanel({
        task: null,
        props: { withActions: true },
        getterOverrides: { nbSelectedValidations: () => 3 },
        mocks: { $t: (key, named) => i18n.global.t(key, named) }
      })
      expect(wrapper.find('.selected-cells').text()).toBe(
        '빈 셀 3개 선택됨'
      )
    })
  })

  describe('selected tasks', () => {
    // The page unselects the cell of the task in its list.
    it('removes a task from the selection and hands it to the page', async () => {
      const other = buildTask({
        id: 'task-2',
        entity_id: 'entity-2',
        entity_name: 'SH02'
      })
      const { wrapper, store } = await mountPanel({
        props: { withActions: true },
        getterOverrides: {
          nbSelectedTasks: () => 2,
          selectedTasks: () =>
            new Map([
              [TASK_ID, buildTask()],
              [other.id, other]
            ])
        }
      })
      store.dispatch.mockClear()
      const line = wrapper
        .findAll('.selected-task-line')
        .find(row => row.text().includes('SH02'))

      await line.find('button').trigger('click')

      expect(store.dispatch.mock.calls).toEqual([
        ['removeSelectedTask', { task: other }]
      ])
      expect(wrapper.emitted('task-removed')).toEqual([[other]])
    })

    // The names line up on the left, whatever the width of the task types.
    it('shows a count, then a line for each task', async () => {
      const { wrapper } = await mountPanel({
        props: { withActions: true },
        getterOverrides: {
          nbSelectedTasks: () => 2,
          selectedTasks: () =>
            new Map([
              [TASK_ID, buildTask()],
              ['task-2', buildTask({ id: 'task-2', entity_name: 'SH02' })]
            ])
        }
      })
      expect(wrapper.find('.selection-count').text()).toBe('2')
      const lines = wrapper.findAll('.selected-tasks .selected-task-line')
      expect(lines).toHaveLength(2)
      expect(
        [...lines[1].element.children].map(child => child.classList[0])
      ).toEqual(['selected-task-name', 'selected-task-type', 'navigation-button'])
      expect(lines[1].find('.selected-task-name').text()).toBe('SH02')
      expect(lines[1].find('button').attributes('aria-label')).toBe(
        'main.remove'
      )
    })
  })

  describe('action panel', () => {
    it('shows the actions of a task selection', async () => {
      const { wrapper } = await mountPanel({
        props: { withActions: true },
        getterOverrides: { nbSelectedTasks: () => 1 }
      })
      expect(wrapper.findComponent(ActionPanel).exists()).toBe(true)
    })

    it('keeps the actions from a client', async () => {
      const { wrapper } = await mountPanel({
        props: { withActions: true },
        getterOverrides: {
          isCurrentUserClient: () => true,
          nbSelectedTasks: () => 1
        }
      })
      expect(wrapper.findComponent(ActionPanel).exists()).toBe(false)
    })

    // A selection of My Tasks may span productions: the actions follow the
    // page, not the task shown.
    it('shows the actions to a client of the production of the task', async () => {
      const { wrapper } = await mountPanel({
        props: { withActions: true },
        getterOverrides: {
          currentUserRoleForProduction: () => () => 'client',
          nbSelectedTasks: () => 1
        }
      })
      expect(wrapper.findComponent(ActionPanel).exists()).toBe(true)
    })

    describe('beside a movie', () => {
      const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
      const mountWithMovie = (stubs = {}) =>
        mountPanel({
          task: buildTask({ assignees: [USER_ID] }),
          previews,
          props: { withActions: true },
          getterOverrides: { nbSelectedTasks: () => 1 },
          stubs
        })

      it('gives the actions the frame the player shows', async () => {
        const { wrapper } = await mountWithMovie()

        wrapper.findComponent(PreviewPlayer).vm.$emit('frame-updated', 12)

        expect(wrapper.findComponent(ActionPanel).props('getFrame')()).toBe(12)
      })

      // The player emits each frame while it plays.
      it('keeps the actions still while the player plays', async () => {
        let updates = 0
        const { wrapper } = await mountWithMovie({
          ActionPanel: {
            template: '<div />',
            updated: () => {
              updates += 1
            }
          }
        })
        expect(wrapper.findComponent(ActionPanel).exists()).toBe(true)
        const updatesBefore = updates

        const player = wrapper.findComponent(PreviewPlayer)
        player.vm.$emit('frame-updated', 12)
        await nextTick()
        player.vm.$emit('frame-updated', 13)
        await nextTick()

        expect(wrapper.findComponent(AddComment).props('frame')).toBe(13)
        expect(updates).toBe(updatesBefore)
      })
    })
  })

  // A frame points at a movie: the comment fields offer it beside one only.
  describe('frame of the comment fields', () => {
    it('tells the comment fields that the preview is a movie', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] }),
        previews: [{ id: 'preview-1', revision: 1, extension: 'mp4' }],
        comments: [{ id: 'comment-1', mentions: [], replies: [] }]
      })

      expect(wrapper.findComponent(AddComment).props('isMovie')).toBe(true)
      expect(wrapper.findComponent(Comment).props('isMovie')).toBe(true)
      expect(wrapper.findComponent(EditCommentModal).props('isMovie')).toBe(
        true
      )
    })

    // The playlist and the full screen player show a preview of their own:
    // a pinned or older revision, or another file of the revision.
    describe('in a player', () => {
      const mountInPlayer = (taskExtension, shownExtension) =>
        mountPanel({
          task: buildTask({ assignees: [USER_ID] }),
          previews: [{ id: 'preview-2', revision: 2, extension: taskExtension }],
          comments: [{ id: 'comment-1', mentions: [], replies: [] }],
          props: {
            currentParentPreview: {
              id: 'preview-1',
              revision: 1,
              extension: shownExtension
            },
            isPreview: false
          }
        })
      const movieFlags = wrapper =>
        [AddComment, Comment, EditCommentModal].map(component =>
          wrapper.findComponent(component).props('isMovie')
        )

      it('offers the frame of the movie it shows', async () => {
        const { wrapper } = await mountInPlayer('png', 'mp4')
        expect(movieFlags(wrapper)).toEqual([true, true, true])
      })

      it('leaves the frame out beside the picture it shows', async () => {
        const { wrapper } = await mountInPlayer('mp4', 'png')
        expect(movieFlags(wrapper)).toEqual([false, false, false])
      })
    })
  })

  describe('navigation', () => {
    const buttons = wrapper => wrapper.findAll('button.navigation-button')

    afterEach(() => {
      taskNavigation.value = null
    })

    it('has no arrows on a page without a list to walk', async () => {
      const { wrapper } = await mountPanel()
      expect(buttons(wrapper)).toHaveLength(0)
    })

    it('walks the grid beside it in the four directions', async () => {
      const move = vi.fn()
      taskNavigation.value = { isGrid: true, move }
      const { wrapper } = await mountPanel()

      await Promise.all(buttons(wrapper).map(button => button.trigger('click')))

      expect(move.mock.calls).toEqual([['up'], ['down'], ['left'], ['right']])
    })

    it('goes up and down only beside a list of tasks', async () => {
      taskNavigation.value = { isGrid: false, move: () => {} }
      const { wrapper } = await mountPanel()
      expect(buttons(wrapper)).toHaveLength(2)
    })

    it('puts up and down beside the parents, the rest at the end', async () => {
      taskNavigation.value = { isGrid: true, move: () => {} }
      const { wrapper } = await mountPanel({
        task: buildTask({ full_entity_name: 'E01 / SQ01 / SH01' })
      })
      const titles = selector =>
        wrapper
          .findAll(`${selector} > button`)
          .map(button => button.attributes('title'))
      expect(titles('.entity-parents + .task-navigation')).toEqual([
        'main.previous_entity',
        'main.next_entity'
      ])
      expect(titles('.task-navigation.at-end')).toEqual([
        'tasks.previous',
        'tasks.next'
      ])
    })

    it('stays out of the panel beside a player', async () => {
      const { wrapper } = await mountPanel({ props: { isPreview: false } })
      expect(wrapper.find('.task-navigation').exists()).toBe(false)
    })
  })

  describe('assignees', () => {
    const person = { id: USER_ID, name: 'Ann Lee', full_name: 'Ann Lee' }
    const avatars = wrapper =>
      wrapper.findAllComponents('.revision-bar people-avatar-stub')

    it('stand beside the revisions', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] }),
        getterOverrides: { personMap: () => new Map([[USER_ID, person]]) }
      })
      expect(avatars(wrapper).map(avatar => avatar.props('person'))).toEqual([
        person
      ])
    })

    it('are counted past the third one', async () => {
      const people = ['a', 'b', 'c', 'd', 'e'].map(id => ({
        id,
        name: id,
        full_name: `Person ${id}`
      }))
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: people.map(({ id }) => id) }),
        getterOverrides: {
          personMap: () => new Map(people.map(person => [person.id, person]))
        }
      })
      expect(avatars(wrapper)).toHaveLength(3)
      const more = wrapper.find('.more-assignees')
      expect(more.text()).toBe('+2')
      expect(more.attributes('title')).toBe('Person d, Person e')
    })

    it('take no room on a task without any', async () => {
      const { wrapper } = await mountPanel()
      expect(wrapper.find('.assignee-avatars').exists()).toBe(false)
    })

    // The player of a playlist names them on a line of the head, which
    // the export menu ends.
    describe('in a playlist', () => {
      const mountInPlaylist = task =>
        mountPanel({
          task,
          props: { inPlaylist: true, isPreview: false, showAssignees: true },
          getterOverrides: { personMap: () => new Map([[USER_ID, person]]) }
        })

      it('share their line with the export menu', async () => {
        const { wrapper } = await mountInPlaylist(
          buildTask({ assignees: [USER_ID] })
        )
        const line = wrapper.find('.task-head .assignees')
        expect(
          line
            .findAllComponents('people-avatar-stub')
            .map(avatar => avatar.props('person'))
        ).toEqual([person])
        expect(line.find('.export-combo').exists()).toBe(true)
        expect(wrapper.findAll('.export-combo')).toHaveLength(1)
      })

      it('leave their line to the export menu on a task without any', async () => {
        const { wrapper } = await mountInPlaylist(buildTask())
        const line = wrapper.find('.task-head .assignees')
        expect(line.find('.export-combo').exists()).toBe(true)
        expect(line.findAllComponents('people-avatar-stub')).toHaveLength(0)
        expect(line.text()).toBe('')
      })
    })
  })

  describe('title', () => {
    it('names the entity the task belongs to', async () => {
      const { wrapper } = await mountPanel()
      expect(wrapper.find('.header-title .title').text()).toBe('SH01')
      expect(wrapper.find('.entity-parents').exists()).toBe(false)
    })

    it('names the parents of the entity on a line of their own', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ full_entity_name: 'E01 / SQ01 / SH01' })
      })
      expect(wrapper.find('.header-title .title').text()).toBe('SH01')
      expect(wrapper.find('.entity-parents').text()).toBe('E01 / SQ01')
    })

    it('drops the entity link for a client', async () => {
      const { wrapper } = await mountPanel({
        getterOverrides: { currentUserRoleForProduction: () => () => 'client' }
      })
      // Clients have no access to the entity page behind that link.
      expect(wrapper.find('.header-title .title').text()).toBe('SH01')
      expect(wrapper.find('.header-title .title a').exists()).toBe(false)
    })

    it('drops the entity link when the task carries no entity', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ entity: undefined, entity_id: undefined })
      })
      // A link without an entity id has no route to resolve.
      expect(wrapper.find('.header-title .title').text()).toBe('SH01')
      expect(wrapper.find('.header-title .title a').exists()).toBe(false)
    })
  })

  // The panel also shows tasks of other productions (notifications, my
  // tasks), and the store keeps the episode browsed last.
  describe('task page link', () => {
    const assetTaskType = {
      id: 'task-type-2',
      name: 'Modeling',
      for_entity: 'Asset'
    }
    const productionMap = (firstType, secondType) => () =>
      new Map([
        ['production-1', { id: 'production-1', production_type: firstType }],
        ['production-2', { id: 'production-2', production_type: secondType }]
      ])
    const tvShowContext = {
      currentEpisode: () => ({ id: 'episode-9' }),
      isTVShow: () => true,
      taskTypeMap: () =>
        new Map([
          [taskType.id, taskType],
          [assetTaskType.id, assetTaskType]
        ])
    }
    const mainPackAssetTask = () =>
      buildTask({ entity_type_name: 'Props', task_type_id: assetTaskType.id })

    const taskPageLink = wrapper =>
      wrapper
        .findAllComponents(RouterLinkStub)
        .find(link => link.classes().includes('history-button'))
        .props('to')

    it('links the task of a short without episode from a tv show', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ project_id: 'production-2' }),
        getterOverrides: {
          ...tvShowContext,
          productionMap: productionMap('tvshow', 'short')
        }
      })

      expect(taskPageLink(wrapper)).toEqual({
        name: 'task',
        params: {
          production_id: 'production-2',
          task_id: TASK_ID,
          type: 'shots'
        }
      })
    })

    it('links the task of a tv show under its episode from a short', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ project_id: 'production-2', episode_id: 'episode-2' }),
        getterOverrides: { productionMap: productionMap('short', 'tvshow') }
      })

      expect(taskPageLink(wrapper)).toEqual({
        name: 'episode-task',
        params: {
          production_id: 'production-2',
          task_id: TASK_ID,
          episode_id: 'episode-2',
          type: 'shots'
        }
      })
    })

    it('opens a task without episode under all of them on a page without one', async () => {
      const { wrapper } = await mountPanel({
        task: mainPackAssetTask(),
        path: '/productions/production-1/news-feed',
        getterOverrides: {
          ...tvShowContext,
          productionMap: productionMap('tvshow', 'short')
        }
      })

      expect(taskPageLink(wrapper).params.episode_id).toBe('all')
    })

    it('opens a task without episode under the episode of the page', async () => {
      const { wrapper } = await mountPanel({
        task: mainPackAssetTask(),
        path: '/productions/production-1/episodes/main/assets',
        getterOverrides: {
          ...tvShowContext,
          currentEpisode: () => ({ id: 'main' }),
          productionMap: productionMap('tvshow', 'short')
        }
      })

      expect(taskPageLink(wrapper).params.episode_id).toBe('main')
    })

    // An asset of an episode is listed in the episodes it is cast in too.
    it('opens a task under its own episode before the one of the page', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({
          entity_type_name: 'Props',
          task_type_id: assetTaskType.id,
          episode_id: 'episode-1'
        }),
        path: '/productions/production-1/episodes/episode-3/assets',
        getterOverrides: {
          ...tvShowContext,
          currentEpisode: () => ({ id: 'episode-3' }),
          productionMap: productionMap('tvshow', 'short')
        }
      })

      expect(taskPageLink(wrapper).params.episode_id).toBe('episode-1')
    })

    // The task page shows the latest revision unless its URL names another.
    describe('with a revision picked', () => {
      const previews = [
        { id: 'preview-2', revision: 2, extension: 'mp4', task_id: TASK_ID },
        { id: 'preview-1', revision: 1, extension: 'mp4', task_id: TASK_ID }
      ]
      const pick = async (wrapper, preview) => {
        wrapper
          .findComponent(PreviewPlayer)
          .vm.$emit('change-current-preview', preview)
        await flushPromises()
      }

      it('opens the task page on the revision the panel shows', async () => {
        const { wrapper } = await mountPanel({ previews })
        await pick(wrapper, previews[1])

        expect(taskPageLink(wrapper)).toEqual({
          name: 'task-preview',
          params: {
            production_id: 'production-1',
            task_id: TASK_ID,
            type: 'shots',
            preview_id: 'preview-1'
          }
        })
      })

      it('opens the task page as it is on the latest revision', async () => {
        const { wrapper } = await mountPanel({ previews })
        await pick(wrapper, previews[0])

        expect(taskPageLink(wrapper).name).toBe('task')
      })

      // Until the comments of a new task load, the panel shows the revisions
      // of the task shown before.
      it('leaves out a revision of another task', async () => {
        const otherPreviews = previews.map(preview => ({
          ...preview,
          task_id: 'task-0'
        }))
        const { wrapper } = await mountPanel({ previews: otherPreviews })
        await pick(wrapper, otherPreviews[1])

        expect(taskPageLink(wrapper).name).toBe('task')
      })
    })
  })

  describe('entity page link', () => {
    const productionMap = () =>
      new Map([
        ['production-1', { id: 'production-1', production_type: 'tvshow' }],
        ['production-2', { id: 'production-2', production_type: 'short' }]
      ])

    const entityPageLink = wrapper =>
      wrapper
        .find('.header-title .title')
        .findComponent(RouterLinkStub)
        .props('to')

    it('opens the entity under its own episode on a page without one', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ episode_id: 'episode-2' }),
        path: '/productions/production-1/news-feed',
        getterOverrides: { productionMap }
      })

      expect(entityPageLink(wrapper)).toEqual({
        name: 'episode-shot',
        params: {
          production_id: 'production-1',
          shot_id: ENTITY_ID,
          episode_id: 'episode-2'
        }
      })
    })

    it('opens an asset of the main pack under the main pack on a page without episode', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ entity_type_name: 'Props' }),
        path: '/productions/production-1/news-feed',
        getterOverrides: { productionMap }
      })

      expect(entityPageLink(wrapper).params.episode_id).toBe('main')
    })

    // As its name in the list: under all episodes, the list of all of them.
    it('opens the entity under the episode of the page', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ episode_id: 'episode-2' }),
        path: '/productions/production-1/episodes/all/shots',
        getterOverrides: { productionMap }
      })

      expect(entityPageLink(wrapper).params.episode_id).toBe('all')
    })

    it('leaves the episode of a page of another production out', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ project_id: 'production-2' }),
        path: '/productions/production-1/episodes/episode-9/shots',
        getterOverrides: { productionMap }
      })

      expect(entityPageLink(wrapper)).toEqual({
        name: 'shot',
        params: { production_id: 'production-2', shot_id: ENTITY_ID }
      })
    })

    // A short has no episode pages: a sequence may keep the episode it had
    // before the production type changed.
    it('opens the entity of a short without episode', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ project_id: 'production-2', episode_id: 'episode-2' }),
        path: '/productions/production-2/news-feed',
        getterOverrides: { productionMap }
      })

      expect(entityPageLink(wrapper)).toEqual({
        name: 'shot',
        params: { production_id: 'production-2', shot_id: ENTITY_ID }
      })
    })
  })

  // My Tasks shows tasks of any production, whatever the current one.
  describe('task of another production than the current one', () => {
    const modeling = {
      id: 'task-type-2',
      name: 'Modeling',
      for_entity: 'Shot',
      department_id: 'department-2'
    }
    const mountOnOtherProduction = () =>
      mountPanel({
        task: buildTask({
          assignees: [USER_ID],
          project_id: 'production-2',
          task_type_id: modeling.id
        }),
        getterOverrides: {
          productionMap: () =>
            new Map([
              ['production-1', { id: 'production-1', task_types: [taskType.id] }],
              ['production-2', { id: 'production-2', task_types: [modeling.id] }]
            ]),
          taskTypeMap: () =>
            new Map([
              [taskType.id, taskType],
              [modeling.id, modeling]
            ])
        }
      })

    it('offers the task types of its production to the comment form', async () => {
      const { wrapper } = await mountOnOtherProduction()

      expect(
        wrapper
          .findComponent(AddComment)
          .props('taskTypes')
          .map(taskTypeValue => taskTypeValue.name)
      ).toEqual(['Modeling'])
    })

    it('gives its production to the comment edit window', async () => {
      const { wrapper } = await mountOnOtherProduction()

      expect(wrapper.findComponent(EditCommentModal).props('productionId')).toBe(
        'production-2'
      )
    })
  })

  describe('commenting permissions', () => {
    const canComment = wrapper => wrapper.findComponent(AddComment).exists()

    it('denies a plain artist', async () => {
      const { wrapper } = await mountPanel()
      expect(canComment(wrapper)).toBe(false)
    })

    it('allows an assignee', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] })
      })
      expect(canComment(wrapper)).toBe(true)
    })

    it('allows someone a reply mentions', async () => {
      const { wrapper } = await mountPanel({
        // Once a conversation is going, people get named in the replies.
        comments: [
          { id: 'comment-1', mentions: [], replies: [{ mentions: [USER_ID] }] }
        ]
      })
      expect(canComment(wrapper)).toBe(true)
    })

    it('allows someone whose department a comment mentions', async () => {
      const { wrapper } = await mountPanel({
        comments: [{ id: 'comment-1', department_mentions: ['department-1'] }],
        getterOverrides: {
          user: () => ({ id: USER_ID, departments: ['department-1'] })
        }
      })
      expect(canComment(wrapper)).toBe(true)
    })

    it('allows a client', async () => {
      const { wrapper } = await mountPanel({
        getterOverrides: { currentUserRoleForProduction: () => () => 'client' }
      })
      expect(canComment(wrapper)).toBe(true)
    })

    it('allows a manager', async () => {
      const { wrapper } = await mountPanel({
        getterOverrides: { currentUserRoleForProduction: () => () => 'manager' }
      })
      expect(canComment(wrapper)).toBe(true)
    })

    it('reads the role from the production of the displayed task', async () => {
      // The panel also serves cross-production views, where the globally
      // selected production is not the one the task belongs to.
      const roles = { 'production-1': 'manager', 'production-2': 'user' }
      const { wrapper } = await mountPanel({
        getterOverrides: {
          currentProduction: () => ({
            id: 'production-2',
            team: [],
            task_types: []
          }),
          currentUserRoleForProduction: () => id => roles[id]
        }
      })
      expect(canComment(wrapper)).toBe(true)
    })

    // A mention gives a vendor no right in Zou, not even to reply.
    describe('of a vendor', () => {
      const mountAsVendor = ({ task, getterOverrides = {} } = {}) =>
        mountPanel({
          task,
          comments: [{ id: 'comment-1', mentions: [USER_ID] }],
          getterOverrides: {
            currentUserRoleForProduction: () => () => 'vendor',
            ...getterOverrides
          }
        })

      it('gives a mentioned vendor neither form nor reply', async () => {
        const { wrapper } = await mountAsVendor()
        expect(canComment(wrapper)).toBe(false)
        expect(wrapper.findComponent(Comment).props('isReplyable')).toBe(false)
      })

      it('does not tell a mentioned vendor that they can reply', async () => {
        const { wrapper } = await mountAsVendor({
          getterOverrides: {
            getTaskStatus: () => id => ({ id, is_artist_allowed: false }),
            isTaskStatusAllowedForCurrentUser: () => () => false
          }
        })
        expect(wrapper.find('.status-closed').exists()).toBe(false)
      })

      it('keeps the form of an assigned vendor', async () => {
        const { wrapper } = await mountAsVendor({
          task: buildTask({ assignees: [USER_ID] })
        })
        expect(canComment(wrapper)).toBe(true)
      })

      // On My Tasks or Notifications, the production chosen last may give
      // another role.
      it('reads the vendor role on the production of the task', async () => {
        const roles = { 'production-1': 'vendor', 'production-2': 'user' }
        const { wrapper } = await mountAsVendor({
          getterOverrides: {
            currentProduction: () => ({
              id: 'production-2',
              team: [],
              task_types: []
            }),
            currentUserRoleForProduction: () => id => roles[id]
          }
        })
        expect(canComment(wrapper)).toBe(false)
      })
    })

    // Its copy fills the comment form: a click without one threw.
    it('offers the copy of a client comment only with the comment form', async () => {
      const comments = [
        { id: 'from-client', person: { id: 'client-1', role: 'client' } }
      ]
      const duplicable = async options => {
        const { wrapper } = await mountPanel({ comments, ...options })
        return wrapper.findComponent(Comment).props('isDuplicable')
      }

      expect(await duplicable()).toBe(false)
      expect(
        await duplicable({ task: buildTask({ assignees: [USER_ID] }) })
      ).toBe(true)
    })
  })

  // The client sees the name and avatar of whoever answers a comment it is
  // shown: there, the production managers answer for the studio, and the
  // client once it is mentioned.
  describe('reply permissions', () => {
    const comments = [
      { id: 'internal', person: { id: 'author-1', role: 'supervisor' } },
      {
        id: 'for-client',
        for_client: true,
        person: { id: 'author-1', role: 'supervisor' }
      },
      { id: 'from-client', person: { id: 'client-1', role: 'client' } },
      {
        id: 'own-for-client',
        for_client: true,
        person: { id: USER_ID, role: 'user' }
      }
    ]

    const replyable = wrapper =>
      Object.fromEntries(
        wrapper
          .findAllComponents(Comment)
          .map(component => [
            component.props('comment').id,
            component.props('isReplyable')
          ])
      )

    it('keeps an assignee out of the client threads, its own included', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] }),
        comments
      })
      expect(replyable(wrapper)).toEqual({
        internal: true,
        'for-client': false,
        'from-client': false,
        'own-for-client': false
      })
    })

    // Zou reads the role the author holds on the production of the task,
    // which the team of that production carries.
    it('reads the role of the author from the production of the task', async () => {
      const teamRoles = {
        'production-1': { 'author-1': 'client', 'author-2': 'user' }
      }
      const { wrapper, store } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] }),
        comments: [
          { id: 'from-client', person: { id: 'author-1', role: 'user' } },
          { id: 'from-artist', person: { id: 'author-2', role: 'client' } }
        ],
        getterOverrides: {
          teamRolesForProduction: () => id => teamRoles[id] || {}
        }
      })
      expect(store.dispatch).toHaveBeenCalledWith(
        'loadTeamRolesOnce',
        'production-1'
      )
      expect(replyable(wrapper)).toEqual({
        'from-client': false,
        'from-artist': true
      })
    })

    describe('as a client', () => {
      const mountAsClient = mentions =>
        mountPanel({
          comments: [
            { id: 'internal', person: { id: 'author-1', role: 'supervisor' } },
            {
              id: 'for-client',
              for_client: true,
              mentions,
              person: { id: 'author-1', role: 'supervisor' }
            },
            { id: 'own', person: { id: USER_ID, role: 'client' } }
          ],
          getterOverrides: {
            currentUserRoleForProduction: () => () => 'client',
            isCurrentUserArtist: () => false
          }
        })

      it('answers its own comments only', async () => {
        const { wrapper } = await mountAsClient([])
        expect(replyable(wrapper)).toEqual({
          internal: false,
          'for-client': false,
          own: true
        })
      })

      // An internal comment reaches the client emptied of its text: an
      // answer there would land in a thread the client never sees.
      it('answers the threads it sees once mentioned', async () => {
        const { wrapper } = await mountAsClient([USER_ID])
        expect(replyable(wrapper)).toEqual({
          internal: false,
          'for-client': true,
          own: true
        })
      })

      it('answers the clients of its studio', async () => {
        const { wrapper } = await mountPanel({
          comments: [
            {
              id: 'same-studio',
              person: { id: 'client-2', role: 'client', studio_id: 'studio-1' }
            }
          ],
          getterOverrides: {
            currentUserRoleForProduction: () => () => 'client',
            isCurrentUserArtist: () => false,
            user: () => ({ id: USER_ID, departments: [], studio_id: 'studio-1' })
          }
        })
        expect(replyable(wrapper)).toEqual({ 'same-studio': true })
      })

      // Notifications and My Tasks name no production in their address, so
      // the role of the route is the one the user has in the studio.
      it('takes its role from the production of the task', async () => {
        const { wrapper } = await mountPanel({
          comments: [
            {
              id: 'for-client',
              for_client: true,
              mentions: [USER_ID],
              person: { id: 'author-1', role: 'supervisor' }
            }
          ],
          getterOverrides: {
            currentProduction: () => ({
              id: 'production-2',
              team: [],
              task_types: []
            }),
            currentUserRoleForProduction: () => productionId =>
              productionId === 'production-1' ? 'client' : 'user'
          }
        })
        expect(replyable(wrapper)).toEqual({ 'for-client': true })
        expect(
          wrapper.findComponent(AddComment).props('isStatusLocked')
        ).toBe(false)
      })
    })

    it('lets a manager answer every thread', async () => {
      const { wrapper } = await mountPanel({
        comments,
        getterOverrides: { currentUserRoleForProduction: () => () => 'manager' }
      })
      expect(Object.values(replyable(wrapper))).toEqual([
        true,
        true,
        true,
        true
      ])
    })
  })

  describe('status lock', () => {
    const isStatusLocked = wrapper =>
      wrapper.findComponent(AddComment).props('isStatusLocked')

    it('locks the status for someone only mentioned', async () => {
      const { wrapper } = await mountPanel({
        comments: [{ id: 'comment-1', mentions: [USER_ID] }]
      })
      // They may answer, but the status stays where the assignees left it.
      expect(isStatusLocked(wrapper)).toBe(true)
    })

    it('leaves the status open to a mentioned assignee', async () => {
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] }),
        comments: [{ id: 'comment-1', mentions: [USER_ID] }]
      })
      expect(isStatusLocked(wrapper)).toBe(false)
    })

    it('leaves the status open to a mentioned manager', async () => {
      const { wrapper } = await mountPanel({
        comments: [{ id: 'comment-1', mentions: [USER_ID] }],
        getterOverrides: { currentUserRoleForProduction: () => () => 'manager' }
      })
      expect(isStatusLocked(wrapper)).toBe(false)
    })

    // Zou checks the status of a comment against the role, even one that
    // stays the same: a comment from someone only mentioned would fail.
    describe('on a status closed to the role', () => {
      const retake = { id: 'retake', is_artist_allowed: false }
      const statuses = { retake, wip: { id: 'wip', is_artist_allowed: true } }
      // Like the store getter, which refuses an artist an unknown status.
      const isTaskStatusAllowed = vi.fn((projectId, taskStatus) =>
        Boolean(taskStatus?.is_artist_allowed)
      )
      beforeEach(() => isTaskStatusAllowed.mockClear())
      const mountOnRetake = async ({ task = {}, previews = [] } = {}) => {
        const shownTask = reactive(
          buildTask({ task_status_id: 'retake', ...task })
        )
        const { wrapper } = await mountPanel({
          task: shownTask,
          comments: [{ id: 'comment-1', mentions: [USER_ID] }],
          previews,
          getterOverrides: {
            getTaskStatus: () => id => statuses[id],
            isTaskStatusAllowedForCurrentUser: () => isTaskStatusAllowed
          }
        })
        return { shownTask, wrapper }
      }

      it('tells someone only mentioned that they can only reply', async () => {
        const { wrapper } = await mountOnRetake()

        expect(isTaskStatusAllowed).toHaveBeenCalledWith(
          'production-1',
          retake
        )
        expect(wrapper.findComponent(AddComment).exists()).toBe(false)
        expect(wrapper.find('.status-closed').text()).toBe(
          'comments.mention_status_closed'
        )
        const comment = wrapper.findComponent(Comment)
        expect(comment.props('isReplyable')).toBe(true)
        // Its copy fills the comment form.
        expect(comment.props('isDuplicable')).toBe(false)
      })

      // In full screen, the player shows the comments and their replies.
      it('keeps the comments in the player', async () => {
        const { wrapper } = await mountOnRetake({
          previews: [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
        })
        expect(wrapper.findComponent(PreviewPlayer).props('canComment')).toBe(
          true
        )
      })

      it('keeps the form of an assignee', async () => {
        const { wrapper } = await mountOnRetake({
          task: { assignees: [USER_ID] }
        })
        expect(wrapper.findComponent(AddComment).exists()).toBe(true)
        expect(wrapper.find('.status-closed').exists()).toBe(false)
      })

      // The store updates the task in place when someone else changes it.
      it('follows the status while the task is shown', async () => {
        const { shownTask, wrapper } = await mountOnRetake({
          task: { task_status_id: 'wip' }
        })
        expect(wrapper.findComponent(AddComment).exists()).toBe(true)

        shownTask.task_status_id = 'retake'
        await nextTick()
        expect(wrapper.findComponent(AddComment).exists()).toBe(false)
        expect(wrapper.find('.status-closed').exists()).toBe(true)

        shownTask.task_status_id = 'wip'
        await nextTick()
        expect(wrapper.findComponent(AddComment).exists()).toBe(true)
        expect(wrapper.find('.status-closed').exists()).toBe(false)
      })

      // A status missing from the store is a stale cache: the form then
      // asks to reload the page.
      it('keeps the form on a status the store does not know', async () => {
        const { wrapper } = await mountOnRetake({
          task: { task_status_id: 'new-status' }
        })
        expect(wrapper.findComponent(AddComment).exists()).toBe(true)
        expect(wrapper.find('.status-closed').exists()).toBe(false)
      })
    })
  })

  describe('fps', () => {
    const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
    const playerFps = wrapper =>
      wrapper.findComponent(PreviewPlayer).props('fps')

    afterEach(() => {
      shotStore.cache.shotMap.delete(ENTITY_ID)
    })

    it('uses the production fps by default', async () => {
      const { wrapper } = await mountPanel({ previews })
      expect(playerFps(wrapper)).toBe(30)
    })

    it('keeps a fractional production fps', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: {
          productionMap: () =>
            new Map([['production-1', { fps: '23.976' }]])
        }
      })
      expect(playerFps(wrapper)).toBe(23.976)
    })

    it('lets the entity override the production fps', async () => {
      // The video was rendered at the entity rate; using the production one
      // would duplicate or drop frames in the player.
      shotStore.cache.shotMap.set(ENTITY_ID, {
        id: ENTITY_ID,
        data: { fps: '48' }
      })
      const { wrapper } = await mountPanel({ previews })
      expect(playerFps(wrapper)).toBe(48)
    })

    it('falls back to the default fps when the production declares none', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: {
          productionMap: () => new Map([['production-1', {}]])
        }
      })
      expect(playerFps(wrapper)).toBe(DEFAULT_FPS)
    })

    it('keeps the decimals of a production fps', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: {
          productionMap: () => new Map([['production-1', { fps: '29.97' }]])
        }
      })
      expect(playerFps(wrapper)).toBe(29.97)
    })
  })

  describe('preview player permissions', () => {
    const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
    const isReadOnly = wrapper =>
      wrapper.findComponent(PreviewPlayer).props('readOnly')
    const isClient = wrapper =>
      wrapper.findComponent(PreviewPlayer).props('isClient')

    it('is read only for a plain artist', async () => {
      const { wrapper } = await mountPanel({ previews })
      expect(isReadOnly(wrapper)).toBe(true)
      expect(isClient(wrapper)).toBe(false)
    })

    it('is writable for a manager', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: { currentUserRoleForProduction: () => () => 'manager' }
      })
      expect(isReadOnly(wrapper)).toBe(false)
    })

    it('is writable for a client', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: { currentUserRoleForProduction: () => () => 'client' }
      })
      expect(isReadOnly(wrapper)).toBe(false)
      // They annotate, but add no file.
      expect(isClient(wrapper)).toBe(true)
    })

    it('is writable for an admin', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: { isCurrentUserAdmin: () => true }
      })
      expect(isReadOnly(wrapper)).toBe(false)
    })

    it('is writable for the supervisor of the task department', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: {
          currentUserRoleForProduction: () => () => 'supervisor',
          user: () => ({ id: USER_ID, departments: ['department-1'] })
        }
      })
      expect(isReadOnly(wrapper)).toBe(false)
    })

    // Annotating and commenting are two rights: the player shows its
    // comments in full screen to whoever can comment here.
    it.each([
      ['a plain artist', false, {}],
      ['an assigned artist', true, { task: buildTask({ assignees: [USER_ID] }) }]
    ])('lets %s comment in the player: %s', async (_, canComment, options) => {
      const { wrapper } = await mountPanel({ previews, ...options })
      expect(wrapper.findComponent(PreviewPlayer).props('canComment')).toBe(
        canComment
      )
    })

    it('is read only for the supervisor of another department', async () => {
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: {
          currentUserRoleForProduction: () => () => 'supervisor',
          user: () => ({ id: USER_ID, departments: ['department-2'] })
        }
      })
      expect(isReadOnly(wrapper)).toBe(true)
    })

    // The panel keeps the previews of the previous task until the comments
    // of the next one load: a drawing went onto them with the rights of the
    // next task, and Zou refused it.
    describe('on the previews of the previous task', () => {
      const otherTaskType = {
        ...taskType,
        id: 'task-type-2',
        department_id: 'department-2'
      }
      const ownTask = id => buildTask({ id })
      const otherTask = (id, overrides = {}) =>
        buildTask({ id, task_type_id: otherTaskType.id, ...overrides })
      const previewsByTask = {
        'task-a': [
          { id: 'preview-a', revision: 1, task_id: 'task-a', previews: ['a'] }
        ],
        'task-b': [
          { id: 'preview-b', revision: 1, task_id: 'task-b', previews: ['b'] }
        ]
      }

      it.each([
        {
          title: 'locks them for a supervisor of another department',
          previousTask: otherTask('task-a'),
          nextTask: ownTask('task-b'),
          roles: { 'production-1': 'supervisor' },
          readOnlyWhileLoading: true,
          readOnlyOnceLoaded: false
        },
        {
          title: 'leaves them open to a supervisor of their department',
          previousTask: ownTask('task-a'),
          nextTask: otherTask('task-b'),
          roles: { 'production-1': 'supervisor' },
          readOnlyWhileLoading: false,
          readOnlyOnceLoaded: true
        },
        {
          title: 'leaves them open to a manager',
          previousTask: otherTask('task-a'),
          nextTask: ownTask('task-b'),
          roles: { 'production-1': 'manager' },
          readOnlyWhileLoading: false,
          readOnlyOnceLoaded: false
        },
        {
          title: 'leaves them open to a manager of their production only',
          previousTask: otherTask('task-a', { project_id: 'production-2' }),
          nextTask: otherTask('task-b'),
          roles: { 'production-1': 'supervisor', 'production-2': 'manager' },
          readOnlyWhileLoading: false,
          readOnlyOnceLoaded: true
        },
        {
          title: 'leaves them open to a client of their production only',
          previousTask: otherTask('task-a', { project_id: 'production-2' }),
          nextTask: otherTask('task-b'),
          roles: { 'production-1': 'client', 'production-2': 'user' },
          isClientOnceLoaded: true,
          readOnlyWhileLoading: true,
          readOnlyOnceLoaded: false
        },
        {
          title: 'hides their file buttons from a client of their production only',
          previousTask: otherTask('task-a', { project_id: 'production-2' }),
          nextTask: otherTask('task-b'),
          roles: { 'production-1': 'user', 'production-2': 'client' },
          isClientWhileLoading: true,
          readOnlyWhileLoading: false,
          readOnlyOnceLoaded: true
        },
        // All Tasks and Concepts keep their tasks out of the store.
        {
          title: 'leaves them open to a manager on a page without stored tasks',
          previousTask: otherTask('task-a'),
          nextTask: ownTask('task-b'),
          roles: { 'production-1': 'manager' },
          areTasksStored: false,
          readOnlyWhileLoading: false,
          readOnlyOnceLoaded: false
        },
        {
          title:
            'locks them for a supervisor of another department on a page without stored tasks',
          previousTask: otherTask('task-a'),
          nextTask: ownTask('task-b'),
          roles: { 'production-1': 'supervisor' },
          areTasksStored: false,
          readOnlyWhileLoading: true,
          readOnlyOnceLoaded: false
        }
      ])(
        '$title',
        async ({
          previousTask,
          nextTask,
          roles,
          areTasksStored = true,
          isClientWhileLoading = false,
          isClientOnceLoaded = false,
          readOnlyWhileLoading,
          readOnlyOnceLoaded
        }) => {
          const storedTasks = areTasksStored ? [previousTask, nextTask] : []
          const { wrapper, store } = await mountPanel({
            task: previousTask,
            getterOverrides: {
              currentUserRoleForProduction: () => productionId =>
                roles[productionId] ?? 'user',
              getTaskPreviews: () => taskId => previewsByTask[taskId] ?? [],
              taskMap: () => new Map(storedTasks.map(task => [task.id, task])),
              taskTypeMap: () =>
                new Map([
                  [taskType.id, taskType],
                  [otherTaskType.id, otherTaskType]
                ]),
              user: () => ({ id: USER_ID, departments: ['department-1'] })
            }
          })
          const player = () => wrapper.findComponent(PreviewPlayer)
          let endCommentsLoad
          store.dispatch.mockImplementation(type =>
            type === 'loadTaskComments'
              ? new Promise(resolve => {
                  endCommentsLoad = resolve
                })
              : Promise.resolve()
          )

          await wrapper.setProps({ task: nextTask })

          expect(player().props('previews')).toEqual(['a'])
          expect(player().props('readOnly')).toBe(readOnlyWhileLoading)
          expect(player().props('isClient')).toBe(isClientWhileLoading)

          endCommentsLoad()
          await flushPromises()

          expect(player().props('previews')).toEqual(['b'])
          expect(player().props('readOnly')).toBe(readOnlyOnceLoaded)
          expect(player().props('isClient')).toBe(isClientOnceLoaded)
        }
      )

      // The player sends the strokes of the previous preview as its preview
      // changes, once the panel shows the next task.
      it('files a drawing under the task of its preview', async () => {
        const confirmAnnotationsSaved = vi.fn()
        const { wrapper, store } = await mountPanel({
          task: ownTask('task-a'),
          stubs: {
            PreviewPlayer: {
              props: ['canComment', 'fps', 'previews', 'readOnly'],
              template: '<div />',
              methods: {
                confirmAnnotationsSaved,
                focus: () => {},
                restoreFailedAnnotations: () => {},
                setCurrentFrame: () => {}
              }
            }
          },
          getterOverrides: {
            currentUserRoleForProduction: () => () => 'manager',
            getTaskPreviews: () => taskId => previewsByTask[taskId] ?? []
          }
        })
        await wrapper.setProps({ task: ownTask('task-b') })
        await flushPromises()
        const changes = {
          preview: { id: 'preview-a', task_id: 'task-a' },
          additions: [{ id: 'stroke-1' }],
          deletions: [],
          updates: []
        }

        wrapper
          .findComponent(PreviewPlayer)
          .vm.$emit('annotation-changed', changes)
        await flushPromises()

        expect(store.dispatch).toHaveBeenCalledWith('updatePreviewAnnotation', {
          taskId: 'task-a',
          ...changes
        })
        expect(confirmAnnotationsSaved).toHaveBeenCalled()
      })

      // The "+" of the player adds a file to a revision shown: it shows to the
      // assignees of their task, not to those of the next one.
      it.each([
        ['the previous task', 'task-a', true, false],
        ['the next task', 'task-b', false, true]
      ])(
        'counts an assignee of %s as assigned to its previews only',
        async (_, assignedTaskId, isAssignedWhileLoading, isAssignedOnceLoaded) => {
          const assignees = id => (id === assignedTaskId ? [USER_ID] : [])
          const { wrapper, store } = await mountPanel({
            task: buildTask({ id: 'task-a', assignees: assignees('task-a') }),
            stubs: {
              PreviewPlayer: {
                props: ['isAssigned', 'previews'],
                template: '<div />',
                methods: { focus: () => {} }
              }
            },
            getterOverrides: {
              getTaskPreviews: () => taskId => previewsByTask[taskId] ?? []
            }
          })
          const player = () => wrapper.findComponent(PreviewPlayer)
          let endCommentsLoad
          store.dispatch.mockImplementation(type =>
            type === 'loadTaskComments'
              ? new Promise(resolve => {
                  endCommentsLoad = resolve
                })
              : Promise.resolve()
          )

          await wrapper.setProps({
            task: buildTask({ id: 'task-b', assignees: assignees('task-b') })
          })

          expect(player().props('previews')).toEqual(['a'])
          expect(player().props('isAssigned')).toBe(isAssignedWhileLoading)

          endCommentsLoad()
          await flushPromises()

          expect(player().props('previews')).toEqual(['b'])
          expect(player().props('isAssigned')).toBe(isAssignedOnceLoaded)
        }
      )

      // A failed load leaves the previews of the previous task on screen:
      // whatever then shows the previews of the next task gives their rights.
      describe('after a failed load of the next task', () => {
        afterEach(() => {
          vi.useRealTimers()
          vi.restoreAllMocks()
        })

        const commentsByTask = {
          'task-a': [{ id: 'comment-a' }],
          'task-b': [{ id: 'comment-b1' }, { id: 'comment-b2' }]
        }

        const failNextTaskLoad = async () => {
          vi.spyOn(console, 'error').mockImplementation(() => {})
          const { wrapper, store, socket } = await mountPanel({
            task: otherTask('task-a'),
            stubs: {
              PreviewPlayer: {
                props: ['canComment', 'fps', 'previews', 'readOnly'],
                template: '<div />',
                data: () => ({
                  currentPreview: { id: 'preview-a', task_id: 'task-a' }
                }),
                methods: {
                  focus: () => {},
                  isValidPreviewModification: () => true,
                  loadAnnotation: () => {},
                  reloadAnnotations: () => {},
                  setCurrentFrame: () => {}
                }
              }
            },
            getterOverrides: {
              currentUserRoleForProduction: () => () => 'supervisor',
              getTaskComments: () => taskId => commentsByTask[taskId] ?? [],
              getTaskPreviews: () => taskId => previewsByTask[taskId] ?? [],
              taskTypeMap: () =>
                new Map([
                  [taskType.id, taskType],
                  [otherTaskType.id, otherTaskType]
                ]),
              user: () => ({ id: USER_ID, departments: ['department-1'] })
            }
          })
          store.dispatch.mockImplementation(type =>
            type === 'loadTaskComments'
              ? Promise.reject(new Error('Request has been terminated'))
              : Promise.resolve()
          )
          await wrapper.setProps({ task: ownTask('task-b') })
          await flushPromises()
          const emitEvent = (event, data) => {
            const [, handler] = socket.on.mock.calls.find(
              ([name]) => name === event
            )
            handler(data)
          }
          return { wrapper, emitEvent }
        }

        it.each([
          {
            title: 'when the player reorders the previews',
            show: ({ wrapper }) =>
              wrapper
                .findComponent(PreviewPlayer)
                .vm.$emit('previews-order-changed')
          },
          {
            title: 'when a comment comes for it',
            show: ({ emitEvent }) => {
              vi.useFakeTimers({ toFake: ['setTimeout'] })
              emitEvent('comment:new', {
                task_id: 'task-b',
                comment_id: 'comment-b2'
              })
              vi.runAllTimers()
            }
          },
          {
            title: 'when a comment of the previous task is deleted',
            show: ({ emitEvent }) =>
              emitEvent('comment:delete', {
                task_id: 'task-a',
                comment_id: 'comment-a'
              })
          },
          {
            title: 'when someone annotates the shown preview',
            show: ({ emitEvent }) =>
              emitEvent('preview-file:annotation-update', {
                preview_file_id: 'preview-a',
                updated_at: '2026-11-16T12:00:00'
              })
          }
        ])(
          'shows the previews of the next task with its rights $title',
          async ({ show }) => {
            const panel = await failNextTaskLoad()
            const player = () => panel.wrapper.findComponent(PreviewPlayer)
            expect(console.error).toHaveBeenCalled()
            expect(player().props('previews')).toEqual(['a'])
            expect(player().props('readOnly')).toBe(true)

            show(panel)
            await flushPromises()

            expect(player().props('previews')).toEqual(['b'])
            expect(player().props('readOnly')).toBe(false)
          }
        )
      })
    })
  })

  describe('preview selection', () => {
    // Distinct nested previews make the selected revision observable through
    // the player props.
    const previews = [
      { id: 'preview-2', revision: 2, extension: 'mp4', previews: ['from-2'] },
      { id: 'preview-1', revision: 1, extension: 'mp4', previews: ['from-1'] }
    ]
    const player = wrapper => wrapper.findComponent(PreviewPlayer)

    it('shows the latest preview on load', async () => {
      const { wrapper } = await mountPanel({ previews })
      expect(player(wrapper).props('previews')).toEqual(['from-2'])
    })

    it('follows the preview the player switches to', async () => {
      const { wrapper } = await mountPanel({ previews })
      player(wrapper).vm.$emit('change-current-preview', previews[1])
      await flushPromises()
      expect(player(wrapper).props('previews')).toEqual(['from-1'])
    })

    // Notifications and the News Feed open the task again when another row
    // brings the task the panel already shows.
    it('shows the latest preview again when the page opens the task again', async () => {
      const { wrapper } = await mountPanel({ previews })
      player(wrapper).vm.$emit('change-current-preview', previews[1])
      await flushPromises()

      wrapper.vm.$.exposed.openTask()
      await flushPromises()
      expect(player(wrapper).props('previews')).toEqual(['from-2'])
    })

    it('shows no player at all while the task has no preview', async () => {
      const { wrapper } = await mountPanel()
      expect(player(wrapper).exists()).toBe(false)
      expect(wrapper.findAll('.no-preview')).toHaveLength(1)
      expect(wrapper.find('.revision-bar .no-preview').exists()).toBe(true)
    })
  })

  describe('timecode navigation', () => {
    const previews = [
      { id: 'preview-2', revision: 2, extension: 'mp4', previews: ['from-2'] },
      { id: 'preview-1', revision: 1, extension: 'mp4', previews: ['from-1'] }
    ]
    const comments = [{ id: 'comment-1', text: 'v1 00:04.00 (100)' }]

    const clickTimeCode = (wrapper, versionRevision) => {
      // The handler seeks the player on a timer, and the shallow player stub
      // has no seek method. Dropping the fake clock discards that callback.
      vi.useFakeTimers()
      wrapper
        .findComponent(Comment)
        .vm.$emit('time-code-clicked', { versionRevision, frame: 100 })
      vi.useRealTimers()
      return flushPromises()
    }

    it('opens the preview the timecode names', async () => {
      const { wrapper } = await mountPanel({ comments, previews })
      await clickTimeCode(wrapper, '1')
      expect(wrapper.findComponent(PreviewPlayer).props('previews')).toEqual([
        'from-1'
      ])
    })

    it('ignores a timecode whose revision is gone', async () => {
      const { wrapper } = await mountPanel({ comments, previews })
      // The revision is parsed out of the raw comment text, so it can name a
      // revision that was deleted or never existed.
      await clickTimeCode(wrapper, '9')
      expect(wrapper.findComponent(PreviewPlayer).props('previews')).toEqual([
        'from-2'
      ])
    })

    it('hands the timecode over to the parent outside preview mode', async () => {
      const { wrapper } = await mountPanel({
        comments,
        previews,
        props: { isPreview: false }
      })
      await clickTimeCode(wrapper, '1')
      // The playlist player owns the seek in that mode.
      expect(wrapper.emitted('time-code-clicked')).toHaveLength(1)
    })
  })

  describe('status changes', () => {
    it('marks the comments that moved the task status', async () => {
      const { wrapper } = await mountPanel({
        // Newest first, as the store returns them.
        comments: [
          { id: 'comment-3', task_status_id: 'wip' },
          { id: 'comment-2', task_status_id: 'wip' },
          { id: 'comment-1', task_status_id: 'todo' }
        ]
      })
      const isChange = wrapper
        .findAllComponents(Comment)
        .map(comment => comment.props('isChange'))
      // The oldest comment always counts as a change, the middle one moved
      // the status, and the newest left it untouched.
      expect(isChange).toEqual([false, true, true])
    })
  })

  describe('comment actions', () => {
    const comments = [
      { id: 'comment-1', task_status_id: 'wip' },
      { id: 'comment-2', task_status_id: 'wip' }
    ]

    const emitOn = (wrapper, comment, event) =>
      wrapper
        .findAllComponents(Comment)
        .find(component => component.props('comment').id === comment.id)
        .vm.$emit(event, comment)

    const failAck = async (wrapper, store, comment) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      store.dispatch.mockImplementationOnce(() =>
        Promise.reject(new Error('Request has been terminated'))
      )
      emitOn(wrapper, comment, 'ack-comment')
      await flushPromises()
    }

    const actionErrors = wrapper =>
      wrapper
        .findAllComponents(Comment)
        .map(component => component.props('isActionError'))

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it.each([
      ['ack-comment', 'ackComment'],
      ['pin-comment', 'pinComment'],
      ['toggle-for-client', 'toggleCommentForClient']
    ])('logs a failed %s', async (event, action) => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = new Error('Request has been terminated')
      const { wrapper, store } = await mountPanel({ comments })
      store.dispatch.mockImplementation(type =>
        type === action ? Promise.reject(error) : Promise.resolve()
      )

      emitOn(wrapper, comments[0], event)
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith(action, comments[0])
      expect(consoleError).toHaveBeenCalledWith(error)
    })

    it('leaves the edited comment it is handed untouched', async () => {
      const { wrapper, store } = await mountPanel({ comments })
      const edited = {
        id: 'comment-1',
        text: 'Retake the pose',
        attachmentFilesToDelete: [],
        newAttachmentFiles: []
      }

      wrapper.findComponent(EditCommentModal).vm.$emit('confirm', edited)
      await flushPromises()

      expect(edited).toHaveProperty('newAttachmentFiles')
      expect(store.dispatch).toHaveBeenCalledWith('editTaskComment', {
        taskId: TASK_ID,
        comment: { id: 'comment-1', text: 'Retake the pose' }
      })
    })

    it('flags the comment whose action failed', async () => {
      const { wrapper, store } = await mountPanel({ comments })
      await failAck(wrapper, store, comments[1])
      expect(actionErrors(wrapper)).toEqual([false, true])
    })

    it('clears the flag on the next action', async () => {
      const { wrapper, store } = await mountPanel({ comments })
      await failAck(wrapper, store, comments[1])

      emitOn(wrapper, comments[0], 'pin-comment')
      await flushPromises()

      expect(actionErrors(wrapper)).toEqual([false, false])
    })

    it('clears the flag when it is handed another task', async () => {
      const { wrapper, store } = await mountPanel({ comments })
      await failAck(wrapper, store, comments[1])

      // The stubbed getter hands the same comments to the new task.
      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()

      expect(actionErrors(wrapper)).toEqual([false, false])
    })
  })

  // Another session deletes the comment, or moves it to another task, while
  // its edit window is open.
  describe('edit of a comment that leaves the task', () => {
    const comments = [
      { id: 'comment-1', task_status_id: 'wip' },
      { id: 'comment-2', task_status_id: 'wip' }
    ]
    // The comments a load of the task lists.
    let listed = comments

    const requestFailure = status => {
      const failure = Object.assign(new Error(`HTTP ${status}`), { status })
      markRequestFailure(failure)
      return failure
    }

    const openEdit = (wrapper, comment) =>
      wrapper
        .findAllComponents(Comment)
        .find(component => component.props('comment').id === comment.id)
        .vm.$emit('edit-comment', comment)

    const mountEditing = async () => {
      listed = comments
      const panel = await mountPanel({
        comments,
        getterOverrides: { getTaskComments: () => () => listed }
      })
      openEdit(panel.wrapper, comments[0])
      await flushPromises()
      return panel
    }

    const modal = wrapper => wrapper.findComponent(EditCommentModal)

    const emitDeletion = async (socket, commentId) => {
      const [, onRemoteCommentDelete] = socket.on.mock.calls.find(
        ([event]) => event === 'comment:delete'
      )
      onRemoteCommentDelete({ comment_id: commentId, task_id: TASK_ID })
      await flushPromises()
    }

    // Zou answers the save with this failure; a load of the comments then
    // lists those given, or fails with the given error. The calls of the
    // mount, which loads the comments too, are left out.
    const answerSave = (store, failure, { reloaded = comments, reload } = {}) => {
      store.dispatch.mockClear()
      store.dispatch.mockImplementation(type => {
        if (type === 'editTaskComment') return Promise.reject(failure)
        if (type === 'loadTaskComments') {
          if (reload) return Promise.reject(reload)
          listed = reloaded
        }
        return Promise.resolve()
      })
    }

    const save = async wrapper => {
      modal(wrapper).vm.$emit('confirm', {
        id: 'comment-1',
        text: 'Retake the pose',
        task_status_id: 'retake',
        attachmentFilesToDelete: [],
        newAttachmentFiles: []
      })
      await flushPromises()
    }

    const shownComments = wrapper =>
      wrapper
        .findAllComponents(Comment)
        .map(component => component.props('comment').id)

    // Zou answers the save when the test says so; a load of the comments
    // then lists those given.
    const holdSave = (store, reloaded) => {
      const held = {}
      store.dispatch.mockImplementation(type => {
        if (type === 'editTaskComment') {
          return new Promise((resolve, reject) => {
            held.fail = reject
          })
        }
        if (type === 'loadTaskComments') listed = reloaded
        return Promise.resolve()
      })
      return held
    }

    // The save ends once its window is closed, and the window of the other
    // comment open.
    const saveThenOpenOther = async (wrapper, store, reloaded) => {
      const held = holdSave(store, reloaded)
      await save(wrapper)
      modal(wrapper).vm.$emit('cancel')
      openEdit(wrapper, comments[1])
      await flushPromises()
      return held
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('keeps the window open and says the comment left when its deletion comes', async () => {
      const { wrapper, socket } = await mountEditing()

      await emitDeletion(socket, 'comment-1')

      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        commentToEdit: comments[0],
        isDeleted: true
      })
    })

    it('leaves the window alone when another comment is deleted', async () => {
      const { wrapper, socket } = await mountEditing()

      await emitDeletion(socket, 'comment-2')

      expect(modal(wrapper).props('isDeleted')).toBe(false)
    })

    it('keeps the message when another comment is deleted next', async () => {
      const { wrapper, socket } = await mountEditing()
      await emitDeletion(socket, 'comment-1')

      await emitDeletion(socket, 'comment-2')

      expect(modal(wrapper).props('isDeleted')).toBe(true)
    })

    // Moved to another task and back, for instance.
    it('opens the window again without the message', async () => {
      const { wrapper, socket } = await mountEditing()
      await emitDeletion(socket, 'comment-1')
      modal(wrapper).vm.$emit('cancel')

      openEdit(wrapper, comments[0])
      await flushPromises()

      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isDeleted: false
      })
    })

    it('says the comment left when Zou no longer has it', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      const failure = requestFailure(404)
      answerSave(store, failure, { reloaded: [comments[1]] })

      await save(wrapper)

      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: TASK_ID,
        entityId: ENTITY_ID,
        withEntityPreviews: false
      })
      expect(store.dispatch).toHaveBeenCalledWith(
        'refreshTaskEntityPreviewFiles',
        { entityId: ENTITY_ID, taskId: TASK_ID }
      )
      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isDeleted: true,
        isError: false,
        isLoading: false
      })
      expect(shownComments(wrapper)).toEqual(['comment-2'])
      expect(consoleError.mock.calls).toEqual([[failure]])
    })

    // A panel without a player has no revisions to compare.
    it('leaves the comparison out of the reload of a panel without a player', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      listed = comments
      const { wrapper, store } = await mountPanel({
        comments,
        props: { isPreview: false },
        getterOverrides: { getTaskComments: () => () => listed }
      })
      openEdit(wrapper, comments[0])
      await flushPromises()
      const failure = requestFailure(404)
      answerSave(store, failure, { reloaded: [comments[1]] })

      await save(wrapper)

      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: TASK_ID,
        entityId: ENTITY_ID,
        withEntityPreviews: false
      })
      expect(dispatchedTypes(store)).not.toContain(
        'refreshTaskEntityPreviewFiles'
      )
      expect(modal(wrapper).props('isDeleted')).toBe(true)
      expect(consoleError.mock.calls).toEqual([[failure]])
    })

    // A file of the comment removed meanwhile, for instance.
    it('keeps the failure message on a 404 when the comment is still there', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      answerSave(store, requestFailure(404))

      await save(wrapper)

      expect(modal(wrapper).props()).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })

    it('keeps the failure message of another refusal, with no reload', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      answerSave(store, requestFailure(500))

      await save(wrapper)

      expect(dispatchedTypes(store)).not.toContain('loadTaskComments')
      expect(modal(wrapper).props()).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })

    it('keeps the failure message when the comments do not load', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      const failure = requestFailure(404)
      const reloadFailure = requestFailure(0)
      answerSave(store, failure, { reload: reloadFailure })

      await save(wrapper)

      expect(modal(wrapper).props()).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
      expect(consoleError.mock.calls).toEqual([[failure], [reloadFailure]])
    })

    // Zou removes the comments of a deleted task with no event for them.
    it('says the comment left when its task is gone', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      const failure = requestFailure(404)
      const reloadFailure = requestFailure(404)
      answerSave(store, failure, { reload: reloadFailure })

      await save(wrapper)

      expect(modal(wrapper).props()).toMatchObject({
        isDeleted: true,
        isError: false,
        isLoading: false
      })
      expect(consoleError.mock.calls).toEqual([[failure], [reloadFailure]])
    })

    it('flags the comment it saved, not the one open when Zou answers', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      const held = await saveThenOpenOther(wrapper, store, [comments[1]])

      held.fail(requestFailure(404))
      await flushPromises()

      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        commentToEdit: comments[1],
        isDeleted: false
      })
    })

    it('leaves its failure out of the window open when Zou answers', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      const held = await saveThenOpenOther(wrapper, store, comments)

      held.fail(requestFailure(500))
      await flushPromises()

      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        commentToEdit: comments[1],
        isError: false,
        isLoading: false
      })
    })

    it('keeps the message of the comment open when Zou answers, deleted too', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store, socket } = await mountEditing()
      const held = await saveThenOpenOther(wrapper, store, [])
      await emitDeletion(socket, 'comment-2')

      held.fail(requestFailure(404))
      await flushPromises()

      expect(modal(wrapper).props()).toMatchObject({
        commentToEdit: comments[1],
        isDeleted: true,
        isError: false
      })
    })

    // The panel keeps the previews of a task until the comments of the next
    // one load.
    it('leaves the panel alone when it shows another task by the end of the reload', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const previewsByTask = {
        [TASK_ID]: [
          { id: 'preview-1', revision: 1, task_id: TASK_ID, previews: ['a'] }
        ],
        'task-2': [
          { id: 'preview-2', revision: 1, task_id: 'task-2', previews: ['b'] }
        ]
      }
      const { wrapper, store } = await mountPanel({
        comments,
        getterOverrides: {
          getTaskPreviews: () => taskId => previewsByTask[taskId] ?? []
        }
      })
      openEdit(wrapper, comments[0])
      await flushPromises()
      let endReload = null
      store.dispatch.mockImplementation((type, payload) => {
        if (type === 'editTaskComment') {
          return Promise.reject(requestFailure(404))
        }
        if (type === 'loadTaskComments') {
          // The comments of the next task never come.
          return new Promise(resolve => {
            if (payload.taskId === TASK_ID) endReload = resolve
          })
        }
        return Promise.resolve()
      })
      await save(wrapper)
      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()
      const player = () => wrapper.findComponent(PreviewPlayer)
      expect(player().props('previews')).toEqual(['a'])

      endReload()
      await flushPromises()

      expect(player().props('previews')).toEqual(['a'])
    })

    // A 404 for a file of the comment removed meanwhile, for instance.
    it('judges the comment on its task when the panel shows another one by the answer', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store } = await mountPanel({
        comments,
        getterOverrides: {
          getTaskComments: () => taskId => (taskId === TASK_ID ? comments : [])
        }
      })
      openEdit(wrapper, comments[0])
      await flushPromises()
      const held = holdSave(store, comments)
      await save(wrapper)
      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()
      store.dispatch.mockClear()

      held.fail(requestFailure(404))
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: TASK_ID,
        entityId: ENTITY_ID,
        withEntityPreviews: false
      })
      expect(dispatchedTypes(store)).not.toContain(
        'refreshTaskEntityPreviewFiles'
      )
      expect(modal(wrapper).props()).toMatchObject({
        isDeleted: false,
        isError: true
      })
    })

    it('leaves a bug of the reload to Sentry', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper, store } = await mountEditing()
      const bug = new TypeError('Cannot read properties of undefined')
      answerSave(store, requestFailure(404), { reload: bug })

      const rejections = await recordUnhandledRejections(() => save(wrapper))

      expect(rejections).toEqual([bug])
      expect(modal(wrapper).props()).toMatchObject({
        isDeleted: false,
        isError: true,
        isLoading: false
      })
    })
  })

  // A save or a deletion may end once its window is closed, and the window
  // of another comment open.
  describe('comment windows', () => {
    const comments = [
      { id: 'comment-1', text: 'v1' },
      { id: 'comment-2', text: 'v1' }
    ]

    const openEdit = async (wrapper, comment) => {
      wrapper
        .findAllComponents(Comment)
        .find(component => component.props('comment').id === comment.id)
        .vm.$emit('edit-comment', comment)
      await flushPromises()
    }

    const modal = wrapper => wrapper.findComponent(EditCommentModal)

    // Zou answers the first call of the given action when the test says
    // so, and the others at once.
    const holdAction = (store, action) => {
      const held = {}
      store.dispatch.mockImplementation(type => {
        if (type !== action || held.resolve) return Promise.resolve()
        return new Promise((resolve, reject) => {
          Object.assign(held, { resolve, reject })
        })
      })
      return held
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('opens without the error of a save that failed after it closed', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store } = await mountPanel({ comments })
      const save = holdAction(store, 'editTaskComment')
      await openEdit(wrapper, comments[0])
      modal(wrapper).vm.$emit('confirm', { id: 'comment-1', text: 'v2' })
      await flushPromises()
      modal(wrapper).vm.$emit('cancel')
      const failure = Object.assign(new Error('HTTP 500'), { status: 500 })
      save.reject(failure)
      await flushPromises()

      await openEdit(wrapper, comments[1])

      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isError: false
      })
    })

    it('opens the deletion window without the error of a deletion that failed after it closed', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store } = await mountPanel({ comments })
      const deletion = holdAction(store, 'deleteTaskComment')
      const deletionModal = () =>
        wrapper
          .findAllComponents(DeleteModal)
          .find(component => component.props('text') === 'tasks.delete_comment')
      const openDeletion = async comment => {
        wrapper
          .findAllComponents(Comment)
          .find(component => component.props('comment').id === comment.id)
          .vm.$emit('delete-comment', comment)
        await flushPromises()
      }
      await openDeletion(comments[0])
      deletionModal().vm.$emit('confirm')
      await flushPromises()
      deletionModal().vm.$emit('cancel')
      const failure = Object.assign(new Error('HTTP 500'), { status: 500 })
      deletion.reject(failure)
      await flushPromises()

      await openDeletion(comments[1])

      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(deletionModal().props()).toMatchObject({
        active: true,
        isError: false
      })
    })

    it('adds the files of a save to its comment when another one opens meanwhile', async () => {
      const { wrapper, store } = await mountPanel({ comments })
      const deletion = holdAction(store, 'deleteAttachment')
      const attachments = [{ id: 'attachment-1' }, { id: 'attachment-2' }]
      const file = new File(['frame'], 'ref.png')
      await openEdit(wrapper, comments[0])
      modal(wrapper).vm.$emit('confirm', {
        id: 'comment-1',
        text: 'v2',
        attachmentFilesToDelete: attachments,
        newAttachmentFiles: [file]
      })
      await flushPromises()
      modal(wrapper).vm.$emit('cancel')
      await openEdit(wrapper, comments[1])

      deletion.resolve()
      await flushPromises()

      attachments.forEach(attachment => {
        expect(store.dispatch).toHaveBeenCalledWith('deleteAttachment', {
          attachment,
          comment: comments[0]
        })
      })
      expect(store.dispatch).toHaveBeenCalledWith('addAttachmentToComment', {
        comment: comments[0],
        files: [file]
      })
    })

    it('saves on its task when the panel shows another one meanwhile', async () => {
      const { wrapper, store } = await mountPanel({ comments })
      const deletion = holdAction(store, 'deleteAttachment')
      await openEdit(wrapper, comments[0])
      modal(wrapper).vm.$emit('confirm', {
        id: 'comment-1',
        text: 'v2',
        attachmentFilesToDelete: [{ id: 'attachment-1' }],
        newAttachmentFiles: []
      })
      await flushPromises()
      modal(wrapper).vm.$emit('cancel')
      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()

      deletion.resolve()
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith('editTaskComment', {
        taskId: TASK_ID,
        comment: { id: 'comment-1', text: 'v2' }
      })
    })
  })

  // Another session deletes the comment while its deletion window is open.
  describe('deletion of a comment deleted meanwhile', () => {
    const comments = [{ id: 'comment-1' }, { id: 'comment-2' }]
    // The comments a load of the task lists.
    let listed = comments

    const requestFailure = status => {
      const failure = Object.assign(new Error(`HTTP ${status}`), { status })
      markRequestFailure(failure)
      return failure
    }

    const openDeletion = async (wrapper, comment) => {
      wrapper
        .findAllComponents(Comment)
        .find(component => component.props('comment').id === comment.id)
        .vm.$emit('delete-comment', comment)
      await flushPromises()
    }

    const mountDeleting = async () => {
      listed = comments
      const panel = await mountPanel({
        comments,
        getterOverrides: { getTaskComments: () => () => listed }
      })
      await openDeletion(panel.wrapper, comments[0])
      return panel
    }

    const modal = wrapper =>
      wrapper
        .findAllComponents(DeleteModal)
        .find(component => component.props('text') === 'tasks.delete_comment')

    // Zou answers the deletion with this failure; a load of the comments
    // then lists those given, or fails with the given error. The calls of
    // the mount, which loads the comments too, are left out.
    const answerDeletion = (
      store,
      failure,
      { reloaded = comments, reload } = {}
    ) => {
      store.dispatch.mockClear()
      store.dispatch.mockImplementation(type => {
        if (type === 'deleteTaskComment') return Promise.reject(failure)
        if (type === 'loadTaskComments') {
          if (reload) return Promise.reject(reload)
          listed = reloaded
        }
        return Promise.resolve()
      })
    }

    const confirm = async wrapper => {
      modal(wrapper).vm.$emit('confirm')
      await flushPromises()
    }

    // Zou answers the deletion when the test says so; a load of the
    // comments then lists those given.
    const holdDeletion = (store, reloaded) => {
      const held = {}
      store.dispatch.mockImplementation(type => {
        if (type === 'deleteTaskComment') {
          return new Promise((resolve, reject) => {
            held.fail = reject
          })
        }
        if (type === 'loadTaskComments') listed = reloaded
        return Promise.resolve()
      })
      return held
    }

    // The deletion ends once its window is closed, and the deletion window
    // of the other comment open.
    const confirmThenOpenOther = async (wrapper, store, reloaded) => {
      const held = holdDeletion(store, reloaded)
      await confirm(wrapper)
      modal(wrapper).vm.$emit('cancel')
      await openDeletion(wrapper, comments[1])
      return held
    }

    const shownComments = wrapper =>
      wrapper
        .findAllComponents(Comment)
        .map(component => component.props('comment').id)

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('closes its window when Zou no longer has the comment', async () => {
      const { wrapper, store } = await mountDeleting()
      const failure = requestFailure(404)
      answerDeletion(store, failure, { reloaded: [comments[1]] })

      await confirm(wrapper)

      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: TASK_ID,
        entityId: ENTITY_ID,
        withEntityPreviews: false
      })
      expect(store.dispatch).toHaveBeenCalledWith(
        'refreshTaskEntityPreviewFiles',
        { entityId: ENTITY_ID, taskId: TASK_ID }
      )
      expect(modal(wrapper).props()).toMatchObject({
        active: false,
        isError: false,
        isLoading: false
      })
      expect(shownComments(wrapper)).toEqual(['comment-2'])
      expect(console.error).toHaveBeenCalledWith(failure)
    })

    it('keeps its error on a 404 when the comment is still there', async () => {
      const { wrapper, store } = await mountDeleting()
      answerDeletion(store, requestFailure(404))

      await confirm(wrapper)

      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
    })

    it('keeps its error on another refusal, with no reload', async () => {
      const { wrapper, store } = await mountDeleting()
      answerDeletion(store, requestFailure(500))

      await confirm(wrapper)

      expect(dispatchedTypes(store)).not.toContain('loadTaskComments')
      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
    })

    // Zou removes the comments of a deleted task with no event for them.
    it('closes its window when the task is gone', async () => {
      const { wrapper, store } = await mountDeleting()
      const reloadFailure = requestFailure(404)
      answerDeletion(store, requestFailure(404), { reload: reloadFailure })

      await confirm(wrapper)

      expect(console.error).toHaveBeenCalledWith(reloadFailure)
      expect(modal(wrapper).props()).toMatchObject({
        active: false,
        isError: false,
        isLoading: false
      })
    })

    it('keeps its error when the comments do not load', async () => {
      const { wrapper, store } = await mountDeleting()
      const reloadFailure = requestFailure(0)
      answerDeletion(store, requestFailure(404), { reload: reloadFailure })

      await confirm(wrapper)

      expect(console.error).toHaveBeenCalledWith(reloadFailure)
      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
    })

    it('leaves the window of another comment open when the comment is gone', async () => {
      const { wrapper, store } = await mountDeleting()
      const held = await confirmThenOpenOther(wrapper, store, [comments[1]])

      held.fail(requestFailure(404))
      await flushPromises()

      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isError: false,
        isLoading: false
      })
    })

    it('keeps its error out of the window of another comment', async () => {
      const { wrapper, store } = await mountDeleting()
      const held = await confirmThenOpenOther(wrapper, store, comments)

      held.fail(requestFailure(500))
      await flushPromises()

      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isError: false,
        isLoading: false
      })
    })

    it('judges the comment on its task when the panel shows another one by the answer', async () => {
      const { wrapper, store } = await mountPanel({
        comments,
        getterOverrides: {
          getTaskComments: () => taskId => (taskId === TASK_ID ? comments : [])
        }
      })
      await openDeletion(wrapper, comments[0])
      const held = holdDeletion(store, comments)
      await confirm(wrapper)
      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()
      store.dispatch.mockClear()

      held.fail(requestFailure(404))
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
        taskId: TASK_ID,
        entityId: ENTITY_ID,
        withEntityPreviews: false
      })
      expect(dispatchedTypes(store)).not.toContain(
        'refreshTaskEntityPreviewFiles'
      )
      expect(modal(wrapper).props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
    })
  })

  describe('public interface', () => {
    it('lets a parent focus the comment box', async () => {
      const focus = vi.fn()
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] }),
        stubs: { AddComment: { template: '<div />', methods: { focus } } }
      })
      // A script setup component exposes nothing unless it says so, and the
      // parents drive this one through a template ref.
      wrapper.vm.focusCommentTextarea()
      expect(focus).toHaveBeenCalled()
    })

    // The store hands Notifications and the News Feed back the task the panel
    // shows: the comment box sees no new task, and would keep a status that
    // someone else has changed since.
    it('picks the status of the task again when the page opens it again', async () => {
      const resetStatus = vi.fn()
      const { wrapper } = await mountPanel({
        task: buildTask({ assignees: [USER_ID] }),
        stubs: {
          AddComment: {
            template: '<div />',
            methods: { focus: () => {}, resetStatus }
          }
        }
      })
      expect(resetStatus).not.toHaveBeenCalled()

      wrapper.vm.$.exposed.openTask()
      expect(resetStatus).toHaveBeenCalledTimes(1)
    })
  })

  it('keeps the card of a comment once Zou saved it', async () => {
    const comments = reactive([{ id: 'pending-1', isPending: true }])
    const { wrapper } = await mountPanel({ comments })
    await flushPromises()
    const card = wrapper.findComponent(Comment).element
    comments.splice(0, 1, { id: 'comment-1', renderKey: 'pending-1' })
    await flushPromises()
    const comment = wrapper.findComponent(Comment)
    expect(comment.props('comment').id).toBe('comment-1')
    expect(comment.element).toBe(card)
  })

  describe('animation of the comments', () => {
    const buildCard = top => {
      const card = document.createElement('div')
      card.getBoundingClientRect = () => ({ top })
      card.animate = vi.fn(() => ({}))
      return card
    }

    const mountCards = async ({ isReduced = false } = {}) => {
      window.matchMedia = () => ({ matches: isReduced })
      const { wrapper } = await mountPanel({
        comments: [{ id: 'comment-1' }],
        // A manager comments on every task the panel shows.
        getterOverrides: { currentUserRoleForProduction: () => () => 'manager' },
        stubs: {
          AddComment: {
            template: '<div />',
            methods: {
              reset: () => {},
              resetStatus: () => {},
              takeContent: () => ({})
            }
          }
        }
      })
      await flushPromises()
      const card = buildCard(100)
      const list = document.createElement('div')
      list.append(card, buildCard(180))
      return { card, group: wrapper.findComponent(TransitionGroup), wrapper }
    }

    const post = wrapper =>
      wrapper
        .findComponent(AddComment)
        .vm.$emit('add-comment', 'Done', [], [], 'status-1')

    it.each([
      ['enter', 'normal'],
      ['leave', 'reverse']
    ])('slides the next cards on %s', async (hook, direction) => {
      const { card, group, wrapper } = await mountCards()
      post(wrapper)
      const done = vi.fn()
      group.vm.$emit(hook, card, done)
      const [[from, hidden, to], options] = card.animate.mock.calls[0]
      expect(from).toMatchObject({ marginBottom: '-80px', opacity: 0 })
      expect(hidden).toMatchObject({ offset: 0.3, opacity: 0 })
      expect(to).toMatchObject({ marginBottom: '0px', opacity: 1 })
      expect(options.direction).toBe(direction)
      expect(done).not.toHaveBeenCalled()
      card.animate.mock.results[0].value.onfinish()
      expect(done).toHaveBeenCalledTimes(1)
    })

    it('stays still while the comments load', async () => {
      const { card, group } = await mountCards()
      const done = vi.fn()
      group.vm.$emit('enter', card, done)
      expect(card.animate).not.toHaveBeenCalled()
      expect(done).toHaveBeenCalledTimes(1)
    })

    it('stays still for a user who asks for less motion', async () => {
      const { card, group, wrapper } = await mountCards({ isReduced: true })
      post(wrapper)
      const done = vi.fn()
      group.vm.$emit('enter', card, done)
      expect(card.animate).not.toHaveBeenCalled()
      expect(done).toHaveBeenCalledTimes(1)
    })
  })

  describe('publishing', () => {
    const previewForm = name => {
      const form = new FormData()
      form.append('file', new File(['frame'], name))
      return form
    }

    const mountCommentingPanel = async ({
      previews = [],
      getterOverrides = {},
      stubs = {}
    } = {}) => {
      const reset = vi.fn()
      const putContentBack = vi.fn()
      const mounted = await mountPanel({
        previews,
        // A manager comments on every task the panel shows.
        getterOverrides: {
          currentUserRoleForProduction: () => () => 'manager',
          ...getterOverrides
        },
        stubs: {
          AddComment: {
            props: ['previewForms'],
            template: '<div />',
            methods: {
              focus: () => {},
              putContentBack,
              reset,
              resetStatus: () => {},
              takeContent: () => ({ text: 'Done', checklist: [] })
            }
          },
          ...stubs
        }
      })
      return { ...mounted, putContentBack, reset }
    }

    const commentBox = wrapper => wrapper.findComponent(AddComment)

    const publish = async wrapper => {
      commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
      await flushPromises()
    }

    it('publishes the files of its comment box with the comment', async () => {
      const { wrapper, store } = await mountCommentingPanel()
      const form = previewForm('sh010.mp4')

      commentBox(wrapper).vm.$emit('file-drop', [form])
      await publish(wrapper)

      expect(store.dispatch).toHaveBeenCalledWith(
        'commentTaskWithPreview',
        expect.objectContaining({ taskId: TASK_ID, forms: [form] })
      )
    })

    // The load of the next task clears the files once it ends, which a failed
    // load never does.
    it('publishes no file dropped for the task shown before, even when the next one fails to load', async () => {
      const { wrapper, store } = await mountCommentingPanel()
      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
      const failure = new Error('Server down')
      store.dispatch.mockImplementation(type =>
        type === 'loadTaskComments' ? Promise.reject(failure) : Promise.resolve()
      )
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})

      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()
      expect(consoleError).toHaveBeenCalledWith(failure)
      await publish(wrapper)

      expect(dispatchedTypes(store)).not.toContain('commentTaskWithPreview')
      expect(store.dispatch).toHaveBeenCalledWith(
        'commentTask',
        expect.objectContaining({ taskId: 'task-2', forms: [] })
      )
      consoleError.mockRestore()
    })

    // The extra preview modal may upload at the same time.
    it('clears the progress of the published files only', async () => {
      const { wrapper, store } = await mountCommentingPanel()

      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
      await publish(wrapper)

      expect(store.commit).toHaveBeenCalledWith('CLEAR_UPLOAD_PROGRESS', [
        'sh010.mp4'
      ])
      expect(store.commit).not.toHaveBeenCalledWith('CLEAR_UPLOAD_PROGRESS')
    })

    // Like the real modal, it picks several files unless told otherwise.
    const AddPreviewModalStub = {
      props: { isMultiple: { type: Boolean, default: true } },
      template: '<div />',
      methods: { reset: () => {} }
    }

    const previewModal = wrapper =>
      wrapper.findComponent({ ref: 'add-preview-modal' })

    const publishedFiles = store =>
      store.dispatch.mock.calls
        .find(([type]) => type === 'commentTaskWithPreview')[1]
        .forms.map(form => form.get('file').name)

    it('publishes every file dropped in its comment box', async () => {
      const { wrapper, store } = await mountCommentingPanel()

      commentBox(wrapper).vm.$emit('file-drop', [
        previewForm('sh010.mp4'),
        previewForm('sh010.png')
      ])
      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010-alt.png')])
      await publish(wrapper)

      expect(publishedFiles(store)).toEqual([
        'sh010.mp4',
        'sh010.png',
        'sh010-alt.png'
      ])
    })

    it('lets its preview modal pick several files', async () => {
      const { wrapper } = await mountCommentingPanel({
        stubs: { AddPreviewModal: AddPreviewModalStub }
      })
      expect(previewModal(wrapper).props('isMultiple')).toBe(true)
    })

    // Zou refuses a second file in a revision when the production allows one.
    describe('in a production allowing one file per revision', () => {
      const mountSingleFilePanel = (options = {}) =>
        mountCommentingPanel({
          ...options,
          getterOverrides: {
            productionMap: () =>
              new Map([
                [
                  'production-1',
                  { fps: 30, is_single_preview_per_revision: true }
                ]
              ])
          }
        })

      it('publishes the first file of a drop of several', async () => {
        const { wrapper, store } = await mountSingleFilePanel()

        commentBox(wrapper).vm.$emit('file-drop', [
          previewForm('sh010.mp4'),
          previewForm('sh010.png')
        ])
        await publish(wrapper)

        expect(publishedFiles(store)).toEqual(['sh010.mp4'])
      })

      it('replaces the file of its comment box with the one dropped next', async () => {
        const { wrapper, store } = await mountSingleFilePanel()

        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010-v2.mp4')])
        await publish(wrapper)

        expect(publishedFiles(store)).toEqual(['sh010-v2.mp4'])
      })

      it('replaces the file of its comment box with the one its modal picked', async () => {
        const { wrapper, store } = await mountSingleFilePanel()

        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
        previewModal(wrapper).vm.$emit('confirm', [previewForm('sh010-v2.mp4')])
        await publish(wrapper)

        expect(publishedFiles(store)).toEqual(['sh010-v2.mp4'])
      })

      // A drop of text or of a link holds no file.
      it('keeps the file of its comment box on a drop without any', async () => {
        const { wrapper, store } = await mountSingleFilePanel()

        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
        commentBox(wrapper).vm.$emit('file-drop', [])
        await publish(wrapper)

        expect(publishedFiles(store)).toEqual(['sh010.mp4'])
      })

      it('lets its preview modal pick one file only', async () => {
        const { wrapper } = await mountSingleFilePanel({
          stubs: { AddPreviewModal: AddPreviewModalStub }
        })
        expect(previewModal(wrapper).props('isMultiple')).toBe(false)
      })
    })

    // Zou names no file in its refusal: the store tells which one it was.
    describe('refused by Zou', () => {
      const refusal = (status, message) =>
        Object.assign(new Error(`${status}`), {
          status,
          body: { message },
          uploadFileName: 'sh010.png'
        })
      const unreadable = () =>
        refusal(400, 'Uploaded file is not a readable picture.')
      const failOn = (store, action, err) =>
        store.dispatch.mockImplementation(type =>
          type === action ? Promise.reject(err) : Promise.resolve()
        )

      let consoleError = null

      afterEach(() => {
        consoleError?.mockRestore()
        consoleError = null
      })

      it('names the file it cannot read as a picture', async () => {
        const { wrapper, store } = await mountCommentingPanel()
        const err = unreadable()
        failOn(store, 'commentTaskWithPreview', err)
        consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})

        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.png')])
        await publish(wrapper)

        expect(consoleError).toHaveBeenCalledWith(err)
        expect(commentBox(wrapper).vm.$attrs).toMatchObject({
          'is-error': false,
          'unreadable-picture-name': 'sh010.png'
        })
      })

      it('keeps the general message for another refusal', async () => {
        const { wrapper, store } = await mountCommentingPanel()
        failOn(store, 'commentTaskWithPreview', refusal(413, ''))
        consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})

        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.png')])
        await publish(wrapper)

        expect(commentBox(wrapper).vm.$attrs).toMatchObject({
          'is-error': true,
          'unreadable-picture-name': ''
        })
      })

      it('names the extra file it cannot read as a picture', async () => {
        const { wrapper, store } = await mountCommentingPanel()
        failOn(store, 'addCommentExtraPreview', unreadable())
        consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const extraModal = wrapper.findComponent({
          ref: 'add-extra-preview-modal'
        })

        extraModal.vm.$emit('confirm', [previewForm('sh010.png')])
        await flushPromises()

        expect(extraModal.vm.$attrs).toMatchObject({
          'is-error': false,
          'unreadable-picture-name': 'sh010.png'
        })
      })

      it.each([
        ['a picture it cannot read', unreadable],
        ['another refusal', () => refusal(413, '')]
      ])(
        'opens the window of the "+" without %s refused after it closed',
        async (_, failure) => {
          const previews = [
            { id: 'preview-1', revision: 1, extension: 'mp4', previews: [] }
          ]
          const { wrapper, store } = await mountCommentingPanel({ previews })
          let fail = null
          store.dispatch.mockImplementation(type =>
            type === 'addCommentExtraPreview'
              ? new Promise((resolve, reject) => {
                  fail = reject
                })
              : Promise.resolve()
          )
          consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {})
          const open = () =>
            wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')
          const extraModal = () =>
            wrapper.findComponent({ ref: 'add-extra-preview-modal' })
          open()
          await flushPromises()
          extraModal().vm.$emit('confirm', [previewForm('sh010.png')])
          await flushPromises()
          extraModal().vm.$emit('cancel')
          await flushPromises()

          fail(failure())
          await flushPromises()
          open()
          await flushPromises()

          expect(extraModal().vm.$attrs).toMatchObject({
            active: true,
            'is-error': false,
            'unreadable-picture-name': ''
          })
        }
      )

      // The comment box of the next task holds none of the files refused.
      it.each([
        ['a picture it cannot read', unreadable],
        ['the retake limit', () => refusal(400, 'No more retakes allowed')],
        ['another refusal', () => refusal(413, '')]
      ])(
        'leaves the error of %s behind when the panel shows another task',
        async (_, failure) => {
          const { wrapper, store } = await mountCommentingPanel()
          failOn(store, 'commentTaskWithPreview', failure())
          consoleError = vi
            .spyOn(console, 'error')
            .mockImplementation(() => {})
          commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.png')])
          await publish(wrapper)

          await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
          await flushPromises()

          expect(commentBox(wrapper).vm.$attrs).toMatchObject({
            'is-error': false,
            'is-max-retakes-error': false,
            'unreadable-picture-name': ''
          })
        }
      )

      // A publication that fails after the move has no other place to show
      // its error.
      it('shows the error of a publication that fails once the panel shows another task', async () => {
        const { wrapper, store } = await mountCommentingPanel()
        let fail = null
        store.dispatch.mockImplementation(type =>
          type === 'commentTaskWithPreview'
            ? new Promise((resolve, reject) => {
                fail = reject
              })
            : Promise.resolve()
        )
        consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.png')])
        await publish(wrapper)

        await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
        await flushPromises()
        const err = unreadable()
        fail(err)
        await flushPromises()

        expect(consoleError).toHaveBeenCalledWith(err)
        expect(commentBox(wrapper).vm.$attrs).toMatchObject({
          'is-error': false,
          'unreadable-picture-name': 'sh010.png'
        })
      })
    })

    // Deleted by the user or a colleague: nothing failed, and the files can go
    // with another comment.
    it('stops without an error once the comment it publishes is deleted', async () => {
      const { wrapper, store, reset } = await mountCommentingPanel()
      const cancellation = Object.assign(new Error('Aborted'), {
        isPublicationCancelled: true
      })
      let cancel = null
      store.dispatch.mockImplementation(type =>
        type === 'commentTaskWithPreview'
          ? new Promise((resolve, reject) => {
              cancel = () => reject(cancellation)
            })
          : Promise.resolve()
      )
      const consoleError = vi.spyOn(console, 'error')
      const form = previewForm('sh010.mp4')
      commentBox(wrapper).vm.$emit('file-drop', [form])
      await publish(wrapper)
      expect(commentBox(wrapper).vm.$attrs['is-loading']).toBe(true)
      reset.mockClear()

      cancel()
      await flushPromises()

      expect(commentBox(wrapper).vm.$attrs).toMatchObject({
        'is-loading': false,
        'is-error': false
      })
      expect(commentBox(wrapper).props('previewForms')).toEqual([form])
      expect(reset).not.toHaveBeenCalled()
      expect(wrapper.emitted('comment-added')).toBeUndefined()
      expect(consoleError).not.toHaveBeenCalled()
      consoleError.mockRestore()
    })

    // The extra preview modal uploads its own files: the comment box keeps
    // what it holds, and a refused file never lands in it.
    describe('beside an extra preview', () => {
      const extraModal = wrapper =>
        wrapper.findComponent({ ref: 'add-extra-preview-modal' })
      const boxFiles = wrapper =>
        commentBox(wrapper)
          .props('previewForms')
          .map(form => form.get('file').name)

      let consoleError = null

      afterEach(() => {
        consoleError?.mockRestore()
        consoleError = null
        vi.useRealTimers()
      })

      it('keeps the comment box files when the modal opens', async () => {
        const previews = [
          { id: 'preview-1', revision: 1, extension: 'mp4', previews: [] }
        ]
        const { wrapper, store } = await mountCommentingPanel({ previews })
        const form = previewForm('sh010.mp4')
        commentBox(wrapper).vm.$emit('file-drop', [form])
        store.commit.mockClear()

        wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')
        await flushPromises()

        expect(boxFiles(wrapper)).toEqual(['sh010.mp4'])
        // The bars of a publication in progress keep their values.
        expect(store.commit).not.toHaveBeenCalledWith('CLEAR_UPLOAD_PROGRESS')
      })

      it('shows its upload progress in the modal', async () => {
        const uploadProgress = { 'sh010-alt.png': 30 }
        const { wrapper } = await mountCommentingPanel({
          getterOverrides: { uploadProgress: () => uploadProgress }
        })

        expect(extraModal(wrapper).vm.$attrs['upload-progress']).toEqual(
          uploadProgress
        )
      })

      it('keeps the comment box files once the extra preview is added', async () => {
        const { wrapper, store } = await mountCommentingPanel()
        const form = previewForm('sh010.mp4')
        commentBox(wrapper).vm.$emit('file-drop', [form])
        store.commit.mockClear()

        extraModal(wrapper).vm.$emit('confirm', [previewForm('sh010-alt.png')])
        await flushPromises()

        expect(boxFiles(wrapper)).toEqual(['sh010.mp4'])
        // The upload clears the progress of its own files.
        expect(store.commit).not.toHaveBeenCalledWith('CLEAR_UPLOAD_PROGRESS')
      })

      it('keeps a refused extra preview out of the comment box', async () => {
        const { wrapper, store } = await mountCommentingPanel()
        const refusal = new Error('Request Entity Too Large')
        store.dispatch.mockImplementation(type =>
          type === 'addCommentExtraPreview'
            ? Promise.reject(refusal)
            : Promise.resolve()
        )
        consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})

        extraModal(wrapper).vm.$emit('confirm', [previewForm('sh010-alt.png')])
        await flushPromises()

        expect(boxFiles(wrapper)).toEqual([])
        expect(consoleError).toHaveBeenCalledWith(refusal)
      })

      // The upload ends on the task it went to: a task the panel moved on
      // to meanwhile keeps the revision its player shows.
      describe('once it is uploaded', () => {
        const previews = [
          { id: 'preview-1', revision: 1, extension: 'mp4', previews: [] }
        ]
        const playerWithLast = displayLast => ({
          props: ['fps', 'previews', 'readOnly'],
          template: '<div />',
          methods: { displayLast, focus: () => {}, setCurrentFrame: () => {} }
        })

        it('shows the last revision of the task', async () => {
          const displayLast = vi.fn()
          const { wrapper } = await mountCommentingPanel({
            previews,
            stubs: { PreviewPlayer: playerWithLast(displayLast) }
          })
          vi.useFakeTimers({ toFake: ['setTimeout'] })

          extraModal(wrapper).vm.$emit('confirm', [
            previewForm('sh010-alt.png')
          ])
          await flushPromises()
          vi.runAllTimers()

          expect(displayLast).toHaveBeenCalledTimes(1)
        })

        it('leaves the player of the task the panel moved on to', async () => {
          const displayLast = vi.fn()
          const { wrapper, store } = await mountCommentingPanel({
            previews,
            stubs: { PreviewPlayer: playerWithLast(displayLast) }
          })
          vi.useFakeTimers({ toFake: ['setTimeout'] })
          let endUpload
          store.dispatch.mockImplementation(type =>
            type === 'addCommentExtraPreview'
              ? new Promise(resolve => {
                  endUpload = resolve
                })
              : Promise.resolve()
          )

          extraModal(wrapper).vm.$emit('confirm', [
            previewForm('sh010-alt.png')
          ])
          await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
          await flushPromises()
          expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)
          endUpload()
          await flushPromises()
          vi.runAllTimers()

          expect(displayLast).not.toHaveBeenCalled()
        })
      })
    })

    it('uploads the files of the extra preview modal', async () => {
      const { wrapper, store } = await mountCommentingPanel()
      const form = previewForm('sh010-alt.png')

      wrapper
        .findComponent({ ref: 'add-extra-preview-modal' })
        .vm.$emit('confirm', [form])
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith(
        'addCommentExtraPreview',
        expect.objectContaining({ taskId: TASK_ID, forms: [form] })
      )
    })

    describe('a comment without a file', () => {
      let consoleError = null
      let refuse = null

      beforeEach(() => {
        consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      })

      afterEach(() => {
        consoleError.mockRestore()
        localStorage.clear()
      })

      const postRefused = async () => {
        const mounted = await mountCommentingPanel()
        mounted.store.dispatch.mockImplementation(type =>
          type === 'commentTask'
            ? new Promise((resolve, reject) => {
                refuse = () => reject(new Error('Refused'))
              })
            : Promise.resolve()
        )
        await publish(mounted.wrapper)
        return mounted
      }

      it('goes back to the comment box once refused', async () => {
        const { putContentBack, wrapper } = await postRefused()
        expect(putContentBack).not.toHaveBeenCalled()

        refuse()
        await flushPromises()

        expect(putContentBack).toHaveBeenCalledWith({
          text: 'Done',
          checklist: []
        })
        expect(commentBox(wrapper).vm.$attrs['is-error']).toBe(true)
        expect(consoleError).toHaveBeenCalledTimes(1)
      })

      it('waits in the draft of its task when the panel shows another one', async () => {
        const { putContentBack, wrapper } = await postRefused()
        await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
        await flushPromises()

        refuse()
        await flushPromises()

        expect(putContentBack).not.toHaveBeenCalled()
        expect(drafts.getTaskDraft(TASK_ID).text).toBe('Done')
      })
    })

    describe('once the upload ends', () => {
      afterEach(() => localStorage.clear())

      it('empties the comment box of the published task', async () => {
        const { wrapper, reset } = await mountCommentingPanel()
        drafts.setTaskDraft(TASK_ID, { text: 'Done' })

        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
        await publish(wrapper)

        expect(commentBox(wrapper).props('previewForms')).toEqual([])
        expect(reset).toHaveBeenCalled()
        expect(drafts.getTaskDraft(TASK_ID)).toBeNull()
      })

      it('leaves alone the comment box of the task shown since', async () => {
        const { wrapper, store, reset } = await mountCommentingPanel()
        let endUpload
        store.dispatch.mockImplementation(type =>
          type === 'commentTaskWithPreview'
            ? new Promise(resolve => {
                endUpload = resolve
              })
            : Promise.resolve()
        )
        const otherTask = buildTask({ id: 'task-2' })
        drafts.setTaskDraft(TASK_ID, { text: 'Done' })
        drafts.setTaskDraft(otherTask.id, { text: 'Lighting fixed' })

        commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
        await publish(wrapper)
        await wrapper.setProps({ task: otherTask })
        await flushPromises()
        const otherForm = previewForm('sh020.mp4')
        commentBox(wrapper).vm.$emit('file-drop', [otherForm])
        endUpload()
        await flushPromises()

        expect(commentBox(wrapper).props('previewForms')).toEqual([otherForm])
        expect(reset).not.toHaveBeenCalled()
        expect(drafts.getTaskDraft(TASK_ID)).toBeNull()
        expect(drafts.getTaskDraft(otherTask.id)).toEqual({
          text: 'Lighting fixed',
          checklist: []
        })
      })
    })
  })

  // Zou may still build the files of a preview another user adds.
  describe('preview-file:add-file', () => {
    const emitPreviewAdded = socket => {
      const [, onPreviewAdded] = socket.on.mock.calls.find(
        ([event]) => event === 'preview-file:add-file'
      )
      onPreviewAdded({
        task_id: TASK_ID,
        comment_id: 'comment-1',
        preview_file_id: 'preview-2',
        revision: 2,
        extension: 'png',
        status: 'processing'
      })
    }

    it('keeps the status of a preview another user adds', async () => {
      const comment = { id: 'comment-1', previews: [] }
      const { socket, store } = await mountPanel({
        getterOverrides: { getTaskComment: () => () => comment }
      })

      emitPreviewAdded(socket)

      expect(store.commit).toHaveBeenCalledWith(
        'ADD_PREVIEW_END',
        expect.objectContaining({
          preview: expect.objectContaining({
            id: 'preview-2',
            status: 'processing'
          })
        })
      )
      expect(store.dispatch).toHaveBeenCalledWith(
        'registerPreviewFileStatuses',
        [{ id: 'preview-2', status: 'processing' }]
      )
      // A ready status the store learnt first must reach the copy
      // ADD_PREVIEW_END makes.
      const callOrder = (mock, name) =>
        mock.mock.invocationCallOrder[
          mock.mock.calls.findIndex(([type]) => type === name)
        ]
      expect(
        callOrder(store.dispatch, 'registerPreviewFileStatuses')
      ).toBeGreaterThan(callOrder(store.commit, 'ADD_PREVIEW_END'))
    })

    // Zou announces the new preview with 'comment:update' before
    // 'preview-file:add-file': the comment reloaded in between lists it
    // by its bare ID.
    it('adds a preview its reloaded comment already lists', async () => {
      const comment = { id: 'comment-1', previews: [{ id: 'preview-2' }] }
      const { socket, store } = await mountPanel({
        getterOverrides: { getTaskComment: () => () => comment }
      })

      emitPreviewAdded(socket)

      expect(store.commit).toHaveBeenCalledWith(
        'ADD_PREVIEW_END',
        expect.objectContaining({
          preview: expect.objectContaining({ id: 'preview-2', revision: 2 })
        })
      )
    })

    // The uploader's session adds its previews itself, the event can come
    // after.
    it('skips a preview the task previews already hold', async () => {
      const head = {
        id: 'preview-1',
        revision: 2,
        previews: [{ id: 'preview-1' }, { id: 'preview-2' }]
      }
      const comment = { id: 'comment-1', previews: [head] }
      const { socket, store } = await mountPanel({
        previews: [head],
        getterOverrides: { getTaskComment: () => () => comment }
      })

      emitPreviewAdded(socket)

      expect(store.commit).not.toHaveBeenCalledWith(
        'ADD_PREVIEW_END',
        expect.anything()
      )
      expect(store.dispatch).not.toHaveBeenCalledWith(
        'registerPreviewFileStatuses',
        expect.anything()
      )
    })
  })

  // Zou sends every comment update to every open tab, whatever the
  // production. App.vue reloads the comment of a task the event names;
  // older Zou versions leave the task out of the preview events.
  describe('comment:update', () => {
    const shownComment = { id: 'comment-1', previews: [] }
    const emitCommentUpdate = (socket, eventData) => {
      const [, onRemoteCommentUpdate] = socket.on.mock.calls.find(
        ([event]) => event === 'comment:update'
      )
      onRemoteCommentUpdate(eventData)
    }
    const reloads = store =>
      store.dispatch.mock.calls.filter(([type]) => type === 'loadComment')

    it('reloads a comment it shows when the event names no task', async () => {
      const { socket, store } = await mountPanel({ comments: [shownComment] })
      emitCommentUpdate(socket, { comment_id: shownComment.id })
      expect(reloads(store)).toEqual([
        ['loadComment', { commentId: shownComment.id }]
      ])
    })

    // An artist may not read the comments of the other productions.
    it('leaves alone the comments it does not show', async () => {
      const { socket, store } = await mountPanel({ comments: [shownComment] })
      emitCommentUpdate(socket, { comment_id: 'comment-of-another-task' })
      expect(reloads(store)).toEqual([])
    })

    it('leaves to App.vue a comment whose task the event names', async () => {
      const { socket, store } = await mountPanel({ comments: [shownComment] })
      emitCommentUpdate(socket, {
        comment_id: shownComment.id,
        task_id: TASK_ID
      })
      expect(reloads(store)).toEqual([])
    })

    it('waits for the end of the preview upload of the user', async () => {
      const { socket, store } = await mountPanel({
        comments: [shownComment],
        getterOverrides: { isSavingCommentPreview: () => true }
      })
      emitCommentUpdate(socket, { comment_id: shownComment.id })
      expect(reloads(store)).toEqual([])
    })

    it('leaves a bug in the reload to Sentry', async () => {
      const bug = new TypeError('Cannot read properties of undefined')
      const { socket, store } = await mountPanel({ comments: [shownComment] })
      store.dispatch.mockImplementation(type =>
        type === 'loadComment' ? Promise.reject(bug) : Promise.resolve()
      )

      const rejections = await recordUnhandledRejections(() =>
        emitCommentUpdate(socket, { comment_id: shownComment.id })
      )

      expect(rejections).toEqual([bug])
    })
  })

  // The panel PreviewPlayer holds for its full screen comments gets the
  // events of the panel or page around it.
  describe('comment:acknowledge', () => {
    const TEAMMATE_ID = 'person-2'

    it.each([
      ['comment:acknowledge', [], [TEAMMATE_ID]],
      ['comment:unacknowledge', [TEAMMATE_ID], []]
    ])(
      'applies a %s of a teammate once, however many panels get it',
      async (event, acknowledgements, expected) => {
        const comment = { id: 'comment-1', acknowledgements }
        const { socket, store } = await mountPanel({
          getterOverrides: {
            getTaskComment: () => () => comment,
            personMap: () => new Map([[TEAMMATE_ID, { id: TEAMMATE_ID }]])
          }
        })
        // The toggle of the ACK_COMMENT mutation.
        store.commit.mockImplementation((type, { user }) => {
          if (type === 'ACK_COMMENT') {
            comment.acknowledgements = comment.acknowledgements.includes(
              user.id
            )
              ? comment.acknowledgements.filter(id => id !== user.id)
              : [...comment.acknowledgements, user.id]
          }
        })
        const [, handler] = socket.on.mock.calls.find(
          ([name]) => name === event
        )

        handler({ comment_id: comment.id, person_id: TEAMMATE_ID })
        handler({ comment_id: comment.id, person_id: TEAMMATE_ID })

        expect(comment.acknowledgements).toEqual(expected)
      }
    )
  })

  describe('preview-file:update', () => {
    const emitPreviewFileUpdate = async (socket, eventData) => {
      const [, onRemotePreviewUpdate] = socket.on.mock.calls.find(
        ([event]) => event === 'preview-file:update'
      )
      onRemotePreviewUpdate(eventData)
      await flushPromises()
    }

    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('logs a refresh that fails', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const error = new Error('Request has been terminated')
      markRequestFailure(error)
      const comment = {
        id: 'comment-1',
        text: 'v1',
        previews: [{ id: 'preview-1', revision: 1, status: 'processing' }]
      }
      const { socket, store } = await mountPanel({ comments: [comment] })
      store.dispatch = vi.fn(type =>
        type === 'refreshPreview' ? Promise.reject(error) : Promise.resolve()
      )

      await emitPreviewFileUpdate(socket, { preview_file_id: 'preview-1' })

      expect(consoleError).toHaveBeenCalledWith(error)
    })

    it('lets a bug of the refresh through', async () => {
      const bug = new TypeError('broken')
      const comment = {
        id: 'comment-1',
        text: 'v1',
        previews: [{ id: 'preview-1', revision: 1, status: 'processing' }]
      }
      const { socket, store } = await mountPanel({ comments: [comment] })
      store.dispatch = vi.fn(type =>
        type === 'refreshPreview' ? Promise.reject(bug) : Promise.resolve()
      )

      const rejections = await recordUnhandledRejections(() =>
        emitPreviewFileUpdate(socket, { preview_file_id: 'preview-1' })
      )

      expect(rejections).toEqual([bug])
    })

    // Zou refuses the entry of a file to a vendor off the task. App.vue
    // passes the status of the event on to the player.
    it('reads no file entry the user may not read', async () => {
      const comment = {
        id: 'comment-1',
        text: 'v1',
        previews: [{ id: 'preview-1', revision: 1, status: 'processing' }]
      }
      const canReadPreviewFiles = vi.fn(() => false)
      const { socket, store } = await mountPanel({
        comments: [comment],
        getterOverrides: { canReadPreviewFiles: () => canReadPreviewFiles }
      })

      await emitPreviewFileUpdate(socket, {
        preview_file_id: 'preview-1',
        status: 'ready'
      })

      expect(canReadPreviewFiles).toHaveBeenCalledWith(TASK_ID)
      expect(store.dispatch).not.toHaveBeenCalledWith(
        'refreshPreview',
        expect.anything()
      )
    })

    it('updates a preview that is not first in the comment, a second or third bulk-upload image', async () => {
      // A comment carrying several previews of the same revision (the
      // bulk-upload case): only previews[0] used to be looked up, so a
      // later one flipping from "processing" to "ready" never refreshed.
      const previews = [
        { id: 'preview-1', revision: 1, status: 'ready' },
        { id: 'preview-2', revision: 1, status: 'processing' },
        { id: 'preview-3', revision: 1, status: 'processing' }
      ]
      const comment = { id: 'comment-1', text: 'v1', previews }
      const { socket, store } = await mountPanel({
        comments: [comment],
        previews: [previews[0]]
      })
      store.dispatch = vi.fn(type => {
        if (type === 'refreshPreview') {
          return Promise.resolve({ validation_status: 'wip', status: 'ready' })
        }
        return Promise.resolve()
      })

      await emitPreviewFileUpdate(socket, { preview_file_id: 'preview-3' })

      expect(previews[2].status).toBe('ready')
      expect(previews[2].validation_status).toBe('wip')
      // Untouched: only the preview named by the event is refreshed.
      expect(previews[0].status).toBe('ready')
      expect(previews[1].status).toBe('processing')
    })

    it('does nothing when no comment carries the named preview', async () => {
      const comment = {
        id: 'comment-1',
        text: 'v1',
        previews: [{ id: 'preview-1', revision: 1, status: 'ready' }]
      }
      const { socket, store } = await mountPanel({ comments: [comment] })
      store.dispatch = vi.fn(type => {
        if (type === 'refreshPreview') return Promise.resolve({})
        return Promise.resolve()
      })

      await emitPreviewFileUpdate(socket, {
        preview_file_id: 'unknown-preview'
      })

      expect(store.dispatch).not.toHaveBeenCalledWith(
        'refreshPreview',
        expect.anything()
      )
    })
  })

  // The panel asks the player again once the refresh is back: a text may be
  // typed by then, and reloading the canvas under it ended the typing.
  describe('preview-file:annotation-update', () => {
    const previews = [
      { id: 'preview-1', revision: 1, extension: 'mp4', previews: ['p-1'] }
    ]

    const emitAnnotationUpdate = async (
      isValidPreviewModification,
      { getterOverrides = {}, previewTaskId = TASK_ID } = {}
    ) => {
      const player = {
        isValidPreviewModification,
        loadAnnotation: vi.fn(),
        reloadAnnotations: vi.fn()
      }
      const { socket, store } = await mountPanel({
        previews,
        getterOverrides,
        stubs: {
          PreviewPlayer: {
            props: ['canComment', 'fps', 'previews', 'readOnly'],
            template: '<div />',
            data: () => ({
              currentPreview: { id: 'preview-1', task_id: previewTaskId },
              notSaved: false
            }),
            methods: { focus: () => {}, setCurrentFrame: () => {}, ...player }
          }
        }
      })
      const [, onRemoteAnnotationUpdate] = socket.on.mock.calls.find(
        ([event]) => event === 'preview-file:annotation-update'
      )
      onRemoteAnnotationUpdate({
        preview_file_id: 'preview-1',
        updated_at: '2026-11-03T10:00:00'
      })
      await flushPromises()
      return { player, store }
    }

    it('reloads the annotations another user saved', async () => {
      const { player, store } = await emitAnnotationUpdate(() => true)

      expect(store.dispatch).toHaveBeenCalledWith('refreshPreview', {
        previewId: 'preview-1',
        taskId: TASK_ID
      })
      expect(player.reloadAnnotations).toHaveBeenCalled()
      expect(player.loadAnnotation).toHaveBeenCalled()
    })

    it('keeps the canvas when the player refuses the refreshed update', async () => {
      const isValid = vi.fn().mockReturnValueOnce(true).mockReturnValue(false)
      const { player, store } = await emitAnnotationUpdate(isValid)

      expect(store.dispatch).toHaveBeenCalledWith(
        'refreshPreview',
        expect.anything()
      )
      expect(isValid).toHaveBeenCalledTimes(2)
      expect(isValid).toHaveBeenLastCalledWith(
        'preview-1',
        '2026-11-03T10:00:00'
      )
      expect(player.reloadAnnotations).not.toHaveBeenCalled()
      expect(player.loadAnnotation).not.toHaveBeenCalled()
    })

    it('reloads nothing when the user may not read the file the player shows', async () => {
      const canReadPreviewFiles = vi.fn(taskId => taskId !== 'task-2')
      const { player, store } = await emitAnnotationUpdate(() => true, {
        getterOverrides: { canReadPreviewFiles: () => canReadPreviewFiles },
        previewTaskId: 'task-2'
      })

      expect(canReadPreviewFiles).toHaveBeenCalledWith('task-2')
      expect(store.dispatch).not.toHaveBeenCalledWith(
        'refreshPreview',
        expect.anything()
      )
      expect(player.reloadAnnotations).not.toHaveBeenCalled()
    })
  })

  describe('full screen', () => {
    const previews = [
      { id: 'preview-1', revision: 1, extension: 'png', previews: ['p-1'] }
    ]

    const mountWithModals = () =>
      mountPanel({
        previews,
        stubs: {
          AddPreviewModal: {
            props: ['active'],
            template: '<div />',
            methods: { reset: () => {} }
          }
        }
      })

    const openModal = async (wrapper, event, Modal) => {
      wrapper.findComponent(PreviewPlayer).vm.$emit(event, { id: 'preview-1' })
      await flushPromises()
      return wrapper
        .findAllComponents(Modal)
        .find(modal => modal.props('active'))
    }

    afterEach(() => {
      resetFullScreen()
    })

    // The browser shows the player alone: the modals of its "+" and trash
    // buttons go into it, and come back to the panel once it ends.
    it.each([
      ['add-extra-preview', AddPreviewModal],
      ['remove-extra-preview', DeleteModal]
    ])('opens the %s modal in the player', async (event, Modal) => {
      const { wrapper } = await mountWithModals()
      const player = wrapper.findComponent(PreviewPlayer).element
      setFullScreenElement(player)

      const modal = await openModal(wrapper, event, Modal)
      expect(player.contains(modal.element)).toBe(true)

      setFullScreenElement(null)
      await flushPromises()
      expect(player.contains(modal.element)).toBe(false)
      expect(wrapper.element.contains(modal.element)).toBe(true)
    })

    // The modal plays the video picked for upload, which can go full screen
    // on its own.
    it.each([
      ['in the panel', false],
      ['in the player in full screen', true]
    ])(
      'keeps the modal %s when its video goes full screen',
      async (_, isPlayerFullScreen) => {
        const { wrapper } = await mountWithModals()
        const player = wrapper.findComponent(PreviewPlayer).element
        if (isPlayerFullScreen) setFullScreenElement(player)
        const modal = await openModal(wrapper, 'add-extra-preview', AddPreviewModal)
        const parent = modal.element.parentNode

        const video = document.createElement('video')
        setFullScreenElement(modal.element.appendChild(video))
        await flushPromises()
        expect(modal.element.parentNode).toBe(parent)
      }
    )
  })

  describe('pinned head', () => {
    let notifyResize
    let observed

    beforeEach(() => {
      observed = []
      // jsdom lays nothing out: the heights are the ones of the test.
      vi.spyOn(
        HTMLElement.prototype,
        'getBoundingClientRect'
      ).mockImplementation(function () {
        return { height: this.matches('.task-head') ? 120.6 : 300 }
      })
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback) {
            notifyResize = callback
          }
          observe(element) {
            observed.push(element)
          }
          disconnect() {
            observed = []
          }
        }
      )
    })

    afterEach(() => {
      vi.unstubAllGlobals()
      vi.restoreAllMocks()
    })

    const panelStyle = (wrapper, name) =>
      wrapper.find('.task-info').element.style.getPropertyValue(name)

    // Both hold in the content that scrolls, or they would stick to nothing.
    it('holds the title and the revisions, the player after it', async () => {
      const { wrapper } = await mountPanel()
      const head = wrapper.find('.task-content > .task-head')
      expect(head.find('.panel-header').exists()).toBe(true)
      expect(head.find('.revision-bar').exists()).toBe(true)
      expect(head.find('.preview').exists()).toBe(false)
      expect(
        wrapper.find('.task-content > .preview-column .preview').exists()
      ).toBe(true)
      expect(wrapper.find('.task-info').classes('is-head-pinned')).toBe(true)
    })

    // The pinned player starts under the head, which covers a part of a pixel
    // of it. What scrolls into view stops under the head.
    it('tells its height to the panel that scrolls', async () => {
      const { wrapper } = await mountPanel()
      notifyResize()
      await nextTick()
      expect(panelStyle(wrapper, '--task-bar-height')).toBe('120px')
      expect(panelStyle(wrapper, '--task-head-height')).toBe('120px')
    })

    it('counts the player pinned under it in its height', async () => {
      const { wrapper } = await mountPanel({
        comments: [
          {
            id: 'comment-1',
            previews: [{ id: 'preview-1', revision: 1, extension: 'png' }],
            replies: [],
            task_status: {}
          }
        ],
        previews: [{ id: 'preview-1', revision: 1, extension: 'png' }]
      })
      const panel = wrapper.find('.task-info')
      panel.element.scrollTop = 10
      await panel.trigger('scroll')
      await wrapper.find('.pin-preview').trigger('click')
      notifyResize()
      await nextTick()
      expect(panelStyle(wrapper, '--task-head-height')).toBe('420px')
    })

    // Beside a playlist, the player is not in the panel.
    it('scrolls with the comments without a player', async () => {
      const { wrapper } = await mountPanel({ props: { isPreview: false } })
      expect(wrapper.find('.task-info').classes('is-head-pinned')).toBe(false)
      expect(wrapper.find('.revision-bar').exists()).toBe(false)
    })

    it('is measured again for a task picked after the panel opened', async () => {
      const { wrapper } = await mountPanel({
        task: null,
        getterOverrides: { taskMap: () => new Map() }
      })
      expect(observed).toEqual([])
      await wrapper.setProps({ task: buildTask() })
      await flushPromises()
      expect(observed).toEqual([
        wrapper.find('.task-head').element,
        wrapper.find('.preview-column').element
      ])
    })
  })

  describe('player requests', () => {
    const previews = [
      { id: 'preview-1', revision: 1, extension: 'mp4', previews: ['p-1'] }
    ]
    // The shallow stub carries none of the player members the panel reads.
    const PlayerStub = {
      props: ['fps', 'previews', 'readOnly'],
      template: '<div />',
      data: () => ({
        currentPreview: { id: 'preview-1', task_id: TASK_ID },
        notSaved: false
      }),
      methods: {
        focus: () => {},
        setCurrentFrame: () => {},
        isValidPreviewModification: () => true
      }
    }
    const error = new Error('Request has been terminated')
    markRequestFailure(error)

    afterEach(() => {
      vi.restoreAllMocks()
    })

    // The stub declares the events of the real player: a listener under
    // another name stays in its attributes.
    it('listens only to the events the player emits', async () => {
      const { wrapper } = await mountPanel({
        previews,
        stubs: { PreviewPlayer: { ...PlayerStub, emits: PreviewPlayer.emits } }
      })
      const player = wrapper.findComponent(PreviewPlayer)
      expect(player.exists()).toBe(true)
      expect(
        Object.keys(player.vm.$attrs).filter(key => /^on[A-Z]/.test(key))
      ).toEqual([])
    })

    // The player takes a while over the snapshots, and the panel can close
    // meanwhile: its comment box is gone when they come back.
    it('drops the snapshots that come back once the panel is closed', async () => {
      let returnSnapshots = null
      const { wrapper } = await mountPanel({
        previews,
        // A manager comments on every task the panel shows.
        getterOverrides: {
          currentUserRoleForProduction: () => () => 'manager'
        },
        stubs: {
          AddComment: {
            template: '<div />',
            methods: {
              hideAnnotationLoading: () => {},
              setAnnotationSnapshots: () => {},
              showAnnotationLoading: () => {}
            }
          },
          PreviewPlayer: {
            ...PlayerStub,
            methods: {
              ...PlayerStub.methods,
              extractAnnotationSnapshots: () =>
                new Promise(resolve => {
                  returnSnapshots = resolve
                })
            }
          }
        }
      })
      const errorHandler = vi.fn()
      wrapper.vm.$.appContext.config.errorHandler = errorHandler

      wrapper
        .findComponent(AddComment)
        .vm.$emit('annotation-snapshots-requested')
      wrapper.unmount()
      returnSnapshots([])
      await flushPromises()

      expect(errorHandler).not.toHaveBeenCalled()
    })

    // Closing the attachment dialog aborts its signal: the player stops.
    it('lets the attachment dialog stop the snapshots', async () => {
      const { signal } = new AbortController()
      const extractAnnotationSnapshots = vi.fn(() => Promise.resolve([]))
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: {
          currentUserRoleForProduction: () => () => 'manager'
        },
        stubs: {
          AddComment: {
            template: '<div />',
            methods: {
              hideAnnotationLoading: () => {},
              setAnnotationSnapshots: () => {},
              showAnnotationLoading: () => signal
            }
          },
          PreviewPlayer: {
            ...PlayerStub,
            methods: { ...PlayerStub.methods, extractAnnotationSnapshots }
          }
        }
      })

      wrapper
        .findComponent(AddComment)
        .vm.$emit('annotation-snapshots-with-label-requested')
      await flushPromises()

      expect(extractAnnotationSnapshots).toHaveBeenCalledWith({
        withLabel: true,
        signal
      })
    })

    // The snapshot buttons spin while the player takes the snapshots.
    it('stops the snapshot loading when the snapshots fail', async () => {
      const failure = new Error('drawImage failed')
      const hideAnnotationLoading = vi.fn()
      const setAnnotationSnapshots = vi.fn()
      const { wrapper } = await mountPanel({
        previews,
        getterOverrides: {
          currentUserRoleForProduction: () => () => 'manager'
        },
        stubs: {
          AddComment: {
            template: '<div />',
            methods: {
              hideAnnotationLoading,
              setAnnotationSnapshots,
              showAnnotationLoading: () => {}
            }
          },
          PreviewPlayer: {
            ...PlayerStub,
            methods: {
              ...PlayerStub.methods,
              extractAnnotationSnapshots: () => Promise.reject(failure)
            }
          }
        }
      })
      const errorHandler = vi.fn()
      wrapper.vm.$.appContext.config.errorHandler = errorHandler

      wrapper
        .findComponent(AddComment)
        .vm.$emit('annotation-snapshots-requested')
      await flushPromises()

      expect(hideAnnotationLoading).toHaveBeenCalledTimes(1)
      expect(setAnnotationSnapshots).not.toHaveBeenCalled()
      // Still reported, as a Vue error
      expect(errorHandler.mock.calls[0][0]).toBe(failure)
    })

    it('logs an annotation refresh that fails', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { socket, store } = await mountPanel({
        previews,
        stubs: { PreviewPlayer: PlayerStub }
      })
      store.dispatch = vi.fn(type =>
        type === 'refreshPreview' ? Promise.reject(error) : Promise.resolve()
      )
      const [, onRemoteAnnotationUpdate] = socket.on.mock.calls.find(
        ([event]) => event === 'preview-file:annotation-update'
      )

      onRemoteAnnotationUpdate({
        preview_file_id: 'preview-1',
        updated_at: '2026-10-01T10:00:00'
      })
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith('refreshPreview', {
        previewId: 'preview-1',
        taskId: TASK_ID
      })
      expect(consoleError).toHaveBeenCalledWith(error)
    })

    it('lets a bug of the annotation refresh through', async () => {
      const bug = new TypeError('broken')
      const { socket, store } = await mountPanel({
        previews,
        stubs: { PreviewPlayer: PlayerStub }
      })
      store.dispatch = vi.fn(type =>
        type === 'refreshPreview' ? Promise.reject(bug) : Promise.resolve()
      )
      const [, onRemoteAnnotationUpdate] = socket.on.mock.calls.find(
        ([event]) => event === 'preview-file:annotation-update'
      )

      const rejections = await recordUnhandledRejections(async () => {
        onRemoteAnnotationUpdate({
          preview_file_id: 'preview-1',
          updated_at: '2026-10-01T10:00:00'
        })
        await flushPromises()
      })

      expect(rejections).toEqual([bug])
    })

    it('logs a thumbnail that fails to save', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper, store } = await mountPanel({
        previews,
        props: { withActions: true },
        getterOverrides: { nbSelectedTasks: () => 1 },
        stubs: { PreviewPlayer: PlayerStub }
      })
      store.dispatch = vi.fn(type =>
        type === 'setPreview' ? Promise.reject(error) : Promise.resolve()
      )
      const actionPanel = wrapper.findComponent(ActionPanel)

      actionPanel.vm.$emit('set-frame-thumbnail', false)
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith(
        'setPreview',
        expect.objectContaining({ previewId: 'preview-1' })
      )
      expect(consoleError).toHaveBeenCalledWith(error)
      expect(actionPanel.props('isSetFrameThumbnailLoading')).toBe(false)
    })
  })

  // The revisions of a task change under the panel: the real mutations hold
  // them here, since the order of their events decides what is left.
  describe('revision shown', () => {
    const { mutations } = tasksStore

    const buildComment = (revision, previews) => ({
      id: `comment-${revision}`,
      person: { id: USER_ID, first_name: 'Ann', last_name: 'Lee' },
      person_id: USER_ID,
      previews: previews ?? [
        {
          id: `preview-${revision}`,
          revision,
          extension: 'png',
          task_id: TASK_ID
        }
      ],
      task_status: {}
    })

    const mountOnRevisions = async (revisions, stubs = {}) => {
      const state = {
        taskComments: {},
        taskEntityPreviews: {},
        taskMap: new Map(),
        taskPreviews: {}
      }
      mutations.LOAD_TASK_COMMENTS_END(state, {
        taskId: TASK_ID,
        comments: revisions.map(revision => buildComment(revision))
      })
      const { wrapper, socket, store } = await mountPanel({
        stubs,
        getterOverrides: {
          getTaskComment: () => (taskId, commentId) =>
            state.taskComments[taskId]?.find(({ id }) => id === commentId),
          getTaskComments: () => id => state.taskComments[id] ?? [],
          getTaskPreviews: () => id => state.taskPreviews[id] ?? []
        }
      })
      store.commit.mockImplementation((type, payload) => {
        if (['ADD_PREVIEW_END', 'REMOVE_TASK_COMMENT'].includes(type)) {
          mutations[type](state, payload)
        }
      })
      const emitEvent = (event, data) => {
        const [, handler] = socket.on.mock.calls.find(
          ([name]) => name === event
        )
        handler(data)
        return flushPromises()
      }
      return { state, store, wrapper, emitEvent }
    }

    const shownFiles = wrapper =>
      wrapper
        .findComponent(PreviewPlayer)
        .props('previews')
        .map(({ id }) => id)

    const revisionTabs = wrapper => wrapper.findComponent(RevisionTabs)

    const options = wrapper =>
      revisionTabs(wrapper)
        .props('options')
        .map(({ value }) => value)

    const pick = async (wrapper, previewId) => {
      revisionTabs(wrapper).vm.$emit('update:model-value', previewId)
      await flushPromises()
    }

    const deleteElsewhere = ({ emitEvent }, revision) =>
      emitEvent('comment:delete', {
        comment_id: `comment-${revision}`,
        task_id: TASK_ID
      })

    // A comment and its first file, as the events bring them.
    const publish = ({ state, emitEvent }, revision) => {
      mutations.NEW_TASK_COMMENT_END(state, {
        comment: buildComment(revision, []),
        taskId: TASK_ID
      })
      return emitEvent('preview-file:add-file', {
        task_id: TASK_ID,
        comment_id: `comment-${revision}`,
        preview_file_id: `preview-${revision}`,
        revision,
        extension: 'png',
        status: 'ready'
      })
    }

    const scrollTo = (wrapper, top) => {
      const panel = wrapper.find('.task-info')
      panel.element.scrollTop = top
      return panel.trigger('scroll')
    }

    // The player follows the comments read: jsdom has no hit test.
    describe('revision of the comments in sight', () => {
      const scrollOnto = (wrapper, revision, top = 10) => {
        document.elementFromPoint = vi.fn(
          () => wrapper.find(`[data-revision="${revision}"]`).element
        )
        return scrollTo(wrapper, top)
      }

      afterEach(() => {
        delete document.elementFromPoint
      })

      it('shows the revision of the comment that passes under the head', async () => {
        const { wrapper } = await mountOnRevisions([2, 1])
        await scrollOnto(wrapper, 1)
        // 4px under the head: no height in jsdom.
        expect(document.elementFromPoint).toHaveBeenCalledWith(0, 4)
        expect(shownFiles(wrapper)).toEqual(['preview-1'])
        expect(revisionTabs(wrapper).props('modelValue')).toBe('preview-1')
        expect(wrapper.find('.preview-column').classes('is-pinned')).toBe(false)
        await scrollOnto(wrapper, 2, 5)
        expect(shownFiles(wrapper)).toEqual(['preview-2'])
      })

      it('keeps a revision picked until the next one passes', async () => {
        const { wrapper } = await mountOnRevisions([3, 2, 1])
        await pick(wrapper, 'preview-1')
        await scrollOnto(wrapper, 3)
        expect(shownFiles(wrapper)).toEqual(['preview-1'])
        await scrollOnto(wrapper, 2, 20)
        await pick(wrapper, 'preview-3')
        await scrollOnto(wrapper, 2, 30)
        expect(shownFiles(wrapper)).toEqual(['preview-3'])
        await scrollOnto(wrapper, 1, 40)
        expect(shownFiles(wrapper)).toEqual(['preview-1'])
      })

      it('keeps its revision between two comments', async () => {
        const { wrapper } = await mountOnRevisions([2, 1])
        await scrollOnto(wrapper, 1)
        document.elementFromPoint = () => wrapper.find('.task-info').element
        await scrollTo(wrapper, 20)
        expect(shownFiles(wrapper)).toEqual(['preview-1'])
      })

      // They go first, whatever their revision.
      it('leaves the pinned comments out', async () => {
        const { wrapper, state } = await mountOnRevisions([2, 1])
        state.taskComments[TASK_ID][1].pinned = true
        await wrapper.setProps({ task: buildTask({ id: TASK_ID }) })
        await flushPromises()
        expect(wrapper.find('[data-revision="1"]').exists()).toBe(false)
        expect(wrapper.find('[data-revision="2"]').exists()).toBe(true)
      })
    })

    // The player scrolls away under the pinned head: its button pins it too.
    describe('pinned player', () => {
      const pinButton = wrapper => wrapper.find('.pin-preview')

      const isPlayerPinned = wrapper =>
        wrapper.find('.preview-column').classes('is-pinned')

      const mountScrolled = async () => {
        const mounted = await mountOnRevisions([2, 1])
        await scrollTo(mounted.wrapper, 10)
        return mounted
      }

      it('offers nothing at the top of the comments', async () => {
        const { wrapper } = await mountOnRevisions([2, 1])
        expect(pinButton(wrapper).exists()).toBe(false)
        expect(isPlayerPinned(wrapper)).toBe(false)
      })

      it('lets the player scroll away with the comments', async () => {
        const { wrapper } = await mountScrolled()
        expect(isPlayerPinned(wrapper)).toBe(false)
        expect(pinButton(wrapper).attributes('aria-expanded')).toBe('false')
      })

      it('pins the player on a click, and lets it go on the next', async () => {
        const { wrapper } = await mountScrolled()
        await pinButton(wrapper).trigger('click')
        expect(isPlayerPinned(wrapper)).toBe(true)
        expect(pinButton(wrapper).attributes('aria-expanded')).toBe('true')
        await scrollTo(wrapper, 200)
        expect(isPlayerPinned(wrapper)).toBe(true)
        await pinButton(wrapper).trigger('click')
        expect(isPlayerPinned(wrapper)).toBe(false)
      })

      it('lets the player go back at the top', async () => {
        const { wrapper } = await mountScrolled()
        await pinButton(wrapper).trigger('click')
        await scrollTo(wrapper, 0)
        expect(isPlayerPinned(wrapper)).toBe(false)
        expect(pinButton(wrapper).exists()).toBe(false)
      })

      it('pins the player for a revision picked under it', async () => {
        const { wrapper } = await mountScrolled()
        await pick(wrapper, 'preview-1')
        expect(isPlayerPinned(wrapper)).toBe(true)
      })

      it('lets the player go for the revision it shows, picked again', async () => {
        const { wrapper } = await mountScrolled()
        await pick(wrapper, 'preview-1')
        await pick(wrapper, 'preview-1')
        expect(isPlayerPinned(wrapper)).toBe(false)
        await pick(wrapper, 'preview-1')
        expect(isPlayerPinned(wrapper)).toBe(true)
      })

      // The player stub has no seek method: the fake clock drops the seek.
      const clickInComment = (wrapper, payload) => {
        vi.useFakeTimers()
        wrapper.findComponent(Comment).vm.$emit('time-code-clicked', payload)
        vi.useRealTimers()
        return flushPromises()
      }

      it('lets the player go for the revision of a comment, clicked again', async () => {
        const { wrapper } = await mountScrolled()
        const revision = { versionRevision: 1, frame: 0, isRevision: true }
        await clickInComment(wrapper, revision)
        expect(isPlayerPinned(wrapper)).toBe(true)
        await clickInComment(wrapper, revision)
        expect(isPlayerPinned(wrapper)).toBe(false)
      })

      it('keeps the player for a time code of the revision it shows', async () => {
        const { wrapper } = await mountScrolled()
        await clickInComment(wrapper, { versionRevision: '1', frame: 10 })
        await clickInComment(wrapper, { versionRevision: '1', frame: 20 })
        expect(isPlayerPinned(wrapper)).toBe(true)
      })

      it('pins nothing for a revision picked at the top', async () => {
        const { wrapper } = await mountOnRevisions([2, 1])
        await pick(wrapper, 'preview-1')
        expect(isPlayerPinned(wrapper)).toBe(false)
      })

      it('lets the player go for another task', async () => {
        const { wrapper } = await mountScrolled()
        await pinButton(wrapper).trigger('click')
        await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
        await flushPromises()
        expect(isPlayerPinned(wrapper)).toBe(false)
      })
    })

    it('shows the first revision of the list', async () => {
      const { wrapper } = await mountOnRevisions([2, 1])

      expect(shownFiles(wrapper)).toEqual(['preview-2'])
      expect(revisionTabs(wrapper).props('modelValue')).toBe('preview-2')
    })

    // The options go by number, the list by date of publication.
    it('names the revision it shows when a lower number came last', async () => {
      const { wrapper } = await mountOnRevisions([3, 5])

      expect(shownFiles(wrapper)).toEqual(['preview-3'])
      expect(revisionTabs(wrapper).props('modelValue')).toBe('preview-3')
    })

    it('stays on an older revision when the latest goes', async () => {
      const panel = await mountOnRevisions([2, 1])
      await pick(panel.wrapper, 'preview-1')

      await deleteElsewhere(panel, 2)

      expect(options(panel.wrapper)).toEqual(['preview-1'])
      expect(shownFiles(panel.wrapper)).toEqual(['preview-1'])
      expect(revisionTabs(panel.wrapper).props('modelValue')).toBe('preview-1')
    })

    it('stays on a middle revision when the latest goes', async () => {
      const panel = await mountOnRevisions([3, 2, 1])
      await pick(panel.wrapper, 'preview-2')

      await deleteElsewhere(panel, 3)

      expect(options(panel.wrapper)).toEqual(['preview-2', 'preview-1'])
      expect(shownFiles(panel.wrapper)).toEqual(['preview-2'])
    })

    it('moves to the first revision when the one it shows goes', async () => {
      const panel = await mountOnRevisions([3, 2, 1])
      await pick(panel.wrapper, 'preview-1')

      await deleteElsewhere(panel, 1)

      expect(options(panel.wrapper)).toEqual(['preview-3', 'preview-2'])
      expect(shownFiles(panel.wrapper)).toEqual(['preview-3'])
      expect(revisionTabs(panel.wrapper).props('modelValue')).toBe('preview-3')
    })

    it('moves to the next revision when the latest it shows goes', async () => {
      const panel = await mountOnRevisions([2, 1])

      await deleteElsewhere(panel, 2)

      expect(options(panel.wrapper)).toEqual(['preview-1'])
      expect(shownFiles(panel.wrapper)).toEqual(['preview-1'])
    })

    // The comparison of the player lists the revisions of the other tasks of
    // the entity too.
    it('refreshes the revisions compared once a comment goes on another task', async () => {
      const panel = await mountOnRevisions([2, 1])

      await panel.emitEvent('comment:delete', {
        comment_id: 'comment-elsewhere',
        task_id: 'task-2'
      })

      expect(panel.store.dispatch).toHaveBeenCalledWith(
        'refreshTaskEntityPreviewFiles',
        { entityId: ENTITY_ID, taskId: 'task-2' }
      )
    })

    it('refreshes nothing for a comment of its own task', async () => {
      const panel = await mountOnRevisions([2, 1])

      await deleteElsewhere(panel, 2)
      await panel.emitEvent('comment:delete', {
        comment_id: 'comment-unknown',
        task_id: TASK_ID
      })

      expect(dispatchedTypes(panel.store)).not.toContain(
        'refreshTaskEntityPreviewFiles'
      )
    })

    it('shows no player once the only revision goes', async () => {
      const panel = await mountOnRevisions([1])

      await deleteElsewhere(panel, 1)

      expect(panel.wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
    })

    // Zou sends the event before it answers the request: the local stack gave
    // that order on every run, nothing says a production server does.
    describe.each([
      ['the event comes first', true],
      ['the answer comes first', false]
    ])('deleted from the panel, %s', (_, isEventFirst) => {
      const deleteFromPanel = async (panel, revision) => {
        const { state, store, wrapper, emitEvent } = panel
        store.dispatch.mockImplementation(async (type, { commentId }) => {
          if (type !== 'deleteTaskComment') return
          if (isEventFirst) await deleteElsewhere(panel, revision)
          mutations.DELETE_COMMENT_END(state, {
            taskId: TASK_ID,
            commentId,
            taskStatusMap: new Map(),
            todoStatus: {}
          })
          if (!isEventFirst) {
            await nextTick()
            emitEvent('comment:delete', {
              comment_id: commentId,
              task_id: TASK_ID
            })
          }
        })
        wrapper
          .findAllComponents(Comment)
          .find(comment => comment.props('comment').id === `comment-${revision}`)
          .vm.$emit('delete-comment', { id: `comment-${revision}` })
        await flushPromises()
        wrapper
          .findAllComponents(DeleteModal)
          .find(modal => modal.props('active'))
          .vm.$emit('confirm')
        await flushPromises()
      }

      it('stays on an older revision', async () => {
        const panel = await mountOnRevisions([2, 1])
        await pick(panel.wrapper, 'preview-1')

        await deleteFromPanel(panel, 2)

        expect(options(panel.wrapper)).toEqual(['preview-1'])
        expect(shownFiles(panel.wrapper)).toEqual(['preview-1'])
      })

      it('moves to the next revision from the one that goes', async () => {
        const panel = await mountOnRevisions([2, 1])

        await deleteFromPanel(panel, 2)

        expect(options(panel.wrapper)).toEqual(['preview-1'])
        expect(shownFiles(panel.wrapper)).toEqual(['preview-1'])
      })
    })

    it('stays on a picked revision when a new one is published', async () => {
      const panel = await mountOnRevisions([3, 2, 1])
      await pick(panel.wrapper, 'preview-1')

      await publish(panel, 4)

      expect(shownFiles(panel.wrapper)).toEqual(['preview-1'])
    })

    it('shows a new revision from the latest one', async () => {
      const panel = await mountOnRevisions([2, 1])

      await publish(panel, 3)

      expect(shownFiles(panel.wrapper)).toEqual(['preview-3'])
      expect(revisionTabs(panel.wrapper).props('modelValue')).toBe('preview-3')
    })

    it('shows a new revision once the latest is picked back', async () => {
      const panel = await mountOnRevisions([2, 1])
      await pick(panel.wrapper, 'preview-1')
      await pick(panel.wrapper, 'preview-2')

      await publish(panel, 3)

      expect(shownFiles(panel.wrapper)).toEqual(['preview-3'])
    })

    // The player asks for a revision by its first file.
    it('follows the revision the player asks for', async () => {
      const panel = await mountOnRevisions([2, 1])

      panel.wrapper
        .findComponent(PreviewPlayer)
        .vm.$emit('change-current-preview', { id: 'preview-1' })
      await flushPromises()

      expect(shownFiles(panel.wrapper)).toEqual(['preview-1'])
    })

    // The list may change behind a modal of the player.
    describe('with a modal of the player open', () => {
      const previewForm = () => {
        const form = new FormData()
        form.append('file', new File(['frame'], 'sh010-alt.png'))
        return form
      }

      const confirmExtraFile = async wrapper => {
        wrapper
          .findComponent({ ref: 'add-extra-preview-modal' })
          .vm.$emit('confirm', [previewForm()])
        await flushPromises()
      }

      // The panel shows the last file of the revision once the upload ends.
      const playerStub = {
        props: ['previews'],
        template: '<div />',
        methods: { displayLast: () => {}, focus: () => {} }
      }

      it('adds a file to the revision it opened on, once a new one is published', async () => {
        const panel = await mountOnRevisions([2, 1], {
          PreviewPlayer: playerStub
        })
        panel.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

        await publish(panel, 3)
        await confirmExtraFile(panel.wrapper)

        expect(panel.store.dispatch).toHaveBeenCalledWith(
          'addCommentExtraPreview',
          expect.objectContaining({
            commentId: 'comment-2',
            previewId: 'preview-2'
          })
        )
      })

      it('adds a file to no other revision once its own goes', async () => {
        const panel = await mountOnRevisions([2, 1], {
          PreviewPlayer: playerStub
        })
        panel.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

        await deleteElsewhere(panel, 2)
        await confirmExtraFile(panel.wrapper)

        expect(panel.store.dispatch).toHaveBeenCalledWith(
          'addCommentExtraPreview',
          expect.objectContaining({
            commentId: undefined,
            previewId: 'preview-2'
          })
        )
      })

      // Alt and the arrows walk the list behind a modal.
      it('adds a file to the revision it opened on once the task changes', async () => {
        const panel = await mountOnRevisions([2, 1], {
          PreviewPlayer: playerStub
        })
        mutations.LOAD_TASK_COMMENTS_END(panel.state, {
          taskId: 'task-2',
          comments: [buildComment(5)]
        })
        panel.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

        await panel.wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
        await flushPromises()
        await confirmExtraFile(panel.wrapper)

        expect(panel.store.dispatch).toHaveBeenCalledWith(
          'addCommentExtraPreview',
          expect.objectContaining({
            taskId: TASK_ID,
            commentId: 'comment-2',
            previewId: 'preview-2'
          })
        )
        // A file of the previous task leaves the panel as it is.
        expect(shownFiles(panel.wrapper)).toEqual(['preview-5'])
      })

      it('tells a trash Zou refuses once the only revision went', async () => {
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const panel = await mountOnRevisions([1])
        panel.wrapper
          .findComponent(PreviewPlayer)
          .vm.$emit('remove-extra-preview', { id: 'preview-1' })
        await flushPromises()
        const refusal = new Error('Not Found')
        panel.store.dispatch.mockImplementation(type =>
          type === 'deleteTaskPreview'
            ? Promise.reject(refusal)
            : Promise.resolve()
        )
        await deleteElsewhere(panel, 1)

        const modal = panel.wrapper
          .findAllComponents(DeleteModal)
          .find(deleteModal => deleteModal.props('active'))
        modal.vm.$emit('confirm')
        await flushPromises()

        expect(consoleError).toHaveBeenCalledWith(refusal)
        expect(modal.props('isLoading')).toBe(false)
        expect(modal.props('isError')).toBe(true)
        consoleError.mockRestore()
      })

      // The panel shows the revisions of the previous task until the comments
      // of the next one load: the "+" sent the next task with a comment of the
      // previous one, and the trash a comment it could not find.
      describe('on a revision of the previous task', () => {
        const nextTask = buildTask({ id: 'task-2' })

        // The trash shows the first file of the revision before it removes one.
        const trashPlayerStub = {
          ...playerStub,
          methods: { ...playerStub.methods, displayFirst: () => {} }
        }

        // The panel moves on to the next task, whose comments load until the
        // returned function runs.
        const moveOn = async ({ state, store, wrapper }) => {
          let endLoad
          store.dispatch.mockImplementation(type =>
            type === 'loadTaskComments'
              ? new Promise(resolve => {
                  endLoad = resolve
                })
              : Promise.resolve()
          )
          await wrapper.setProps({ task: nextTask })
          await flushPromises()
          return async () => {
            mutations.LOAD_TASK_COMMENTS_END(state, {
              taskId: nextTask.id,
              comments: [
                buildComment(5, [
                  {
                    id: 'preview-5',
                    revision: 5,
                    extension: 'png',
                    task_id: nextTask.id
                  }
                ])
              ]
            })
            endLoad()
            await flushPromises()
          }
        }

        it.each([
          ['opened before the move', true, false],
          ['opened before the move, confirmed once the next task loads', true, true],
          ['opened on it', false, false],
          ['opened on it, confirmed once the next task loads', false, true]
        ])(
          'adds a file to it from a modal %s',
          async (_, isOpenedBeforeMove, isConfirmedOnceLoaded) => {
            const panel = await mountOnRevisions([2, 1], {
              PreviewPlayer: playerStub
            })
            const openModal = () =>
              panel.wrapper
                .findComponent(PreviewPlayer)
                .vm.$emit('add-extra-preview')
            if (isOpenedBeforeMove) openModal()

            const endLoad = await moveOn(panel)
            expect(shownFiles(panel.wrapper)).toEqual(['preview-2'])
            if (!isOpenedBeforeMove) openModal()
            if (isConfirmedOnceLoaded) {
              await endLoad()
              expect(shownFiles(panel.wrapper)).toEqual(['preview-5'])
            }
            await confirmExtraFile(panel.wrapper)

            expect(panel.store.dispatch).toHaveBeenCalledWith(
              'addCommentExtraPreview',
              expect.objectContaining({
                taskId: TASK_ID,
                commentId: 'comment-2',
                previewId: 'preview-2'
              })
            )
            // A file of the previous task leaves the panel as it is.
            expect(shownFiles(panel.wrapper)).toEqual(
              isConfirmedOnceLoaded ? ['preview-5'] : ['preview-2']
            )
          }
        )

        // The panel shows the latest revision of the previous task meanwhile.
        it('adds a file to the older revision it opened on', async () => {
          const panel = await mountOnRevisions([2, 1], {
            PreviewPlayer: playerStub
          })
          await pick(panel.wrapper, 'preview-1')
          panel.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

          await moveOn(panel)
          expect(shownFiles(panel.wrapper)).toEqual(['preview-2'])
          await confirmExtraFile(panel.wrapper)

          expect(panel.store.dispatch).toHaveBeenCalledWith(
            'addCommentExtraPreview',
            expect.objectContaining({
              taskId: TASK_ID,
              commentId: 'comment-1',
              previewId: 'preview-1'
            })
          )
        })

        it.each([
          ['while it shows', false],
          ['once the next task loads', true]
        ])(
          'removes a file of it confirmed %s',
          async (_, isConfirmedOnceLoaded) => {
            const panel = await mountOnRevisions([2, 1], {
              PreviewPlayer: trashPlayerStub
            })
            const endLoad = await moveOn(panel)
            panel.wrapper
              .findComponent(PreviewPlayer)
              .vm.$emit('remove-extra-preview', { id: 'preview-2' })
            await flushPromises()
            if (isConfirmedOnceLoaded) await endLoad()

            panel.wrapper
              .findAllComponents(DeleteModal)
              .find(modal => modal.props('active'))
              .vm.$emit('confirm')
            await flushPromises()

            expect(panel.store.dispatch).toHaveBeenCalledWith(
              'deleteTaskPreview',
              { taskId: TASK_ID, commentId: 'comment-2', previewId: 'preview-2' }
            )
          }
        )
      })
    })

    it('goes back to the latest revision after another task', async () => {
      const { wrapper } = await mountOnRevisions([2, 1])
      await pick(wrapper, 'preview-1')

      await wrapper.setProps({ task: buildTask({ id: 'task-2' }) })
      await flushPromises()
      await wrapper.setProps({ task: buildTask() })
      await flushPromises()

      expect(shownFiles(wrapper)).toEqual(['preview-2'])
    })
  })
})
