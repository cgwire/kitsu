// @vitest-environment node

import { vi } from 'vitest'
import { createStore } from 'vuex'

import client from '@/store/api/client'

// Importing the tasks module pulls the root store through lib/models.
vi.mock('@/store', () => ({ default: {} }))
vi.mock('@sentry/vue', () => ({ captureException: vi.fn() }))
vi.mock('@/store/api/client', () => ({
  default: {
    pdel: vi.fn(),
    pget: vi.fn(),
    ppost: vi.fn(),
    ppostFile: vi.fn(),
    pput: vi.fn()
  }
}))

const TODO = 'status-todo'
const WIP = 'status-wip'
const WFA = 'status-wfa'
const DONE = 'status-done'

const taskStatuses = [
  { id: TODO, name: 'Todo', short_name: 'todo', priority: 1, is_default: true },
  { id: WIP, name: 'Work', short_name: 'wip', priority: 2 },
  { id: WFA, name: 'Approval', short_name: 'wfa', priority: 3 },
  { id: DONE, name: 'Done', short_name: 'done', priority: 4 }
]

const NOV_1 = '2026-11-01T10:00:00'
const NOV_2 = '2026-11-02T10:00:00'
const NOV_3 = '2026-11-03T10:00:00'

let people
let store
let taskTypes

// The task, status, and preview modules keep their state and cache at module
// level: each test imports its own.
const buildStore = async () => {
  vi.resetModules()
  const { default: tasks } = await import('@/store/modules/tasks')
  const { default: peopleModule } = await import('@/store/modules/people')
  const { default: previews } = await import('@/store/modules/previews')
  const { default: taskStatus } = await import('@/store/modules/taskstatus')
  const { default: taskTypesModule } = await import(
    '@/store/modules/tasktypes'
  )
  const newStore = createStore({
    getters: {
      currentProduction: () => ({ id: 'production-1' }),
      // The done tasks of the people module: none is loaded here.
      getPersonDoneTask: () => () => undefined,
      user: () => ({ id: 'person-me' })
    },
    modules: { previews, taskStatus, taskTypes: taskTypesModule, tasks }
  })
  newStore.commit(
    'LOAD_TASK_STATUSES_END',
    taskStatuses.map(status => ({ ...status }))
  )
  return { people: peopleModule, store: newStore, taskTypes: taskTypesModule }
}

const buildTask = (id, fields = {}) => ({
  id,
  project_id: 'production-1',
  entity_id: 'entity-1',
  task_type_id: 'task-type-1',
  task_status_id: TODO,
  assignees: [],
  ...fields
})

const buildComment = (id, fields = {}) => ({
  id,
  object_id: 'task-1',
  person_id: 'person-1',
  task_status_id: WIP,
  text: '',
  created_at: NOV_1,
  pinned: false,
  previews: [],
  attachment_files: [],
  acknowledgements: [],
  checklist: [],
  replies: [],
  ...fields
})

const buildPreview = (id, revision, fields = {}) => ({
  id,
  revision,
  position: 1,
  extension: 'mp4',
  status: 'ready',
  task_id: 'task-1',
  ...fields
})

const buildForm = name => {
  const form = new FormData()
  form.set('file', new File(['content'], name))
  return form
}

// Files go out without the time limit of a write.
const answerUpload = answer =>
  client.ppostFile.mockReturnValue({ promise: Promise.resolve(answer) })

const seedTasks = (...tasks) => {
  tasks.forEach(task => store.commit('NEW_TASK_END', { task }))
}

const seedComments = (comments, taskId = 'task-1') => {
  store.commit('LOAD_TASK_COMMENTS_END', { comments, taskId })
}

const selectTasks = (...taskIds) => {
  taskIds.forEach(id => store.commit('ADD_SELECTED_TASK', { id }))
}

const answerGet = routes => {
  client.pget.mockImplementation(path => Promise.resolve(routes[path]))
}

const answerPost = routes => {
  client.ppost.mockImplementation(path => Promise.resolve(routes[path]))
}

const getTask = taskId => store.getters.taskMap.get(taskId)
const getComments = (taskId = 'task-1') => store.getters.getTaskComments(taskId)
const getComment = commentId =>
  store.getters.getTaskComment('task-1', commentId)
const getRevisions = () => store.getters.getTaskPreviews('task-1')
const ids = list => list.map(({ id }) => id)

// Lets the promise chains in flight run up to the next pending request.
const settle = () => new Promise(resolve => globalThis.setImmediate(resolve))

beforeEach(async () => {
  ;({ people, store, taskTypes } = await buildStore())
})

afterEach(() => {
  vi.useRealTimers()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('Loading tasks', () => {
  const buildFullTask = fields => ({
    ...buildTask('task-1'),
    project: { name: 'Agent 327' },
    entity_type: { name: 'Shot' },
    entity: { id: 'entity-1', name: 'SH01' },
    sequence: { name: 'SQ01' },
    ...fields
  })

  test('loadTask stores the task and hands it back', async () => {
    client.pget.mockResolvedValue(buildFullTask())

    const task = await store.dispatch('loadTask', { taskId: 'task-1' })

    expect(client.pget).toHaveBeenCalledExactlyOnceWith(
      '/api/data/tasks/task-1/full'
    )
    expect(task.entity_name).toBe('SQ01 / SH01')
    expect(getTask('task-1').project_name).toBe('Agent 327')
  })

  test('loadTask takes the dates of the answer', async () => {
    seedTasks(
      buildTask('task-1', { updated_at: NOV_1, start_date: '2026-12-01' })
    )
    client.pget.mockResolvedValue(
      buildFullTask({ updated_at: NOV_2, start_date: '2026-10-01' })
    )

    await store.dispatch('loadTask', { taskId: 'task-1' })

    expect(getTask('task-1').start_date).toBe('2026-10-01')
  })

  // The task panel of Notifications and of the News Feed shows what loadTask
  // hands back: a copy would miss the status someone else gives the task.
  test('loadTask hands back the task the store already holds', async () => {
    seedTasks(buildTask('task-1'))
    client.pget.mockResolvedValue(buildFullTask())

    const task = await store.dispatch('loadTask', { taskId: 'task-1' })

    expect(task).toBe(getTask('task-1'))
    expect(task.entity_name).toBe('SQ01 / SH01')
  })

  // A typed URL may carry the id in capitals: Zou answers with its own id.
  test('loadTask hands back the task under the id of the answer', async () => {
    seedTasks(buildTask('task-1'))
    client.pget.mockResolvedValue(buildFullTask())

    const task = await store.dispatch('loadTask', { taskId: 'TASK-1' })

    expect(task).toBe(getTask('task-1'))
  })

  test.each([
    ['a shot', { entity: { name: 'SH01' } }, 'SQ01 / SH01'],
    [
      'a shot of an episode',
      { entity: { name: 'SH01' }, episode: { id: 'e1', name: 'E01' } },
      'E01 / SQ01 / SH01'
    ],
    [
      'an episode',
      { entity_type: { name: 'Episode' }, entity: { name: 'E01' } },
      'E01'
    ],
    [
      'a sequence',
      { entity_type: { name: 'Sequence' }, entity: { name: 'SQ01' } },
      'SQ01'
    ],
    [
      'a sequence of an episode',
      {
        entity_type: { name: 'Sequence' },
        entity: { name: 'SQ01' },
        episode: { id: 'e1', name: 'E01' }
      },
      'E01 / SQ01'
    ],
    [
      'an edit of an episode',
      {
        entity_type: { name: 'Edit' },
        entity: { name: 'Trailer' },
        episode: { id: 'e1', name: 'E01' }
      },
      'E01 / Trailer'
    ],
    [
      'an asset',
      { entity_type: { name: 'Character' }, entity: { name: 'Ada' } },
      'Character / Ada'
    ]
  ])('loadTask names %s for the panels', async (_, fields, name) => {
    client.pget.mockResolvedValue(buildFullTask(fields))

    await store.dispatch('loadTask', { taskId: 'task-1' })

    expect(getTask('task-1').entity_name).toBe(name)
  })

  test.each([
    ['loadTasks', '/api/data/tasks?project_id=p1'],
    ['loadOpenTasks', '/api/data/tasks/open-tasks?project_id=p1'],
    [
      'loadOpenTasksBurndown',
      '/api/data/tasks/open-tasks/burndown?project_id=p1'
    ]
  ])('%s reads the filtered route', async (action, url) => {
    const page = { data: [{ id: 'task-1' }] }
    client.pget.mockResolvedValue(page)

    expect(await store.dispatch(action, { project_id: 'p1' })).toBe(page)
    expect(client.pget).toHaveBeenCalledExactlyOnceWith(url)
  })

  test('countTasks answers the total of the page', async () => {
    client.pget.mockResolvedValue({ data: [{}], total: 42 })

    expect(await store.dispatch('countTasks', { project_id: 'p1' })).toBe(42)
  })

  test('getPersonsTasksDates reads the dates of each person', async () => {
    const dates = [{ person_id: 'person-1', min_date: '2026-11-01' }]
    client.pget.mockResolvedValue(dates)

    expect(await store.dispatch('getPersonsTasksDates')).toBe(dates)
    expect(client.pget).toHaveBeenCalledExactlyOnceWith(
      '/api/data/persons/task-dates'
    )
  })

  test('updateTask saves the change on the task', async () => {
    seedTasks(buildTask('task-1', { estimation: 1 }))
    client.pput.mockResolvedValue({ id: 'task-1', estimation: 3 })

    await store.dispatch('updateTask', {
      taskId: 'task-1',
      data: { estimation: 3 }
    })

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/data/tasks/task-1',
      { estimation: 3 }
    )
    expect(getTask('task-1').estimation).toBe(3)
  })

  test('updateTask gives its metadata to a task without any', async () => {
    seedTasks(buildTask('task-1'))
    client.pput.mockResolvedValue({ id: 'task-1' })

    await store.dispatch('updateTask', {
      taskId: 'task-1',
      data: { data: { camera: 'A' } }
    })

    expect(getTask('task-1').data).toEqual({ camera: 'A' })
  })

  test('updateTask saves a task the store does not hold', async () => {
    client.pput.mockResolvedValue({ id: 'task-1', estimation: 3 })

    const saved = await store.dispatch('updateTask', {
      taskId: 'task-1',
      data: { estimation: 3 }
    })

    expect(saved.estimation).toBe(3)
    expect(getTask('task-1')).toBeUndefined()
  })
})

describe('Task subscriptions', () => {
  beforeEach(() => {
    seedTasks(buildTask('task-1'), buildTask('task-2'))
  })

  test('subscribeToTask follows the task', async () => {
    client.ppost.mockResolvedValue({})

    expect(await store.dispatch('subscribeToTask', 'task-1')).toBe(true)

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/user/tasks/task-1/subscribe',
      {}
    )
    expect(getTask('task-1').is_subscribed).toBe(true)
    expect(getTask('task-2').is_subscribed).toBeUndefined()
  })

  test('unsubscribeFromTask stops following the task', async () => {
    seedTasks(buildTask('task-1', { is_subscribed: true }))
    client.pdel.mockResolvedValue({})

    expect(await store.dispatch('unsubscribeFromTask', 'task-1')).toBe(false)

    expect(client.pdel).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/user/tasks/task-1/unsubscribe'
    )
    expect(getTask('task-1').is_subscribed).toBe(false)
  })

  test.each([
    ['subscribeToTasks', '/api/actions/user/tasks/subscribe', true],
    ['unsubscribeFromTasks', '/api/actions/user/tasks/unsubscribe', false]
  ])('%s sends the selection in one request', async (action, url, flag) => {
    client.ppost.mockResolvedValue({})

    await store.dispatch(action, ['task-1', 'task-2'])

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(url, {
      task_ids: ['task-1', 'task-2']
    })
    expect(getTask('task-1').is_subscribed).toBe(flag)
    expect(getTask('task-2').is_subscribed).toBe(flag)
  })

  test.each(['subscribeToTasks', 'unsubscribeFromTasks'])(
    '%s sends nothing for an empty selection',
    async action => {
      await store.dispatch(action, [])

      expect(client.ppost).not.toHaveBeenCalled()
    }
  )
})

