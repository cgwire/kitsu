// @vitest-environment node

import { vi } from 'vitest'

// Importing the tasks module transitively pulls in the root store: stub it so
// no Vuex store is built.
vi.mock('@/store', () => ({ default: {} }))
vi.mock('@sentry/vue', () => ({ captureException: vi.fn() }))
vi.mock('@/store/api/tasks', () => ({
  default: {
    addExtraPreview: vi.fn(),
    addPreview: vi.fn(),
    assignTasks: vi.fn(),
    commentTask: vi.fn(),
    commentTasks: vi.fn((projectId, comments) =>
      Promise.resolve(
        comments.map(comment => ({
          id: `comment-${comment.object_id}`,
          ...comment
        }))
      )
    ),
    copyLastClientComments: vi.fn((projectId, taskIds) =>
      Promise.resolve(
        taskIds
          .filter(taskId => taskId !== 'task-2')
          .map(taskId => ({ id: `comment-${taskId}`, object_id: taskId }))
      )
    ),
    deleteAllTasks: vi.fn(),
    deletePreview: vi.fn(),
    deleteTaskComment: vi.fn(),
    editTaskComment: vi.fn(),
    getTask: vi.fn(),
    getTaskComment: vi.fn(),
    getPreviewFile: vi.fn(),
    getTaskComments: vi.fn(),
    uploadPreview: vi.fn(),
    setLastTaskPreviewAsEntityThumbnail: vi.fn(),
    setPreview: vi.fn(),
    pinComment: vi.fn(),
    updatePreviewAnnotation: vi.fn(),
    updatePreviewTrim: vi.fn(),
    updateTask: vi.fn(),
    // Zou answers with the tasks it cleared.
    unassignPersonFromTasks: vi.fn(taskIds => Promise.resolve(taskIds)),
    createEntityTasks: vi.fn(() =>
      Promise.resolve([{ id: 'task-1' }, { id: 'task-2' }])
    ),
    createTasks: vi.fn(),
    setTasksPriority: vi.fn(() =>
      Promise.resolve([{ id: 'task-1', priority: 2, task_type_id: 'type-1' }])
    ),
    subscribeToTasks: vi.fn(() => Promise.resolve()),
    unsubscribeFromTasks: vi.fn(() => Promise.resolve()),
    setTasksMainPreview: vi.fn(() =>
      Promise.resolve([{ id: 'entity-1', preview_file_id: 'preview-1' }])
    )
  }
}))
vi.mock('@/store/api/playlists', () => ({
  default: { getEntityPreviewFiles: vi.fn() }
}))

import * as Sentry from '@sentry/vue'
import { computed, effectScope } from 'vue'
import { createStore } from 'vuex'

import errors from '@/lib/errors'
import playlistsApi from '@/store/api/playlists'
import tasksApi from '@/store/api/tasks'
import assetsStore from '@/store/modules/assets'
import editsStore from '@/store/modules/edits'
import episodesStore from '@/store/modules/episodes'
import tasksStore from '@/store/modules/tasks'
import peopleStore from '@/store/modules/people'
import previewsStore from '@/store/modules/previews'
import sequencesStore from '@/store/modules/sequences'
import shotsStore from '@/store/modules/shots'
import taskStatusStore from '@/store/modules/taskstatus'
import userStore from '@/store/modules/user'

import { recordUnhandledRejections } from '../fixtures/unhandled-rejections'

