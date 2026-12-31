import { flushPromises } from '@vue/test-utils'
import { nextTick, ref } from 'vue'

vi.mock('@/store', () => ({ default: {} }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import CreateTasksModal from '@/components/modals/CreateTasksModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditEditModal from '@/components/modals/EditEditModal.vue'
import HardDeleteModal from '@/components/modals/HardDeleteModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import Edits from '@/components/pages/Edits.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import TextareaField from '@/components/widgets/TextareaField.vue'
import TextField from '@/components/widgets/TextField.vue'
import csv from '@/lib/csv'
import en from '@/locales/en'
import fr from '@/locales/fr.json'

import {
  buildAddThumbnailsModalStub,
  confirmWithNewColumn,
  mountEntityPage,
  pasteThenGoBack,
  production,
  refusedColumn,
  reimportExport,
  switchProductionDuringImport
} from '../../fixtures/entity-page'
import { buildSearchQueryListStub } from '../../fixtures/search-query-list'

// Two edits with their tasks in the store: the page decides on mount
// whether their scope (episode) is the displayed one.
const editMap = new Map([
  ['edit-1', { id: 'edit-1', project_id: production.id, validations: new Map() }],
  ['edit-2', { id: 'edit-2', project_id: production.id, validations: new Map() }]
])

const mountPage = async ({
  getters = {},
  actions = {},
  stubs = {},
  ...options
} = {}) => {
  const page = await mountEntityPage(Edits, {
    listName: 'EditList',
    getters: { editMap, editValidationColumns: ['task-type-1'], ...getters },
    actions,
    stubs,
    ...options
  })
  await flushPromises()
  return page
}

describe('Edits page, reload of another episode', () => {
  test('reloads when the store holds another episode', async () => {
    const { dispatched } = await mountPage({
      getters: {
        isTVShow: true,
        currentEpisode: { id: 'ep-b' },
        editsLoadingKey: `${production.id}/ep-a`
      }
    })

    expect(dispatched('loadEdits')).toHaveLength(1)
  })

  test('reloads when the store holds the production-wide dataset', async () => {
    const { dispatched } = await mountPage({
      getters: {
        isTVShow: true,
        currentEpisode: { id: 'ep-a' },
        editsLoadingKey: `${production.id}/all`
      }
    })

    expect(dispatched('loadEdits')).toHaveLength(1)
  })

  test('does not reload when the store holds the displayed episode', async () => {
    const { dispatched, list } = await mountPage({
      getters: {
        isTVShow: true,
        currentEpisode: { id: 'ep-a' },
        editsLoadingKey: `${production.id}/ep-a`
      }
    })

    expect(dispatched('loadEdits')).toHaveLength(0)
    expect(list.selectTaskFromQuery).toHaveBeenCalled()
  })

  // A stale currentEpisode left by a previous TV show must not make an
  // episode-less production look out of scope.
  test('does not reload on a production without episodes', async () => {
    const { dispatched } = await mountPage({
      getters: {
        currentEpisode: { id: 'ep-a' },
        editsLoadingKey: `${production.id}/`
      }
    })

    expect(dispatched('loadEdits')).toHaveLength(0)
  })
})

describe('Edits page, CSV import', () => {
  afterEach(() => vi.restoreAllMocks())

  // The import modal opens on them to edit them.
  test('takes pasted data back from their preview', async () => {
    const { wrapper } = await mountEntityPage(Edits, {
      listName: 'EditList',
      getters: { editMap }
    })

    expect(await pasteThenGoBack(wrapper, 'Name\nE01')).toEqual({
      isPasted: true,
      isOpen: true,
      pastedData: 'Name\nE01'
    })
  })

  test('creates the columns the preview ticks before the upload', async () => {
    const { wrapper, dispatched } = await mountEntityPage(Edits, {
      listName: 'EditList',
      getters: { editMap },
      actions: { addMetadataDescriptor: () => Promise.reject(refusedColumn) }
    })

    const props = await confirmWithNewColumn(wrapper, [
      ['Name', 'Tape'],
      ['E01', 'A001']
    ])

    expect(props.canCreateColumns).toBe(true)
    expect(props.entityType).toBe('Edit')
    expect(props.reservedColumns).toContain('edits.fields.time_spent')
    expect(dispatched('addMetadataDescriptor')[0][1]).toMatchObject({
      name: 'Tape',
      entity_type: 'Edit'
    })
    expect(dispatched('uploadEditFile')).toEqual([])
    expect(props.columnError).toEqual({ name: 'Tape', error: refusedColumn })
  })

  test('sends a whole import to the production it started in', async () => {
    const { loads, targets } = await switchProductionDuringImport(Edits, {
      listName: 'EditList',
      getters: { editMap },
      lines: [
        ['Name', 'Tape', 'Lens'],
        ['E01', 'A001', '35']
      ],
      uploadAction: 'uploadEditFile'
    })

    expect(targets).toEqual([production.id, production.id, production.id])
    // The list on screen is the one of the other production.
    expect(loads).toEqual([])
  })

  const lines = [
    ['Name', 'Description'],
    ['E01', 'intro']
  ]

  const upload = async wrapper => {
    await wrapper
      .findComponent(ImportRenderModal)
      .vm.$emit('confirm', lines, false)
    await flushPromises()
    return wrapper.findComponent(ImportRenderModal).props()
  }

  // The modal reads the import error to show the rejected line or the
  // timeout message.
  test('hands the failure to the import modal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = Object.assign(new Error('Bad Request'), { status: 400 })
    const { wrapper } = await mountPage({
      actions: { uploadEditFile: () => Promise.reject(error) }
    })

    const modal = await upload(wrapper)

    expect(modal.isError).toBe(true)
    expect(modal.importError).toBe(error)
    expect(modal.isLoading).toBe(false)
  })

  test('clears the previous failure and closes the modal on success', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const uploadEditFile = vi
      .fn(() => Promise.resolve())
      .mockImplementationOnce(() => Promise.reject(new Error('previous')))
    const { wrapper, dispatched } = await mountPage({
      actions: { uploadEditFile }
    })
    await upload(wrapper)

    const modal = await upload(wrapper)

    expect(modal.importError).toBe(null)
    expect(modal.active).toBe(false)
    expect(dispatched('loadEdits')).toHaveLength(1)
  })

  // A film has no episode: its preview shows the Episode column as ignored.
  test.each([
    [false, [['Name', 'Description'], ['E01', 'intro']]],
    [true, [['Name', 'Episode', 'Description'], ['E01', 'E02', 'intro']]]
  ])(
    'sends the Episode column only in a TV show (TV show: %s)',
    async (isTVShow, uploaded) => {
      const turnEntriesToCsvString = vi.spyOn(csv, 'turnEntriesToCsvString')
      const { wrapper } = await mountPage({
        actions: { uploadEditFile: () => Promise.resolve() },
        getters: { isTVShow }
      })

      await wrapper
        .findComponent(ImportRenderModal)
        .vm.$emit(
          'confirm',
          [
            ['Name', 'Episode', 'Description'],
            ['E01', 'E02', 'intro']
          ],
          false
        )
      await flushPromises()

      expect(turnEntriesToCsvString).toHaveBeenCalledWith(uploaded)
    }
  )

  test('offers the assignations and the priority of each task type', async () => {
    const { wrapper } = await mountPage({
      getters: { productionEditTaskTypes: [{ name: 'Edit' }] }
    })

    expect(wrapper.findComponent(ImportRenderModal).props('columns')).toEqual([
      'Name',
      'Description',
      'Edit',
      'Edit comment',
      'Edit assignations',
      'Edit priority'
    ])
  })

  // Zou refuses a line without name: the preview points at it first.
  test('requires a name on every line', async () => {
    const { wrapper } = await mountPage({ getters: { isTVShow: true } })

    expect(
      wrapper.findComponent(ImportRenderModal).props('requiredValues')
    ).toEqual(['Name'])
  })

  test('offers the description as an optional column', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.findComponent(ImportModal).props('optionalColumns')).toEqual(
      ['Description']
    )
    expect(wrapper.findComponent(ImportRenderModal).props('columns')).toContain(
      'Description'
    )
  })

  // The export writes the labels of the language of the user.
  test('imports back a file exported in the language of the user', async () => {
    const { wrapper } = await mountPage({
      getters: {
        editValidationColumns: [],
        isCurrentUserProductionManager: true
      },
      actions: { getEditsCsvLines: () => [] },
      locale: 'fr',
      messages: fr.default
    })

    const { exported, imported } = await reimportExport(wrapper)

    const { edits } = fr.default
    expect(exported).toEqual([edits.fields.name, edits.fields.description])
    expect(imported).toEqual(['Name', 'Description'])
  })

  test('tells the preview which edits exist, by episode', async () => {
    const { wrapper } = await mountPage({
      getters: {
        isTVShow: true,
        currentEpisode: { id: 'ep-a', name: 'E01' },
        editMap: new Map([
          [
            'edit-1',
            {
              id: 'edit-1',
              name: 'Opening',
              episode_id: 'ep-a',
              project_id: production.id,
              validations: new Map()
            }
          ],
          [
            'edit-2',
            {
              id: 'edit-2',
              name: 'Teaser',
              episode_id: null,
              project_id: production.id,
              validations: new Map()
            }
          ]
        ]),
        episodeMap: new Map([['ep-a', { id: 'ep-a', name: 'E01' }]])
      }
    })

    const modal = wrapper.findComponent(ImportRenderModal)
    expect(modal.props('dataMatchers')).toEqual(['Episode', 'Name'])
    expect(modal.props('database')).toEqual({ E01Opening: true, Teaser: true })
  })
})