describe('Loading comments', () => {
  test('loadTaskComments lists the pinned comment first, then the newest', async () => {
    answerGet({
      '/api/data/tasks/task-1/comments': [
        buildComment('comment-3', { created_at: NOV_3 }),
        buildComment('comment-2', { created_at: NOV_2 }),
        buildComment('comment-1', { created_at: NOV_1, pinned: true })
      ],
      '/api/data/playlists/entities/entity-1/preview-files': { Animation: [] }
    })

    await store.dispatch('loadTaskComments', {
      taskId: 'task-1',
      entityId: 'entity-1'
    })

    expect(ids(getComments())).toEqual([
      'comment-1',
      'comment-3',
      'comment-2'
    ])
    expect(store.getters.taskComments['task-1']).toHaveLength(3)
    expect(store.getters.getTaskEntityPreviews('entity-1')).toEqual({
      Animation: []
    })
  })

  test('loadTaskComments groups the files of each revision by position', async () => {
    answerGet({
      '/api/data/tasks/task-1/comments': [
        buildComment('comment-2', {
          previews: [
            buildPreview('preview-2b', 2, { position: 2 }),
            buildPreview('preview-2a', 2, { position: 1 })
          ]
        }),
        buildComment('comment-1'),
        buildComment('comment-0', { previews: [buildPreview('preview-1', 1)] })
      ]
    })

    await store.dispatch('loadTaskComments', {
      taskId: 'task-1',
      entityId: 'entity-1'
    })

    expect(ids(getRevisions())).toEqual(['preview-2b', 'preview-1'])
    expect(ids(getRevisions()[0].previews)).toEqual([
      'preview-2a',
      'preview-2b'
    ])
  })

  test('reads nothing for a task it never loaded', () => {
    expect(getComments('task-unknown')).toEqual([])
    expect(store.getters.getTaskPreviews('task-unknown')).toEqual([])
    expect(
      store.getters.getTaskComment('task-unknown', 'comment-1')
    ).toBeUndefined()
  })
})

describe('Posting a comment', () => {
  beforeEach(() => {
    seedTasks(buildTask('task-1'))
    people.cache.personMap.set('person-1', {
      id: 'person-1',
      first_name: 'Ada',
      last_name: 'Lee'
    })
  })

  test('commentTask stores the comment and moves the task', async () => {
    client.ppost.mockResolvedValue(
      buildComment('comment-1', { task_status_id: WFA })
    )

    const comment = await store.dispatch('commentTask', {
      taskId: 'task-1',
      taskStatusId: WFA,
      comment: 'Ready for review',
      checklist: [{ text: 'Check the lights', checked: false }],
      forClient: true
    })

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/task-1/comment',
      {
        task_status_id: WFA,
        comment: 'Ready for review',
        checklist: [{ text: 'Check the lights', checked: false }],
        for_client: true,
        is_draft: false
      }
    )
    expect(comment.id).toBe('comment-1')
    expect(getComments()[0]).toMatchObject({
      id: 'comment-1',
      person: { name: 'Ada Lee' },
      task_status: { short_name: 'wfa' }
    })
    expect(getTask('task-1').task_status_id).toBe(WFA)
  })

  test('commentTask keeps the status Zou embeds in the comment', async () => {
    const taskStatus = { id: WIP, short_name: 'embedded' }
    client.ppost.mockResolvedValue(
      buildComment('comment-1', { task_status: taskStatus })
    )

    await store.dispatch('commentTask', {
      taskId: 'task-1',
      taskStatusId: WIP,
      comment: 'On it'
    })

    expect(getComments()[0].task_status).toEqual(taskStatus)
  })

  // The comment event of the same comment can come back before the answer.
  test('commentTask replaces the comment an event brought', async () => {
    seedComments([buildComment('comment-1', { text: 'From the event' })])
    client.ppost.mockResolvedValue(buildComment('comment-1', { text: 'Saved' }))

    await store.dispatch('commentTask', {
      taskId: 'task-1',
      taskStatusId: WIP,
      comment: 'Saved'
    })

    expect(ids(getComments())).toEqual(['comment-1'])
    expect(getComments()[0].text).toBe('Saved')
  })

  test('commentTask keeps the last comment date of a comment without one', async () => {
    seedTasks(buildTask('task-1', { last_comment_date: NOV_1 }))
    client.ppost.mockResolvedValue(
      buildComment('comment-1', { created_at: undefined, task_status_id: WFA })
    )

    await store.dispatch('commentTask', {
      taskId: 'task-1',
      taskStatusId: WFA,
      comment: 'Ready'
    })

    expect(getTask('task-1')).toMatchObject({
      task_status_id: WFA,
      last_comment_date: NOV_1
    })
  })

  test('commentTask defaults to no checklist and a studio comment', async () => {
    client.ppost.mockResolvedValue(buildComment('comment-1'))

    await store.dispatch('commentTask', {
      taskId: 'task-1',
      taskStatusId: WIP,
      comment: 'On it'
    })

    expect(client.ppost.mock.calls[0][1]).toMatchObject({
      checklist: [],
      for_client: false
    })
  })

  test('commentTask sends a comment with attachments as a form', async () => {
    answerUpload(buildComment('comment-1'))

    await store.dispatch('commentTask', {
      taskId: 'task-1',
      taskStatusId: WIP,
      comment: 'See the files',
      checklist: [{ text: 'Check the lights', checked: true }],
      attachment: [buildForm('reference.png'), buildForm('notes.pdf')]
    })

    const [url, form] = client.ppostFile.mock.calls[0]
    expect(url).toBe('/api/actions/tasks/task-1/comment')
    expect(form.get('file-0').name).toBe('reference.png')
    expect(form.get('file-1').name).toBe('notes.pdf')
    expect(form.get('task_status_id')).toBe(WIP)
    expect(form.get('comment')).toBe('See the files')
    expect(JSON.parse(form.get('checklist'))).toEqual([
      { text: 'Check the lights', checked: true }
    ])
    expect(form.get('for_client')).toBe('false')
  })

  test('commentTask flags a form for the client', async () => {
    answerUpload(buildComment('comment-1'))

    await store.dispatch('commentTask', {
      taskId: 'task-1',
      taskStatusId: WIP,
      comment: 'See the file',
      attachment: [buildForm('reference.png')],
      forClient: true
    })

    const form = client.ppostFile.mock.calls[0][1]
    expect(form.get('for_client')).toBe('true')
    expect(form.get('checklist')).toBe('[]')
  })
})

describe('Editing a comment', () => {
  beforeEach(() => {
    seedComments([
      buildComment('comment-1', { text: 'First', task_status_id: WIP }),
      buildComment('comment-2', { text: 'Other' })
    ])
  })

  test('editTaskComment saves the fields and shows the saved comment', async () => {
    const edit = {
      id: 'comment-1',
      text: 'Reworded',
      task_status_id: WFA,
      checklist: [{ text: 'Check the lights', checked: true }],
      links: ['https://example.com/take']
    }
    client.pput.mockResolvedValue({ ...edit, object_id: 'task-1' })

    const saved = await store.dispatch('editTaskComment', {
      taskId: 'task-1',
      comment: edit
    })

    const { id, ...body } = edit
    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      `/api/data/comments/${id}`,
      body
    )
    expect(saved.text).toBe('Reworded')
    expect(getComment('comment-1')).toMatchObject({
      text: 'Reworded',
      task_status_id: WFA,
      task_status: { short_name: 'wfa' },
      checklist: [{ text: 'Check the lights', checked: true }],
      links: ['https://example.com/take']
    })
    expect(getComment('comment-2').text).toBe('Other')
  })

  // Zou checks any status it receives against the role of the editor.
  test('editTaskComment sends no status when it does not change', async () => {
    client.pput.mockResolvedValue({
      id: 'comment-1',
      text: 'Reworded',
      task_status_id: WIP
    })

    await store.dispatch('editTaskComment', {
      taskId: 'task-1',
      comment: { id: 'comment-1', text: 'Reworded', task_status_id: WIP }
    })

    const body = JSON.parse(JSON.stringify(client.pput.mock.calls[0][1]))
    expect(body).toEqual({ text: 'Reworded' })
  })

  test('editTaskComment takes the checklist off a comment that lost it', async () => {
    seedComments([
      buildComment('comment-1', { checklist: [{ text: 'Check the lights' }] })
    ])
    client.pput.mockResolvedValue({
      id: 'comment-1',
      text: 'No more list',
      task_status_id: WIP,
      checklist: null
    })

    await store.dispatch('editTaskComment', {
      taskId: 'task-1',
      comment: { id: 'comment-1', text: 'No more list' }
    })

    expect(getComment('comment-1').checklist).toEqual([])
  })
})

describe('Deleting a comment', () => {
  const remove = commentId =>
    store.dispatch('deleteTaskComment', { taskId: 'task-1', commentId })

  beforeEach(() => {
    client.pdel.mockResolvedValue({})
  })

  test('deleteTaskComment asks Zou, then drops the comment', async () => {
    seedTasks(buildTask('task-1', { task_status_id: WIP }))
    seedComments([
      buildComment('comment-2', { created_at: NOV_2 }),
      buildComment('comment-1', { created_at: NOV_1 })
    ])

    await remove('comment-1')

    expect(client.pdel).toHaveBeenCalledExactlyOnceWith(
      '/api/data/tasks/task-1/comments/comment-1'
    )
    expect(ids(getComments())).toEqual(['comment-2'])
  })

  test('deleteTaskComment leaves the store alone when Zou refuses', async () => {
    const error = Object.assign(new Error('refused'), { status: 403 })
    seedTasks(buildTask('task-1', { task_status_id: WFA }))
    seedComments([buildComment('comment-1', { task_status_id: WFA })])
    client.pdel.mockRejectedValue(error)

    await expect(remove('comment-1')).rejects.toBe(error)

    expect(ids(getComments())).toEqual(['comment-1'])
    expect(getTask('task-1').task_status_id).toBe(WFA)
  })

  test.each([
    [
      'the latest comment gives the status back to the one before it',
      [
        { id: 'comment-2', task_status_id: WFA, created_at: NOV_2 },
        { id: 'comment-1', task_status_id: WIP, created_at: NOV_1 }
      ],
      'comment-2',
      { task_status_id: WIP, task_status_priority: 2 }
    ],
    [
      'an older comment leaves the status',
      [
        { id: 'comment-2', task_status_id: WFA, created_at: NOV_2 },
        { id: 'comment-1', task_status_id: WIP, created_at: NOV_1 }
      ],
      'comment-1',
      { task_status_id: WFA }
    ],
    [
      'the only comment gives the task the default status',
      [{ id: 'comment-1', task_status_id: WFA, created_at: NOV_1 }],
      'comment-1',
      { task_status_id: TODO, task_status_priority: 1 }
    ],
    [
      'the latest comment under a pin skips the pin',
      [
        { id: 'comment-pin', task_status_id: DONE, pinned: true },
        { id: 'comment-2', task_status_id: WFA, created_at: NOV_2 },
        { id: 'comment-1', task_status_id: WIP, created_at: NOV_1 }
      ],
      'comment-2',
      { task_status_id: WIP }
    ],
    [
      'the last comment under a pin falls back on the pin',
      [
        { id: 'comment-pin', task_status_id: DONE, pinned: true },
        { id: 'comment-1', task_status_id: WFA, created_at: NOV_1 }
      ],
      'comment-1',
      { task_status_id: DONE }
    ]
  ])('%s', async (_, comments, commentId, expected) => {
    seedTasks(buildTask('task-1', { task_status_id: comments[0].task_status_id }))
    seedComments(comments.map(comment => buildComment(comment.id, comment)))

    await remove(commentId)

    expect(getTask('task-1')).toMatchObject(expected)
  })

  test('deleteTaskComment drops the revision of the comment', async () => {
    seedComments([
      buildComment('comment-2', { previews: [buildPreview('preview-2', 2)] }),
      buildComment('comment-1', { previews: [buildPreview('preview-1', 1)] })
    ])

    await remove('comment-2')

    expect(ids(getRevisions())).toEqual(['preview-1'])
  })

  test('deleteTaskComment keeps the revisions of a comment without preview', async () => {
    seedComments([
      buildComment('comment-2'),
      buildComment('comment-1', { previews: [buildPreview('preview-1', 1)] })
    ])

    await remove('comment-2')

    expect(ids(getRevisions())).toEqual(['preview-1'])
  })

  test('deleteTaskComment changes nothing for a comment gone meanwhile', async () => {
    seedTasks(buildTask('task-1', { task_status_id: WFA }))
    seedComments([buildComment('comment-1', { task_status_id: WFA })])

    await remove('comment-gone')

    expect(ids(getComments())).toEqual(['comment-1'])
    expect(getTask('task-1').task_status_id).toBe(WFA)
  })

  test('deleteTaskComment works on a task out of the map', async () => {
    seedComments([buildComment('comment-1')])

    await remove('comment-1')

    expect(getComments()).toEqual([])
  })
})