describe('Tasks store', () => {
  describe('Comment author resolution', () => {
    const studioPerson = {
      id: 'person-studio',
      first_name: 'Studio',
      last_name: 'Member',
      full_name: 'Studio Member (live)',
      role: 'manager',
      has_avatar: false
    }

    beforeEach(() => {
      peopleStore.cache.personMap = new Map([['person-studio', studioPerson]])
    })

    afterEach(() => {
      peopleStore.cache.personMap = new Map()
    })

    test('LOAD_TASK_COMMENTS_END prefers personMap over embedded author', () => {
      const state = { taskComments: {}, taskPreviews: {} }
      const comments = [
        {
          id: 'comment-studio',
          person_id: 'person-studio',
          created_at: '2026-05-20T10:00:00',
          pinned: false,
          // Embedded author is stale; the live personMap must win.
          person: { id: 'person-studio', full_name: 'Studio Member (stale)' }
        }
      ]
      tasksStore.mutations.LOAD_TASK_COMMENTS_END(state, {
        taskId: 'task-1',
        comments
      })
      const [comment] = state.taskComments['task-1']
      expect(comment.person.full_name).toEqual('Studio Member (live)')
    })

    test('LOAD_TASK_COMMENTS_END falls back to the embedded guest author', () => {
      const state = { taskComments: {}, taskPreviews: {} }
      const comments = [
        {
          id: 'comment-guest',
          person_id: 'person-guest',
          created_at: '2026-05-20T11:00:00',
          pinned: false,
          // Guests are absent from personMap; the API embeds the author.
          person: {
            id: 'person-guest',
            first_name: 'Guest',
            last_name: 'Author',
            full_name: 'Guest Author',
            role: 'client',
            has_avatar: false
          }
        }
      ]
      tasksStore.mutations.LOAD_TASK_COMMENTS_END(state, {
        taskId: 'task-1',
        comments
      })
      const [comment] = state.taskComments['task-1']
      expect(comment.person.full_name).toEqual('Guest Author')
      // addAdditionalInformation enriches the embedded author for the avatar.
      expect(comment.person.initials).toEqual('GA')
      expect(comment.person.name).toEqual('Guest Author')
    })

    test('LOAD_TASK_COMMENTS_END resolves embedded reply authors too', () => {
      const state = { taskComments: {}, taskPreviews: {} }
      const comments = [
        {
          id: 'comment-studio',
          person_id: 'person-studio',
          created_at: '2026-05-20T10:00:00',
          pinned: false,
          person: studioPerson,
          replies: [
            {
              id: 'reply-guest',
              person_id: 'person-guest',
              person: {
                id: 'person-guest',
                first_name: 'Guest',
                last_name: 'Author',
                full_name: 'Guest Author',
                role: 'client'
              }
            }
          ]
        }
      ]
      tasksStore.mutations.LOAD_TASK_COMMENTS_END(state, {
        taskId: 'task-1',
        comments
      })
      const [comment] = state.taskComments['task-1']
      expect(comment.replies[0].person.full_name).toEqual('Guest Author')
      expect(comment.replies[0].person.initials).toEqual('GA')
    })

    test('ADD_REPLY_TO_COMMENT resolves the embedded guest reply author', () => {
      const comment = { id: 'comment-studio', replies: [] }
      const reply = {
        id: 'reply-guest',
        person_id: 'person-guest',
        person: {
          id: 'person-guest',
          first_name: 'Guest',
          last_name: 'Author',
          full_name: 'Guest Author',
          role: 'client'
        }
      }
      tasksStore.mutations.ADD_REPLY_TO_COMMENT({}, { comment, reply })
      expect(comment.replies[0].person.full_name).toEqual('Guest Author')
      expect(comment.replies[0].person.initials).toEqual('GA')
    })

    test('UPDATE_COMMENT_REPLIES resolves the realtime reply author', () => {
      const state = {
        taskComments: {
          'task-1': [{ id: 'comment-studio', replies: [] }]
        }
      }
      // The comment:reply payload carries person_id and no embedded author.
      tasksStore.mutations.UPDATE_COMMENT_REPLIES(state, {
        id: 'comment-studio',
        object_id: 'task-1',
        person_id: 'person-studio',
        replies: [{ id: 'reply-studio', person_id: 'person-studio' }]
      })
      const [reply] = state.taskComments['task-1'][0].replies
      expect(reply.person.full_name).toEqual('Studio Member (live)')
      expect(reply.person.initials).toEqual('SM')
    })

    test('UPDATE_COMMENT_REPLIES applies the draft flag of an update', () => {
      const state = {
        taskComments: {
          'task-1': [{ id: 'comment-studio', replies: [], is_draft: true }]
        }
      }
      tasksStore.mutations.UPDATE_COMMENT_REPLIES(state, {
        id: 'comment-studio',
        object_id: 'task-1',
        replies: []
      })
      expect(state.taskComments['task-1'][0].is_draft).toBe(true)

      tasksStore.mutations.UPDATE_COMMENT_REPLIES(state, {
        id: 'comment-studio',
        object_id: 'task-1',
        replies: [],
        is_draft: false
      })
      expect(state.taskComments['task-1'][0].is_draft).toBe(false)
    })

    test('UPDATE_COMMENT_REPLIES ignores a comment absent from the store', () => {
      const state = { taskComments: { 'task-1': [] } }
      expect(() =>
        tasksStore.mutations.UPDATE_COMMENT_REPLIES(state, {
          id: 'comment-unknown',
          object_id: 'task-1',
          replies: []
        })
      ).not.toThrow()
    })

    test('UPDATE_COMMENT_CHECKLIST ignores a comment absent from the store', () => {
      const state = { taskComments: { 'task-1': [] } }
      expect(() =>
        tasksStore.mutations.UPDATE_COMMENT_CHECKLIST(state, {
          comment: { id: 'comment-unknown', object_id: 'task-1' },
          checklist: []
        })
      ).not.toThrow()
    })

    test('ADD_ATTACHMENT_TO_COMMENT ignores an untracked task', () => {
      const state = { taskComments: {} }
      expect(() =>
        tasksStore.mutations.ADD_ATTACHMENT_TO_COMMENT(state, {
          comment: { id: 'comment-1', object_id: 'task-unknown' },
          attachmentFiles: [{ id: 'file-1' }]
        })
      ).not.toThrow()
    })
  })

  describe('batch actions', () => {
    beforeEach(() => {
      vi.clearAllMocks()
    })

    test('unassignPersonFromTasks sends one request and commits per task', async () => {
      const commit = vi.fn()
      const person = { id: 'person-1' }
      const tasks = [{ id: 'task-1' }, { id: 'task-2' }]
      await tasksStore.actions.unassignPersonFromTasks(
        { commit },
        { tasks, person }
      )
      expect(tasksApi.unassignPersonFromTasks).toHaveBeenCalledTimes(1)
      expect(tasksApi.unassignPersonFromTasks).toHaveBeenCalledWith(
        ['task-1', 'task-2'],
        'person-1'
      )
      expect(commit).toHaveBeenCalledTimes(2)
      expect(commit).toHaveBeenNthCalledWith(1, 'UNASSIGN_TASK', {
        task: tasks[0],
        person
      })
    })

    // A schedule puts back a reassignment Zou refuses, and says so.
    test('unassignPersonFromTasks rejects a refusal and commits nothing', async () => {
      const refusal = Object.assign(new Error('Forbidden'), { status: 403 })
      tasksApi.unassignPersonFromTasks.mockRejectedValueOnce(refusal)
      const commit = vi.fn()

      await expect(
        tasksStore.actions.unassignPersonFromTasks(
          { commit },
          { tasks: [{ id: 'task-1' }], person: { id: 'person-1' } }
        )
      ).rejects.toBe(refusal)
      expect(commit).not.toHaveBeenCalled()
    })

    // Zou answers a refused unassignment, a task out of the departments of a
    // supervisor or deleted meanwhile, with the tasks it cleared only.
    test('unassignPersonFromTasks keeps the tasks Zou leaves out, as a refusal', async () => {
      tasksApi.unassignPersonFromTasks.mockResolvedValueOnce(['task-1'])
      const commit = vi.fn()
      const person = { id: 'person-1' }
      const tasks = [{ id: 'task-1' }, { id: 'task-2' }]

      const error = await tasksStore.actions
        .unassignPersonFromTasks({ commit }, { tasks, person })
        .catch(err => err)

      expect(errors.isRequestFailure(error)).toBe(true)
      expect(error.failedTaskIds).toEqual(['task-2'])
      expect(commit.mock.calls).toEqual([
        ['UNASSIGN_TASK', { task: tasks[0], person }]
      ])
    })

    // The same for an assignment: Zou answers with the tasks it assigned.
    test('assignSelectedTasks rejects the tasks Zou leaves out as a refusal', async () => {
      tasksApi.assignTasks.mockResolvedValueOnce([{ id: 'task-1' }])
      const state = {
        selectedTasks: new Map(),
        taskMap: new Map(
          ['task-1', 'task-2'].map(id => [id, { id, assignees: [] }])
        )
      }
      const commit = (type, payload) =>
        tasksStore.mutations[type](state, payload)

      const error = await tasksStore.actions
        .assignSelectedTasks(
          { commit, state },
          { personId: 'person-1', taskIds: ['task-1', 'task-2'] }
        )
        .catch(err => err)

      expect(errors.isRequestFailure(error)).toBe(true)
      expect(error.failedTaskIds).toEqual(['task-2'])
      expect(state.taskMap.get('task-1').assignees).toEqual(['person-1'])
      expect(state.taskMap.get('task-2').assignees).toEqual([])
    })

    test('unassignPersonFromTasks skips the request on an empty selection', async () => {
      const commit = vi.fn()
      await tasksStore.actions.unassignPersonFromTasks(
        { commit },
        { tasks: [], person: { id: 'person-1' } }
      )
      expect(tasksApi.unassignPersonFromTasks).not.toHaveBeenCalled()
      expect(commit).not.toHaveBeenCalled()
    })

    describe('changeSelectedTaskStatus', () => {
      const context = () => ({
        commit: vi.fn(),
        rootGetters: {},
        state: {
          selectedTasks: new Map([
            ['task-1', true],
            ['task-2', true]
          ]),
          taskMap: new Map([
            [
              'task-1',
              {
                id: 'task-1',
                project_id: 'production-1',
                task_status_id: 'status-wip'
              }
            ],
            [
              'task-2',
              {
                id: 'task-2',
                project_id: 'production-1',
                task_status_id: 'status-retake'
              }
            ]
          ])
        }
      })
      const sentComments = () =>
        tasksApi.commentTasks.mock.calls.flatMap(([, comments]) => comments)

      // My Tasks lists the tasks of several productions, not only those of
      // the current one.
      test('sends the tasks of each production to the route of their production', async () => {
        const { commit, state } = context()
        state.taskMap.get('task-2').project_id = 'production-2'

        await tasksStore.actions.changeSelectedTaskStatus(
          {
            commit,
            rootGetters: { currentProduction: { id: 'production-3' } },
            state
          },
          { taskStatusId: 'status-done', comment: '' }
        )

        expect(
          tasksApi.commentTasks.mock.calls.map(([projectId, comments]) => [
            projectId,
            comments.map(comment => comment.object_id)
          ])
        ).toEqual([
          ['production-1', ['task-1']],
          ['production-2', ['task-2']]
        ])
        const savedTaskIds = commit.mock.calls
          .filter(
            ([type, { comment }]) =>
              type === 'NEW_TASK_COMMENT_END' && !comment.isPending
          )
          .map(([, { taskId }]) => taskId)
        expect(savedTaskIds).toEqual(['task-1', 'task-2'])
      })

      test('leaves out the tasks already on the chosen status', async () => {
        await tasksStore.actions.changeSelectedTaskStatus(context(), {
          taskStatusId: 'status-retake',
          comment: ''
        })

        expect(sentComments()).toEqual([
          {
            object_id: 'task-1',
            task_status_id: 'status-retake',
            comment: '',
            checklist: []
          }
        ])
      })

      test('posts the comment on the tasks already on the chosen status', async () => {
        await tasksStore.actions.changeSelectedTaskStatus(context(), {
          taskStatusId: 'status-retake',
          comment: 'Check the timing'
        })

        expect(sentComments().map(comment => comment.object_id)).toEqual([
          'task-1',
          'task-2'
        ])
      })

      test('keeps the status of each task without a chosen one', async () => {
        const { commit, rootGetters, state } = context()

        await tasksStore.actions.changeSelectedTaskStatus(
          { commit, rootGetters, state },
          { taskStatusId: '', comment: 'Check the timing' }
        )

        expect(sentComments()).toEqual([
          {
            object_id: 'task-1',
            task_status_id: 'status-wip',
            comment: 'Check the timing',
            checklist: []
          },
          {
            object_id: 'task-2',
            task_status_id: 'status-retake',
            comment: 'Check the timing',
            checklist: []
          }
        ])
        // Besides the comments shown while Zou saved them.
        const savedComments = commit.mock.calls.filter(
          ([type, { comment }]) =>
            type === 'NEW_TASK_COMMENT_END' && !comment.isPending
        )
        expect(savedComments).toHaveLength(2)
      })

      test('sends no request without a chosen status or a comment', async () => {
        await tasksStore.actions.changeSelectedTaskStatus(context(), {
          taskStatusId: '',
          comment: ''
        })

        expect(tasksApi.commentTasks).not.toHaveBeenCalled()
      })

      test('sends no request when every task already has the chosen status', async () => {
        const unchanged = context()
        unchanged.state.taskMap.get('task-2').task_status_id = 'status-wip'

        await tasksStore.actions.changeSelectedTaskStatus(unchanged, {
          taskStatusId: 'status-wip',
          comment: ''
        })

        expect(tasksApi.commentTasks).not.toHaveBeenCalled()
      })
    })

    test('changeSelectedPriorities updates the selection in one request', async () => {
      const commit = vi.fn()
      const state = {
        selectedTasks: new Map([
          ['task-1', true],
          ['task-2', true]
        ]),
        taskMap: new Map([
          ['task-1', { id: 'task-1', priority: 0 }],
          // Already at the target priority: must be excluded from the call.
          ['task-2', { id: 'task-2', priority: 2 }]
        ])
      }
      const rootGetters = { taskTypeMap: new Map() }
      await tasksStore.actions.changeSelectedPriorities(
        { commit, state, rootGetters },
        { priority: 2 }
      )
      expect(tasksApi.setTasksPriority).toHaveBeenCalledTimes(1)
      expect(tasksApi.setTasksPriority).toHaveBeenCalledWith(['task-1'], 2)
      expect(commit).toHaveBeenCalledTimes(1)
      expect(commit.mock.calls[0][0]).toEqual('EDIT_TASK_END')
      expect(commit.mock.calls[0][1].task.priority).toEqual(2)
    })

    test('copyLastClientComments sends one request by production', async () => {
      const commit = vi.fn()
      const state = {
        selectedTasks: new Map([
          ['task-1', true],
          ['task-2', true],
          ['task-3', true]
        ]),
        taskMap: new Map([
          ['task-1', { id: 'task-1', project_id: 'production-1' }],
          ['task-2', { id: 'task-2', project_id: 'production-1' }],
          ['task-3', { id: 'task-3', project_id: 'production-2' }]
        ])
      }
      const result = await tasksStore.actions.copyLastClientComments(
        { commit, state },
        { prefix: 'Client:' }
      )
      expect(tasksApi.copyLastClientComments.mock.calls).toEqual([
        ['production-1', ['task-1', 'task-2'], 'Client:'],
        ['production-2', ['task-3'], 'Client:']
      ])
      expect(commit.mock.calls).toEqual([
        [
          'NEW_TASK_COMMENT_END',
          {
            comment: { id: 'comment-task-1', object_id: 'task-1' },
            taskId: 'task-1'
          }
        ],
        [
          'NEW_TASK_COMMENT_END',
          {
            comment: { id: 'comment-task-3', object_id: 'task-3' },
            taskId: 'task-3'
          }
        ]
      ])
      // task-2 has no client comment
      expect(result).toEqual({ nbCopied: 2, nbSkipped: 1 })
    })

    test('subscribeToTasks sends one request and commits per task', async () => {
      const commit = vi.fn()
      await tasksStore.actions.subscribeToTasks({ commit }, ['task-1', 'task-2'])
      expect(tasksApi.subscribeToTasks).toHaveBeenCalledTimes(1)
      expect(tasksApi.subscribeToTasks).toHaveBeenCalledWith(['task-1', 'task-2'])
      expect(commit).toHaveBeenCalledTimes(2)
      expect(commit).toHaveBeenNthCalledWith(1, 'LOAD_TASK_SUBSCRIBE_END', {
        taskId: 'task-1',
        subscribed: true
      })
    })

    test('unsubscribeFromTasks commits subscribed=false per task', async () => {
      const commit = vi.fn()
      await tasksStore.actions.unsubscribeFromTasks(
        { commit },
        ['task-1', 'task-2']
      )
      expect(tasksApi.unsubscribeFromTasks).toHaveBeenCalledTimes(1)
      expect(commit).toHaveBeenCalledTimes(2)
      expect(commit.mock.calls[0][1].subscribed).toBe(false)
    })

    test('setTasksMainPreview maps returned entities back to their task', async () => {
      const commit = vi.fn()
      const state = {
        taskMap: new Map([
          ['task-1', { id: 'task-1', entity: { id: 'entity-1' } }],
          // No preview for this task's entity: skipped server-side.
          ['task-2', { id: 'task-2', entity: { id: 'entity-2' } }]
        ])
      }
      await tasksStore.actions.setTasksMainPreview(
        { commit, dispatch: vi.fn(), state },
        ['task-1', 'task-2']
      )
      expect(tasksApi.setTasksMainPreview).toHaveBeenCalledWith([
        'task-1',
        'task-2'
      ])
      expect(commit).toHaveBeenCalledTimes(1)
      expect(commit).toHaveBeenCalledWith('SET_PREVIEW', {
        taskId: 'task-1',
        entityId: 'entity-1',
        previewId: 'preview-1',
        taskMap: state.taskMap
      })
    })

    test('createEntityTasks commits NEW_TASK_END for each created task', async () => {
      const commit = vi.fn()
      const rootGetters = { currentProduction: { id: 'prod-1' } }
      const tasks = await tasksStore.actions.createEntityTasks(
        { commit, rootGetters },
        { entityId: 'entity-1', taskTypeIds: ['type-1', 'type-2'] }
      )
      expect(tasksApi.createEntityTasks).toHaveBeenCalledTimes(1)
      expect(tasksApi.createEntityTasks).toHaveBeenCalledWith('entity-1', [
        'type-1',
        'type-2'
      ])
      expect(tasks.map(task => task.id)).toEqual(['task-1', 'task-2'])
      expect(commit).toHaveBeenCalledTimes(2)
      expect(commit.mock.calls[0][0]).toEqual('NEW_TASK_END')
      expect(commit.mock.calls[0][1].task).toEqual(tasks[0])
    })
  })

  describe('createTasks action', () => {
    const rootGetters = { currentProduction: { id: 'production-1' } }
    const payload = {
      type: 'sequences',
      task_type_ids: ['type-1'],
      project_id: 'production-1',
      selectionOnly: false
    }

    beforeEach(() => {
      tasksApi.createTasks.mockReset()
    })

    test('commits and returns the created tasks', async () => {
      const commit = vi.fn()
      tasksApi.createTasks.mockResolvedValueOnce([{ id: 'task-1' }])

      const tasks = await tasksStore.actions.createTasks(
        { commit, rootGetters },
        payload
      )

      expect(tasks).toEqual([{ id: 'task-1' }])
      expect(commit.mock.calls.map(([type]) => type)).toEqual([
        'CREATE_TASKS_END'
      ])
    })

    // The Add tasks modal shows the failure and stays open.
    test('rethrows a failed creation', async () => {
      const commit = vi.fn()
      const error = Object.assign(new Error('HTTP 404'), { status: 404 })
      tasksApi.createTasks.mockRejectedValueOnce(error)

      await expect(
        tasksStore.actions.createTasks({ commit, rootGetters }, payload)
      ).rejects.toBe(error)
      expect(commit).not.toHaveBeenCalled()
    })

    // Another production, another episode, or a search replaces the list of
    // the page before the last type is created.
    test.each([
      ['assets', assetsStore],
      ['edits', editsStore],
      ['episodes', episodesStore],
      ['sequences', sequencesStore],
      ['shots', shotsStore]
    ])(
      'creates every type for the %s listed at the start',
      async (type, { cache }) => {
        const { result } = cache
        cache.result = [{ id: 'listed-1' }, { id: 'listed-2' }]
        const getters = { ...rootGetters }
        const commit = vi.fn()
        tasksApi.createTasks
          .mockImplementationOnce(async () => {
            cache.result = [{ id: 'other-1' }]
            getters.currentProduction = { id: 'production-2' }
            return [{ id: 'task-1' }]
          })
          .mockResolvedValueOnce([{ id: 'task-2' }])

        const tasks = await tasksStore.actions.createTasks(
          { commit, rootGetters: getters },
          {
            ...payload,
            type,
            task_type_ids: ['type-1', 'type-2'],
            selectionOnly: true
          }
        )
        cache.result = result

        expect(tasksApi.createTasks.mock.calls).toEqual(
          ['type-1', 'type-2'].map(taskTypeId => [
            {
              type,
              task_type_id: taskTypeId,
              project_id: 'production-1',
              entityIds: ['listed-1', 'listed-2']
            }
          ])
        )
        expect(
          commit.mock.calls.map(([, { production }]) => production.id)
        ).toEqual(['production-1', 'production-1'])
        expect(tasks).toEqual([{ id: 'task-1' }, { id: 'task-2' }])
      }
    )

    test('creates one type after the other, and stops at a refused one', async () => {
      const commit = vi.fn()
      const error = new Error('refused')
      let createFirstType
      tasksApi.createTasks
        .mockReturnValueOnce(
          new Promise(resolve => {
            createFirstType = resolve
          })
        )
        .mockRejectedValueOnce(error)

      const creation = tasksStore.actions.createTasks(
        { commit, rootGetters },
        { ...payload, task_type_ids: ['type-1', 'type-2', 'type-3'] }
      )
      const refusal = expect(creation).rejects.toBe(error)
      await Promise.resolve()
      expect(tasksApi.createTasks).toHaveBeenCalledTimes(1)
      createFirstType([{ id: 'task-1' }])
      await refusal

      expect(
        tasksApi.createTasks.mock.calls.map(([data]) => data.task_type_id)
      ).toEqual(['type-1', 'type-2'])
      expect(commit.mock.calls.map(([, { tasks }]) => tasks)).toEqual([
        [{ id: 'task-1' }]
      ])
    })
  })

  describe('createSelectedTasks action', () => {
    const payload = { type: 'sequences', projectId: 'production-1' }
    // A cell of the list carries its place in the list grid.
    const emptyCell = (entityId, taskTypeId, x, y) => ({
      entity: { id: entityId },
      column: { id: taskTypeId },
      x,
      y
    })
    const createdTask = (entityId, taskTypeId) => ({
      id: `task-${entityId}`,
      entity_id: entityId,
      task_type_id: taskTypeId
    })
    let vuexStore

    const selection = () => ({
      cells: [...vuexStore.state.tasks.selectedValidations.keys()],
      tasks: [...vuexStore.state.tasks.selectedTasks.keys()]
    })
    // The highlighted cells of the Sequences list.
    const highlight = () =>
      [...vuexStore.state.sequences.sequenceSelectionGrid].sort()

    beforeEach(() => {
      tasksApi.createTasks.mockReset()
      vuexStore = createStore({
        modules: {
          sequences: {
            ...sequencesStore,
            state: {
              ...sequencesStore.state,
              selectedSequences: new Map(),
              sequenceSelectionGrid: new Set()
            }
          },
          tasks: {
            ...tasksStore,
            state: {
              ...tasksStore.state,
              selectedTasks: new Map(),
              selectedValidations: new Map(),
              taskMap: new Map()
            }
          }
        }
      })
      vuexStore.commit(
        'ADD_SELECTED_TASK',
        emptyCell('sequence-1', 'type-1', 0, 1)
      )
      vuexStore.commit(
        'ADD_SELECTED_TASK',
        emptyCell('sequence-2', 'type-2', 1, 0)
      )
    })

    test('selects the created tasks in place of their cells', async () => {
      tasksApi.createTasks
        .mockResolvedValueOnce([createdTask('sequence-1', 'type-1')])
        .mockResolvedValueOnce([createdTask('sequence-2', 'type-2')])

      await vuexStore.dispatch('createSelectedTasks', payload)

      expect(selection()).toEqual({
        cells: [],
        tasks: ['task-sequence-1', 'task-sequence-2']
      })
      expect(highlight()).toEqual(['0-1', '1-0'])
    })

    // The action panel gets the first failure.
    test('rethrows the first failure and keeps the failed cells', async () => {
      const error = new Error('HTTP 500')
      tasksApi.createTasks
        .mockRejectedValueOnce(error)
        .mockRejectedValueOnce(new Error('HTTP 404'))

      await expect(
        vuexStore.dispatch('createSelectedTasks', payload)
      ).rejects.toBe(error)
      expect(tasksApi.createTasks).toHaveBeenCalledTimes(2)
      expect(selection()).toEqual({
        cells: ['sequence-1-type-1', 'sequence-2-type-2'],
        tasks: []
      })
      expect(highlight()).toEqual(['0-1', '1-0'])
    })

    // A task type that keeps failing must not block the others.
    test('creates the other task types after a failed one', async () => {
      const error = new Error('HTTP 404')
      tasksApi.createTasks
        .mockRejectedValueOnce(error)
        .mockResolvedValueOnce([createdTask('sequence-2', 'type-2')])

      await expect(
        vuexStore.dispatch('createSelectedTasks', payload)
      ).rejects.toBe(error)
      expect(tasksApi.createTasks).toHaveBeenCalledTimes(2)
      expect(tasksApi.createTasks).toHaveBeenLastCalledWith(
        expect.objectContaining({
          task_type_id: 'type-2',
          entityIds: ['sequence-2']
        })
      )
      expect(vuexStore.state.tasks.taskMap.has('task-sequence-2')).toBe(true)
      expect(selection()).toEqual({ cells: ['sequence-1-type-1'], tasks: [] })
      expect(highlight()).toEqual(['0-1'])
    })

    // A selected task would close the task creation bar, and its error with
    // it: the selection keeps the cells still to create.
    test('keeps only the cells still empty selected after a failure', async () => {
      const error = new Error('HTTP 500')
      tasksApi.createTasks
        .mockResolvedValueOnce([createdTask('sequence-1', 'type-1')])
        .mockRejectedValueOnce(error)

      await expect(
        vuexStore.dispatch('createSelectedTasks', payload)
      ).rejects.toBe(error)
      expect(selection()).toEqual({ cells: ['sequence-2-type-2'], tasks: [] })
      expect(highlight()).toEqual(['1-0'])
      expect(vuexStore.state.tasks.taskMap.has('task-sequence-1')).toBe(true)
    })

    // An answer the store cannot read stands for an error while storing.
    test('unselects the created cells when storing fails', async () => {
      tasksApi.createTasks
        .mockResolvedValueOnce([createdTask('sequence-1', 'type-1')])
        .mockResolvedValueOnce(null)

      await expect(
        vuexStore.dispatch('createSelectedTasks', payload)
      ).rejects.toThrow(TypeError)
      expect(selection()).toEqual({ cells: ['sequence-2-type-2'], tasks: [] })
      expect(highlight()).toEqual(['1-0'])
    })

    test('leaves a selection cleared during the creation alone', async () => {
      let answer
      tasksApi.createTasks
        .mockReturnValueOnce(
          new Promise(resolve => {
            answer = resolve
          })
        )
        .mockResolvedValueOnce([createdTask('sequence-2', 'type-2')])

      const creation = vuexStore.dispatch('createSelectedTasks', payload)
      vuexStore.commit('CLEAR_SELECTED_TASKS')
      answer([createdTask('sequence-1', 'type-1')])
      await creation

      expect(selection()).toEqual({ cells: [], tasks: [] })
      expect(highlight()).toEqual([])
    })

    // The list shows a created task before the other types are created, and
    // a Ctrl+click on its cell unselects it.
    test('does not select again a task unselected during the creation', async () => {
      let answer
      let isSecondTypeSent
      const secondTypeSent = new Promise(resolve => {
        isSecondTypeSent = resolve
      })
      tasksApi.createTasks
        .mockResolvedValueOnce([createdTask('sequence-1', 'type-1')])
        .mockImplementationOnce(() => {
          isSecondTypeSent()
          return new Promise(resolve => {
            answer = resolve
          })
        })

      const creation = vuexStore.dispatch('createSelectedTasks', payload)
      await secondTypeSent
      vuexStore.commit('REMOVE_SELECTED_TASK', {
        ...emptyCell('sequence-1', 'type-1', 0, 1),
        task: vuexStore.state.tasks.taskMap.get('task-sequence-1'),
        isCtrlKey: true
      })
      const countAfterClick = vuexStore.getters.nbSelectedValidations
      answer([createdTask('sequence-2', 'type-2')])
      await creation

      expect(countAfterClick).toBe(1)
      expect(selection()).toEqual({ cells: [], tasks: ['task-sequence-2'] })
      expect(highlight()).toEqual(['1-0'])
    })

    // The action panel hides a failure once the selected cells change.
    test('lets a computed over the selected cells follow a new selection', () => {
      const scope = effectScope()
      const cells = scope.run(() =>
        computed(() => [...vuexStore.getters.selectedValidations.keys()])
      )
      const cellsBefore = cells.value
      vuexStore.commit('CLEAR_SELECTED_TASKS')
      const cellsCleared = cells.value
      vuexStore.commit(
        'ADD_SELECTED_TASK',
        emptyCell('sequence-3', 'type-1', 0, 2)
      )
      const cellsAfter = cells.value
      scope.stop()

      expect([cellsBefore, cellsCleared, cellsAfter]).toEqual([
        ['sequence-1-type-1', 'sequence-2-type-2'],
        [],
        ['sequence-3-type-1']
      ])
    })
  })

  describe('updatePreviewAnnotation action', () => {
    const preview = { id: 'preview-1', task_id: 'task-1' }
    const payload = {
      taskId: 'task-1',
      preview,
      additions: [],
      deletions: [],
      updates: []
    }
    const httpError = status =>
      Object.assign(new Error(`HTTP ${status}`), {
        response: { status },
        status
      })

    beforeEach(() => {
      Sentry.captureException.mockClear()
    })

    // A retry could never succeed: the preview was deleted meanwhile.
    test('drops the save of a deleted preview without reporting it', async () => {
      const commit = vi.fn()
      tasksApi.updatePreviewAnnotation.mockRejectedValueOnce(httpError(404))

      await tasksStore.actions.updatePreviewAnnotation({ commit }, payload)

      expect(commit).not.toHaveBeenCalled()
      expect(Sentry.captureException).not.toHaveBeenCalled()
    })

    test('reports any other failure and rethrows it', async () => {
      const commit = vi.fn()
      const error = httpError(500)
      tasksApi.updatePreviewAnnotation.mockRejectedValueOnce(error)

      await expect(
        tasksStore.actions.updatePreviewAnnotation({ commit }, payload)
      ).rejects.toBe(error)
      expect(Sentry.captureException).toHaveBeenCalledWith(
        error,
        expect.anything()
      )
    })
  })

  describe('pinComment action', () => {
    const pinAndSave = async comment => {
      const state = { taskComments: { 'task-1': [comment] } }
      const commit = (type, payload) =>
        tasksStore.mutations[type](state, payload)
      await tasksStore.actions.pinComment({ commit }, comment)
    }

    test('keeps the pin once saved', async () => {
      const comment = { id: 'comment-1', object_id: 'task-1', pinned: false }
      tasksApi.pinComment.mockResolvedValueOnce({})

      await pinAndSave(comment)

      expect(comment.pinned).toBe(true)
    })

    test('restores the pin and rethrows when the save fails', async () => {
      const comment = { id: 'comment-1', object_id: 'task-1', pinned: false }
      const error = new Error('Request has been terminated')
      tasksApi.pinComment.mockRejectedValueOnce(error)

      await expect(pinAndSave(comment)).rejects.toBe(error)

      expect(comment.pinned).toBe(false)
    })
  })

  describe('editTaskComment action', () => {
    // Zou checks a status sent with an edit against the role, even an unchanged
    // one: an artist could not fix a comment whose status got closed to them.
    const state = { taskComments: {} }
    const editComment = comment => {
      state.taskComments = {
        'task-1': [{ id: 'comment-1', text: 'Old', task_status_id: 'wip' }]
      }
      tasksApi.editTaskComment.mockImplementationOnce(sent =>
        Promise.resolve({ task_status_id: 'wip', ...sent })
      )
      const commit = (type, payload) =>
        tasksStore.mutations[type](state, payload)
      return tasksStore.actions.editTaskComment(
        { commit, state },
        { taskId: 'task-1', comment }
      )
    }
    const sentComment = () => tasksApi.editTaskComment.mock.lastCall[0]

    test('leaves out a status that did not change', async () => {
      await editComment({ id: 'comment-1', text: 'New', task_status_id: 'wip' })

      expect(sentComment()).toEqual({ id: 'comment-1', text: 'New' })
      expect(sentComment()).not.toHaveProperty('task_status_id')
      expect(state.taskComments['task-1'][0]).toMatchObject({
        text: 'New',
        task_status_id: 'wip'
      })
    })

    test('sends a status that changed', async () => {
      await editComment({
        id: 'comment-1',
        text: 'New',
        task_status_id: 'done'
      })

      expect(sentComment()).toEqual({
        id: 'comment-1',
        text: 'New',
        task_status_id: 'done'
      })
      expect(state.taskComments['task-1'][0].task_status_id).toBe('done')
    })
  })

  describe('loadTask action', () => {
    // A press on a schedule bar marked its task with the time of the press,
    // and a reload older than that mark lost its dates.
    test('keeps the dates of the reloaded task', async () => {
      const task = {
        id: 'task-1',
        start_date: '2026-08-03',
        due_date: '2026-08-05',
        updated_at: '2026-08-10 09:00:00'
      }
      const state = { taskMap: new Map([[task.id, task]]) }
      const commit = (type, payload) =>
        tasksStore.mutations[type](state, payload)
      tasksApi.getTask.mockResolvedValueOnce({
        id: 'task-1',
        start_date: '2026-08-17',
        due_date: '2026-08-19',
        updated_at: '2026-08-09T18:00:00',
        project: { name: 'Mushroom' },
        entity: { name: 'Chair' },
        entity_type: { name: 'Asset' }
      })

      await tasksStore.actions.loadTask({ commit, state }, { taskId: 'task-1' })

      expect(task).toMatchObject({
        start_date: '2026-08-17',
        due_date: '2026-08-19'
      })
    })
  })

  describe('updatePreviewAnnotations action', () => {
    const annotations = [{ time: 0, drawing: { objects: [] } }]
    const preview = { id: 'preview-1', task_id: 'task-1' }

    test('commits one UPDATE_PREVIEW_ANNOTATION for the main preview', () => {
      const commit = vi.fn()
      tasksStore.actions.updatePreviewAnnotations(
        { commit },
        { preview, annotations }
      )
      expect(commit).toHaveBeenCalledTimes(1)
      expect(commit).toHaveBeenCalledWith('UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview,
        annotations
      })
    })

    test('commits once per extra preview with the same annotations', () => {
      const commit = vi.fn()
      const revisionCopy = { id: 'preview-1', revision: 2 }
      const subPreviewParent = { id: 'preview-parent', revision: 1 }
      tasksStore.actions.updatePreviewAnnotations(
        { commit },
        {
          preview,
          annotations,
          extraPreviews: [
            { taskId: 'task-1', preview: revisionCopy },
            { taskId: 'task-1', preview: subPreviewParent }
          ]
        }
      )
      expect(commit).toHaveBeenCalledTimes(3)
      expect(commit).toHaveBeenNthCalledWith(1, 'UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview,
        annotations
      })
      expect(commit).toHaveBeenNthCalledWith(2, 'UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview: revisionCopy,
        annotations
      })
      expect(commit).toHaveBeenNthCalledWith(3, 'UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview: subPreviewParent,
        annotations
      })
    })
  })

  describe('SET_PREVIEW', () => {
    // The socket event carries no task id, and the my-checks page renders the
    // very objects registered here, so the whole map has to be swept.
    test('refreshes every registered task of the entity', () => {
      const acting = {
        id: 'task-1',
        entity_id: 'entity-1',
        entity_preview_file_id: 'old',
        entity: { id: 'entity-1', preview_file_id: 'old' }
      }
      const sibling = {
        id: 'task-2',
        entity_id: 'entity-1',
        entity_preview_file_id: 'old'
      }
      const other = {
        id: 'task-3',
        entity_id: 'entity-2',
        entity_preview_file_id: 'old'
      }
      const state = {
        taskMap: new Map([
          ['task-1', acting],
          ['task-2', sibling],
          ['task-3', other]
        ])
      }

      tasksStore.mutations.SET_PREVIEW(state, {
        entityId: 'entity-1',
        previewId: 'preview-1'
      })

      expect(acting.entity_preview_file_id).toEqual('preview-1')
      expect(acting.entity.preview_file_id).toEqual('preview-1')
      expect(sibling.entity_preview_file_id).toEqual('preview-1')
      expect(other.entity_preview_file_id).toEqual('old')
    })

    // The people module only refreshes the done tasks: the todo ones of the
    // person page rely on being registered here, so pin that registration.
    test('reaches the person todo tasks registered by LOAD_PERSON_TASKS_END', () => {
      const task = {
        id: 'task-1',
        entity_id: 'entity-1',
        entity_type_name: 'Shot',
        entity_name: 'SH01',
        project_id: 'project-1',
        entity_preview_file_id: 'old'
      }
      const state = { taskMap: new Map() }

      tasksStore.mutations.LOAD_PERSON_TASKS_END(state, { tasks: [task] })
      expect(state.taskMap.get('task-1')).toBe(task)

      tasksStore.mutations.SET_PREVIEW(state, {
        entityId: 'entity-1',
        previewId: 'preview-1'
      })
      expect(task.entity_preview_file_id).toEqual('preview-1')
    })
  })
})

