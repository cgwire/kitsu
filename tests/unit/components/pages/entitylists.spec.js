import { enableAutoUnmount, flushPromises } from '@vue/test-utils'

vi.mock('@/store', () => ({ default: {} }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import { exportFile } from '../../fixtures/csv-export'
import {
  mountEntityPage,
  production,
  reimportExport
} from '../../fixtures/entity-page'
import { buildRefusal } from '../../fixtures/refusal'

import en from '@/locales/en'
import fr from '@/locales/fr.json'
import assetStore from '@/store/modules/assets'
import editStore from '@/store/modules/edits'
import episodeStore from '@/store/modules/episodes'
import sequenceStore from '@/store/modules/sequences'
import shotStore from '@/store/modules/shots'

import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import EditAssetModal from '@/components/modals/EditAssetModal.vue'
import EditEditModal from '@/components/modals/EditEditModal.vue'
import EditEpisodeModal from '@/components/modals/EditEpisodeModal.vue'
import EditSequenceModal from '@/components/modals/EditSequenceModal.vue'
import EditShotModal from '@/components/modals/EditShotModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import Assets from '@/components/pages/Assets.vue'
import Edits from '@/components/pages/Edits.vue'
import Episodes from '@/components/pages/Episodes.vue'
import Sequences from '@/components/pages/Sequences.vue'
import Shots from '@/components/pages/Shots.vue'
import TaskInfo from '@/components/sides/TaskInfo.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ErrorText from '@/components/widgets/ErrorText.vue'
import ImportExportMenu from '@/components/widgets/ImportExportMenu.vue'
import SearchQueryList from '@/components/widgets/SearchQueryList.vue'

// A page left mounted renders again with the stubs of the next mount: once
// its first load settles, its list lacks the methods the page calls.
enableAutoUnmount(afterEach)

const pages = [
  {
    name: 'Assets',
    page: Assets,
    listName: 'AssetList',
    editModal: EditAssetModal,
    editAction: 'editAsset',
    type: 'Asset',
    store: assetStore
  },
  {
    name: 'Edits',
    page: Edits,
    listName: 'EditList',
    editModal: EditEditModal,
    editAction: 'editEdit',
    type: 'Edit',
    store: editStore
  },
  {
    name: 'Episodes',
    page: Episodes,
    listName: 'EpisodeList',
    editModal: EditEpisodeModal,
    editAction: 'editEpisode',
    type: 'Episode',
    store: episodeStore
  },
  {
    name: 'Sequences',
    page: Sequences,
    listName: 'SequenceList',
    editModal: EditSequenceModal,
    editAction: 'editSequence',
    type: 'Sequence',
    store: sequenceStore
  },
  {
    name: 'Shots',
    page: Shots,
    listName: 'ShotList',
    editModal: EditShotModal,
    editAction: 'editShot',
    type: 'Shot',
    store: shotStore
  }
]

describe.each(pages)(
  '$name page, edit modal',
  ({ editAction, editModal, listName, page }) => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    // Zou answers 404 for an entity deleted meanwhile in another session.
    test('tells the modal a save on an entity deleted meanwhile', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      let failure = Object.assign(new Error('Not Found'), { status: 404 })
      const { wrapper } = await mountEntityPage(page, {
        listName,
        actions: { [editAction]: () => Promise.reject(failure) }
      })
      const modal = () => wrapper.findComponent(editModal)
      // The form of the modal carries the id of the entity it edits.
      const form = { id: 'entity-1', name: 'E02', data: {} }

      await wrapper
        .findComponent({ name: listName })
        .vm.$emit('edit-clicked', { id: 'entity-1', name: 'E01', data: {} })
      await modal().vm.$emit('confirm', form)
      await flushPromises()
      expect(modal().props('isError')).toBe(true)
      expect(modal().props('isDeleted')).toBe(true)

      failure = new Error('taken')
      await modal().vm.$emit('confirm', form)
      await flushPromises()
      expect(modal().props('isError')).toBe(true)
      expect(modal().props('isDeleted')).toBe(false)
    })
  }
)