describe('Moving a comment', () => {
  const move = () =>
    store.dispatch('moveCommentToTask', {
      taskId: 'task-1',
      commentId: 'comment-2',
      targetTaskId: 'task-2'
    })

  const moved = fields => ({
    ...buildComment('comment-2', { object_id: 'task-2', created_at: NOV_2 }),
    ...fields
  })

  beforeEach(() => {
    people.cache.personMap.set('person-1', {
      id: 'person-1',
      first_name: 'Ada',
      last_name: 'Lee'
    })
    seedComments([buildComment('comment-2'), buildComment('comment-1')])
  })

  test('moveCommentToTask takes the comment from a task to the other', async () => {
    seedComments(
      [
        buildComment('comment-3', { object_id: 'task-2', created_at: NOV_3 }),
        buildComment('comment-0', { object_id: 'task-2', created_at: NOV_1 })
      ],
      'task-2'
    )
    client.ppost.mockResolvedValue(moved())

    const comment = await move()

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/task-1/comments/comment-2/move',
      { target_task_id: 'task-2' }
    )
    expect(comment.id).toBe('comment-2')
    expect(ids(getComments())).toEqual(['comment-1'])
    expect(ids(getComments('task-2'))).toEqual([
      'comment-3',
      'comment-2',
      'comment-0'
    ])
    expect(getComments('task-2')[1]).toMatchObject({
      person: { name: 'Ada Lee' },
      task_status: { short_name: 'wip' }
    })
  })

  test('moveCommentToTask does not double a comment an event brought', async () => {
    seedComments([moved()], 'task-2')
    client.ppost.mockResolvedValue(moved())

    await move()

    expect(ids(getComments('task-2'))).toEqual(['comment-2'])
  })

  // The first load of that task brings the comment with the others.
  test('moveCommentToTask leaves alone a task not loaded yet', async () => {
    client.ppost.mockResolvedValue(moved())

    await move()

    expect(store.getters.taskComments['task-2']).toBeUndefined()
  })

  test('moveCommentToTask works when the source task is not loaded', async () => {
    seedComments([], 'task-2')
    client.ppost.mockResolvedValue(moved({ id: 'comment-other' }))

    await store.dispatch('moveCommentToTask', {
      taskId: 'task-not-loaded',
      commentId: 'comment-other',
      targetTaskId: 'task-2'
    })

    expect(ids(getComments('task-2'))).toEqual(['comment-other'])
  })
})

describe('Comment reactions', () => {
  beforeEach(() => {
    seedComments([
      buildComment('comment-2', { created_at: NOV_2 }),
      buildComment('comment-1', { created_at: NOV_1 })
    ])
  })

  test('ackComment likes the comment before Zou answers', async () => {
    const comment = getComment('comment-1')
    let acknowledgedAtRequest
    client.ppost.mockImplementation(() => {
      acknowledgedAtRequest = [...comment.acknowledgements]
      return Promise.resolve({})
    })

    await store.dispatch('ackComment', comment)

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/data/tasks/task-1/comments/comment-1/ack',
      {}
    )
    expect(acknowledgedAtRequest).toEqual(['person-me'])
    expect(comment.acknowledgements).toEqual(['person-me'])
  })

  test('ackComment takes the like back on a second call', async () => {
    const comment = getComment('comment-1')
    comment.acknowledgements = ['person-2', 'person-me']
    client.ppost.mockResolvedValue({})

    await store.dispatch('ackComment', comment)

    expect(comment.acknowledgements).toEqual(['person-2'])
  })

  test('ackComment undoes the like when the save fails', async () => {
    const comment = getComment('comment-1')
    const error = new Error('refused')
    client.ppost.mockRejectedValue(error)

    await expect(store.dispatch('ackComment', comment)).rejects.toBe(error)

    expect(comment.acknowledgements).toEqual([])
  })

  test('pinComment sends the new pin and lifts the comment', async () => {
    client.pput.mockResolvedValue({})

    await store.dispatch('pinComment', getComment('comment-1'))

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/data/comments/comment-1',
      { pinned: true }
    )
    expect(ids(getComments())).toEqual(['comment-1', 'comment-2'])
  })
})

describe('Comment replies', () => {
  const PATH = '/api/data/tasks/task-1/comments/comment-1/reply'

  beforeEach(() => {
    people.cache.personMap.set('person-1', {
      id: 'person-1',
      first_name: 'Ada',
      last_name: 'Lee'
    })
    seedComments([buildComment('comment-1')])
  })

  test('replyToComment shows the reply under its author', async () => {
    client.ppost.mockResolvedValue({
      id: 'reply-1',
      person_id: 'person-1',
      text: 'Noted'
    })

    const reply = await store.dispatch('replyToComment', {
      comment: getComment('comment-1'),
      text: 'Noted'
    })

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(PATH, {
      text: 'Noted'
    })
    expect(reply.id).toBe('reply-1')
    expect(getComment('comment-1').replies).toMatchObject([
      { id: 'reply-1', text: 'Noted', person: { name: 'Ada Lee' } }
    ])
  })

  test('replyToComment sends its files as a form and lists them on the comment', async () => {
    const comment = getComment('comment-1')
    comment.attachment_files = [{ id: 'file-1' }]
    answerUpload({
      id: 'reply-1',
      person_id: 'person-1',
      attachment_files: [{ id: 'file-2', reply_id: 'reply-1' }]
    })

    await store.dispatch('replyToComment', {
      comment,
      text: 'See the file',
      attachments: [buildForm('reference.png')]
    })

    const [url, form] = client.ppostFile.mock.calls[0]
    expect(url).toBe(PATH)
    expect(form.get('text')).toBe('See the file')
    expect(form.get('file-0').name).toBe('reference.png')
    expect(ids(comment.attachment_files)).toEqual(['file-1', 'file-2'])
  })

  test('replyToComment starts the replies of a comment without any', async () => {
    const comment = getComment('comment-1')
    comment.replies = undefined
    comment.attachment_files = undefined
    client.ppost.mockResolvedValue({ id: 'reply-1', person_id: 'person-1' })

    await store.dispatch('replyToComment', { comment, text: 'First' })

    expect(ids(comment.replies)).toEqual(['reply-1'])
    expect(comment.attachment_files).toEqual([])
  })

  // The realtime event of a reply can come back before the POST answer.
  test('replyToComment does not double a reply an event brought', async () => {
    const comment = getComment('comment-1')
    comment.replies = [{ id: 'reply-1' }]
    comment.attachment_files = [{ id: 'file-2', reply_id: 'reply-1' }]
    client.ppost.mockResolvedValue({
      id: 'reply-1',
      person_id: 'person-1',
      attachment_files: [{ id: 'file-2', reply_id: 'reply-1' }]
    })

    await store.dispatch('replyToComment', { comment, text: 'Noted' })

    expect(ids(comment.replies)).toEqual(['reply-1'])
    expect(ids(comment.attachment_files)).toEqual(['file-2'])
  })

  test('deleteReply removes the reply it names', async () => {
    const comment = getComment('comment-1')
    comment.replies = [{ id: 'reply-1' }, { id: 'reply-2' }]
    client.pdel.mockResolvedValue({})

    const reply = await store.dispatch('deleteReply', {
      comment,
      reply: { id: 'reply-1' }
    })

    expect(client.pdel).toHaveBeenCalledExactlyOnceWith(`${PATH}/reply-1`)
    expect(reply.id).toBe('reply-1')
    expect(ids(comment.replies)).toEqual(['reply-2'])
  })

  test('deleteReply copes with a comment that lists no replies', async () => {
    const comment = getComment('comment-1')
    comment.replies = undefined
    client.pdel.mockResolvedValue({})

    await store.dispatch('deleteReply', { comment, reply: { id: 'reply-1' } })

    expect(comment.replies).toEqual([])
  })

  test('refreshComment brings the replies of the comment Zou holds', async () => {
    const remote = buildComment('comment-1', {
      replies: [{ id: 'reply-1', person_id: 'person-1' }]
    })
    client.pget.mockResolvedValue(remote)

    expect(
      await store.dispatch('refreshComment', { commentId: 'comment-1' })
    ).toBe(remote)

    expect(client.pget).toHaveBeenCalledExactlyOnceWith(
      '/api/data/comments/comment-1?relations=true'
    )
    expect(getComment('comment-1').replies).toMatchObject([
      { id: 'reply-1', person: { name: 'Ada Lee' } }
    ])
  })

  test('refreshComment stores nothing for a task not loaded', async () => {
    const remote = buildComment('comment-9', { object_id: 'task-2' })
    client.pget.mockResolvedValue(remote)

    expect(
      await store.dispatch('refreshComment', { commentId: 'comment-9' })
    ).toBe(remote)

    expect(store.getters.taskComments['task-2']).toBeUndefined()
  })
})