// Zou builds the files of an uploaded preview in a job: the store of the
// preview statuses learns each preview the task panels upload or list.
describe('Tasks store, preview file statuses', () => {
  const form = name => new Map([['file', { name }]])
  const upload = preview => ({
    request: { on: vi.fn() },
    promise: Promise.resolve(preview)
  })
  const registerCalls = dispatch =>
    dispatch.mock.calls
      .map((call, index) => [...call, dispatch.mock.invocationCallOrder[index]])
      .filter(([action]) => action === 'registerPreviewFileStatuses')
  const commitOrders = (commit, type) =>
    commit.mock.calls
      .map((call, index) => [call[0], commit.mock.invocationCallOrder[index]])
      .filter(([name]) => name === type)
      .map(([, order]) => order)

  test('commentTaskWithPreview registers the status of each uploaded preview', async () => {
    tasksApi.commentTask.mockResolvedValue({ id: 'comment-1' })
    tasksApi.addPreview.mockResolvedValue({ id: 'preview-1' })
    tasksApi.addExtraPreview.mockResolvedValue({ id: 'preview-2' })
    const uploaded = [
      { id: 'preview-1', revision: 1, status: 'processing' },
      { id: 'preview-2', revision: 1, status: 'processing' }
    ]
    tasksApi.uploadPreview
      .mockReturnValueOnce(upload(uploaded[0]))
      .mockReturnValueOnce(upload(uploaded[1]))
    const commit = vi.fn()
    const dispatch = vi.fn()

    await tasksStore.actions.commentTaskWithPreview(
      { commit, dispatch },
      {
        taskId: 'task-1',
        taskStatusId: 'status-1',
        comment: '',
        forms: [form('a.png'), form('b.png')]
      }
    )

    const registers = registerCalls(dispatch)
    expect(registers.map(([, previews]) => previews)).toEqual([
      [uploaded[0]],
      [uploaded[1]]
    ])
    // A ready status known before must reach the copy ADD_PREVIEW_END makes.
    const additions = commitOrders(commit, 'ADD_PREVIEW_END')
    expect(registers[0][2]).toBeGreaterThan(additions[0])
    expect(registers[1][2]).toBeGreaterThan(additions[1])
  })

  test('addCommentExtraPreview registers the status of each uploaded preview', async () => {
    tasksApi.addExtraPreview.mockResolvedValue({ id: 'preview-3' })
    const uploaded = { id: 'preview-3', revision: 2, status: 'processing' }
    tasksApi.uploadPreview.mockReturnValueOnce(upload(uploaded))
    const commit = vi.fn()
    const dispatch = vi.fn()

    await tasksStore.actions.addCommentExtraPreview(
      {
        commit,
        dispatch,
        getters: { getTaskComment: () => ({ id: 'comment-1' }) }
      },
      {
        taskId: 'task-1',
        commentId: 'comment-1',
        previewId: 'preview-1',
        forms: [form('c.png')]
      }
    )

    const registers = registerCalls(dispatch)
    expect(registers.map(([, previews]) => previews)).toEqual([[uploaded]])
    expect(registers[0][2]).toBeGreaterThan(
      commitOrders(commit, 'ADD_PREVIEW_END')[0]
    )
  })

  test('loadTaskComments registers the statuses of the comment previews', async () => {
    const previews = [
      { id: 'preview-1', status: 'processing' },
      { id: 'preview-2', status: 'ready' }
    ]
    tasksApi.getTaskComments.mockResolvedValue([
      { id: 'comment-1', previews },
      { id: 'comment-2', previews: [] },
      { id: 'comment-3' }
    ])
    const commit = vi.fn()
    const dispatch = vi.fn(() => Promise.resolve())

    await tasksStore.actions.loadTaskComments(
      { commit, dispatch, state: { entityPreviewsTaskId: 'task-1' } },
      { taskId: 'task-1', entityId: 'entity-1' }
    )

    const registers = registerCalls(dispatch)
    expect(registers.map(([, registered]) => registered)).toEqual([previews])
    expect(registers[0][2]).toBeGreaterThan(
      commitOrders(commit, 'LOAD_TASK_COMMENTS_END')[0]
    )
  })
})

// Only the comparison of the player reads the preview files of the entity,
// which carry the annotations of every revision and can take long to come.
describe('Tasks store, comments of a task', () => {
  let vuexStore

  const comment = id => ({ id, previews: [] })
  const listOf = entityId => ({
    'task-type-1': [{ id: `preview-of-${entityId}`, task_id: 'task-1' }]
  })
  const deferred = () => {
    let settle
    const promise = new Promise(resolve => {
      settle = resolve
    })
    return { promise, resolve: settle }
  }
  const load = (taskId, entityId) =>
    vuexStore.dispatch('loadTaskComments', { taskId, entityId })
  const settles = promise =>
    Promise.race([
      promise.then(() => true),
      new Promise(resolve => setTimeout(() => resolve(false)))
    ])
  const flush = () => new Promise(resolve => setTimeout(resolve))
  const comparedList = () => vuexStore.state.tasks.taskEntityPreviews
  const commentsOf = taskId => vuexStore.getters.getTaskComments(taskId)

  beforeEach(() => {
    tasksApi.getTaskComments.mockReset()
    playlistsApi.getEntityPreviewFiles.mockReset()
    vuexStore = createStore({
      modules: {
        previews: { ...previewsStore, state: { ...previewsStore.state } },
        tasks: {
          ...tasksStore,
          state: {
            ...tasksStore.state,
            taskComments: {},
            taskPreviews: {},
            taskEntityPreviews: {}
          }
        }
      }
    })
  })

  afterEach(() => {
    tasksApi.getTaskComments.mockReset()
    playlistsApi.getEntityPreviewFiles.mockReset()
    vi.restoreAllMocks()
  })

  test('shows the comments while the revisions to compare load', async () => {
    const list = deferred()
    tasksApi.getTaskComments.mockResolvedValueOnce([comment('comment-1')])
    playlistsApi.getEntityPreviewFiles.mockReturnValueOnce(list.promise)

    expect(await settles(load('task-1', 'shot-1'))).toBe(true)
    expect(commentsOf('task-1')).toHaveLength(1)

    list.resolve(listOf('shot-1'))
    await flush()
    expect(comparedList()).toEqual(listOf('shot-1'))
  })

  test('keeps the comments when the revisions to compare fail to load', async () => {
    const failure = new Error('Response timeout of 60000ms exceeded')
    errors.markRequestFailure(failure)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    tasksApi.getTaskComments.mockResolvedValueOnce([comment('comment-1')])
    playlistsApi.getEntityPreviewFiles.mockRejectedValueOnce(failure)

    const rejections = await recordUnhandledRejections(() =>
      load('task-1', 'shot-1')
    )

    expect(rejections).toEqual([])
    expect(consoleError).toHaveBeenCalledWith(failure)
    expect(commentsOf('task-1')).toHaveLength(1)
  })

  test('leaves a bug in the load of the revisions to compare to Sentry', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const bug = new TypeError('Cannot convert undefined or null to object')
    tasksApi.getTaskComments.mockResolvedValueOnce([comment('comment-1')])
    playlistsApi.getEntityPreviewFiles.mockRejectedValueOnce(bug)

    const rejections = await recordUnhandledRejections(() =>
      load('task-1', 'shot-1')
    )

    expect(rejections).toEqual([bug])
    expect(consoleError).not.toHaveBeenCalledWith(bug)
  })

  test('never offers the revisions of the entity shown before', async () => {
    tasksApi.getTaskComments
      .mockResolvedValueOnce([comment('comment-1')])
      .mockResolvedValueOnce([comment('comment-2')])
    playlistsApi.getEntityPreviewFiles
      .mockResolvedValueOnce(listOf('shot-1'))
      .mockReturnValueOnce(new Promise(() => {}))
    await load('task-1', 'shot-1')
    await flush()
    expect(comparedList()).toEqual(listOf('shot-1'))

    await load('task-2', 'shot-2')

    expect(comparedList()).toEqual({})
  })

  describe('of an entity left before they come', () => {
    let answers

    beforeEach(async () => {
      answers = { 'shot-1': deferred(), 'shot-2': deferred() }
      tasksApi.getTaskComments
        .mockResolvedValueOnce([comment('comment-1')])
        .mockResolvedValueOnce([comment('comment-2')])
      playlistsApi.getEntityPreviewFiles.mockImplementation(
        ({ id }) => answers[id].promise
      )
      await load('task-1', 'shot-1')
      await load('task-2', 'shot-2')
    })

    test('drops the revisions that come first', async () => {
      answers['shot-1'].resolve(listOf('shot-1'))
      await flush()
      expect(comparedList()).toEqual({})

      answers['shot-2'].resolve(listOf('shot-2'))
      await flush()
      expect(comparedList()).toEqual(listOf('shot-2'))
    })

    test('drops the revisions that come last', async () => {
      answers['shot-2'].resolve(listOf('shot-2'))
      await flush()
      answers['shot-1'].resolve(listOf('shot-1'))
      await flush()

      expect(comparedList()).toEqual(listOf('shot-2'))
    })
  })

  describe('of a task left before its comments come', () => {
    let comments
    let loads

    beforeEach(() => {
      comments = { 'task-1': deferred(), 'task-2': deferred() }
      tasksApi.getTaskComments.mockImplementation(
        taskId => comments[taskId].promise
      )
      playlistsApi.getEntityPreviewFiles.mockImplementation(({ id }) =>
        Promise.resolve(listOf(id))
      )
      loads = [load('task-1', 'shot-1'), load('task-2', 'shot-2')]
    })

    test.each([
      ['after', ['task-2', 'task-1']],
      ['before', ['task-1', 'task-2']]
    ])(
      'loads no revisions to compare when its comments come %s those of the next task',
      async (_, answerOrder) => {
        comments[answerOrder[0]].resolve([comment(`comment-${answerOrder[0]}`)])
        await flush()
        comments[answerOrder[1]].resolve([comment(`comment-${answerOrder[1]}`)])
        await Promise.all(loads)
        await flush()

        expect(comparedList()).toEqual(listOf('shot-2'))
        expect(playlistsApi.getEntityPreviewFiles).not.toHaveBeenCalledWith({
          id: 'shot-1'
        })
      }
    )
  })

  // The panel still shows the previews of the task before them.
  test('loads no revisions to compare for a task left for another of the same entity', async () => {
    const comments = { 'task-1': deferred(), 'task-2': deferred() }
    tasksApi.getTaskComments
      .mockResolvedValueOnce([comment('comment-0')])
      .mockImplementationOnce(() => comments['task-1'].promise)
      .mockImplementationOnce(() => comments['task-2'].promise)
    playlistsApi.getEntityPreviewFiles.mockImplementation(({ id }) =>
      Promise.resolve(listOf(id))
    )
    await load('task-0', 'shot-0')
    await flush()
    const loads = [load('task-1', 'shot-1'), load('task-2', 'shot-1')]

    comments['task-1'].resolve([comment('comment-1')])
    await flush()
    expect(comparedList()).toEqual(listOf('shot-0'))

    comments['task-2'].resolve([comment('comment-2')])
    await Promise.all(loads)
    await flush()
    expect(comparedList()).toEqual(listOf('shot-1'))
  })

  // The comments beside a playlist show no player.
  test('leaves the revisions to compare to the panel with a player', async () => {
    const panelComments = deferred()
    tasksApi.getTaskComments
      .mockImplementationOnce(() => panelComments.promise)
      .mockResolvedValueOnce([comment('comment-9')])
    playlistsApi.getEntityPreviewFiles.mockImplementation(({ id }) =>
      Promise.resolve(listOf(id))
    )
    const panelLoad = load('task-1', 'shot-1')
    await vuexStore.dispatch('loadTaskComments', {
      taskId: 'task-9',
      entityId: 'shot-9',
      withEntityPreviews: false
    })
    expect(commentsOf('task-9')).toHaveLength(1)

    panelComments.resolve([comment('comment-1')])
    await panelLoad
    await flush()

    expect(playlistsApi.getEntityPreviewFiles).toHaveBeenCalledTimes(1)
    expect(comparedList()).toEqual(listOf('shot-1'))
  })

  // They are the comments of the panel around the player.
  test('reloads no revisions to compare for the comments of a player in full screen', async () => {
    tasksApi.getTaskComments
      .mockResolvedValueOnce([comment('comment-1')])
      .mockResolvedValueOnce([comment('comment-1')])
    playlistsApi.getEntityPreviewFiles.mockResolvedValue(listOf('shot-1'))
    await load('task-1', 'shot-1')
    await flush()

    await vuexStore.dispatch('loadTaskComments', {
      taskId: 'task-1',
      entityId: 'shot-1',
      withEntityPreviews: false
    })
    await flush()

    expect(playlistsApi.getEntityPreviewFiles).toHaveBeenCalledTimes(1)
    expect(comparedList()).toEqual(listOf('shot-1'))
  })

  // The panel loads the list of its new entity once its comments come.
  test('reloads no revisions to compare of an entity other than the one listed', async () => {
    tasksApi.getTaskComments.mockResolvedValueOnce([comment('comment-1')])
    playlistsApi.getEntityPreviewFiles.mockResolvedValue(listOf('shot-1'))
    await load('task-1', 'shot-1')
    await flush()

    await vuexStore.dispatch('refreshTaskEntityPreviewFiles', {
      entityId: 'shot-2',
      taskId: 'task-1'
    })

    expect(playlistsApi.getEntityPreviewFiles).toHaveBeenCalledTimes(1)
    expect(comparedList()).toEqual(listOf('shot-1'))
  })

  // A comment deleted on another task of the entity reloads them.
  test('keeps the revisions of the entity shown while they reload', async () => {
    const reload = deferred()
    const reloaded = { 'task-type-1': [{ id: 'preview-new', task_id: 'task-1' }] }
    tasksApi.getTaskComments.mockResolvedValueOnce([comment('comment-1')])
    playlistsApi.getEntityPreviewFiles
      .mockResolvedValueOnce(listOf('shot-1'))
      .mockReturnValueOnce(reload.promise)
    await load('task-1', 'shot-1')
    await flush()

    const reloading = vuexStore.dispatch('refreshTaskEntityPreviewFiles', {
      entityId: 'shot-1',
      taskId: 'task-1'
    })
    expect(comparedList()).toEqual(listOf('shot-1'))
    reload.resolve(reloaded)
    await reloading

    expect(comparedList()).toEqual(reloaded)
  })

  // A player may still show the previews of a task of another entity.
  test('gives the revisions to compare of their own entity only', async () => {
    tasksApi.getTaskComments.mockResolvedValueOnce([comment('comment-1')])
    playlistsApi.getEntityPreviewFiles.mockResolvedValueOnce(listOf('shot-1'))
    const offeredFor = entityId =>
      computed(() => vuexStore.getters.getTaskEntityPreviews(entityId))
    const ofShot1 = offeredFor('shot-1')
    const ofShot2 = offeredFor('shot-2')
    expect(ofShot1.value).toEqual({})
    const noneOfShot2 = ofShot2.value

    await load('task-1', 'shot-1')
    await flush()

    expect(ofShot1.value).toEqual(listOf('shot-1'))
    expect(ofShot2.value).toEqual({})
    // A player of shot-2 gets no new object to react to.
    expect(ofShot2.value).toBe(noneOfShot2)
  })
})

