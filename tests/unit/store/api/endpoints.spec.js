// @vitest-environment node

import moment from 'moment'
import { vi } from 'vitest'

vi.mock('@/store/api/client', () => ({
  default: {
    pdel: vi.fn(),
    pget: vi.fn(),
    pgetNdjson: vi.fn(),
    ppost: vi.fn(),
    ppostFile: vi.fn(),
    pput: vi.fn()
  }
}))

import assetsApi from '@/store/api/assets'
import breakdownApi from '@/store/api/breakdown'
import client from '@/store/api/client'
import closuresApi from '@/store/api/closures'
import editsApi from '@/store/api/edits'
import entitiesApi from '@/store/api/entities'
import newsApi from '@/store/api/news'
import peopleApi from '@/store/api/people'
import playlistsApi from '@/store/api/playlists'
import previewsApi from '@/store/api/previews'
import projectTemplatesApi from '@/store/api/projecttemplates'
import scheduleApi from '@/store/api/schedule'
import shotsApi from '@/store/api/shots'
import statusAutomationsApi from '@/store/api/statusautomation'
import tasksApi from '@/store/api/tasks'
import taskTypesApi from '@/store/api/tasktypes'

describe('store/api endpoints', () => {
  beforeEach(() => {
    client.pdel.mockClear()
    client.pget.mockClear()
    client.ppost.mockClear()
    client.pput.mockClear()
  })

  describe('closures', () => {
    test('lists the closures', () => {
      closuresApi.getClosures()
      expect(client.pget).toHaveBeenCalledWith('/api/data/closures')
    })

    // The utc date fields hold a day as the Date at UTC midnight
    test('sends the days of a new closure', () => {
      closuresApi.newClosure({
        date: new Date(Date.UTC(2026, 11, 25)),
        end_date: null,
        description: '  '
      })
      expect(client.ppost).toHaveBeenCalledWith('/api/data/closures', {
        date: '2026-12-25',
        end_date: '2026-12-25',
        description: null
      })
    })

    test('saves the changes of a closure', () => {
      closuresApi.editClosure({
        id: 'closure-1',
        date: '2026-08-03',
        end_date: new Date(Date.UTC(2026, 7, 21)),
        description: ' Summer closure '
      })
      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/closures/closure-1',
        {
          date: '2026-08-03',
          end_date: '2026-08-21',
          description: 'Summer closure'
        }
      )
    })

    test('deletes a closure', () => {
      closuresApi.deleteClosure({ id: 'closure-1' })
      expect(client.pdel).toHaveBeenCalledWith(
        '/api/data/closures/closure-1'
      )
    })
  })

  describe('user time spents', () => {
    test('asks for a period of the current user', () => {
      peopleApi.getUserTimeSpentsByPeriod('2026-10-01', '2026-10-31')
      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/user/time-spents?start_date=2026-10-01&end_date=2026-10-31'
      )
    })
  })

  describe('saved searches', () => {
    test('sends the position of a search alone', () => {
      peopleApi.updateFilter({ id: 'search-1', position: 2 })
      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/user/filters/search-1',
        { position: 2 }
      )
    })

    test('reads the saved filters and groups of the user', () => {
      peopleApi.getUserSearchFilters()
      peopleApi.getUserSearchFilterGroups()
      expect(client.pget.mock.calls).toEqual([
        ['/api/data/user/filters'],
        ['/api/data/user/filter-groups']
      ])
    })

    test('sends the position of a group alone', () => {
      peopleApi.updateFilterGroup({ id: 'group-1', position: 0 })
      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/user/filter-groups/group-1',
        { position: 0 }
      )
    })

    const removals = [
      ['search', 'removeFilter', 'filters'],
      ['group', 'removeFilterGroup', 'filter-groups']
    ]

    test.each(removals)(
      'takes a %s deleted from another tab for removed',
      async (row, method, route) => {
        const notFound = Object.assign(new Error('Not Found'), { status: 404 })
        client.pdel.mockRejectedValueOnce(notFound)
        await expect(peopleApi[method]({ id: 'row-1' })).resolves.toBe(
          undefined
        )
        expect(client.pdel).toHaveBeenCalledWith(`/api/data/user/${route}/row-1`)
      }
    )

    test.each(removals)(
      'keeps the other failures of a %s removal',
      async (row, method) => {
        const forbidden = Object.assign(new Error('Forbidden'), { status: 403 })
        const noResponse = new Error('Request has been terminated')
        client.pdel
          .mockRejectedValueOnce(forbidden)
          .mockRejectedValueOnce(noResponse)
        await expect(peopleApi[method]({ id: 'row-1' })).rejects.toBe(forbidden)
        await expect(peopleApi[method]({ id: 'row-1' })).rejects.toBe(
          noResponse
        )
      }
    )
  })

  describe('person quotas', () => {
    test('asks for the quotas of a person in a production', () => {
      shotsApi.getPersonQuotas('p1', 'u1', 'weighted')
      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/projects/p1/quotas/persons/u1?count_mode=weighted'
      )
    })

    test('joins the shots params with a single ampersand', () => {
      peopleApi.getPersonQuotaShots(
        'p1', 'tt1', 'u1', 'week', 2026, 10, 41, 8, 'raw'
      )
      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/persons/u1/quota-shots/week/2026/41' +
          '?project_id=p1&task_type_id=tt1&count_mode=raw'
      )
    })

    test('leaves out the empty production and task type', () => {
      peopleApi.getPersonQuotaShots(
        null, null, 'u1', 'day', 2026, 10, 41, 8, 'raw'
      )
      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/persons/u1/quota-shots/day/2026/10/8?count_mode=raw'
      )
    })
  })

  describe('imports', () => {
    const production = { id: 'p1' }
    const formData = { file: 'import.csv' }

    test.each([
      [
        'shots CSV',
        () => shotsApi.postCsv(production, formData, true),
        '/api/import/csv/projects/p1/shots?update=true'
      ],
      [
        'assets CSV',
        () => assetsApi.postCsv(production, formData, false),
        '/api/import/csv/projects/p1/assets'
      ],
      [
        'edits CSV',
        () => editsApi.postCsv(production, formData, true),
        '/api/import/csv/projects/p1/edits?update=true'
      ],
      [
        'sequences CSV',
        () => shotsApi.postSequencesCsv(production, formData, true),
        '/api/import/csv/projects/p1/sequences?update=true'
      ],
      [
        'episodes CSV',
        () => shotsApi.postEpisodesCsv(production, formData, false),
        '/api/import/csv/projects/p1/episodes'
      ],
      [
        'people CSV',
        () => peopleApi.postCsv(formData, false),
        '/api/import/csv/persons'
      ],
      [
        'casting CSV',
        () => breakdownApi.postCastingCsv(production, formData),
        '/api/import/csv/projects/p1/casting'
      ],
      [
        'estimations CSV',
        () =>
          taskTypesApi.postTaskTypeEstimations(
            production,
            { id: 'e1' },
            { id: 't1' },
            formData
          ),
        '/api/import/csv/projects/p1/episodes/e1/task-types/t1/estimations'
      ],
      [
        'estimations CSV without episode',
        () =>
          taskTypesApi.postTaskTypeEstimations(
            production,
            null,
            { id: 't1' },
            formData
          ),
        '/api/import/csv/projects/p1/task-types/t1/estimations'
      ]
    ])('%s posts the file to its route', (label, post, path) => {
      post()

      expect(client.ppost).toHaveBeenCalledWith(path, formData)
    })

    test('the OTIO import posts the file to its route', () => {
      shotsApi.postEdl(production, 'cut.otio', 'naming', true, { id: 'e1' })

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/import/otio/projects/p1/episodes/e1',
        expect.any(FormData)
      )
    })
  })

  // An attachment can be a large video on a slow connection: its upload
  // takes longer than the ten minutes a write may last.
  describe('attachments', () => {
    const answer = { id: 'answer' }
    const comment = { id: 'c1', object_id: 't1' }
    const fileForm = () => {
      const form = new FormData()
      form.append('file', new File(['x'], 'reference.mov'))
      return form
    }

    beforeEach(() => {
      client.ppostFile.mockReset()
      client.ppostFile.mockReturnValue({
        request: {},
        promise: Promise.resolve(answer)
      })
    })

    test.each([
      [
        'a comment',
        () =>
          tasksApi.commentTask({
            taskId: 't1',
            taskStatusId: 's1',
            comment: 'See this',
            attachment: [fileForm()]
          }),
        '/api/actions/tasks/t1/comment'
      ],
      [
        'an attachment added to a comment',
        () => tasksApi.addAttachmentToComment(comment, [fileForm()]),
        '/api/actions/tasks/t1/comments/c1/add-attachment'
      ],
      [
        'a reply',
        () => tasksApi.replyToComment(comment, 'See this', [fileForm()]),
        '/api/data/tasks/t1/comments/c1/reply'
      ],
      [
        'a comment of a shared playlist',
        () =>
          playlistsApi.postSharedPlaylistCommentAttachments(
            'token',
            'c1',
            fileForm()
          ),
        '/api/shared/playlists/token/comments/c1/attachments'
      ],
      [
        'a chat message',
        () => entitiesApi.sendMessage('e1', 'See this', [fileForm()]),
        '/api/data/entities/e1/chat/messages'
      ]
    ])('%s sends its files without a time limit', async (_, send, path) => {
      await expect(send()).resolves.toBe(answer)

      expect(client.ppostFile).toHaveBeenCalledExactlyOnceWith(
        path,
        expect.any(FormData)
      )
      expect(client.ppost).not.toHaveBeenCalled()
    })

    test.each([
      [
        'a comment',
        () =>
          tasksApi.commentTask({
            taskId: 't1',
            taskStatusId: 's1',
            comment: 'See this'
          }),
        '/api/actions/tasks/t1/comment',
        { comment: 'See this' }
      ],
      [
        'a reply',
        () => tasksApi.replyToComment(comment, 'See this', []),
        '/api/data/tasks/t1/comments/c1/reply',
        { text: 'See this' }
      ],
      [
        'a chat message',
        () => entitiesApi.sendMessage('e1', 'See this', []),
        '/api/data/entities/e1/chat/messages',
        { message: 'See this' }
      ]
    ])('%s without a file stays a write', (_, send, path, body) => {
      send()

      expect(client.ppost).toHaveBeenCalledExactlyOnceWith(
        path,
        expect.objectContaining(body)
      )
      expect(client.ppostFile).not.toHaveBeenCalled()
    })
  })

  describe('entities deleteEntities', () => {
    test('posts the ids alone when the deletion is not forced', () => {
      entitiesApi.deleteEntities('p1', ['asset-1', 'asset-2'])

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/actions/projects/p1/delete-entities',
        ['asset-1', 'asset-2']
      )
    })

    // Same serialization as the unitary routes (`/data/assets/<id>?force=true`):
    // without it the backend only cancels entities that still have tasks.
    test('appends force=true when the deletion is forced', () => {
      entitiesApi.deleteEntities('p1', ['asset-1'], true)

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/actions/projects/p1/delete-entities?force=true',
        ['asset-1']
      )
    })
  })

  describe('news getLastNews', () => {
    // The news feed passes the cached value of a computed, then compares it
    // once the load is over: a key removed here reads as a filter change.
    test('leaves the params of a production feed untouched', () => {
      const params = { isStudio: undefined, productionId: 'p1', page: 1 }

      newsApi.getLastNews(params)

      expect(client.pget).toHaveBeenCalledWith('/api/data/projects/p1/news?page=1')
      expect(params).toEqual({ isStudio: undefined, productionId: 'p1', page: 1 })
    })

    test('leaves the params of the studio feed untouched', () => {
      const params = { isStudio: true, productionId: undefined, page: 1 }

      newsApi.getLastNews(params)

      expect(client.pget).toHaveBeenCalledWith('/api/data/projects/news?page=1')
      expect(params).toEqual({ isStudio: true, productionId: undefined, page: 1 })
    })

    test('resolves an empty feed without a call when no scope is given', async () => {
      const newsList = await newsApi.getLastNews({ page: 1 })

      expect(newsList).toEqual({ data: [], total: 0, stats: [] })
      expect(client.pget).not.toHaveBeenCalled()
    })
  })

  describe('people updateOrganisation', () => {
    test('sends the working days of the studio', () => {
      peopleApi.updateOrganisation({
        id: 'organisation-1',
        name: 'Studio',
        working_days: [1, 1, 1, 1, 0, 0, 1]
      })
      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/organisations/organisation-1',
        expect.objectContaining({ working_days: [1, 1, 1, 1, 0, 0, 1] })
      )
    })
  })

  // The rest of the profile stays as it is: updatePerson would send false for
  // every notification left out.
  describe('people updatePersonLocale', () => {
    test('sends the language alone', () => {
      peopleApi.updatePersonLocale('person-1', 'fr_FR')
      expect(client.pput).toHaveBeenCalledWith('/api/data/persons/person-1', {
        locale: 'fr_FR'
      })
    })
  })

  // No day sent means the automatic one: it goes as null to clear a picked
  // day.
  describe('people first day of the week', () => {
    test.each([6, 0, null])('updatePerson sends %s', day => {
      peopleApi.updatePerson({ id: 'person-1', first_day_of_week: day })

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/persons/person-1',
        expect.objectContaining({ first_day_of_week: day })
      )
    })
  })

  // Zou asks for the current password to change one's own email, and for a
  // factor already enabled to add a 2FA method.
  describe('people credentials', () => {
    test('updatePerson sends them next to the profile', () => {
      peopleApi.updatePerson(
        { id: 'person-1', email: 'new@example.com' },
        { current_password: 'secret', totp: '123456' }
      )

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/persons/person-1',
        expect.objectContaining({
          email: 'new@example.com',
          current_password: 'secret',
          totp: '123456'
        })
      )
    })

    test.each([
      {
        name: 'enableTOTP',
        args: ['111111'],
        path: '/api/auth/totp',
        body: { totp: '111111' }
      },
      {
        name: 'enableEmailOTP',
        args: ['222222'],
        path: '/api/auth/email-otp',
        body: { email_otp: '222222' }
      },
      {
        name: 'registerFIDO',
        args: [{ id: 'key' }, 'Yubikey'],
        path: '/api/auth/fido',
        body: { registration_response: { id: 'key' }, device_name: 'Yubikey' }
      }
    ])('$name sends the code of an enabled factor', ({ name, args, path, body }) => {
      client.ppost.mockResolvedValueOnce({})

      peopleApi[name](...args, { recovery_code: 'abcd' })

      expect(client.ppost).toHaveBeenCalledWith(path, {
        ...body,
        recovery_code: 'abcd'
      })
    })
  })

  // The end field of the day-off form can be cleared: the day off then ends
  // on its start day
  describe('people day offs', () => {
    test('creates a day off of its start day when the end is empty', () => {
      peopleApi.createDayOff('person-1', '2026-10-22', null, null)

      expect(client.ppost).toHaveBeenCalledWith('/api/data/day-offs', {
        person_id: 'person-1',
        date: '2026-10-22',
        end_date: '2026-10-22',
        description: null
      })
    })

    test('updates a day off to its start day when the end is empty', () => {
      peopleApi.updateDayOff('day-off-1', 'person-1', '2026-10-22', null, null)

      expect(client.pput).toHaveBeenCalledWith('/api/data/day-offs/day-off-1', {
        person_id: 'person-1',
        date: '2026-10-22',
        end_date: '2026-10-22',
        description: null
      })
    })
  })

  // Zou checks a 2FA code before it removes a key.
  describe('people unregisterFIDO', () => {
    test('sends the 2FA code with the device name', () => {
      peopleApi.unregisterFIDO('Yubikey', { totp: '123456' })

      expect(client.pdel).toHaveBeenCalledWith('/api/auth/fido', {
        totp: '123456',
        device_name: 'Yubikey'
      })
    })
  })

  // A query string reads "+" as a space: Zou looked up another address, so
  // the email code never came and the FIDO challenge was refused.
  describe('people 2FA requests by email', () => {
    test.each([
      ['sendEmailOTP', '/api/auth/email-otp'],
      ['getFIDOChallenge', '/api/auth/fido']
    ])('%s keeps the plus sign of the email', (name, path) => {
      peopleApi[name]('ada+kitsu@example.com')

      expect(client.pget).toHaveBeenCalledWith(
        `${path}?email=ada%2Bkitsu%40example.com`
      )
    })
  })

  describe('people getAuthenticatedUser', () => {
    test('reads the user on the authenticated route', () => {
      peopleApi.getAuthenticatedUser()
      expect(client.pget).toHaveBeenCalledWith('/api/auth/authenticated')
    })
  })

  describe('people setTimeSpent', () => {
    const path =
      '/api/actions/tasks/task-1/time-spents/2026-10-06/persons/person-1'

    // The hours_by_day preset of 8.2 made 491.99999999999994 minutes
    test('sends the minutes without float noise', () => {
      peopleApi.setTimeSpent('task-1', 'person-1', '2026-10-06', 8.2)

      expect(client.ppost).toHaveBeenCalledWith(path, { duration: 492 })
    })

    // As estimations typed in hours, hours that make no whole number of
    // minutes keep their fraction: the preset of 7.33 hours by day then
    // reads back as 7.33.
    test('keeps a fraction of a minute', () => {
      peopleApi.setTimeSpent('task-1', 'person-1', '2026-10-06', 7.33)

      expect(client.ppost).toHaveBeenCalledWith(path, { duration: 439.8 })
    })

    test('deletes the time spent of zero hours', () => {
      peopleApi.setTimeSpent('task-1', 'person-1', '2026-10-06', 0)

      expect(client.pdel).toHaveBeenCalledWith(path)
      expect(client.ppost).not.toHaveBeenCalled()
    })
  })

  describe('project templates editProjectTemplate', () => {
    // The video tab of a template edits its movie bitrates with the other
    // settings: left out of the payload, they were never saved.
    test('sends the movie bitrates of the template', () => {
      projectTemplatesApi.editProjectTemplate({
        id: 'template-1',
        name: 'Feature',
        hd_bitrate_compression: 20,
        ld_bitrate_compression: null
      })

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/project-templates/template-1',
        expect.objectContaining({
          hd_bitrate_compression: 20,
          ld_bitrate_compression: null
        })
      )
    })
  })

  describe('project templates frame in numbering', () => {
    test('sends the frame in numbering flag of the template', () => {
      projectTemplatesApi.editProjectTemplate({
        id: 'template-1',
        is_frame_in_numbering: true
      })

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/project-templates/template-1',
        expect.objectContaining({ is_frame_in_numbering: true })
      )
    })
  })

  // the cards of the templates count their task types, asset types and
  // statuses: zou only lists these relations on demand
  describe('project templates list', () => {
    test('asks for the relations of the templates', () => {
      projectTemplatesApi.getProjectTemplates()

      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/project-templates?relations=true'
      )
    })
  })

  describe('project templates creation', () => {
    test('sends the frame in numbering flag of the template', () => {
      projectTemplatesApi.newProjectTemplate({
        name: 'Feature',
        is_frame_in_numbering: true
      })

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/data/project-templates',
        expect.objectContaining({ is_frame_in_numbering: true })
      )
    })
  })

  describe('project templates client access', () => {
    test('sends the client access flags of the template', () => {
      projectTemplatesApi.editProjectTemplate({
        id: 'template-1',
        is_clients_isolated: true,
        is_client_stats_visible: false,
        is_client_task_list_visible: true,
        is_client_task_panel_visible: false,
        is_client_playlist_version_change_allowed: true
      })

      expect(client.pput).toHaveBeenCalledWith(
        '/api/data/project-templates/template-1',
        expect.objectContaining({
          is_clients_isolated: true,
          is_client_stats_visible: false,
          is_client_task_list_visible: true,
          is_client_task_panel_visible: false,
          is_client_playlist_version_change_allowed: true
        })
      )
    })

    // null drops the override of the template, a missing value keeps it
    test.each([
      [null, { is_client_allowed: null }],
      [false, { is_client_allowed: false }],
      [undefined, {}]
    ])('sends a status client value of %s', (value, expected) => {
      projectTemplatesApi.addTaskStatusToTemplate(
        'template-1',
        'status-1',
        null,
        null,
        value
      )

      expect(client.ppost).toHaveBeenCalledWith(
        '/api/data/project-templates/template-1/task-statuses',
        { task_status_id: 'status-1', ...expected }
      )
    })
  })

  describe('milestones', () => {
    const milestone = {
      id: 'm1',
      date: moment('2026-11-02'),
      name: 'Animation lock',
      milestone_type: 'approval',
      color: null,
      department_id: 'dep-1'
    }

    test('creates a milestone with its department', () => {
      scheduleApi.createMilestone({ id: 'p1' }, milestone)
      expect(client.ppost).toHaveBeenCalledWith('/api/data/milestones', {
        date: '2026-11-02',
        name: 'Animation lock',
        task_type_id: undefined,
        milestone_type: 'approval',
        color: null,
        department_id: 'dep-1',
        project_id: 'p1'
      })
    })

    test('updates the department of a milestone', () => {
      scheduleApi.updateMilestone({ ...milestone, department_id: null })
      expect(client.pput).toHaveBeenCalledWith('/api/data/milestones/m1', {
        date: '2026-11-02',
        name: 'Animation lock',
        task_type_id: undefined,
        milestone_type: 'approval',
        color: null,
        department_id: null
      })
    })
  })

  // The production schedule unfolds a task type into the schedule items of
  // its asset types, sequences, edits, or episodes.
  describe('schedule items of a task type', () => {
    test.each([
      ['getAssetTypeScheduleItems', 'asset-types'],
      ['getSequenceScheduleItems', 'sequences'],
      ['getEditScheduleItems', 'edits'],
      ['getEpisodeScheduleItems', 'episodes']
    ])('%s loads the %s items, of an episode if given', (method, path) => {
      scheduleApi[method]({ id: 'p1' }, { id: 'tt-1' })
      scheduleApi[method]({ id: 'p1' }, { id: 'tt-1' }, 'ep-1')

      expect(client.pget.mock.calls).toEqual([
        [`/api/data/projects/p1/schedule-items/tt-1/${path}`],
        [`/api/data/projects/p1/schedule-items/tt-1/${path}?episode_id=ep-1`]
      ])
    })
  })

  describe('tasktypes deleteTaskType', () => {
    // Without force Zou refuses a task type still attached to schedule
    // items or productions, and says so: that answer drives the second,
    // explicit confirmation.
    test('does not force the deletion by default', () => {
      taskTypesApi.deleteTaskType({ id: 'task-type-1' })

      expect(client.pdel).toHaveBeenCalledWith(
        '/api/data/task-types/task-type-1'
      )
    })

    test('appends force=true when the deletion is forced', () => {
      taskTypesApi.deleteTaskType({ id: 'task-type-1' }, true)

      expect(client.pdel).toHaveBeenCalledWith(
        '/api/data/task-types/task-type-1?force=true'
      )
    })
  })

  // The copy source goes through its own action once the version exists:
  // the creation only carries the production and the name.
  test('creates a schedule version with the production and the name', () => {
    scheduleApi.createScheduleVersion(
      { id: 'p1' },
      { name: 'Plan B', version: 'ref' }
    )

    expect(client.ppost).toHaveBeenCalledTimes(1)
    const [path, data] = client.ppost.mock.calls[0]
    expect(path).toBe('/api/data/production-schedule-versions/')
    expect(data).toStrictEqual({ project_id: 'p1', name: 'Plan B' })
  })

  // Zou serves an entry whose preview is gone without preview_file_id, and
  // keeps only the saved entries that hold the key: a playlist save erased
  // every such entry.
  test('keeps the entries without a preview when saving a playlist', () => {
    playlistsApi.updatePlaylist({
      id: 'pl-1',
      shots: [
        { entity_id: 'shot-1', preview_file_id: 'preview-1' },
        { entity_id: 'shot-2' }
      ]
    })

    const [path, data] = client.pput.mock.calls[0]
    expect(path).toBe('/api/data/playlists/pl-1')
    expect(JSON.parse(JSON.stringify(data)).shots).toEqual([
      { entity_id: 'shot-1', preview_file_id: 'preview-1' },
      { entity_id: 'shot-2', preview_file_id: null }
    ])
  })

  // A generated playlist is a read that Zou may build for minutes: ppost
  // gives it the 10 minutes of a write, where a read gives up after 60 s.
  test.each([
    [
      'from tasks',
      () => playlistsApi.loadTempPlaylist({ id: 'p1' }, ['task-1'], false),
      { task_ids: ['task-1'] }
    ],
    [
      'from entities',
      () =>
        playlistsApi.loadTempPlaylistFromEntities({ id: 'p1' }, ['shot-1'], false),
      { entity_ids: ['shot-1'] }
    ]
  ])('waits for a playlist generated %s as long as for a write', (label, load, data) => {
    load()

    expect(client.ppost).toHaveBeenCalledWith(
      '/api/data/projects/p1/playlists/temp',
      data
    )
  })

  // The list route of Zou filters on a JSON list of ids.
  test('reads the statuses of several preview files in one request', () => {
    previewsApi.getPreviewFileStatuses(['p1', 'p2'])

    expect(client.pget).toHaveBeenCalledWith(
      `/api/data/preview-files?id=${encodeURIComponent('["p1","p2"]')}` +
        '&fields=id,status'
    )
  })

  // A paginated page carries the total of the matching tasks: one row is
  // enough to count them.
  test('counts the tasks with a one row page', async () => {
    client.pget.mockResolvedValueOnce({ data: [{ id: 'task-1' }], total: 12 })

    const nbTasks = await tasksApi.countTasks({
      project_id: 'p1',
      task_type_id: 'tt1'
    })

    expect(client.pget).toHaveBeenCalledWith(
      '/api/data/tasks?project_id=p1&task_type_id=tt1&page=1&limit=1'
    )
    expect(nbTasks).toBe(12)
  })

  describe('onboarding checks', () => {
    // /data/shots lists every shot: the generic entity listing paginates and
    // counts them.
    test('counts the shots with a one row page of the Shot entities', async () => {
      client.pget
        .mockResolvedValueOnce([{ id: 'shot-type-1', name: 'Shot' }])
        .mockResolvedValueOnce({ data: [{ id: 'shot-1' }], total: 7 })

      const nbShots = await shotsApi.countShots()

      expect(client.pget.mock.calls).toEqual([
        ['/api/data/entity-types?name=Shot'],
        ['/api/data/entities?entity_type_id=shot-type-1&page=1&limit=1']
      ])
      expect(nbShots).toBe(7)
    })

    test('counts no shot when the Shot entity type is missing', async () => {
      client.pget.mockResolvedValueOnce([])

      expect(await shotsApi.countShots()).toBe(0)
      expect(client.pget).toHaveBeenCalledOnce()
    })

    // Zou records the assigner at creation too: a task created but never
    // assigned has no assignee.
    test('finds a task the person assigned among the last ones they touched', async () => {
      client.pget.mockResolvedValueOnce({
        data: [
          { id: 'task-1', assignees: [] },
          { id: 'task-2', assignees: ['person-2'] }
        ],
        total: 2
      })

      expect(await tasksApi.hasTaskAssignedBy('person-1')).toBe(true)
      expect(client.pget).toHaveBeenCalledWith(
        '/api/data/tasks?assigner_id=person-1&relations=true&page=1&limit=50'
      )
    })

    test('finds no assignment among tasks created without assignee', async () => {
      client.pget.mockResolvedValueOnce({
        data: [{ id: 'task-1', assignees: [] }],
        total: 1
      })

      expect(await tasksApi.hasTaskAssignedBy('person-1')).toBe(false)
    })
  })

  describe('status automations', () => {
    const form = {
      id: 'automation-1',
      entityType: 'shot',
      operator: 'and',
      conditions: [
        { taskTypeId: 'task-type-lighting', taskStatusIds: ['done'] },
        { taskTypeId: 'task-type-fx', taskStatusIds: ['done', 'na'] }
      ],
      outFieldType: 'status',
      outTaskTypeId: 'task-type-compositing',
      outTaskStatusId: 'ready',
      outOnlyIfTaskStatusIds: [],
      importLastRevision: 'true',
      archived: 'true'
    }
    const trigger = {
      operator: 'and',
      conditions: [
        { task_type_id: 'task-type-lighting', task_status_ids: ['done'] },
        { task_type_id: 'task-type-fx', task_status_ids: ['done', 'na'] }
      ]
    }

    it('creates an automation with its trigger conditions', () => {
      statusAutomationsApi.newStatusAutomation(form)
      expect(client.ppost).toHaveBeenCalledWith(
        '/api/data/status-automations/',
        {
          entity_type: 'shot',
          in_conditions: trigger,
          out_field_type: 'status',
          out_task_type_id: 'task-type-compositing',
          out_task_status_id: 'ready',
          out_only_if_task_status_ids: [],
          import_last_revision: true
        }
      )
    })

    it('updates an automation, archived flag included', () => {
      statusAutomationsApi.updateStatusAutomation(form)
      const [path, data] = client.pput.mock.calls[0]
      expect(path).toBe('/api/data/status-automations/automation-1')
      expect(data.in_conditions).toEqual(trigger)
      expect(data.archived).toBe(true)
      expect(data).not.toHaveProperty('in_task_type_id')
    })

    it('leaves out the trigger of an edit that keeps it', () => {
      statusAutomationsApi.updateStatusAutomation({
        ...form,
        isTriggerChanged: false
      })
      const [, data] = client.pput.mock.calls[0]
      expect(data).not.toHaveProperty('in_conditions')
      expect(data.out_task_type_id).toBe('task-type-compositing')
    })

    it('leaves out the guard of an edit that keeps it', () => {
      statusAutomationsApi.updateStatusAutomation({
        ...form,
        isGuardChanged: false
      })
      const [, data] = client.pput.mock.calls[0]
      expect(data).not.toHaveProperty('out_only_if_task_status_ids')
      expect(data.in_conditions.operator).toBe('and')
    })
  })

  describe('casting listings', () => {
    it('groups the compact links by entity', async () => {
      client.pgetNdjson.mockResolvedValueOnce([
        { entity_id: 's1', asset_id: 'a1', asset_name: 'Bob' },
        { entity_id: 's1', asset_id: 'a2', asset_name: 'Tree' },
        { entity_id: 's2', asset_id: 'a1', asset_name: 'Bob' }
      ])
      const castings = await breakdownApi.getSequenceCasting('p1', 'q1')
      expect(client.pgetNdjson).toHaveBeenCalledWith(
        '/api/data/projects/p1/sequences/q1/casting'
      )
      expect(castings).toEqual({
        s1: [
          { asset_id: 'a1', asset_name: 'Bob', name: 'Bob' },
          { asset_id: 'a2', asset_name: 'Tree', name: 'Tree' }
        ],
        s2: [{ asset_id: 'a1', asset_name: 'Bob', name: 'Bob' }]
      })
    })

    it('keeps the map of an older Zou', async () => {
      const legacy = { s1: [{ asset_id: 'a1', name: 'Bob' }] }
      client.pgetNdjson.mockResolvedValueOnce(legacy)
      expect(await breakdownApi.getAssetTypeCasting('p1', 't1')).toBe(legacy)
    })
  })
})