describe('Edits page, CSV export', () => {
  afterEach(() => vi.restoreAllMocks())

  const exportFile = async ({ getters = {}, ...options } = {}) => {
    const buildCsvFile = vi.spyOn(csv, 'buildCsvFile').mockReturnValue('')
    const { wrapper, dispatched } = await mountPage({
      getters: { isCurrentUserProductionManager: true, ...getters },
      actions: { getEditsCsvLines: () => [['line']] },
      locale: 'en',
      messages: en,
      ...options
    })
    await wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('icon') === 'export')
      .vm.$emit('click')
    await flushPromises()
    const [name, [headers, ...lines]] = buildCsvFile.mock.calls[0]
    return { name, headers, lines, dispatched }
  }

  test('writes the columns of the list', async () => {
    const { headers, lines } = await exportFile({
      getters: {
        isTVShow: true,
        currentEpisode: { id: 'ep-a', name: 'E01' },
        currentProduction: {
          ...production,
          descriptors: [
            {
              name: 'Contractor',
              field_name: 'contractor',
              entity_type: 'Edit',
              data_type: 'string'
            },
            {
              name: 'Budget',
              field_name: 'budget',
              entity_type: 'Shot',
              data_type: 'string'
            }
          ]
        },
        isEditTime: true,
        isEditEstimation: true,
        editValidationColumns: ['tt-1', 'tt-2'],
        taskTypeMap: new Map([
          ['tt-1', { name: 'Edit' }],
          ['tt-2', { name: 'Compositing' }]
        ])
      }
    })

    expect(headers).toEqual([
      'Episode',
      en.edits.fields.name,
      en.edits.fields.description,
      'Contractor',
      en.edits.fields.time_spent,
      en.main.estimation_short,
      'Edit',
      'Edit assignations',
      'Edit priority',
      'Compositing',
      'Compositing assignations',
      'Compositing priority'
    ])
    expect(lines).toEqual([['line']])
  })

  test('names the file after the production and the episode', async () => {
    const { name } = await exportFile({
      getters: { isTVShow: true, currentEpisode: { id: 'ep-a', name: 'E01' } }
    })

    expect(name).toMatch(/_kitsu_production_e01_edits$/)
  })

  // The All pseudo-episode has no name of its own.
  test('names the file after all the edits in All mode', async () => {
    const { name } = await exportFile({
      getters: { isTVShow: true, currentEpisode: { id: 'all' } }
    })

    expect(name).toMatch(/_kitsu_production_all_edits_edits$/)
  })
})