// The caller hands over the files to upload: no other panel can change them
// while a long upload runs.
describe('Tasks store, preview uploads', () => {
  const form = name => new Map([['file', { name }]])
  const uploadedFiles = () =>
    tasksApi.uploadPreview.mock.calls.map(([previewId, form]) => [
      previewId,
      form?.get('file').name
    ])

  beforeEach(() => {
    vi.clearAllMocks()
    tasksApi.commentTask.mockResolvedValue({ id: 'comment-1' })
    tasksApi.addPreview.mockResolvedValue({ id: 'preview-1' })
    tasksApi.uploadPreview.mockImplementation(previewId => ({
      request: { on: vi.fn() },
      promise: Promise.resolve({ id: previewId, revision: 1 })
    }))
  })

  test('commentTaskWithPreview uploads the first form as the main preview, the others as extras', async () => {
    tasksApi.addExtraPreview
      .mockResolvedValueOnce({ id: 'preview-2' })
      .mockResolvedValueOnce({ id: 'preview-3' })

    await tasksStore.actions.commentTaskWithPreview(
      { commit: vi.fn(), dispatch: vi.fn() },
      {
        taskId: 'task-1',
        taskStatusId: 'status-1',
        comment: '',
        forms: [form('a.png'), form('b.png'), form('c.png')]
      }
    )

    expect(uploadedFiles()).toEqual([
      ['preview-1', 'a.png'],
      ['preview-2', 'b.png'],
      ['preview-3', 'c.png']
    ])
    expect(tasksApi.addExtraPreview.mock.calls).toEqual([
      ['preview-1', 'task-1', 'comment-1'],
      ['preview-1', 'task-1', 'comment-1']
    ])
  })

  test('commentTaskWithPreview adds no extra preview to a single form', async () => {
    await tasksStore.actions.commentTaskWithPreview(
      { commit: vi.fn(), dispatch: vi.fn() },
      {
        taskId: 'task-1',
        taskStatusId: 'status-1',
        comment: '',
        forms: [form('thumbnail.png')]
      }
    )

    expect(uploadedFiles()).toEqual([['preview-1', 'thumbnail.png']])
    expect(tasksApi.addExtraPreview).not.toHaveBeenCalled()
  })

  test('commentTaskWithPreview reports the progress under the uploaded file name', async () => {
    const commit = vi.fn()

    await tasksStore.actions.commentTaskWithPreview(
      { commit, dispatch: vi.fn() },
      {
        taskId: 'task-1',
        taskStatusId: 'status-1',
        comment: '',
        forms: [form('a.png')]
      }
    )
    const { request } = tasksApi.uploadPreview.mock.results[0].value
    const [event, onProgress] = request.on.mock.calls[0]
    onProgress({ direction: 'download', percent: 100 })

    expect(event).toBe('progress')
    expect(commit).toHaveBeenCalledWith('SET_UPLOAD_PROGRESS', {
      previewId: 'preview-1',
      percent: 100,
      name: 'a.png'
    })
  })

  // The comment box and the extra preview modal upload at the same time:
  // each clears the progress of its own files only.
  test('CLEAR_UPLOAD_PROGRESS of given files keeps the progress of the others', () => {
    const state = { uploadProgress: { 'a.png': 40, 'b.png': 100 } }

    tasksStore.mutations.CLEAR_UPLOAD_PROGRESS(state, ['b.png'])

    expect(state.uploadProgress).toEqual({ 'a.png': 40 })
  })

  test('SET_UPLOAD_PROGRESS keeps the progress of each file under its name only', () => {
    const state = { uploadProgress: {} }

    tasksStore.mutations.SET_UPLOAD_PROGRESS(state, {
      name: 'a.png',
      percent: 12
    })
    tasksStore.mutations.SET_UPLOAD_PROGRESS(state, {
      name: 'a.png',
      percent: 80
    })
    expect(state.uploadProgress).toEqual({ 'a.png': 80 })

    tasksStore.mutations.CLEAR_UPLOAD_PROGRESS(state, ['a.png'])
    expect(state.uploadProgress).toEqual({})
  })

  test('commentTaskWithPreview clears the progress of its files once done', async () => {
    const commit = vi.fn()

    await tasksStore.actions.commentTaskWithPreview(
      { commit, dispatch: vi.fn() },
      {
        taskId: 'task-1',
        taskStatusId: 'status-1',
        comment: '',
        forms: [form('a.png')]
      }
    )

    expect(commit).toHaveBeenCalledWith('CLEAR_UPLOAD_PROGRESS', ['a.png'])
    expect(commit).not.toHaveBeenCalledWith('CLEAR_UPLOAD_PROGRESS')
  })

  // A retry starts the bars of its files from zero.
  test('addCommentExtraPreview clears the progress of its files first and last', async () => {
    const commit = vi.fn()
    tasksApi.addExtraPreview.mockResolvedValueOnce({ id: 'preview-2' })

    await tasksStore.actions.addCommentExtraPreview(
      {
        commit,
        dispatch: vi.fn(),
        getters: { getTaskComment: () => ({ id: 'comment-1' }) }
      },
      {
        taskId: 'task-1',
        commentId: 'comment-1',
        previewId: 'preview-1',
        forms: [form('b.png')]
      }
    )

    const clears = commit.mock.calls.filter(
      ([type]) => type === 'CLEAR_UPLOAD_PROGRESS'
    )
    expect(commit.mock.calls[0]).toEqual(['CLEAR_UPLOAD_PROGRESS', ['b.png']])
    expect(clears).toEqual([
      ['CLEAR_UPLOAD_PROGRESS', ['b.png']],
      ['CLEAR_UPLOAD_PROGRESS', ['b.png']]
    ])
  })

  test('addCommentExtraPreview uploads the forms it is handed', async () => {
    tasksApi.addExtraPreview
      .mockResolvedValueOnce({ id: 'preview-2' })
      .mockResolvedValueOnce({ id: 'preview-3' })

    await tasksStore.actions.addCommentExtraPreview(
      {
        commit: vi.fn(),
        dispatch: vi.fn(),
        getters: { getTaskComment: () => ({ id: 'comment-1' }) }
      },
      {
        taskId: 'task-1',
        commentId: 'comment-1',
        previewId: 'preview-1',
        forms: [form('b.png'), form('c.png')]
      }
    )

    expect(uploadedFiles()).toEqual([
      ['preview-2', 'b.png'],
      ['preview-3', 'c.png']
    ])
  })
})

// The comment events wait while a comment with previews is saved: a failed
// save must not keep them out for the rest of the session.
describe('Tasks store, failed preview publications', () => {
  const error = new Error('down')
  const failedUpload = () => ({
    request: { on: vi.fn() },
    promise: Promise.reject(error)
  })

  beforeEach(() => {
    vi.clearAllMocks()
    tasksApi.commentTask.mockResolvedValue({ id: 'comment-1' })
    tasksApi.addPreview.mockResolvedValue({ id: 'preview-1' })
  })

  test.each([
    ['comment', () => tasksApi.commentTask.mockRejectedValueOnce(error)],
    ['preview entry', () => tasksApi.addPreview.mockRejectedValueOnce(error)],
    ['upload', () => tasksApi.uploadPreview.mockImplementationOnce(failedUpload)]
  ])(
    'commentTaskWithPreview lets the comment events in again when the %s fails',
    async (step, fail) => {
      fail()
      const state = {
        commentUploadProgress: {},
        isSavingCommentPreview: false
      }
      const commit = (type, payload) =>
        tasksStore.mutations[type](state, payload)

      await expect(
        tasksStore.actions.commentTaskWithPreview(
          { commit, dispatch: vi.fn() },
          {
            taskId: 'task-1',
            taskStatusId: 'status-1',
            comment: '',
            forms: [new Map([['file', { name: 'a.png' }]])]
          }
        )
      ).rejects.toBe(error)
      expect(state.isSavingCommentPreview).toBe(false)
    }
  )
})

// Zou keeps the comment of a failed publication: its status change and its
// notifications announce a preview that never comes, and publishing again
// adds a second comment. Kitsu removes it once Zou is known to process
// nothing more of the upload.
describe('Tasks store, rolled back preview publications', () => {
  const form = name => new Map([['file', { name }]])
  const refusal = status => Object.assign(new Error(`${status}`), { status })
  const cut = isBodySent =>
    Object.assign(new Error('Request has been terminated'), { isBodySent })
  const upload = preview => () => ({
    request: { on: vi.fn() },
    promise: Promise.resolve(preview)
  })
  const failedUpload = failure => () => ({
    request: { on: vi.fn() },
    promise: Promise.reject(failure)
  })
  let state

  // The board publishes on tasks whose comments were never loaded.
  const publish = (forms = [form('a.mov')]) =>
    tasksStore.actions.commentTaskWithPreview(
      {
        commit: (type, payload) => tasksStore.mutations[type](state, payload),
        dispatch: vi.fn()
      },
      { taskId: 'task-1', taskStatusId: 'status-1', comment: 'Take 2', forms }
    )

  beforeEach(() => {
    vi.clearAllMocks()
    state = {
      commentUploadProgress: {},
      isSavingCommentPreview: false,
      taskComments: {},
      taskEntityPreviews: {},
      taskPreviews: {}
    }
    tasksApi.commentTask.mockResolvedValue({ id: 'comment-1', previews: [] })
    tasksApi.addPreview.mockResolvedValue({ id: 'preview-1' })
    tasksApi.deleteTaskComment.mockResolvedValue('')
    tasksApi.deletePreview.mockResolvedValue('')
  })

  test.each([
    ['Zou refuses the file', refusal(400)],
    ['the user may not publish', refusal(403)],
    ['the proxy refuses a file too big', refusal(413)],
    ['Zou fails to read the file', refusal(500)],
    ['the connection drops before the file left', cut(false)]
  ])('commentTaskWithPreview removes the comment when %s', async (_, err) => {
    tasksApi.uploadPreview.mockImplementationOnce(failedUpload(err))

    await expect(publish()).rejects.toBe(err)
    expect(tasksApi.deleteTaskComment.mock.calls).toEqual([
      ['task-1', 'comment-1']
    ])
    expect(state.isSavingCommentPreview).toBe(false)
  })

  test.each([
    ['the proxy answers 502', refusal(502)],
    ['the proxy answers 503', refusal(503)],
    ['the proxy times out', Object.assign(refusal(504), { isTimeout: true })],
    ['the connection drops once the file left', cut(true)]
  ])(
    'commentTaskWithPreview keeps the comment when %s: Zou may still process the file',
    async (_, err) => {
      tasksApi.uploadPreview.mockImplementationOnce(failedUpload(err))

      await expect(publish()).rejects.toBe(err)
      expect(tasksApi.deleteTaskComment).not.toHaveBeenCalled()
    }
  )

  test('commentTaskWithPreview removes the comment when Zou refuses its preview entry', async () => {
    const err = refusal(400)
    tasksApi.addPreview.mockRejectedValueOnce(err)

    await expect(publish()).rejects.toBe(err)
    expect(tasksApi.deleteTaskComment.mock.calls).toEqual([
      ['task-1', 'comment-1']
    ])
  })

  test('commentTaskWithPreview keeps the comment when its preview entry gets no answer', async () => {
    const err = new Error('Request has been terminated')
    tasksApi.addPreview.mockRejectedValueOnce(err)

    await expect(publish()).rejects.toBe(err)
    expect(tasksApi.deleteTaskComment).not.toHaveBeenCalled()
  })

  test('commentTaskWithPreview has nothing to remove when Zou refuses the comment', async () => {
    const err = refusal(400)
    tasksApi.commentTask.mockRejectedValueOnce(err)

    await expect(publish()).rejects.toBe(err)
    expect(tasksApi.deleteTaskComment).not.toHaveBeenCalled()
  })

  // The comment box keeps every file of a failed publication: the artist
  // publishes them all again.
  test('commentTaskWithPreview removes the whole publication when Zou refuses an extra file', async () => {
    const err = refusal(413)
    tasksApi.addExtraPreview.mockResolvedValueOnce({ id: 'preview-2' })
    tasksApi.uploadPreview
      .mockImplementationOnce(upload({ id: 'preview-1', revision: 3 }))
      .mockImplementationOnce(failedUpload(err))

    await expect(publish([form('a.mov'), form('b.png')])).rejects.toBe(err)
    expect(tasksApi.deleteTaskComment.mock.calls).toEqual([
      ['task-1', 'comment-1']
    ])
  })

  // Zou names no file in its refusal, and the comment box may hold several.
  test('commentTaskWithPreview names the file Zou refused', async () => {
    const err = refusal(400)
    tasksApi.uploadPreview.mockImplementationOnce(failedUpload(err))

    await expect(publish([form('a.png'), form('b.png')])).rejects.toBe(err)
    expect(err.uploadFileName).toBe('a.png')
  })

  test('commentTaskWithPreview names the extra file Zou refused', async () => {
    const err = refusal(400)
    tasksApi.addExtraPreview.mockResolvedValueOnce({ id: 'preview-2' })
    tasksApi.uploadPreview
      .mockImplementationOnce(upload({ id: 'preview-1', revision: 3 }))
      .mockImplementationOnce(failedUpload(err))

    await expect(publish([form('a.png'), form('b.png')])).rejects.toBe(err)
    expect(err.uploadFileName).toBe('b.png')
  })

  test('commentTaskWithPreview drops the comment and the revision Zou removed', async () => {
    const earlierComment = { id: 'comment-0', previews: [{ id: 'preview-0' }] }
    const earlierRevision = { id: 'preview-0', revision: 2, previews: [] }
    state.taskComments['task-1'] = [
      // Stored by a comment event while the extra file was uploaded.
      { id: 'comment-1', previews: [{ id: 'preview-1' }, { id: 'preview-2' }] },
      earlierComment
    ]
    state.taskPreviews['task-1'] = [earlierRevision]
    tasksApi.addExtraPreview.mockResolvedValueOnce({ id: 'preview-2' })
    tasksApi.uploadPreview
      .mockImplementationOnce(upload({ id: 'preview-1', revision: 3 }))
      .mockImplementationOnce(failedUpload(refusal(413)))

    await expect(publish([form('a.mov'), form('b.png')])).rejects.toThrow()
    expect(state.taskComments['task-1']).toEqual([earlierComment])
    expect(state.taskPreviews['task-1']).toEqual([earlierRevision])
  })

  test('commentTaskWithPreview fails once the comment is removed', async () => {
    let endRemoval
    tasksApi.deleteTaskComment.mockReturnValueOnce(
      new Promise(resolve => {
        endRemoval = resolve
      })
    )
    tasksApi.uploadPreview.mockImplementationOnce(failedUpload(refusal(400)))
    let isSettled = false

    const publication = publish()
      .catch(() => {})
      .finally(() => {
        isSettled = true
      })
    await vi.waitFor(() => expect(tasksApi.deleteTaskComment).toHaveBeenCalled())
    await new Promise(resolve => setTimeout(resolve))
    expect(isSettled).toBe(false)
    endRemoval('')
    await publication
    expect(isSettled).toBe(true)
  })

  test('commentTaskWithPreview still fails with the upload error when the removal fails', async () => {
    const err = refusal(400)
    const removalError = refusal(500)
    // As the API client marks every failure it reports.
    errors.markRequestFailure(removalError)
    tasksApi.deleteTaskComment.mockRejectedValueOnce(removalError)
    tasksApi.uploadPreview.mockImplementationOnce(failedUpload(err))
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const storedComment = { id: 'comment-1', previews: [] }
    state.taskComments['task-1'] = [storedComment]

    await expect(publish()).rejects.toBe(err)
    expect(consoleError).toHaveBeenCalledWith(removalError)
    expect(state.taskComments['task-1']).toEqual([storedComment])
    expect(state.isSavingCommentPreview).toBe(false)
    consoleError.mockRestore()
  })

  // The comment was published before: it keeps the previews Zou got.
  describe('addCommentExtraPreview', () => {
    const addExtras = forms =>
      tasksStore.actions.addCommentExtraPreview(
        {
          commit: vi.fn(),
          dispatch: vi.fn(),
          getters: { getTaskComment: () => ({ id: 'comment-1' }) }
        },
        { taskId: 'task-1', commentId: 'comment-1', previewId: 'preview-1', forms }
      )

    test('removes the preview whose file the proxy refused, not the comment', async () => {
      const err = refusal(413)
      tasksApi.addExtraPreview
        .mockResolvedValueOnce({ id: 'preview-2' })
        .mockResolvedValueOnce({ id: 'preview-3' })
      tasksApi.uploadPreview
        .mockImplementationOnce(upload({ id: 'preview-2', revision: 1 }))
        .mockImplementationOnce(failedUpload(err))

      await expect(addExtras([form('b.png'), form('c.png')])).rejects.toBe(err)
      expect(tasksApi.deletePreview.mock.calls).toEqual([
        ['task-1', 'comment-1', 'preview-3']
      ])
      expect(tasksApi.deleteTaskComment).not.toHaveBeenCalled()
    })

    test('keeps the preview when Zou may still process its file', async () => {
      const err = cut(true)
      tasksApi.addExtraPreview.mockResolvedValueOnce({ id: 'preview-2' })
      tasksApi.uploadPreview.mockImplementationOnce(failedUpload(err))

      await expect(addExtras([form('b.png')])).rejects.toBe(err)
      expect(tasksApi.deletePreview).not.toHaveBeenCalled()
    })

    // A second deletion would answer 404.
    test('leaves to Zou the preview of a file it refuses', async () => {
      const err = refusal(400)
      tasksApi.addExtraPreview.mockResolvedValueOnce({ id: 'preview-2' })
      tasksApi.uploadPreview.mockImplementationOnce(failedUpload(err))

      await expect(addExtras([form('b.png')])).rejects.toBe(err)
      expect(tasksApi.deletePreview).not.toHaveBeenCalled()
    })

    test('names the file Zou refused', async () => {
      const err = refusal(400)
      tasksApi.addExtraPreview
        .mockResolvedValueOnce({ id: 'preview-2' })
        .mockResolvedValueOnce({ id: 'preview-3' })
      tasksApi.uploadPreview
        .mockImplementationOnce(upload({ id: 'preview-2', revision: 1 }))
        .mockImplementationOnce(failedUpload(err))

      await expect(addExtras([form('b.png'), form('c.png')])).rejects.toBe(err)
      expect(err.uploadFileName).toBe('c.png')
    })
  })
})