// A cell of a list saves its row at once, without a modal to tell a failure.
describe.each(pages)(
  '$name page, cell save',
  ({ editAction, listName, name, page }) => {
    // The cells of the shots list merge their keystrokes into one request.
    const cellAction = name === 'Shots' ? 'editShotDebounced' : editAction
    const messages = {
      main: {
        cell_save_error: '"{name}" not saved.',
        cells_save_error: 'Some changes not saved.',
        edit_deleted_error: '"{name}" deleted meanwhile.'
      }
    }
    const entry = { id: 'entity-1', name: 'E01', full_name: 'Group / E01' }
    const otherEntry = { id: 'entity-2', name: 'E02', full_name: 'Group / E02' }

    const mount = save =>
      mountEntityPage(page, {
        listName,
        messages,
        actions: { [cellAction]: save }
      })
    const list = wrapper => wrapper.findComponent({ name: listName })
    const changeField = (wrapper, changed = entry) =>
      list(wrapper).vm.$emit('field-changed', {
        entry: changed,
        fieldName: 'description',
        value: 'Wide'
      })
    const message = wrapper => wrapper.findComponent(ErrorText)

    beforeEach(() => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
      vi.restoreAllMocks()
      shotStore.cache.shotMap.clear()
    })

    test('saves the new description of an entry', async () => {
      const save = vi.fn(() => Promise.resolve({}))
      const { wrapper } = await mount(save)

      await changeField(wrapper)
      await flushPromises()

      expect(save).toHaveBeenCalledExactlyOnceWith({
        id: entry.id,
        description: 'Wide'
      })
    })

    test('tells a cell save Zou refuses', async () => {
      const { wrapper } = await mount(() => Promise.reject(buildRefusal()))

      await changeField(wrapper)
      await flushPromises()

      expect(message(wrapper).props('text')).toBe('"Group / E01" not saved.')
      expect(console.error).toHaveBeenCalledWith(buildRefusal())
    })

    test('tells a metadata cell save Zou refuses', async () => {
      // The shots page reads the shot for its frame count.
      shotStore.cache.shotMap.set(entry.id, { ...entry, data: {} })
      const { wrapper } = await mount(() => Promise.reject(buildRefusal()))

      await list(wrapper).vm.$emit('metadata-changed', {
        entry,
        descriptor: { field_name: 'mood' },
        value: 'calm'
      })
      await flushPromises()

      expect(message(wrapper).props('text')).toBe('"Group / E01" not saved.')
    })

    test('tells a cell save on an entity deleted meanwhile', async () => {
      const { wrapper } = await mount(() => Promise.reject(buildRefusal(404)))

      await changeField(wrapper)
      await flushPromises()

      expect(message(wrapper).props('text')).toBe(
        '"Group / E01" deleted meanwhile.'
      )
    })

    // A change on selected rows applies to each of them.
    test('tells the refusal of several rows at once', async () => {
      const { wrapper } = await mount(() => Promise.reject(buildRefusal()))

      changeField(wrapper, entry)
      changeField(wrapper, otherEntry)
      await flushPromises()

      expect(message(wrapper).props('text')).toBe('Some changes not saved.')
    })

    test('clears the message once a cell save goes through', async () => {
      let isRefused = true
      const { wrapper } = await mount(() =>
        isRefused ? Promise.reject(buildRefusal()) : Promise.resolve({})
      )
      await changeField(wrapper)
      await flushPromises()
      expect(message(wrapper).exists()).toBe(true)

      isRefused = false
      await changeField(wrapper)
      await flushPromises()

      expect(message(wrapper).exists()).toBe(false)
    })
  }
)

