import { useHead } from '@unhead/vue'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { nextTick, reactive, ref, shallowRef } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// jsdom has no layout engine, and the page scrolls its column on mount.
window.scrollTo = vi.fn()

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

// Pre-load the real store to avoid a circular-import race from child components.
import '@/lib/auth'

import Task from '@/components/pages/Task.vue'
import AddPreviewModal from '@/components/modals/AddPreviewModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditCommentModal from '@/components/modals/EditCommentModal.vue'
import AddComment from '@/components/widgets/AddComment.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import Comment from '@/components/widgets/Comment.vue'
import PreviewPlayer from '@/components/players/players/PreviewPlayer.vue'
import LinesLoadingSkeleton from '@/components/widgets/LinesLoadingSkeleton.vue'
import RevisionTabs from '@/components/widgets/RevisionTabs.vue'
import RouteSectionTabs from '@/components/widgets/RouteSectionTabs.vue'
import SidePanelClose from '@/components/widgets/SidePanelClose.vue'
import SubscribeButton from '@/components/widgets/SubscribeButton.vue'
import drafts from '@/lib/drafts'
import { markRequestFailure } from '@/lib/errors'
import { DEFAULT_FPS } from '@/lib/video'
import episodesStore from '@/store/modules/episodes'
import sequencesStore from '@/store/modules/sequences'
import shotsStore from '@/store/modules/shots'
import tasksStore from '@/store/modules/tasks'

import { resetFullScreen, setFullScreenElement } from '../fixtures/full-screen'
import { recordUnhandledRejections } from '../fixtures/unhandled-rejections'

// The ten events the page used to declare through the `socket` component
// option, which `<script setup>` cannot express.
const SOCKET_EVENTS = [
  'preview-file:add-file',
  'preview-file:update',
  'preview-file:annotation-update',
  'comment:acknowledge',
  'comment:unacknowledge',
  'comment:new',
  'comment:update',
  'comment:reply',
  'comment:delete',
  'comment:delete-reply'
]

const TASK_ID = 'task-1'
const TASK_ROUTE_PARAMS = {
  production_id: 'production-1',
  type: 'shots',
  task_id: TASK_ID
}
const taskType = {
  id: 'task-type-1',
  name: 'Animation',
  for_entity: 'Shot',
  department_id: null
}

const buildTask = (overrides = {}) => ({
  id: TASK_ID,
  entity_id: 'entity-1',
  entity_type_name: 'Shot',
  entity_name: 'SH01',
  task_type_id: taskType.id,
  project_id: 'production-1',
  assignees: [],
  entity: { id: 'entity-1' },
  data: {},
  ...overrides
})