// The modals cannot reset the error of a failed confirm, and a close keeps
// it: the next opening drops it.
describe('Edits page, past confirmation errors', () => {
  afterEach(() => vi.restoreAllMocks())

  const edit = { id: 'edit-1', name: 'E01' }
  const taskType = { id: 'task-type-1', name: 'Compositing' }

  // The two delete modals of the page differ by their error text.
  const deleteModal = errorText => wrapper =>
    wrapper
      .findAllComponents(DeleteModal)
      .find(modal => modal.props('errorText') === errorText)

  test.each([
    {
      modal: 'the delete modal',
      action: 'deleteEdit',
      event: ['delete-clicked', edit],
      find: deleteModal('edits.delete_error'),
      confirm: []
    },
    {
      modal: 'the restore modal',
      action: 'restoreEdit',
      event: ['restore-clicked', edit],
      find: wrapper => wrapper.findComponent(ConfirmModal),
      confirm: []
    },
    {
      modal: 'the column delete modal',
      action: 'deleteMetadataDescriptor',
      event: ['delete-metadata', 'descriptor-1'],
      find: deleteModal('productions.metadata.delete_error'),
      confirm: []
    },
    {
      modal: 'the task delete modal',
      action: 'deleteAllEditTasks',
      event: ['delete-all-tasks', taskType.id],
      find: wrapper => wrapper.findComponent(HardDeleteModal),
      confirm: [false]
    },
    {
      modal: 'the task creation modal',
      action: 'createTasks',
      event: ['create-tasks'],
      find: wrapper => wrapper.findComponent(CreateTasksModal),
      confirm: [{ form: { task_type_id: taskType.id }, selectionOnly: false }]
    }
  ])(
    'opens $modal without the error of a past failure',
    async ({ action, event, find, confirm }) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper } = await mountPage({
        getters: { taskTypeMap: new Map([[taskType.id, taskType]]) },
        actions: { [action]: () => Promise.reject(new Error('down')) }
      })
      const list = wrapper.findComponent({ name: 'EditList' })
      const modal = () => find(wrapper)

      await list.vm.$emit(...event)
      await modal().vm.$emit('confirm', ...confirm)
      await flushPromises()
      expect(modal().props('isError')).toBe(true)

      await modal().vm.$emit('cancel')
      await list.vm.$emit(...event)

      expect(modal().props('active')).toBe(true)
      expect(modal().props('isError')).toBe(false)
    }
  )

  // A delete still running at the close fails after it: the next opening
  // drops that error too.
  test('opens the delete modal without the error of a delete that failed after a close', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let refuse = null
    const { wrapper } = await mountPage({
      actions: {
        deleteEdit: () => new Promise((resolve, reject) => (refuse = reject))
      }
    })
    const list = wrapper.findComponent({ name: 'EditList' })
    const modal = () => deleteModal('edits.delete_error')(wrapper)

    await list.vm.$emit('delete-clicked', edit)
    await modal().vm.$emit('confirm')
    await modal().vm.$emit('cancel')
    refuse(new Error('down'))
    await flushPromises()
    expect(modal().props('active')).toBe(false)
    expect(modal().props('isError')).toBe(true)

    await list.vm.$emit('delete-clicked', edit)

    expect(modal().props('active')).toBe(true)
    expect(modal().props('isError')).toBe(false)
  })

  test('opens the import without the error of a past upload', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await mountPage({
      getters: { isCurrentUserProductionManager: true },
      actions: { uploadEditFile: () => Promise.reject(new Error('down')) }
    })
    const importButton = wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('icon') === 'import')
    const importModal = () => wrapper.findComponent(ImportModal)
    const renderModal = () => wrapper.findComponent(ImportRenderModal)

    await importButton.vm.$emit('click')
    await importModal().vm.$emit('confirm', 'Name\nE01', 'text')
    await flushPromises()
    await renderModal().vm.$emit('confirm', [['Name'], ['E01']], false)
    await flushPromises()
    expect(renderModal().props('isError')).toBe(true)

    await renderModal().vm.$emit('cancel')
    await importButton.vm.$emit('click')

    expect(importModal().props('active')).toBe(true)
    expect(importModal().props('isError')).toBe(false)
  })
})