describe('Comments for clients', () => {
  test('toggleCommentForClient saves the opposite flag', async () => {
    seedComments([buildComment('comment-1', { for_client: true })])
    const updated = buildComment('comment-1', { for_client: false })
    client.pput.mockResolvedValue(updated)

    expect(
      await store.dispatch('toggleCommentForClient', getComment('comment-1'))
    ).toBe(updated)

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/data/comments/comment-1',
      { for_client: false }
    )
    expect(getComment('comment-1').for_client).toBe(false)
  })

  describe('BLANK_COMMENT_CONTENT', () => {
    test('empties a comment the client lost, and keeps its row', () => {
      seedComments([
        buildComment('comment-1', {
          text: 'For the client',
          attachment_files: [{ id: 'file-1' }],
          checklist: [{ text: 'Check' }],
          replies: [{ id: 'reply-1' }],
          for_client: true
        })
      ])

      store.commit('BLANK_COMMENT_CONTENT', {
        taskId: 'task-1',
        commentId: 'comment-1'
      })

      expect(getComment('comment-1')).toMatchObject({
        text: '',
        attachment_files: [],
        checklist: [],
        replies: [],
        for_client: false
      })
    })

    test.each([
      ['a task not loaded', 'task-2', 'comment-1'],
      ['a comment it does not hold', 'task-1', 'comment-2']
    ])('skips %s', (_, taskId, commentId) => {
      seedComments([buildComment('comment-1', { text: 'Kept' })])

      store.commit('BLANK_COMMENT_CONTENT', { taskId, commentId })

      expect(getComment('comment-1').text).toBe('Kept')
    })
  })
})

describe('Comment attachments', () => {
  beforeEach(() => {
    seedComments([
      buildComment('comment-1', { attachment_files: [{ id: 'file-1' }] })
    ])
  })

  test('addAttachmentToComment posts the files and lists them after the others', async () => {
    const comment = getComment('comment-1')
    answerUpload([{ id: 'file-2' }, { id: 'file-3' }])

    const result = await store.dispatch('addAttachmentToComment', {
      comment,
      files: [buildForm('a.png'), buildForm('b.png')]
    })

    const [url, form] = client.ppostFile.mock.calls[0]
    expect(url).toBe(
      '/api/actions/tasks/task-1/comments/comment-1/add-attachment'
    )
    expect(form.get('file-0').name).toBe('a.png')
    expect(form.get('file-1').name).toBe('b.png')
    expect(result).toBe(comment)
    expect(ids(comment.attachment_files)).toEqual([
      'file-1',
      'file-2',
      'file-3'
    ])
  })

  test('addAttachmentToComment gives a list to a comment without one', async () => {
    const comment = getComment('comment-1')
    comment.attachment_files = undefined
    answerUpload([{ id: 'file-2' }])

    await store.dispatch('addAttachmentToComment', {
      comment,
      files: [buildForm('a.png')]
    })

    expect(ids(comment.attachment_files)).toEqual(['file-2'])
  })

  // The edit modal holds the comment it opened on: an event may have replaced
  // the stored one since.
  test('addAttachmentToComment reaches the stored comment from a stale copy', async () => {
    const stored = getComment('comment-1')
    stored.attachment_files = undefined
    const copy = buildComment('comment-1', { attachment_files: [] })
    answerUpload([{ id: 'file-2' }])

    await store.dispatch('addAttachmentToComment', {
      comment: copy,
      files: [buildForm('a.png')]
    })

    expect(ids(stored.attachment_files)).toEqual(['file-2'])
  })

  test('deleteAttachment reaches the stored comment from a stale copy', async () => {
    const copy = buildComment('comment-1')
    client.pdel.mockResolvedValue({})

    await store.dispatch('deleteAttachment', {
      comment: copy,
      attachment: { id: 'file-1' }
    })

    expect(getComment('comment-1').attachment_files).toEqual([])
  })

  test('addAttachmentToComment sends nothing without files', async () => {
    const comment = getComment('comment-1')

    expect(
      await store.dispatch('addAttachmentToComment', { comment, files: [] })
    ).toBe(comment)

    expect(client.ppost).not.toHaveBeenCalled()
  })

  test('deleteAttachment removes the file it names', async () => {
    const comment = getComment('comment-1')
    comment.attachment_files = [{ id: 'file-1' }, { id: 'file-2' }]
    client.pdel.mockResolvedValue({})

    const result = await store.dispatch('deleteAttachment', {
      comment,
      attachment: { id: 'file-1' }
    })

    expect(client.pdel).toHaveBeenCalledExactlyOnceWith(
      '/api/data/tasks/task-1/comments/comment-1/attachments/file-1'
    )
    expect(result).toBe(comment)
    expect(ids(comment.attachment_files)).toEqual(['file-2'])
  })
})