// The players draw copies of the comment previews: they follow the status
// Zou announces for each preview file.
describe('Tasks store, preview copies', () => {
  const buildPreviews = status => {
    const head = {
      id: 'preview-1',
      status,
      previews: [
        { id: 'preview-1', status },
        { id: 'preview-2', status: 'processing' }
      ]
    }
    return { head, state: { taskPreviews: { 'task-1': [head] } } }
  }

  test('SET_PREVIEW_FILE_STATUS settles every copy of the preview', () => {
    const { head, state } = buildPreviews('processing')

    tasksStore.mutations.SET_PREVIEW_FILE_STATUS(state, {
      previewFileId: 'preview-1',
      status: 'ready'
    })

    expect([
      head.status,
      head.previews[0].status,
      head.previews[1].status
    ]).toEqual(['ready', 'ready', 'processing'])
  })

  // DELETE_TASK_END leaves the entry of the task, set to undefined.
  test('SET_PREVIEW_FILE_STATUS skips a task deleted meanwhile', () => {
    const { head, state } = buildPreviews('processing')
    state.taskPreviews['task-0'] = undefined

    tasksStore.mutations.SET_PREVIEW_FILE_STATUS(state, {
      previewFileId: 'preview-1',
      status: 'ready'
    })

    expect(head.status).toBe('ready')
  })

  test('SET_PREVIEW_FILE_STATUS keeps a ready copy against a late processing status', () => {
    const { head, state } = buildPreviews('ready')

    tasksStore.mutations.SET_PREVIEW_FILE_STATUS(state, {
      previewFileId: 'preview-1',
      status: 'processing'
    })

    expect([head.status, head.previews[0].status]).toEqual(['ready', 'ready'])
  })

  test('UPDATE_PREVIEW_ANNOTATION keeps a ready copy when an older answer says processing', () => {
    const { head, state } = buildPreviews('ready')

    tasksStore.mutations.UPDATE_PREVIEW_ANNOTATION(state, {
      taskId: 'task-1',
      preview: { id: 'preview-1', status: 'processing' }
    })

    expect([head.status, head.previews[0].status]).toEqual(['ready', 'ready'])
  })
})

// Zou lists the previews of a single comment by their IDs: a reload must keep
// what the store holds of them, the revision number the comment shows first.
describe('Tasks store, comment reloads', () => {
  const reloadComment = async (state, previewIds) => {
    tasksApi.getTaskComment.mockResolvedValue({
      id: 'comment-1',
      object_id: 'task-1',
      previews: previewIds
    })
    const commit = vi.fn()

    await tasksStore.actions.loadComment(
      { commit, state },
      { commentId: 'comment-1' }
    )

    const [, { comment }] = commit.mock.calls.find(
      ([type]) => type === 'NEW_TASK_COMMENT_END'
    )
    return comment
  }

  // A comment of a todo task, loaded without the task previews.
  test('loadComment keeps the previews the comment holds', async () => {
    const preview = {
      id: 'preview-1',
      revision: 1,
      validation_status: 'validated'
    }
    const state = {
      taskComments: { 'task-1': [{ id: 'comment-1', previews: [preview] }] },
      taskPreviews: {}
    }

    const comment = await reloadComment(state, ['preview-1', 'preview-2'])

    expect(comment.previews[0]).toBe(preview)
    expect(comment.previews[1]).toEqual({ id: 'preview-2' })
  })

  // A preview another user adds to a revision stays a bare ID in the
  // comment, ADD_PREVIEW_END only puts it in the task previews.
  test('loadComment takes a preview the comment lists bare from the task previews', async () => {
    const copy = { id: 'preview-2', revision: 1, extension: 'png' }
    const head = {
      id: 'preview-1',
      revision: 1,
      previews: [{ id: 'preview-1', revision: 1 }, copy]
    }
    const state = {
      taskComments: {
        'task-1': [{ id: 'comment-1', previews: [head, { id: 'preview-2' }] }]
      },
      taskPreviews: { 'task-1': [head] }
    }

    const comment = await reloadComment(state, ['preview-1', 'preview-2'])

    expect(comment.previews[0]).toBe(head)
    expect(comment.previews[1]).toBe(copy)
  })

  // Zou lists them in no order: the file it is adding to the revision can come
  // first, and the comment showed its revision without a number.
  test('loadComment keeps the order of the previews it knows, the others last', async () => {
    const main = { id: 'preview-main', revision: 2 }
    const extra = { id: 'preview-extra', revision: 2 }
    const state = {
      taskComments: { 'task-1': [{ id: 'comment-1', previews: [main, extra] }] },
      taskPreviews: {}
    }

    const comment = await reloadComment(state, [
      'preview-new',
      'preview-extra',
      'preview-main'
    ])

    expect(comment.previews).toEqual([main, extra, { id: 'preview-new' }])
    expect(comment.previews[0]).toBe(main)
  })

  // A colleague's new revision: Zou announces the comment before its file is
  // up, and only the entry of the file tells the number of the revision.
  describe('with a file the store does not know', () => {
    const buildStore = ({
      role = 'user',
      globalRole = 'user',
      assignees = [],
      isTodo = false
    } = {}) => {
      const task = { id: 'task-1', project_id: 'production-1', assignees }
      const state = {
        taskComments: { 'task-1': [] },
        taskPreviews: { 'task-1': [] },
        taskMap: new Map(isTodo ? [] : [['task-1', task]])
      }
      const rootGetters = {
        currentUserRoleForProduction: productionId =>
          productionId === 'production-1' ? role : globalRole,
        todoMap: new Map(isTodo ? [['task-1', task]] : []),
        user: { id: 'person-1' }
      }
      const commit = (type, payload) =>
        tasksStore.mutations[type](state, payload)
      const reload = previewIds => {
        tasksApi.getTaskComment.mockResolvedValueOnce({
          id: 'comment-1',
          object_id: 'task-1',
          previews: previewIds
        })
        return tasksStore.actions.loadComment(
          { commit, rootGetters, state },
          { commentId: 'comment-1' }
        )
      }
      const storedPreviews = () =>
        state.taskComments['task-1'].find(({ id }) => id === 'comment-1')
          ?.previews
      return { state, reload, storedPreviews }
    }

    afterEach(() => {
      tasksApi.getPreviewFile.mockReset()
      vi.restoreAllMocks()
    })

    test('loadComment reads the revision of the file', async () => {
      tasksApi.getPreviewFile.mockResolvedValueOnce({
        id: 'preview-new',
        revision: 3,
        extension: 'mp4',
        status: 'processing'
      })
      const { reload, storedPreviews } = buildStore()

      await reload(['preview-new'])

      expect(tasksApi.getPreviewFile).toHaveBeenCalledWith('preview-new')
      expect(storedPreviews()).toEqual([{ id: 'preview-new', revision: 3 }])
    })

    test.each([
      ['knows a preview of the comment', ['preview-new', 'preview-main']],
      ['reloads a comment without a file', []]
    ])('loadComment reads no file when it %s', async (_, previewIds) => {
      const { state, reload } = buildStore()
      state.taskComments['task-1'] = [
        { id: 'comment-1', previews: [{ id: 'preview-main', revision: 2 }] }
      ]

      await reload(previewIds)

      expect(tasksApi.getPreviewFile).not.toHaveBeenCalled()
    })

    // The file can be up before Zou answers: its preview then holds more.
    test('loadComment keeps the preview of a file that came up meanwhile', async () => {
      const uploaded = { id: 'preview-new', revision: 3, extension: 'mp4' }
      const { state, reload, storedPreviews } = buildStore()
      tasksApi.getPreviewFile.mockImplementationOnce(async () => {
        state.taskComments['task-1'][0].previews = [uploaded]
        return { id: 'preview-new', revision: 4 }
      })

      await reload(['preview-new'])

      expect(storedPreviews()).toEqual([
        { id: 'preview-new', revision: 3, extension: 'mp4' }
      ])
    })

    // Zou adds the files of a revision one after the other: the reload that
    // reads the entry of the first one must not undo the next reload.
    test('loadComment keeps the files a later reload found', async () => {
      const uploaded = { id: 'preview-1', revision: 3, extension: 'png' }
      const { state, reload, storedPreviews } = buildStore()
      tasksApi.getPreviewFile.mockImplementationOnce(async () => {
        state.taskComments['task-1'][0].previews = [uploaded]
        await reload(['preview-1', 'preview-2'])
        return { id: 'preview-1', revision: 3 }
      })

      await reload(['preview-1'])

      expect(storedPreviews()).toEqual([uploaded, { id: 'preview-2' }])
      expect(tasksApi.getPreviewFile).toHaveBeenCalledTimes(1)
    })

    test('loadComment leaves out a comment deleted during the read', async () => {
      const { state, reload } = buildStore()
      tasksApi.getPreviewFile.mockImplementationOnce(async () => {
        state.taskComments['task-1'] = []
        return { id: 'preview-new', revision: 3 }
      })

      await reload(['preview-new'])

      expect(state.taskComments['task-1']).toEqual([])
    })

    // Zou shows a vendor the comments of every task of the shots they work
    // on, but the file entries of their own tasks only.
    test.each([
      ['their own task', ['person-1'], false, 1],
      ['their own task in their todos', ['person-1'], true, 1],
      ['another task of the shot', ['person-2'], false, 0]
    ])(
      'loadComment reads the file entry for a vendor on %s',
      async (_, assignees, isTodo, reads) => {
        tasksApi.getPreviewFile.mockResolvedValue({
          id: 'preview-new',
          revision: 3
        })
        // A vendor of this production only, or of all of them.
        const { reload } = buildStore({
          role: 'vendor',
          globalRole: isTodo ? 'vendor' : 'user',
          assignees,
          isTodo
        })

        await reload(['preview-new'])

        expect(tasksApi.getPreviewFile).toHaveBeenCalledTimes(reads)
      }
    )

    // A file deleted meanwhile, or a production left: the number shows once
    // the file is up, as before.
    test('loadComment keeps the file bare when Zou refuses its entry', async () => {
      const refusal = { status: 404 }
      errors.markRequestFailure(refusal)
      tasksApi.getPreviewFile.mockRejectedValueOnce(refusal)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { reload, storedPreviews } = buildStore()

      await reload(['preview-new'])

      expect(storedPreviews()).toEqual([{ id: 'preview-new' }])
      expect(console.error).toHaveBeenCalledWith(refusal)
    })

    test('loadComment stores the comment, then lets a bug of the read through', async () => {
      const bug = new TypeError('broken')
      tasksApi.getPreviewFile.mockRejectedValueOnce(bug)
      const { reload, storedPreviews } = buildStore()

      await expect(reload(['preview-new'])).rejects.toBe(bug)
      expect(storedPreviews()).toEqual([{ id: 'preview-new' }])
    })
  })
})

// Zou shows a vendor the comments of every task of the shots they work on,
// but the file entries of their own tasks only.
describe('Tasks store, canReadPreviewFiles', () => {
  const canRead = ({
    role,
    globalRole = 'user',
    assignees,
    held = 'taskMap'
  }) => {
    const task = { id: 'task-1', project_id: 'production-1', assignees }
    const holds = map => new Map(held === map ? [['task-1', task]] : [])
    const state = { taskMap: holds('taskMap') }
    const rootGetters = {
      currentUserRoleForProduction: productionId =>
        productionId === 'production-1' ? role : globalRole,
      todoMap: holds('todoMap'),
      user: { id: 'person-1' }
    }
    return tasksStore.getters.canReadPreviewFiles(
      state,
      {},
      {},
      rootGetters
    )('task-1')
  }

  test.each([
    ['a supervisor', { role: 'supervisor', assignees: [] }, true],
    ['a vendor on their task', { role: 'vendor', assignees: ['person-1'] }, true],
    [
      'a vendor on their todo',
      { role: 'vendor', assignees: ['person-1'], held: 'todoMap' },
      true
    ],
    [
      'a vendor on another task of the shot',
      { role: 'vendor', assignees: ['person-2'] },
      false
    ],
    // Without the task, the role of the user outside any production.
    [
      'a vendor of every production on a task the store lacks',
      { role: 'vendor', globalRole: 'vendor', assignees: [], held: 'none' },
      false
    ],
    [
      'a vendor of this production only on a task the store lacks',
      { role: 'vendor', assignees: [], held: 'none' },
      true
    ]
  ])('canReadPreviewFiles answers for %s', (_, options, expected) => {
    expect(canRead(options)).toBe(expected)
  })
})

describe('Tasks store, UNASSIGN_TASKS', () => {
  const unassign = payload => {
    const state = {
      taskMap: new Map([
        ['task-1', { id: 'task-1', assignees: ['person-1', 'person-2'] }],
        ['task-2', { id: 'task-2', assignees: ['person-2'] }]
      ])
    }
    tasksStore.mutations.UNASSIGN_TASKS(state, payload)
    return taskId => state.taskMap.get(taskId).assignees
  }

  it('takes the person given off the tasks', () => {
    const assigneesOf = unassign({
      taskIds: ['task-1', 'task-unknown'],
      personId: 'person-2'
    })

    expect(assigneesOf('task-1')).toEqual(['person-1'])
    expect(assigneesOf('task-2')).toEqual(['person-2'])
  })

  it('takes every assignee off the tasks when no person is given', () => {
    const assigneesOf = unassign({ taskIds: ['task-1'] })

    expect(assigneesOf('task-1')).toEqual([])
    expect(assigneesOf('task-2')).toEqual(['person-2'])
  })
})

