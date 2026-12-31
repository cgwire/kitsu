// @vitest-environment node

import moment from 'moment'
import { vi } from 'vitest'
import { computed } from 'vue'
import { createStore } from 'vuex'

import client from '@/store/api/client'
import filesApi from '@/store/api/files'
import {
  EDIT_TASK_STATUS_END,
  LOAD_NOTIFICATIONS_END,
  LOAD_TASK_STATUSES_END,
  NOTIFICATION_ADD_PREVIEW,
  RESET_ALL,
  SET_NOTIFICATION_COUNT
} from '@/store/mutation-types'

// The people module reaches the root store (lib/auth, then @/store): stub it so
// the entities module loads without the whole store around it.
vi.mock('@/store', () => ({ default: {} }))

vi.mock('@/store/api/client', () => ({
  default: {
    getBlob: vi.fn(),
    getText: vi.fn(),
    pdel: vi.fn(),
    pget: vi.fn(),
    ppost: vi.fn(),
    ppostFile: vi.fn(),
    pput: vi.fn()
  }
}))

// Each test imports a fresh module, since their state and cache live at module
// level. The modules read their root getters from the options.
const buildStore = async (load, options = {}) => {
  vi.resetModules()
  const { default: module } = await load()
  return createStore({ modules: { module }, ...options })
}

const loadBudget = () => import('@/store/modules/budget')
const loadConcepts = () => import('@/store/modules/concepts')
const loadEntities = () => import('@/store/modules/entities')
const loadFiles = () => import('@/store/modules/files')
const loadNotifications = () => import('@/store/modules/notifications')
const loadTaskStatus = () => import('@/store/modules/taskstatus')

// Leaves a request in flight until the test answers it.
const holdRequest = method => {
  let answer
  client[method].mockReturnValueOnce(
    new Promise(resolve => {
      answer = resolve
    })
  )
  return answer
}

const ids = list => list.map(({ id }) => id)
const names = list => list.map(({ name }) => name)

const productionId = 'production-1'
const budgetId = 'budget-1'
const budgetEntryId = 'entry-1'
const entityId = 'entity-1'
const messageId = 'message-1'

const budgetsUrl = `/api/data/projects/${productionId}/budgets`
const budgetEntriesUrl = `${budgetsUrl}/${budgetId}/entries`
const chatUrl = `/api/data/entities/${entityId}/chat`
const joinChatUrl = `/api/actions/user/chats/${entityId}/join`

const budget = { id: budgetId, name: 'Season 1', currency: 'EUR', revision: 2 }
const budgetFields = { name: 'Season 1', currency: 'EUR' }
const budgetEntry = {
  id: budgetEntryId,
  budget_id: budgetId,
  department_id: 'department-1',
  person_id: 'person-1',
  position: 'artist',
  seniority: 'senior',
  start_date: moment('2026-03-15T18:00:00'),
  months_duration: 3,
  daily_salary: 400,
  exceptions: { '2026-04': 9000 }
}
const budgetEntryFields = {
  department_id: 'department-1',
  person_id: 'person-1',
  position: 'artist',
  seniority: 'senior',
  start_date: '2026-03-15',
  months_duration: 3,
  daily_salary: 400
}

const budgetCalls = [
  {
    action: 'loadProductionBudgets',
    payload: productionId,
    method: 'pget',
    url: budgetsUrl
  },
  {
    action: 'loadProductionBudget',
    payload: { productionId, budgetId },
    method: 'pget',
    url: `${budgetsUrl}/${budgetId}`
  },
  {
    action: 'createProductionBudget',
    payload: { productionId, budget },
    method: 'ppost',
    url: budgetsUrl,
    body: budgetFields
  },
  {
    action: 'updateProductionBudget',
    payload: { productionId, budget },
    method: 'pput',
    url: `${budgetsUrl}/${budgetId}`,
    body: budgetFields
  },
  {
    action: 'deleteProductionBudget',
    payload: { productionId, budgetId },
    method: 'pdel',
    url: `${budgetsUrl}/${budgetId}`
  },
  {
    action: 'loadProductionBudgetEntries',
    payload: { productionId, budgetId },
    method: 'pget',
    url: budgetEntriesUrl
  },
  {
    action: 'loadProductionBudgetEntry',
    payload: { productionId, budgetId, budgetEntryId },
    method: 'pget',
    url: `${budgetEntriesUrl}/${budgetEntryId}`
  },
  {
    action: 'createProductionBudgetEntry',
    payload: { productionId, budgetId, budgetEntry },
    method: 'ppost',
    url: budgetEntriesUrl,
    body: budgetEntryFields
  },
  {
    action: 'updateProductionBudgetEntry',
    payload: { productionId, budgetId, budgetEntryId, budgetEntry },
    method: 'pput',
    url: `${budgetEntriesUrl}/${budgetEntryId}`,
    body: { ...budgetEntryFields, exceptions: budgetEntry.exceptions }
  },
  {
    action: 'deleteProductionBudgetEntry',
    payload: { productionId, budgetId, budgetEntryId },
    method: 'pdel',
    url: `${budgetEntriesUrl}/${budgetEntryId}`
  },
  {
    action: 'loadExpenses',
    payload: productionId,
    method: 'pget',
    url: `${budgetsUrl}/time-spents`
  }
]

const entityCalls = [
  {
    action: 'getEntityPreviewFiles',
    payload: entityId,
    method: 'pget',
    url: `/api/data/entities/${entityId}/preview-files`
  },
  {
    action: 'getEntityTimeLogs',
    payload: entityId,
    method: 'pget',
    url: `/api/data/entities/${entityId}/time-spents`
  },
  { action: 'getEntityChats', method: 'pget', url: '/api/data/user/chats' },
  {
    action: 'getEntityChat',
    payload: entityId,
    method: 'pget',
    url: chatUrl
  },
  {
    action: 'joinEntityChat',
    payload: entityId,
    method: 'ppost',
    url: joinChatUrl,
    body: {}
  },
  {
    action: 'leaveEntityChat',
    payload: entityId,
    method: 'pdel',
    url: joinChatUrl
  },
  {
    action: 'sendChatMessage',
    payload: { entityId, message: 'Hello' },
    method: 'ppost',
    url: `${chatUrl}/messages`,
    body: { message: 'Hello' }
  },
  {
    action: 'getChatMessage',
    payload: { entityId, messageId },
    method: 'pget',
    url: `${chatUrl}/messages/${messageId}`
  },
  {
    action: 'deleteChatMessage',
    payload: { entityId, messageId },
    method: 'pdel',
    url: `${chatUrl}/messages/${messageId}`
  },
  {
    action: 'getEntityChatMessages',
    payload: entityId,
    method: 'pget',
    url: `${chatUrl}/messages`
  }
]

const fileCalls = [
  {
    action: 'loadPreviewFileText',
    payload: { previewId: 'preview-1', extension: 'md' },
    method: 'getText',
    url: '/api/pictures/originals/preview-files/preview-1.md'
  }
]