describe('Publishing a revision', () => {
  const COMMENT_PATH = '/api/actions/tasks/task-1/comments/comment-new'

  const uploadWith =
    (request, revision = 3) =>
    path => ({
      request,
      promise: Promise.resolve(buildPreview(path.split('/').pop(), revision))
    })

  const publish = (params = {}) =>
    store.dispatch('commentTaskWithPreview', {
      taskId: 'task-1',
      taskStatusId: WFA,
      comment: 'Take 3',
      forms: [buildForm('take.mov'), buildForm('notes.png')],
      revision: 3,
      links: ['https://example.com/take'],
      ...params
    })

  beforeEach(() => {
    seedTasks(buildTask('task-1', { task_status_id: WIP }))
    seedComments([
      buildComment('comment-old', { previews: [buildPreview('preview-old', 2)] })
    ])
    answerPost({
      '/api/actions/tasks/task-1/comment': buildComment('comment-new', {
        task_status_id: WFA,
        created_at: NOV_2
      }),
      [`${COMMENT_PATH}/add-preview`]: { id: 'preview-main' },
      [`${COMMENT_PATH}/preview-files/preview-main`]: { id: 'preview-extra' }
    })
    client.ppostFile.mockImplementation(uploadWith({ on: vi.fn() }))
  })

  test('commentTaskWithPreview posts the comment, then each file to its entry', async () => {
    await publish()

    expect(client.ppost.mock.calls).toEqual([
      [
        '/api/actions/tasks/task-1/comment',
        {
          task_status_id: WFA,
          comment: 'Take 3',
          checklist: [],
          links: ['https://example.com/take'],
          for_client: false,
          is_draft: false
        }
      ],
      [`${COMMENT_PATH}/add-preview`, { revision: 3 }],
      [`${COMMENT_PATH}/preview-files/preview-main`, {}]
    ])
    expect(
      client.ppostFile.mock.calls.map(([path, form]) => [
        path,
        form.get('file').name
      ])
    ).toEqual([
      ['/api/pictures/preview-files/preview-main', 'take.mov'],
      ['/api/pictures/preview-files/preview-extra', 'notes.png']
    ])
  })

  test('commentTaskWithPreview shows the new revision first, under its comment', async () => {
    const { newComment } = await publish()

    expect(ids(getRevisions())).toEqual(['preview-main', 'preview-old'])
    expect(ids(getRevisions()[0].previews)).toEqual([
      'preview-main',
      'preview-extra'
    ])
    expect(newComment.id).toBe('comment-new')
    expect(getComments()[0].id).toBe('comment-new')
    expect(ids(getComments()[0].previews)).toEqual(['preview-main'])
    expect(getTask('task-1').task_status_id).toBe(WFA)
  })

  test('commentTaskWithPreview shows the upload until it ends', async () => {
    const listeners = {}
    let endUpload
    client.ppostFile.mockImplementation(() => ({
      request: {
        on: (event, listener) => {
          listeners[event] = listener
        }
      },
      promise: new Promise(resolve => {
        endUpload = resolve
      })
    }))

    const publication = publish({ forms: [buildForm('take.mov')] })
    await settle()
    expect(store.getters.isSavingCommentPreview).toBe(true)

    listeners.progress({ percent: 40 })
    expect(store.getters.uploadProgress).toEqual({ 'take.mov': 40 })

    endUpload(buildPreview('preview-main', 3))
    await publication
    expect(store.getters.isSavingCommentPreview).toBe(false)
    expect(store.getters.uploadProgress).toEqual({})
  })

  test('commentTaskWithPreview tells the progress of each file under its name', async () => {
    const seen = []
    client.ppostFile.mockImplementation(
      uploadWith({ on: (event, listener) => listener({ percent: 25 }) })
    )
    store.subscribe(({ type, payload }) => {
      if (type === 'SET_UPLOAD_PROGRESS') seen.push(payload)
    })

    await publish()

    expect(seen).toEqual([
      { previewId: 'preview-main', percent: 25, name: 'take.mov' },
      { previewId: 'preview-extra', percent: 25, name: 'notes.png' }
    ])
  })

  test('commentTaskWithPreview ends the save state when it fails', async () => {
    const error = Object.assign(new Error('refused'), { status: 403 })
    client.ppost.mockRejectedValue(error)

    await expect(publish()).rejects.toBe(error)

    expect(store.getters.isSavingCommentPreview).toBe(false)
    expect(ids(getComments())).toEqual(['comment-old'])
  })

  // The comment box empties its files, and their bars, once the panel shows
  // another task: back on the first one, only the comment tells the upload.
  describe('progress of its comment', () => {
    const EXTRA_PATH =
      '/api/actions/tasks/task-1/comments/comment-old/preview-files/preview-old'
    const FORMS = [buildForm('take.mov'), buildForm('notes.png')]

    let uploads

    const getProgress = () => store.getters.commentUploadProgress
    const sizedForm = (name, size) => {
      const form = new FormData()
      form.set('file', new File(['x'.repeat(size)], name))
      return form
    }
    const addFiles = () =>
      store.dispatch('addCommentExtraPreview', {
        taskId: 'task-1',
        commentId: 'comment-old',
        previewId: 'preview-old',
        forms: FORMS
      })

    beforeEach(() => {
      uploads = []
      client.ppostFile.mockImplementation(path => {
        const upload = {}
        upload.promise = new Promise((resolve, reject) => {
          upload.end = () => resolve(buildPreview(path.split('/').pop(), 3))
          upload.fail = reject
        })
        upload.request = {
          on: (event, listener) => {
            upload.send = listener
          }
        }
        uploads.push(upload)
        return upload
      })
    })

    describe.each([
      ['commentTaskWithPreview', 'comment-new', () => publish({ forms: FORMS })],
      ['addCommentExtraPreview', 'comment-old', addFiles]
    ])('%s', (_, commentId, send) => {
      beforeEach(() => {
        answerPost({
          '/api/actions/tasks/task-1/comment': buildComment('comment-new'),
          [`${COMMENT_PATH}/add-preview`]: { id: 'preview-main' },
          [`${COMMENT_PATH}/preview-files/preview-main`]: {
            id: 'preview-extra'
          },
          [EXTRA_PATH]: { id: 'preview-extra' }
        })
      })

      test('follows all its files, until the last one is up', async () => {
        const sending = send()
        await settle()
        expect(getProgress()).toEqual({ [commentId]: 0 })

        uploads[0].send({ direction: 'upload', percent: 40 })
        expect(getProgress()).toEqual({ [commentId]: 20 })

        uploads[0].send({ direction: 'upload', percent: 100 })
        uploads[0].end()
        await settle()
        expect(getProgress()).toEqual({ [commentId]: 50 })

        uploads[1].send({ direction: 'upload', percent: 33 })
        expect(getProgress()).toEqual({ [commentId]: 67 })

        uploads[1].end()
        await sending
        expect(getProgress()).toEqual({})
      })

      test('outlives the bars of the files', async () => {
        const sending = send()
        await settle()
        uploads[0].send({ direction: 'upload', percent: 40 })

        store.commit('CLEAR_UPLOAD_PROGRESS', ['take.mov', 'notes.png'])

        expect(store.getters.uploadProgress).toEqual({})
        expect(getProgress()).toEqual({ [commentId]: 20 })
        uploads[0].end()
        await settle()
        uploads[1].end()
        await sending
      })

      // The answer of Zou comes in with progress events of its own, and
      // superagent gives no percent when the browser gives no total.
      test.each([
        ['the answer of Zou comes in', { direction: 'download', percent: 40 }],
        ['an event comes without a percent', { direction: 'upload' }]
      ])('stays put while %s', async (_, event) => {
        const sending = send()
        await settle()
        uploads[0].send({ direction: 'upload', percent: 100 })

        uploads[0].send(event)

        expect(getProgress()).toEqual({ [commentId]: 50 })
        uploads[0].end()
        await settle()
        uploads[1].end()
        await sending
      })

      // Zou may have the file: the comment stays, with nothing on the way.
      test('ends with an upload the network cut', async () => {
        const error = new Error('Network down')
        const sending = expect(send()).rejects.toBe(error)
        await settle()
        uploads[0].send({ direction: 'upload', percent: 40 })

        uploads[0].fail(error)

        await sending
        expect(getProgress()).toEqual({})
      })
    })

    // A movie and its notes: the movie takes the bar.
    test('counts the bytes sent, not the files', async () => {
      answerPost({
        '/api/actions/tasks/task-1/comment': buildComment('comment-new'),
        [`${COMMENT_PATH}/add-preview`]: { id: 'preview-main' },
        [`${COMMENT_PATH}/preview-files/preview-main`]: { id: 'preview-extra' }
      })
      const publishing = publish({
        forms: [sizedForm('take.mov', 300), sizedForm('notes.png', 100)]
      })
      await settle()

      uploads[0].send({ direction: 'upload', percent: 50 })
      expect(getProgress()).toEqual({ 'comment-new': 38 })

      uploads[0].end()
      await settle()
      uploads[1].send({ direction: 'upload', percent: 50 })
      expect(getProgress()).toEqual({ 'comment-new': 88 })

      uploads[1].end()
      await publishing
    })

    // The notes are still to come after a whole movie.
    test('reaches 100 only once every byte is sent', async () => {
      answerPost({
        '/api/actions/tasks/task-1/comment': buildComment('comment-new'),
        [`${COMMENT_PATH}/add-preview`]: { id: 'preview-main' },
        [`${COMMENT_PATH}/preview-files/preview-main`]: { id: 'preview-extra' }
      })
      const publishing = publish({
        forms: [sizedForm('take.mov', 1000), sizedForm('notes.png', 1)]
      })
      await settle()

      uploads[0].send({ direction: 'upload', percent: 100 })
      expect(getProgress()).toEqual({ 'comment-new': 99 })

      uploads[0].end()
      await settle()
      uploads[1].send({ direction: 'upload', percent: 100 })
      expect(getProgress()).toEqual({ 'comment-new': 100 })

      uploads[1].end()
      await publishing
    })

    test('counts an empty file too', async () => {
      const publishing = publish({ forms: [sizedForm('empty.png', 0)] })
      await settle()

      uploads[0].send({ direction: 'upload', percent: 50 })

      expect(getProgress()).toEqual({ 'comment-new': 50 })
      uploads[0].end()
      await publishing
    })

    test('tells the comments apart', async () => {
      answerPost({
        '/api/actions/tasks/task-1/comment': buildComment('comment-new'),
        [`${COMMENT_PATH}/add-preview`]: { id: 'preview-main' },
        [EXTRA_PATH]: { id: 'preview-extra' }
      })
      const publishing = publish({ forms: [buildForm('take.mov')] })
      await settle()
      const adding = addFiles()
      await settle()

      uploads[0].send({ direction: 'upload', percent: 80 })
      uploads[1].send({ direction: 'upload', percent: 40 })
      expect(getProgress()).toEqual({ 'comment-new': 80, 'comment-old': 20 })

      uploads[0].end()
      await publishing
      expect(getProgress()).toEqual({ 'comment-old': 20 })

      uploads[1].end()
      await settle()
      uploads[2].end()
      await adding
    })

    test('starts with the comment, not before', async () => {
      const error = Object.assign(new Error('refused'), { status: 403 })
      client.ppost.mockRejectedValue(error)

      await expect(publish()).rejects.toBe(error)

      expect(getProgress()).toEqual({})
    })
  })

  // The menu of the comment shows while its files upload, once the user comes
  // back to the task, and a colleague sees it at once.
  describe('whose comment is deleted meanwhile', () => {
    const USER_DELETION = { taskId: 'task-1', commentId: 'comment-new' }

    let uploads

    const lastUpload = () => uploads.at(-1)
    const outcomeOf = publication =>
      publication.then(
        () => 'published',
        err => err
      )

    beforeEach(() => {
      uploads = []
      client.pdel.mockResolvedValue('')
      client.ppostFile.mockImplementation(path => {
        const upload = {}
        upload.promise = new Promise((resolve, reject) => {
          upload.end = () =>
            resolve(buildPreview(path.split('/').pop(), 3))
          upload.fail = reject
        })
        upload.request = {
          on: (event, listener) => listener({ percent: 25 }),
          // What superagent does.
          abort: vi.fn(() =>
            upload.fail(
              Object.assign(new Error('Aborted'), { code: 'ABORTED' })
            )
          )
        }
        uploads.push(upload)
        return upload
      })
    })

    test.each([
      [
        'the user',
        () => store.dispatch('deleteTaskComment', USER_DELETION),
        1
      ],
      [
        'a colleague',
        () =>
          store.dispatch('cancelPublication', { commentId: 'comment-new' }),
        0
      ]
    ])(
      'commentTaskWithPreview gives up the upload of a comment %s deletes',
      async (_, deleteComment, nbDeletions) => {
        const outcome = outcomeOf(publish())
        await settle()
        expect(store.getters.uploadProgress).toEqual({ 'take.mov': 25 })

        await deleteComment()

        expect(await outcome).toMatchObject({ isPublicationCancelled: true })
        expect(lastUpload().request.abort).toHaveBeenCalledOnce()
        expect(uploads).toHaveLength(1)
        expect(client.pdel).toHaveBeenCalledTimes(nbDeletions)
        expect(store.getters.isSavingCommentPreview).toBe(false)
        expect(store.getters.isPublishingComment('comment-new')).toBe(false)
        expect(store.getters.uploadProgress).toEqual({})
        expect(store.getters.commentUploadProgress).toEqual({})
        expect(ids(getComments())).toEqual(['comment-old'])
        expect(ids(getRevisions())).toEqual(['preview-old'])
      }
    )

    test('commentTaskWithPreview goes on when the comment of another publication is deleted', async () => {
      answerPost({
        '/api/actions/tasks/task-1/comment': buildComment('comment-new'),
        [`${COMMENT_PATH}/add-preview`]: { id: 'preview-main' },
        '/api/actions/tasks/task-2/comment': buildComment('comment-other', {
          object_id: 'task-2'
        }),
        '/api/actions/tasks/task-2/comments/comment-other/add-preview': {
          id: 'preview-other'
        }
      })
      const forms = [buildForm('take.mov')]
      const deleted = outcomeOf(publish({ forms }))
      await settle()
      const other = outcomeOf(publish({ forms, taskId: 'task-2' }))
      await settle()

      await store.dispatch('cancelPublication', { commentId: 'comment-new' })
      lastUpload().end()

      expect(await deleted).toMatchObject({ isPublicationCancelled: true })
      expect(await other).toBe('published')
      expect(uploads[0].request.abort).toHaveBeenCalledOnce()
      expect(lastUpload().request.abort).not.toHaveBeenCalled()
      expect(ids(getComments('task-2'))).toEqual(['comment-other'])
    })

    // The first file is up: its revision is in the store, its comment is not.
    test('commentTaskWithPreview frees the revision of a comment deleted between two files', async () => {
      const posts = client.ppost.getMockImplementation()
      let createExtraEntry
      client.ppost.mockImplementation(path =>
        path.endsWith('/preview-files/preview-main')
          ? new Promise(resolve => {
              createExtraEntry = () => resolve({ id: 'preview-extra' })
            })
          : posts(path)
      )
      const outcome = outcomeOf(publish())
      await settle()
      lastUpload().end()
      await settle()
      expect(store.getters.isTaskRevisionTaken('task-1', 3)).toBe(true)

      await store.dispatch('cancelPublication', { commentId: 'comment-new' })
      createExtraEntry()

      expect(await outcome).toMatchObject({ isPublicationCancelled: true })
      expect(uploads).toHaveLength(1)
      expect(client.pdel).not.toHaveBeenCalled()
      expect(store.getters.isTaskRevisionTaken('task-1', 3)).toBe(false)
    })

    // The panel reads the list once the deletion ends, and a comment posted
    // next joins the list of the store.
    test('commentTaskWithPreview leaves the panel the list it read after the deletion', async () => {
      const outcome = outcomeOf(publish())
      await settle()
      seedComments([
        buildComment('comment-new', {
          previews: [buildPreview('preview-main', 3, { status: 'processing' })]
        }),
        buildComment('comment-old', { previews: [buildPreview('preview-old', 2)] })
      ])

      await store.dispatch('deleteTaskComment', USER_DELETION)
      const listed = getComments()
      await outcome

      expect(ids(listed)).toEqual(['comment-old'])
      expect(getComments()).toBe(listed)
    })

    test('commentTaskWithPreview goes on when Zou refuses the deletion', async () => {
      const refusal = Object.assign(new Error('refused'), { status: 403 })
      client.pdel.mockRejectedValue(refusal)
      const outcome = outcomeOf(publish({ forms: [buildForm('take.mov')] }))
      await settle()

      await expect(
        store.dispatch('deleteTaskComment', USER_DELETION)
      ).rejects.toBe(refusal)
      lastUpload().end()

      expect(await outcome).toBe('published')
      expect(lastUpload().request.abort).not.toHaveBeenCalled()
    })

    // Zou announces the deletion before it answers it.
    test('commentTaskWithPreview still fails when Kitsu deletes the comment of a refused file', async () => {
      const refusal = Object.assign(new Error('too big'), { status: 413 })
      client.pdel.mockImplementation(async () => {
        await store.dispatch('cancelPublication', { commentId: 'comment-new' })
        return ''
      })
      const outcome = outcomeOf(publish())
      await settle()

      lastUpload().fail(refusal)

      expect(await outcome).toBe(refusal)
      expect(refusal.isPublicationCancelled).toBeUndefined()
      expect(client.pdel).toHaveBeenCalledOnce()
    })

    // Zou deletes the comment before it announces it, and the announce never
    // comes while the connection is down.
    describe('with an upload refused before Zou announced the deletion', () => {
      // As the API client does: the store reads its own copy of the module.
      const refuse = async (message, status) => {
        const { markRequestFailure } = await import('@/lib/errors')
        const err = Object.assign(new Error(message), { status })
        markRequestFailure(err)
        return err
      }

      test('commentTaskWithPreview gives up when the comment is gone', async () => {
        const uploadRefusal = await refuse('upload refused', 404)
        client.pdel.mockRejectedValue(await refuse('comment gone', 404))
        const outcome = outcomeOf(publish())
        await settle()
        // Listed by the event of its creation, with the revision of its file.
        seedComments([
          buildComment('comment-new', {
            previews: [buildPreview('preview-main', 3, { status: 'processing' })]
          }),
          buildComment('comment-old', { previews: [buildPreview('preview-old', 2)] })
        ])
        expect(ids(getRevisions())).toEqual(['preview-main', 'preview-old'])

        lastUpload().fail(uploadRefusal)

        expect(await outcome).toBe(uploadRefusal)
        expect(uploadRefusal.isPublicationCancelled).toBe(true)
        expect(client.pdel).toHaveBeenCalledOnce()
        expect(store.getters.uploadProgress).toEqual({})
        expect(ids(getComments())).toEqual(['comment-old'])
        expect(ids(getRevisions())).toEqual(['preview-old'])
      })

      test('commentTaskWithPreview still fails when the comment is still there', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const uploadRefusal = await refuse('upload refused', 404)
        const deletionRefusal = await refuse('refused', 403)
        client.pdel.mockRejectedValue(deletionRefusal)
        const outcome = outcomeOf(publish())
        await settle()

        lastUpload().fail(uploadRefusal)

        expect(await outcome).toBe(uploadRefusal)
        expect(uploadRefusal.isPublicationCancelled).toBeUndefined()
        expect(console.error).toHaveBeenCalledExactlyOnceWith(deletionRefusal)
      })

      test('commentTaskWithPreview still fails on another refusal of its file', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {})
        const uploadRefusal = await refuse('too big', 413)
        const deletionRefusal = await refuse('comment gone', 404)
        client.pdel.mockRejectedValue(deletionRefusal)
        const outcome = outcomeOf(publish())
        await settle()

        lastUpload().fail(uploadRefusal)

        expect(await outcome).toBe(uploadRefusal)
        expect(uploadRefusal.isPublicationCancelled).toBeUndefined()
        expect(console.error).toHaveBeenCalledExactlyOnceWith(deletionRefusal)
      })
    })
  })

  test('addCommentExtraPreview adds the files to the revision of the comment', async () => {
    answerPost({
      '/api/actions/tasks/task-1/comments/comment-old/preview-files/preview-old':
        { id: 'preview-extra' }
    })
    client.ppostFile.mockImplementation(uploadWith({ on: vi.fn() }, 2))

    const preview = await store.dispatch('addCommentExtraPreview', {
      taskId: 'task-1',
      commentId: 'comment-old',
      previewId: 'preview-old',
      forms: [buildForm('notes.png')]
    })

    expect(client.ppostFile.mock.calls[0][0]).toBe(
      '/api/pictures/preview-files/preview-extra'
    )
    expect(preview.id).toBe('preview-extra')
    expect(ids(getRevisions())).toEqual(['preview-old'])
    expect(ids(getRevisions()[0].previews)).toEqual([
      'preview-old',
      'preview-extra'
    ])
  })

  test('addCommentExtraPreview follows the upload of each file', async () => {
    answerPost({
      '/api/actions/tasks/task-1/comments/comment-old/preview-files/preview-old':
        { id: 'preview-extra' }
    })
    client.ppostFile.mockImplementation(
      uploadWith(
        {
          on: (event, listener) => {
            listener({ percent: 25 })
          }
        },
        2
      )
    )
    const seen = []
    store.subscribe(({ type }, { tasks }) => {
      if (type === 'SET_UPLOAD_PROGRESS') seen.push({ ...tasks.uploadProgress })
    })

    await store.dispatch('addCommentExtraPreview', {
      taskId: 'task-1',
      commentId: 'comment-old',
      previewId: 'preview-old',
      forms: [buildForm('notes.png')]
    })

    expect(seen).toEqual([{ 'notes.png': 25 }])
    expect(store.getters.uploadProgress).toEqual({})
  })

  // The preview-file:add-file event can reload the revision first.
  test('addCommentExtraPreview does not double a file an event brought', async () => {
    seedComments([
      buildComment('comment-old', {
        previews: [
          buildPreview('preview-old', 3),
          buildPreview('preview-extra', 3, { position: 2 })
        ]
      })
    ])
    answerPost({
      '/api/actions/tasks/task-1/comments/comment-old/preview-files/preview-old':
        { id: 'preview-extra' }
    })

    await store.dispatch('addCommentExtraPreview', {
      taskId: 'task-1',
      commentId: 'comment-old',
      previewId: 'preview-old',
      forms: [buildForm('notes.png')]
    })

    expect(ids(getRevisions()[0].previews)).toEqual([
      'preview-old',
      'preview-extra'
    ])
  })
})