// Zou can save an edit before another session deletes the comment, and the
// event of the deletion can come before the answer of the edit.
describe('Tasks store, EDIT_COMMENT_END', () => {
  const edited = {
    id: 'comment-1',
    text: 'v2',
    task_status_id: 'status-1',
    checklist: []
  }

  test('updates the comment in the list of its task', () => {
    const comment = { id: 'comment-1', text: 'v1', checklist: [] }
    const state = { taskComments: { 'task-1': [comment] } }

    tasksStore.mutations.EDIT_COMMENT_END(state, {
      taskId: 'task-1',
      comment: edited
    })

    expect(comment).toMatchObject({ text: 'v2', task_status_id: 'status-1' })
  })

  test('leaves alone a list that no longer holds the comment', () => {
    const other = { id: 'comment-2', text: 'v1' }
    const state = { taskComments: { 'task-1': [other] } }

    tasksStore.mutations.EDIT_COMMENT_END(state, {
      taskId: 'task-1',
      comment: edited
    })

    expect(state.taskComments['task-1']).toEqual([
      { id: 'comment-2', text: 'v1' }
    ])
  })

  test('leaves alone a task whose comments are not loaded', () => {
    const state = { taskComments: {} }

    tasksStore.mutations.EDIT_COMMENT_END(state, {
      taskId: 'task-1',
      comment: edited
    })

    expect(state.taskComments).toEqual({})
  })
})

describe('Tasks store, REMOVE_ATTACHMENT_FROM_COMMENT', () => {
  const comment = { id: 'comment-1', object_id: 'task-1' }
  const attachment = { id: 'attachment-1' }

  test('removes the file from the comment in the list of its task', () => {
    const listed = {
      id: 'comment-1',
      attachment_files: [attachment, { id: 'attachment-2' }]
    }
    const state = { taskComments: { 'task-1': [listed] } }

    tasksStore.mutations.REMOVE_ATTACHMENT_FROM_COMMENT(state, {
      comment,
      attachment
    })

    expect(listed.attachment_files).toEqual([{ id: 'attachment-2' }])
  })

  test('leaves alone a list that no longer holds the comment', () => {
    const state = { taskComments: { 'task-1': [{ id: 'comment-2' }] } }

    tasksStore.mutations.REMOVE_ATTACHMENT_FROM_COMMENT(state, {
      comment,
      attachment
    })

    expect(state.taskComments['task-1']).toEqual([{ id: 'comment-2' }])
  })

  test('leaves alone a task whose comments are not loaded', () => {
    const state = { taskComments: {} }

    tasksStore.mutations.REMOVE_ATTACHMENT_FROM_COMMENT(state, {
      comment,
      attachment
    })

    expect(state.taskComments).toEqual({})
  })
})

// Zou answers a new main preview with its status, which can still be
// processing: the thumbnails must know it before they show the preview.
describe('Tasks store, new main previews', () => {
  const entity = {
    id: 'entity-1',
    preview_file_id: 'preview-1',
    preview_file_status: 'processing'
  }
  const taskMap = new Map([
    [
      'task-1',
      {
        id: 'task-1',
        entity: { id: 'entity-1' },
        entity_preview_file_id: 'preview-1'
      }
    ]
  ])
  const expectRegisteredFirst = (commit, dispatch) => {
    expect(dispatch).toHaveBeenCalledWith('registerPreviewFileStatuses', [
      { id: 'preview-1', status: 'processing' }
    ])
    expect(dispatch.mock.invocationCallOrder[0]).toBeLessThan(
      commit.mock.invocationCallOrder[0]
    )
  }

  test('setPreview registers the status Zou answers before showing it', async () => {
    tasksApi.setPreview.mockResolvedValue(entity)
    const commit = vi.fn()
    const dispatch = vi.fn()

    await tasksStore.actions.setPreview(
      { commit, dispatch, state: { taskMap } },
      { taskId: 'task-1', entityId: 'entity-1', previewId: 'preview-1' }
    )

    expectRegisteredFirst(commit, dispatch)
  })

  test('setLastTaskPreview registers the status Zou answers before showing it', async () => {
    tasksApi.setLastTaskPreviewAsEntityThumbnail.mockResolvedValue(entity)
    const commit = vi.fn()
    const dispatch = vi.fn()

    await tasksStore.actions.setLastTaskPreview(
      { commit, dispatch, state: { taskMap } },
      'task-1'
    )

    expectRegisteredFirst(commit, dispatch)
  })

  test('setTasksMainPreview registers the status of each new main preview', async () => {
    tasksApi.setTasksMainPreview.mockResolvedValueOnce([entity])
    const commit = vi.fn()
    const dispatch = vi.fn()

    await tasksStore.actions.setTasksMainPreview(
      { commit, dispatch, state: { taskMap } },
      ['task-1']
    )

    expectRegisteredFirst(commit, dispatch)
  })
})

// GET /api/data/tasks/:id/full nests the episode of a shot or a sequence
// task, and the entity of an asset or an edit task, where the task lists
// give the episode id: the links to the task page read the id, or fall
// back on the episode the user browsed last.
describe('Tasks store, LOAD_TASK_END', () => {
  const fullTask = fields => ({
    id: 'task-1',
    project: { name: 'Caminandes' },
    entity: { id: 'shot-1', name: 'SH010' },
    entity_type: { name: 'Shot' },
    sequence: { id: 'sequence-1', name: 'SQ01' },
    ...fields
  })

  test('gives a task the id of its episode', () => {
    const state = { taskMap: new Map() }
    const task = fullTask({ episode: { id: 'episode-2', name: 'E02' } })

    tasksStore.mutations.LOAD_TASK_END(state, task)

    expect(task.episode_id).toBe('episode-2')
    expect(state.taskMap.get('task-1').episode_id).toBe('episode-2')
  })

  // The task lists give an asset the episode it was created in.
  test('gives an asset task the episode of its asset', () => {
    const state = { taskMap: new Map() }
    const task = fullTask({
      entity: { id: 'asset-1', name: 'Chair', source_id: 'episode-3' },
      entity_type: { name: 'Props' },
      sequence: undefined
    })

    tasksStore.mutations.LOAD_TASK_END(state, task)

    expect(task.episode_id).toBe('episode-3')
  })

  test('gives an edit task the episode of its edit', () => {
    const state = { taskMap: new Map() }
    const task = fullTask({
      entity: { id: 'edit-1', name: 'Trailer', parent_id: 'episode-4' },
      entity_type: { name: 'Edit' },
      sequence: undefined
    })

    tasksStore.mutations.LOAD_TASK_END(state, task)

    expect(task.episode_id).toBe('episode-4')
  })

  test.each([
    [
      'an asset of the main pack',
      {
        entity: { id: 'asset-1', name: 'Chair', source_id: null },
        entity_type: { name: 'Props' },
        sequence: undefined
      }
    ],
    [
      'a shot outside episodes',
      { entity: { id: 'shot-1', name: 'SH010', parent_id: 'sequence-1' } }
    ],
    // Zou gives a shot made from a scene that scene for source.
    [
      'a shot made from a scene',
      {
        entity: {
          id: 'shot-1',
          name: 'SH010',
          parent_id: 'sequence-1',
          source_id: 'scene-1'
        }
      }
    ]
  ])('gives no episode to the task of %s', (_, fields) => {
    const state = { taskMap: new Map() }
    const task = fullTask(fields)

    tasksStore.mutations.LOAD_TASK_END(state, task)

    expect(task).not.toHaveProperty('episode_id')
  })
})

describe('Tasks store, DELETE_TASK_END', () => {
  const task = { id: 't1', entity_id: 'e1', task_type_id: 'tt1' }
  const buildState = () => ({
    taskComments: {},
    taskPreviews: {},
    taskMap: new Map([['t1', task]]),
    selectedTasks: new Map(),
    selectedValidations: new Map(),
    nbSelectedTasks: 0,
    nbSelectedValidations: 0
  })

  // A colleague's deletion reaches every open list: an empty cell selected
  // behind the user's back would recreate the task on the next creation.
  test('selects nothing when the deleted task was not selected', () => {
    const state = buildState()
    tasksStore.mutations.DELETE_TASK_END(state, task)
    expect(state.selectedValidations.size).toBe(0)
  })

  test('keeps the empty cell of a selected task selected, and counted', () => {
    const state = buildState()
    state.selectedTasks.set('t1', task)
    state.nbSelectedTasks = 1
    tasksStore.mutations.DELETE_TASK_END(state, task)
    expect(state.nbSelectedTasks).toBe(0)
    expect(state.selectedValidations.has('e1-tt1')).toBe(true)
    expect(state.nbSelectedValidations).toBe(1)
  })
})

