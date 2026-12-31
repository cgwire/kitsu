import { enableAutoUnmount, flushPromises, mount } from '@vue/test-utils'
import { defineComponent, ref, shallowReactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'

import { useEntityPage } from '@/composables/entityPage'

enableAutoUnmount(afterEach)

const departments = [
  { id: 'anim', name: 'Animation' },
  { id: 'layout', name: 'Layout' }
]

const taskTypes = [
  { id: 'animation', name: 'Animation', for_entity: 'Shot', department_id: 'anim' },
  { id: 'blocking', name: 'Blocking', for_entity: 'Shot', department_id: 'anim' },
  { id: 'layout', name: 'Layout', for_entity: 'Shot', department_id: 'layout' },
  { id: 'modeling', name: 'Modeling', for_entity: 'Asset', department_id: 'anim' },
  { id: 'lighting', name: 'Lighting', for_entity: 'Shot', department_id: 'gone' }
]

const production = {
  id: 'production-1',
  name: 'Big Buck Bunny',
  descriptors: [],
  task_types: [...taskTypes.map(({ id }) => id), 'deleted']
}

// A search field remembers the value it is given, as the real one does.
const buildSearchField = () => {
  let value = ''
  return {
    focus: vi.fn(),
    getValue: () => value,
    setValue: vi.fn(newValue => {
      value = newValue
    })
  }
}

const mountPage = async ({ getters = {}, query, options = {} } = {}) => {
  const store = {
    getters: shallowReactive({
      clientAccess: { isTaskPanelVisible: true },
      currentEpisode: null,
      currentProduction: production,
      departmentMap: new Map(departments.map(dep => [dep.id, dep])),
      isCurrentUserClient: false,
      isCurrentUserProductionManager: true,
      isTVShow: false,
      nbSelectedTasks: 0,
      nbSelectedValidations: 0,
      productionShotTaskTypes: [taskTypes[0]],
      selectedShots: new Map(),
      shotListScrollPosition: 0,
      shotSearchText: '',
      shotsLoadingKey: 'production-1/',
      taskTypeMap: new Map(taskTypes.map(taskType => [taskType.id, taskType])),
      user: { departments: [] },
      ...getters
    }),
    commit: vi.fn(),
    dispatch: vi.fn(() => Promise.resolve())
  }
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', component: { template: '<div />' } },
      { path: '/elsewhere', component: { template: '<p />' } }
    ]
  })
  await router.push({ path: '/', query })
  const i18n = createI18n({
    legacy: false,
    locale: 'en',
    messages: { en: {} },
    missingWarn: false,
    fallbackWarn: false
  })
  const searchField = buildSearchField()
  const importModal = { reset: vi.fn() }
  const reset = vi.fn()
  let page
  const Host = defineComponent({
    setup() {
      page = useEntityPage({
        type: 'shot',
        pageName: 'Shots',
        listRef: ref({ setScrollPosition: vi.fn() }),
        searchFieldRef: ref(searchField),
        importModalRef: ref(importModal),
        reset,
        ...options
      })
      return () => null
    }
  })
  mount(Host, { global: { plugins: [router, i18n], provide: { store } } })
  await flushPromises()
  return { importModal, page, reset, router, searchField, store }
}

const dispatched = (store, action) =>
  store.dispatch.mock.calls.filter(([name]) => name === action)