const taskStatusCalls = [
  {
    action: 'editTaskStatusLink',
    payload: {
      id: 'link-1',
      project_id: productionId,
      task_status_id: 'status-1',
      priority: 2,
      roles_for_board: ['admin']
    },
    method: 'ppost',
    url: '/api/data/task-status-links',
    body: {
      project_id: productionId,
      task_status_id: 'status-1',
      priority: 2,
      roles_for_board: ['admin']
    }
  },
  {
    action: 'reorderTaskStatusLinks',
    payload: { projectId: productionId, taskStatusIds: ['status-2', 'status-1'] },
    method: 'ppost',
    url: `/api/actions/projects/${productionId}/task-status-links/reorder`,
    body: { task_status_ids: ['status-2', 'status-1'] }
  }
]

const passThroughModules = [
  { name: 'budget', load: loadBudget, calls: budgetCalls },
  { name: 'entities', load: loadEntities, calls: entityCalls },
  { name: 'files', load: loadFiles, calls: fileCalls },
  { name: 'taskstatus', load: loadTaskStatus, calls: taskStatusCalls }
]

const notification = (id, createdAt, fields = {}) => ({
  id,
  created_at: createdAt,
  read: false,
  ...fields
})

const buildNotifications = () => [
  notification('n2', '2026-09-09T10:00:00'),
  notification('n1', '2026-09-10T10:00:00', { read: true }),
  notification('n3', '2026-09-08T10:00:00', { comment_id: 'comment-3' })
]

const buildConcepts = () => [
  {
    id: 'concept-1',
    parent_id: null,
    project_id: productionId,
    tasks: [
      { id: 'task-1', last_comment_date: '2026-10-02T10:00:00' },
      { id: 'task-2', last_comment_date: '2026-10-01T10:00:00' }
    ]
  },
  { id: 'concept-2', parent_id: 'folder-1', project_id: productionId },
  {
    id: 'concept-3',
    canceled: true,
    parent_id: null,
    project_id: productionId
  }
]

const buildStatuses = () => [
  {
    id: 'status-wip',
    name: 'WIP',
    short_name: 'wip',
    is_default: false,
    is_artist_allowed: true,
    is_client_allowed: false
  },
  {
    id: 'status-done',
    name: 'Done',
    short_name: 'done',
    is_default: false,
    is_artist_allowed: true,
    is_client_allowed: true
  },
  {
    id: 'status-todo',
    name: 'Todo',
    short_name: 'todo',
    is_default: true,
    is_artist_allowed: true,
    is_client_allowed: false
  },
  {
    id: 'status-old',
    name: 'Old',
    short_name: 'old',
    archived: true,
    is_default: false,
    is_artist_allowed: true,
    is_client_allowed: false
  }
]