// Zou announces each task of a batch deletion on the socket, before it
// answers. App.vue hands these events to dropDeletedTask.
describe('Tasks store, deletion of the selected tasks', () => {
  const tasks = ['t1', 't2', 't3'].map(id => ({
    id,
    entity_id: `e-${id}`,
    task_type_id: 'tt1',
    project_id: 'p1'
  }))
  const buildState = () => ({
    taskComments: {},
    taskPreviews: {},
    taskMap: new Map(tasks.map(task => [task.id, task])),
    selectedTasks: new Map(tasks.slice(0, 2).map(task => [task.id, task])),
    selectedValidations: new Map(),
    nbSelectedTasks: 2,
    nbSelectedValidations: 0
  })
  const context = state => ({
    commit: (type, payload) => tasksStore.mutations[type](state, payload),
    state
  })
  const announce = (state, taskId) =>
    tasksStore.actions.dropDeletedTask(context(state), taskId)
  const holdAnswer = () => {
    const answer = {}
    tasksApi.deleteAllTasks.mockReturnValueOnce(
      new Promise((resolve, reject) => {
        answer.resolve = resolve
        answer.reject = reject
      })
    )
    return answer
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  // A selection shrinking task by task made the task panel read the comments
  // of a task Zou had just deleted (404).
  test('keeps the selection as it is until Zou answers', async () => {
    const state = buildState()
    const answer = holdAnswer()

    const deletion = tasksStore.actions.deleteSelectedTasks(context(state))
    announce(state, 't1')

    expect([...state.selectedTasks.keys()]).toEqual(['t1', 't2'])
    expect(state.taskMap.has('t1')).toBe(true)

    answer.resolve()
    await deletion

    expect(tasksApi.deleteAllTasks).toHaveBeenCalledExactlyOnceWith(
      'p1',
      null,
      ['t1', 't2']
    )
    expect(state.selectedTasks.size).toBe(0)
    expect([...state.selectedValidations.keys()]).toEqual([
      'e-t1-tt1',
      'e-t2-tt1'
    ])
    expect(state.taskMap.has('t1')).toBe(false)
  })

  test('takes out at once a task deleted elsewhere meanwhile', async () => {
    const state = buildState()
    const answer = holdAnswer()

    const deletion = tasksStore.actions.deleteSelectedTasks(context(state))
    announce(state, 't3')

    expect(state.taskMap.has('t3')).toBe(false)

    answer.resolve()
    await deletion
  })

  test('ignores the deletion of a task the page has not loaded', () => {
    const state = buildState()

    announce(state, 'other-task')

    expect(state.taskMap.size).toBe(3)
    expect(state.selectedTasks.size).toBe(2)
  })

  // Zou deletes the tasks one by one: those it announced are gone.
  test('takes out the tasks Zou announced when the deletion fails', async () => {
    const state = buildState()
    const answer = holdAnswer()
    const error = Object.assign(new Error('HTTP 500'), { status: 500 })

    const deletion = tasksStore.actions.deleteSelectedTasks(context(state))
    announce(state, 't1')
    answer.reject(error)

    await expect(deletion).rejects.toBe(error)
    expect([...state.selectedTasks.keys()]).toEqual(['t2'])
    expect(state.taskMap.has('t1')).toBe(false)
    expect(state.taskMap.has('t2')).toBe(true)
  })

  test('takes out at once the tasks of a deletion that ended', async () => {
    const state = buildState()
    const answer = holdAnswer()
    const error = Object.assign(new Error('HTTP 500'), { status: 500 })
    const deletion = tasksStore.actions.deleteSelectedTasks(context(state))
    answer.reject(error)
    await expect(deletion).rejects.toBe(error)

    announce(state, 't2')

    expect([...state.selectedTasks.keys()]).toEqual(['t1'])
    expect(state.taskMap.has('t2')).toBe(false)
  })

  // Emptying the selection unmounts the action panel, which then lets the same
  // tasks go into a second deletion while the first one runs.
  test('keeps holding the tasks of a deletion when another one ends', async () => {
    const state = buildState()
    const answer = holdAnswer()
    const error = Object.assign(new Error('HTTP 500'), { status: 500 })
    const deletion = tasksStore.actions.deleteSelectedTasks(context(state))
    tasksApi.deleteAllTasks.mockRejectedValueOnce(error)
    await expect(
      tasksStore.actions.deleteSelectedTasks(context(state))
    ).rejects.toBe(error)

    announce(state, 't2')

    expect([...state.selectedTasks.keys()]).toEqual(['t1', 't2'])

    answer.resolve()
    await deletion
  })

  test('takes out a task Zou announced before another deletion took it', async () => {
    const state = buildState()
    const answer = holdAnswer()
    const error = Object.assign(new Error('HTTP 500'), { status: 500 })
    const deletion = tasksStore.actions.deleteSelectedTasks(context(state))
    announce(state, 't1')
    tasksApi.deleteAllTasks.mockRejectedValueOnce(error)
    await expect(
      tasksStore.actions.deleteSelectedTasks(context(state))
    ).rejects.toBe(error)

    answer.reject(error)
    await expect(deletion).rejects.toBe(error)

    expect([...state.selectedTasks.keys()]).toEqual(['t2'])
    expect(state.taskMap.has('t1')).toBe(false)
  })
})

// App.vue leaves alone the events of the comment a publication creates until
// it joins the store, once its last file is up.
describe('Tasks store, publication in progress', () => {
  const form = name => new Map([['file', { name }]])
  const isPublishing = commentId =>
    tasksStore.getters.isPublishingComment()(commentId)

  const publish = state =>
    tasksStore.actions.commentTaskWithPreview(
      {
        commit: (type, payload) => tasksStore.mutations[type](state, payload),
        dispatch: vi.fn()
      },
      {
        taskId: 'task-1',
        taskStatusId: 'status-1',
        comment: 'Take 3',
        forms: [form('a.mov'), form('b.png')]
      }
    )

  beforeEach(() => {
    vi.clearAllMocks()
  })

  test('commentTaskWithPreview marks its comment until its last file is up', async () => {
    const state = {
      commentUploadProgress: {},
      isSavingCommentPreview: false,
      taskComments: {},
      taskPreviews: {},
      taskMap: new Map(),
      uploadProgress: {}
    }
    let endExtraUpload
    tasksApi.commentTask.mockResolvedValueOnce({
      id: 'comment-1',
      previews: [],
      person: { id: 'person-1', first_name: 'Ada', last_name: 'Lee' }
    })
    tasksApi.addPreview.mockResolvedValueOnce({ id: 'preview-1' })
    tasksApi.addExtraPreview.mockResolvedValueOnce({ id: 'preview-2' })
    tasksApi.uploadPreview
      .mockImplementationOnce(() => ({
        request: { on: vi.fn() },
        promise: Promise.resolve({ id: 'preview-1', revision: 3 })
      }))
      .mockImplementationOnce(() => ({
        request: { on: vi.fn() },
        promise: new Promise(resolve => {
          endExtraUpload = resolve
        })
      }))

    const publication = publish(state)
    await vi.waitFor(() =>
      expect(tasksApi.uploadPreview).toHaveBeenCalledTimes(2)
    )
    expect(isPublishing('comment-1')).toBe(true)
    expect(isPublishing('comment-2')).toBe(false)

    endExtraUpload({ id: 'preview-2', revision: 3 })
    await publication
    expect(isPublishing('comment-1')).toBe(false)
  })

  test('commentTaskWithPreview releases its comment when it fails', async () => {
    const state = {
      commentUploadProgress: {},
      isSavingCommentPreview: false,
      taskComments: {}
    }
    // A proxy error: Zou may still process the file, the comment stays.
    const err = Object.assign(new Error('502'), { status: 502 })
    tasksApi.commentTask.mockResolvedValueOnce({ id: 'comment-1', previews: [] })
    tasksApi.addPreview.mockResolvedValueOnce({ id: 'preview-1' })
    tasksApi.uploadPreview.mockImplementationOnce(() => ({
      request: { on: vi.fn() },
      promise: Promise.reject(err)
    }))

    await expect(publish(state)).rejects.toBe(err)
    expect(isPublishing('comment-1')).toBe(false)
  })
})

// Someone else's comment joins the store through loadComment. Named by its
// comment:new event, it moves its task as an own comment does. The reload of
// an edited comment never does: an old comment would roll the status back.
describe('Tasks store, comments of other users', () => {
  const statuses = [
    { id: 'status-todo', name: 'Todo', short_name: 'todo', color: '#f5f5f5' },
    {
      id: 'status-wip',
      name: 'Work In Progress',
      short_name: 'wip',
      color: '#3273dc'
    }
  ]
  const buildTask = () => ({
    id: 'task-1',
    entity_name: 'Chair',
    entity_type_name: 'Asset',
    last_comment: { text: 'Take 1' },
    last_comment_date: '2026-10-09T10:00:00',
    task_status_id: 'status-todo',
    task_status_short_name: 'todo'
  })
  let vuexStore
  let todo
  let personTask

  const reload = (comment, payload = {}) => {
    tasksApi.getTaskComment.mockResolvedValueOnce({
      id: 'comment-9',
      object_id: 'task-1',
      person_id: 'person-1',
      previews: [],
      task_status_id: 'status-wip',
      text: 'Lighting fixed',
      created_at: '2026-10-09T11:00:00',
      ...comment
    })
    return vuexStore.dispatch('loadComment', {
      commentId: 'comment-9',
      ...payload
    })
  }

  const search = (type, text) => {
    vuexStore.commit(type, text)
  }

  beforeEach(() => {
    vi.clearAllMocks()
    statuses.forEach(status =>
      taskStatusStore.cache.taskStatusMap.set(status.id, status)
    )
    vuexStore = createStore({
      modules: {
        people: { ...peopleStore, state: { ...peopleStore.state } },
        tasks: {
          ...tasksStore,
          state: {
            ...tasksStore.state,
            taskComments: {},
            taskMap: new Map(),
            taskPreviews: {}
          }
        },
        user: { ...userStore, state: { ...userStore.state } }
      }
    })
    // The person page and the todo list load their own copies.
    todo = buildTask()
    personTask = buildTask()
    const loaded = { userFilters: {}, taskTypeMap: new Map() }
    vuexStore.commit('LOAD_PERSON_TASKS_END', {
      ...loaded,
      personId: 'person-2',
      tasks: [personTask]
    })
    vuexStore.commit('USER_LOAD_TODOS_END', { ...loaded, tasks: [todo] })
    vuexStore.commit('REGISTER_USER_TASKS', { tasks: [todo] })
  })

  afterEach(() => {
    taskStatusStore.cache.taskStatusMap.clear()
  })

  test('a new comment moves the todo and the person task', async () => {
    await reload({}, { taskId: 'task-1' })

    ;[todo, personTask].forEach(task => {
      expect(task).toMatchObject({
        last_comment: expect.objectContaining({ text: 'Lighting fixed' }),
        task_status_id: 'status-wip',
        task_status_short_name: 'wip'
      })
    })
    expect(todo.last_comment_date).toBe('2026-10-09T11:00:00')
    expect(personTask.last_comment_date).toBe('2026-10-09T11:00:00')
    search('SET_TODOS_SEARCH', 'wip')
    search('SET_PERSON_TASKS_SEARCH', 'wip')
    expect(vuexStore.getters.displayedTodos).toEqual([todo])
    expect(vuexStore.getters.displayedPersonTasks).toEqual([personTask])
  })

  test('an edited comment leaves the tasks as they are', async () => {
    await reload({})

    ;[todo, personTask].forEach(task => {
      expect(task).toMatchObject({
        last_comment: { text: 'Take 1' },
        task_status_id: 'status-todo'
      })
    })
  })

  // Moved to another task before the reload answers: the comment goes with
  // it and moves nothing here.
  test('a comment moved again meanwhile leaves the task alone', async () => {
    await reload({ object_id: 'task-2' }, { taskId: 'task-1' })

    expect(todo).toMatchObject({
      last_comment: { text: 'Take 1' },
      task_status_id: 'status-todo'
    })
    expect(vuexStore.getters.getTaskComments('task-1')).toEqual([])
    expect(vuexStore.getters.getTaskComments('task-2')).toHaveLength(1)
  })

  // As in zou: a comment posted with an older date than the last one leaves
  // the status of the task alone.
  test('an older comment leaves the tasks as they are', async () => {
    await reload({ created_at: '2026-10-08T09:00:00' }, { taskId: 'task-1' })

    ;[todo, personTask].forEach(task => {
      expect(task).toMatchObject({
        last_comment: { text: 'Take 1' },
        task_status_id: 'status-todo'
      })
    })
  })

  // A status created after the context is missing from the store: the
  // commit must not stop halfway through the modules.
  test('a comment with a status the store lacks still loads', async () => {
    await expect(
      reload({ task_status_id: 'status-new' }, { taskId: 'task-1' })
    ).resolves.toMatchObject({ id: 'comment-9' })
    expect(vuexStore.getters.getTaskComments('task-1')).toHaveLength(1)
  })

  // Zou names no task in a comment deletion, then resets the task and
  // announces it with a task:update, whose reload carries no last comment.
  describe('deleted comments', () => {
    const take1 = {
      id: 'comment-1',
      object_id: 'task-1',
      person_id: 'person-1',
      person: { id: 'person-1', first_name: 'Ann' },
      task_status_id: 'status-todo',
      text: 'Take 1',
      created_at: '2026-10-09T10:00:00'
    }

    const deleteComment = (commentId, comments) => {
      tasksApi.getTaskComments.mockResolvedValueOnce(comments)
      return vuexStore.dispatch('reloadTaskLastComment', { commentId })
    }

    // The task Zou reset, as GET /api/data/tasks/:id/full gives it.
    const reloadTask = fields => {
      vuexStore.commit('LOAD_TASK_END', {
        id: 'task-1',
        project: { name: 'Mushroom' },
        entity: { name: 'Chair' },
        entity_type: { name: 'Asset' },
        ...fields
      })
    }

    // clearAllMocks keeps the answers a failed test left queued.
    beforeEach(() => {
      tasksApi.getTaskComments.mockReset()
    })

    // The last comment Zou lists with the todos has no id: only the task the
    // deletion names finds it.
    test('a deletion naming its task replaces the listed last comment', async () => {
      tasksApi.getTaskComments.mockResolvedValueOnce([
        { ...take1, id: 'comment-0', text: 'Take 0' }
      ])

      await vuexStore.dispatch('reloadTaskLastComment', {
        commentId: 'comment-1',
        taskId: 'task-1'
      })

      expect(tasksApi.getTaskComments).toHaveBeenCalledWith('task-1')
      ;[todo, personTask].forEach(task => {
        expect(task.last_comment).toMatchObject({ text: 'Take 0' })
      })
    })

    test('a deleted comment moves the todo and the person task back', async () => {
      await reload({}, { taskId: 'task-1' })

      await deleteComment('comment-9', [take1])
      reloadTask({
        task_status_id: 'status-todo',
        last_comment_date: '2026-10-09T10:00:00'
      })

      expect(tasksApi.getTaskComments).toHaveBeenCalledWith('task-1')
      expect(todo.last_comment.person).toMatchObject({ initials: 'A' })
      ;[todo, personTask].forEach(task => {
        expect(task).toMatchObject({
          last_comment: expect.objectContaining({ text: 'Take 1' }),
          last_comment_date: '2026-10-09T10:00:00',
          task_status_id: 'status-todo',
          task_status_name: 'Todo',
          task_status_short_name: 'todo',
          task_status_color: '#f5f5f5'
        })
      })
      search('SET_TODOS_SEARCH', 'todo')
      search('SET_PERSON_TASKS_SEARCH', 'todo')
      expect(vuexStore.getters.displayedTodos).toEqual([todo])
      expect(vuexStore.getters.displayedPersonTasks).toEqual([personTask])
    })

    // An artist reads no comment of a client, while Zou counts them in the
    // status it gives the task back: the status comes with the reload. The
    // asset page loaded its own copy of the task after the todos.
    test('the reload of a task moves the todo and the person task', () => {
      vuexStore.commit('NEW_TASK_END', { task: { id: 'task-1' } })

      reloadTask({
        task_status_id: 'status-wip',
        last_comment_date: '2026-10-09T11:00:00'
      })

      ;[todo, personTask].forEach(task => {
        expect(task).toMatchObject({
          last_comment_date: '2026-10-09T11:00:00',
          task_status_id: 'status-wip',
          task_status_name: 'Work In Progress',
          task_status_short_name: 'wip',
          task_status_color: '#3273dc'
        })
      })
      search('SET_TODOS_SEARCH', 'wip')
      search('SET_PERSON_TASKS_SEARCH', 'wip')
      expect(vuexStore.getters.displayedTodos).toEqual([todo])
      expect(vuexStore.getters.displayedPersonTasks).toEqual([personTask])
    })

    // The commit must not stop halfway through the modules.
    test('the reload of a task with a status the store lacks loads', () => {
      reloadTask({ task_status_id: 'status-new' })

      expect(vuexStore.getters.taskMap.get('task-1').task_status_id).toBe(
        'status-new'
      )
      expect(personTask.task_status_id).toBe('status-todo')
    })

    // Zou lists the last comment of a todo with no id: a panel loaded the
    // comments of the task.
    test('a deleted comment a panel loaded finds its task', async () => {
      const take0 = {
        ...take1,
        id: 'comment-0',
        text: 'Take 0',
        created_at: '2026-10-09T09:00:00'
      }
      vuexStore.commit('LOAD_TASK_COMMENTS_END', {
        taskId: 'task-1',
        comments: [take1, take0]
      })

      await deleteComment('comment-1', [take0])

      expect(todo.last_comment).toMatchObject({ text: 'Take 0' })
      expect(personTask.last_comment).toMatchObject({ text: 'Take 0' })
    })

    test('a task left without comments shows none', async () => {
      await reload({}, { taskId: 'task-1' })

      await deleteComment('comment-9', [])

      expect(todo.last_comment).toEqual({})
      expect(personTask.last_comment).toEqual({})
    })

    // The tab that deleted the comment dropped it from the comments it holds.
    test('a deleted comment the lists still show finds its task', async () => {
      vuexStore.commit('LOAD_TASK_COMMENTS_END', {
        taskId: 'task-1',
        comments: [take1]
      })
      await reload({}, { taskId: 'task-1' })
      vuexStore.commit('DELETE_COMMENT_END', {
        taskId: 'task-1',
        commentId: 'comment-9',
        taskStatusMap: taskStatusStore.cache.taskStatusMap,
        todoStatus: statuses[0]
      })
      expect(vuexStore.getters.getTaskComments('task-1')).toEqual([take1])

      await deleteComment('comment-9', [take1])

      expect(todo.last_comment).toMatchObject({ text: 'Take 1' })
      expect(personTask.last_comment).toMatchObject({ text: 'Take 1' })
    })

    test('a comment posted during the reload stays the last one', async () => {
      await reload({}, { taskId: 'task-1' })
      let answer
      tasksApi.getTaskComments.mockReturnValueOnce(
        new Promise(resolve => {
          answer = resolve
        })
      )
      const deletion = vuexStore.dispatch('reloadTaskLastComment', {
        commentId: 'comment-9'
      })

      await reload(
        {
          id: 'comment-10',
          text: 'Shading fixed',
          created_at: '2026-10-09T12:00:00'
        },
        { taskId: 'task-1' }
      )
      answer([take1])
      await deletion

      expect(todo.last_comment).toMatchObject({ text: 'Shading fixed' })
      expect(personTask.last_comment).toMatchObject({ text: 'Shading fixed' })
    })

    // A panel holds the comments of a task no list shows.
    test('the comment of a task no list holds sends no request', async () => {
      await reload({ id: 'comment-5', object_id: 'task-2' })
      expect(vuexStore.getters.getTaskComments('task-2')).toHaveLength(1)

      await vuexStore.dispatch('reloadTaskLastComment', {
        commentId: 'comment-5'
      })
      await vuexStore.dispatch('reloadTaskLastComment', {
        commentId: 'comment-unknown'
      })

      expect(tasksApi.getTaskComments).not.toHaveBeenCalled()
    })
  })
})

describe('Tasks store, revisions of a task', () => {
  const { getters, mutations } = tasksStore
  const taskId = 'task-1'
  const task = { id: taskId }
  let state

  const isTaken = (revision, id = taskId) =>
    getters.isTaskRevisionTaken(state)(id, revision)

  const makeComment = (id, previews = []) => ({
    id,
    person: { id: 'person-1', first_name: 'Ann', last_name: 'Lee' },
    person_id: 'person-1',
    previews,
    task_status: {}
  })

  // The way a comment and its revision reach the store on a live publication.
  const publish = (commentId, preview) => {
    const comment = makeComment(commentId)
    mutations.NEW_TASK_COMMENT_END(state, { comment, taskId })
    mutations.ADD_PREVIEW_END(state, {
      preview,
      taskId,
      commentId,
      comment: state.taskComments[taskId].find(({ id }) => id === commentId)
    })
    return comment
  }

  const deleteComment = commentId =>
    mutations.DELETE_COMMENT_END(state, {
      taskId,
      commentId,
      taskStatusMap: new Map(),
      todoStatus: {}
    })

  const trash = previewId =>
    mutations.DELETE_PREVIEW_END(state, { taskId, previewId })

  beforeEach(() => {
    state = {
      taskComments: {},
      taskEntityPreviews: {},
      taskMap: new Map(),
      taskPreviews: {}
    }
    mutations.LOAD_TASK_COMMENTS_END(state, {
      taskId,
      comments: [
        makeComment('comment-3', [{ id: 'preview-3', revision: 3 }]),
        makeComment('comment-4', [
          { id: 'preview-4a', position: 1, revision: 4 },
          { id: 'preview-4b', position: 2, revision: 4 }
        ])
      ]
    })
  })

  test('holds the revisions of the loaded comments', () => {
    expect(isTaken(3)).toBe(true)
    expect(isTaken(4)).toBe(true)
    expect(isTaken(5)).toBe(false)
  })

  test('holds nothing for another task, or before its comments load', () => {
    expect(isTaken(3, 'task-2')).toBe(false)
    expect(getters.isTaskRevisionTaken(state)(undefined, 3)).toBe(false)
  })

  test('holds revision 0 like any other', () => {
    publish('comment-0', { id: 'preview-0', revision: 0 })

    expect(isTaken(0)).toBe(true)
  })

  test('holds a revision published since', () => {
    publish('comment-5', { id: 'preview-5', revision: 5 })

    expect(isTaken(5)).toBe(true)
  })

  test('holds a revision whose comment was reloaded with bare ids', () => {
    mutations.NEW_TASK_COMMENT_END(state, {
      comment: makeComment('comment-3', [{ id: 'preview-3' }]),
      taskId
    })

    expect(isTaken(3)).toBe(true)
  })

  test('frees the revision of a comment deleted elsewhere', () => {
    const comment = state.taskComments[taskId][0]
    const revision = comment.previews[0].revision

    mutations.REMOVE_TASK_COMMENT(state, { task, comment })

    expect(isTaken(revision)).toBe(false)
  })

  // Zou sends the event before it answers the request.
  test('frees it when the event of a deletion comes before the answer', () => {
    const comment = state.taskComments[taskId][0]
    const revision = comment.previews[0].revision

    mutations.REMOVE_TASK_COMMENT(state, { task, comment })
    deleteComment(comment.id)

    expect(isTaken(revision)).toBe(false)
  })

  test('frees it when the answer of a deletion comes before the event', () => {
    const comment = state.taskComments[taskId][0]
    const revision = comment.previews[0].revision

    deleteComment(comment.id)

    expect(isTaken(revision)).toBe(false)
  })

  test('keeps a revision until the trash took its last file', () => {
    trash('preview-4a')
    expect(isTaken(4)).toBe(true)

    trash('preview-4b')
    expect(isTaken(4)).toBe(false)
  })

  // A file added live leaves its comment as it was.
  test('keeps a revision whose first file went to the trash before its other one', () => {
    const comment = state.taskComments[taskId].find(
      ({ id }) => id === 'comment-3'
    )
    mutations.ADD_PREVIEW_END(state, {
      preview: { id: 'preview-3-extra', position: 2, revision: 3 },
      taskId,
      commentId: comment.id,
      comment
    })

    trash('preview-3')

    expect(isTaken(3)).toBe(true)
  })

  // After a proxy error, Zou may still hold the publication: its comment never
  // joined the store, and the comment box keeps the number.
  test('holds the number of a publication whose comment never joined', () => {
    const comment = makeComment('comment-5')

    mutations.ADD_PREVIEW_END(state, {
      preview: { id: 'preview-5', revision: 5 },
      taskId,
      commentId: comment.id,
      comment
    })

    expect(isTaken(5)).toBe(true)
  })

  // A number freed can be published again: in the entry the trash left, or in
  // a new one.
  describe.each([
    ['the trash emptied it', () => trash('preview-3')],
    [
      'its comment was deleted elsewhere',
      () =>
        mutations.REMOVE_TASK_COMMENT(state, {
          task,
          comment: state.taskComments[taskId].find(
            ({ id }) => id === 'comment-3'
          )
        })
    ]
  ])('a number published again after %s', (_, freeNumber) => {
    beforeEach(() => {
      freeNumber()
      expect(isTaken(3)).toBe(false)
      publish('comment-3b', { id: 'preview-3b', revision: 3 })
    })

    test('is taken again', () => {
      expect(isTaken(3)).toBe(true)
    })

    test('is free once the publication is rolled back', () => {
      mutations.REMOVE_FAILED_COMMENT(state, {
        taskId,
        commentId: 'comment-3b',
        previewId: 'preview-3b'
      })

      expect(isTaken(3)).toBe(false)
    })

    test('is free once the publication is deleted', () => {
      deleteComment('comment-3b')

      expect(isTaken(3)).toBe(false)
    })
  })

  // The entry names a file gone, which a player would ask for, and its old
  // comment still names too.
  test('starts over a revision the trash emptied', () => {
    trash('preview-4a')
    trash('preview-4b')

    publish('comment-4c', { id: 'preview-4c', revision: 4 })

    const [entry, otherEntry] = state.taskPreviews[taskId]
    expect(entry.id).toBe('preview-4c')
    expect(entry.previews.map(({ id }) => id)).toEqual(['preview-4c'])
    expect(otherEntry.revision).toBe(3)
    expect(state.taskPreviews[taskId]).toHaveLength(2)
  })

  test('adds the next file of a revision published again', () => {
    trash('preview-3')
    const comment = publish('comment-3b', { id: 'preview-3b', revision: 3 })

    mutations.ADD_PREVIEW_END(state, {
      preview: { id: 'preview-3c', position: 2, revision: 3 },
      taskId,
      commentId: comment.id,
      comment
    })

    const entry = state.taskPreviews[taskId].find(
      ({ revision }) => revision === 3
    )
    expect(entry.id).toBe('preview-3b')
    expect(entry.previews.map(({ id }) => id)).toEqual([
      'preview-3b',
      'preview-3c'
    ])
  })

  // Without the event, the store still holds the revision of a comment gone.
  test('gives the next publication its file after a deletion the socket missed', () => {
    const comment = publish('comment-3b', { id: 'preview-3b', revision: 3 })

    expect(comment.previews.map(({ id }) => id)).toEqual(['preview-3b'])
  })

  test('takes a file whose comment the store does not hold', () => {
    mutations.ADD_PREVIEW_END(state, {
      preview: { id: 'preview-3-extra', position: 2, revision: 3 },
      taskId,
      commentId: 'comment-elsewhere'
    })

    const [entry] = state.taskPreviews[taskId].filter(
      ({ revision }) => revision === 3
    )
    expect(entry.previews.map(({ id }) => id)).toContain('preview-3-extra')
  })

  test('leaves the comment of an extra file as it was', () => {
    const comment = state.taskComments[taskId].find(
      ({ id }) => id === 'comment-3'
    )
    const [mainPreview] = comment.previews

    mutations.ADD_PREVIEW_END(state, {
      preview: { id: 'preview-3-extra', position: 2, revision: 3 },
      taskId,
      commentId: comment.id,
      comment
    })

    expect(comment.previews).toEqual([mainPreview])
  })

  // Zou deletes the files of a comment along with it.
  describe('once a comment is deleted', () => {
    const listed = () =>
      state.taskPreviews[taskId].map(({ revision }) => revision)

    const storedComment = commentId =>
      state.taskComments[taskId].find(({ id }) => id === commentId)

    const removeElsewhere = commentId =>
      mutations.REMOVE_TASK_COMMENT(state, {
        task,
        comment: storedComment(commentId)
      })

    test('lists the other revisions', () => {
      removeElsewhere('comment-3')

      expect(listed()).toEqual([4])
    })

    test('lists them when the event comes before the answer', () => {
      const comment = storedComment('comment-4')

      mutations.REMOVE_TASK_COMMENT(state, { task, comment })
      deleteComment(comment.id)

      expect(listed()).toEqual([3])
    })

    test('lists them when the answer comes before the event', () => {
      const comment = storedComment('comment-4')

      deleteComment(comment.id)
      mutations.REMOVE_TASK_COMMENT(state, { task, comment })

      expect(listed()).toEqual([3])
    })

    test.each([
      ['no file', []],
      ['no list of files', undefined]
    ])('lists them all for a comment with %s', (_, previews) => {
      const comment = { ...makeComment('comment-text'), previews }
      mutations.NEW_TASK_COMMENT_END(state, { comment, taskId })

      removeElsewhere('comment-text')

      expect(listed()).toEqual([3, 4])
    })

    test.each([
      ['an event', commentId => removeElsewhere(commentId)],
      ['an answer', commentId => deleteComment(commentId)]
    ])('asks for no list when %s comes before the revisions', (_, remove) => {
      state.taskPreviews = {}

      expect(() => remove('comment-3')).not.toThrow()
      expect(state.taskComments[taskId].map(({ id }) => id)).toEqual([
        'comment-4'
      ])
    })

    test('drops a revision the trash emptied', () => {
      trash('preview-3')

      removeElsewhere('comment-3')

      expect(listed()).toEqual([4])
    })

    // Emptied by the trash, the entry takes the next publication of its number.
    test('drops a revision published again after the trash', () => {
      trash('preview-3')
      publish('comment-3b', { id: 'preview-3b', revision: 3 })

      removeElsewhere('comment-3b')

      expect(listed()).toEqual([4])
    })

    test('drops a publication rolled back after the trash', () => {
      trash('preview-3')
      publish('comment-3b', { id: 'preview-3b', revision: 3 })

      mutations.REMOVE_FAILED_COMMENT(state, {
        taskId,
        commentId: 'comment-3b',
        previewId: 'preview-3b'
      })

      expect(listed()).toEqual([4])
    })

    // Reloaded, the comment lists what the trash left.
    test('drops a revision whose first file went to the trash', () => {
      trash('preview-4a')
      mutations.NEW_TASK_COMMENT_END(state, {
        comment: makeComment('comment-4', [{ id: 'preview-4b', revision: 4 }]),
        taskId
      })

      removeElsewhere('comment-4')

      expect(listed()).toEqual([3])
    })

    // The comparison of the player lists the revisions of the entity by task
    // type, its first file by date.
    describe('with the revisions the player compares', () => {
      const compared = () =>
        Object.fromEntries(
          Object.entries(state.taskEntityPreviews).map(
            ([taskTypeId, previews]) => [taskTypeId, previews.map(({ id }) => id)]
          )
        )

      beforeEach(() => {
        // Zou lists the other files of a revision under its first one.
        state.taskEntityPreviews = {
          'task-type-1': [
            { id: 'preview-4a', revision: 4, previews: [{ id: 'preview-4b' }] },
            { id: 'preview-3', revision: 3, previews: [] }
          ],
          'task-type-2': [{ id: 'preview-layout', revision: 1, previews: [] }]
        }
      })

      test.each([
        ['an event', commentId => removeElsewhere(commentId)],
        ['an answer', commentId => deleteComment(commentId)]
      ])('drops the revision on %s', (_, remove) => {
        remove('comment-3')

        expect(compared()).toEqual({
          'task-type-1': ['preview-4a'],
          'task-type-2': ['preview-layout']
        })
      })

      // Reloaded after the trash took its first file, the comment lists the
      // others only.
      test('drops a revision named by another of its files', () => {
        mutations.NEW_TASK_COMMENT_END(state, {
          comment: makeComment('comment-4', [{ id: 'preview-4b', revision: 4 }]),
          taskId
        })

        removeElsewhere('comment-4')

        expect(compared()).toEqual({
          'task-type-1': ['preview-3'],
          'task-type-2': ['preview-layout']
        })
      })

      // The player rebuilds its lookup only when the whole list changes.
      test('gives the player a new list', () => {
        const before = state.taskEntityPreviews

        removeElsewhere('comment-3')

        expect(state.taskEntityPreviews).not.toBe(before)
      })
    })

    // An upload that ended just before the deletion answers just after it.
    test('keeps out a file whose comment and revision went', () => {
      removeElsewhere('comment-3')

      mutations.ADD_PREVIEW_END(state, {
        preview: { id: 'preview-3-extra', position: 2, revision: 3 },
        taskId,
        commentId: 'comment-3'
      })

      expect(listed()).toEqual([4])
    })

    // The comment of a file sent to the trash still names it until a reload.
    describe.each([
      ['an event', commentId => removeElsewhere(commentId)],
      ['an answer', commentId => deleteComment(commentId)]
    ])('the comment of a number published since, by %s', (_, remove) => {
      test('leaves the revision alone', () => {
        trash('preview-3')
        publish('comment-3b', { id: 'preview-3b', revision: 3 })

        remove('comment-3')

        expect(listed()).toEqual([3, 4])
        expect(isTaken(3)).toBe(true)
      })
    })

    test('starts a revision over when its number is published again', () => {
      removeElsewhere('comment-3')

      publish('comment-3b', { id: 'preview-3b', revision: 3 })

      const entry = state.taskPreviews[taskId].find(
        ({ revision }) => revision === 3
      )
      expect(entry.id).toBe('preview-3b')
      expect(entry.previews.map(({ id }) => id)).toEqual(['preview-3b'])
    })
  })
})

// The comparison of the player lists the revisions of every task of the
// entity: a comment deleted on another task may take one of them.
describe('Tasks store, revisions compared after a deletion elsewhere', () => {
  const taskEntityPreviews = {
    'task-type-1': [{ id: 'preview-1', task_id: 'task-1', previews: [] }],
    'task-type-2': [{ id: 'preview-2', task_id: 'task-2', previews: [] }]
  }

  const refresh = taskId => {
    const dispatch = vi.fn(() => Promise.resolve())
    tasksStore.actions.refreshTaskEntityPreviewFiles(
      {
        dispatch,
        state: { taskEntityPreviews, taskEntityPreviewsEntityId: 'entity-1' }
      },
      { entityId: 'entity-1', taskId }
    )
    return dispatch
  }

  test('reloads them for a task they list', () => {
    expect(refresh('task-2')).toHaveBeenCalledWith(
      'loadTaskEntityPreviewFiles',
      'entity-1'
    )
  })

  test('leaves them for a task they do not list', () => {
    expect(refresh('task-3')).not.toHaveBeenCalled()
  })
})

// The cells of the task lists save each change at once, a keystroke for a
// metadata: a save Zou refuses puts back the values it replaced.
describe('Tasks store, refused task edits', () => {
  let state
  let task
  const refusal = () => new Error('Bad Request')
  const updateTask = data =>
    tasksStore.actions.updateTask(
      {
        commit: (type, payload) => tasksStore.mutations[type](state, payload),
        state
      },
      { taskId: task.id, data }
    )
  // Answers the saves one by one, in the order sent.
  const holdSaves = () => {
    const answers = []
    tasksApi.updateTask.mockImplementation(
      () =>
        new Promise((resolve, reject) => answers.push({ resolve, reject }))
    )
    return answers
  }

  beforeEach(() => {
    task = { id: 'task-1', estimation: 240, data: { mood: 'calm' } }
    state = { taskMap: new Map([[task.id, task]]) }
    tasksApi.updateTask.mockReset()
  })

  test('puts back a refused estimation', async () => {
    tasksApi.updateTask.mockRejectedValueOnce(refusal())

    await expect(updateTask({ estimation: 480 })).rejects.toThrow()

    expect(task.estimation).toBe(240)
  })

  test('puts back a metadata the task did not hold', async () => {
    tasksApi.updateTask.mockRejectedValueOnce(refusal())

    await expect(updateTask({ data: { note: 'x' } })).rejects.toThrow()

    expect(task.data.note).toBeUndefined()
    expect(task.data.mood).toBe('calm')
  })

  test('puts back the value typed over once every keystroke is refused', async () => {
    const answers = holdSaves()
    const saves = ['c', 'ca', 'cal'].map(note =>
      updateTask({ data: { note } }).catch(() => {})
    )

    answers.forEach(({ reject }) => reject(refusal()))
    await Promise.all(saves)

    expect(task.data.note).toBeUndefined()
  })

  // The earlier value of the refused save would replace the one Zou saved.
  test('keeps a later change saved, its earlier save refused', async () => {
    const answers = holdSaves()
    const first = updateTask({ estimation: 480 }).catch(() => {})
    const second = updateTask({ estimation: 720 })

    answers[0].reject(refusal())
    answers[1].resolve({ ...task, estimation: 720 })
    await Promise.all([first, second])

    expect(task.estimation).toBe(720)
  })
})

// The person page keeps the done tasks of a person in the people module, out
// of the tasks module map.
describe('Tasks store, dates of a done task of the person page', () => {
  let vuexStore
  let answer

  const doneTask = () =>
    vuexStore.state.people.displayedPersonDoneTasks.find(
      task => task.id === 'task-done'
    )
  const moveDoneTask = () =>
    vuexStore.dispatch('updateTask', {
      taskId: 'task-done',
      data: { start_date: '2026-08-10', due_date: '2026-08-12' }
    })

  beforeEach(() => {
    vi.clearAllMocks()
    vuexStore = createStore({
      modules: {
        people: { ...peopleStore, state: { ...peopleStore.state } },
        tasks: {
          ...tasksStore,
          state: { ...tasksStore.state, taskMap: new Map() }
        }
      }
    })
    vuexStore.commit('LOAD_PERSON_DONE_TASKS_END', [
      {
        id: 'task-done',
        entity_id: 'asset-1',
        entity_name: 'Chair',
        entity_type_name: 'Asset',
        project_id: 'production-1',
        start_date: '2026-08-03',
        due_date: '2026-08-05'
      }
    ])
    tasksApi.updateTask.mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          answer = { resolve, reject }
        })
    )
  })

  test('keeps the dates of a save', async () => {
    const save = moveDoneTask()
    answer.resolve({})
    await save

    expect(doneTask()).toMatchObject({
      start_date: '2026-08-10',
      due_date: '2026-08-12'
    })
  })

  test('puts back the dates of a refused save', async () => {
    const save = moveDoneTask().catch(() => {})
    const datesDuringSave = { ...doneTask() }
    answer.reject(new Error('Bad Request'))
    await save

    expect(datesDuringSave).toMatchObject({ start_date: '2026-08-10' })
    expect(doneTask()).toMatchObject({
      start_date: '2026-08-03',
      due_date: '2026-08-05'
    })
  })

  // The person page builds its rows in a computed over the displayed list:
  // the move and its undo have to reach it.
  test('lets a computed over the done list follow a refused save', async () => {
    const scope = effectScope()
    const startDate = scope.run(() => computed(() => doneTask().start_date))
    const dateBefore = startDate.value
    const save = moveDoneTask().catch(() => {})
    const dateDuringSave = startDate.value
    answer.reject(new Error('Bad Request'))
    await save
    const dateAfterRefusal = startDate.value
    scope.stop()

    expect([dateBefore, dateDuringSave, dateAfterRefusal]).toEqual([
      '2026-08-03',
      '2026-08-10',
      '2026-08-03'
    ])
  })

  // The search of the person page lists the matching done tasks only.
  test('puts back the dates of a refused save a search hides', async () => {
    const save = moveDoneTask().catch(() => {})
    const datesDuringSave = { ...doneTask() }
    vuexStore.commit('SET_PERSON_TASKS_SEARCH', 'table')
    const isHidden = !doneTask()
    answer.reject(new Error('Bad Request'))
    await save
    vuexStore.commit('SET_PERSON_TASKS_SEARCH', '')

    expect(datesDuringSave).toMatchObject({ start_date: '2026-08-10' })
    expect(isHidden).toBe(true)
    expect(doneTask()).toMatchObject({
      start_date: '2026-08-03',
      due_date: '2026-08-05'
    })
  })
})