describe('Edits page, search', () => {
  const searchesFor = (dispatched, query) =>
    dispatched('setEditSearch').filter(([, search]) => search === query)

  const mountLongList = () =>
    mountPage({
      getters: {
        editMap: new Map(
          Array.from({ length: 501 }, (_, index) => [
            `edit-${index}`,
            {
              id: `edit-${index}`,
              project_id: production.id,
              validations: new Map()
            }
          ])
        )
      }
    })

  test('applies the search on Enter', async () => {
    const { wrapper, searchField, dispatched } = await mountPage()
    searchField.value = 'e01'

    await wrapper.findComponent({ name: 'SearchField' }).vm.$emit('enter', 'e01')

    expect(dispatched('setEditSearch')).toContainEqual(['setEditSearch', 'e01'])
  })

  test('searches a short list as it is typed', async () => {
    const { wrapper, searchField, dispatched } = await mountPage()
    searchField.value = 'e01'

    wrapper.findComponent({ name: 'SearchField' }).vm.$emit('change', 'e01')
    await flushPromises()

    expect(searchesFor(dispatched, 'e01')).not.toHaveLength(0)
  })

  // Like the shot list: searching a long list on every key is too slow.
  test('searches a long list on Enter only', async () => {
    const { wrapper, router, searchField, dispatched } = await mountLongList()
    const field = wrapper.findComponent({ name: 'SearchField' })
    searchField.value = 'e01'

    field.vm.$emit('change', 'e01')
    await flushPromises()

    expect(searchesFor(dispatched, 'e01')).toHaveLength(0)
    expect(router.currentRoute.value.query.search).toBeUndefined()

    field.vm.$emit('enter', 'e01')
    await flushPromises()

    expect(searchesFor(dispatched, 'e01')).not.toHaveLength(0)
    expect(router.currentRoute.value.query.search).toBe('e01')
  })

  test('clears the search of a long list as it is typed', async () => {
    const { wrapper, searchField, dispatched } = await mountLongList()
    const clearsAtMount = searchesFor(dispatched, '').length
    searchField.value = ''

    wrapper.findComponent({ name: 'SearchField' }).vm.$emit('change', '')
    await flushPromises()

    expect(searchesFor(dispatched, '').length).toBeGreaterThan(clearsAtMount)
  })
})