describe('Previews of a task', () => {
  beforeEach(() => {
    seedComments([
      buildComment('comment-1', {
        previews: [
          buildPreview('preview-a', 2, { position: 1 }),
          buildPreview('preview-b', 2, { position: 2 }),
          buildPreview('preview-c', 2, { position: 3 })
        ]
      })
    ])
  })

  test('deleteTaskPreview removes the file from its revision', async () => {
    client.pdel.mockResolvedValue({})

    const previewId = await store.dispatch('deleteTaskPreview', {
      taskId: 'task-1',
      commentId: 'comment-1',
      previewId: 'preview-b'
    })

    expect(client.pdel).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/task-1/comments/comment-1/preview-files/preview-b'
    )
    expect(previewId).toBe('preview-b')
    expect(ids(getRevisions()[0].previews)).toEqual(['preview-a', 'preview-c'])
  })

  test('deleteTaskPreview skips the revisions without the file', async () => {
    seedComments([
      buildComment('comment-2', { previews: [buildPreview('preview-z', 3)] }),
      buildComment('comment-1', { previews: [buildPreview('preview-a', 2)] })
    ])
    client.pdel.mockResolvedValue({})

    await store.dispatch('deleteTaskPreview', {
      taskId: 'task-1',
      commentId: 'comment-2',
      previewId: 'preview-z'
    })

    expect(ids(getRevisions()[0].previews)).toEqual([])
    expect(ids(getRevisions()[1].previews)).toEqual(['preview-a'])
  })

  test.each([
    ['up, after the file it lands on', 2, 0, ['a', 'c', 'b'], 2],
    ['up to the top', 2, -1, ['c', 'a', 'b'], 1],
    ['down', 0, 2, ['b', 'c', 'a'], 3]
  ])(
    'updateRevisionPreviewPosition moves a file %s',
    async (_, previousIndex, newIndex, order, position) => {
      const previewId = getRevisions()[0].previews[previousIndex].id
      client.pput.mockResolvedValue({})

      await store.dispatch('updateRevisionPreviewPosition', {
        previousIndex,
        newIndex,
        revision: 2,
        taskId: 'task-1',
        previewId
      })

      const { previews } = getRevisions()[0]
      expect(ids(previews)).toEqual(order.map(name => `preview-${name}`))
      expect(previews.map(preview => preview.position)).toEqual([1, 2, 3])
      expect(client.pput).toHaveBeenCalledExactlyOnceWith(
        `/api/actions/preview-files/${previewId}/update-position`,
        { position }
      )
    }
  )

  test('UPDATE_PREVIEW_VALIDATION_STATUS reaches the comment and the player copy', () => {
    const previewFile = { id: 'preview-b', task_id: 'task-1' }

    store.commit('UPDATE_PREVIEW_VALIDATION_STATUS', {
      previewFile,
      status: 'validated'
    })

    const status = ({ validation_status }) => validation_status
    expect(getComment('comment-1').previews.map(status)).toEqual([
      undefined,
      'validated',
      undefined
    ])
    expect(getRevisions()[0].previews.map(status)).toEqual([
      undefined,
      'validated',
      undefined
    ])
  })

  test('UPDATE_PREVIEW_VALIDATION_STATUS skips a task not loaded', () => {
    store.commit('UPDATE_PREVIEW_VALIDATION_STATUS', {
      previewFile: { id: 'preview-b', task_id: 'task-2' },
      status: 'validated'
    })

    expect(getComment('comment-1').previews[1].validation_status).toBe(
      undefined
    )
  })

  test('UPDATE_PREVIEW_VALIDATION_STATUS copes with a comment without previews', () => {
    seedComments([buildComment('comment-1', { previews: undefined })])

    store.commit('UPDATE_PREVIEW_VALIDATION_STATUS', {
      previewFile: { id: 'preview-b', task_id: 'task-1' },
      status: 'validated'
    })

    expect(getRevisions()).toEqual([])
  })

  describe('annotations', () => {
    const drawing = { time: 1, drawing: { objects: [{ id: 'stroke-1' }] } }

    test('updatePreviewAnnotation sends each change under its name', async () => {
      const preview = getRevisions()[0]
      client.pput.mockResolvedValue({ annotations: [drawing] })

      const result = await store.dispatch('updatePreviewAnnotation', {
        taskId: 'task-1',
        preview,
        additions: ['added'],
        updates: ['updated'],
        deletions: ['deleted']
      })

      expect(client.pput).toHaveBeenCalledExactlyOnceWith(
        '/api/actions/preview-files/preview-a/update-annotations',
        { additions: ['added'], updates: ['updated'], deletions: ['deleted'] }
      )
      expect(result).toBe(preview)
      expect(preview.annotations).toEqual([drawing])
      expect(preview.previews[0].annotations).toEqual([drawing])
      expect(preview.previews[1].annotations).toBeUndefined()
    })

    test('refreshPreview brings the annotations of a sub file', async () => {
      const remote = buildPreview('preview-b', 2, { annotations: [drawing] })
      client.pget.mockResolvedValue(remote)

      expect(
        await store.dispatch('refreshPreview', {
          taskId: 'task-1',
          previewId: 'preview-b'
        })
      ).toBe(remote)

      expect(client.pget).toHaveBeenCalledExactlyOnceWith(
        '/api/data/preview-files/preview-b'
      )
      const [revision] = getRevisions()
      expect(revision.previews[1].annotations).toEqual([drawing])
      expect(revision.annotations).toBeUndefined()
    })

    test('refreshPreview leaves the drawings alone on an answer without any', async () => {
      const preview = getRevisions()[0]
      store.commit('UPDATE_PREVIEW_ANNOTATION', {
        taskId: 'task-1',
        preview,
        annotations: [drawing]
      })
      client.pget.mockResolvedValue(buildPreview('preview-a', 2))

      await store.dispatch('refreshPreview', {
        taskId: 'task-1',
        previewId: 'preview-a'
      })

      expect(preview.annotations).toEqual([drawing])
      expect(preview.previews[0].annotations).toEqual([drawing])
    })

    test('refreshPreview works on a task not loaded', async () => {
      const remote = buildPreview('preview-z', 1, { annotations: [drawing] })
      client.pget.mockResolvedValue(remote)

      await store.dispatch('refreshPreview', {
        taskId: 'task-2',
        previewId: 'preview-z'
      })

      expect(ids(getRevisions())).toEqual(['preview-a'])
    })

    test('ADD_ANNOTATION adds to the list of the player', () => {
      const annotations = [{ time: 1 }]

      store.commit('ADD_ANNOTATION', { annotations, annotation: { time: 2 } })

      expect(annotations).toHaveLength(2)
      expect(annotations).toContainEqual({ time: 2 })
    })

    test('UPDATE_ANNOTATION changes the given fields only', () => {
      const annotation = { time: 1, frame: 24 }

      store.commit('UPDATE_ANNOTATION', { annotation, data: { time: 0 } })

      expect(annotation).toEqual({ time: 0, frame: 24 })
    })
  })
})