// The extra previews of a revision keep their own in/out handles, and the
// same preview file shows in the comments and in the revision previews.
describe('Tasks store, extra preview trims', () => {
  const buildStore = () => {
    const store = createStore({
      modules: { tasks: { ...tasksStore, state: { ...tasksStore.state } } }
    })
    store.commit('LOAD_TASK_COMMENTS_END', {
      taskId: 'task-1',
      comments: [
        {
          id: 'comment-1',
          object_id: 'task-1',
          person: {},
          previews: [
            { id: 'preview-1', task_id: 'task-1', revision: 1, position: 1 },
            {
              id: 'preview-2',
              task_id: 'task-1',
              revision: 1,
              position: 2,
              handle_in: 4,
              handle_out: 40
            }
          ]
        }
      ]
    })
    return store
  }

  const subPreviews = store => [
    ...store.state.tasks.taskComments['task-1'].flatMap(c => c.previews),
    ...store.state.tasks.taskPreviews['task-1'].flatMap(p => p.previews)
  ]
  const trimsOf = (store, id) =>
    subPreviews(store)
      .filter(p => p.id === id)
      .map(p => [p.handle_in, p.handle_out])

  test('loads the trim of each revision preview', () => {
    const store = buildStore()
    const [revision] = store.state.tasks.taskPreviews['task-1']
    expect(revision.previews.map(p => [p.handle_in, p.handle_out])).toEqual([
      [null, null],
      [4, 40]
    ])
  })

  test('updatePreviewTrim sets the trim on every copy of the preview', async () => {
    const store = buildStore()
    tasksApi.updatePreviewTrim.mockResolvedValueOnce({})
    const [revision] = store.state.tasks.taskPreviews['task-1']

    await store.dispatch('updatePreviewTrim', {
      preview: revision.previews[1],
      trim: { handle_in: 8 }
    })

    expect(tasksApi.updatePreviewTrim).toHaveBeenCalledWith('preview-2', {
      handle_in: 8
    })
    expect(trimsOf(store, 'preview-2').every(([i, o]) => i === 8 && o === 40)).toBe(
      true
    )
  })

  test('updatePreviewTrim puts the trim back when the save fails', async () => {
    const store = buildStore()
    const error = new Error('HTTP 403')
    tasksApi.updatePreviewTrim.mockRejectedValueOnce(error)
    const [revision] = store.state.tasks.taskPreviews['task-1']

    await expect(
      store.dispatch('updatePreviewTrim', {
        preview: revision.previews[1],
        trim: { handle_out: null }
      })
    ).rejects.toBe(error)

    expect(trimsOf(store, 'preview-2').every(([i, o]) => i === 4 && o === 40)).toBe(
      true
    )
  })

  // Another user moved the handles.
  test('refreshPreview takes the trim stored in the preview data', async () => {
    const store = buildStore()
    tasksApi.getPreviewFile.mockResolvedValueOnce({
      id: 'preview-2',
      task_id: 'task-1',
      annotations: [],
      status: 'ready',
      data: { movie_prefixes: ['previews'], handle_in: 12 }
    })

    await store.dispatch('refreshPreview', {
      taskId: 'task-1',
      previewId: 'preview-2'
    })

    expect(
      trimsOf(store, 'preview-2').every(([i, o]) => i === 12 && o === null)
    ).toBe(true)
  })
})