describe('Edits page, thumbnails import', () => {
  test('opens the modal and marks each edit while its preview uploads', async () => {
    const modalStub = buildAddThumbnailsModalStub()
    const { wrapper } = await mountPage({
      getters: { isCurrentUserProductionManager: true },
      actions: {
        commentTaskWithPreview: () => ({ preview: { id: 'preview-1' } })
      },
      stubs: { AddThumbnailsModal: modalStub }
    })
    const modal = () => wrapper.findComponent({ name: 'AddThumbnailsModal' })

    await wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('icon') === 'import-files')
      .vm.$emit('click')
    expect(modal().exists()).toBe(true)

    await modal().vm.$emit('confirm', [
      { task: { id: 'task-1', entity_id: 'edit-1' } }
    ])
    await flushPromises()

    expect(modalStub.methods.markLoading).toHaveBeenCalledWith('edit-1')
    expect(modalStub.methods.markUploaded).toHaveBeenCalledWith('edit-1')
  })
})

describe('Edits page, saved searches', () => {
  afterEach(() => vi.useRealTimers())

  const searchField = wrapper => wrapper.findComponent({ name: 'SearchField' })

  test('opens the search filter modal on Save', async () => {
    const SearchQueryList = buildSearchQueryListStub()
    const { wrapper } = await mountPage({ stubs: { SearchQueryList } })

    searchField(wrapper).vm.$emit('save', 'opening')

    expect(SearchQueryList.methods.addSearch).toHaveBeenCalledWith('opening')
  })

  // The list that opens the modal shows once the edits are loaded.
  test('offers the Save button once the edits are loaded', async () => {
    const loading = await mountPage({ getters: { isEditsLoading: true } })
    const loaded = await mountPage()

    expect(searchField(loading.wrapper).props('canSave')).toBe(false)
    expect(searchField(loaded.wrapper).props('canSave')).toBe(true)
  })

  test('waits for the first load to offer the Save button', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let endLoad
    const { wrapper } = await mountPage({
      getters: { editMap: new Map() },
      actions: {
        loadEdits: () =>
          new Promise(resolve => {
            endLoad = resolve
          })
      }
    })
    await vi.advanceTimersByTimeAsync(300)
    expect(searchField(wrapper).props('canSave')).toBe(false)

    endLoad()
    await vi.advanceTimersByTimeAsync(300)

    expect(searchField(wrapper).props('canSave')).toBe(true)
  })

  test('takes the Save button back during a reload', async () => {
    const isLoading = ref(false)
    const { wrapper } = await mountEntityPage(Edits, {
      listName: 'EditList',
      getters: {
        editMap,
        editValidationColumns: ['task-type-1'],
        get isEditsLoading() {
          return isLoading.value
        }
      }
    })
    await flushPromises()
    expect(searchField(wrapper).props('canSave')).toBe(true)

    isLoading.value = true
    await nextTick()

    expect(searchField(wrapper).props('canSave')).toBe(false)
  })
})