// Zou refuses a column named like another column of the production, even
// one hidden from the list.
describe.each(pages)(
  '$name page, metadata column modal',
  ({ listName, page }) => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    // The modal cannot judge every name: € is "eur" for Zou. It says the
    // name is taken once Zou refuses it, until the next opening.
    test.each([
      ['a name Zou says is taken', 'Metadata descriptor already exists.', 'Budget €', false],
      ['another refusal', 'Metadata descriptor name is too long.', '', true]
    ])('tells %s, until the next opening', async (_, message, takenName, isError) => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const refusal = Object.assign(buildRefusal(), { body: { message } })
      const descriptor = { id: 'descriptor-1', name: 'Camera' }
      const { wrapper } = await mountEntityPage(page, {
        listName,
        getters: {
          currentProduction: { ...production, descriptors: [descriptor] }
        },
        actions: { addMetadataDescriptor: () => Promise.reject(refusal) }
      })
      const list = wrapper.findComponent({ name: listName })
      const modal = () => wrapper.findComponent(AddMetadataModal)

      await list.vm.$emit('add-metadata')
      await modal().vm.$emit('confirm', { name: 'Budget €' })
      await flushPromises()
      expect(modal().props('takenName')).toBe(takenName)
      expect(modal().props('isError')).toBe(isError)
      expect(consoleError).toHaveBeenCalledTimes(isError ? 1 : 0)

      await modal().vm.$emit('cancel')
      await list.vm.$emit('add-metadata')
      expect(modal().props('active')).toBe(true)
      expect(modal().props('takenName')).toBe('')
      expect(modal().props('isError')).toBe(false)

      await modal().vm.$emit('confirm', { id: descriptor.id, name: 'Budget €' })
      await flushPromises()
      await modal().vm.$emit('cancel')
      await list.vm.$emit('edit-metadata', descriptor.id)
      expect(modal().props('active')).toBe(true)
      expect(modal().props('takenName')).toBe('')
      expect(modal().props('isError')).toBe(false)
    })

    // Zou drops an emoji from the field name: "FPS 🎬" takes the key of the
    // built-in FPS field, where the modal leaves such a name to Zou.
    test('tells a built-in field uses the name Zou refused as one, until the next opening', async () => {
      const refusal = Object.assign(buildRefusal(), {
        body: {
          message: 'Metadata descriptor name is used by a built-in field.'
        }
      })
      const descriptor = { id: 'descriptor-1', name: 'Camera' }
      const { wrapper } = await mountEntityPage(page, {
        listName,
        getters: {
          currentProduction: { ...production, descriptors: [descriptor] }
        },
        actions: { addMetadataDescriptor: () => Promise.reject(refusal) }
      })
      const list = wrapper.findComponent({ name: listName })
      const modal = () => wrapper.findComponent(AddMetadataModal)

      await list.vm.$emit('add-metadata')
      await modal().vm.$emit('confirm', { name: 'FPS 🎬' })
      await flushPromises()
      expect(modal().props('builtInName')).toBe('FPS 🎬')
      expect(modal().props('takenName')).toBe('')
      expect(modal().props('isError')).toBe(false)

      await modal().vm.$emit('cancel')
      await list.vm.$emit('edit-metadata', descriptor.id)
      expect(modal().props('active')).toBe(true)
      expect(modal().props('builtInName')).toBe('')
    })

    // The name field stays open to typing while the save runs, and the
    // modal may close and open on another column before Zou answers.
    test('tells the name sent, and leaves a later opening alone', async () => {
      const refusal = Object.assign(buildRefusal(), {
        body: { message: 'Metadata descriptor already exists.' }
      })
      let refuse
      const descriptor = { id: 'descriptor-1', name: 'Camera' }
      const { wrapper } = await mountEntityPage(page, {
        listName,
        getters: {
          currentProduction: { ...production, descriptors: [descriptor] }
        },
        actions: {
          addMetadataDescriptor: () =>
            new Promise((resolve, reject) => {
              refuse = () => reject(refusal)
            })
        }
      })
      const list = wrapper.findComponent({ name: listName })
      const modal = () => wrapper.findComponent(AddMetadataModal)

      await list.vm.$emit('add-metadata')
      const form = { name: 'Budget €' }
      await modal().vm.$emit('confirm', form)
      form.name = 'Budget € 2'
      refuse()
      await flushPromises()
      expect(modal().props('takenName')).toBe('Budget €')

      await modal().vm.$emit('confirm', { name: 'Camera' })
      await modal().vm.$emit('cancel')
      await list.vm.$emit('edit-metadata', descriptor.id)
      refuse()
      await flushPromises()
      expect(modal().props('active')).toBe(true)
      expect(modal().props('takenName')).toBe('')
    })

    test('checks a new name against the columns of the production', async () => {
      const descriptor = {
        id: 'descriptor-1',
        name: 'Camera',
        field_name: 'camera'
      }
      const { wrapper } = await mountEntityPage(page, {
        listName,
        getters: {
          currentProduction: { ...production, descriptors: [descriptor] }
        }
      })

      expect(
        wrapper.findComponent(AddMetadataModal).props('descriptors')
      ).toEqual([descriptor])
    })
  }
)