describe('useEntityPage', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  describe('search', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('applies the query of the filter builder', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
      const { page, router, searchField, store } = await mountPage()
      page.modals.isBuildFilterDisplayed = true

      page.confirmBuildFilter('mood=happy')
      await flushPromises()

      expect(page.modals.isBuildFilterDisplayed).toBe(false)
      expect(searchField.setValue).toHaveBeenCalledWith('mood=happy')
      expect(router.currentRoute.value.query.search).toBe('mood=happy')
      // The URL watcher applies the search.
      expect(dispatched(store, 'setShotSearch')).toEqual([
        ['setShotSearch', 'mood=happy']
      ])
      // The selection of the previous search goes a moment later.
      const nbClears = dispatched(store, 'clearSelectedShots').length
      vi.advanceTimersByTime(10)
      expect(dispatched(store, 'clearSelectedShots')).toHaveLength(nbClears + 1)
    })

    // The page is still mounted when the route changes: applying the empty
    // search of the next page would rebuild its whole list before leaving.
    it('leaves its search alone when the route goes to another page', async () => {
      const { router, searchField, store } = await mountPage({
        query: { search: 'mood=happy' }
      })
      store.dispatch.mockClear()
      searchField.setValue.mockClear()

      await router.push('/elsewhere')
      await flushPromises()

      expect(dispatched(store, 'setShotSearch')).toEqual([])
      expect(dispatched(store, 'clearSelectedShots')).toEqual([])
      expect(searchField.setValue).not.toHaveBeenCalled()
    })

    it('focuses the search field', async () => {
      const { page, searchField } = await mountPage()
      page.focusSearchField({ preventScroll: true })
      expect(searchField.focus).toHaveBeenCalledWith({ preventScroll: true })
    })

    it('opens the search filter modal on the search to save', async () => {
      const addSearch = vi.fn()
      const { page } = await mountPage({
        options: { searchQueryListRef: ref({ addSearch }) }
      })

      page.saveSearchQuery('mood=happy')

      expect(addSearch).toHaveBeenCalledWith('mood=happy')
    })
  })

  describe('departments', () => {
    it('lists once each department of the task types of a type', async () => {
      const { page } = await mountPage()
      expect(page.selectableDepartments('Shot')).toEqual(departments)
      expect(page.selectableDepartments('Asset')).toEqual([departments[0]])
    })

    it('restores the department filter chosen last time', async () => {
      localStorage.setItem('Shots:department', 'layout')
      const { page } = await mountPage({
        getters: {
          isCurrentUserProductionManager: false,
          user: { departments: ['layout'] }
        }
      })
      expect(page.selectedDepartment.value).toBe('layout')
      expect(page.departmentFilter.value).toEqual(['layout'])
    })

    // The department of the stored choice has no task type of the page, and
    // the user works in another one.
    it('filters an artist list on their departments otherwise', async () => {
      localStorage.setItem('Shots:department', 'gone')
      const { page } = await mountPage({
        getters: {
          isCurrentUserProductionManager: false,
          user: { departments: ['anim'] }
        }
      })
      expect(page.selectedDepartment.value).toBe('MY_DEPARTMENTS')
      expect(page.departmentFilter.value).toEqual(['anim'])
    })
  })

  describe('list', () => {
    it('keeps the task panel open on request of the list', async () => {
      const { page } = await mountPage()
      expect(page.isTaskSidePanelOpen.value).toBe(false)
      page.onKeepTaskPanelOpenChanged(true)
      expect(page.isTaskSidePanelOpen.value).toBe(true)
    })

    it('sorts the list as asked', async () => {
      const { page, store } = await mountPage()
      const sortInfo = { type: 'field', column: 'name', ascending: false }
      page.onChangeSortClicked(sortInfo)
      expect(store.dispatch).toHaveBeenCalledWith('changeShotSort', sortInfo)
    })

    it('saves a metadata value, then the search only when it changed', async () => {
      const { page, searchField, store } = await mountPage({
        query: { search: 'mood=happy' }
      })
      const descriptor = { field_name: 'mood' }

      await page.onMetadataChanged({
        entry: { id: 'shot-1' },
        descriptor,
        value: 'sad'
      })
      expect(dispatched(store, 'editShot')).toEqual([
        ['editShot', { id: 'shot-1', data: { mood: 'sad' } }]
      ])
      expect(dispatched(store, 'setShotSearch')).toEqual([
        ['setShotSearch', 'mood=happy']
      ])

      expect(searchField.getValue()).toBe('mood=happy')
      await page.onMetadataChanged({
        entry: { id: 'shot-1' },
        descriptor,
        value: 'happy'
      })
      expect(dispatched(store, 'setShotSearch')).toHaveLength(1)
    })

    it.each([
      [false, null, { name: 'shots', params: { production_id: 'production-1' } }],
      [
        true,
        { id: 'episode-1' },
        {
          name: 'episode-shots',
          params: { production_id: 'production-1', episode_id: 'episode-1' }
        }
      ]
    ])(
      'links to a section of the production, TV show %s',
      async (isTVShow, currentEpisode, path) => {
        const { page } = await mountPage({
          getters: { currentEpisode, isTVShow }
        })
        expect(page.getPath('shots')).toEqual(path)
      }
    )
  })

  describe('entities', () => {
    it('deletes the entity of the delete modal', async () => {
      const { page, store } = await mountPage()
      const shot = { id: 'shot-1', name: 'SH01' }

      page.onDeleteClicked(shot)
      await page.confirmDelete()

      expect(dispatched(store, 'deleteShot')).toEqual([['deleteShot', shot]])
      expect(page.modals.isDeleteDisplayed).toBe(false)
      expect(page.loading.del).toBe(false)
    })

    it('keeps the delete modal open on a delete Zou refuses', async () => {
      const error = new Error('refused')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { page, store } = await mountPage()
      store.dispatch.mockImplementation(() => Promise.reject(error))

      page.onDeleteClicked({ id: 'shot-1', name: 'SH01' })
      await page.confirmDelete()

      expect(page.modals.isDeleteDisplayed).toBe(true)
      expect(page.errors.del).toBe(true)
      expect(consoleError).toHaveBeenCalledWith(error)
      consoleError.mockRestore()
    })

    it('names the delete button after what the confirmation does', async () => {
      const { page } = await mountPage({ options: { canCancel: true } })

      page.onDeleteClicked({ id: 'shot-1', name: 'SH01', tasks: ['task-1'] })
      expect(page.deleteText.value).toEqual('shots.cancel_text')
      expect(page.deleteButtonText.value).toEqual('row_actions.archive')

      page.onDeleteClicked({ id: 'shot-2', name: 'SH02', tasks: [] })
      expect(page.deleteText.value).toEqual('shots.delete_text')
      expect(page.deleteButtonText.value).toEqual('main.delete')
    })

    it('restores the entity of the restore modal', async () => {
      const { page, store } = await mountPage()
      const shot = { id: 'shot-1', name: 'SH01', canceled: true }

      page.onRestoreClicked(shot)
      expect(page.modals.isRestoreDisplayed).toBe(true)
      await page.confirmRestore()

      expect(dispatched(store, 'restoreShot')).toEqual([['restoreShot', shot]])
      expect(page.modals.isRestoreDisplayed).toBe(false)
    })
  })

  describe('task creation', () => {
    it('creates the tasks of a type and keeps the modal open', async () => {
      const { page, reset, store } = await mountPage()
      page.showCreateTasksModal()

      await page.confirmCreateTasksAndStay({
        form: { task_type_id: 'animation' },
        selectionOnly: true
      })

      expect(dispatched(store, 'createTasks')).toEqual([
        [
          'createTasks',
          {
            type: 'shots',
            task_type_ids: ['animation'],
            project_id: 'production-1',
            selectionOnly: true
          }
        ]
      ])
      expect(reset).toHaveBeenCalledTimes(1)
      expect(page.modals.isCreateTasksDisplayed).toBe(true)
      expect(page.loading.creatingTasksStay).toBe(false)
    })

    it('creates the missing tasks of every type', async () => {
      const { page, reset, store } = await mountPage()
      page.showCreateTasksModal()

      await page.confirmCreateAllMissingTasks({
        missingTaskTypeIds: ['animation', 'layout'],
        selectionOnly: false
      })

      expect(dispatched(store, 'createTasks')).toEqual([
        [
          'createTasks',
          {
            type: 'shots',
            task_type_ids: ['animation', 'layout'],
            project_id: 'production-1',
            selectionOnly: false
          }
        ]
      ])
      expect(reset).toHaveBeenCalledTimes(1)
      expect(page.modals.isCreateTasksDisplayed).toBe(false)
      expect(page.loading.creatingAllTasks).toBe(false)
    })

    it.each([
      ['ends', () => Promise.resolve()],
      ['fails', () => Promise.reject(new Error('refused'))]
    ])(
      'leaves the list of another production alone when it %s',
      async (_, answer) => {
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        const { page, reset, store } = await mountPage()
        store.dispatch.mockImplementation(() => {
          store.getters.currentProduction = { ...production, id: 'production-2' }
          return answer()
        })

        await page.confirmCreateAllMissingTasks({
          missingTaskTypeIds: ['animation', 'layout'],
          selectionOnly: false
        })

        expect(reset).not.toHaveBeenCalled()
        expect(page.loading.creatingAllTasks).toBe(false)
        consoleError.mockRestore()
      }
    )

    it('keeps the modal open with its error on a failed creation', async () => {
      const error = new Error('refused')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { page, reset, store } = await mountPage()
      store.dispatch.mockImplementation(() => Promise.reject(error))
      page.showCreateTasksModal()

      await page.confirmCreateTasks({
        form: { task_type_id: 'animation' },
        selectionOnly: true
      })

      expect(page.modals.isCreateTasksDisplayed).toBe(true)
      expect(page.errors.creatingTasks).toBe(true)
      expect(page.loading.creatingTasks).toBe(false)
      expect(reset).not.toHaveBeenCalled()
      expect(consoleError).toHaveBeenCalledWith(error)
      consoleError.mockRestore()
    })

    it('reloads the list when Add all missing fails, for the types created before', async () => {
      const error = new Error('refused')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { page, reset, store } = await mountPage()
      store.dispatch.mockImplementation(() => Promise.reject(error))
      page.showCreateTasksModal()

      await page.confirmCreateAllMissingTasks({
        missingTaskTypeIds: ['animation', 'layout', 'blocking'],
        selectionOnly: false
      })

      expect(reset).toHaveBeenCalledTimes(1)
      expect(page.modals.isCreateTasksDisplayed).toBe(true)
      expect(page.errors.creatingTasks).toBe(true)
      expect(page.loading.creatingAllTasks).toBe(false)
      expect(consoleError).toHaveBeenCalledWith(error)
      consoleError.mockRestore()
    })
  })

  describe('deletion of all the tasks of a type', () => {
    const openThenShow = async currentProduction => {
      const { page, store } = await mountPage()
      page.onDeleteAllTasksClicked('animation')
      expect(page.modals.isDeleteAllTasksDisplayed).toBe(true)

      store.getters.currentProduction = currentProduction
      await flushPromises()
      return page.modals.isDeleteAllTasksDisplayed
    }

    // Confirmed there, it would delete the tasks of that production.
    it('closes its modal when another production opens', async () => {
      const isOpen = await openThenShow({ ...production, id: 'production-2' })

      expect(isOpen).toBe(false)
    })

    it('keeps its modal open when the production is refreshed', async () => {
      expect(await openThenShow({ ...production })).toBe(true)
    })

    // Zou runs a deletion it has received, whatever is on screen.
    const switchDuringDeletion = async answer => {
      const { page, reset, store } = await mountPage()
      let isOpenMeanwhile
      page.onDeleteAllTasksClicked('animation')
      store.dispatch.mockImplementation(async () => {
        store.getters.currentProduction = { ...production, id: 'production-2' }
        await flushPromises()
        isOpenMeanwhile = page.modals.isDeleteAllTasksDisplayed
        return answer()
      })
      await page.confirmDeleteAllTasks(false)
      return { isOpenMeanwhile, page, reset }
    }

    it('keeps its modal open until a running deletion ends', async () => {
      const { isOpenMeanwhile, page, reset } = await switchDuringDeletion(
        () => {}
      )

      expect(isOpenMeanwhile).toBe(true)
      expect(page.modals.isDeleteAllTasksDisplayed).toBe(false)
      // The list on screen is the one of the other production.
      expect(reset).not.toHaveBeenCalled()
    })

    it('reports a failed deletion past a switch, with no second try', async () => {
      const error = new Error('refused')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})

      const { page } = await switchDuringDeletion(() => Promise.reject(error))

      expect(page.modals.isDeleteAllTasksDisplayed).toBe(true)
      expect(page.errors.deleteAllTasks).toBe(true)
      expect(page.loading.deleteAllTasks).toBe(false)
      expect(page.deleteAllTasksLockText.value).toBe(null)
      expect(consoleError).toHaveBeenCalledExactlyOnceWith(error)
      consoleError.mockRestore()
    })

    it('lets a failed deletion be tried again in its production', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { page, store } = await mountPage()
      page.onDeleteAllTasksClicked('animation')
      store.dispatch.mockRejectedValue(new Error('refused'))

      await page.confirmDeleteAllTasks(false)

      expect(page.errors.deleteAllTasks).toBe(true)
      expect(page.deleteAllTasksLockText.value).toBe('Animation')
      consoleError.mockRestore()
    })
  })

  describe('CSV import', () => {
    it('lists the columns of the task types after the name by default', async () => {
      const { page } = await mountPage()
      expect(page.renderColumns.value).toEqual([
        'Name',
        'Animation',
        'Animation comment'
      ])
    })

    it('lists the assignations and the priority of the task types too', async () => {
      const { page } = await mountPage({
        options: { hasAssignationColumns: true }
      })
      expect(page.renderColumns.value).toEqual([
        'Name',
        'Animation',
        'Animation comment',
        'Animation assignations',
        'Animation priority'
      ])
    })

    it('reloads the entities with a no-op by default after an import', async () => {
      const { page, store } = await mountPage()
      page.showImportRenderModal()

      await page.uploadImportFile([['Name'], ['SH01']], false)

      expect(store.dispatch).toHaveBeenCalledWith('uploadShotFile', {
        production,
        toUpdate: false
      })
      // In a TV show, the import may create episodes.
      expect(dispatched(store, 'loadEpisodes')).toHaveLength(1)
      expect(page.modals.isImportRenderDisplayed).toBe(false)
      expect(page.errors.importing).toBe(false)
    })

    describe('columns to create', () => {
      const file = [
        ['Name', 'Start TC', 'Duration'],
        ['SH01', '09:39:30:04', '82']
      ]
      const newColumns = [
        { name: 'Start TC', data_type: 'string', values: [] },
        { name: 'Duration', data_type: 'number', values: [] }
      ]
      const descriptor = (name, dataType) => ({
        name,
        data_type: dataType,
        values: [],
        for_client: 'false',
        departments: [],
        entity_type: 'Shot',
        projectId: production.id
      })
      const refusal = message =>
        Object.assign(new Error('Bad Request'), { body: { message } })
      const answering = answers => (action, payload) =>
        answers[action] ? answers[action](payload) : Promise.resolve()

      it('creates them one at a time in the order of the file, then uploads', async () => {
        const { page, store } = await mountPage()
        let createStartTC
        store.dispatch.mockImplementation(
          answering({
            addMetadataDescriptor: ({ name }) =>
              name === 'Start TC'
                ? new Promise(resolve => {
                    createStartTC = resolve
                  })
                : Promise.resolve()
          })
        )
        page.showImportRenderModal()

        const upload = page.uploadImportFile(file, false, newColumns)
        await flushPromises()

        const importCalls = () =>
          store.dispatch.mock.calls.filter(([action]) =>
            ['addMetadataDescriptor', 'uploadShotFile'].includes(action)
          )
        expect(importCalls()).toEqual([
          ['addMetadataDescriptor', descriptor('Start TC', 'string')]
        ])
        expect(page.loading.importing).toBe(true)

        createStartTC()
        await upload

        expect(importCalls()).toEqual([
          ['addMetadataDescriptor', descriptor('Start TC', 'string')],
          ['addMetadataDescriptor', descriptor('Duration', 'number')],
          ['uploadShotFile', { production, toUpdate: false }]
        ])
        expect(page.modals.isImportRenderDisplayed).toBe(false)
      })

      it('creates a list column with its choices', async () => {
        const { page, store } = await mountPage()

        await page.uploadImportFile(file, false, [
          { name: 'Camera', data_type: 'list', values: ['B', 'A'] }
        ])

        expect(dispatched(store, 'addMetadataDescriptor')).toEqual([
          [
            'addMetadataDescriptor',
            { ...descriptor('Camera', 'list'), values: ['B', 'A'] }
          ]
        ])
      })

      it('uploads nothing once Zou refuses one, and names it', async () => {
        const { page, store } = await mountPage()
        const error = refusal('Metadata descriptor already exists.')
        store.dispatch.mockImplementation(
          answering({
            addMetadataDescriptor: ({ name }) =>
              name === 'Duration' ? Promise.reject(error) : Promise.resolve()
          })
        )
        page.showImportRenderModal()

        await page.uploadImportFile(file, false, newColumns)

        expect(dispatched(store, 'addMetadataDescriptor')).toHaveLength(2)
        expect(dispatched(store, 'uploadShotFile')).toEqual([])
        expect(page.errors.importColumn).toEqual({ name: 'Duration', error })
        expect(page.errors.importing).toBe(false)
        expect(page.loading.importing).toBe(false)
        expect(page.modals.isImportRenderDisplayed).toBe(true)
      })

      it('reports a failure other than a refused name', async () => {
        const { page, store } = await mountPage()
        const error = new Error('Bad Gateway')
        store.dispatch.mockImplementation(
          answering({ addMetadataDescriptor: () => Promise.reject(error) })
        )
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})

        await page.uploadImportFile(file, false, newColumns)

        expect(consoleError).toHaveBeenCalledWith(error)
        expect(page.errors.importColumn).toEqual({ name: 'Start TC', error })
        consoleError.mockRestore()
      })

      it('forgets the refused column on the next try and the next file', async () => {
        const { page, store } = await mountPage()
        store.dispatch.mockImplementationOnce(() =>
          Promise.reject(refusal('Metadata descriptor already exists.'))
        )
        await page.uploadImportFile(file, false, newColumns)

        await page.uploadImportFile(file, false, [])

        expect(page.errors.importColumn).toBe(null)

        page.errors.importColumn = { name: 'Duration', error: null }
        page.resetImport()

        expect(page.errors.importColumn).toBe(null)

        page.errors.importColumn = { name: 'Duration', error: null }
        await page.renderImport('Name\nSH01', 'text')

        expect(page.errors.importColumn).toBe(null)
      })

      // The export writes the time spent, the estimation, and the retake
      // cap, which Zou does not import, and Zou reads other names for the
      // frames, in a paper production too.
      it('reserves the headers that are not metadata', async () => {
        const { page } = await mountPage()

        expect(page.importReservedColumns.value).toEqual([
          'Frames',
          'Nb Frames',
          'In',
          'Out',
          'shots.fields.time_spent',
          'main.estimation_short',
          'shots.fields.max_retakes'
        ])
      })

      // Another import, or a re-upload, may store its own file while the
      // columns are created.
      it('stores the file once the columns exist, then uploads it', async () => {
        const { page, store } = await mountPage()
        let createStartTC
        store.dispatch.mockImplementation(
          answering({
            addMetadataDescriptor: ({ name }) =>
              name === 'Start TC'
                ? new Promise(resolve => {
                    createStartTC = resolve
                  })
                : Promise.resolve()
          })
        )
        const fileCommits = () =>
          store.commit.mock.calls.filter(
            ([mutation]) => mutation === 'SHOT_CSV_FILE_SELECTED'
          )

        const upload = page.uploadImportFile(file, false, newColumns)
        await flushPromises()

        expect(fileCommits()).toEqual([])

        createStartTC()
        await upload

        expect(fileCommits()).toHaveLength(1)
        expect(fileCommits()[0][1]).toBeInstanceOf(FormData)
        const [fileOrder] = store.commit.mock.invocationCallOrder.filter(
          (order, index) =>
            store.commit.mock.calls[index][0] === 'SHOT_CSV_FILE_SELECTED'
        )
        const [uploadOrder] = store.dispatch.mock.invocationCallOrder.filter(
          (order, index) => store.dispatch.mock.calls[index][0] === 'uploadShotFile'
        )
        expect(fileOrder).toBeLessThan(uploadOrder)
      })
    })

    it('goes back from the preview to an empty import modal', async () => {
      const { importModal, page, store } = await mountPage()
      page.errors.importing = true
      page.showImportRenderModal()

      page.resetImport()

      expect(page.errors.importing).toBe(false)
      expect(page.modals.isImportRenderDisplayed).toBe(false)
      expect(store.commit).toHaveBeenCalledWith('SHOT_CSV_FILE_SELECTED', null)
      expect(importModal.reset).toHaveBeenCalledTimes(1)
      expect(page.modals.isImportDisplayed).toBe(true)
    })

    // The import modal opens on them to edit them.
    it('keeps pasted data for the way back from their preview', async () => {
      const { page } = await mountPage()
      page.showImportModal()

      await page.renderImport('Name\nSH01', 'text')
      page.resetImport()

      expect(page.importPastedData.value).toBe('Name\nSH01')
      expect(page.modals.isImportDisplayed).toBe(true)
    })

    it('starts a new import without the pasted data', async () => {
      const { page } = await mountPage()
      await page.renderImport('Name\nSH01', 'text')

      page.showImportModal()

      expect(page.importPastedData.value).toBe('')
    })
  })

  describe('thumbnails', () => {
    const buildForm = id => ({
      task: { id: `task-${id}`, entity_id: id, task_status_id: 'wfa' }
    })

    const mountThumbnails = async publish => {
      const thumbnailsModal = { markLoading: vi.fn(), markUploaded: vi.fn() }
      const mounted = await mountPage({
        options: { addThumbnailsModalRef: ref(thumbnailsModal) }
      })
      mounted.store.dispatch.mockImplementation((action, payload) =>
        action === 'commentTaskWithPreview'
          ? publish(payload)
          : Promise.resolve()
      )
      mounted.page.showAddThumbnailsModal()
      return { ...mounted, thumbnailsModal }
    }

    const cancelled = () =>
      Object.assign(new Error('Publication cancelled'), {
        isPublicationCancelled: true
      })

    it('sets each file as the thumbnail of its entity, then closes', async () => {
      const { page, store, thumbnailsModal } = await mountThumbnails(
        ({ taskId }) => Promise.resolve({ preview: { id: `preview-${taskId}` } })
      )

      await page.confirmAddThumbnails([buildForm('sh01'), buildForm('sh02')])

      expect(dispatched(store, 'setPreview').map(([, data]) => data)).toEqual([
        { taskId: 'task-sh01', entityId: 'sh01', previewId: 'preview-task-sh01' },
        { taskId: 'task-sh02', entityId: 'sh02', previewId: 'preview-task-sh02' }
      ])
      expect(thumbnailsModal.markUploaded.mock.calls).toEqual([['sh01'], ['sh02']])
      expect(page.modals.isAddThumbnailsDisplayed).toBe(false)
      expect(page.errors.addThumbnails).toBe(false)
    })

    // Its comment was deleted during the upload: its line stays unchecked,
    // to send it again.
    it('sends the next files after a cancelled one and stays open', async () => {
      const { page, store, thumbnailsModal } = await mountThumbnails(
        ({ taskId }) =>
          taskId === 'task-sh01'
            ? Promise.reject(cancelled())
            : Promise.resolve({ preview: { id: `preview-${taskId}` } })
      )

      await page.confirmAddThumbnails(
        ['sh01', 'sh02', 'sh03'].map(buildForm)
      )

      expect(dispatched(store, 'commentTaskWithPreview')).toHaveLength(3)
      expect(dispatched(store, 'setPreview')).toHaveLength(2)
      expect(thumbnailsModal.markUploaded.mock.calls).toEqual([['sh02'], ['sh03']])
      expect(page.modals.isAddThumbnailsDisplayed).toBe(true)
      expect(page.errors.addThumbnails).toBe(false)
      expect(page.loading.addThumbnails).toBe(false)
    })

    it('stops on a failed file and shows the error', async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      const failure = new Error('refused')
      const { page, store } = await mountThumbnails(({ taskId }) =>
        taskId === 'task-sh01'
          ? Promise.reject(failure)
          : Promise.resolve({ preview: { id: `preview-${taskId}` } })
      )

      await page.confirmAddThumbnails([buildForm('sh01'), buildForm('sh02')])

      expect(dispatched(store, 'commentTaskWithPreview')).toHaveLength(1)
      expect(page.modals.isAddThumbnailsDisplayed).toBe(true)
      expect(page.errors.addThumbnails).toBe(true)
      expect(consoleError).toHaveBeenCalledExactlyOnceWith(failure)
      consoleError.mockRestore()
    })
  })
})