describe('Main preview of an entity', () => {
  beforeEach(() => {
    seedTasks(
      buildTask('task-1', {
        entity: { id: 'entity-1' },
        entity_preview_file_id: 'preview-old'
      })
    )
  })

  test.each([
    ['a chosen frame', 12, { frame_number: 12 }],
    ['the first frame', 0, { frame_number: 0 }],
    ['no frame', undefined, {}]
  ])('setPreview sends %s', async (_, frame, body) => {
    client.pput.mockResolvedValue({})

    await store.dispatch('setPreview', {
      taskId: 'task-1',
      entityId: 'entity-1',
      previewId: 'preview-new',
      frame
    })

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/preview-files/preview-new/set-main-preview',
      body
    )
  })

  test('setPreview ends on the new preview of the entity', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    client.pput.mockResolvedValue({})

    await store.dispatch('setPreview', {
      taskId: 'task-1',
      entityId: 'entity-1',
      previewId: 'preview-new'
    })
    vi.runAllTimers()

    expect(getTask('task-1').entity_preview_file_id).toBe('preview-new')
    expect(getTask('task-1').entity.preview_file_id).toBe('preview-new')
  })

  test('setPreview keeps the same preview on a new frame', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] })
    client.pput.mockResolvedValue({ preview_file_status: 'processing' })

    await store.dispatch('setPreview', {
      taskId: 'task-1',
      entityId: 'entity-1',
      previewId: 'preview-old',
      frame: 3
    })
    vi.runAllTimers()

    expect(getTask('task-1').entity_preview_file_id).toBe('preview-old')
    expect(store.getters.previewFileStatusMap.get('preview-old')).toBe(
      'processing'
    )
  })

  test('setLastTaskPreview shows the preview Zou picked', async () => {
    client.pput.mockResolvedValue({
      id: 'entity-1',
      preview_file_id: 'preview-new'
    })

    await store.dispatch('setLastTaskPreview', 'task-1')

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/task-1/set-main-preview',
      {}
    )
    expect(getTask('task-1').entity_preview_file_id).toBe('preview-new')
  })

  test('setLastTaskPreview changes nothing for a task without preview', async () => {
    client.pput.mockResolvedValue(null)

    await store.dispatch('setLastTaskPreview', 'task-1')

    expect(getTask('task-1').entity_preview_file_id).toBe('preview-old')
  })

  test('setTasksMainPreview sends the tasks in one request', async () => {
    client.pput.mockResolvedValue([
      { id: 'entity-1', preview_file_id: 'preview-new' }
    ])

    await store.dispatch('setTasksMainPreview', ['task-1'])

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/set-main-preview',
      { task_ids: ['task-1'] }
    )
    expect(getTask('task-1').entity_preview_file_id).toBe('preview-new')
  })

  test('setTasksMainPreview skips a task Zou found no preview for', async () => {
    seedTasks(
      buildTask('task-2', {
        entity: { id: 'entity-2' },
        entity_id: 'entity-2',
        entity_preview_file_id: 'preview-kept'
      })
    )
    client.pput.mockResolvedValue([
      { id: 'entity-1', preview_file_id: 'preview-new' }
    ])

    await store.dispatch('setTasksMainPreview', ['task-1', 'task-2'])

    expect(getTask('task-2').entity_preview_file_id).toBe('preview-kept')
  })

  test('setTasksMainPreview sends nothing for an empty selection', async () => {
    await store.dispatch('setTasksMainPreview', [])

    expect(client.pput).not.toHaveBeenCalled()
  })
})

describe('Status of the selection', () => {
  beforeEach(() => {
    seedTasks(
      buildTask('task-1', { task_status_id: TODO }),
      buildTask('task-2', { task_status_id: WIP })
    )
    selectTasks('task-1', 'task-2', 'task-deleted')
  })

  test('changeSelectedTaskStatus comments the tasks the status moves', async () => {
    client.ppost.mockResolvedValue([
      buildComment('comment-1', { object_id: 'task-1' })
    ])

    const comments = await store.dispatch('changeSelectedTaskStatus', {
      taskStatusId: WIP
    })

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/projects/production-1/tasks/comment-many',
      [
        {
          object_id: 'task-1',
          task_status_id: WIP,
          comment: '',
          checklist: []
        }
      ]
    )
    expect(ids(comments)).toEqual(['comment-1'])
    expect(ids(getComments('task-1'))).toEqual(['comment-1'])
    expect(getTask('task-1').task_status_id).toBe(WIP)
  })

  test('changeSelectedTaskStatus sends a written comment to every task', async () => {
    client.ppost.mockResolvedValue([])

    await store.dispatch('changeSelectedTaskStatus', {
      taskStatusId: WIP,
      comment: 'New brief'
    })

    expect(
      client.ppost.mock.calls[0][1].map(({ object_id, comment }) => [
        object_id,
        comment
      ])
    ).toEqual([
      ['task-1', 'New brief'],
      ['task-2', 'New brief']
    ])
  })

  test('changeSelectedTaskStatus takes an empty text for no comment', async () => {
    client.ppost.mockResolvedValue([])

    await store.dispatch('changeSelectedTaskStatus', {
      taskStatusId: WIP,
      comment: ''
    })

    expect(client.ppost.mock.calls[0][1]).toHaveLength(1)
  })

  test('copyLastClientComments counts the tasks without a client comment', async () => {
    client.ppost.mockResolvedValue([
      buildComment('comment-1', { object_id: 'task-1' })
    ])

    const counts = await store.dispatch('copyLastClientComments', {
      prefix: 'Client:'
    })

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/projects/production-1/tasks/copy-client-comments',
      { task_ids: ['task-1', 'task-2'], prefix: 'Client:' }
    )
    expect(counts).toEqual({ nbCopied: 1, nbSkipped: 1 })
    expect(ids(getComments('task-1'))).toEqual(['comment-1'])
  })

  test('changeSelectedPriorities saves the tasks the priority changes', async () => {
    taskTypes.cache.taskTypeMap.set('task-type-1', { id: 'task-type-1' })
    seedTasks(
      buildTask('task-1', { priority: 1 }),
      buildTask('task-2', { priority: 3 })
    )
    client.pput.mockResolvedValue([
      buildTask('task-1', { priority: 3, task_status_id: WFA })
    ])

    await store.dispatch('changeSelectedPriorities', { priority: 3 })

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/set-priority',
      { task_ids: ['task-1'], priority: 3 }
    )
    expect(getTask('task-1')).toMatchObject({
      priority: 3,
      task_status_id: WFA,
      task_status_short_name: 'wfa'
    })
  })

  test('changeSelectedPriorities skips a task deleted during the save', async () => {
    seedTasks(buildTask('task-1', { priority: 1 }))
    client.pput.mockImplementation(() => {
      store.commit('DELETE_TASK_END', getTask('task-1'))
      return Promise.resolve([buildTask('task-1', { priority: 3 })])
    })

    await store.dispatch('changeSelectedPriorities', { priority: 3 })

    expect(getTask('task-1')).toBeUndefined()
  })

  test('changeSelectedPriorities sends nothing when no task changes', async () => {
    seedTasks(
      buildTask('task-1', { priority: 3 }),
      buildTask('task-2', { priority: 3 })
    )

    await store.dispatch('changeSelectedPriorities', { priority: 3 })

    expect(client.pput).not.toHaveBeenCalled()
  })
})

describe('Assignations', () => {
  beforeEach(() => {
    seedTasks(
      buildTask('task-1', { assignees: ['person-2'] }),
      buildTask('task-2', { assignees: ['person-1'] })
    )
    selectTasks('task-1', 'task-2')
  })

  test('assignSelectedTasks adds the person next to the others', async () => {
    client.pput.mockResolvedValue([{ id: 'task-1' }, { id: 'task-2' }])

    await store.dispatch('assignSelectedTasks', { personId: 'person-1' })

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/persons/person-1/assign',
      { task_ids: ['task-1', 'task-2'] }
    )
    expect(getTask('task-1').assignees).toEqual(['person-2', 'person-1'])
    expect(getTask('task-2').assignees).toEqual(['person-1'])
  })

  test('assignSelectedTasks takes given tasks over the selection', async () => {
    client.pput.mockResolvedValue([{ id: 'task-2' }])

    await store.dispatch('assignSelectedTasks', {
      personId: 'person-3',
      taskIds: ['task-2']
    })

    expect(client.pput.mock.calls[0][1]).toEqual({ task_ids: ['task-2'] })
    expect(getTask('task-1').assignees).toEqual(['person-2'])
    expect(getTask('task-2').assignees).toEqual(['person-1', 'person-3'])
  })

  // Zou drops the tasks the user cannot assign and answers the others.
  test('assignSelectedTasks names the tasks Zou left out', async () => {
    client.pput.mockResolvedValue([{ id: 'task-1' }])

    const failure = await store
      .dispatch('assignSelectedTasks', { personId: 'person-3' })
      .catch(error => error)

    expect(failure).toBeInstanceOf(Error)
    expect(failure.failedTaskIds).toEqual(['task-2'])
    expect(failure.successfulTaskIds).toEqual(['task-1'])
    expect(getTask('task-1').assignees).toEqual(['person-2', 'person-3'])
    expect(getTask('task-2').assignees).toEqual(['person-1'])
  })

  test('assignSelectedTasks skips a task deleted during the save', async () => {
    store.commit('DELETE_TASK_END', getTask('task-1'))
    client.pput.mockResolvedValue([{ id: 'task-1' }, { id: 'task-2' }])

    await store.dispatch('assignSelectedTasks', {
      personId: 'person-3',
      taskIds: ['task-1', 'task-2']
    })

    expect(getTask('task-1')).toBeUndefined()
    expect(getTask('task-2').assignees).toEqual(['person-1', 'person-3'])
  })

  test('unassignSelectedTasks clears every assignee of the selection', async () => {
    client.pput.mockResolvedValue(['task-1', 'task-2'])

    await store.dispatch('unassignSelectedTasks')

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/clear-assignation',
      { task_ids: ['task-1', 'task-2'] }
    )
    expect(getTask('task-1').assignees).toEqual([])
    expect(getTask('task-2').assignees).toEqual([])
  })

  test('unassignSelectedTasks takes given tasks over the selection', async () => {
    client.pput.mockResolvedValue(['task-1'])

    await store.dispatch('unassignSelectedTasks', {
      taskIds: ['task-1', 'task-deleted']
    })

    expect(getTask('task-1').assignees).toEqual([])
    expect(getTask('task-2').assignees).toEqual(['person-1'])
  })

  // Zou skips the tasks the user may not clear and answers the others.
  test('unassignSelectedTasks keeps the assignees of the tasks Zou left out', async () => {
    client.pput.mockResolvedValue(['task-1'])

    await store.dispatch('unassignSelectedTasks')

    expect(getTask('task-1').assignees).toEqual([])
    expect(getTask('task-2').assignees).toEqual(['person-1'])
  })

  test('unassignPersonFromTask clears that person only', async () => {
    const task = getTask('task-1')
    task.assignees = ['person-1', 'person-2']
    client.pput.mockResolvedValue(['task-1'])

    await store.dispatch('unassignPersonFromTask', {
      task,
      person: { id: 'person-1' }
    })

    expect(client.pput).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/tasks/clear-assignation',
      { task_ids: ['task-1'], person_id: 'person-1' }
    )
    expect(task.assignees).toEqual(['person-2'])
  })

  test('UNASSIGN_TASK does nothing without a task', () => {
    store.commit('UNASSIGN_TASK', { person: { id: 'person-2' } })

    expect(getTask('task-1').assignees).toEqual(['person-2'])
  })
})