const mountPage = async ({
  task = buildTask(),
  getterOverrides = {},
  comments = [],
  previews = [],
  // Leave the task load hanging: the page then mounts with no task at all.
  pendingTaskLoad = false,
  // The revision the URL names when the page opens.
  previewId = null,
  // The episode the URL names when the page opens, on a TV show.
  episodeId = null,
  // Answers of store actions, by name, in place of the defaults below.
  actions = {},
  stubs = {}
} = {}) => {
  const dispatched = []
  const socket = { on: vi.fn(), off: vi.fn() }

  const router = createRouter({
    history: createMemoryHistory(),
    // Same param shape as the real routes: the page builds its own targets
    // through getTaskPath, and params the route does not declare get dropped.
    routes: [
      { path: '/', name: 'open-productions', component: { template: '<div />' } },
      {
        path: '/productions/:production_id/:type/tasks/:task_id',
        name: 'task',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/:type/tasks/:task_id/previews/:preview_id',
        name: 'task-preview',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/episodes/:episode_id/:type/tasks/:task_id',
        name: 'episode-task',
        component: { template: '<div />' }
      },
      {
        path: '/productions/:production_id/episodes/:episode_id/:type/tasks/:task_id/previews/:preview_id',
        name: 'episode-task-preview',
        component: { template: '<div />' }
      }
    ]
  })
  const params = episodeId
    ? { ...TASK_ROUTE_PARAMS, episode_id: episodeId }
    : TASK_ROUTE_PARAMS
  const name = episodeId ? 'episode-task' : 'task'
  await router.push(
    previewId
      ? { name: `${name}-preview`, params: { ...params, preview_id: previewId } }
      : { name, params }
  )
  await router.isReady()

  const store = createStore({
    getters: {
      assetMap: () => new Map(),
      canReadPreviewFiles: () => () => true,
      currentEpisode: () => null,
      currentProduction: () => ({
        id: 'production-1',
        team: [],
        task_types: [taskType.id],
        fps: 25
      }),
      dateFormat: () => 'dd/MM/yyyy',
      editMap: () => new Map(),
      episodeMap: () => new Map(),
      getTaskComment: () => () => null,
      getTaskComments: () => () => comments,
      getTaskEntityPreviews: () => () => ({}),
      getTaskPreviews: () => () => previews,
      getTaskStatus: () => () => undefined,
      isCurrentUserArtist: () => false,
      isCurrentUserClient: () => false,
      isCurrentUserProductionManager: () => false,
      isCurrentUserProductionSupervisor: () => false,
      isCurrentUserVendor: () => false,
      isTaskStatusAllowedForCurrentUser: () => () => true,
      isTVShow: () => false,
      organisation: () => ({ format_duration_in_hours: false }),
      personMap: () => new Map(),
      productionMap: () => new Map([['production-1', { fps: 30 }]]),
      sequenceMap: () => new Map(),
      shotMap: () => new Map(),
      taskMap: () =>
        new Map(task && !pendingTaskLoad ? [[task.id, task]] : []),
      taskMetadataDescriptors: () => [],
      taskStatusForCurrentUser: () => null,
      taskTypeMap: () => new Map([[taskType.id, taskType]]),
      teamRolesForProduction: () => () => ({}),
      user: () => ({ id: 'user-1', departments: [] }),
      ...getterOverrides
    }
  })
  // Record every dispatch while letting the unregistered ones resolve.
  store.dispatch = vi.fn((type, payload) => {
    dispatched.push(type)
    if (actions[type]) return actions[type](payload)
    if (type === 'loadTask') {
      return pendingTaskLoad ? new Promise(() => {}) : Promise.resolve(task)
    }
    return Promise.resolve()
  })
  store.commit = vi.fn()

  const wrapper = shallowMount(Task, {
    global: {
      stubs: {
        // reset() runs on every page reset; the default stub has no such
        // method and the resulting throw would cut the reset short.
        AddPreviewModal: { template: '<div />', methods: { reset: () => {} } },
        // The layout holds the page in its slots.
        PanelLayout: false,
        // The default stub swallows its slot, which holds the page title.
        RouterLink: {
          props: ['to'],
          template:
            '<a :data-task="to?.params?.task_id" :data-episode="to?.params?.episode_id"><slot /></a>'
        },
        // The shallow stub drops the modals the player opens: they stay in
        // the page, or go into the player in full screen.
        teleport: false,
        // Provided by the animxyz plugin, which the specs do not install.
        XyzTransitionGroup: { template: '<div><slot /></div>' },
        ...stubs
      },
      directives: { xyz: {} },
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
  return { wrapper, socket, dispatched, store, router }
}

const goToTask = async (router, taskId) => {
  await router.push({
    name: 'task',
    params: { ...TASK_ROUTE_PARAMS, task_id: taskId }
  })
  await flushPromises()
}

// The revisions of the page, above the player.
const revisionTabs = wrapper => wrapper.findComponent(RevisionTabs)

const pickInPageList = async (wrapper, previewId) => {
  revisionTabs(wrapper).vm.$emit('update:modelValue', previewId)
  await flushPromises()
}

// The handler seeks the player on a timer, and the shallow player stub has
// no seek method. Dropping the fake clock discards that pending callback.
const clickTimeCode = async (wrapper, versionRevision) => {
  vi.useFakeTimers()
  try {
    wrapper
      .findComponent(Comment)
      .vm.$emit('time-code-clicked', { versionRevision, frame: 100 })
  } finally {
    vi.useRealTimers()
  }
  await flushPromises()
}

// The handler waits a second for the store to load the comment.
const emitCommentNew = async (socket, taskId) => {
  const [, onCommentNew] = socket.on.mock.calls.find(
    ([event]) => event === 'comment:new'
  )
  vi.useFakeTimers()
  try {
    onCommentNew({ comment_id: 'comment-1', task_id: taskId })
    vi.advanceTimersByTime(1000)
  } finally {
    vi.useRealTimers()
  }
  await flushPromises()
}

describe('Task.vue', () => {
  describe('socket subscriptions', () => {
    it('subscribes to every task event on mount', async () => {
      const { socket } = await mountPage()
      const subscribed = socket.on.mock.calls.map(([event]) => event)
      expect(subscribed).toEqual(expect.arrayContaining(SOCKET_EVENTS))
      expect(subscribed).toHaveLength(SOCKET_EVENTS.length)
    })

    it('unsubscribes the very same handlers on unmount', async () => {
      const { wrapper, socket } = await mountPage()
      expect(socket.off).not.toHaveBeenCalled()

      wrapper.unmount()

      // Passing a different function reference would leave the listener
      // attached, so compare the pairs rather than just the event names.
      expect(socket.off.mock.calls).toEqual(socket.on.mock.calls)
    })
  })

  describe('entity type driven loading', () => {
    it('loads shots for a shot task', async () => {
      const { dispatched } = await mountPage()
      expect(dispatched).toContain('loadShots')
      expect(dispatched).not.toContain('loadAssets')
    })

    it('loads assets for a task on any other entity type', async () => {
      const { dispatched } = await mountPage({
        task: buildTask({ entity_type_name: 'Concept' })
      })
      expect(dispatched).toContain('loadAssets')
      expect(dispatched).not.toContain('loadShots')
    })

    it('loads episodes for an episode task', async () => {
      const { dispatched } = await mountPage({
        task: buildTask({ entity_type_name: 'Episode' })
      })
      expect(dispatched).toContain('loadEpisodesWithTasks')
    })

    it('clears the task selection on mount', async () => {
      const { dispatched } = await mountPage()
      expect(dispatched).toContain('clearSelectedTasks')
    })
  })

  describe('title', () => {
    it('shows the entity name', async () => {
      const { wrapper } = await mountPage()
      expect(wrapper.find('h1.title').text()).toContain('SH01')
    })

    it('strips the episode segment of a shot name on a TV show', async () => {
      const { wrapper } = await mountPage({
        task: buildTask({ full_entity_name: 'E01/SQ01/SH01' }),
        getterOverrides: { isTVShow: () => true }
      })
      expect(wrapper.find('h1.title').text()).toContain('SQ01/SH01')
      expect(wrapper.find('h1.title').text()).not.toContain('E01')
    })
  })

  describe('commenting permissions', () => {
    it('hides the comment form for an unrelated artist', async () => {
      const { wrapper } = await mountPage()
      expect(wrapper.findComponent(AddComment).exists()).toBe(false)
    })

    it('shows the comment form to someone mentioned in a reply', async () => {
      const { wrapper } = await mountPage({
        comments: [
          {
            id: 'comment-1',
            mentions: [],
            replies: [{ id: 'reply-1', mentions: ['user-1'] }]
          }
        ]
      })
      expect(wrapper.findComponent(AddComment).exists()).toBe(true)
    })

    // On a phone the comments show in place of the page, as the side panel
    // of the other pages: the styles follow the class of the layout. The
    // bar of the revisions has the button without a revision, and for a
    // user who only reads.
    it('shows the comments in place of the page from the revision bar', async () => {
      const { wrapper } = await mountPage()
      const isFocused = () =>
        wrapper.find('.task-page').classes().includes('side-focused')

      expect(revisionTabs(wrapper).exists()).toBe(false)
      expect(wrapper.findComponent(AddComment).exists()).toBe(false)
      expect(isFocused()).toBe(false)
      // a tablet slides them over the page, in the drawer of the layout
      expect(wrapper.find('.task-page').classes()).toContain('side-drawer')

      await wrapper
        .findComponent('.preview-header .comments-button')
        .vm.$emit('click')
      expect(isFocused()).toBe(true)

      await wrapper.findComponent(SidePanelClose).vm.$emit('click')
      expect(isFocused()).toBe(false)
    })

    it('locks the status when the user is only mentioned, not assigned', async () => {
      const { wrapper } = await mountPage({
        comments: [{ id: 'comment-1', mentions: ['user-1'], replies: [] }]
      })
      expect(wrapper.findComponent(AddComment).props('isStatusLocked')).toBe(
        true
      )
    })

    it('leaves the status unlocked for an assignee', async () => {
      const { wrapper } = await mountPage({
        task: buildTask({ assignees: ['user-1'] })
      })
      expect(wrapper.findComponent(AddComment).props('isStatusLocked')).toBe(
        false
      )
    })

    // A mention gives a vendor no right in Zou, not even to reply.
    describe('of a vendor', () => {
      const mountAsVendor = ({ task, getterOverrides = {} } = {}) =>
        mountPage({
          task,
          comments: [{ id: 'comment-1', mentions: ['user-1'], replies: [] }],
          getterOverrides: {
            isCurrentUserArtist: () => true,
            isCurrentUserVendor: () => true,
            ...getterOverrides
          }
        })

      it('gives a mentioned vendor neither form nor reply', async () => {
        const { wrapper } = await mountAsVendor()
        expect(wrapper.findComponent(AddComment).exists()).toBe(false)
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
          task: buildTask({ assignees: ['user-1'] })
        })
        expect(wrapper.findComponent(AddComment).exists()).toBe(true)
      })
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
        const { wrapper } = await mountPage({
          task: shownTask,
          comments: [{ id: 'comment-1', mentions: ['user-1'], replies: [] }],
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
          previews: [
            { id: 'preview-1', revision: 1, extension: 'mp4', task_id: TASK_ID }
          ]
        })
        expect(wrapper.findComponent(PreviewPlayer).props('canComment')).toBe(
          true
        )
      })

      it('keeps the form of an assignee', async () => {
        const { wrapper } = await mountOnRetake({
          task: { assignees: ['user-1'] }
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

    // Its copy fills the comment form: a click without one threw.
    it('offers the copy of a client comment only with the comment form', async () => {
      const comments = [
        { id: 'from-client', person: { id: 'client-1', role: 'client' } }
      ]
      const duplicable = async options => {
        const { wrapper } = await mountPage({ comments, ...options })
        return wrapper.findComponent(Comment).props('isDuplicable')
      }

      expect(await duplicable()).toBe(false)
      expect(
        await duplicable({ task: buildTask({ assignees: ['user-1'] }) })
      ).toBe(true)
    })
  })

  // A frame points at a movie: the comment fields offer it beside one only.
  it('tells the comment fields that the preview is a movie', async () => {
    const { wrapper } = await mountPage({
      task: buildTask({ assignees: ['user-1'] }),
      comments: [{ id: 'comment-1', text: 'v1' }],
      previews: [
        { id: 'preview-1', revision: 1, extension: 'mp4', task_id: TASK_ID }
      ]
    })

    expect(wrapper.findComponent(AddComment).props('isMovie')).toBe(true)
    expect(wrapper.findComponent(Comment).props('isMovie')).toBe(true)
    expect(wrapper.findComponent(EditCommentModal).props('isMovie')).toBe(true)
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
        person: { id: 'user-1', role: 'user' }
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
      const { wrapper } = await mountPage({
        task: buildTask({ assignees: ['user-1'] }),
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
      const { wrapper, store } = await mountPage({
        task: buildTask({ assignees: ['user-1'] }),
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
        mountPage({
          comments: [
            { id: 'internal', person: { id: 'author-1', role: 'supervisor' } },
            {
              id: 'for-client',
              for_client: true,
              mentions,
              person: { id: 'author-1', role: 'supervisor' }
            },
            { id: 'own', person: { id: 'user-1', role: 'client' } }
          ],
          getterOverrides: { isCurrentUserClient: () => true }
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
        const { wrapper } = await mountAsClient(['user-1'])
        expect(replyable(wrapper)).toEqual({
          internal: false,
          'for-client': true,
          own: true
        })
      })

      it('answers the clients of its studio', async () => {
        const { wrapper } = await mountPage({
          comments: [
            {
              id: 'same-studio',
              person: { id: 'client-2', role: 'client', studio_id: 'studio-1' }
            }
          ],
          getterOverrides: {
            isCurrentUserClient: () => true,
            user: () => ({ id: 'user-1', departments: [], studio_id: 'studio-1' })
          }
        })
        expect(replyable(wrapper)).toEqual({ 'same-studio': true })
      })
    })

    it('lets a manager answer every thread', async () => {
      const { wrapper } = await mountPage({
        comments,
        getterOverrides: { isCurrentUserProductionManager: () => true }
      })
      expect(Object.values(replyable(wrapper))).toEqual([
        true,
        true,
        true,
        true
      ])
    })
  })

  describe('task metadata', () => {
    const descriptor = {
      id: 'descriptor-1',
      name: 'Difficulty',
      field_name: 'difficulty',
      data_type: 'boolean',
      task_type_id: taskType.id
    }

    it('renders a boolean descriptor through its translation key', async () => {
      const { wrapper } = await mountPage({
        task: buildTask({ data: { difficulty: 'true' } }),
        getterOverrides: { taskMetadataDescriptors: () => [descriptor] }
      })
      expect(wrapper.text()).toContain('main.yes')
    })

    it('keeps a descriptor of another task type out of the table', async () => {
      const { wrapper } = await mountPage({
        task: buildTask({ data: { difficulty: 'true' } }),
        getterOverrides: {
          taskMetadataDescriptors: () => [
            { ...descriptor, task_type_id: 'task-type-2' }
          ]
        }
      })
      expect(wrapper.text()).not.toContain('Difficulty')
    })

    describe('url', () => {
      const mountWithUrl = reference =>
        mountPage({
          task: buildTask({ data: { reference } }),
          getterOverrides: {
            taskMetadataDescriptors: () => [
              {
                ...descriptor,
                name: 'Reference',
                field_name: 'reference',
                data_type: 'url'
              }
            ]
          }
        })

      it('links the url in a new tab', async () => {
        const { wrapper } = await mountWithUrl('https://example.com/ref')
        const link = wrapper.find('.info-block a[target="_blank"]')
        expect(link.attributes('href')).toBe('https://example.com/ref')
      })

      it('shows an unsafe scheme as text', async () => {
        const { wrapper } = await mountWithUrl('javascript:alert(1)')
        const block = wrapper.find('.info-block')
        expect(block.find('a[target="_blank"]').exists()).toBe(false)
        expect(block.text()).toContain('javascript:alert(1)')
      })
    })
  })
})

describe('Task.vue task that fails to load', () => {
  const OTHER_TASK_ID = 'task-2'
  const otherTask = () => buildTask({ id: OTHER_TASK_ID, entity_name: 'SH02' })

  const headerTitle = wrapper => wrapper.find('.page-header h1.title').text()
  const tabTitle = () => useHead.mock.lastCall[0].title.value
  const reloadButton = wrapper =>
    wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('text') === 'main.reload')
  const homeLink = wrapper =>
    wrapper.findAll('a').find(link => link.text() === 'main.home')

  // A failure as the API client hands it over, reported already.
  const requestFailure = status => {
    const failure = Object.assign(new Error(`HTTP ${status}`), { status })
    markRequestFailure(failure)
    return failure
  }

  // A promise the test settles, to order the answers of several reads.
  const deferred = () => {
    const handlers = {}
    const promise = new Promise((resolve, reject) => {
      Object.assign(handlers, { resolve, reject })
    })
    return { promise, ...handlers }
  }

  // The tasks the store holds: the page reads the others.
  let taskMap = null
  let consoleError = null

  // The store holds a task once read.
  const readTask = task => {
    taskMap.set(task.id, task)
    return Promise.resolve(task)
  }

  // A revision as the store holds it: each of its files names its task.
  const revisionFile = taskId => ({
    id: 'preview-1',
    task_id: taskId,
    revision: 1,
    extension: 'png'
  })
  const revision = file => ({ ...file, previews: [file] })

  // Strokes a player has not saved yet: it sends them as it unmounts.
  const unsavedStrokes = () => ({
    preview: revisionFile(TASK_ID),
    additions: [{ id: 'stroke-1' }],
    deletions: [],
    updates: []
  })
  const playerWithStrokes = (changes, methods = {}) => ({
    emits: ['annotation-changed'],
    methods,
    beforeUnmount() {
      this.$emit('annotation-changed', changes)
    },
    template: '<div />'
  })
  const mountWithStrokes = (changes, actions, methods) =>
    mountWithActions(
      { loadTask: () => Promise.reject(requestFailure(404)), ...actions },
      {
        previews: [revision(changes.preview)],
        stubs: { PreviewPlayer: playerWithStrokes(changes, methods) }
      }
    )
  const fakeTimeouts = () =>
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })

  const mountWithActions = (actions, { stubs = {}, ...options } = {}) =>
    mountPage({
      actions,
      getterOverrides: { taskMap: () => taskMap },
      stubs: { EntityLoadError: false, ...stubs },
      ...options
    })

  const goTo = async (router, taskId) => {
    await router.push({
      name: 'task',
      params: { ...TASK_ROUTE_PARAMS, task_id: taskId }
    })
    await flushPromises()
  }

  beforeEach(() => {
    taskMap = new Map()
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('keeps the loading title while the task loads', async () => {
    const { wrapper } = await mountWithActions({
      loadTask: () => new Promise(() => {})
    })

    expect(tabTitle()).toBe('main.loading - Kitsu')
    expect(wrapper.find('.page-header h1.title').exists()).toBe(false)
    expect(reloadButton(wrapper)).toBeUndefined()
  })

  it('lays the task out in panels, its comments on the side', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper } = await mountWithActions({})

    expect(wrapper.find('.page-tabs .page-header').exists()).toBe(true)
    expect(wrapper.find('.list-panel .preview-column').exists()).toBe(true)
    expect(wrapper.find('.side-column .comments-column').exists()).toBe(true)
  })

  it('keeps the side panel for a task that shows', async () => {
    const { wrapper } = await mountWithActions({
      loadTask: () => Promise.reject(requestFailure(404))
    })

    expect(wrapper.find('.list-panel .load-error').exists()).toBe(true)
    expect(wrapper.find('.side-column').exists()).toBe(false)
  })

  it('shows the metadata of the task in a tab of its own', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper, router } = await mountWithActions({})
    const tabs = wrapper.findComponent(RouteSectionTabs)
    const isHidden = selector =>
      wrapper.find(selector).attributes('style')?.includes('display: none') ??
      false

    expect(tabs.props('tabs').map(tab => tab.name)).toEqual([
      'preview',
      'metadata'
    ])
    expect(tabs.props('activeTab')).toBe('preview')
    expect(isHidden('.preview-column')).toBe(false)
    expect(isHidden('.info-block')).toBe(true)

    await router.push({
      name: 'task',
      params: TASK_ROUTE_PARAMS,
      query: { section: 'metadata' }
    })
    await flushPromises()

    expect(tabs.props('activeTab')).toBe('metadata')
    expect(isHidden('.preview-column')).toBe(true)
    expect(isHidden('.info-block')).toBe(false)
  })

  // A client reads no metadata.
  it('keeps a client on the preview, without tabs', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper, router } = await mountWithActions(
      {},
      {
        getterOverrides: {
          isCurrentUserClient: () => true,
          taskMap: () => taskMap
        }
      }
    )
    await router.push({
      name: 'task',
      params: TASK_ROUTE_PARAMS,
      query: { section: 'metadata' }
    })
    await flushPromises()

    expect(wrapper.findComponent(RouteSectionTabs).exists()).toBe(false)
    expect(wrapper.find('.preview-column').attributes('style')).toBeUndefined()
    expect(wrapper.find('.load-error').exists()).toBe(false)
  })

  it('marks the editing a phone hides', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper } = await mountWithActions(
      {},
      {
        getterOverrides: {
          isCurrentUserProductionManager: () => true,
          taskMap: () => taskMap
        },
        previews: [revision({ ...revisionFile(TASK_ID), extension: 'mp4' })]
      }
    )

    expect(wrapper.find('button.set-preview-button').exists()).toBe(true)

    const frameSwitch = () => wrapper.findComponent({ name: 'ToggleButton' })
    expect(frameSwitch().classes()).toContain('use-current-frame')
    expect(frameSwitch().props('modelValue')).toBe(false)
    await frameSwitch().vm.$emit('update:model-value', true)
    expect(frameSwitch().props('modelValue')).toBe(true)
  })

  // the styles of a phone lay the header out again from these hooks
  it('marks the thumbnail and the labels of the header for a phone', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper } = await mountWithActions(
      {},
      { getterOverrides: { taskMap: () => taskMap } }
    )
    const header = wrapper.find('.header-title')

    expect(header.find('.header-thumbnail').exists()).toBe(true)
    expect(header.find('.task-status > .status-label').text()).toBe(
      'tasks.current_status'
    )
  })

  describe('player', () => {
    const mountWithPreview = () => {
      taskMap.set(TASK_ID, buildTask())
      return mountWithActions(
        {},
        {
          getterOverrides: { taskMap: () => taskMap },
          previews: [revision({ ...revisionFile(TASK_ID), extension: 'mp4' })]
        }
      )
    }
    const playerProps = wrapper => {
      const { light, extraWide } = wrapper.findComponent(PreviewPlayer).props()
      return { light, extraWide }
    }

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    it('is the full one, with the comparison', async () => {
      const { wrapper } = await mountWithPreview()

      expect(playerProps(wrapper)).toEqual({ light: false, extraWide: true })
    })

    // its full bar is twice as wide as a phone
    it('is the light one on a phone, without the comparison', async () => {
      vi.stubGlobal('matchMedia', query => ({
        matches: query === '(max-width: 768px)',
        addEventListener: () => {},
        removeEventListener: () => {}
      }))
      const { wrapper } = await mountWithPreview()

      expect(playerProps(wrapper)).toEqual({ light: true, extraWide: false })
    })
  })

  // A deleted task, one out of the user's reach, and a malformed id from a
  // broken link.
  it.each([400, 403, 404])('tells the task is missing on a %i', async status => {
    const failure = requestFailure(status)
    const { wrapper, dispatched } = await mountWithActions({
      loadTask: () => Promise.reject(failure)
    })

    expect(headerTitle(wrapper)).toBe('not_found.title')
    expect(tabTitle()).toBe('not_found.title - Kitsu')
    expect(wrapper.text()).toContain('not_found.text')
    expect(homeLink(wrapper)).toBeDefined()
    expect(reloadButton(wrapper)).toBeUndefined()
    expect(wrapper.find('.preview-column').exists()).toBe(false)
    expect(dispatched).not.toContain('loadAssets')
    expect(consoleError.mock.calls).toEqual([[failure]])
  })

  it('offers a reload after a server error', async () => {
    const failure = requestFailure(500)
    const loadTask = vi
      .fn()
      .mockRejectedValueOnce(failure)
      .mockImplementationOnce(() => readTask(buildTask()))
    const { wrapper } = await mountWithActions({ loadTask })

    expect(headerTitle(wrapper)).toBe('main.loading_error')
    expect(tabTitle()).toBe('main.loading_error - Kitsu')
    expect(wrapper.text()).not.toContain('not_found.text')
    expect(homeLink(wrapper)).toBeUndefined()

    await reloadButton(wrapper).vm.$emit('click')
    await flushPromises()

    expect(loadTask).toHaveBeenCalledTimes(2)
    expect(headerTitle(wrapper)).toContain('SH01')
    expect(tabTitle()).toBe('SH01 / Animation - Kitsu')
    expect(reloadButton(wrapper)).toBeUndefined()
    expect(consoleError.mock.calls).toEqual([[failure]])
  })

  // Its player compares the revisions of the shot shown.
  it.each([
    ['the page holds', true],
    ['the page reads', false]
  ])(
    'loads the revisions to compare with the comments of a task %s',
    async (_, isHeld) => {
      if (isHeld) taskMap.set(TASK_ID, buildTask())
      const loadTaskComments = vi.fn(() => Promise.resolve())
      await mountWithActions({
        loadTask: () => readTask(buildTask()),
        loadTaskComments
      })

      expect(loadTaskComments).toHaveBeenCalledTimes(1)
      expect(loadTaskComments).toHaveBeenCalledWith({
        taskId: TASK_ID,
        entityId: 'entity-1'
      })
    }
  )

  // The page shows the previews of a task through its comments.
  it('reads the comments again after they fail to load', async () => {
    taskMap.set(TASK_ID, buildTask())
    const failure = requestFailure(500)
    const loadTaskComments = vi
      .fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce()
    const { wrapper } = await mountWithActions({ loadTaskComments })

    expect(headerTitle(wrapper)).toBe('main.loading_error')
    expect(wrapper.find('.preview-column').exists()).toBe(false)

    await reloadButton(wrapper).vm.$emit('click')
    await flushPromises()

    expect(loadTaskComments).toHaveBeenCalledTimes(2)
    expect(headerTitle(wrapper)).toContain('SH01')
    expect(wrapper.find('.preview-column').exists()).toBe(true)
    expect(consoleError.mock.calls).toEqual([[failure]])
  })

  // A bug is no request failure: it reaches Sentry unhandled.
  it('leaves a bug in the load to Sentry', async () => {
    const bug = new TypeError('Cannot read properties of undefined')
    const vueWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let wrapper = null
    const rejections = await recordUnhandledRejections(async () => {
      ;({ wrapper } = await mountWithActions({
        loadTask: () => Promise.reject(bug)
      }))
    })

    expect(rejections).toEqual([bug])
    expect(headerTitle(wrapper)).toBe('main.loading_error')
    expect(consoleError).not.toHaveBeenCalled()
    // The app handler of main.js, which takes it in production, is not set.
    expect(vueWarn).toHaveBeenCalledTimes(1)
    expect(vueWarn.mock.calls[0][0]).toContain(
      'Unhandled error during execution of mounted hook'
    )
  })

  // The episodes and shots of a shot task load in a step of their own.
  it('leaves a bug in the episode load of a shot task read to Sentry', async () => {
    const bug = new TypeError('Cannot read properties of undefined')
    const vueWarn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    let wrapper = null
    const rejections = await recordUnhandledRejections(async () => {
      ;({ wrapper } = await mountWithActions({
        loadTask: () => readTask(buildTask()),
        loadEpisodes: () => Promise.reject(bug)
      }))
    })

    expect(rejections).toEqual([bug])
    expect(headerTitle(wrapper)).toBe('main.loading_error')
    expect(consoleError).not.toHaveBeenCalled()
    expect(vueWarn).toHaveBeenCalledTimes(1)
  })

  it('shows the shot task whose episode load fails', async () => {
    const failure = requestFailure(502)
    const { wrapper } = await mountWithActions({
      loadTask: () => readTask(buildTask()),
      loadEpisodes: vi.fn().mockRejectedValueOnce(failure).mockResolvedValue()
    })

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(consoleError.mock.calls).toEqual([[failure]])
  })

  // The arrows walk the shots of that episode.
  it('reads a shot task of a TV show with the shots of its episode', async () => {
    const setCurrentEpisode = vi.fn(() => Promise.resolve())
    const { dispatched } = await mountWithActions(
      {
        loadTask: () => readTask(buildTask({ episode: { id: 'episode-1' } })),
        setCurrentEpisode
      },
      { getterOverrides: { isTVShow: () => true, taskMap: () => taskMap } }
    )

    expect(setCurrentEpisode).toHaveBeenCalledWith('episode-1')
    // Then the shots, before the comments.
    expect(dispatched).toContain('loadTaskComments')
    const read = dispatched.slice(
      dispatched.indexOf('setCurrentEpisode'),
      dispatched.indexOf('loadTaskComments')
    )
    expect(read).toContain('loadShots')
  })

  // Zou names no episode for a shot whose sequence has none, in a production
  // made a TV show after its sequences for instance.
  it('shows a shot task of a TV show whose sequence has no episode', async () => {
    const setCurrentEpisode = vi.fn(() => Promise.resolve())
    let wrapper = null
    let dispatched = null
    const rejections = await recordUnhandledRejections(async () => {
      ;({ wrapper, dispatched } = await mountWithActions(
        { loadTask: () => readTask(buildTask()), setCurrentEpisode },
        { getterOverrides: { isTVShow: () => true, taskMap: () => taskMap } }
      ))
    })

    expect(rejections).toEqual([])
    expect(wrapper.find('.preview-column').exists()).toBe(true)
    expect(wrapper.find('.load-error').exists()).toBe(false)
    expect(wrapper.findComponent(LinesLoadingSkeleton).exists()).toBe(false)
    expect(setCurrentEpisode).not.toHaveBeenCalled()
    // The read loads the shots before the comments.
    expect(dispatched).toContain('loadTaskComments')
    const commentsLoad = dispatched.indexOf('loadTaskComments')
    expect(dispatched.slice(0, commentsLoad)).toContain('loadShots')
    expect(consoleError).not.toHaveBeenCalled()
  })

  it('loads the task of a new URL after a failed load', async () => {
    const failure = requestFailure(404)
    const loadTask = vi.fn(({ taskId }) =>
      taskId === OTHER_TASK_ID ? readTask(otherTask()) : Promise.reject(failure)
    )
    const { wrapper, router } = await mountWithActions({ loadTask })
    expect(headerTitle(wrapper)).toBe('not_found.title')

    await goTo(router, OTHER_TASK_ID)

    expect(headerTitle(wrapper)).toContain('SH02')
    expect(wrapper.text()).not.toContain('not_found.text')
  })

  it('tells the new task is missing, not the one shown before', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper, router } = await mountWithActions({
      loadTask: () => Promise.reject(requestFailure(404))
    })
    expect(headerTitle(wrapper)).toContain('SH01')

    await goTo(router, OTHER_TASK_ID)

    expect(headerTitle(wrapper)).toBe('not_found.title')
    expect(tabTitle()).toBe('not_found.title - Kitsu')
  })

  it('shows the task again once the user goes back to it', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper, router } = await mountWithActions({
      loadTask: () => Promise.reject(requestFailure(404))
    })
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toBe('not_found.title')

    await goTo(router, TASK_ID)

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(wrapper.text()).not.toContain('not_found.text')
  })

  // The page shows that task while the other read runs.
  it('keeps the task the user goes back to when the read of the one left fails', async () => {
    taskMap.set(TASK_ID, buildTask())
    const otherRead = deferred()
    const loadTaskComments = vi.fn(() => Promise.resolve())
    const { wrapper, router } = await mountWithActions({
      loadTask: () => otherRead.promise,
      loadTaskComments
    })
    await goTo(router, OTHER_TASK_ID)
    await goTo(router, TASK_ID)

    otherRead.reject(requestFailure(404))
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(wrapper.text()).not.toContain('not_found.text')
    expect(loadTaskComments).toHaveBeenCalledTimes(2)
  })

  // The page still shows that task while the other read runs.
  it('keeps the task the user goes back to before the next one shows when reading it again fails', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper, router } = await mountWithActions({
      loadTask: () => new Promise(() => {}),
      loadTaskComments: vi
        .fn()
        .mockResolvedValueOnce()
        .mockRejectedValueOnce(requestFailure(502))
    })
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toContain('SH01')

    await goTo(router, TASK_ID)

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(reloadButton(wrapper)).toBeUndefined()
  })

  // From the browser history, for instance.
  it('reads the task once when the URL names one of its revisions during the read', async () => {
    const loadTask = vi.fn(() => new Promise(() => {}))
    const { router } = await mountWithActions({ loadTask })

    await router.push({
      name: 'task-preview',
      params: { ...TASK_ROUTE_PARAMS, preview_id: 'preview-1' }
    })
    await flushPromises()

    expect(loadTask).toHaveBeenCalledTimes(1)
  })

  it('tells the error when the task shown before fails to load on the way back', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { wrapper, router } = await mountWithActions({
      loadTask: () => Promise.reject(requestFailure(404)),
      loadTaskComments: vi
        .fn()
        .mockResolvedValueOnce()
        .mockRejectedValueOnce(requestFailure(500))
    })
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toBe('not_found.title')

    await goTo(router, TASK_ID)

    expect(headerTitle(wrapper)).toBe('main.loading_error')
    expect(reloadButton(wrapper)).toBeDefined()
  })

  // The header shows the next task while its comments load. The store lets
  // the task left go when it is deleted, or on a production change, when the
  // next task belongs to another production.
  it.each([
    ['deleted', true, map => map.delete(TASK_ID), 404, 'not_found.title'],
    [
      'dropped with the task map, as on a production change',
      false,
      map => map.clear(),
      502,
      'main.loading_error'
    ]
  ])(
    'tells the error when a task left fails to load on the way back while the next one loads (%s)',
    async (_, isNextHeld, letGo, status, title) => {
      taskMap.set(TASK_ID, buildTask())
      if (isNextHeld) taskMap.set(OTHER_TASK_ID, otherTask())
      const { wrapper, router } = await mountWithActions({
        loadTask: ({ taskId }) =>
          taskId === OTHER_TASK_ID
            ? readTask(otherTask())
            : Promise.reject(requestFailure(status)),
        loadTaskComments: vi
          .fn()
          .mockResolvedValueOnce()
          .mockReturnValueOnce(new Promise(() => {}))
      })
      await goTo(router, OTHER_TASK_ID)
      expect(headerTitle(wrapper)).toContain('SH02')
      letGo(taskMap)

      await goTo(router, TASK_ID)

      expect(headerTitle(wrapper)).toBe(title)
    }
  )

  // The page shows that task again: the comments of the next one never
  // loaded.
  it('keeps the task the user goes back to while the next one loads when reading it again fails', async () => {
    taskMap.set(TASK_ID, buildTask())
    taskMap.set(OTHER_TASK_ID, otherTask())
    const { wrapper, router } = await mountWithActions({
      loadTaskComments: vi
        .fn()
        .mockResolvedValueOnce()
        .mockReturnValueOnce(new Promise(() => {}))
        .mockRejectedValueOnce(requestFailure(502))
    })
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toContain('SH02')

    await goTo(router, TASK_ID)

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(reloadButton(wrapper)).toBeUndefined()
  })

  // The player sends the strokes it has not saved yet as it unmounts.
  it('saves the strokes left on the task shown before a failed one', async () => {
    taskMap.set(TASK_ID, buildTask())
    const changes = unsavedStrokes()
    const { wrapper, router, store } = await mountWithStrokes(changes)
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)

    await goTo(router, OTHER_TASK_ID)

    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
    expect(store.dispatch).toHaveBeenCalledWith('updatePreviewAnnotation', {
      taskId: TASK_ID,
      ...changes
    })
  })

  // Its player is gone: the page sends them again while the server is down
  // or out of reach.
  it.each([502, undefined])(
    'saves the strokes left on the task shown before a failed one once the server answers (status %s)',
    async status => {
      taskMap.set(TASK_ID, buildTask())
      const changes = unsavedStrokes()
      const updatePreviewAnnotation = vi
        .fn()
        .mockRejectedValueOnce(requestFailure(status))
        .mockRejectedValueOnce(requestFailure(status))
        .mockResolvedValue()
      const { router } = await mountWithStrokes(changes, {
        updatePreviewAnnotation
      })
      fakeTimeouts()
      await goTo(router, OTHER_TASK_ID)
      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(4999)
      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(1)
      await vi.advanceTimersByTimeAsync(1)
      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(5000)
      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(3)
      await vi.advanceTimersByTimeAsync(5000)

      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(3)
      expect(updatePreviewAnnotation).toHaveBeenLastCalledWith({
        taskId: TASK_ID,
        ...changes
      })
    }
  )

  // Sentry hears of the bug from the store.
  it.each([
    ['the server refuses them', () => requestFailure(403)],
    ['their save hits a bug', () => new TypeError('Cannot read properties')]
  ])(
    'drops the strokes left on the task shown before a failed one when %s',
    async (_, failure) => {
      taskMap.set(TASK_ID, buildTask())
      const changes = unsavedStrokes()
      const updatePreviewAnnotation = vi.fn(() => Promise.reject(failure()))
      const { router } = await mountWithStrokes(changes, {
        updatePreviewAnnotation
      })
      fakeTimeouts()
      await goTo(router, OTHER_TASK_ID)

      await vi.advanceTimersByTimeAsync(5000)

      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(1)
    }
  )

  it('drops the strokes left on the task shown before a failed one when the server refuses them again', async () => {
    taskMap.set(TASK_ID, buildTask())
    const changes = unsavedStrokes()
    const updatePreviewAnnotation = vi
      .fn()
      .mockRejectedValueOnce(requestFailure(502))
      .mockRejectedValueOnce(requestFailure(403))
      .mockResolvedValue()
    const { router } = await mountWithStrokes(changes, {
      updatePreviewAnnotation
    })
    fakeTimeouts()
    await goTo(router, OTHER_TASK_ID)

    await vi.advanceTimersByTimeAsync(10000)

    expect(updatePreviewAnnotation).toHaveBeenCalledTimes(2)
  })

  // As on any page closed with strokes not saved.
  it('stops sending the strokes of a failed move again once the page closes', async () => {
    taskMap.set(TASK_ID, buildTask())
    const changes = unsavedStrokes()
    const updatePreviewAnnotation = vi.fn(() =>
      Promise.reject(requestFailure(502))
    )
    const { wrapper, router } = await mountWithStrokes(changes, {
      updatePreviewAnnotation
    })
    fakeTimeouts()
    await goTo(router, OTHER_TASK_ID)

    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(5000)

    expect(updatePreviewAnnotation).toHaveBeenCalledTimes(1)
  })

  it('does not send again the strokes whose save fails once the page closed', async () => {
    taskMap.set(TASK_ID, buildTask())
    const changes = unsavedStrokes()
    const save = deferred()
    const updatePreviewAnnotation = vi.fn(() => save.promise)
    const { wrapper } = await mountWithStrokes(changes, {
      updatePreviewAnnotation
    })
    fakeTimeouts()
    wrapper.unmount()

    save.reject(requestFailure(502))
    await vi.advanceTimersByTimeAsync(5000)

    expect(updatePreviewAnnotation).toHaveBeenCalledTimes(1)
  })

  it('saves again the strokes whose player leaves with a failed move during their save', async () => {
    taskMap.set(TASK_ID, buildTask())
    const changes = unsavedStrokes()
    const save = deferred()
    const updatePreviewAnnotation = vi
      .fn()
      .mockReturnValueOnce(save.promise)
      .mockResolvedValue()
    const methods = {
      confirmAnnotationsSaved: vi.fn(),
      restoreFailedAnnotations: vi.fn()
    }
    const { wrapper, router } = await mountWithActions(
      {
        loadTask: () => Promise.reject(requestFailure(404)),
        updatePreviewAnnotation
      },
      {
        previews: [revision(changes.preview)],
        stubs: {
          PreviewPlayer: {
            emits: ['annotation-changed'],
            methods,
            template: '<div />'
          }
        }
      }
    )
    fakeTimeouts()
    wrapper.findComponent(PreviewPlayer).vm.$emit('annotation-changed', changes)
    await goTo(router, OTHER_TASK_ID)
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)

    save.reject(requestFailure(502))
    await vi.advanceTimersByTimeAsync(5000)

    expect(methods.restoreFailedAnnotations).not.toHaveBeenCalled()
    expect(updatePreviewAnnotation).toHaveBeenCalledTimes(2)
    expect(updatePreviewAnnotation).toHaveBeenLastCalledWith({
      taskId: TASK_ID,
      ...changes
    })
  })

  // That player has strokes of its own to save.
  it.each(['fails', 'succeeds'])(
    'leaves the player shown since alone when the save of the one gone %s',
    async outcome => {
      taskMap.set(TASK_ID, buildTask())
      const changes = unsavedStrokes()
      const save = deferred()
      const updatePreviewAnnotation = vi
        .fn()
        .mockReturnValueOnce(save.promise)
        .mockResolvedValue()
      const methods = {
        confirmAnnotationsSaved: vi.fn(),
        restoreFailedAnnotations: vi.fn()
      }
      const { wrapper, router } = await mountWithStrokes(
        changes,
        { updatePreviewAnnotation },
        methods
      )
      fakeTimeouts()
      await goTo(router, OTHER_TASK_ID)
      await goTo(router, TASK_ID)
      expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)

      if (outcome === 'fails') save.reject(requestFailure(502))
      else save.resolve()
      await vi.advanceTimersByTimeAsync(5000)

      expect(methods.confirmAnnotationsSaved).not.toHaveBeenCalled()
      expect(methods.restoreFailedAnnotations).not.toHaveBeenCalled()
      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(
        outcome === 'fails' ? 2 : 1
      )
    }
  )

  it.each([
    ['fails', 'restoreFailedAnnotations'],
    ['succeeds', 'confirmAnnotationsSaved']
  ])(
    'tells the player when the save of its strokes %s',
    async (outcome, method) => {
      taskMap.set(TASK_ID, buildTask())
      const changes = unsavedStrokes()
      const methods = {
        confirmAnnotationsSaved: vi.fn(),
        restoreFailedAnnotations: vi.fn()
      }
      const updatePreviewAnnotation = vi.fn().mockResolvedValue()
      if (outcome === 'fails') {
        updatePreviewAnnotation.mockRejectedValueOnce(requestFailure(502))
      }
      const { wrapper } = await mountWithStrokes(
        changes,
        { updatePreviewAnnotation },
        methods
      )

      wrapper.findComponent(PreviewPlayer).vm.$emit('annotation-changed', changes)
      await flushPromises()

      expect(methods[method]).toHaveBeenCalledTimes(1)
      expect(updatePreviewAnnotation).toHaveBeenCalledTimes(1)
    }
  )

  // Its comment form would post on that task.
  it('shows nothing of the task shown before while a reload runs', async () => {
    taskMap.set(TASK_ID, buildTask())
    const secondRead = deferred()
    const loadTask = vi
      .fn()
      .mockRejectedValueOnce(requestFailure(500))
      .mockReturnValueOnce(secondRead.promise)
    const { wrapper, router } = await mountWithActions(
      { loadTask },
      {
        getterOverrides: {
          isCurrentUserProductionManager: () => true,
          taskMap: () => taskMap
        },
        previews: [revision(revisionFile(TASK_ID))]
      }
    )
    expect(wrapper.findComponent(AddComment).exists()).toBe(true)
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)
    await goTo(router, OTHER_TASK_ID)

    await reloadButton(wrapper).vm.$emit('click')
    await flushPromises()

    expect(wrapper.text()).not.toContain('SH01')
    expect(wrapper.findComponent(AddComment).exists()).toBe(false)
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
    expect(wrapper.findComponent(LinesLoadingSkeleton).exists()).toBe(true)
    expect(tabTitle()).toBe('main.loading - Kitsu')

    taskMap.set(OTHER_TASK_ID, otherTask())
    secondRead.resolve(otherTask())
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH02')
    expect(wrapper.findComponent(AddComment).exists()).toBe(true)
  })

  // The store holds the next task: it shows while its comments load.
  it('shows nothing of the task shown before while a reload reads the comments', async () => {
    taskMap.set(TASK_ID, buildTask())
    taskMap.set(OTHER_TASK_ID, otherTask())
    const secondRead = deferred()
    const loadTaskComments = vi
      .fn()
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(requestFailure(500))
      .mockReturnValueOnce(secondRead.promise)
    const { wrapper, router } = await mountWithActions(
      { loadTaskComments },
      {
        comments: [{ id: 'comment-1', text: 'v1' }],
        previews: [revision(revisionFile(TASK_ID))]
      }
    )
    expect(wrapper.findComponent(Comment).exists()).toBe(true)
    await goTo(router, OTHER_TASK_ID)

    await reloadButton(wrapper).vm.$emit('click')
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH02')
    expect(wrapper.findComponent(Comment).exists()).toBe(false)
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
  })

  // A failed save reads the task again, during an outage for instance: the
  // player stays, with the strokes it could not save yet. The store may have
  // let the task go meanwhile.
  it.each([
    ['held by the store', { isHeldFirst: true, isHeldLater: true }],
    ['let go by the store since', { isHeldFirst: true, isHeldLater: false }],
    ['read when the page opened', { isHeldFirst: false, isHeldLater: true }]
  ])(
    'keeps the task shown when reading it again fails (task %s)',
    async (_, { isHeldFirst, isHeldLater }) => {
      if (isHeldFirst) taskMap.set(TASK_ID, buildTask())
      const comment = { id: 'comment-1', text: 'v1' }
      const saveFailure = requestFailure(502)
      const readFailure = requestFailure(502)
      const loadTask = vi.fn(() => Promise.reject(readFailure))
      if (!isHeldFirst) {
        loadTask.mockImplementationOnce(() => readTask(buildTask()))
      }
      const { wrapper } = await mountWithActions(
        {
          editTaskComment: () => Promise.reject(saveFailure),
          loadTask,
          loadTaskComments: vi
            .fn()
            .mockResolvedValueOnce()
            .mockRejectedValueOnce(readFailure)
        },
        { comments: [comment], previews: [revision(revisionFile(TASK_ID))] }
      )
      if (!isHeldLater) taskMap.delete(TASK_ID)

      await wrapper.findComponent(Comment).vm.$emit('checklist-updated', comment)
      await flushPromises()

      expect(headerTitle(wrapper)).toContain('SH01')
      expect(reloadButton(wrapper)).toBeUndefined()
      expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)
      expect(wrapper.findComponent(LinesLoadingSkeleton).exists()).toBe(false)
      expect(consoleError.mock.calls).toEqual([[saveFailure], [readFailure]])
    }
  )

  it('keeps the task shown when reading it again fails twice', async () => {
    taskMap.set(TASK_ID, buildTask())
    const comment = { id: 'comment-1', text: 'v1' }
    const { wrapper } = await mountWithActions(
      {
        editTaskComment: () => Promise.reject(requestFailure(502)),
        loadTaskComments: vi
          .fn()
          .mockResolvedValueOnce()
          .mockRejectedValue(requestFailure(502))
      },
      { comments: [comment] }
    )
    const failSave = async () => {
      await wrapper.findComponent(Comment).vm.$emit('checklist-updated', comment)
      await flushPromises()
    }

    await failSave()
    await failSave()

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(reloadButton(wrapper)).toBeUndefined()
  })

  // The page shows the next task with the comments of the one left until its
  // own comments load.
  it('tells the error when a task whose comments still load fails to be read again', async () => {
    taskMap.set(TASK_ID, buildTask())
    taskMap.set(OTHER_TASK_ID, otherTask())
    const comment = { id: 'comment-1', text: 'v1' }
    const { wrapper, router } = await mountWithActions(
      {
        editTaskComment: () => Promise.reject(requestFailure(502)),
        loadTaskComments: vi
          .fn()
          .mockResolvedValueOnce()
          .mockReturnValueOnce(new Promise(() => {}))
          .mockRejectedValueOnce(requestFailure(502))
      },
      { comments: [comment] }
    )
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toContain('SH02')

    await wrapper.findComponent(Comment).vm.$emit('checklist-updated', comment)
    await flushPromises()

    expect(headerTitle(wrapper)).toBe('main.loading_error')
    expect(reloadButton(wrapper)).toBeDefined()
  })

  // The deletion resets the page from the store, which holds the next task.
  it('keeps the error title when a deletion answers after a failed move', async () => {
    taskMap.set(TASK_ID, buildTask())
    taskMap.set(OTHER_TASK_ID, otherTask())
    const comment = { id: 'comment-1', text: 'v1' }
    const deletion = deferred()
    const { wrapper, router } = await mountWithActions(
      {
        deleteTaskComment: () => deletion.promise,
        loadTaskComments: vi
          .fn()
          .mockResolvedValueOnce()
          .mockRejectedValueOnce(requestFailure(500))
      },
      { comments: [comment] }
    )
    await wrapper.findComponent(Comment).vm.$emit('delete-comment', comment)
    wrapper
      .findAllComponents(DeleteModal)
      .find(modal => modal.props('active'))
      .vm.$emit('confirm')
    await goTo(router, OTHER_TASK_ID)
    expect(tabTitle()).toBe('main.loading_error - Kitsu')

    deletion.resolve()
    await flushPromises()

    expect(headerTitle(wrapper)).toBe('main.loading_error')
    expect(tabTitle()).toBe('main.loading_error - Kitsu')
  })

  // Back with the edit window open, for instance.
  it('saves a comment edit on its task when a failed move lands while its files upload', async () => {
    taskMap.set(TASK_ID, buildTask())
    const comment = { id: 'comment-1', text: 'v1' }
    const upload = deferred()
    const moveFailure = requestFailure(404)
    const { wrapper, router, store } = await mountWithActions(
      {
        addAttachmentToComment: () => upload.promise,
        loadTask: () => Promise.reject(moveFailure)
      },
      { comments: [comment] }
    )
    const edit = { ...comment, text: 'v2' }
    await wrapper.findComponent(Comment).vm.$emit('edit-comment', comment)
    wrapper.findComponent(EditCommentModal).vm.$emit('confirm', edit)
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toBe('not_found.title')

    const rejections = await recordUnhandledRejections(async () => {
      upload.resolve()
      await flushPromises()
    })

    expect(rejections).toEqual([])
    expect(store.dispatch).toHaveBeenCalledWith('editTaskComment', {
      taskId: TASK_ID,
      comment: edit
    })
    expect(consoleError.mock.calls).toEqual([[moveFailure]])
  })

  // The arrows to the next and previous edits walk it.
  it('loads the list of the page once a reload shows the task', async () => {
    const loadTask = vi
      .fn()
      .mockRejectedValueOnce(requestFailure(500))
      .mockImplementationOnce(() =>
        readTask(buildTask({ entity_type_name: 'Edit' }))
      )
    const { wrapper, dispatched } = await mountWithActions({ loadTask })

    await reloadButton(wrapper).vm.$emit('click')
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(dispatched).toContain('loadEdits')
  })

  it('loads the list of the page once, for the first task shown', async () => {
    const names = { [OTHER_TASK_ID]: 'EDIT02', 'task-3': 'EDIT03' }
    const loadTask = vi.fn(({ taskId }) =>
      taskId === TASK_ID
        ? Promise.reject(requestFailure(404))
        : readTask(
            buildTask({
              id: taskId,
              entity_type_name: 'Edit',
              entity_name: names[taskId]
            })
          )
    )
    const { wrapper, router, dispatched } = await mountWithActions({ loadTask })
    const listLoads = () => dispatched.filter(type => type === 'loadEdits')

    await goTo(router, OTHER_TASK_ID)
    expect(listLoads()).toHaveLength(1)

    await goTo(router, 'task-3')
    expect(headerTitle(wrapper)).toContain('EDIT03')
    expect(listLoads()).toHaveLength(1)
  })

  it('scrolls to the top once the first task shows', async () => {
    taskMap.set(TASK_ID, buildTask())
    window.scrollTo.mockClear()

    await mountWithActions({})

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0)
  })

  // The comment box takes the focus when it shows: a narrow page, which
  // scrolls as a whole, goes down to it.
  it('scrolls the page back to its top once the first task shows', async () => {
    taskMap.set(TASK_ID, buildTask())
    const listLoad = deferred()
    const { wrapper } = await mountWithActions({
      loadShots: () => listLoad.promise
    })
    wrapper.element.scrollTop = 400

    listLoad.resolve()
    await flushPromises()

    expect(wrapper.element.scrollTop).toBe(0)
  })

  // The list load puts its own copy of each task in the store, where a
  // subscription change lands.
  it('loads the list of the page once when the user moves during its load', async () => {
    taskMap.set(TASK_ID, buildTask())
    taskMap.set(OTHER_TASK_ID, otherTask())
    const listLoad = deferred()
    const loadShots = vi.fn(async () => {
      await listLoad.promise
      taskMap.set(OTHER_TASK_ID, { ...otherTask(), is_subscribed: true })
    })
    const { wrapper, router } = await mountWithActions({ loadShots })
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toContain('SH02')
    window.scrollTo.mockClear()

    listLoad.resolve()
    await flushPromises()

    expect(loadShots).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent(SubscribeButton).props('subscribed')).toBe(
      true
    )
    // Nor scrolls the task shown since.
    expect(window.scrollTo).not.toHaveBeenCalled()
  })

  // The list only brings its own copy of the task: what the user started
  // stays.
  it('keeps the files picked for a comment when the list of the page loads', async () => {
    taskMap.set(TASK_ID, buildTask())
    const listLoad = deferred()
    const windowReset = vi.fn()
    const { wrapper } = await mountWithActions(
      { loadShots: () => listLoad.promise },
      {
        getterOverrides: {
          isCurrentUserProductionManager: () => true,
          taskMap: () => taskMap
        },
        stubs: {
          AddPreviewModal: {
            template: '<div />',
            methods: { reset: windowReset }
          }
        }
      }
    )
    const form = new FormData()
    form.append('file', new File(['frame'], 'sh010.png'))
    wrapper.findComponent(AddComment).vm.$emit('file-drop', [form])
    windowReset.mockClear()

    listLoad.resolve()
    await flushPromises()

    expect(wrapper.findComponent(AddComment).props('previewForms')).toEqual([
      form
    ])
    // Nor the files picked in the window that publishes a revision.
    expect(windowReset).not.toHaveBeenCalled()
  })

  // Reading the task of an asset or a shot loads the list of its page.
  it('loads the list of the page once when reading the task loads it', async () => {
    const loadShots = vi.fn(() => Promise.resolve())
    await mountWithActions(
      { loadTask: () => readTask(buildTask()), loadShots },
      {
        getterOverrides: {
          isShotsLoading: () => false,
          shotsLoadingKey: () => 'production-1/',
          taskMap: () => taskMap
        }
      }
    )

    expect(loadShots).toHaveBeenCalledTimes(1)
  })

  // Zou names the asset type of an asset task, not 'Asset'.
  it('loads the asset list once when reading the task loads it', async () => {
    const loadAssets = vi.fn(() => Promise.resolve())
    await mountWithActions(
      {
        loadTask: () => readTask(buildTask({ entity_type_name: 'Character' })),
        loadAssets
      },
      {
        getterOverrides: {
          isAssetsLoading: () => false,
          assetsLoadingKey: () => 'production-1/',
          taskMap: () => taskMap
        }
      }
    )

    expect(loadAssets).toHaveBeenCalledTimes(1)
  })

  // The read loaded the list long before the Reload, which finds the task in
  // the store.
  it('loads the list of the page again on a reload after a failed read', async () => {
    const loadShots = vi.fn(() => Promise.resolve())
    const { wrapper } = await mountWithActions(
      {
        loadTask: () => readTask(buildTask()),
        loadShots,
        loadTaskComments: vi
          .fn()
          .mockRejectedValueOnce(requestFailure(502))
          .mockResolvedValue()
      },
      {
        getterOverrides: {
          isShotsLoading: () => false,
          shotsLoadingKey: () => 'production-1/',
          taskMap: () => taskMap
        }
      }
    )
    expect(headerTitle(wrapper)).toBe('main.loading_error')

    await reloadButton(wrapper).vm.$emit('click')
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(loadShots).toHaveBeenCalledTimes(2)
  })

  // A failed list load leaves the store with no list for the page.
  it('loads the list of the page again when the one read with the task failed', async () => {
    const loadShots = vi.fn(() => Promise.resolve())
    await mountWithActions(
      { loadTask: () => readTask(buildTask()), loadShots },
      {
        getterOverrides: {
          isShotsLoading: () => false,
          shotsLoadingKey: () => null,
          taskMap: () => taskMap
        }
      }
    )

    expect(loadShots).toHaveBeenCalledTimes(2)
  })

  // A failed load leaves no list for the arrows to walk. The shots, the
  // assets, and the edits answer it with their error flag, which their next
  // load clears.
  const shotsFailingOnCall = failingCall => {
    const isFailed = ref(false)
    const loadShots = vi.fn(() => {
      isFailed.value = loadShots.mock.calls.length === failingCall
      return Promise.resolve()
    })
    const getterOverrides = {
      isShotsLoadingError: () => isFailed.value,
      taskMap: () => taskMap
    }
    return { loadShots, getterOverrides }
  }

  it('loads the shots again on a move after their load failed', async () => {
    taskMap.set(TASK_ID, buildTask())
    taskMap.set(OTHER_TASK_ID, otherTask())
    taskMap.set('task-3', buildTask({ id: 'task-3', entity_name: 'SH03' }))
    const { loadShots, getterOverrides } = shotsFailingOnCall(1)
    const { wrapper, router } = await mountWithActions(
      { loadShots },
      { getterOverrides }
    )

    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toContain('SH02')
    expect(loadShots).toHaveBeenCalledTimes(2)

    await goTo(router, 'task-3')
    expect(headerTitle(wrapper)).toContain('SH03')
    expect(loadShots).toHaveBeenCalledTimes(2)
  })

  // The read of a task out of the store loads the shots with it.
  it('loads the shots again once the read of a task out of the store failed to load them', async () => {
    taskMap.set(TASK_ID, buildTask())
    const { loadShots, getterOverrides } = shotsFailingOnCall(2)
    const { wrapper, router } = await mountWithActions(
      { loadShots, loadTask: () => readTask(otherTask()) },
      { getterOverrides }
    )

    await goTo(router, OTHER_TASK_ID)

    expect(headerTitle(wrapper)).toContain('SH02')
    expect(loadShots).toHaveBeenCalledTimes(3)
  })

  // The sequences and the episodes pass the failure on.
  it('loads the sequences again on a move after their load failed', async () => {
    taskMap.set(TASK_ID, buildTask({ entity_type_name: 'Sequence' }))
    taskMap.set(OTHER_TASK_ID, {
      ...otherTask(),
      entity_type_name: 'Sequence'
    })
    const failure = requestFailure(502)
    const loadSequencesWithTasks = vi
      .fn()
      .mockRejectedValueOnce(failure)
      .mockResolvedValue()
    const { wrapper, router } = await mountWithActions({
      loadSequencesWithTasks
    })
    expect(consoleError.mock.calls).toEqual([[failure]])

    await goTo(router, OTHER_TASK_ID)

    expect(headerTitle(wrapper)).toContain('SH02')
    expect(loadSequencesWithTasks).toHaveBeenCalledTimes(2)
  })

  // Reading an edit task loads the assets, not the edits.
  it('loads the edits of an edit task its read did not load', async () => {
    const loadEdits = vi.fn(() => Promise.resolve())
    await mountWithActions(
      {
        loadTask: () => readTask(buildTask({ entity_type_name: 'Edit' })),
        loadEdits
      },
      {
        getterOverrides: {
          isEditsLoading: () => false,
          editsLoadingKey: () => 'production-1/',
          taskMap: () => taskMap
        }
      }
    )

    expect(loadEdits).toHaveBeenCalledTimes(1)
  })

  // Opened from the list of its page, for instance: a reload brings the tasks
  // created since, which no event announces.
  it.each(['Asset', 'Edit', 'Shot'])(
    'loads again the %s list of a task the store holds',
    async type => {
      taskMap.set(
        TASK_ID,
        buildTask({ entity_type_name: type === 'Asset' ? 'Character' : type })
      )
      const loadList = vi.fn(() => Promise.resolve())
      await mountWithActions(
        { [`load${type}s`]: loadList },
        {
          getterOverrides: {
            [`is${type}sLoading`]: () => false,
            [`${type.toLowerCase()}sLoadingKey`]: () => 'production-1/',
            taskMap: () => taskMap
          }
        }
      )

      expect(loadList).toHaveBeenCalledTimes(1)
    }
  )

  // The plain load of the sequences and of the episodes brings no task: a
  // task opened by its link showed no arrow.
  it.each(['Sequence', 'Episode'])(
    'loads the %s list with the tasks the arrows walk',
    async type => {
      taskMap.set(TASK_ID, buildTask({ entity_type_name: type }))
      const loadList = vi.fn(() => Promise.resolve())
      const loadWithTasks = vi.fn(() => Promise.resolve())
      await mountWithActions(
        { [`load${type}s`]: loadList, [`load${type}sWithTasks`]: loadWithTasks },
        {
          getterOverrides: {
            isSequencesLoading: () => false,
            sequencesLoadingKey: () => 'production-1/',
            taskMap: () => taskMap
          }
        }
      )

      expect(loadWithTasks).toHaveBeenCalledTimes(1)
      expect(loadList).not.toHaveBeenCalled()
    }
  )

  it('leaves the page alone when its list load ends while a newer read runs', async () => {
    taskMap.set(TASK_ID, buildTask())
    const listLoad = deferred()
    const { wrapper, router } = await mountWithActions({
      loadShots: () => listLoad.promise,
      loadTask: () => new Promise(() => {})
    })
    await goTo(router, OTHER_TASK_ID)
    const page = wrapper.html()

    listLoad.resolve()
    await flushPromises()

    expect(wrapper.html()).toBe(page)
  })

  // They act on the task shown before.
  it.each([
    ['edit-comment', wrapper => wrapper.findComponent(EditCommentModal)],
    [
      'delete-comment',
      wrapper =>
        wrapper
          .findAllComponents(DeleteModal)
          .find(modal => modal.props('text') === 'tasks.delete_comment')
    ]
  ])('closes the window of a %s when a move fails', async (event, modal) => {
    taskMap.set(TASK_ID, buildTask())
    const comment = { id: 'comment-1', text: 'v1' }
    const { wrapper, router } = await mountWithActions(
      { loadTask: () => Promise.reject(requestFailure(404)) },
      { comments: [comment] }
    )
    await wrapper.findComponent(Comment).vm.$emit(event, comment)
    expect(modal(wrapper).props('active')).toBe(true)

    await goTo(router, OTHER_TASK_ID)

    expect(headerTitle(wrapper)).toBe('not_found.title')
    expect(modal(wrapper).props('active')).toBe(false)
  })

  it('loads the list of the page once a production change shows the task', async () => {
    const production = ref({
      id: 'production-1',
      team: [],
      task_types: [taskType.id],
      fps: 25
    })
    const loadTask = vi
      .fn()
      .mockRejectedValueOnce(requestFailure(500))
      .mockImplementationOnce(() =>
        readTask(buildTask({ entity_type_name: 'Edit' }))
      )
    const { wrapper, dispatched } = await mountWithActions(
      { loadTask },
      {
        getterOverrides: {
          currentProduction: () => production.value,
          taskMap: () => taskMap
        }
      }
    )
    expect(headerTitle(wrapper)).toBe('main.loading_error')

    production.value = { ...production.value }
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH01')
    expect(dispatched).toContain('loadEdits')
  })

  it('shows the task of the URL when an earlier read fails after it', async () => {
    const firstRead = deferred()
    const failure = requestFailure(404)
    const loadTask = vi.fn(({ taskId }) =>
      taskId === TASK_ID ? firstRead.promise : readTask(otherTask())
    )
    const { wrapper, router } = await mountWithActions({ loadTask })

    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toContain('SH02')

    firstRead.reject(failure)
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH02')
    expect(wrapper.text()).not.toContain('not_found.text')
    expect(consoleError.mock.calls).toEqual([[failure]])
  })

  it('keeps the error of the URL when an earlier read succeeds after it', async () => {
    const firstRead = deferred()
    const loadTask = vi.fn(({ taskId }) =>
      taskId === TASK_ID
        ? firstRead.promise
        : Promise.reject(requestFailure(404))
    )
    const { wrapper, router, dispatched } = await mountWithActions({ loadTask })

    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toBe('not_found.title')

    firstRead.resolve(buildTask())
    await flushPromises()

    expect(headerTitle(wrapper)).toBe('not_found.title')
    // Nor the list of a task left.
    expect(dispatched).not.toContain('loadEpisodes')
  })

  it('shows the task of the URL when an earlier read lands during its list load', async () => {
    taskMap.set(TASK_ID, buildTask())
    const LEFT_TASK_ID = 'task-3'
    const listLoad = deferred()
    // The comments of the task left would answer last.
    const loadTaskComments = vi.fn(({ taskId }) =>
      taskId === LEFT_TASK_ID ? new Promise(() => {}) : Promise.resolve()
    )
    const { wrapper, router, dispatched } = await mountWithActions({
      loadTask: ({ taskId }) =>
        readTask(
          taskId === LEFT_TASK_ID
            ? buildTask({ id: LEFT_TASK_ID, entity_name: 'SH03' })
            : otherTask()
        ),
      loadEpisodes: vi
        .fn()
        .mockReturnValueOnce(listLoad.promise)
        .mockResolvedValue(),
      loadTaskComments
    })
    const shotLoads = () => dispatched.filter(type => type === 'loadShots')

    await goTo(router, LEFT_TASK_ID)
    await goTo(router, OTHER_TASK_ID)
    expect(headerTitle(wrapper)).toContain('SH02')
    const shotLoadCount = shotLoads().length

    listLoad.resolve()
    await flushPromises()

    expect(headerTitle(wrapper)).toContain('SH02')
    expect(loadTaskComments).not.toHaveBeenCalledWith(
      expect.objectContaining({ taskId: LEFT_TASK_ID })
    )
    // Nor the shots of its episode.
    expect(shotLoads()).toHaveLength(shotLoadCount)
  })

  // Read again on another page: left in the store, or out of it.
  it.each([true, false])(
    'keeps the skeleton of a newer load when an earlier one ends (task held: %s)',
    async isTaskHeld => {
      if (isTaskHeld) taskMap.set(TASK_ID, buildTask())
      const commentsLoad = deferred()
      const { wrapper, router } = await mountWithActions({
        loadTask: ({ taskId }) =>
          taskId === TASK_ID ? readTask(buildTask()) : new Promise(() => {}),
        loadTaskComments: vi
          .fn()
          .mockReturnValueOnce(commentsLoad.promise)
          .mockResolvedValue()
      })

      await goTo(router, OTHER_TASK_ID)
      expect(wrapper.findComponent(LinesLoadingSkeleton).exists()).toBe(true)

      commentsLoad.resolve()
      await flushPromises()

      expect(wrapper.findComponent(LinesLoadingSkeleton).exists()).toBe(true)
    }
  )

  it('reads nothing again when only the revision of the URL changes', async () => {
    taskMap.set(TASK_ID, buildTask())
    const loadTaskComments = vi.fn(() => Promise.resolve())
    const { router } = await mountWithActions({ loadTaskComments })

    await router.push({
      name: 'task-preview',
      params: { ...TASK_ROUTE_PARAMS, preview_id: 'preview-2' }
    })
    await flushPromises()

    expect(loadTaskComments).toHaveBeenCalledTimes(1)
  })
})