describe('Edits page, column delete', () => {
  test('names the edits in its confirmation', async () => {
    const { wrapper } = await mountPage()

    await wrapper
      .findComponent({ name: 'EditList' })
      .vm.$emit('delete-metadata', 'descriptor-1')

    const texts = wrapper
      .findAllComponents(DeleteModal)
      .filter(modal => modal.props('active'))
      .map(modal => modal.props('text'))
    expect(texts).toEqual(['productions.metadata.delete_edit_text'])
    // The $t mock echoes the key: en.js must hold it.
    expect(en.productions.metadata.delete_edit_text).toEqual(expect.any(String))
  })
})

// The form creates the edit from the keyboard too, like its button.
describe('Edits page, new edit', () => {
  // Opening the form schedules the focus of its name field, a stub without
  // focus() here: the timer must not fire once the test is over.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  const openNewEdit = async () => {
    const page = await mountPage({
      stubs: {
        EditEditModal: false,
        BaseModal: { template: '<div><slot /></div>' }
      }
    })
    await page.wrapper.findComponent({ name: 'EditList' }).vm.$emit('add-edits')
    const modal = page.wrapper.findComponent(EditEditModal)
    await modal
      .findAllComponents(TextField)
      .find(field => field.props('label') === 'edits.fields.name')
      .vm.$emit('update:modelValue', 'E01')
    return { ...page, modal }
  }

  const createdEdits = dispatched => dispatched('newEdit').map(([, form]) => form.name)

  test('creates the edit on Enter in its name', async () => {
    const { dispatched, modal } = await openNewEdit()

    await modal
      .findAllComponents(TextField)
      .find(field => field.props('label') === 'edits.fields.name')
      .vm.$emit('enter')
    await flushPromises()

    expect(createdEdits(dispatched)).toEqual(['E01'])
  })

  test('creates the edit on Ctrl+Enter in its description', async () => {
    const { dispatched, modal } = await openNewEdit()

    await modal
      .findComponent(TextareaField)
      .vm.$emit('keydown', new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }))
    await flushPromises()

    expect(createdEdits(dispatched)).toEqual(['E01'])
  })
})