describe('Task selection', () => {
  const cell = (entityId, taskTypeId) => ({
    entity: { id: entityId },
    column: { id: taskTypeId }
  })
  const selectedIds = () => [...store.getters.selectedTasks.keys()]
  const selectedCells = () => [...store.state.tasks.selectedValidations.keys()]

  test.each([
    ['a task', { id: 'task-1' }],
    ['a cell and its task', { ...cell('e1', 't1'), task: { id: 'task-1' } }]
  ])('addSelectedTask selects %s', async (_, selection) => {
    await store.dispatch('addSelectedTask', selection)

    expect(selectedIds()).toEqual(['task-1'])
    expect(store.getters.nbSelectedTasks).toBe(1)
    expect(store.getters.nbSelectedValidations).toBe(0)
  })

  test('addSelectedTask selects an empty cell', async () => {
    await store.dispatch('addSelectedTask', cell('entity-1', 'task-type-1'))

    expect(selectedCells()).toEqual(['entity-1-task-type-1'])
    expect(store.getters.nbSelectedValidations).toBe(1)
    expect(store.getters.nbSelectedTasks).toBe(0)
  })

  test('addSelectedTasks adds to what is selected', async () => {
    await store.dispatch('addSelectedTask', { id: 'task-1' })
    await store.dispatch('addSelectedTask', cell('e1', 't1'))

    await store.dispatch('addSelectedTasks', [
      { ...cell('e2', 't1'), task: { id: 'task-2' } },
      cell('e3', 't1')
    ])

    expect(selectedIds()).toEqual(['task-1', 'task-2'])
    expect(selectedCells()).toEqual(['e1-t1', 'e3-t1'])
    expect(store.getters.nbSelectedTasks).toBe(2)
    expect(store.getters.nbSelectedValidations).toBe(2)
  })

  test('addSelectedTasks keeps the cells when it brings tasks only', async () => {
    await store.dispatch('addSelectedTask', cell('e1', 't1'))
    const cells = store.state.tasks.selectedValidations

    await store.dispatch('addSelectedTasks', [
      { ...cell('e2', 't1'), task: { id: 'task-2' } }
    ])

    expect(store.state.tasks.selectedValidations).toBe(cells)
    expect(selectedCells()).toEqual(['e1-t1'])
  })

  test('removeSelectedTask takes out the task or the cell it names', async () => {
    await store.dispatch('addSelectedTasks', [
      { ...cell('e1', 't1'), task: { id: 'task-1' } },
      { ...cell('e2', 't1'), task: { id: 'task-2' } },
      cell('e3', 't1'),
      cell('e4', 't1')
    ])

    await store.dispatch('removeSelectedTask', { task: { id: 'task-1' } })
    await store.dispatch('removeSelectedTask', cell('e3', 't1'))

    expect(selectedIds()).toEqual(['task-2'])
    expect(selectedCells()).toEqual(['e4-t1'])
    expect(store.getters.nbSelectedTasks).toBe(1)
    expect(store.getters.nbSelectedValidations).toBe(1)
  })

  test('clearSelectedTasks empties the tasks and the cells', async () => {
    await store.dispatch('addSelectedTasks', [
      { ...cell('e1', 't1'), task: { id: 'task-1' } },
      cell('e2', 't1')
    ])

    await store.dispatch('clearSelectedTasks')

    expect(selectedIds()).toEqual([])
    expect(selectedCells()).toEqual([])
    expect(store.getters.nbSelectedTasks).toBe(0)
    expect(store.getters.nbSelectedValidations).toBe(0)
  })

  test('clearSelectedTasks has nothing to do on an empty selection', async () => {
    const selection = store.getters.selectedTasks

    await store.dispatch('clearSelectedTasks')

    expect(store.getters.selectedTasks).toBe(selection)
  })

  describe('createSelectedTasks', () => {
    const create = () =>
      store.dispatch('createSelectedTasks', {
        type: 'shots',
        projectId: 'production-1'
      })

    const answerCreatedTasks = (path, entityIds) => {
      const taskTypeId = path.split('/')[6]
      return Promise.resolve(
        entityIds.map(entityId =>
          buildTask(`${entityId}-${taskTypeId}`, {
            entity_id: entityId,
            task_type_id: taskTypeId
          })
        )
      )
    }

    beforeEach(async () => {
      await store.dispatch('addSelectedTasks', [
        cell('e1', 't1'),
        cell('e2', 't1'),
        cell('e1', 't2')
      ])
      client.ppost.mockImplementation(answerCreatedTasks)
    })

    test('creates the cells of each task type in one request', async () => {
      await create()

      expect(client.ppost.mock.calls).toEqual([
        [
          '/api/actions/projects/production-1/task-types/t1/shots/create-tasks',
          ['e1', 'e2']
        ],
        [
          '/api/actions/projects/production-1/task-types/t2/shots/create-tasks',
          ['e1']
        ]
      ])
    })

    test('turns the cells into selected tasks', async () => {
      await create()

      expect(selectedCells()).toEqual([])
      expect(selectedIds()).toEqual(['e1-t1', 'e2-t1', 'e1-t2'])
      expect(getTask('e1-t2')).toMatchObject({ task_type_id: 't2' })
      expect(store.getters.nbSelectedTasks).toBe(3)
      expect(store.getters.nbSelectedValidations).toBe(0)
    })
  })

  describe('deleteSelectedTasks', () => {
    test('deletes the tasks of each production in one request', async () => {
      seedTasks(
        buildTask('task-1'),
        buildTask('task-2', { project_id: 'production-2' }),
        buildTask('task-3')
      )
      selectTasks('task-1', 'task-2', 'task-3', 'task-unknown')
      client.ppost.mockResolvedValue({})

      await store.dispatch('deleteSelectedTasks')

      expect(client.ppost.mock.calls).toEqual([
        [
          '/api/actions/projects/production-1/delete-tasks',
          ['task-1', 'task-3']
        ],
        ['/api/actions/projects/production-2/delete-tasks', ['task-2']]
      ])
      expect(getTask('task-1')).toBeUndefined()
      expect(getTask('task-2')).toBeUndefined()
      expect(selectedIds()).toEqual(['task-unknown'])
      expect(store.getters.nbSelectedValidations).toBe(1)
    })

    test('keeps the tasks of a production Zou refuses', async () => {
      seedTasks(buildTask('task-1'))
      selectTasks('task-1')
      const error = new Error('refused')
      client.ppost.mockRejectedValue(error)

      await expect(store.dispatch('deleteSelectedTasks')).rejects.toBe(error)

      expect(getTask('task-1').id).toBe('task-1')
      expect(selectedIds()).toEqual(['task-1'])
    })
  })
})

describe('Creating tasks', () => {
  test('createTasks stores the tasks Zou created', async () => {
    client.ppost.mockResolvedValue([buildTask('task-1')])

    const tasks = await store.dispatch('createTasks', {
      type: 'shots',
      task_type_id: 'task-type-1',
      project_id: 'production-1',
      entityIds: ['entity-1']
    })

    expect(ids(tasks)).toEqual(['task-1'])
    expect(getTask('task-1').entity_id).toBe('entity-1')
  })

  test('createTasks passes a refusal on and stores no task', async () => {
    const error = new Error('refused')
    client.ppost.mockRejectedValue(error)

    await expect(
      store.dispatch('createTasks', {
        type: 'shots',
        task_type_id: 'task-type-1',
        project_id: 'production-1',
        entityIds: ['entity-1']
      })
    ).rejects.toBe(error)

    expect(store.getters.taskMap.size).toBe(0)
  })

  test('createTask creates the task of a concept', async () => {
    client.ppost.mockResolvedValue([buildTask('task-1')])

    const task = await store.dispatch('createTask', {
      entityId: 'concept-1',
      projectId: 'production-1',
      taskTypeId: 'task-type-1',
      type: 'concepts'
    })

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/actions/projects/production-1/task-types/task-type-1/concepts/create-tasks?id=concept-1',
      {}
    )
    expect(task.id).toBe('task-1')
    expect(getTask('task-1').id).toBe('task-1')
  })

  test('createEntityTasks creates the given task types of an entity', async () => {
    client.ppost.mockResolvedValue([buildTask('task-1'), buildTask('task-2')])

    const tasks = await store.dispatch('createEntityTasks', {
      entityId: 'entity-1',
      taskTypeIds: ['task-type-1', 'task-type-2']
    })

    expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
      '/api/data/entities/entity-1/tasks',
      { task_type_ids: ['task-type-1', 'task-type-2'] }
    )
    expect(ids(tasks)).toEqual(['task-1', 'task-2'])
    expect(getTask('task-2').id).toBe('task-2')
  })
})

describe('Tasks of a person', () => {
  const buildPersonTask = (id, fields) => ({
    ...buildTask(id),
    entity_type_name: 'Shot',
    entity_name: 'SH01',
    sequence_name: 'SQ01',
    episode_name: 'E01',
    ...fields
  })

  describe.each(['LOAD_PERSON_TASKS_END', 'REGISTER_USER_TASKS'])(
    '%s',
    mutation => {
      test('registers the tasks with the author of their last comment', () => {
        const author = { id: 'person-1', name: 'Ada' }
        people.cache.personMap.set('person-1', author)

        store.commit(mutation, {
          tasks: [
            buildPersonTask('task-1', {
              last_comment: { person_id: 'person-1' }
            })
          ]
        })

        expect(getTask('task-1').last_comment.person).toEqual(author)
        expect(getTask('task-1').full_entity_name).toBe('E01 / SQ01 / SH01')
      })

      test('leaves a task without last comment as it is', () => {
        store.commit(mutation, {
          tasks: [
            buildPersonTask('task-1', { last_comment: {} }),
            buildPersonTask('task-2')
          ]
        })

        expect(getTask('task-1').last_comment).toEqual({})
        expect(getTask('task-2').last_comment).toBeUndefined()
      })
    }
  )
})

describe('Thin task members', () => {
  test.each(['CLEAR_ASSETS', 'CLEAR_SHOTS'])(
    '%s forgets the tasks of the former list',
    mutation => {
      seedTasks(buildTask('task-1'))

      store.commit(mutation)

      expect(store.getters.taskMap.size).toBe(0)
    }
  )

  test.each([
    [{ taskStatusId: WFA }, { task_status_id: WFA, nb_assets_ready: 2 }],
    [{ nbAssetsReady: 3 }, { nb_assets_ready: 3, task_status_id: TODO }],
    // The ready assets went back to zero.
    [{ nbAssetsReady: 0 }, { nb_assets_ready: 0, task_status_id: TODO }]
  ])('UPDATE_TASK changes %j only', (change, expected) => {
    const task = buildTask('task-1', { nb_assets_ready: 2, updated_at: NOV_1 })

    store.commit('UPDATE_TASK', { task, ...change })

    expect(task).toMatchObject(expected)
  })

  test('SET_TASK_EXTRA_DATA keeps the metadata of the task apart', () => {
    const task = buildTask('task-1', { data: { own: true } })

    store.commit('SET_TASK_EXTRA_DATA', { task, data: { linked: true } })

    expect(task.entity_data).toEqual({ linked: true })
    expect(task.data).toEqual({ own: true })
  })

  test('the display flags start as the lists expect them', () => {
    expect(store.getters.isBigThumbnails).toBe(false)
    expect(store.getters.isShowAssignations).toBe(true)
    expect(store.state.tasks.isShowInfos).toBe(true)
    expect(store.getters.isSavingCommentPreview).toBe(false)
    expect(store.getters.uploadProgress).toEqual({})
  })

  test('showAssignations turns the assignees back on', async () => {
    store.commit('SET_IS_SHOW_ASSIGNATIONS', false)

    await store.dispatch('showAssignations')

    expect(store.getters.isShowAssignations).toBe(true)
  })

  test('showInfos turns the infos back on', async () => {
    store.commit('SET_IS_SHOW_INFOS', false)

    await store.dispatch('showInfos')

    expect(store.state.tasks.isShowInfos).toBe(true)
  })

  test('showInfosBreakdown and hideInfosBreakdown drive the breakdown flag', async () => {
    const { default: breakdown } = await import('@/store/modules/breakdown')
    store.registerModule('breakdown', breakdown)

    await store.dispatch('showInfosBreakdown')
    expect(store.getters.isShowInfosBreakdown).toBe(true)

    await store.dispatch('hideInfosBreakdown')
    expect(store.getters.isShowInfosBreakdown).toBe(false)
  })
})