// The page writes the headers of the export and the store writes its lines.
describe.each(pages)(
  '$name page, task priority in the CSV files',
  ({ listName, page, store, type }) => {
    const entities = `${type.toLowerCase()}s`
    const validationColumns = {
      [`${type.toLowerCase()}ValidationColumns`]: ['tt-1', 'tt-2']
    }
    const taskTypes = [
      { id: 'tt-1', name: 'Rigging' },
      { id: 'tt-2', name: 'Shading' }
    ]
    const priorityDescriptor = {
      id: 'descriptor-1',
      name: 'Rigging priority',
      field_name: 'rigging_priority',
      data_type: 'string',
      departments: []
    }

    const mount = ({ descriptors = [], ...options } = {}) => {
      const getters = {
        ...validationColumns,
        currentProduction: { ...production, descriptors },
        isCurrentUserProductionManager: true,
        organisation: { hours_by_day: 8 },
        personMap: new Map(),
        [`production${type}TaskTypes`]: taskTypes,
        taskMap: new Map([
          [
            'task-1',
            { assignees: [], priority: 3, task_status_short_name: 'wip' }
          ],
          [
            'task-2',
            { assignees: [], priority: 0, task_status_short_name: 'todo' }
          ]
        ]),
        taskTypeMap: new Map(taskTypes.map(taskType => [taskType.id, taskType]))
      }
      return mountEntityPage(page, {
        listName,
        getters,
        actions: {
          [`get${type}sCsvLines`]: payload =>
            store.actions[`get${type}sCsvLines`](
              { state: validationColumns, rootGetters: getters },
              payload
            )
        },
        messages: en,
        ...options
      })
    }

    const exportRows = async options => {
      const { wrapper } = await mount(options)
      const { entries } = await exportFile(wrapper)
      const [headers, ...lines] = entries
      lines.forEach(line => expect(line).toHaveLength(headers.length))
      return lines.map(line =>
        Object.fromEntries(headers.map((header, index) => [header, line[index]]))
      )
    }

    beforeEach(() => {
      store.cache.result = []
      store.cache[entities] = [
        {
          id: 'entity-1',
          name: 'E01',
          data: { rigging_priority: 'Low' },
          validations: new Map([['tt-1', 'task-1']])
        },
        {
          id: 'entity-2',
          name: 'E02',
          data: { rigging_priority: 'High' },
          validations: new Map([['tt-2', 'task-2']])
        }
      ]
    })

    afterEach(() => {
      store.cache[entities] = []
    })

    test('exports the priority of each task under its header', async () => {
      expect(await exportRows()).toEqual([
        expect.objectContaining({
          Rigging: 'wip',
          'Rigging assignations': '',
          'Rigging priority': 3,
          Shading: '',
          'Shading assignations': '',
          'Shading priority': ''
        }),
        expect.objectContaining({
          Rigging: '',
          'Rigging assignations': '',
          'Rigging priority': '',
          Shading: 'todo',
          'Shading assignations': '',
          'Shading priority': 0
        })
      ])
    })

    test('keeps a metadata column named like a priority', async () => {
      const descriptors = [{ ...priorityDescriptor, entity_type: type }]

      expect(await exportRows({ descriptors })).toEqual([
        expect.objectContaining({
          Rigging: 'wip',
          'Rigging priority': 'Low',
          Shading: '',
          'Shading priority': ''
        }),
        expect.objectContaining({
          Rigging: '',
          'Rigging priority': 'High',
          Shading: 'todo',
          'Shading priority': 0
        })
      ])
    })

    test('exports the priority next to a column of another entity type', async () => {
      const descriptors = [{ ...priorityDescriptor, entity_type: 'Task' }]

      expect(await exportRows({ descriptors })).toEqual([
        expect.objectContaining({ 'Rigging priority': 3 }),
        expect.objectContaining({ 'Rigging priority': '' })
      ])
    })

    test.each([
      ['English', 'en', en],
      ['French', 'fr', fr.default]
    ])(
      'recognizes the priority of a file exported in %s',
      async (_, locale, messages) => {
        const { wrapper } = await mount({
          locale,
          messages,
          stubs: { BaseModal: false, ImportRenderModal: false }
        })

        const { exported, imported } = await reimportExport(wrapper)

        expect(exported).toContain('Rigging priority')
        expect(imported).toContain('Rigging priority')
        const preview = wrapper.findComponent(ImportRenderModal)
        const [, ...lines] = preview.props('parsedCsv')
        const getValues = name =>
          lines.map(line => line[imported.indexOf(name)])
        expect(getValues('Rigging priority')).toEqual(['3', ''])
        expect(getValues('Shading priority')).toEqual(['', '0'])
        const newColumns = preview.findAll('.new-column checkbox-stub')
        expect(newColumns.map(column => column.attributes('label'))).toEqual([])
        const columns = preview.findAll('col:not(.missing-optional)')
        expect(columns).toHaveLength(exported.length)
        expect(columns.filter(col => col.classes('ignored'))).toEqual([])
      }
    )

    test('names every task column in the import modal', async () => {
      const { wrapper } = await mount()

      expect(
        wrapper.findComponent(ImportModal).props('genericColumns')
      ).toEqual([
        'Metadata column name (text value)',
        'Task type name (task status name value)',
        'Task type name + comment (text value)',
        'Task type name + assignations (full names or emails, separated by commas)',
        'Task type name + priority (0 normal, 1 high, 2 very high, 3 emergency)'
      ])
    })
  }
)