describe('Small store modules', () => {
  beforeEach(() => {
    Object.values(client).forEach(fn => fn.mockReset())
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe.each(passThroughModules)('$name requests', ({ load, calls }) => {
    test.each(calls)(
      '$action sends its request and resolves with the answer',
      async ({ action, payload, method, url, body }) => {
        const store = await buildStore(load)
        const answer = { id: 'answer-1' }
        client[method].mockResolvedValueOnce(answer)

        await expect(store.dispatch(action, payload)).resolves.toBe(answer)

        expect(client[method]).toHaveBeenCalledExactlyOnceWith(
          ...(body ? [url, body] : [url])
        )
      }
    )

    test.each(calls)(
      '$action hands a failed request to the caller',
      async ({ action, payload, method }) => {
        const store = await buildStore(load)
        const error = new Error('Server error')
        client[method].mockRejectedValueOnce(error)

        await expect(store.dispatch(action, payload)).rejects.toBe(error)
      }
    )
  })

  describe('entity news', () => {
    const buildNews = () => ({
      data: [
        {
          id: 'news-1',
          author_id: 'person-1',
          person: { id: 'person-1', first_name: 'Stale' }
        },
        {
          id: 'news-2',
          author_id: 'guest-1',
          person: { id: 'guest-1', first_name: 'Gina', last_name: 'Guest' }
        },
        { id: 'news-3', author_id: 'gone-1' }
      ]
    })

    test('reads the author in the team first, in the answer for a guest', async () => {
      const store = await buildStore(loadEntities)
      const { default: people } = await import('@/store/modules/people')
      const artist = { id: 'person-1', first_name: 'Ada', last_name: 'Byron' }
      people.cache.personMap.set(artist.id, artist)
      client.pget.mockResolvedValueOnce(buildNews())

      const { data } = await store.dispatch('getEntityNews', entityId)

      expect(client.pget).toHaveBeenCalledExactlyOnceWith(
        `/api/data/entities/${entityId}/news`
      )
      expect(data[0].person).toBe(artist)
      expect(data[1].person).toMatchObject({
        name: 'Gina Guest',
        initials: 'GG'
      })
      expect(data[2].person).toBeUndefined()
    })

    test('hands back an answer without entries', async () => {
      const store = await buildStore(loadEntities)
      client.pget.mockResolvedValueOnce({})

      await expect(store.dispatch('getEntityNews', entityId)).resolves.toEqual(
        {}
      )
    })

    test('hands a failed request to the caller', async () => {
      const store = await buildStore(loadEntities)
      const error = new Error('Server error')
      client.pget.mockRejectedValueOnce(error)

      await expect(store.dispatch('getEntityNews', entityId)).rejects.toBe(
        error
      )
    })
  })

  describe('chat attachments', () => {
    const buildAttachment = name => {
      const form = new FormData()
      form.set('file', new File(['content'], name))
      return form
    }

    test('posts the message and each file in one form', async () => {
      const store = await buildStore(loadEntities)
      client.ppostFile.mockReturnValueOnce({
        promise: Promise.resolve({ id: messageId })
      })

      await store.dispatch('sendChatMessage', {
        entityId,
        message: 'See the boards',
        attachments: [buildAttachment('board.png'), buildAttachment('notes.pdf')]
      })

      const [url, form] = client.ppostFile.mock.calls[0]
      expect(url).toBe(`${chatUrl}/messages`)
      expect(form.get('message')).toBe('See the boards')
      expect(form.get('file-0').name).toBe('board.png')
      expect(form.get('file-1').name).toBe('notes.pdf')
    })

    test('posts plain JSON once the list of files is empty', async () => {
      const store = await buildStore(loadEntities)
      client.ppost.mockResolvedValueOnce({ id: messageId })

      await store.dispatch('sendChatMessage', {
        entityId,
        message: 'Hello',
        attachments: []
      })

      expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
        `${chatUrl}/messages`,
        { message: 'Hello' }
      )
    })
  })

  describe('files', () => {
    const items = () => [
      { id: 'item-1', name: 'Alpha' },
      { id: 'item-2', name: 'Bravo' }
    ]

    const lists = [
      {
        action: 'loadFileStatuses',
        url: '/api/data/file-status',
        list: 'fileStatuses',
        map: 'fileStatusMap'
      },
      {
        action: 'loadOutputTypes',
        url: '/api/data/output-types',
        list: 'outputFileTypes',
        map: 'outputFileTypeMap'
      }
    ]

    test.each(lists)(
      '$action fills the list and its map',
      async ({ action, url, list, map }) => {
        const store = await buildStore(loadFiles)
        const entries = computed(() => store.getters[map])
        expect(entries.value.size).toBe(0)
        client.pget.mockResolvedValueOnce(items())

        await store.dispatch(action)

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(url)
        expect(store.state.module[list]).toEqual(items())
        expect(entries.value.get('item-2')).toEqual(items()[1])
      }
    )

    test.each(lists)(
      '$action forgets what a reload no longer has',
      async ({ action, map }) => {
        const store = await buildStore(loadFiles)
        client.pget.mockResolvedValueOnce(items())
        await store.dispatch(action)
        client.pget.mockResolvedValueOnce(items().slice(0, 1))

        await store.dispatch(action)

        expect([...store.getters[map].keys()]).toEqual(['item-1'])
      }
    )

    test.each(lists)(
      '$action keeps the list when it fails',
      async ({ action, list }) => {
        const store = await buildStore(loadFiles)
        client.pget.mockResolvedValueOnce(items())
        await store.dispatch(action)
        const error = new Error('Server error')
        client.pget.mockRejectedValueOnce(error)

        await expect(store.dispatch(action)).rejects.toBe(error)

        expect(store.state.module[list]).toEqual(items())
      }
    )

    test.each(lists)(
      'RESET_ALL empties what $action filled',
      async ({ action, list, map }) => {
        const store = await buildStore(loadFiles)
        client.pget.mockResolvedValueOnce(items())
        await store.dispatch(action)

        store.commit(RESET_ALL)

        expect(store.state.module[list]).toEqual([])
        expect(store.getters[map].size).toBe(0)
      }
    )

    test('loads the output files of an entity', async () => {
      const store = await buildStore(loadFiles)
      const outputFiles = [{ id: 'output-1' }]
      client.pget.mockResolvedValueOnce(outputFiles)

      await expect(
        store.dispatch('loadEntityOutputFiles', entityId)
      ).resolves.toBe(outputFiles)

      expect(client.pget).toHaveBeenCalledExactlyOnceWith(
        `/api/data/entities/${entityId}/output-files`
      )
    })

    test('lists no output file when the request fails', async () => {
      const store = await buildStore(loadFiles)
      const error = new Error('Server error')
      client.pget.mockRejectedValueOnce(error)
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})

      await expect(
        store.dispatch('loadEntityOutputFiles', entityId)
      ).resolves.toEqual([])

      expect(consoleError).toHaveBeenCalledWith(
        'Error loading entity output files',
        error
      )
    })

    test('reads the text of a preview through the prefix of a shared page', async () => {
      const store = await buildStore(loadFiles)
      client.getText.mockResolvedValueOnce('# Notes')

      await expect(
        store.dispatch('loadPreviewFileText', {
          previewId: 'preview-1',
          extension: 'md',
          urlPrefix: '/api/shared/playlists/token-1'
        })
      ).resolves.toBe('# Notes')

      expect(client.getText).toHaveBeenCalledExactlyOnceWith(
        '/api/shared/playlists/token-1/pictures/originals/preview-files/preview-1.md'
      )
    })

    test('downloads an attachment by its id and name', async () => {
      const blob = new Blob(['content'])
      client.getBlob.mockResolvedValueOnce(blob)

      await expect(
        filesApi.getAttachmentFileBlob({ id: 'file-1', name: 'board.png' })
      ).resolves.toBe(blob)

      expect(client.getBlob).toHaveBeenCalledExactlyOnceWith(
        '/api/data/attachment-files/file-1/file/board.png'
      )
    })
  })

  describe('notifications', () => {
    const notificationsUrl = '/api/data/user/notifications'

    const buildLoadedStore = async (count = 2) => {
      const store = await buildStore(loadNotifications)
      store.commit(LOAD_NOTIFICATIONS_END, buildNotifications())
      store.commit(SET_NOTIFICATION_COUNT, count)
      return store
    }

    const getNotification = (store, id) =>
      store.getters.notifications.find(item => item.id === id)

    describe('loading', () => {
      test('sends the filters and lists the answer, newest first', async () => {
        const store = await buildStore(loadNotifications)
        client.pget.mockResolvedValueOnce(buildNotifications())

        await store.dispatch('loadNotifications', {
          read: false,
          task_type_id: null,
          type: 'mention'
        })

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(
          `${notificationsUrl}?read=false&type=mention`
        )
        expect(ids(store.getters.notifications)).toEqual(['n1', 'n2', 'n3'])
      })

      test('drops the list of the previous filters at once', async () => {
        const store = await buildLoadedStore()
        const answer = holdRequest('pget')

        const loading = store.dispatch('loadNotifications', {})

        expect(store.getters.notifications).toEqual([])
        answer([notification('n4', '2026-09-11T10:00:00')])
        await loading
        expect(ids(store.getters.notifications)).toEqual(['n4'])
      })

      test('hands a failed load to the caller', async () => {
        const store = await buildLoadedStore()
        const error = new Error('Server error')
        client.pget.mockRejectedValueOnce(error)

        await expect(store.dispatch('loadNotifications', {})).rejects.toBe(
          error
        )

        expect(store.getters.notifications).toEqual([])
      })

      test('asks for the page before the oldest entry of a full list', async () => {
        const store = await buildStore(loadNotifications)
        store.commit(LOAD_NOTIFICATIONS_END, [
          ...Array.from({ length: 99 }, (_, index) =>
            notification(`n${index}`, '2026-09-02T10:00:00')
          ),
          notification('oldest', '2026-09-01T10:00:00')
        ])
        const page = [notification('older', '2026-08-01T10:00:00')]
        client.pget.mockResolvedValueOnce(page)

        await expect(
          store.dispatch('loadMoreNotifications', { type: 'mention' })
        ).resolves.toBe(page)

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(
          `${notificationsUrl}?type=mention&before=2026-09-01T10%3A00%3A00`
        )
        expect(store.getters.notifications).toHaveLength(101)
        expect(store.getters.notifications.at(-1).id).toBe('older')
      })

      test.each([0, 3, 99])(
        'asks for no other page after a list of %i entries',
        async count => {
          const store = await buildStore(loadNotifications)
          store.commit(
            LOAD_NOTIFICATIONS_END,
            Array.from({ length: count }, (_, index) =>
              notification(`n${index}`, '2026-09-02T10:00:00')
            )
          )

          await expect(
            store.dispatch('loadMoreNotifications', {})
          ).resolves.toEqual([])

          expect(client.pget).not.toHaveBeenCalled()
        }
      )

      test('adds a new notification at its date and hands it back', async () => {
        const store = await buildLoadedStore()
        const added = notification('n4', '2026-09-09T12:00:00')
        client.pget.mockResolvedValueOnce(added)

        await expect(store.dispatch('loadNotification', 'n4')).resolves.toBe(
          added
        )

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(
          `${notificationsUrl}/n4`
        )
        expect(ids(store.getters.notifications)).toEqual([
          'n1',
          'n4',
          'n2',
          'n3'
        ])
      })

      test('replaces a notification already listed', async () => {
        const store = await buildLoadedStore()
        client.pget.mockResolvedValueOnce(
          notification('n2', '2026-09-09T10:00:00', { read: true })
        )

        await store.dispatch('loadNotification', 'n2')

        expect(ids(store.getters.notifications)).toEqual(['n1', 'n2', 'n3'])
        expect(getNotification(store, 'n2').read).toBe(true)
      })

      test('clearNotifications empties the list', async () => {
        const store = await buildLoadedStore()

        store.dispatch('clearNotifications')

        expect(store.getters.notifications).toEqual([])
        expect(store.getters.notificationCount).toBe(2)
      })
    })

    describe('counter', () => {
      test.each([
        { action: 'incrementNotificationCounter', from: 2, to: 3 },
        { action: 'decrementNotificationCounter', from: 2, to: 1 },
        { action: 'resetNotificationCounter', from: 2, to: 0 }
      ])('$action goes from $from to $to', async ({ action, from, to }) => {
        const store = await buildLoadedStore(from)

        store.dispatch(action)

        expect(store.getters.notificationCount).toBe(to)
      })

      test('a decrement stops at zero', async () => {
        const store = await buildLoadedStore(0)

        store.dispatch('decrementNotificationCounter')

        expect(store.getters.notificationCount).toBe(0)
      })

      test('tells a new notification from the count', async () => {
        const store = await buildStore(loadNotifications)
        expect(store.getters.isNewNotification).toBe(false)

        store.commit(SET_NOTIFICATION_COUNT, 3)
        store.commit(SET_NOTIFICATION_COUNT, 3)

        expect(store.getters.notificationCount).toBe(3)
        expect(store.getters.isNewNotification).toBe(true)
      })
    })

    describe('read status', () => {
      test('marks every notification as read and clears the counter', async () => {
        const store = await buildLoadedStore()
        client.ppost.mockResolvedValueOnce({ success: true })

        await store.dispatch('markAllNotificationsAsRead')

        expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
          '/api/actions/user/notifications/mark-all-as-read',
          {}
        )
        expect(store.getters.notifications.every(({ read }) => read)).toBe(true)
        expect(store.getters.notificationCount).toBe(0)
      })

      test('keeps the list and gives back its unread entries and the counter when the server refuses to mark all as read', async () => {
        // The counter covers unread entries past the loaded page too.
        const store = await buildLoadedStore(5)
        const error = new Error('Server error')
        client.ppost.mockRejectedValueOnce(error)

        await expect(store.dispatch('markAllNotificationsAsRead')).rejects.toBe(
          error
        )

        expect(client.pget).not.toHaveBeenCalled()
        expect(ids(store.getters.notifications)).toEqual(['n1', 'n2', 'n3'])
        expect(store.getters.notifications.map(({ read }) => read)).toEqual([
          true,
          false,
          false
        ])
        expect(store.getters.notificationCount).toBe(5)
      })

      test('keeps a notification counted during a refused mark all', async () => {
        const store = await buildLoadedStore(5)
        const error = new Error('Server error')
        let refuse
        client.ppost.mockReturnValueOnce(
          new Promise((resolve, reject) => {
            refuse = reject
          })
        )

        const marking = store.dispatch('markAllNotificationsAsRead')
        store.dispatch('incrementNotificationCounter')
        refuse(error)

        await expect(marking).rejects.toBe(error)
        expect(store.getters.notificationCount).toBe(6)
      })

      test('applies the mark all event of another tab without a request', async () => {
        const store = await buildLoadedStore()

        await expect(
          store.dispatch('markAllNotificationsAsReadLocal')
        ).resolves.toBe(true)

        expect(client.ppost).not.toHaveBeenCalled()
        expect(store.getters.notifications.every(({ read }) => read)).toBe(true)
        expect(store.getters.notificationCount).toBe(0)
      })

      test.each([
        { title: 'an unread entry', id: 'n2', read: true, count: 1 },
        { title: 'a read entry', id: 'n1', read: false, count: 3 }
      ])('toggles $title and the counter', async ({ id, read, count }) => {
        const store = await buildLoadedStore()
        client.pput.mockResolvedValueOnce({})

        await store.dispatch(
          'toggleNotificationReadStatus',
          getNotification(store, id)
        )

        expect(client.pput).toHaveBeenCalledExactlyOnceWith(
          `${notificationsUrl}/${id}`,
          { read }
        )
        expect(getNotification(store, id).read).toBe(read)
        expect(store.getters.notificationCount).toBe(count)
      })

      test('stops the counter at zero, so the next notification still shows', async () => {
        const store = await buildLoadedStore(0)
        client.pput.mockResolvedValueOnce({})

        await store.dispatch(
          'toggleNotificationReadStatus',
          getNotification(store, 'n2')
        )

        expect(store.getters.notificationCount).toBe(0)

        store.dispatch('incrementNotificationCounter')

        expect(store.getters.isNewNotification).toBe(true)
      })

      test('restores the entry and the counter when the server refuses', async () => {
        const store = await buildLoadedStore()
        const error = new Error('Server error')
        client.pput.mockRejectedValueOnce(error)

        await expect(
          store.dispatch(
            'toggleNotificationReadStatus',
            getNotification(store, 'n2')
          )
        ).rejects.toBe(error)

        expect(getNotification(store, 'n2').read).toBe(false)
        expect(store.getters.notificationCount).toBe(2)
      })

      test('gives back a counter stopped at zero when the server refuses', async () => {
        const store = await buildLoadedStore(0)
        const error = new Error('Server error')
        client.pput.mockRejectedValueOnce(error)

        await expect(
          store.dispatch(
            'toggleNotificationReadStatus',
            getNotification(store, 'n2')
          )
        ).rejects.toBe(error)

        expect(getNotification(store, 'n2').read).toBe(false)
        expect(store.getters.notificationCount).toBe(0)
      })

      test('keeps a counter stopped at zero when the entry was deleted on the server', async () => {
        const store = await buildLoadedStore(0)
        // Imported after the reset of the modules, to mark the failure in the
        // same lib/errors as the store.
        const { buildRefusal } = await import('../fixtures/refusal')
        client.pput.mockRejectedValueOnce(buildRefusal(404))

        await store.dispatch(
          'toggleNotificationReadStatus',
          getNotification(store, 'n2')
        )

        expect(getNotification(store, 'n2')).toBeUndefined()
        expect(store.getters.notificationCount).toBe(0)
      })

      test('keeps the toggle of another tab during a refused one', async () => {
        const store = await buildLoadedStore(3)
        const error = new Error('Server error')
        let refuse
        client.pput.mockReturnValueOnce(
          new Promise((resolve, reject) => {
            refuse = reject
          })
        )

        const toggling = store.dispatch(
          'toggleNotificationReadStatus',
          getNotification(store, 'n2')
        )
        store.dispatch(
          'toggleNotificationReadStatusLocal',
          getNotification(store, 'n3')
        )
        refuse(error)

        await expect(toggling).rejects.toBe(error)
        expect(getNotification(store, 'n2').read).toBe(false)
        expect(getNotification(store, 'n3').read).toBe(true)
        expect(store.getters.notificationCount).toBe(2)
      })

      test('applies the toggle of another tab without a request', async () => {
        const store = await buildLoadedStore()
        const entry = getNotification(store, 'n2')

        await expect(
          store.dispatch('toggleNotificationReadStatusLocal', entry)
        ).resolves.toBe(entry)

        expect(client.pput).not.toHaveBeenCalled()
        expect(entry.read).toBe(true)
        expect(store.getters.notificationCount).toBe(1)
      })
    })

    test('hands a preview to the notification of its comment', async () => {
      const store = await buildLoadedStore()

      store.commit(NOTIFICATION_ADD_PREVIEW, {
        commentId: 'comment-3',
        previewId: 'preview-1'
      })

      expect(getNotification(store, 'n3').preview_file_id).toBe('preview-1')
      expect(getNotification(store, 'n1').preview_file_id).toBeUndefined()
    })

    test('ignores a preview of a comment nobody was notified of', async () => {
      const store = await buildLoadedStore()

      store.commit(NOTIFICATION_ADD_PREVIEW, {
        commentId: 'unknown',
        previewId: 'preview-1'
      })

      expect(
        store.getters.notifications.some(item => item.preview_file_id)
      ).toBe(false)
    })

    test('RESET_ALL empties the list and the counter', async () => {
      const store = await buildLoadedStore()

      store.commit(RESET_ALL)

      expect(store.getters.notifications).toEqual([])
      expect(store.getters.notificationCount).toBe(0)
      expect(store.getters.isNewNotification).toBe(false)
    })
  })

  describe('concepts', () => {
    const rootGetters = { currentProduction: () => ({ id: productionId }) }

    const buildConceptStore = options =>
      buildStore(loadConcepts, { getters: rootGetters, ...options })

    const buildLoadedStore = async () => {
      const store = await buildConceptStore()
      client.pget.mockResolvedValueOnce(buildConcepts())
      await store.dispatch('loadConcepts')
      client.pget.mockClear()
      return store
    }

    const select = (store, conceptIds) =>
      store.dispatch(
        'addSelectedConcepts',
        new Map(
          conceptIds.map(id => [
            id,
            store.getters.conceptMap.get(id) || { id }
          ])
        )
      )

    const parents = store =>
      store.getters.concepts.map(({ parent_id: parentId }) => parentId)

    const conceptIds = ['concept-1', 'concept-2', 'concept-3']

    describe('list', () => {
      test('loads the concepts of the production, ready for their cards', async () => {
        const store = await buildConceptStore()
        client.pget.mockResolvedValueOnce(buildConcepts())

        await store.dispatch('loadConcepts')

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(
          `/api/data/concepts/with-tasks?project_id=${productionId}`
        )
        expect(ids(store.getters.concepts)).toEqual(conceptIds)
        expect([...store.getters.conceptMap.keys()]).toEqual(conceptIds)
        const [concept, conceptWithoutTask] = store.getters.concepts
        expect(concept.full_name).toBe('Concept')
        expect(concept.last_comment_date).toBe('2026-10-02T10:00:00')
        expect(concept.tasks[1]).toMatchObject({
          entity_name: '',
          project_id: productionId
        })
        expect(conceptWithoutTask.full_name).toBe('Concept')
      })

      test('drops the previous list while a reload runs', async () => {
        const store = await buildLoadedStore()
        const answer = holdRequest('pget')

        const loading = store.dispatch('loadConcepts')

        expect(store.getters.concepts).toEqual([])
        expect(store.getters.conceptMap.size).toBe(0)
        answer([])
        await loading
      })

      test('leaves no stale concept after a failed load', async () => {
        const store = await buildLoadedStore()
        const error = new Error('Server error')
        client.pget.mockRejectedValueOnce(error)

        await expect(store.dispatch('loadConcepts')).rejects.toBe(error)

        expect(store.getters.concepts).toEqual([])
        expect(store.getters.conceptMap.size).toBe(0)
      })

      test('creates a concept in its project and its folder', async () => {
        const store = await buildConceptStore({
          actions: {
            commentTaskWithPreview: () => ({
              preview: { id: 'preview-1', status: 'ready' }
            }),
            createTask: () => ({ id: 'task-1', task_status_id: 'status-1' }),
            setLastTaskPreview: () => {}
          },
          getters: {
            ...rootGetters,
            taskTypes: () => [{ id: 'type-1', for_entity: 'Concept' }]
          }
        })
        const form = new FormData()
        form.set('file', new File(['content'], 'hero.png'))
        client.ppost.mockResolvedValueOnce({
          id: 'concept-4',
          project_id: productionId
        })

        const concept = await store.dispatch('newConcept', {
          form,
          parentId: 'folder-1',
          production: { id: productionId }
        })

        expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
          `/api/data/projects/${productionId}/concepts`,
          {
            name: expect.stringMatching(/^hero\.png-.+/),
            parent_id: 'folder-1'
          }
        )
        expect(ids(store.getters.concepts)).toEqual(['concept-4'])
        expect(store.getters.conceptMap.get('concept-4').id).toBe(concept.id)
      })

      test('edits a listed concept in place', async () => {
        const store = await buildLoadedStore()
        const answer = { id: 'concept-1', description: 'Hero sheet' }
        const data = { id: 'concept-1', description: 'Hero sheet' }
        client.pput.mockResolvedValueOnce(answer)

        await expect(store.dispatch('editConcept', data)).resolves.toBe(answer)

        expect(client.pput).toHaveBeenCalledExactlyOnceWith(
          '/api/data/entities/concept-1',
          data
        )
        expect(ids(store.getters.concepts)).toEqual(conceptIds)
        const [listed] = store.getters.concepts
        expect(listed.description).toBe('Hero sheet')
        expect(listed.tasks).toHaveLength(2)
        expect(store.getters.conceptMap.get('concept-1').description).toBe(
          'Hero sheet'
        )
      })

      test('lists an edited concept it did not hold', async () => {
        const store = await buildLoadedStore()
        client.pput.mockResolvedValueOnce({ id: 'concept-4' })

        await store.dispatch('editConcept', { id: 'concept-4' })

        expect(ids(store.getters.concepts)).toEqual([
          ...conceptIds,
          'concept-4'
        ])
        expect(store.getters.conceptMap.has('concept-4')).toBe(true)
      })

      test('deletes a concept for good', async () => {
        const store = await buildLoadedStore()
        client.pdel.mockResolvedValueOnce({})

        await store.dispatch('deleteConcept', { id: 'concept-2' })

        expect(client.pdel).toHaveBeenCalledExactlyOnceWith(
          '/api/data/concepts/concept-2?force=true'
        )
        expect(ids(store.getters.concepts)).toEqual(['concept-1', 'concept-3'])
        expect(store.getters.conceptMap.has('concept-2')).toBe(false)
      })

      test('keeps the list when the deleted concept is not in it', async () => {
        const store = await buildLoadedStore()
        client.pdel.mockResolvedValueOnce({})

        await store.dispatch('deleteConcept', { id: 'unknown' })

        expect(ids(store.getters.concepts)).toEqual(conceptIds)
      })

      test('keeps the concept when the deletion fails', async () => {
        const store = await buildLoadedStore()
        const error = new Error('Server error')
        client.pdel.mockRejectedValueOnce(error)

        await expect(
          store.dispatch('deleteConcept', { id: 'concept-2' })
        ).rejects.toBe(error)

        expect(ids(store.getters.concepts)).toEqual(conceptIds)
        expect(store.getters.conceptMap.has('concept-2')).toBe(true)
      })
    })

    describe('selection', () => {
      const deleteUrl = `/api/actions/projects/${productionId}/delete-entities?force=true`

      test('grows until it is cleared', async () => {
        const store = await buildLoadedStore()

        select(store, ['concept-1'])
        select(store, ['concept-2'])

        expect([...store.getters.selectedConcepts.keys()]).toEqual([
          'concept-1',
          'concept-2'
        ])

        store.dispatch('clearSelectedConcepts')

        expect(store.getters.selectedConcepts.size).toBe(0)
      })

      test('deletes the active concepts of a mixed selection', async () => {
        const store = await buildLoadedStore()
        select(store, ['concept-1', 'concept-3'])
        client.ppost.mockResolvedValueOnce({})

        await store.dispatch('deleteSelectedConcepts')

        expect(client.ppost).toHaveBeenCalledExactlyOnceWith(deleteUrl, [
          'concept-1'
        ])
        expect(ids(store.getters.concepts)).toEqual(['concept-2', 'concept-3'])
        expect(store.getters.conceptMap.has('concept-1')).toBe(false)
      })

      test('deletes a selection of canceled concepts', async () => {
        const store = await buildLoadedStore()
        select(store, ['concept-3'])
        client.ppost.mockResolvedValueOnce({})

        await store.dispatch('deleteSelectedConcepts')

        expect(client.ppost).toHaveBeenCalledExactlyOnceWith(deleteUrl, [
          'concept-3'
        ])
        expect(ids(store.getters.concepts)).toEqual(['concept-1', 'concept-2'])
      })

      test('leaves out a selected concept gone from the list', async () => {
        const store = await buildLoadedStore()
        select(store, ['concept-1', 'gone'])
        client.ppost.mockResolvedValueOnce({})

        await store.dispatch('deleteSelectedConcepts')

        expect(client.ppost).toHaveBeenCalledExactlyOnceWith(deleteUrl, [
          'concept-1'
        ])
      })

      test('sends nothing once no selected concept is left', async () => {
        const store = await buildLoadedStore()
        select(store, ['gone'])

        await store.dispatch('deleteSelectedConcepts')

        expect(client.ppost).not.toHaveBeenCalled()
        expect(ids(store.getters.concepts)).toEqual(conceptIds)
      })

      test('keeps the concepts when the deletion fails', async () => {
        const store = await buildLoadedStore()
        select(store, ['concept-1'])
        const error = new Error('Server error')
        client.ppost.mockRejectedValueOnce(error)

        await expect(store.dispatch('deleteSelectedConcepts')).rejects.toBe(
          error
        )

        expect(ids(store.getters.concepts)).toEqual(conceptIds)
      })
    })

    describe('folders', () => {
      const foldersUrl = `/api/data/projects/${productionId}/concept-folders`

      const buildFolders = () => [
        { id: 'folder-2', name: 'Sets' },
        { id: 'folder-1', name: 'Characters' }
      ]

      const buildStoreWithFolders = async () => {
        const store = await buildLoadedStore()
        client.pget.mockResolvedValueOnce(buildFolders())
        await store.dispatch('loadConceptFolders')
        client.pget.mockClear()
        return store
      }

      test('loads the folders by name', async () => {
        const store = await buildConceptStore()
        client.pget.mockResolvedValueOnce(buildFolders())

        await store.dispatch('loadConceptFolders')

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(foldersUrl)
        expect(names(store.getters.conceptFolders)).toEqual([
          'Characters',
          'Sets'
        ])
      })

      test('creates a folder at its place in the name order', async () => {
        const store = await buildStoreWithFolders()
        const folder = { id: 'folder-3', name: 'Props' }
        client.ppost.mockResolvedValueOnce(folder)

        await expect(
          store.dispatch('newConceptFolder', 'Props')
        ).resolves.toBe(folder)

        expect(client.ppost).toHaveBeenCalledExactlyOnceWith(foldersUrl, {
          name: 'Props'
        })
        expect(names(store.getters.conceptFolders)).toEqual([
          'Characters',
          'Props',
          'Sets'
        ])
      })

      test('renames a folder, the name only, and sorts the list again', async () => {
        const store = await buildStoreWithFolders()
        const folder = { id: 'folder-1', name: 'Vehicles' }
        client.pput.mockResolvedValueOnce(folder)

        await expect(
          store.dispatch('editConceptFolder', {
            id: 'folder-1',
            name: 'Vehicles',
            project_id: productionId
          })
        ).resolves.toBe(folder)

        expect(client.pput).toHaveBeenCalledExactlyOnceWith(
          '/api/data/concept-folders/folder-1',
          { name: 'Vehicles' }
        )
        expect(names(store.getters.conceptFolders)).toEqual([
          'Sets',
          'Vehicles'
        ])
      })

      test('deletes a folder and hands its concepts back to the root', async () => {
        const store = await buildStoreWithFolders()
        client.pdel.mockResolvedValueOnce({})

        await store.dispatch('deleteConceptFolder', { id: 'folder-1' })

        expect(client.pdel).toHaveBeenCalledExactlyOnceWith(
          '/api/data/concept-folders/folder-1'
        )
        expect(names(store.getters.conceptFolders)).toEqual(['Sets'])
        expect(parents(store)).toEqual([null, null, null])
      })

      test('moves the concepts the server moved, and only those', async () => {
        const store = await buildLoadedStore()
        client.ppost.mockResolvedValueOnce(['concept-1'])

        await store.dispatch('moveConcepts', {
          conceptIds: ['concept-1', 'concept-3'],
          folderId: 'folder-2'
        })

        expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
          `/api/actions/projects/${productionId}/move-concepts`,
          {
            concept_ids: ['concept-1', 'concept-3'],
            concept_folder_id: 'folder-2'
          }
        )
        expect(parents(store)).toEqual(['folder-2', 'folder-1', null])
      })

      test('leaves the folders alone when a request fails', async () => {
        const store = await buildStoreWithFolders()
        const error = new Error('Server error')
        client.pput.mockRejectedValueOnce(error)

        await expect(
          store.dispatch('editConceptFolder', {
            id: 'folder-1',
            name: 'Vehicles'
          })
        ).rejects.toBe(error)

        expect(names(store.getters.conceptFolders)).toEqual([
          'Characters',
          'Sets'
        ])
      })
    })

    describe('linked concepts', () => {
      test('lists the concepts linked to an entity', async () => {
        const store = await buildConceptStore()
        client.pget.mockResolvedValueOnce(buildConcepts())

        await store.dispatch('loadLinkedConcepts', { id: 'asset-1' })

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(
          '/api/data/entities/asset-1/entities-linked/with-tasks'
        )
        expect(ids(store.getters.linkedConcepts)).toEqual(conceptIds)
        expect(store.getters.linkedConcepts[0].full_name).toBe('Concept')
      })

      test('lists none for the next entity when the request fails', async () => {
        const store = await buildConceptStore()
        client.pget.mockResolvedValueOnce(buildConcepts())
        await store.dispatch('loadLinkedConcepts', { id: 'asset-1' })
        const error = new Error('Server error')
        client.pget.mockRejectedValueOnce(error)
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})

        await store.dispatch('loadLinkedConcepts', { id: 'asset-2' })

        expect(consoleError).toHaveBeenCalledWith(error)
        expect(store.getters.linkedConcepts).toEqual([])
      })
    })

    test('RESET_ALL empties the lists and the map', async () => {
      const store = await buildLoadedStore()
      client.pget.mockResolvedValueOnce(buildConcepts())
      await store.dispatch('loadLinkedConcepts', { id: 'asset-1' })
      client.pget.mockResolvedValueOnce([{ id: 'folder-1', name: 'Sets' }])
      await store.dispatch('loadConceptFolders')

      store.commit(RESET_ALL)

      expect(store.getters.concepts).toEqual([])
      expect(store.getters.conceptMap.size).toBe(0)
      expect(store.getters.conceptFolders).toEqual([])
      expect(store.getters.linkedConcepts).toEqual([])
    })

    test('RESET_ALL forgets the selection', async () => {
      const store = await buildLoadedStore()
      select(store, ['concept-1'])

      store.commit(RESET_ALL)

      expect(store.getters.selectedConcepts.size).toBe(0)
    })

    test('RESET_ALL forgets a concept edited before any load', async () => {
      const store = await buildConceptStore()
      client.pput.mockResolvedValueOnce({ id: 'concept-1' })
      await store.dispatch('editConcept', { id: 'concept-1' })

      store.commit(RESET_ALL)

      expect(store.getters.concepts).toEqual([])
      expect(store.getters.conceptMap.size).toBe(0)
    })
  })

  describe('task statuses', () => {
    const statusUrl = '/api/data/task-status'

    const buildLoadedStore = async options => {
      const store = await buildStore(loadTaskStatus, options)
      store.commit(LOAD_TASK_STATUSES_END, buildStatuses())
      return store
    }

    const sortedNames = ['Done', 'Old', 'Todo', 'WIP']

    const allNames = store =>
      names([
        ...store.getters.taskStatuses,
        ...store.getters.archivedTaskStatus
      ]).sort()

    describe('list', () => {
      test('loads the statuses by name, the archived ones apart', async () => {
        const store = await buildStore(loadTaskStatus)
        client.pget.mockResolvedValueOnce(buildStatuses())

        await store.dispatch('loadTaskStatuses')

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(statusUrl)
        expect(names(store.getters.taskStatuses)).toEqual([
          'Done',
          'Todo',
          'WIP'
        ])
        expect(names(store.getters.taskStatus)).toEqual([
          'Done',
          'Todo',
          'WIP'
        ])
        expect(names(store.getters.archivedTaskStatus)).toEqual(['Old'])
        expect(store.getters.getTaskStatus('status-todo').name).toBe('Todo')
        expect(store.getters.getTaskStatus('unknown')).toBeUndefined()
      })

      test('fills the same map a consumer read before the load', async () => {
        const store = await buildStore(loadTaskStatus)
        const map = computed(() => store.getters.taskStatusMap)
        const before = map.value
        client.pget.mockResolvedValueOnce(buildStatuses())

        await store.dispatch('loadTaskStatuses')

        expect(map.value).toBe(before)
        expect(before.get('status-todo').name).toBe('Todo')
      })

      test('gives a status with no rights set the ones of the studio', async () => {
        const store = await buildStore(loadTaskStatus)

        store.commit(LOAD_TASK_STATUSES_END, [
          {
            id: 'status-unset',
            name: 'Unset',
            is_artist_allowed: null,
            is_client_allowed: null
          },
          {
            id: 'status-set',
            name: 'Set',
            is_artist_allowed: false,
            is_client_allowed: true
          }
        ])

        expect(store.getters.getTaskStatus('status-unset')).toMatchObject({
          is_artist_allowed: true,
          is_client_allowed: false
        })
        expect(store.getters.taskStatusMap.get('status-set')).toMatchObject({
          is_artist_allowed: false,
          is_client_allowed: true
        })
      })

      test('forgets a status a reload no longer has', async () => {
        const store = await buildLoadedStore()

        store.commit(LOAD_TASK_STATUSES_END, buildStatuses().slice(0, 1))

        expect(store.getters.taskStatusMap.has('status-done')).toBe(false)
        expect(store.getters.taskStatusMap.has('status-wip')).toBe(true)
      })

      test('drops the previous list while a reload runs', async () => {
        const store = await buildLoadedStore()
        const answer = holdRequest('pget')

        const loading = store.dispatch('loadTaskStatuses')

        expect(allNames(store)).toEqual([])
        expect(store.getters.taskStatusMap.size).toBe(0)
        answer([])
        await loading
      })

      test('leaves no stale status after a failed load', async () => {
        const store = await buildLoadedStore()
        const error = new Error('Server error')
        client.pget.mockRejectedValueOnce(error)

        await expect(store.dispatch('loadTaskStatuses')).rejects.toBe(error)

        expect(allNames(store)).toEqual([])
        expect(store.getters.taskStatusMap.size).toBe(0)
      })

      test('updates a known status and keeps the name order', async () => {
        const store = await buildLoadedStore()
        client.pget.mockResolvedValueOnce({ id: 'status-wip', name: 'Active' })

        await store.dispatch('loadTaskStatus', 'status-wip')

        expect(client.pget).toHaveBeenCalledExactlyOnceWith(
          `${statusUrl}/status-wip`
        )
        expect(names(store.getters.taskStatuses)).toEqual([
          'Active',
          'Done',
          'Todo'
        ])
        const status = store.getters.taskStatusMap.get('status-wip')
        expect(status.name).toBe('Active')
        expect(status.short_name).toBe('wip')
      })

      test('adds a status it did not know at its place', async () => {
        const store = await buildLoadedStore()
        client.pget.mockResolvedValueOnce({ id: 'status-new', name: 'Fixed' })

        await store.dispatch('loadTaskStatus', 'status-new')

        expect(names(store.getters.taskStatuses)).toEqual([
          'Done',
          'Fixed',
          'Todo',
          'WIP'
        ])
        expect(store.getters.taskStatusMap.has('status-new')).toBe(true)
      })
    })

    describe('edition', () => {
      const flags = [
        'archived',
        'for_concept',
        'is_artist_allowed',
        'is_client_allowed',
        'is_default',
        'is_done',
        'is_feedback_request',
        'is_retake',
        'is_wip'
      ]

      const buildForm = value => ({
        ...Object.fromEntries(flags.map(flag => [flag, value])),
        color: '#112233',
        description: 'Waits for a review',
        name: 'Review',
        priority: 4,
        short_name: 'rev'
      })

      test.each(flags)(
        'sends %s as the boolean its form field holds',
        async flag => {
          const store = await buildLoadedStore()
          client.ppost.mockResolvedValueOnce({ id: 'status-new', name: 'New' })

          await store.dispatch('newTaskStatus', {
            ...buildForm('false'),
            [flag]: 'true',
            unknown_field: 'dropped'
          })

          expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
            `${statusUrl}/`,
            { ...buildForm(false), [flag]: true }
          )
        }
      )

      test('creates a status at its place in the name order', async () => {
        const store = await buildLoadedStore()
        client.ppost.mockResolvedValueOnce({ id: 'status-new', name: 'Fixed' })

        await store.dispatch('newTaskStatus', buildForm('false'))

        expect(names(store.getters.taskStatuses)).toEqual([
          'Done',
          'Fixed',
          'Todo',
          'WIP'
        ])
        expect(store.getters.taskStatusMap.get('status-new').name).toBe('Fixed')
      })

      test('saves a status and sorts the list again', async () => {
        const store = await buildLoadedStore()
        client.pput.mockResolvedValueOnce({ id: 'status-wip', name: 'Active' })

        await store.dispatch('saveTaskStatus', {
          ...buildForm('true'),
          id: 'status-wip'
        })

        expect(client.pput).toHaveBeenCalledExactlyOnceWith(
          `${statusUrl}/status-wip`,
          buildForm(true)
        )
        expect(names(store.getters.taskStatuses)).toEqual([
          'Active',
          'Done',
          'Todo'
        ])
      })

      test('a new default status takes the flag from the previous one', async () => {
        const store = await buildLoadedStore()
        client.pput.mockResolvedValueOnce({
          id: 'status-wip',
          is_default: true
        })

        await store.dispatch('saveTaskStatus', {
          ...buildForm('true'),
          id: 'status-wip'
        })

        const defaults = store.getters.taskStatuses.filter(
          status => status.is_default
        )
        expect(ids(defaults)).toEqual(['status-wip'])
        expect(store.getters.taskStatusMap.get('status-todo').is_default).toBe(
          false
        )
      })

      test('a status saved as not default leaves the default alone', async () => {
        const store = await buildLoadedStore()

        store.commit(EDIT_TASK_STATUS_END, {
          id: 'status-wip',
          is_default: false
        })

        expect(store.getters.getTaskStatus('status-todo').is_default).toBe(true)
      })

      test('a priority change sends the priority only', async () => {
        const store = await buildLoadedStore()
        client.pput.mockResolvedValueOnce({ id: 'status-wip', priority: 7 })

        await store.dispatch('updateTaskStatusPriority', {
          id: 'status-wip',
          name: 'WIP',
          priority: 7
        })

        expect(client.pput).toHaveBeenCalledExactlyOnceWith(
          `${statusUrl}/status-wip`,
          { priority: 7 }
        )
        expect(store.getters.getTaskStatus('status-wip').priority).toBe(7)
      })

      test.each([[[]], [undefined]])(
        'sends no reorder for the list %j',
        async taskStatusIds => {
          const store = await buildStore(loadTaskStatus)

          await store.dispatch('reorderTaskStatusLinks', {
            projectId: productionId,
            taskStatusIds
          })

          expect(client.ppost).not.toHaveBeenCalled()
        }
      )

      test('deletes a status from the list and from the map', async () => {
        const store = await buildLoadedStore()
        client.pdel.mockResolvedValueOnce({})

        await store.dispatch('deleteTaskStatus', { id: 'status-wip' })

        expect(client.pdel).toHaveBeenCalledExactlyOnceWith(
          `${statusUrl}/status-wip`
        )
        expect(allNames(store)).toEqual(['Done', 'Old', 'Todo'])
        expect(store.getters.taskStatusMap.has('status-wip')).toBe(false)
      })

      test('keeps the list when the deleted status is not in it', async () => {
        const store = await buildLoadedStore()
        client.pdel.mockResolvedValueOnce({})

        await store.dispatch('deleteTaskStatus', { id: 'unknown' })

        expect(allNames(store)).toEqual(sortedNames)
      })

      test.each([
        {
          action: 'newTaskStatus',
          method: 'ppost',
          payload: { name: 'Fixed' }
        },
        {
          action: 'saveTaskStatus',
          method: 'pput',
          payload: { id: 'status-wip', name: 'Active' }
        },
        {
          action: 'updateTaskStatusPriority',
          method: 'pput',
          payload: { id: 'status-wip', priority: 1 }
        },
        {
          action: 'deleteTaskStatus',
          method: 'pdel',
          payload: { id: 'status-wip' }
        }
      ])(
        '$action changes nothing when the server refuses',
        async ({ action, method, payload }) => {
          const store = await buildLoadedStore()
          const error = new Error('Server error')
          client[method].mockRejectedValueOnce(error)

          await expect(store.dispatch(action, payload)).rejects.toBe(error)

          expect(allNames(store)).toEqual(sortedNames)
          expect(store.getters.taskStatusMap.size).toBe(sortedNames.length)
        }
      )
    })

    describe('statuses of the current user', () => {
      const conceptStatuses = [
        {
          id: 'concept-open',
          name: 'Concept open',
          for_concept: true,
          is_artist_allowed: true,
          is_client_allowed: false
        },
        {
          id: 'concept-client',
          name: 'Concept client',
          for_concept: true,
          is_artist_allowed: false,
          is_client_allowed: true
        },
        {
          id: 'concept-old',
          name: 'Concept old',
          for_concept: true,
          archived: true,
          is_artist_allowed: true,
          is_client_allowed: true
        }
      ]

      const productionStatuses = [
        {
          id: 'status-artist',
          name: 'Artist',
          is_artist_allowed: true,
          is_client_allowed: false
        },
        {
          id: 'status-client',
          name: 'Client',
          is_artist_allowed: false,
          is_client_allowed: true
        },
        {
          id: 'status-staff',
          name: 'Staff',
          is_artist_allowed: false,
          is_client_allowed: false
        }
      ]

      const allProductionIds = [
        'status-artist',
        'status-client',
        'status-staff'
      ]

      const buildRoleStore = async role => {
        const production = { id: productionId }
        const store = await buildStore(loadTaskStatus, {
          getters: {
            currentProduction: () => production,
            currentUserRoleForProduction: () => () =>
              role === 'artist' ? 'user' : role,
            getProductionTaskStatuses: () => projectId =>
              projectId === productionId
                ? [...productionStatuses, ...conceptStatuses]
                : [],
            isCurrentUserClient: () => role === 'client',
            isCurrentUserManager: () => role === 'manager',
            isCurrentUserSupervisor: () => role === 'supervisor',
            productionMap: () => new Map([[productionId, production]]),
            productionTaskStatuses: () => productionStatuses
          }
        })
        store.commit(LOAD_TASK_STATUSES_END, [
          ...productionStatuses,
          ...conceptStatuses
        ])
        return store
      }

      test.each([
        { role: 'manager', expected: allProductionIds },
        { role: 'supervisor', expected: allProductionIds },
        { role: 'client', expected: ['status-client'] },
        { role: 'artist', expected: ['status-artist'] }
      ])('$role sees the statuses open to the role', async ({ role, expected }) => {
        const store = await buildRoleStore(role)

        expect(ids(store.getters.taskStatusForCurrentUser)).toEqual(expected)
        expect(
          ids(store.getters.getTaskStatusForCurrentUser(productionId))
        ).toEqual(expected)
      })

      test.each([
        {
          role: 'manager',
          expected: ['concept-client', 'concept-open']
        },
        {
          role: 'supervisor',
          expected: ['concept-client', 'concept-open']
        },
        { role: 'client', expected: ['concept-client'] },
        { role: 'artist', expected: ['concept-open'] }
      ])(
        '$role reads the concept statuses of the studio',
        async ({ role, expected }) => {
          const store = await buildRoleStore(role)

          expect(
            ids(store.getters.getTaskStatusForCurrentUser(null, true))
          ).toEqual(expected)
        }
      )

      test('reads the statuses of the given production', async () => {
        const store = await buildRoleStore('manager')

        expect(store.getters.getTaskStatusForCurrentUser('other')).toEqual([])
      })
    })

    test('RESET_ALL empties the list and the map', async () => {
      const store = await buildLoadedStore()

      store.commit(RESET_ALL)

      expect(allNames(store)).toEqual([])
      expect(store.getters.taskStatusMap.size).toBe(0)
    })
  })
})