describe('Task.vue revisions to compare', () => {
  const previewOf = taskId => ({
    id: `preview-${taskId}`,
    revision: 1,
    extension: 'png',
    task_id: taskId
  })
  const listOf = entityId => ({
    [taskType.id]: [{ id: `revision-of-${entityId}` }]
  })
  const tasks = new Map([
    [TASK_ID, buildTask()],
    ['task-2', buildTask({ id: 'task-2', entity_id: 'entity-2' })]
  ])
  // The page asks the player of the revision shown on a file change and on
  // an annotation update.
  const stubs = {
    PreviewPlayer: {
      props: ['entityPreviewFiles', 'lastPreviewFiles'],
      template: '<div />',
      data: () => ({ currentPreview: previewOf(TASK_ID) }),
      methods: {
        displayFirst: () => {},
        displayLast: () => {},
        isValidPreviewModification: () => true,
        loadAnnotation: () => {},
        reloadAnnotations: () => {}
      }
    }
  }
  let actions
  let listed
  let loads
  let page

  const player = () => page.wrapper.findComponent(PreviewPlayer)
  const goTo = taskId =>
    page.router.push({
      name: 'task',
      params: { ...TASK_ROUTE_PARAMS, task_id: taskId }
    })
  // The loads of the comments in the order the page sent them.
  const settle = index => {
    loads[index]()
    return flushPromises()
  }
  const emitCommentDelete = (commentId, taskId) => {
    const [, onCommentDelete] = page.socket.on.mock.calls.find(
      ([event]) => event === 'comment:delete'
    )
    onCommentDelete({ comment_id: commentId, task_id: taskId })
    return flushPromises()
  }
  const reorderFiles = () => {
    player().vm.$emit('previews-order-changed')
    return flushPromises()
  }
  const emitAnnotationUpdate = () => {
    const [, onAnnotationUpdate] = page.socket.on.mock.calls.find(
      ([event]) => event === 'preview-file:annotation-update'
    )
    onAnnotationUpdate({
      preview_file_id: previewOf(TASK_ID).id,
      updated_at: '2026-12-01T10:00:00'
    })
    return flushPromises()
  }
  const addFile = () => {
    player().vm.$emit('add-extra-preview')
    page.wrapper
      .findComponent({ ref: 'add-extra-preview-modal' })
      .vm.$emit('confirm', [])
    return flushPromises()
  }
  const removeFile = async () => {
    player().vm.$emit('remove-extra-preview', { id: 'file-2' })
    await flushPromises()
    page.wrapper
      .findAllComponents(DeleteModal)
      .find(modal => modal.props('active'))
      .vm.$emit('confirm')
    return flushPromises()
  }
  // Sends a change on task-1 and holds its answer, then goes to task-2, of
  // entity-2, until its comments come, and back to task-1 before the
  // comments of task-1 come again. Returns the held answer.
  const sendBeforeBackAndForth = async (action, send) => {
    const answer = {}
    actions[action] = () =>
      new Promise((resolve, reject) => Object.assign(answer, { resolve, reject }))
    await send()
    await goTo('task-2')
    await flushPromises()
    listed.value = { entityId: 'entity-2', list: listOf('entity-2') }
    await settle(1)
    await goTo(TASK_ID)
    await flushPromises()
    return answer
  }
  // Zou answers 404 when the comment, or one of its files, went meanwhile.
  const notFound = () => {
    const failure = Object.assign(new Error('HTTP 404'), { status: 404 })
    markRequestFailure(failure)
    return failure
  }
  const editComment = async () => {
    page.wrapper
      .findComponent(Comment)
      .vm.$emit('edit-comment', comments[TASK_ID][0])
    await flushPromises()
    page.wrapper.findComponent(EditCommentModal).vm.$emit('confirm', {
      id: 'comment-0',
      text: 'v2',
      attachmentFilesToDelete: [],
      newAttachmentFiles: []
    })
    return flushPromises()
  }
  const deleteComment = async () => {
    page.wrapper
      .findComponent(Comment)
      .vm.$emit('delete-comment', comments[TASK_ID][0])
    await flushPromises()
    page.wrapper
      .findAllComponents(DeleteModal)
      .find(modal => modal.props('text') === 'tasks.delete_comment')
      .vm.$emit('confirm')
    return flushPromises()
  }
  // task-2 has one comment more than task-1: a new comment shows.
  const comments = {
    [TASK_ID]: [{ id: 'comment-0', previews: [] }],
    'task-2': [
      { id: 'comment-0', previews: [] },
      { id: 'comment-1', previews: [] }
    ]
  }

  // The page shows task-1, of entity-1, with the revisions of entity-1.
  beforeEach(async () => {
    // The store holds the revisions of one shot at a time.
    listed = shallowRef({ entityId: 'entity-1', list: listOf('entity-1') })
    loads = []
    actions = {
      loadTaskComments: () => new Promise(resolve => loads.push(resolve))
    }
    page = await mountPage({
      actions,
      getterOverrides: {
        getTaskComments: () => taskId => comments[taskId] ?? [],
        getTaskEntityPreviews: () => entityId =>
          listed.value.entityId === entityId ? listed.value.list : {},
        getTaskPreviews: () => taskId => [previewOf(taskId)],
        taskMap: () => tasks
      },
      stubs
    })
    await settle(0)
    expect(player().props('entityPreviewFiles')).toEqual(listOf('entity-1'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  // Back on a task before its comments came: the answer of its first load
  // can bring the revisions of its shot while the page still shows the
  // previews of the task before.
  it('compares the previews shown with the revisions of their shot only', async () => {
    await goTo('task-2')
    await goTo(TASK_ID)
    await goTo('task-2')
    await flushPromises()
    listed.value = { entityId: 'entity-2', list: listOf('entity-2') }
    await settle(1)

    expect(player().props('lastPreviewFiles')).toEqual([previewOf(TASK_ID)])
    expect(player().props('entityPreviewFiles')).toEqual({})

    await settle(3)
    expect(player().props('lastPreviewFiles')).toEqual([previewOf('task-2')])
    expect(player().props('entityPreviewFiles')).toEqual(listOf('entity-2'))
  })

  // The store still holds the revisions of entity-1 until the comments of
  // task-2 come.
  it.each([
    ['a new comment', () => emitCommentNew(page.socket, 'task-2')],
    ['a comment deletion', () => emitCommentDelete('comment-0', TASK_ID)],
    ['a new order of the files', reorderFiles],
    ['an annotation update', emitAnnotationUpdate]
  ])(
    'offers no revisions of the shot left with the previews shown after %s',
    async (_, emit) => {
      await goTo('task-2')
      await flushPromises()

      await emit()

      expect(player().props('lastPreviewFiles')).toEqual([previewOf('task-2')])
      expect(player().props('entityPreviewFiles')).toEqual({})
    }
  )

  it.each([
    ['addition', 'addCommentExtraPreview', addFile],
    ['removal', 'deleteTaskPreview', removeFile]
  ])(
    'offers no revisions of the shot left once the %s of a file sent before a back and forth ends',
    async (_, action, sendFile) => {
      const answer = await sendBeforeBackAndForth(action, sendFile)
      expect(player().props('entityPreviewFiles')).toEqual(listOf('entity-2'))

      answer.resolve()
      await flushPromises()

      expect(player().props('lastPreviewFiles')).toEqual([previewOf(TASK_ID)])
      expect(player().props('entityPreviewFiles')).toEqual({})
    }
  )

  // The page still showed the revisions of task-2.
  it('opens a revision of the task shown once the removal of a file sent before a back and forth ends', async () => {
    const answer = await sendBeforeBackAndForth('deleteTaskPreview', removeFile)

    answer.resolve()
    await flushPromises()

    expect(page.router.currentRoute.value.params).toMatchObject({
      task_id: TASK_ID,
      preview_id: previewOf(TASK_ID).id
    })
  })

  // On the 404, the page reads the comments of task-1 again, and shows its
  // revisions.
  it.each([
    ['edit', 'editTaskComment', editComment],
    ['deletion', 'deleteTaskComment', deleteComment]
  ])(
    'offers no revisions of the shot left once the %s of a comment sent before a back and forth meets a 404',
    async (_, action, send) => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const answer = await sendBeforeBackAndForth(action, send)

      answer.reject(notFound())
      await flushPromises()
      expect(loads).toHaveLength(4)
      await settle(3)

      expect(consoleError).toHaveBeenCalledTimes(1)
      expect(consoleError).toHaveBeenCalledWith(
        expect.objectContaining({ status: 404 })
      )
      expect(player().props('lastPreviewFiles')).toEqual([previewOf(TASK_ID)])
      expect(player().props('entityPreviewFiles')).toEqual({})
    }
  )

  // The previews of task-1 stay until the comments of task-2 come, with the
  // revisions of their shot.
  it('refreshes the revisions of the shot shown while another task loads', async () => {
    await goTo('task-2')
    await flushPromises()

    await emitCommentDelete('comment-elsewhere', 'task-3')

    expect(page.store.dispatch).toHaveBeenCalledWith(
      'refreshTaskEntityPreviewFiles',
      { entityId: 'entity-1', taskId: 'task-3' }
    )
  })
})

describe('Task.vue preview selection', () => {
  // Distinct nested previews make the selected revision observable through
  // the player props.
  const previews = [
    { id: 'preview-3', revision: 3, extension: 'mp4', previews: ['from-3'] },
    { id: 'preview-2', revision: 2, extension: 'mp4', previews: ['from-2'] }
  ]

  const playerPreviews = wrapper =>
    wrapper.findComponent(PreviewPlayer).props('previews')

  const selectPreview = async (router, previewId) => {
    await router.push({
      name: 'task-preview',
      params: { ...TASK_ROUTE_PARAMS, preview_id: previewId }
    })
    await flushPromises()
  }

  // Same as the chevrons: the episode of the task may not be the one of the
  // page, the list the page walks.
  it('keeps the episode of the URL when it switches revision', async () => {
    const { wrapper, router } = await mountPage({
      previews: previews.map(preview => ({ ...preview, task_id: TASK_ID })),
      task: buildTask({ episode_id: 'episode-2' }),
      getterOverrides: {
        currentEpisode: () => ({ id: 'episode-1' }),
        isTVShow: () => true
      }
    })
    await router.push({
      name: 'episode-task',
      params: { ...TASK_ROUTE_PARAMS, episode_id: 'episode-1' }
    })
    await flushPromises()

    await pickInPageList(wrapper, 'preview-2')

    expect(router.currentRoute.value.name).toBe('episode-task-preview')
    expect(router.currentRoute.value.params).toMatchObject({
      episode_id: 'episode-1',
      preview_id: 'preview-2'
    })
  })

  it('keeps the episode of the URL when the player switches revision', async () => {
    const { wrapper, router } = await mountPage({
      previews: previews.map(preview => ({ ...preview, task_id: TASK_ID })),
      task: buildTask({ episode_id: 'episode-2' }),
      getterOverrides: {
        currentEpisode: () => ({ id: 'episode-1' }),
        isTVShow: () => true
      }
    })
    await router.push({
      name: 'episode-task',
      params: { ...TASK_ROUTE_PARAMS, episode_id: 'episode-1' }
    })
    await flushPromises()

    wrapper
      .findComponent(PreviewPlayer)
      .vm.$emit('change-current-preview', { ...previews[1], task_id: TASK_ID })
    await flushPromises()

    expect(router.currentRoute.value.name).toBe('episode-task-preview')
    expect(router.currentRoute.value.params).toMatchObject({
      episode_id: 'episode-1',
      preview_id: 'preview-2'
    })
  })

  // Opened at an address without its episode, the page writes the revision
  // picked at the episode address of its task at once, not in a second step.
  it('writes the revision the player picks at the episode address of its task in one step', async () => {
    const { wrapper, router } = await mountPage({
      previews: previews.map(preview => ({ ...preview, task_id: TASK_ID })),
      getterOverrides: {
        currentEpisode: () => ({ id: 'episode-1' }),
        isTVShow: () => true
      }
    })
    const push = vi.spyOn(router, 'push')

    wrapper
      .findComponent(PreviewPlayer)
      .vm.$emit('change-current-preview', { ...previews[1], task_id: TASK_ID })
    await flushPromises()

    expect(push.mock.calls[0][0]).toMatchObject({
      name: 'episode-task-preview',
      params: { episode_id: 'episode-1', preview_id: 'preview-2' }
    })
  })

  // A link or a Back to a revision of a task the store does not hold: the
  // page still shows the task before while it reads that one.
  it('stays on the revision of the URL while its task loads', async () => {
    const { router } = await mountPage({
      previews,
      actions: { loadTask: () => new Promise(() => {}) }
    })

    await router.push({
      name: 'task-preview',
      params: { ...TASK_ROUTE_PARAMS, task_id: 'task-2', preview_id: 'preview-9' }
    })
    await flushPromises()

    expect(router.currentRoute.value.params).toMatchObject({
      task_id: 'task-2',
      preview_id: 'preview-9'
    })
  })

  // The list keeps the revisions of the task before until the comments of
  // the next one load: one that names no task only changes the player.
  it('changes only the player for a revision of no known task picked while the next task loads', async () => {
    const { wrapper, router } = await mountPage({
      previews,
      actions: {
        loadTaskComments: vi
          .fn()
          .mockResolvedValueOnce()
          .mockReturnValueOnce(new Promise(() => {}))
      },
      getterOverrides: {
        taskMap: () =>
          new Map([
            [TASK_ID, buildTask()],
            ['task-2', buildTask({ id: 'task-2' })]
          ])
      }
    })
    await router.push({
      name: 'task',
      params: { ...TASK_ROUTE_PARAMS, task_id: 'task-2' }
    })
    await flushPromises()

    await pickInPageList(wrapper, 'preview-2')

    expect(router.currentRoute.value.name).toBe('task')
    expect(router.currentRoute.value.params.task_id).toBe('task-2')
    expect(playerPreviews(wrapper)).toEqual(['from-2'])
  })

  // Zou names the task of every revision: one that names none still reaches
  // the URL of the task shown in full.
  it('writes a revision of no known task in the URL of the task shown', async () => {
    const { wrapper, router } = await mountPage({ previews })

    await pickInPageList(wrapper, 'preview-2')

    expect(router.currentRoute.value.name).toBe('task-preview')
    expect(router.currentRoute.value.params.preview_id).toBe('preview-2')
  })

  // Back from a task whose comments still load, to a task the store let go
  // with its production for instance.
  it('stays on the revision of the URL on the way back to a task the store let go', async () => {
    const tasks = new Map([[TASK_ID, buildTask()]])
    const { router } = await mountPage({
      previews,
      previewId: 'preview-2',
      actions: {
        loadTask: ({ taskId }) => {
          if (taskId !== 'task-2') return new Promise(() => {})
          const nextTask = buildTask({ id: 'task-2' })
          tasks.set(nextTask.id, nextTask)
          return Promise.resolve(nextTask)
        },
        loadTaskComments: vi
          .fn()
          .mockResolvedValueOnce()
          .mockReturnValueOnce(new Promise(() => {}))
      },
      getterOverrides: { taskMap: () => tasks }
    })
    await router.push({
      name: 'task',
      params: { ...TASK_ROUTE_PARAMS, task_id: 'task-2' }
    })
    await flushPromises()
    tasks.delete(TASK_ID)

    router.back()
    await flushPromises()

    expect(router.currentRoute.value.params).toMatchObject({
      task_id: TASK_ID,
      preview_id: 'preview-2'
    })
  })

  it('puts the revision picked in the URL once the next task shows', async () => {
    const { wrapper, router } = await mountPage({
      getterOverrides: {
        getTaskPreviews: () => taskId =>
          previews.map(preview => ({ ...preview, task_id: taskId })),
        taskMap: () =>
          new Map([
            [TASK_ID, buildTask()],
            ['task-2', buildTask({ id: 'task-2' })]
          ])
      }
    })
    await router.push({
      name: 'task',
      params: { ...TASK_ROUTE_PARAMS, task_id: 'task-2' }
    })
    await flushPromises()

    await pickInPageList(wrapper, 'preview-2')

    expect(router.currentRoute.value.params).toMatchObject({
      task_id: 'task-2',
      preview_id: 'preview-2'
    })
  })

  it('shows the latest preview when none is selected', async () => {
    const { wrapper } = await mountPage({ previews })
    expect(playerPreviews(wrapper)).toEqual(['from-3'])
  })

  it('shows the preview named by the route', async () => {
    const { wrapper, router } = await mountPage({ previews })
    await selectPreview(router, 'preview-2')
    expect(playerPreviews(wrapper)).toEqual(['from-2'])
  })

  // The task panel opens the page on the revision it shows: no detour
  // through the latest one.
  it('shows the preview its URL names from the first render', async () => {
    const { wrapper } = await mountPage({ previews, previewId: 'preview-2' })
    expect(playerPreviews(wrapper)).toEqual(['from-2'])
  })

  it('falls back to the latest preview when the selected id is unknown', async () => {
    const { wrapper, router } = await mountPage({ previews })
    await selectPreview(router, 'preview-gone')
    // A stale id in the url must not blank the player out.
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)
    expect(playerPreviews(wrapper)).toEqual(['from-3'])
  })

  // The real mutations hold the revisions here: the order of the events of a
  // deletion decides what is left.
  describe('once a comment is deleted', () => {
    const { mutations } = tasksStore

    // Zou names the task of every file of a comment.
    const buildComment = (revision, taskId = TASK_ID) => ({
      id: `comment-${revision}`,
      person: { id: 'user-1', first_name: 'Ann', last_name: 'Lee' },
      person_id: 'user-1',
      previews: [
        { id: `preview-${revision}`, revision, extension: 'png', task_id: taskId }
      ],
      task_status: {}
    })

    const mountOnRevisions = async (revisions, options = {}) => {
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
      const page = await mountPage({
        ...options,
        getterOverrides: {
          ...options.getterOverrides,
          getTaskComment: () => (taskId, commentId) =>
            state.taskComments[taskId]?.find(({ id }) => id === commentId),
          getTaskComments: () => id => state.taskComments[id] ?? [],
          getTaskPreviews: () => id => state.taskPreviews[id] ?? []
        }
      })
      page.store.commit.mockImplementation((type, payload) => {
        if (['ADD_PREVIEW_END', 'REMOVE_TASK_COMMENT'].includes(type)) {
          mutations[type](state, payload)
        }
      })
      return { ...page, state }
    }

    const options = wrapper =>
      revisionTabs(wrapper)
        .props('options')
        .map(({ value }) => value)

    const shownFiles = wrapper => playerPreviews(wrapper).map(({ id }) => id)

    // A comment and its first file, as the events bring them.
    const publish = ({ state, socket }, revision, previewId) => {
      mutations.NEW_TASK_COMMENT_END(state, {
        comment: { ...buildComment(revision), previews: [] },
        taskId: TASK_ID
      })
      const [, onPreviewAdded] = socket.on.mock.calls.find(
        ([event]) => event === 'preview-file:add-file'
      )
      onPreviewAdded({
        task_id: TASK_ID,
        comment_id: `comment-${revision}`,
        preview_file_id: previewId ?? `preview-${revision}`,
        revision,
        extension: 'png',
        status: 'ready'
      })
      return flushPromises()
    }

    const emitDeletion = ({ socket }, revision) => {
      const [, onCommentDelete] = socket.on.mock.calls.find(
        ([event]) => event === 'comment:delete'
      )
      onCommentDelete({ comment_id: `comment-${revision}`, task_id: TASK_ID })
      return flushPromises()
    }

    it('leaves a revision deleted elsewhere', async () => {
      const page = await mountOnRevisions([2, 1])

      await emitDeletion(page, 2)

      expect(options(page.wrapper)).toEqual(['preview-1'])
      expect(shownFiles(page.wrapper)).toEqual(['preview-1'])
    })

    it('keeps the revision of its URL when another one goes', async () => {
      const page = await mountOnRevisions([3, 2, 1], { previewId: 'preview-2' })

      await emitDeletion(page, 3)

      expect(options(page.wrapper)).toEqual(['preview-2', 'preview-1'])
      expect(shownFiles(page.wrapper)).toEqual(['preview-2'])
    })

    it('shows no player once the only revision goes', async () => {
      const page = await mountOnRevisions([1])

      await emitDeletion(page, 1)

      expect(page.wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
    })

    // The comparison of the player lists the revisions of the other tasks of
    // the entity too.
    it('refreshes the revisions compared once a comment goes on another task', async () => {
      const page = await mountOnRevisions([2, 1])
      const [, onCommentDelete] = page.socket.on.mock.calls.find(
        ([event]) => event === 'comment:delete'
      )

      onCommentDelete({ comment_id: 'comment-elsewhere', task_id: 'task-2' })
      await flushPromises()

      expect(page.store.dispatch).toHaveBeenCalledWith(
        'refreshTaskEntityPreviewFiles',
        { entityId: buildTask().entity_id, taskId: 'task-2' }
      )
    })

    it('refreshes nothing for a comment of its own task', async () => {
      const page = await mountOnRevisions([2, 1])
      const [, onCommentDelete] = page.socket.on.mock.calls.find(
        ([event]) => event === 'comment:delete'
      )

      await emitDeletion(page, 2)
      onCommentDelete({ comment_id: 'comment-unknown', task_id: TASK_ID })
      await flushPromises()

      expect(page.dispatched).not.toContain('refreshTaskEntityPreviewFiles')
    })

    // The options go by number, the list by date of publication.
    it('names the revision it shows when a lower number came last', async () => {
      const { wrapper } = await mountOnRevisions([3, 5])

      expect(shownFiles(wrapper)).toEqual(['preview-3'])
      expect(revisionTabs(wrapper).props('modelValue')).toBe('preview-3')
    })

    it('names the revision it shows from a URL naming one gone', async () => {
      const page = await mountOnRevisions([3, 5, 1], {
        previewId: 'preview-1'
      })

      await emitDeletion(page, 1)

      expect(shownFiles(page.wrapper)).toEqual(['preview-3'])
      expect(revisionTabs(page.wrapper).props('modelValue')).toBe('preview-3')
    })

    it('opens the revision picked in its list', async () => {
      const page = await mountOnRevisions([2, 1])

      await pickInPageList(page.wrapper, 'preview-1')

      expect(shownFiles(page.wrapper)).toEqual(['preview-1'])
      expect(page.router.currentRoute.value.params.preview_id).toBe('preview-1')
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

      // The page shows the last file of the revision once the upload ends.
      const stubs = {
        PreviewPlayer: {
          props: ['previews'],
          template: '<div />',
          methods: { displayLast: () => {}, focus: () => {} }
        }
      }

      // The trash shows the first file of the revision before it removes one.
      const trashStubs = {
        PreviewPlayer: {
          ...stubs.PreviewPlayer,
          methods: { ...stubs.PreviewPlayer.methods, displayFirst: () => {} }
        }
      }

      it('adds a file to the revision it opened on, once a new one is published', async () => {
        const page = await mountOnRevisions([2, 1], { stubs })
        page.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

        await publish(page, 3)
        await confirmExtraFile(page.wrapper)

        expect(page.store.dispatch).toHaveBeenCalledWith(
          'addCommentExtraPreview',
          expect.objectContaining({
            commentId: 'comment-2',
            previewId: 'preview-2'
          })
        )
      })

      it('removes a file from the revision it opened on, once a new one is published', async () => {
        const page = await mountOnRevisions([2, 1], { stubs: trashStubs })
        page.wrapper
          .findComponent(PreviewPlayer)
          .vm.$emit('remove-extra-preview', { id: 'preview-2' })
        await flushPromises()

        await publish(page, 3)
        expect(shownFiles(page.wrapper)).toEqual(['preview-3'])
        page.wrapper
          .findAllComponents(DeleteModal)
          .find(modal => modal.props('active'))
          .vm.$emit('confirm')
        await flushPromises()

        expect(page.store.dispatch).toHaveBeenCalledWith('deleteTaskPreview', {
          taskId: TASK_ID,
          commentId: 'comment-2',
          previewId: 'preview-2'
        })
      })

      // The revision keeps its first file.
      it('opens the first revision once the trash of a file answers', async () => {
        const page = await mountOnRevisions([2, 1], { stubs: trashStubs })
        page.wrapper
          .findComponent(PreviewPlayer)
          .vm.$emit('remove-extra-preview', { id: 'file-2' })
        await flushPromises()

        page.wrapper
          .findAllComponents(DeleteModal)
          .find(modal => modal.props('active'))
          .vm.$emit('confirm')
        await flushPromises()

        expect(page.router.currentRoute.value.params.preview_id).toBe('preview-2')
      })

      it('adds a file to no other revision once its own goes', async () => {
        const page = await mountOnRevisions([2, 1], { stubs })
        page.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

        await emitDeletion(page, 2)
        await confirmExtraFile(page.wrapper)

        expect(page.store.dispatch).toHaveBeenCalledWith(
          'addCommentExtraPreview',
          expect.objectContaining({
            commentId: undefined,
            previewId: 'preview-2'
          })
        )
      })

      // The way back in the browser leaves the modal open.
      it('adds a file to the revision it opened on once the task changes', async () => {
        const otherTask = buildTask({ id: 'task-2' })
        const page = await mountOnRevisions([2, 1], {
          stubs,
          getterOverrides: {
            taskMap: () =>
              new Map([
                [TASK_ID, buildTask()],
                [otherTask.id, otherTask]
              ])
          }
        })
        mutations.LOAD_TASK_COMMENTS_END(page.state, {
          taskId: otherTask.id,
          comments: [buildComment(5, otherTask.id)]
        })
        page.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

        await page.router.push({
          name: 'task',
          params: { ...TASK_ROUTE_PARAMS, task_id: otherTask.id }
        })
        await flushPromises()
        await confirmExtraFile(page.wrapper)

        expect(page.store.dispatch).toHaveBeenCalledWith(
          'addCommentExtraPreview',
          expect.objectContaining({
            taskId: TASK_ID,
            commentId: 'comment-2',
            previewId: 'preview-2'
          })
        )
        // A file of the previous task leaves the page as it is.
        expect(shownFiles(page.wrapper)).toEqual(['preview-5'])
      })

      // The trash can take the only file during the upload of another one.
      it('shows a file that starts over a revision the trash emptied', async () => {
        const page = await mountOnRevisions([1], { stubs })
        page.wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')
        page.store.dispatch.mockImplementation(async type => {
          if (type !== 'addCommentExtraPreview') return
          mutations.DELETE_PREVIEW_END(page.state, {
            taskId: TASK_ID,
            previewId: 'preview-1'
          })
          mutations.ADD_PREVIEW_END(page.state, {
            preview: { id: 'preview-1b', revision: 1, extension: 'png' },
            taskId: TASK_ID,
            commentId: 'comment-1',
            comment: page.state.taskComments[TASK_ID][0]
          })
        })

        await confirmExtraFile(page.wrapper)

        expect(shownFiles(page.wrapper)).toEqual(['preview-1b'])
      })

      it('tells a trash Zou refuses once the only revision went', async () => {
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const page = await mountOnRevisions([1])
        page.wrapper
          .findComponent(PreviewPlayer)
          .vm.$emit('remove-extra-preview', { id: 'preview-1' })
        await flushPromises()
        const refusal = new Error('Not Found')
        page.store.dispatch.mockImplementation(type =>
          type === 'deleteTaskPreview'
            ? Promise.reject(refusal)
            : Promise.resolve()
        )
        await emitDeletion(page, 1)

        const modal = page.wrapper
          .findAllComponents(DeleteModal)
          .find(deleteModal => deleteModal.props('active'))
        modal.vm.$emit('confirm')
        await flushPromises()

        expect(consoleError).toHaveBeenCalledWith(refusal)
        expect(modal.props('isLoading')).toBe(false)
        expect(modal.props('isError')).toBe(true)
        consoleError.mockRestore()
      })

      // The page shows the revisions of the previous task until the comments
      // of the next one load: the "+" and the trash sent the next task there,
      // with no comment, and Zou refused them.
      describe('on a revision of the previous task', () => {
        const nextTask = buildTask({ id: 'task-2' })

        // The page moves on to the next task, whose comments load until
        // `endCommentsLoad` runs. `beforeMove` acts on the previous task. A
        // next task out of the store reads first, then the list of its page,
        // which never comes here.
        const mountAndMoveOn = async (
          pageStubs,
          beforeMove = () => {},
          { isNextTaskInStore = true, previewId } = {}
        ) => {
          const tasks = new Map([[TASK_ID, buildTask()]])
          if (isNextTaskInStore) tasks.set(nextTask.id, nextTask)
          const page = await mountOnRevisions([2, 1], {
            previewId,
            stubs: pageStubs,
            getterOverrides: { taskMap: () => tasks }
          })
          beforeMove(page, tasks)
          let endLoad
          page.store.dispatch.mockImplementation(type => {
            if (type === 'loadTaskComments') {
              return new Promise(resolve => {
                endLoad = resolve
              })
            }
            if (!isNextTaskInStore && type === 'loadTask') {
              return Promise.resolve(nextTask)
            }
            if (!isNextTaskInStore && type === 'loadEpisodes') {
              return new Promise(() => {})
            }
            return Promise.resolve()
          })
          await page.router.push({
            name: 'task',
            params: { ...TASK_ROUTE_PARAMS, task_id: nextTask.id }
          })
          await flushPromises()
          const endCommentsLoad = async () => {
            mutations.LOAD_TASK_COMMENTS_END(page.state, {
              taskId: nextTask.id,
              comments: [buildComment(5, nextTask.id)]
            })
            endLoad()
            await flushPromises()
          }
          return { ...page, endCommentsLoad }
        }

        const openExtraFileModal = ({ wrapper }) =>
          wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')

        it.each([
          ['opened before the move', true, false],
          ['opened before the move, confirmed once the next task loads', true, true],
          ['opened on it', false, false],
          ['opened on it, confirmed once the next task loads', false, true]
        ])(
          'adds a file to it from a modal %s',
          async (_, isOpenedBeforeMove, isConfirmedOnceLoaded) => {
            const page = await mountAndMoveOn(stubs, page => {
              if (isOpenedBeforeMove) openExtraFileModal(page)
            })
            expect(shownFiles(page.wrapper)).toEqual(['preview-2'])
            if (!isOpenedBeforeMove) openExtraFileModal(page)
            if (isConfirmedOnceLoaded) {
              await page.endCommentsLoad()
              expect(shownFiles(page.wrapper)).toEqual(['preview-5'])
            }
            await confirmExtraFile(page.wrapper)

            expect(page.store.dispatch).toHaveBeenCalledWith(
              'addCommentExtraPreview',
              expect.objectContaining({
                taskId: TASK_ID,
                commentId: 'comment-2',
                previewId: 'preview-2'
              })
            )
            // A file of the previous task leaves the page as it is.
            expect(shownFiles(page.wrapper)).toEqual(
              isConfirmedOnceLoaded ? ['preview-5'] : ['preview-2']
            )
          }
        )

        // The page shows the latest revision of the previous task meanwhile.
        it('adds a file to the older revision it opened on', async () => {
          const page = await mountAndMoveOn(stubs, openExtraFileModal, {
            previewId: 'preview-1'
          })
          expect(shownFiles(page.wrapper)).toEqual(['preview-2'])

          await confirmExtraFile(page.wrapper)

          expect(page.store.dispatch).toHaveBeenCalledWith(
            'addCommentExtraPreview',
            expect.objectContaining({
              taskId: TASK_ID,
              commentId: 'comment-1',
              previewId: 'preview-1'
            })
          )
        })

        // The way back to another production, for one: the page keeps the
        // previous task until the next one reads, while its URL names the
        // next one already.
        describe('with the next task out of the store', () => {
          const moveOutOfStore = pageStubs =>
            mountAndMoveOn(pageStubs, undefined, { isNextTaskInStore: false })

          it('adds a file to it and leaves the page as it is', async () => {
            const displayLast = vi.fn()
            const page = await moveOutOfStore({
              PreviewPlayer: {
                ...stubs.PreviewPlayer,
                methods: { ...stubs.PreviewPlayer.methods, displayLast }
              }
            })
            expect(shownFiles(page.wrapper)).toEqual(['preview-2'])
            openExtraFileModal(page)

            // The player shows the last file once a timer runs.
            vi.useFakeTimers({ toFake: ['setTimeout'] })
            try {
              await confirmExtraFile(page.wrapper)
              vi.runAllTimers()
            } finally {
              vi.useRealTimers()
            }

            expect(page.store.dispatch).toHaveBeenCalledWith(
              'addCommentExtraPreview',
              expect.objectContaining({
                taskId: TASK_ID,
                commentId: 'comment-2',
                previewId: 'preview-2'
              })
            )
            expect(page.wrapper.findComponent(PreviewPlayer).exists()).toBe(true)
            expect(shownFiles(page.wrapper)).toEqual(['preview-2'])
            expect(displayLast).not.toHaveBeenCalled()
          })

          it('removes a file of it and leaves the page and its URL as they are', async () => {
            const page = await moveOutOfStore(trashStubs)
            page.wrapper
              .findComponent(PreviewPlayer)
              .vm.$emit('remove-extra-preview', { id: 'preview-2' })
            await flushPromises()

            page.wrapper
              .findAllComponents(DeleteModal)
              .find(modal => modal.props('active'))
              .vm.$emit('confirm')
            await flushPromises()

            expect(page.store.dispatch).toHaveBeenCalledWith('deleteTaskPreview', {
              taskId: TASK_ID,
              commentId: 'comment-2',
              previewId: 'preview-2'
            })
            expect(page.router.currentRoute.value.params).toEqual({
              ...TASK_ROUTE_PARAMS,
              task_id: nextTask.id
            })
            expect(shownFiles(page.wrapper)).toEqual(['preview-2'])
          })

          // The list of the next task drops the previous one from the store:
          // the way back to it during the comments of the next one reads it
          // again, while `task` still holds the next one.
          const goBackDuringLoad = async pageStubs => {
            const tasks = new Map([[TASK_ID, buildTask()]])
            const page = await mountOnRevisions([2, 1], {
              stubs: pageStubs,
              getterOverrides: { taskMap: () => tasks }
            })
            page.store.dispatch.mockImplementation((type, payload) => {
              if (type === 'loadTask') {
                return payload.taskId === nextTask.id
                  ? Promise.resolve(nextTask)
                  : new Promise(() => {})
              }
              if (type === 'loadShots') {
                tasks.delete(TASK_ID)
                tasks.set(nextTask.id, nextTask)
              }
              if (type === 'loadTaskComments') return new Promise(() => {})
              return Promise.resolve()
            })
            await page.router.push({
              name: 'task',
              params: { ...TASK_ROUTE_PARAMS, task_id: nextTask.id }
            })
            await flushPromises()
            await page.router.push({ name: 'task', params: TASK_ROUTE_PARAMS })
            await flushPromises()
            return page
          }

          it('removes a file of it back on it, and keeps the URL on it', async () => {
            const page = await goBackDuringLoad(trashStubs)
            expect(shownFiles(page.wrapper)).toEqual(['preview-2'])
            page.wrapper
              .findComponent(PreviewPlayer)
              .vm.$emit('remove-extra-preview', { id: 'preview-2' })
            await flushPromises()

            page.wrapper
              .findAllComponents(DeleteModal)
              .find(modal => modal.props('active'))
              .vm.$emit('confirm')
            await flushPromises()

            expect(page.store.dispatch).toHaveBeenCalledWith('deleteTaskPreview', {
              taskId: TASK_ID,
              commentId: 'comment-2',
              previewId: 'preview-2'
            })
            expect(page.router.currentRoute.value.params).toEqual(
              TASK_ROUTE_PARAMS
            )
          })

          it('adds a file to it back on it, and leaves the page as it is', async () => {
            const displayLast = vi.fn()
            const page = await goBackDuringLoad({
              PreviewPlayer: {
                ...stubs.PreviewPlayer,
                methods: { ...stubs.PreviewPlayer.methods, displayLast }
              }
            })
            openExtraFileModal(page)

            vi.useFakeTimers({ toFake: ['setTimeout'] })
            try {
              await confirmExtraFile(page.wrapper)
              vi.runAllTimers()
            } finally {
              vi.useRealTimers()
            }

            expect(page.store.dispatch).toHaveBeenCalledWith(
              'addCommentExtraPreview',
              expect.objectContaining({
                taskId: TASK_ID,
                commentId: 'comment-2',
                previewId: 'preview-2'
              })
            )
            expect(displayLast).not.toHaveBeenCalled()
          })
        })

        // A change of production, for one, drops it from the store.
        it('adds a file to it once the store dropped its task', async () => {
          const page = await mountAndMoveOn(stubs, (page, tasks) => {
            openExtraFileModal(page)
            tasks.delete(TASK_ID)
          })
          expect(shownFiles(page.wrapper)).toEqual(['preview-2'])

          await confirmExtraFile(page.wrapper)

          expect(page.store.dispatch).toHaveBeenCalledWith(
            'addCommentExtraPreview',
            expect.objectContaining({
              taskId: TASK_ID,
              commentId: 'comment-2',
              previewId: 'preview-2'
            })
          )
        })

        // The URL keeps naming the task shown, never a revision of another.
        it.each([
          ['while it shows', false],
          ['once the next task loads', true]
        ])(
          'removes a file of it confirmed %s',
          async (_, isConfirmedOnceLoaded) => {
            const page = await mountAndMoveOn(trashStubs)
            expect(shownFiles(page.wrapper)).toEqual(['preview-2'])
            page.wrapper
              .findComponent(PreviewPlayer)
              .vm.$emit('remove-extra-preview', { id: 'preview-2' })
            await flushPromises()
            if (isConfirmedOnceLoaded) await page.endCommentsLoad()

            page.wrapper
              .findAllComponents(DeleteModal)
              .find(modal => modal.props('active'))
              .vm.$emit('confirm')
            await flushPromises()

            expect(page.store.dispatch).toHaveBeenCalledWith(
              'deleteTaskPreview',
              { taskId: TASK_ID, commentId: 'comment-2', previewId: 'preview-2' }
            )
            expect(page.router.currentRoute.value.params).toEqual({
              ...TASK_ROUTE_PARAMS,
              task_id: nextTask.id
            })
            expect(shownFiles(page.wrapper)).toEqual(
              isConfirmedOnceLoaded ? ['preview-5'] : ['preview-2']
            )
          }
        )

        // A file added since stays out of the list of its comment: the trash
        // finds the comment by the revision it shows.
        it('removes a file added since from the comment of its revision', async () => {
          const page = await mountAndMoveOn(trashStubs)
          page.wrapper
            .findComponent(PreviewPlayer)
            .vm.$emit('remove-extra-preview', { id: 'preview-2b' })
          await flushPromises()

          page.wrapper
            .findAllComponents(DeleteModal)
            .find(modal => modal.props('active'))
            .vm.$emit('confirm')
          await flushPromises()

          expect(page.store.dispatch).toHaveBeenCalledWith('deleteTaskPreview', {
            taskId: TASK_ID,
            commentId: 'comment-2',
            previewId: 'preview-2b'
          })
        })
      })
    })

    // Zou sends the event before it answers the request: the local stack gave
    // that order on every run, nothing says a production server does.
    describe.each([
      ['the event comes first', true],
      ['the answer comes first', false]
    ])('deleted from the page, %s', (_, isEventFirst) => {
      const deleteFromPage = async (page, revision) => {
        const { state, store, wrapper } = page
        store.dispatch.mockImplementation(async (type, payload) => {
          if (type !== 'deleteTaskComment') return
          if (isEventFirst) await emitDeletion(page, revision)
          mutations.DELETE_COMMENT_END(state, {
            taskId: TASK_ID,
            commentId: payload.commentId,
            taskStatusMap: new Map(),
            todoStatus: {}
          })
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

      it('moves to the latest revision from its URL', async () => {
        const page = await mountOnRevisions([2, 1], { previewId: 'preview-2' })

        await deleteFromPage(page, 2)

        expect(options(page.wrapper)).toEqual(['preview-1'])
        expect(shownFiles(page.wrapper)).toEqual(['preview-1'])
      })

      it('stays on the older revision its URL names', async () => {
        const page = await mountOnRevisions([3, 2, 1], {
          previewId: 'preview-1'
        })

        await deleteFromPage(page, 3)

        expect(options(page.wrapper)).toEqual(['preview-2', 'preview-1'])
        expect(shownFiles(page.wrapper)).toEqual(['preview-1'])
        expect(page.router.currentRoute.value.params.preview_id).toBe(
          'preview-1'
        )
      })

      // Nobody picked the revision left: the next publication shows.
      it.each([
        ['without a revision', undefined],
        ['naming the revision that goes', 'preview-2']
      ])('shows the next publication from a URL %s', async (_, previewId) => {
        const page = await mountOnRevisions([2, 1], { previewId })

        await deleteFromPage(page, 2)
        await publish(page, 2, 'preview-2-again')

        expect(options(page.wrapper)).toEqual(['preview-2-again', 'preview-1'])
        expect(shownFiles(page.wrapper)).toEqual(['preview-2-again'])
        expect(revisionTabs(page.wrapper).props('modelValue')).toBe(
          'preview-2-again'
        )
      })
    })
  })
})

describe('Task.vue timecode navigation', () => {
  const previews = [
    { id: 'preview-2', revision: 2, extension: 'mp4' },
    { id: 'preview-1', revision: 1, extension: 'mp4' }
  ]
  const comments = [{ id: 'comment-1', text: 'v1 00:04.00 (100)' }]

  it('opens the preview the timecode names', async () => {
    const { wrapper, router } = await mountPage({
      comments,
      previews: previews.map(preview => ({ ...preview, task_id: TASK_ID }))
    })
    await clickTimeCode(wrapper, '1')
    expect(router.currentRoute.value.params.preview_id).toBe('preview-1')
  })

  it('ignores a timecode whose revision is gone', async () => {
    const { wrapper, router } = await mountPage({ comments, previews })
    // The revision is parsed out of the raw comment text, so it can name a
    // revision that was deleted or never existed.
    await clickTimeCode(wrapper, '9')
    expect(router.currentRoute.value.name).toBe('task')
  })
})

// The page keeps the comments and revisions of the task shown until the
// comments of the next task load: its time codes, its revision list, and the
// list of the player in full screen still pick among them.
describe('Task.vue revision picked while the next task loads', () => {
  const NEXT_TASK_ID = 'task-2'
  // Zou names the task of each revision.
  const previews = [
    { id: 'preview-2', revision: 2, extension: 'mp4', task_id: TASK_ID },
    { id: 'preview-1', revision: 1, extension: 'mp4', task_id: TASK_ID }
  ]
  const comments = [{ id: 'comment-1', text: 'v1 00:04.00 (100)' }]
  // The revisions the store keeps for the next task from an earlier visit: a
  // production change empties its task map only, and a new comment brings no
  // revision.
  const nextTaskPreviews = [
    {
      id: 'preview-9',
      revision: 2,
      extension: 'mp4',
      previews: ['from-9'],
      task_id: NEXT_TASK_ID
    },
    {
      id: 'preview-8',
      revision: 1,
      extension: 'mp4',
      previews: ['from-8'],
      task_id: NEXT_TASK_ID
    }
  ]

  // The comments of the task shown load, then those of the next task hang.
  const commentsOfNextTaskHang = () =>
    vi
      .fn()
      .mockResolvedValue()
      .mockResolvedValueOnce()
      .mockReturnValueOnce(new Promise(() => {}))

  const bothTasks = () =>
    new Map([
      [TASK_ID, buildTask()],
      [NEXT_TASK_ID, buildTask({ id: NEXT_TASK_ID })]
    ])

  const goTo = async (router, params) => {
    await router.push({
      name: 'task',
      params: { ...TASK_ROUTE_PARAMS, ...params }
    })
    await flushPromises()
  }

  // The list of revisions of the player in full screen.
  const pickInPlayer = async (wrapper, preview) => {
    wrapper
      .findComponent(PreviewPlayer)
      .vm.$emit('change-current-preview', preview)
    await flushPromises()
  }

  it('opens a time code of the task before on that task', async () => {
    const { wrapper, router } = await mountPage({
      comments,
      previews,
      actions: { loadTaskComments: commentsOfNextTaskHang() },
      getterOverrides: { taskMap: bothTasks }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })

    await clickTimeCode(wrapper, '1')

    expect(router.currentRoute.value.name).toBe('task-preview')
    expect(router.currentRoute.value.params).toMatchObject({
      task_id: TASK_ID,
      preview_id: 'preview-1'
    })
  })

  // A link to a task of another episode, which the store does not hold: the
  // header keeps the task before while the page reads that one.
  it('opens a time code of the task before under its own episode', async () => {
    const { wrapper, router } = await mountPage({
      comments,
      previews,
      episodeId: 'episode-1',
      actions: { loadTask: () => new Promise(() => {}) },
      getterOverrides: {
        currentEpisode: () => ({ id: 'episode-1' }),
        isTVShow: () => true
      }
    })
    await router.push({
      name: 'episode-task',
      params: {
        ...TASK_ROUTE_PARAMS,
        episode_id: 'episode-2',
        task_id: NEXT_TASK_ID
      }
    })
    await flushPromises()

    await clickTimeCode(wrapper, '1')

    expect(router.currentRoute.value.name).toBe('episode-task-preview')
    expect(router.currentRoute.value.params).toMatchObject({
      episode_id: 'episode-1',
      task_id: TASK_ID,
      preview_id: 'preview-1'
    })
  })

  // A link to a task of another production: the store lets go of the task
  // shown, read like the next one.
  it('opens a revision of the task before in its own production', async () => {
    const tasks = new Map()
    const { wrapper, router } = await mountPage({
      previews,
      actions: {
        loadTask: ({ taskId }) => {
          const task =
            taskId === TASK_ID
              ? buildTask()
              : buildTask({ id: taskId, project_id: 'production-2' })
          tasks.set(task.id, task)
          return Promise.resolve(task)
        },
        loadTaskComments: commentsOfNextTaskHang()
      },
      getterOverrides: { taskMap: () => tasks }
    })
    tasks.clear()
    await goTo(router, {
      production_id: 'production-2',
      task_id: NEXT_TASK_ID
    })

    await pickInPlayer(wrapper, previews[1])

    expect(router.currentRoute.value.params).toMatchObject({
      production_id: 'production-1',
      task_id: TASK_ID,
      preview_id: 'preview-1'
    })
  })

  // Back from a task whose comments still load, to a task the store let go:
  // the header shows the task left while the page reads that one.
  it('stays on the task of the URL on the way back to a task the store let go', async () => {
    const tasks = new Map([[TASK_ID, buildTask()]])
    const { wrapper, router } = await mountPage({
      previews,
      previewId: 'preview-2',
      actions: {
        loadTask: ({ taskId }) => {
          if (taskId !== NEXT_TASK_ID) return new Promise(() => {})
          const nextTask = buildTask({ id: NEXT_TASK_ID })
          tasks.set(nextTask.id, nextTask)
          return Promise.resolve(nextTask)
        },
        loadTaskComments: commentsOfNextTaskHang()
      },
      getterOverrides: { taskMap: () => tasks }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })
    tasks.delete(TASK_ID)
    router.back()
    await flushPromises()

    await pickInPlayer(wrapper, previews[1])

    expect(router.currentRoute.value.params).toMatchObject({
      task_id: TASK_ID,
      preview_id: 'preview-1'
    })
  })

  // Back to a task the store holds, from the next one shown in full: the
  // header shows the task of the Back at once, the lists keep those of the
  // task left until its comments load.
  it('opens a revision of the task left on that task while a Back loads the task before', async () => {
    const { wrapper, router } = await mountPage({
      actions: {
        loadTaskComments: vi
          .fn()
          .mockResolvedValue()
          .mockResolvedValueOnce()
          .mockResolvedValueOnce()
          .mockReturnValueOnce(new Promise(() => {}))
      },
      getterOverrides: {
        getTaskPreviews: () => taskId =>
          taskId === NEXT_TASK_ID ? nextTaskPreviews : previews,
        taskMap: bothTasks
      }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })
    router.back()
    await flushPromises()

    await pickInPlayer(wrapper, nextTaskPreviews[1])

    expect(router.currentRoute.value.params).toMatchObject({
      task_id: NEXT_TASK_ID,
      preview_id: 'preview-8'
    })
  })

  // A new comment on the next task lists the revisions the store kept for
  // it, before its comments load.
  it('opens a revision of the next task on that task', async () => {
    const { wrapper, router, socket } = await mountPage({
      actions: { loadTaskComments: commentsOfNextTaskHang() },
      getterOverrides: {
        getTaskComments: () => taskId =>
          taskId === NEXT_TASK_ID ? comments : [],
        getTaskPreviews: () => taskId =>
          taskId === NEXT_TASK_ID ? nextTaskPreviews : previews,
        taskMap: bothTasks
      }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })
    await emitCommentNew(socket, NEXT_TASK_ID)

    await pickInPlayer(wrapper, nextTaskPreviews[1])

    expect(router.currentRoute.value.params).toMatchObject({
      task_id: NEXT_TASK_ID,
      preview_id: 'preview-8'
    })
  })

  it('opens a revision of the task before picked in the list of the page on that task', async () => {
    const { wrapper, router } = await mountPage({
      previews,
      actions: { loadTaskComments: commentsOfNextTaskHang() },
      getterOverrides: { taskMap: bothTasks }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })

    await pickInPageList(wrapper, 'preview-1')

    expect(router.currentRoute.value.name).toBe('task-preview')
    expect(router.currentRoute.value.params).toMatchObject({
      task_id: TASK_ID,
      preview_id: 'preview-1'
    })
  })

  // A task the store does not hold reads while the header keeps the task
  // before. Reordering the files of a revision meanwhile reads again the
  // revisions the store kept for the task of the URL.
  it('opens a revision of the next task listed under the task before on that task', async () => {
    const { wrapper, router } = await mountPage({
      previews,
      actions: { loadTask: () => new Promise(() => {}) },
      getterOverrides: {
        getTaskPreviews: () => taskId =>
          taskId === NEXT_TASK_ID ? nextTaskPreviews : previews
      }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })
    wrapper.findComponent(PreviewPlayer).vm.$emit('previews-order-changed')
    await flushPromises()

    await pickInPlayer(wrapper, nextTaskPreviews[1])

    expect(router.currentRoute.value.name).toBe('task-preview')
    expect(router.currentRoute.value.params).toMatchObject({
      task_id: NEXT_TASK_ID,
      preview_id: 'preview-8'
    })
    expect(wrapper.findComponent(PreviewPlayer).props('previews')).toEqual([
      'from-8'
    ])
  })

  // Back to the task shown while the comments of the next one still load,
  // once a new comment listed the revisions the store kept for the next one.
  // That one never showed in full: the page has no address for it.
  it('keeps out of the URL a revision a new comment listed for the task left, on the way back', async () => {
    const { wrapper, router, socket } = await mountPage({
      actions: {
        loadTaskComments: vi
          .fn()
          .mockResolvedValue()
          .mockResolvedValueOnce()
          .mockReturnValueOnce(new Promise(() => {}))
          .mockReturnValueOnce(new Promise(() => {}))
      },
      getterOverrides: {
        getTaskComments: () => taskId =>
          taskId === NEXT_TASK_ID ? comments : [],
        getTaskPreviews: () => taskId =>
          taskId === NEXT_TASK_ID ? nextTaskPreviews : previews,
        taskMap: bothTasks
      }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })
    await emitCommentNew(socket, NEXT_TASK_ID)
    router.back()
    await flushPromises()

    await pickInPlayer(wrapper, nextTaskPreviews[1])

    expect(router.currentRoute.value.name).toBe('task')
    expect(router.currentRoute.value.params.task_id).toBe(TASK_ID)
    expect(wrapper.findComponent(PreviewPlayer).props('previews')).toEqual([
      'from-8'
    ])
  })

  // The URL of a task may change its episode after the load, with no new
  // load. Back to it from a task of another production, its current URL wins
  // over the one it loaded under.
  it('opens a revision of the task of the URL under the episode of its URL', async () => {
    const tasks = new Map([[TASK_ID, buildTask()]])
    const { wrapper, router } = await mountPage({
      previews,
      episodeId: 'episode-1',
      actions: {
        loadTask: ({ taskId }) => {
          if (taskId !== NEXT_TASK_ID) return new Promise(() => {})
          const nextTask = buildTask({ id: taskId, project_id: 'production-2' })
          tasks.set(nextTask.id, nextTask)
          return Promise.resolve(nextTask)
        },
        loadTaskComments: commentsOfNextTaskHang()
      },
      getterOverrides: {
        currentEpisode: () => ({ id: 'episode-1' }),
        isTVShow: () => true,
        taskMap: () => tasks
      }
    })
    const episodeTask = params =>
      router.push({ name: 'episode-task', params: { ...TASK_ROUTE_PARAMS, ...params } })
    await episodeTask({ episode_id: 'episode-2' })
    await flushPromises()
    tasks.delete(TASK_ID)
    await episodeTask({
      episode_id: 'episode-3',
      production_id: 'production-2',
      task_id: NEXT_TASK_ID
    })
    await flushPromises()
    router.back()
    await flushPromises()

    await pickInPlayer(wrapper, previews[1])

    expect(router.currentRoute.value.name).toBe('episode-task-preview')
    expect(router.currentRoute.value.params).toMatchObject({
      episode_id: 'episode-2',
      task_id: TASK_ID,
      preview_id: 'preview-1'
    })
  })

  // A click on the revision shown closes the list.
  it('stays on the next task when the revision shown is picked again in the list of the page', async () => {
    const { wrapper, router } = await mountPage({
      previews,
      actions: { loadTaskComments: commentsOfNextTaskHang() },
      getterOverrides: { taskMap: bothTasks }
    })
    await goTo(router, { task_id: NEXT_TASK_ID })

    await pickInPageList(wrapper, 'preview-2')

    expect(router.currentRoute.value.name).toBe('task')
    expect(router.currentRoute.value.params.task_id).toBe(NEXT_TASK_ID)
  })
})

describe('Task.vue comment events', () => {
  const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
  const comment = { id: 'comment-1', text: 'v1', previews: [] }

  it('mounts the player once a comment brings the first preview', async () => {
    // The store replaces its lists when the comment lands, and the page
    // notices the new length.
    let storeComments = []
    let storePreviews = []
    const { wrapper, socket } = await mountPage({
      getterOverrides: {
        getTaskComments: () => () => storeComments,
        getTaskPreviews: () => () => storePreviews
      }
    })
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)

    storeComments = [comment]
    storePreviews = previews
    await emitCommentNew(socket, TASK_ID)

    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)
  })

  it('keeps the player unmounted while the task is still loading', async () => {
    // The store keeps the lists of a task viewed earlier (a side panel, a
    // previous visit): the player must not mount on them against a null
    // task, its render throws on the task's production.
    const { wrapper, socket } = await mountPage({
      comments: [comment],
      previews,
      pendingTaskLoad: true
    })
    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)

    await emitCommentNew(socket, TASK_ID)

    expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
  })

  // App.vue reloads the comment of a task the event names. Older Zou
  // versions leave the task out of the preview events.
  describe('comment:update', () => {
    const emitCommentUpdate = (socket, eventData) => {
      const [, onCommentUpdate] = socket.on.mock.calls.find(
        ([event]) => event === 'comment:update'
      )
      onCommentUpdate(eventData)
    }
    const reloads = store =>
      store.dispatch.mock.calls.filter(([type]) => type === 'loadComment')

    it('reloads a comment it shows when the event names no task', async () => {
      const { socket, store } = await mountPage({ comments: [comment] })
      emitCommentUpdate(socket, { comment_id: comment.id })
      expect(reloads(store)).toEqual([
        ['loadComment', { commentId: comment.id }]
      ])
    })

    it('leaves to App.vue a comment whose task the event names', async () => {
      const { socket, store } = await mountPage({ comments: [comment] })
      emitCommentUpdate(socket, { comment_id: comment.id, task_id: TASK_ID })
      expect(reloads(store)).toEqual([])
    })

    it('leaves alone the comments it does not show', async () => {
      const { socket, store } = await mountPage({ comments: [comment] })
      emitCommentUpdate(socket, { comment_id: 'comment-of-another-task' })
      expect(reloads(store)).toEqual([])
    })

    it('leaves a bug in the reload to Sentry', async () => {
      const bug = new TypeError('Cannot read properties of undefined')
      const { socket, store } = await mountPage({ comments: [comment] })
      store.dispatch.mockImplementation(type =>
        type === 'loadComment' ? Promise.reject(bug) : Promise.resolve()
      )

      const rejections = await recordUnhandledRejections(() =>
        emitCommentUpdate(socket, { comment_id: comment.id })
      )

      expect(rejections).toEqual([bug])
    })
  })

  // The panel the player holds for its full screen comments gets the same
  // events as the page.
  describe('comment:acknowledge', () => {
    const TEAMMATE_ID = 'person-2'

    it.each([
      ['comment:acknowledge', [], [TEAMMATE_ID]],
      ['comment:unacknowledge', [TEAMMATE_ID], []]
    ])(
      'applies a %s of a teammate once, however many panels get it',
      async (event, acknowledgements, expected) => {
        const acknowledged = { ...comment, acknowledgements }
        const { socket, store } = await mountPage({
          comments: [acknowledged],
          getterOverrides: {
            personMap: () => new Map([[TEAMMATE_ID, { id: TEAMMATE_ID }]])
          }
        })
        // The toggle of the ACK_COMMENT mutation.
        store.commit.mockImplementation((type, payload) => {
          if (type === 'ACK_COMMENT') {
            const { user } = payload
            acknowledged.acknowledgements =
              acknowledged.acknowledgements.includes(user.id)
                ? acknowledged.acknowledgements.filter(id => id !== user.id)
                : [...acknowledged.acknowledgements, user.id]
          }
        })
        const [, handler] = socket.on.mock.calls.find(
          ([name]) => name === event
        )

        handler({ comment_id: acknowledged.id, person_id: TEAMMATE_ID })
        handler({ comment_id: acknowledged.id, person_id: TEAMMATE_ID })

        expect(acknowledged.acknowledgements).toEqual(expected)
      }
    )
  })
})

describe('Task.vue comment actions', () => {
  const comments = [
    { id: 'comment-1', text: 'v1' },
    { id: 'comment-2', text: 'v2' }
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
    ['toggle-for-client', 'toggleCommentForClient'],
    ['toggle-draft', 'toggleCommentDraft']
  ])('logs a failed %s', async (event, action) => {
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => {})
    const error = new Error('Request has been terminated')
    const { wrapper, store } = await mountPage({ comments })
    store.dispatch.mockImplementation(type =>
      type === action ? Promise.reject(error) : Promise.resolve()
    )

    emitOn(wrapper, comments[0], event)
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith(action, comments[0])
    expect(consoleError).toHaveBeenCalledWith(error)
  })

  it('flags the comment whose action failed', async () => {
    const { wrapper, store } = await mountPage({ comments })
    await failAck(wrapper, store, comments[1])
    expect(actionErrors(wrapper)).toEqual([false, true])
  })

  it('clears the flag on the next action', async () => {
    const { wrapper, store } = await mountPage({ comments })
    await failAck(wrapper, store, comments[1])

    emitOn(wrapper, comments[0], 'pin-comment')
    await flushPromises()

    expect(actionErrors(wrapper)).toEqual([false, false])
  })

  it('clears the flag when the page shows another task', async () => {
    const task = buildTask()
    const otherTask = buildTask({ id: 'task-2' })
    const { wrapper, store, router } = await mountPage({
      task,
      comments,
      // The stubbed getter hands the same comments to the other task.
      getterOverrides: {
        taskMap: () =>
          new Map([
            [task.id, task],
            [otherTask.id, otherTask]
          ])
      }
    })
    await failAck(wrapper, store, comments[1])

    await router.push({
      name: 'task',
      params: { ...TASK_ROUTE_PARAMS, task_id: otherTask.id }
    })
    await flushPromises()

    expect(actionErrors(wrapper)).toEqual([false, false])
  })
})

describe('Task.vue comment edits', () => {
  // The window of another comment can open while the first one saves.
  it('saves the attachments of an edit on the comment it opened on', async () => {
    const first = { id: 'comment-1', text: 'v1' }
    const second = { id: 'comment-2', text: 'v2' }
    let releaseDeletion = null
    const { wrapper, store } = await mountPage({
      comments: [first, second],
      actions: {
        deleteAttachment: vi
          .fn()
          .mockImplementationOnce(
            () =>
              new Promise(resolve => {
                releaseDeletion = resolve
              })
          )
          .mockResolvedValue()
      }
    })
    const editOn = comment =>
      wrapper
        .findAllComponents(Comment)
        .find(component => component.props('comment').id === comment.id)
        .vm.$emit('edit-comment', comment)
    const attachments = [{ id: 'attachment-1' }, { id: 'attachment-2' }]
    const file = new File(['frame'], 'ref.png')
    editOn(first)
    await flushPromises()
    wrapper.findComponent(EditCommentModal).vm.$emit('confirm', {
      ...first,
      text: 'v1 bis',
      attachmentFilesToDelete: attachments,
      newAttachmentFiles: [file]
    })
    await flushPromises()
    wrapper.findComponent(EditCommentModal).vm.$emit('cancel')
    editOn(second)
    await flushPromises()

    releaseDeletion()
    await flushPromises()

    attachments.forEach(attachment => {
      expect(store.dispatch).toHaveBeenCalledWith('deleteAttachment', {
        attachment,
        comment: first
      })
    })
    expect(store.dispatch).toHaveBeenCalledWith('addAttachmentToComment', {
      comment: first,
      files: [file]
    })
  })
})

// A save that fails once its window is closed sets the error of that window:
// the next opening starts without it.
describe('Task.vue window errors', () => {
  const file = {
    id: 'preview-1',
    task_id: TASK_ID,
    revision: 1,
    extension: 'png'
  }
  const comment = { id: 'comment-1', text: 'v1', previews: [file] }
  const deletion = text => wrapper =>
    wrapper
      .findAllComponents(DeleteModal)
      .find(modal => modal.props('text') === text)
  const extraFile = () => {
    const form = new FormData()
    form.append('file', new File(['frame'], 'sh010-alt.png'))
    return form
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it.each([
    {
      name: 'comment edit',
      action: 'editTaskComment',
      open: wrapper =>
        wrapper.findComponent(Comment).vm.$emit('edit-comment', comment),
      modal: wrapper => wrapper.findComponent(EditCommentModal),
      confirm: modal => modal.vm.$emit('confirm', { ...comment, text: 'v2' })
    },
    {
      name: 'comment deletion',
      action: 'deleteTaskComment',
      open: wrapper =>
        wrapper.findComponent(Comment).vm.$emit('delete-comment', comment),
      modal: deletion('tasks.delete_comment'),
      confirm: modal => modal.vm.$emit('confirm')
    },
    {
      name: 'revision file upload',
      action: 'addCommentExtraPreview',
      open: wrapper =>
        wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview'),
      modal: wrapper => wrapper.findComponent({ ref: 'add-extra-preview-modal' }),
      confirm: modal => modal.vm.$emit('confirm', [extraFile()])
    },
    {
      name: 'revision file removal',
      action: 'deleteTaskPreview',
      open: wrapper =>
        wrapper
          .findComponent(PreviewPlayer)
          .vm.$emit('remove-extra-preview', { id: 'preview-1' }),
      modal: deletion('tasks.delete_preview'),
      confirm: modal => modal.vm.$emit('confirm')
    }
  ])(
    'opens the $name window without the error of a save that failed after it closed',
    async ({ action, open, modal, confirm }) => {
      const failure = new Error('Bad Gateway')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      let fail = null
      const { wrapper } = await mountPage({
        comments: [comment],
        previews: [{ ...file, previews: [file] }],
        actions: {
          [action]: () =>
            new Promise((resolve, reject) => {
              fail = reject
            })
        },
        stubs: {
          AddPreviewModal: {
            props: ['active', 'isError', 'isLoading'],
            template: '<div />',
            methods: { reset: () => {} }
          },
          PreviewPlayer: {
            props: ['previews'],
            template: '<div />',
            methods: {
              displayFirst: () => {},
              displayLast: () => {},
              focus: () => {}
            }
          }
        }
      })
      open(wrapper)
      await flushPromises()
      confirm(modal(wrapper))
      await flushPromises()
      modal(wrapper).vm.$emit('cancel')
      await flushPromises()

      fail(failure)
      await flushPromises()
      open(wrapper)
      await flushPromises()

      expect(consoleError).toHaveBeenCalledWith(failure)
      expect(modal(wrapper).props('active')).toBe(true)
      expect(modal(wrapper).props('isError')).toBe(false)
    }
  )

  it('opens the revision file upload window without the name of a picture refused after it closed', async () => {
    const failure = Object.assign(new Error('BAD REQUEST'), {
      status: 400,
      body: { message: 'Uploaded file is not a readable picture.' },
      uploadFileName: 'sh010-alt.png'
    })
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let fail = null
    const { wrapper } = await mountPage({
      comments: [comment],
      previews: [{ ...file, previews: [file] }],
      actions: {
        addCommentExtraPreview: () =>
          new Promise((resolve, reject) => {
            fail = reject
          })
      },
      stubs: {
        AddPreviewModal: {
          props: ['active', 'unreadablePictureName'],
          template: '<div />',
          methods: { reset: () => {} }
        },
        PreviewPlayer: {
          props: ['previews'],
          template: '<div />',
          methods: {
            displayFirst: () => {},
            displayLast: () => {},
            focus: () => {}
          }
        }
      }
    })
    const open = () =>
      wrapper.findComponent(PreviewPlayer).vm.$emit('add-extra-preview')
    const modal = () => wrapper.findComponent({ ref: 'add-extra-preview-modal' })
    open()
    await flushPromises()
    modal().vm.$emit('confirm', [extraFile()])
    await flushPromises()
    modal().vm.$emit('cancel')
    await flushPromises()

    fail(failure)
    await flushPromises()
    expect(modal().props('unreadablePictureName')).toBe('sh010-alt.png')
    open()
    await flushPromises()

    expect(modal().props('active')).toBe(true)
    expect(modal().props('unreadablePictureName')).toBe('')
  })
})

// Another session deletes the comment, or moves it to another task, while
// its edit window is open.
describe('Task.vue edit of a comment that leaves the task', () => {
  const comments = [
    { id: 'comment-1', text: 'v1', previews: [] },
    { id: 'comment-2', text: 'v1', previews: [] }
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
    const page = await mountPage({
      getterOverrides: { getTaskComments: () => () => listed }
    })
    openEdit(page.wrapper, comments[0])
    await flushPromises()
    return page
  }

  const modal = wrapper => wrapper.findComponent(EditCommentModal)

  const emitDeletion = async (socket, commentId) => {
    const [, onCommentDelete] = socket.on.mock.calls.find(
      ([event]) => event === 'comment:delete'
    )
    onCommentDelete({ comment_id: commentId, task_id: TASK_ID })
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
      text: 'v2',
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
      entityId: 'entity-1',
      withEntityPreviews: false
    })
    expect(store.dispatch).toHaveBeenCalledWith(
      'refreshTaskEntityPreviewFiles',
      { entityId: 'entity-1', taskId: TASK_ID }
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

    expect(
      store.dispatch.mock.calls.map(([type]) => type)
    ).not.toContain('loadTaskComments')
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

  // A 404 for a file of the comment removed meanwhile, for instance.
  it('judges the comment on its task when the page shows another one by the answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper, store, router } = await mountPage({
      getterOverrides: {
        getTaskComments: () => taskId => (taskId === TASK_ID ? comments : []),
        taskMap: () =>
          new Map([
            [TASK_ID, buildTask()],
            ['task-2', buildTask({ id: 'task-2' })]
          ])
      }
    })
    openEdit(wrapper, comments[0])
    await flushPromises()
    const held = holdSave(store, comments)
    await save(wrapper)
    await goToTask(router, 'task-2')
    store.dispatch.mockClear()

    held.fail(requestFailure(404))
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
      taskId: TASK_ID,
      entityId: 'entity-1',
      withEntityPreviews: false
    })
    expect(store.dispatch.mock.calls.map(([type]) => type)).not.toContain(
      'refreshTaskEntityPreviewFiles'
    )
    expect(modal(wrapper).props()).toMatchObject({
      isDeleted: false,
      isError: true
    })
  })

  describe('when the page shows another task by the end of the reload', () => {
    const nextComment = { id: 'comment-3', text: 'v1', previews: [] }
    // The comments of each task, as a load lists them.
    let commentsByTask = {}
    // The store holds the revisions of the shot of the saved task.
    const entityPreviews = { [taskType.id]: [{ id: 'revision-of-entity-1' }] }

    // Zou answers the save with a 404, and the reload of the comments of
    // the saved task when the test says so. The saved task has the given
    // revisions.
    const mountSaving = async ({ previews = [] } = {}) => {
      commentsByTask = { [TASK_ID]: comments, 'task-2': [nextComment] }
      const page = await mountPage({
        getterOverrides: {
          getTaskComments: () => taskId => commentsByTask[taskId] ?? [],
          getTaskEntityPreviews: () => entityId =>
            entityId === 'entity-1' ? entityPreviews : {},
          getTaskPreviews: () => taskId => (taskId === TASK_ID ? previews : []),
          taskMap: () =>
            new Map([
              [TASK_ID, buildTask()],
              ['task-2', buildTask({ id: 'task-2' })]
            ])
        }
      })
      openEdit(page.wrapper, comments[0])
      await flushPromises()
      const reload = {}
      page.store.dispatch.mockImplementation((type, payload) => {
        if (type === 'editTaskComment') {
          return Promise.reject(requestFailure(404))
        }
        // A task the store lacks never comes.
        if (type === 'loadTask') return new Promise(() => {})
        if (type === 'loadTaskComments' && payload.taskId === TASK_ID) {
          return new Promise(resolve => {
            reload.end = () => {
              commentsByTask[TASK_ID] = [comments[1]]
              resolve()
            }
          })
        }
        return Promise.resolve()
      })
      await save(page.wrapper)
      return { ...page, reload }
    }

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    it('leaves the comments of that task', async () => {
      const { wrapper, router, reload } = await mountSaving()
      await goToTask(router, 'task-2')
      expect(shownComments(wrapper)).toEqual(['comment-3'])

      reload.end()
      await flushPromises()

      expect(shownComments(wrapper)).toEqual(['comment-3'])
    })

    // The page reads a task the store lacks before it shows it.
    it('shows the comments of the saved task while the next one loads', async () => {
      const { wrapper, router, reload } = await mountSaving()
      await goToTask(router, 'task-3')

      reload.end()
      await flushPromises()

      expect(shownComments(wrapper)).toEqual(['comment-2'])
    })

    // Its URL names the next task already, which the store lacks.
    it('keeps the player of the saved task while the next one loads', async () => {
      const file = { id: 'preview-1', task_id: TASK_ID, revision: 1, extension: 'png' }
      const { wrapper, router, reload, store } = await mountSaving({
        previews: [{ ...file, previews: [file] }]
      })
      await goToTask(router, 'task-3')

      reload.end()
      await flushPromises()

      expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(true)
      expect(
        wrapper.findComponent(PreviewPlayer).props('entityPreviewFiles')
      ).toEqual(entityPreviews)
      expect(store.dispatch).toHaveBeenCalledWith('refreshTaskEntityPreviewFiles', {
        entityId: 'entity-1',
        taskId: TASK_ID
      })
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

// Another session deletes the comment while its deletion window is open.
describe('Task.vue deletion of a comment deleted meanwhile', () => {
  const comments = [
    { id: 'comment-1', text: 'v1', previews: [] },
    { id: 'comment-2', text: 'v1', previews: [] }
  ]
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
    const page = await mountPage({
      getterOverrides: { getTaskComments: () => () => listed }
    })
    await openDeletion(page.wrapper, comments[0])
    return page
  }

  const modal = wrapper =>
    wrapper
      .findAllComponents(DeleteModal)
      .find(component => component.props('text') === 'tasks.delete_comment')

  // Zou answers the deletion with this failure; a load of the comments then
  // lists those given, or fails with the given error. The calls of the
  // mount, which loads the comments too, are left out.
  const answerDeletion = (store, failure, { reloaded = comments, reload } = {}) => {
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

  // Zou answers the deletion when the test says so; a load of the comments
  // then lists those given.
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
      entityId: 'entity-1',
      withEntityPreviews: false
    })
    expect(store.dispatch).toHaveBeenCalledWith(
      'refreshTaskEntityPreviewFiles',
      { entityId: 'entity-1', taskId: TASK_ID }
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

    expect(
      store.dispatch.mock.calls.map(([type]) => type)
    ).not.toContain('loadTaskComments')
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

  it('judges the comment on its task when the page shows another one by the answer', async () => {
    const { wrapper, store, router } = await mountPage({
      getterOverrides: {
        getTaskComments: () => taskId => (taskId === TASK_ID ? comments : []),
        taskMap: () =>
          new Map([
            [TASK_ID, buildTask()],
            ['task-2', buildTask({ id: 'task-2' })]
          ])
      }
    })
    await openDeletion(wrapper, comments[0])
    const held = holdDeletion(store, comments)
    await confirm(wrapper)
    await goToTask(router, 'task-2')
    store.dispatch.mockClear()

    held.fail(requestFailure(404))
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('loadTaskComments', {
      taskId: TASK_ID,
      entityId: 'entity-1',
      withEntityPreviews: false
    })
    expect(store.dispatch.mock.calls.map(([type]) => type)).not.toContain(
      'refreshTaskEntityPreviewFiles'
    )
    expect(modal(wrapper).props()).toMatchObject({
      isError: true,
      isLoading: false
    })
  })
})

describe('Task.vue publishing', () => {
  const previewForm = name => {
    const form = new FormData()
    form.append('file', new File(['frame'], name))
    return form
  }

  const mountCommentingPage = async (options = {}) => {
    const reset = vi.fn()
    const mounted = await mountPage({
      ...options,
      getterOverrides: {
        isCurrentUserProductionManager: () => true,
        ...options.getterOverrides
      },
      stubs: {
        AddComment: {
          props: ['previewForms'],
          template: '<div />',
          methods: { focus: () => {}, reset }
        },
        ...options.stubs
      }
    })
    return { ...mounted, reset }
  }

  const commentBox = wrapper => wrapper.findComponent(AddComment)

  it('publishes the files of its comment box with the comment', async () => {
    const { wrapper, store } = await mountCommentingPage()
    const form = previewForm('sh010.mp4')

    commentBox(wrapper).vm.$emit('file-drop', [form])
    commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith(
      'commentTaskWithPreview',
      expect.objectContaining({ taskId: TASK_ID, forms: [form] })
    )
  })

  // The extra preview modal may upload at the same time.
  it('clears the progress of the published files only', async () => {
    const { wrapper, store } = await mountCommentingPage()

    commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
    commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
    await flushPromises()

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

  const postComment = async wrapper => {
    commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
    await flushPromises()
  }

  const publishedFiles = store =>
    store.dispatch.mock.calls
      .find(([type]) => type === 'commentTaskWithPreview')[1]
      .forms.map(form => form.get('file').name)

  it('publishes every file dropped in its comment box', async () => {
    const { wrapper, store } = await mountCommentingPage()

    commentBox(wrapper).vm.$emit('file-drop', [
      previewForm('sh010.mp4'),
      previewForm('sh010.png')
    ])
    commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010-alt.png')])
    await postComment(wrapper)

    expect(publishedFiles(store)).toEqual([
      'sh010.mp4',
      'sh010.png',
      'sh010-alt.png'
    ])
  })

  it('lets its preview modal pick several files', async () => {
    const { wrapper } = await mountCommentingPage({
      stubs: { AddPreviewModal: AddPreviewModalStub }
    })
    expect(previewModal(wrapper).props('isMultiple')).toBe(true)
  })

  // Zou refuses a second file in a revision when the production allows one.
  describe('in a production allowing one file per revision', () => {
    const mountSingleFilePage = (options = {}) =>
      mountCommentingPage({
        ...options,
        getterOverrides: {
          productionMap: () =>
            new Map([
              ['production-1', { fps: 30, is_single_preview_per_revision: true }]
            ])
        }
      })

    it('publishes the first file of a drop of several', async () => {
      const { wrapper, store } = await mountSingleFilePage()

      commentBox(wrapper).vm.$emit('file-drop', [
        previewForm('sh010.mp4'),
        previewForm('sh010.png')
      ])
      await postComment(wrapper)

      expect(publishedFiles(store)).toEqual(['sh010.mp4'])
    })

    it('replaces the file of its comment box with the one dropped next', async () => {
      const { wrapper, store } = await mountSingleFilePage()

      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010-v2.mp4')])
      await postComment(wrapper)

      expect(publishedFiles(store)).toEqual(['sh010-v2.mp4'])
    })

    it('replaces the file of its comment box with the one its modal picked', async () => {
      const { wrapper, store } = await mountSingleFilePage()

      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
      previewModal(wrapper).vm.$emit('confirm', [previewForm('sh010-v2.mp4')])
      await postComment(wrapper)

      expect(publishedFiles(store)).toEqual(['sh010-v2.mp4'])
    })

    // A drop of text or of a link holds no file.
    it('keeps the file of its comment box on a drop without any', async () => {
      const { wrapper, store } = await mountSingleFilePage()

      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
      commentBox(wrapper).vm.$emit('file-drop', [])
      await postComment(wrapper)

      expect(publishedFiles(store)).toEqual(['sh010.mp4'])
    })

    it('lets its preview modal pick one file only', async () => {
      const { wrapper } = await mountSingleFilePage({
        stubs: { AddPreviewModal: AddPreviewModalStub }
      })
      expect(previewModal(wrapper).props('isMultiple')).toBe(false)
    })
  })

  it('keeps the files of its comment box when a comment is deleted', async () => {
    const comment = { id: 'comment-1', text: 'v1' }
    const { wrapper, store } = await mountCommentingPage({
      comments: [comment]
    })
    const form = previewForm('sh010.mp4')
    commentBox(wrapper).vm.$emit('file-drop', [form])
    wrapper.findComponent(Comment).vm.$emit('delete-comment', comment)
    await flushPromises()

    wrapper
      .findAllComponents(DeleteModal)
      .find(modal => modal.props('active'))
      .vm.$emit('confirm')
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('deleteTaskComment', {
      taskId: TASK_ID,
      commentId: comment.id
    })
    expect(commentBox(wrapper).props('previewForms')).toEqual([form])
  })

  // Deleted by the user or a colleague: nothing failed, and the files can go
  // with another comment.
  it('stops without an error once the comment it publishes is deleted', async () => {
    const { wrapper, store, reset } = await mountCommentingPage()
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
    commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
    await flushPromises()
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
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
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
    const publish = async wrapper => {
      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.png')])
      commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
      await flushPromises()
    }

    let consoleError = null

    beforeEach(() => {
      consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => consoleError.mockRestore())

    it('names the file it cannot read as a picture', async () => {
      const { wrapper, store } = await mountCommentingPage()
      const err = unreadable()
      failOn(store, 'commentTaskWithPreview', err)

      await publish(wrapper)

      expect(consoleError).toHaveBeenCalledWith(err)
      expect(commentBox(wrapper).vm.$attrs).toMatchObject({
        'is-error': false,
        'unreadable-picture-name': 'sh010.png'
      })
    })

    it('keeps the general message for another refusal', async () => {
      const { wrapper, store } = await mountCommentingPage()
      failOn(store, 'commentTaskWithPreview', refusal(413, ''))

      await publish(wrapper)

      expect(commentBox(wrapper).vm.$attrs).toMatchObject({
        'is-error': true,
        'unreadable-picture-name': ''
      })
    })

    it('names the extra file it cannot read as a picture', async () => {
      const { wrapper, store } = await mountCommentingPage()
      failOn(store, 'addCommentExtraPreview', unreadable())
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

    // The comment box of the next task holds none of the files refused.
    it.each([
      ['a picture it cannot read', unreadable],
      ['the retake limit', () => refusal(400, 'No more retakes allowed')],
      ['another refusal', () => refusal(413, '')]
    ])('leaves the error of %s behind on another task', async (_, failure) => {
      const task = buildTask()
      const otherTask = buildTask({ id: 'task-2' })
      const { wrapper, store, router } = await mountCommentingPage({
        task,
        getterOverrides: {
          taskMap: () =>
            new Map([
              [task.id, task],
              [otherTask.id, otherTask]
            ])
        }
      })
      failOn(store, 'commentTaskWithPreview', failure())
      await publish(wrapper)

      await router.push({
        name: 'task',
        params: { ...TASK_ROUTE_PARAMS, task_id: otherTask.id }
      })
      await flushPromises()

      expect(commentBox(wrapper).vm.$attrs).toMatchObject({
        'is-error': false,
        'is-max-retakes-error': false,
        'unreadable-picture-name': ''
      })
    })

    // A publication that fails after the move has no other place to show its
    // error.
    it('shows the error of a publication that fails once the page shows another task', async () => {
      const task = buildTask()
      const otherTask = buildTask({ id: 'task-2' })
      const { wrapper, store, router } = await mountCommentingPage({
        task,
        getterOverrides: {
          taskMap: () =>
            new Map([
              [task.id, task],
              [otherTask.id, otherTask]
            ])
        }
      })
      let fail = null
      store.dispatch.mockImplementation(type =>
        type === 'commentTaskWithPreview'
          ? new Promise((resolve, reject) => {
              fail = reject
            })
          : Promise.resolve()
      )
      await publish(wrapper)

      await router.push({
        name: 'task',
        params: { ...TASK_ROUTE_PARAMS, task_id: otherTask.id }
      })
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

    // The real mutations hold the comments, and the comment shows at once,
    // as the comment actions of the store do.
    describe('while its card shows', () => {
      const { mutations } = tasksStore

      const buildComment = (id, createdAt) => ({
        id,
        created_at: createdAt,
        person: { id: 'user-1', first_name: 'Ann', last_name: 'Lee' },
        person_id: 'user-1',
        previews: [],
        task_status: {}
      })
      const firstComment = () =>
        buildComment('comment-1', '2026-01-01T10:00:00')
      const OTHER_TASK = buildTask({ id: 'task-2', entity_name: 'SH02' })

      const mountOnStore = async () => {
        const state = reactive({
          taskComments: {},
          taskEntityPreviews: {},
          taskMap: new Map(),
          taskPreviews: {}
        })
        mutations.LOAD_TASK_COMMENTS_END(state, {
          taskId: TASK_ID,
          comments: [firstComment()]
        })
        mutations.LOAD_TASK_COMMENTS_END(state, {
          taskId: OTHER_TASK.id,
          comments: [buildComment('comment-9', '2026-01-01T09:00:00')]
        })
        const answers = []
        const page = await mountCommentingPage({
          actions: {
            commentTask: ({ taskId }) => {
              const pending = {
                ...buildComment(
                  `pending-${answers.length + 1}`,
                  `2026-01-0${answers.length + 2}T10:00:00`
                ),
                isPending: true
              }
              mutations.NEW_TASK_COMMENT_END(state, {
                comment: pending,
                taskId
              })
              return new Promise((resolve, reject) => {
                // A refusal takes the card back before the page hears of it.
                answers.push(err => {
                  mutations.REMOVE_PENDING_COMMENT(state, {
                    taskId,
                    commentId: pending.id
                  })
                  reject(err)
                })
              })
            }
          },
          getterOverrides: {
            getTaskComments: () => id => state.taskComments[id] ?? [],
            getTaskPreviews: () => id => state.taskPreviews[id] ?? [],
            taskMap: () =>
              new Map([
                [TASK_ID, buildTask()],
                [OTHER_TASK.id, OTHER_TASK]
              ])
          }
        })
        return { ...page, state, answers }
      }

      const post = async wrapper => {
        commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
        await flushPromises()
      }

      const shownComments = wrapper =>
        wrapper
          .findAllComponents(Comment)
          .map(component => component.props('comment').id)

      const shownComment = (wrapper, id) =>
        wrapper
          .findAllComponents(Comment)
          .map(component => component.props('comment'))
          .find(comment => comment.id === id)

      // The task panel of the player in full screen reads the comments again
      // when it opens: the store then holds them in a new list.
      it('drops it once the comments were read again', async () => {
        const { wrapper, state, answers } = await mountOnStore()
        await post(wrapper)
        const shownBefore = shownComment(wrapper, 'comment-1')
        mutations.LOAD_TASK_COMMENTS_END(state, {
          taskId: TASK_ID,
          comments: [firstComment()]
        })
        expect(shownComments(wrapper)).toEqual(['pending-1', 'comment-1'])
        const err = refusal(400, '')

        answers[0](err)
        await flushPromises()

        expect(consoleError).toHaveBeenCalledWith(err)
        expect(shownComments(wrapper)).toEqual(['comment-1'])
        // Its comments share their revisions with the player.
        expect(shownComment(wrapper, 'comment-1')).toBe(shownBefore)
      })

      it('keeps the cards the store still lists', async () => {
        const { wrapper, state, answers } = await mountOnStore()
        await post(wrapper)
        await post(wrapper)
        mutations.LOAD_TASK_COMMENTS_END(state, {
          taskId: TASK_ID,
          comments: [firstComment()]
        })
        const err = refusal(400, '')

        answers[0](err)
        await flushPromises()

        expect(consoleError).toHaveBeenCalledWith(err)
        expect(shownComments(wrapper)).toEqual(['pending-2', 'comment-1'])
      })

      it('shows the card of the next comment', async () => {
        const { wrapper, answers } = await mountOnStore()
        await post(wrapper)
        const err = refusal(400, '')
        answers[0](err)
        await flushPromises()
        expect(consoleError).toHaveBeenCalledWith(err)
        expect(shownComments(wrapper)).toEqual(['comment-1'])

        await post(wrapper)

        expect(shownComments(wrapper)).toEqual(['pending-2', 'comment-1'])
      })

      it('leaves alone the comments of the task shown since', async () => {
        const { wrapper, router, answers } = await mountOnStore()
        await post(wrapper)
        await router.push({
          name: 'task',
          params: { ...TASK_ROUTE_PARAMS, task_id: OTHER_TASK.id }
        })
        await flushPromises()
        const err = refusal(400, '')
        answers[0](err)
        await flushPromises()
        expect(consoleError).toHaveBeenCalledWith(err)
        expect(shownComments(wrapper)).toEqual(['comment-9'])

        await post(wrapper)

        expect(shownComments(wrapper)).toEqual(['pending-2', 'comment-9'])
      })
    })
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
      const { wrapper, store } = await mountCommentingPage({ previews })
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
      const { wrapper } = await mountCommentingPage({
        getterOverrides: { uploadProgress: () => uploadProgress }
      })

      expect(extraModal(wrapper).vm.$attrs['upload-progress']).toEqual(
        uploadProgress
      )
    })

    it('keeps the comment box files once the extra preview is added', async () => {
      const { wrapper, store } = await mountCommentingPage()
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
      const { wrapper, store } = await mountCommentingPage()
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

    // The upload can end once the page shows a task without previews, and
    // so without a player.
    it('adds an extra preview once the page left its player', async () => {
      const task = buildTask()
      const otherTask = buildTask({ id: 'task-2' })
      const previews = [
        { id: 'preview-1', revision: 1, extension: 'mp4', previews: [] }
      ]
      const { wrapper, store, router } = await mountCommentingPage({
        task,
        getterOverrides: {
          getTaskPreviews: () => taskId =>
            taskId === task.id ? previews : [],
          taskMap: () =>
            new Map([
              [task.id, task],
              [otherTask.id, otherTask]
            ])
        }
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

      extraModal(wrapper).vm.$emit('confirm', [previewForm('sh010-alt.png')])
      await router.push({
        name: 'task',
        params: { ...TASK_ROUTE_PARAMS, task_id: otherTask.id }
      })
      await flushPromises()
      expect(wrapper.findComponent(PreviewPlayer).exists()).toBe(false)
      endUpload()
      await flushPromises()

      expect(() => vi.runAllTimers()).not.toThrow()
    })

    // The upload ends on the task it went to: a task the page moved on to
    // meanwhile keeps the revision its player shows.
    describe('once the extra preview is uploaded', () => {
      const previews = [
        { id: 'preview-1', revision: 1, extension: 'mp4', previews: [] }
      ]
      const playerWithLast = displayLast => ({
        props: ['fps', 'previews', 'readOnly'],
        template: '<div />',
        data: () => ({
          currentPreview: { id: 'preview-1', task_id: TASK_ID },
          notSaved: false
        }),
        methods: {
          displayFirst: () => {},
          displayLast,
          focus: () => {},
          isValidPreviewModification: () => true,
          setCurrentFrame: () => {}
        }
      })

      it('shows the last revision of the task', async () => {
        const displayLast = vi.fn()
        const { wrapper } = await mountCommentingPage({
          previews,
          stubs: { PreviewPlayer: playerWithLast(displayLast) }
        })
        vi.useFakeTimers({ toFake: ['setTimeout'] })

        extraModal(wrapper).vm.$emit('confirm', [previewForm('sh010-alt.png')])
        await flushPromises()
        vi.runAllTimers()

        expect(displayLast).toHaveBeenCalledTimes(1)
      })

      it('leaves the player of the task the page moved on to', async () => {
        const task = buildTask()
        const otherTask = buildTask({ id: 'task-2' })
        const displayLast = vi.fn()
        const { wrapper, store, router } = await mountCommentingPage({
          task,
          previews,
          getterOverrides: {
            taskMap: () =>
              new Map([
                [task.id, task],
                [otherTask.id, otherTask]
              ])
          },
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

        extraModal(wrapper).vm.$emit('confirm', [previewForm('sh010-alt.png')])
        await router.push({
          name: 'task',
          params: { ...TASK_ROUTE_PARAMS, task_id: otherTask.id }
        })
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
    const { wrapper, store } = await mountCommentingPage()
    // Left pending: the end of the upload only refreshes the player.
    store.dispatch.mockImplementation(() => new Promise(() => {}))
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

  describe('once the upload ends', () => {
    const publish = async wrapper => {
      commentBox(wrapper).vm.$emit('file-drop', [previewForm('sh010.mp4')])
      commentBox(wrapper).vm.$emit('add-comment', 'Done', [], [], 'status-1')
      await flushPromises()
    }

    afterEach(() => localStorage.clear())

    it('empties the comment box of the published task', async () => {
      const { wrapper, reset } = await mountCommentingPage()
      drafts.setTaskDraft(TASK_ID, { text: 'Done' })

      await publish(wrapper)

      expect(commentBox(wrapper).props('previewForms')).toEqual([])
      expect(reset).toHaveBeenCalled()
      expect(drafts.getTaskDraft(TASK_ID)).toBeNull()
    })

    it('leaves alone the comment box of the task shown since', async () => {
      const task = buildTask()
      const otherTask = buildTask({ id: 'task-2' })
      const { wrapper, store, router, reset } = await mountCommentingPage({
        task,
        getterOverrides: {
          taskMap: () =>
            new Map([
              [task.id, task],
              [otherTask.id, otherTask]
            ])
        }
      })
      let endUpload
      store.dispatch.mockImplementation(type =>
        type === 'commentTaskWithPreview'
          ? new Promise(resolve => {
              endUpload = resolve
            })
          : Promise.resolve()
      )
      drafts.setTaskDraft(task.id, { text: 'Done' })
      drafts.setTaskDraft(otherTask.id, { text: 'Lighting fixed' })

      await publish(wrapper)
      await router.push({
        name: 'task',
        params: { ...TASK_ROUTE_PARAMS, task_id: otherTask.id }
      })
      await flushPromises()
      const otherForm = previewForm('sh020.mp4')
      commentBox(wrapper).vm.$emit('file-drop', [otherForm])
      endUpload()
      await flushPromises()

      expect(commentBox(wrapper).props('previewForms')).toEqual([otherForm])
      expect(reset).not.toHaveBeenCalled()
      expect(drafts.getTaskDraft(task.id)).toBeNull()
      expect(drafts.getTaskDraft(otherTask.id)).toEqual({
        text: 'Lighting fixed',
        checklist: []
      })
    })
  })
})

describe('Task.vue navigation', () => {
  const taskTypes = [
    { id: 'tt-layout', name: 'Layout', for_entity: 'Shot', priority: 1 },
    { id: 'tt-anim', name: 'Animation', for_entity: 'Shot', priority: 2 },
    { id: 'tt-light', name: 'Lighting', for_entity: 'Shot', priority: 3 }
  ]
  const task = buildTask({ task_type_id: 'tt-anim' })
  const tasks = [
    task,
    { id: 'task-layout', task_type_id: 'tt-layout', entity_id: 'entity-1' },
    { id: 'task-light', task_type_id: 'tt-light', entity_id: 'entity-1' },
    { id: 'task-0-anim', task_type_id: 'tt-anim', entity_id: 'entity-0' },
    { id: 'task-2-layout', task_type_id: 'tt-layout', entity_id: 'entity-2' },
    { id: 'task-4-layout', task_type_id: 'tt-layout', entity_id: 'entity-4' },
    { id: 'task-3-anim', task_type_id: 'tt-anim', entity_id: 'entity-3' }
  ]

  // The header renders the task type chevrons inside .task-type, and the
  // entity chevrons in the status block next to it. Each pair reads
  // [previous, next].
  const typeLinks = wrapper =>
    wrapper.findAll('.task-type a').map(link => link.attributes('data-task'))
  const entityLinks = wrapper =>
    wrapper
      .findAll('.header-title > div:not(.task-type) a')
      .map(link => link.attributes('data-task'))

  const mountWith = ({
    entities,
    production = {},
    currentTask = task,
    getterOverrides = {}
  } = {}) => {
    // entityList reads the module cache, not the store.
    shotsStore.cache.shots.push(...entities)
    return mountPage({
      task: currentTask,
      getterOverrides: {
        currentProduction: () => ({
          id: 'production-1',
          team: [],
          task_types: taskTypes.map(taskType => taskType.id),
          fps: 25,
          ...production
        }),
        // The list of the page, loaded.
        isShotsLoading: () => false,
        shotsLoadingKey: () => 'production-1/',
        taskMap: () =>
          new Map([...tasks, currentTask].map(item => [item.id, item])),
        taskTypeMap: () =>
          new Map(taskTypes.map(taskType => [taskType.id, taskType])),
        ...getterOverrides
      }
    })
  }

  afterEach(() => {
    shotsStore.cache.shots.length = 0
    sequencesStore.cache.sequences.length = 0
  })

  describe('between the task types of an entity', () => {
    it('walks the task types in priority order, not in storage order', async () => {
      const { wrapper } = await mountWith({
        // Declared in an order the sort has to undo.
        entities: [{ id: 'entity-1', tasks: ['task-light', TASK_ID, 'task-layout'] }]
      })
      expect(typeLinks(wrapper)).toEqual(['task-layout', 'task-light'])
    })

    it('wraps back to the last task type from the first one', async () => {
      const { wrapper } = await mountWith({
        // Animation outranks Lighting, so the current task opens the list.
        entities: [{ id: 'entity-1', tasks: ['task-light', TASK_ID] }]
      })
      expect(typeLinks(wrapper)).toEqual(['task-light', 'task-light'])
    })

    it('wraps on to the first task type from the last one', async () => {
      const { wrapper } = await mountWith({
        // Layout outranks Animation, so the current task closes the list.
        entities: [{ id: 'entity-1', tasks: ['task-layout', TASK_ID] }]
      })
      expect(typeLinks(wrapper)).toEqual(['task-layout', 'task-layout'])
    })

    it('lets the production reorder the task types', async () => {
      const { wrapper } = await mountWith({
        entities: [{ id: 'entity-1', tasks: ['task-light', TASK_ID, 'task-layout'] }],
        // Lighting and Layout swap ranks, which swaps both neighbours.
        production: { task_types_priority: { 'tt-light': 1, 'tt-layout': 3 } }
      })
      expect(typeLinks(wrapper)).toEqual(['task-light', 'task-layout'])
    })

    it('offers no link when the entity is not in the list', async () => {
      const { wrapper } = await mountWith({
        entities: [{ id: 'entity-9', tasks: [] }]
      })
      expect(typeLinks(wrapper)).toEqual([])
    })
  })

  describe('between the entities of a task type', () => {
    it('keeps the task type while moving to another entity', async () => {
      const { wrapper } = await mountWith({
        entities: [
          { id: 'entity-0', tasks: ['task-0-anim'] },
          { id: 'entity-1', tasks: [TASK_ID] },
          { id: 'entity-3', tasks: ['task-3-anim'] }
        ]
      })
      expect(entityLinks(wrapper)).toEqual(['task-0-anim', 'task-3-anim'])
    })

    it('skips an entity that carries no task of that type', async () => {
      const { wrapper } = await mountWith({
        // The current entity is walled in by two entities without an
        // Animation task, so both directions have to step over one.
        entities: [
          { id: 'entity-0', tasks: ['task-0-anim'] },
          { id: 'entity-2', tasks: ['task-2-layout'] },
          { id: 'entity-1', tasks: [TASK_ID] },
          { id: 'entity-4', tasks: ['task-4-layout'] },
          { id: 'entity-3', tasks: ['task-3-anim'] }
        ]
      })
      expect(entityLinks(wrapper)).toEqual(['task-0-anim', 'task-3-anim'])
    })

    it('offers no link when no other entity carries that task type', async () => {
      const { wrapper } = await mountWith({
        entities: [
          { id: 'entity-1', tasks: [TASK_ID] },
          { id: 'entity-2', tasks: ['task-2-layout'] }
        ]
      })
      // The search stops once it comes back to the entity it started from.
      expect(entityLinks(wrapper)).toEqual([])
    })

    it('offers no link when the entity is not in the list', async () => {
      const { wrapper } = await mountWith({
        entities: [{ id: 'entity-9', tasks: ['task-3-anim'] }]
      })
      expect(entityLinks(wrapper)).toEqual([])
    })
  })

  // The page loads the list of its episode once the task shows.
  describe('list of the page', () => {
    const entities = [
      { id: 'entity-0', tasks: ['task-0-anim'] },
      { id: 'entity-1', tasks: [TASK_ID] },
      { id: 'entity-3', tasks: ['task-3-anim'] }
    ]

    it('offers no link while that list loads, then walks it', async () => {
      const isLoading = ref(true)
      const { wrapper } = await mountWith({
        entities,
        getterOverrides: { isShotsLoading: () => isLoading.value }
      })
      expect(entityLinks(wrapper)).toEqual([])

      isLoading.value = false
      await flushPromises()
      expect(entityLinks(wrapper)).toEqual(['task-0-anim', 'task-3-anim'])
    })

    it('offers no link over the list of another episode', async () => {
      const { wrapper } = await mountWith({
        entities,
        getterOverrides: {
          currentEpisode: () => ({ id: 'episode-1' }),
          isTVShow: () => true,
          shotsLoadingKey: () => 'production-1/episode-3#partial'
        }
      })
      expect(entityLinks(wrapper)).toEqual([])
    })

    // A task the store reloads (task:update) carries its own episode, for an
    // asset its source, which may not be the episode of the page for an asset
    // cast in from another one. Opened under it, a neighbor leaves the list.
    it('opens a neighbor under the episode of the URL', async () => {
      const { wrapper, router } = await mountWith({
        entities,
        currentTask: buildTask({ task_type_id: 'tt-anim', episode_id: 'episode-2' }),
        getterOverrides: {
          currentEpisode: () => ({ id: 'episode-1' }),
          isTVShow: () => true,
          shotsLoadingKey: () => 'production-1/episode-1'
        }
      })
      await router.push({
        name: 'episode-task',
        params: { ...TASK_ROUTE_PARAMS, episode_id: 'episode-1' }
      })
      await flushPromises()
      expect(
        wrapper
          .findAll('.header-title > div:not(.task-type) a')
          .map(link => link.attributes('data-episode'))
      ).toEqual(['episode-1', 'episode-1'])
    })

    it.each([
      [true, ['task-0-anim', 'task-3-anim']],
      [false, []]
    ])('walks the episodes loaded with their tasks (%s)', async (isLoaded, links) => {
      episodesStore.cache.episodes = [...entities]
      const { wrapper } = await mountWith({
        entities: [],
        currentTask: buildTask({
          task_type_id: 'tt-anim',
          entity_type_name: 'Episode'
        }),
        getterOverrides: { isEpisodeListLoadedWithTasks: () => isLoaded }
      })
      expect(entityLinks(wrapper)).toEqual(links)
      episodesStore.cache.episodes = []
    })

    // A list loaded without its tasks, by another page, has none to walk.
    it.each([
      ['production-1/', ['task-0-anim', 'task-3-anim']],
      ['production-1/#partial', []]
    ])('walks the sequences loaded with their tasks (%s)', async (key, links) => {
      sequencesStore.cache.sequences.push(...entities)
      const { wrapper } = await mountWith({
        entities: [],
        currentTask: buildTask({
          task_type_id: 'tt-anim',
          entity_type_name: 'Sequence'
        }),
        getterOverrides: {
          isSequencesLoading: () => false,
          sequencesLoadingKey: () => key
        }
      })
      expect(entityLinks(wrapper)).toEqual(links)
    })
  })
})

describe('Task.vue fps', () => {
  const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]

  const playerFps = wrapper => wrapper.findComponent(PreviewPlayer).props('fps')

  it('uses the production fps by default', async () => {
    const { wrapper } = await mountPage({ previews })
    expect(playerFps(wrapper)).toBe(30)
  })

  it('keeps a fractional production fps', async () => {
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: {
        productionMap: () => new Map([['production-1', { fps: '23.976' }]])
      }
    })
    expect(playerFps(wrapper)).toBe(23.976)
  })

  it('lets the entity override the production fps', async () => {
    // The video was rendered at the entity rate; using the production one
    // would duplicate or drop frames in the player.
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: {
        shotMap: () => new Map([['entity-1', { id: 'entity-1', data: { fps: '48' } }]])
      }
    })
    expect(playerFps(wrapper)).toBe(48)
  })

  it('falls back to the default fps when the production declares none', async () => {
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: { productionMap: () => new Map([['production-1', {}]]) }
    })
    expect(playerFps(wrapper)).toBe(DEFAULT_FPS)
  })

  it('keeps the decimals of a production fps', async () => {
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: {
        productionMap: () => new Map([['production-1', { fps: '29.97' }]])
      }
    })
    expect(playerFps(wrapper)).toBe(29.97)
  })
})

describe('Task.vue preview player permissions', () => {
  const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]

  const isReadOnly = wrapper =>
    wrapper.findComponent(PreviewPlayer).props('readOnly')

  it('is read only for a plain artist', async () => {
    const { wrapper } = await mountPage({ previews })
    expect(isReadOnly(wrapper)).toBe(true)
    expect(wrapper.findComponent(PreviewPlayer).props('isClient')).toBe(false)
  })

  it('lets a client annotate, but add no file', async () => {
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: { isCurrentUserClient: () => true }
    })
    expect(isReadOnly(wrapper)).toBe(false)
    expect(wrapper.findComponent(PreviewPlayer).props('isClient')).toBe(true)
  })

  it('is writable for a production manager', async () => {
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: { isCurrentUserProductionManager: () => true }
    })
    expect(isReadOnly(wrapper)).toBe(false)
  })

  it('is writable for a supervisor without any department', async () => {
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: {
        isCurrentUserProductionSupervisor: () => true,
        user: () => ({ id: 'user-1', departments: [] })
      }
    })
    expect(isReadOnly(wrapper)).toBe(false)
  })

  // Annotating and commenting are two rights: the player shows its comments
  // in full screen to whoever can comment here.
  it.each([
    ['a plain artist', false, {}],
    ['an assigned artist', true, { task: buildTask({ assignees: ['user-1'] }) }]
  ])('lets %s comment in the player: %s', async (_, canComment, options) => {
    const { wrapper } = await mountPage({ previews, ...options })
    expect(wrapper.findComponent(PreviewPlayer).props('canComment')).toBe(
      canComment
    )
  })

  it('is read only for a supervisor of another department', async () => {
    const { wrapper } = await mountPage({
      previews,
      getterOverrides: {
        isCurrentUserProductionSupervisor: () => true,
        user: () => ({ id: 'user-1', departments: ['department-2'] }),
        taskTypeMap: () =>
          new Map([[taskType.id, { ...taskType, department_id: 'department-1' }]])
      }
    })
    expect(isReadOnly(wrapper)).toBe(true)
  })

  // The page keeps the previews of the previous task until the comments of
  // the next one load: a drawing went onto them with the rights of the next
  // task, and Zou refused it.
  describe('on the previews of the previous task', () => {
    const ownTaskType = { ...taskType, department_id: 'department-1' }
    const otherTaskType = {
      ...taskType,
      id: 'task-type-2',
      department_id: 'department-2'
    }
    const ownTask = id => buildTask({ id })
    const otherTask = id => buildTask({ id, task_type_id: otherTaskType.id })
    const previewsByTask = {
      [TASK_ID]: [
        { id: 'preview-1', revision: 1, task_id: TASK_ID, previews: ['1'] }
      ],
      'task-2': [
        { id: 'preview-2', revision: 1, task_id: 'task-2', previews: ['2'] }
      ]
    }

    it.each([
      {
        title: 'locks them for a supervisor of another department',
        previousTask: otherTask(TASK_ID),
        nextTask: ownTask('task-2'),
        role: 'supervisor',
        readOnlyWhileLoading: true,
        readOnlyOnceLoaded: false
      },
      {
        title: 'leaves them open to a supervisor of their department',
        previousTask: ownTask(TASK_ID),
        nextTask: otherTask('task-2'),
        role: 'supervisor',
        readOnlyWhileLoading: false,
        readOnlyOnceLoaded: true
      },
      {
        title: 'leaves them open to a manager',
        previousTask: otherTask(TASK_ID),
        nextTask: ownTask('task-2'),
        role: 'manager',
        readOnlyWhileLoading: false,
        readOnlyOnceLoaded: false
      },
      {
        title: 'locks them once the store drops their task',
        previousTask: otherTask(TASK_ID),
        nextTask: ownTask('task-2'),
        role: 'manager',
        isPreviousTaskDropped: true,
        readOnlyWhileLoading: true,
        readOnlyOnceLoaded: false
      }
    ])(
      '$title',
      async ({
        previousTask,
        nextTask,
        role,
        isPreviousTaskDropped = false,
        readOnlyWhileLoading,
        readOnlyOnceLoaded
      }) => {
        const tasks = new Map([
          [previousTask.id, previousTask],
          [nextTask.id, nextTask]
        ])
        const { wrapper, store, router } = await mountPage({
          task: previousTask,
          getterOverrides: {
            getTaskPreviews: () => taskId => previewsByTask[taskId] ?? [],
            isCurrentUserProductionManager: () => role === 'manager',
            isCurrentUserProductionSupervisor: () => role === 'supervisor',
            taskMap: () => tasks,
            taskTypeMap: () =>
              new Map([
                [ownTaskType.id, ownTaskType],
                [otherTaskType.id, otherTaskType]
              ]),
            user: () => ({ id: 'user-1', departments: ['department-1'] })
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
        if (isPreviousTaskDropped) tasks.delete(previousTask.id)

        await router.push({
          name: 'task',
          params: { ...TASK_ROUTE_PARAMS, task_id: nextTask.id }
        })
        await flushPromises()

        expect(player().props('previews')).toEqual(['1'])
        expect(isReadOnly(wrapper)).toBe(readOnlyWhileLoading)

        endCommentsLoad()
        await flushPromises()

        expect(player().props('previews')).toEqual(['2'])
        expect(isReadOnly(wrapper)).toBe(readOnlyOnceLoaded)
      }
    )

    // The player sends the strokes of the previous preview as its preview
    // changes, once the page shows the next task.
    it('files a drawing under the task of its preview', async () => {
      const confirmAnnotationsSaved = vi.fn()
      const tasks = new Map([
        [TASK_ID, ownTask(TASK_ID)],
        ['task-2', ownTask('task-2')]
      ])
      const { wrapper, store, router } = await mountPage({
        task: ownTask(TASK_ID),
        stubs: {
          PreviewPlayer: {
            props: ['previews', 'readOnly'],
            template: '<div />',
            methods: {
              confirmAnnotationsSaved,
              focus: () => {},
              restoreFailedAnnotations: () => {}
            }
          }
        },
        getterOverrides: {
          getTaskPreviews: () => taskId => previewsByTask[taskId] ?? [],
          isCurrentUserProductionManager: () => true,
          taskMap: () => tasks
        }
      })
      await router.push({
        name: 'task',
        params: { ...TASK_ROUTE_PARAMS, task_id: 'task-2' }
      })
      await flushPromises()
      const changes = {
        preview: { id: 'preview-1', task_id: TASK_ID },
        additions: [{ id: 'stroke-1' }],
        deletions: [],
        updates: []
      }

      wrapper
        .findComponent(PreviewPlayer)
        .vm.$emit('annotation-changed', changes)
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith('updatePreviewAnnotation', {
        taskId: TASK_ID,
        ...changes
      })
      expect(confirmAnnotationsSaved).toHaveBeenCalled()
    })
  })
})

describe('Task.vue metadata values', () => {
  const descriptorOf = (data_type, extra = {}) => ({
    id: 'descriptor-1',
    name: 'Field',
    field_name: 'field',
    data_type,
    task_type_id: taskType.id,
    ...extra
  })

  const renderWith = (data_type, value, getterOverrides = {}) =>
    mountPage({
      task: buildTask({ data: { field: value } }),
      getterOverrides: {
        taskMetadataDescriptors: () => [descriptorOf(data_type)],
        ...getterOverrides
      }
    })

  it('renders a person descriptor as the person name', async () => {
    const { wrapper } = await renderWith('person', 'person-1', {
      personMap: () => new Map([['person-1', { id: 'person-1', name: 'Ada' }]])
    })
    expect(wrapper.text()).toContain('Ada')
  })

  it('renders an unknown person as an empty value', async () => {
    const { wrapper } = await renderWith('person', 'person-missing')
    expect(wrapper.text()).not.toContain('person-missing')
  })

  it('renders a plain string descriptor as is', async () => {
    const { wrapper } = await renderWith('string', 'hello')
    expect(wrapper.text()).toContain('hello')
  })

  it('renders an empty value as an empty string', async () => {
    const { wrapper } = await renderWith('string', '')
    const row = wrapper
      .findAll('tr.datatable-row')
      .find(candidate => candidate.find('.field-label').text() === 'Field')
    expect(row.findAll('td')[1].text()).toEqual('')
  })

  // A value removed from the choices of a column stays on the tasks that
  // hold it: the page leaves it out, as the list cells do.
  it.each([
    ['taglist', 'REUT PARTIAL,REUT,BG', 'BG, REUT'],
    ['list', 'REUT PARTIAL', '']
  ])(
    'renders a %s value without the choices removed since',
    async (dataType, value, shown) => {
      const { wrapper } = await mountPage({
        task: buildTask({ data: { field: value } }),
        getterOverrides: {
          taskMetadataDescriptors: () => [
            descriptorOf(dataType, { choices: ['REUT', 'BG'] })
          ]
        }
      })
      const row = wrapper
        .findAll('tr.datatable-row')
        .find(candidate => candidate.find('.field-label').text() === 'Field')
      expect(row.findAll('td')[1].text()).toEqual(shown)
    }
  )

  // A column named "Constructor" has the field name of a property every
  // object inherits.
  it.each(['string', 'person', 'url'])(
    'renders the %s Constructor column of a task without a value as empty',
    async dataType => {
      const { wrapper } = await mountPage({
        task: buildTask({ data: {} }),
        getterOverrides: {
          taskMetadataDescriptors: () => [
            descriptorOf(dataType, {
              name: 'Constructor',
              field_name: 'constructor'
            })
          ]
        }
      })
      const row = wrapper
        .findAll('tr.datatable-row')
        .find(
          candidate => candidate.find('.field-label').text() === 'Constructor'
        )
      expect(row.findAll('td')[1].text()).toEqual('')
      expect(row.find('a').exists()).toBe(false)
    }
  )
})

// Zou may still build the files of a preview another user adds.
describe('Task.vue preview-file:add-file', () => {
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
    const { socket, store } = await mountPage({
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
    expect(store.dispatch).toHaveBeenCalledWith('registerPreviewFileStatuses', [
      { id: 'preview-2', status: 'processing' }
    ])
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
    const { socket, store } = await mountPage({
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
    const { socket, store } = await mountPage({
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

describe('Task.vue preview-file:update', () => {
  const emitPreviewFileUpdate = async (socket, eventData) => {
    const [, onPreviewFileUpdate] = socket.on.mock.calls.find(
      ([event]) => event === 'preview-file:update'
    )
    onPreviewFileUpdate(eventData)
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
    const { socket, store } = await mountPage({ comments: [comment] })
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
    const { socket, store } = await mountPage({ comments: [comment] })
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
    const { socket, store } = await mountPage({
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
    const { socket, store } = await mountPage({
      comments: [comment],
      previews: [previews[0]]
    })
    store.dispatch = vi.fn(type => {
      if (type === 'refreshPreview') {
        return Promise.resolve({
          validation_status: 'wip',
          status: 'ready'
        })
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
    const { socket, store } = await mountPage({ comments: [comment] })
    store.dispatch = vi.fn(type => {
      if (type === 'refreshPreview') return Promise.resolve({})
      return Promise.resolve()
    })

    await emitPreviewFileUpdate(socket, { preview_file_id: 'unknown-preview' })

    expect(store.dispatch).not.toHaveBeenCalledWith(
      'refreshPreview',
      expect.anything()
    )
  })
})

// The page asks the player again once the refresh is back: a text may be
// typed by then, and reloading the canvas under it ended the typing.
describe('Task.vue preview-file:annotation-update', () => {
  const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]

  const emitAnnotationUpdate = async (
    isValidPreviewModification,
    { getterOverrides = {}, previewTaskId = TASK_ID } = {}
  ) => {
    const player = {
      isValidPreviewModification,
      loadAnnotation: vi.fn(),
      reloadAnnotations: vi.fn()
    }
    const { socket, store } = await mountPage({
      previews,
      getterOverrides,
      stubs: {
        PreviewPlayer: {
          props: ['fps', 'previews', 'readOnly'],
          template: '<div />',
          data: () => ({
            currentPreview: { id: 'preview-1', task_id: previewTaskId },
            notSaved: false
          }),
          methods: player
        }
      }
    })
    const [, onAnnotationUpdate] = socket.on.mock.calls.find(
      ([event]) => event === 'preview-file:annotation-update'
    )
    onAnnotationUpdate({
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
    expect(isValid).toHaveBeenLastCalledWith('preview-1', '2026-11-03T10:00:00')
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

describe('Task.vue failed requests', () => {
  const previews = [{ id: 'preview-1', revision: 1, extension: 'mp4' }]
  // The shallow stub carries none of the player members the page reads.
  const PlayerStub = {
    props: ['fps', 'previews', 'readOnly'],
    template: '<div />',
    data: () => ({
      currentPreview: { id: 'preview-1', task_id: TASK_ID },
      notSaved: false
    }),
    methods: { isValidPreviewModification: () => true }
  }
  const error = new Error('Request has been terminated')
  markRequestFailure(error)

  const failOn = (store, action) => {
    store.dispatch.mockImplementation(type =>
      type === action ? Promise.reject(error) : Promise.resolve()
    )
  }

  let consoleError

  beforeEach(() => {
    consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('logs an annotation refresh that fails', async () => {
    const { socket, store } = await mountPage({
      previews,
      stubs: { PreviewPlayer: PlayerStub }
    })
    failOn(store, 'refreshPreview')
    const [, onAnnotationUpdate] = socket.on.mock.calls.find(
      ([event]) => event === 'preview-file:annotation-update'
    )

    onAnnotationUpdate({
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
    const { socket, store } = await mountPage({
      previews,
      stubs: { PreviewPlayer: PlayerStub }
    })
    store.dispatch.mockImplementation(type =>
      type === 'refreshPreview' ? Promise.reject(bug) : Promise.resolve()
    )
    const [, onAnnotationUpdate] = socket.on.mock.calls.find(
      ([event]) => event === 'preview-file:annotation-update'
    )

    const rejections = await recordUnhandledRejections(async () => {
      onAnnotationUpdate({
        preview_file_id: 'preview-1',
        updated_at: '2026-10-01T10:00:00'
      })
      await flushPromises()
    })

    expect(rejections).toEqual([bug])
  })

  it('stops the set preview spinner when the request fails', async () => {
    const { wrapper, store } = await mountPage({
      previews,
      getterOverrides: { isCurrentUserProductionManager: () => true },
      stubs: { PreviewPlayer: PlayerStub }
    })
    failOn(store, 'setPreview')
    const findButton = () =>
      wrapper
        .findAll('.set-main-preview button')
        .find(button => button.text().includes('tasks.set_preview'))

    await findButton().trigger('click')
    await flushPromises()

    expect(findButton().classes()).not.toContain('is-loading')
    expect(wrapper.find('.set-main-preview .error').text()).toBe(
      'tasks.set_preview_error'
    )
    expect(consoleError).toHaveBeenCalledWith(error)
  })

  it('logs a subscription that fails', async () => {
    const { wrapper, store } = await mountPage()
    failOn(store, 'subscribeToTask')

    wrapper.findComponent(SubscribeButton).vm.$emit('click')
    await flushPromises()

    expect(store.dispatch).toHaveBeenCalledWith('subscribeToTask', TASK_ID)
    expect(consoleError).toHaveBeenCalledWith(error)
  })
})

// The player takes a while over the snapshots, and the page can be left
// meanwhile: its comment box is gone when they come back.
describe('Task.vue annotation snapshots', () => {
  it('drops the snapshots that come back once the page is left', async () => {
    let returnSnapshots = null
    const { wrapper } = await mountPage({
      previews: [{ id: 'preview-1', revision: 1, extension: 'mp4' }],
      getterOverrides: { isCurrentUserProductionManager: () => true },
      stubs: {
        AddComment: {
          template: '<div />',
          methods: {
            focus: () => {},
            hideAnnotationLoading: () => {},
            reset: () => {},
            setAnnotationSnapshots: () => {},
            showAnnotationLoading: () => {}
          }
        },
        PreviewPlayer: {
          props: ['fps', 'previews', 'readOnly'],
          template: '<div />',
          methods: {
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

  // The snapshot buttons spin while the player takes the snapshots.
  // Closing the attachment dialog aborts its signal: the player stops.
  it('lets the attachment dialog stop the snapshots', async () => {
    const { signal } = new AbortController()
    const extractAnnotationSnapshots = vi.fn(() => Promise.resolve([]))
    const { wrapper } = await mountPage({
      previews: [{ id: 'preview-1', revision: 1, extension: 'png' }],
      getterOverrides: { isCurrentUserProductionManager: () => true },
      stubs: {
        AddComment: {
          template: '<div />',
          methods: {
            focus: () => {},
            hideAnnotationLoading: () => {},
            reset: () => {},
            setAnnotationSnapshots: () => {},
            showAnnotationLoading: () => signal
          }
        },
        PreviewPlayer: {
          props: ['fps', 'previews', 'readOnly'],
          template: '<div />',
          methods: { extractAnnotationSnapshots }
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

  it('stops the snapshot loading when the snapshots fail', async () => {
    const failure = new Error('drawImage failed')
    const hideAnnotationLoading = vi.fn()
    const setAnnotationSnapshots = vi.fn()
    const { wrapper } = await mountPage({
      previews: [{ id: 'preview-1', revision: 1, extension: 'png' }],
      getterOverrides: { isCurrentUserProductionManager: () => true },
      stubs: {
        AddComment: {
          template: '<div />',
          methods: {
            focus: () => {},
            hideAnnotationLoading,
            reset: () => {},
            setAnnotationSnapshots,
            showAnnotationLoading: () => {}
          }
        },
        PreviewPlayer: {
          props: ['fps', 'previews', 'readOnly'],
          template: '<div />',
          methods: {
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
})

describe('Task.vue full screen', () => {
  const previews = [
    { id: 'preview-1', revision: 1, extension: 'png', previews: ['p-1'] }
  ]

  const mountWithModals = () =>
    mountPage({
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
  // buttons go into it, and come back to the page once it ends.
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
    ['in the page', false],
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