describe.each(pages)('$name page, panel layout', ({ listName, page }) => {
  const icons = wrapper =>
    wrapper.findAllComponents(ButtonSimple).map(button => button.props('icon'))

  test('lays its header and its list out in panels', async () => {
    const { wrapper } = await mountEntityPage(page, { listName })

    expect(wrapper.classes()).toContain('panel-layout')
    // (the header already has a funnel, which builds a filter, and a plus)
    expect(
      wrapper.findComponent({ name: 'FiltersToggle' }).props('icon')
    ).toBe('more')
    const header = wrapper.find('.filters-panel')
    expect(header.findComponent({ name: 'SearchField' }).exists()).toBe(true)
    const panel = wrapper.find('.list-panel')
    // (a page shows its saved searches once it is loaded)
    expect(header.findComponent(SearchQueryList).exists()).toBe(false)
    expect(panel.findAllComponents(SearchQueryList)).toHaveLength(
      wrapper.findAllComponents(SearchQueryList).length
    )
    expect(panel.findComponent({ name: listName }).exists()).toBe(true)
  })

  test('groups the imports and the export of a manager in a menu', async () => {
    const { wrapper } = await mountEntityPage(page, {
      listName,
      getters: { isCurrentUserProductionManager: true }
    })
    const menu = wrapper.find('.filters-panel').findComponent(ImportExportMenu)

    expect(icons(menu)).toEqual(expect.arrayContaining(['import', 'export']))
    expect(icons(menu)).not.toContain('plus')
    expect(icons(wrapper.find('.filters-panel'))).toContain('plus')
  })

  // The hooks of the rules of .entity-filters, in app.scss.
  test('marks its header, its creation button and an open task panel', async () => {
    const { wrapper } = await mountEntityPage(page, {
      listName,
      getters: { isCurrentUserProductionManager: true }
    })
    const header = wrapper.find('.filters-panel .entity-filters')
    expect(header.classes()).not.toContain('beside-task')
    const create = header
      .findAllComponents(ButtonSimple)
      .find(button => button.classes('create-button'))
    expect(create.props('icon')).toBe('plus')
    expect(create.props('title')).toBe(create.props('text'))

    const { wrapper: withTask } = await mountEntityPage(page, {
      listName,
      getters: { nbSelectedTasks: 1 }
    })
    expect(withTask.find('.entity-filters').classes()).toContain('beside-task')
  })

  test('shows no menu to an artist', async () => {
    const { wrapper } = await mountEntityPage(page, { listName })
    expect(wrapper.findComponent(ImportExportMenu).exists()).toBe(false)
  })
})

describe.each(pages)('$name page, task panel', ({ listName, page }) => {
  // The x of the panel removes the task from the store selection only.
  test('hands a task removed from the panel to its list', async () => {
    const { wrapper, list } = await mountEntityPage(page, {
      listName,
      getters: { nbSelectedTasks: 1 }
    })
    const task = { id: 'task-1', entity_id: 'entity-1', task_type_id: 'tt-1' }

    wrapper.findComponent(TaskInfo).vm.$emit('task-removed', task)

    expect(list.unselectTask).toHaveBeenCalledWith(task)
  })
})

// The ready for column of the assets list saves a partial asset.
describe('Assets page, ready for cell', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('tells a ready for save Zou refuses, with the name of the asset', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const asset = { id: 'asset-1', name: 'Rock', full_name: 'Props / Rock' }
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      messages: { main: { cell_save_error: '"{name}" not saved.' } },
      getters: { assetMap: new Map([[asset.id, asset]]) },
      actions: {
        editAsset: () =>
          Promise.reject(buildRefusal())
      }
    })

    await wrapper
      .findComponent({ name: 'AssetList' })
      .vm.$emit('asset-changed', { id: asset.id, ready_for: 'tt-1' })
    await flushPromises()

    expect(wrapper.findComponent(ErrorText).props('text')).toBe(
      '"Props / Rock" not saved.'
    )
  })
})
