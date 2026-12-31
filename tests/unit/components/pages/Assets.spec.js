import { flushPromises } from '@vue/test-utils'
import { reactive } from 'vue'

vi.mock('@/store', () => ({ default: {} }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import ConfirmModal from '@/components/modals/ConfirmModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditAssetModal from '@/components/modals/EditAssetModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import Assets from '@/components/pages/Assets.vue'
import ButtonSimple from '@/components/widgets/ButtonSimple.vue'
import ComboboxDepartment from '@/components/widgets/ComboboxDepartment.vue'
import en from '@/locales/en'
import fr from '@/locales/fr.json'

import {
  allVisible,
  buildAddThumbnailsModalStub,
  confirmWithNewColumn,
  mountEntityPage,
  pasteThenGoBack,
  production,
  refusedColumn,
  reimportExport,
  switchProductionDuringImport
} from '../../fixtures/entity-page'
import { BrokenFileReader, GoneFileReader } from '../../fixtures/file-reader'
import { buildSearchQueryListStub } from '../../fixtures/search-query-list'

// Two assets with their tasks in the store: the page decides on mount
// whether their scope (episode) is the displayed one.
const asset = id => ({
  id,
  project_id: production.id,
  validations: new Map([['task-type-1', 'task-1']])
})
const assetMap = new Map([
  ['asset-1', asset('asset-1')],
  ['asset-2', asset('asset-2')]
])

const mountPage = async getters => {
  const page = await mountEntityPage(Assets, {
    listName: 'AssetList',
    getters: { assetMap, assetValidationColumns: ['task-type-1'], ...getters }
  })
  await flushPromises()
  return page.dispatched('loadAssets')
}

describe('Assets page, reload of another episode', () => {
  test('reloads when the store holds another episode', async () => {
    const loads = await mountPage({
      isTVShow: true,
      currentEpisode: { id: 'ep-b' },
      assetsLoadingKey: `${production.id}/ep-a`
    })

    expect(loads).toHaveLength(1)
  })

  test('reloads when the store holds the production-wide dataset', async () => {
    const loads = await mountPage({
      isTVShow: true,
      currentEpisode: { id: 'ep-a' },
      assetsLoadingKey: `${production.id}/all`
    })

    expect(loads).toHaveLength(1)
  })

  test('does not reload when the store holds the displayed episode', async () => {
    const loads = await mountPage({
      isTVShow: true,
      currentEpisode: { id: 'ep-a' },
      assetsLoadingKey: `${production.id}/ep-a`
    })

    expect(loads).toHaveLength(0)
  })

  test.each(['all', 'main'])(
    'does not reload the %s pseudo-episode already loaded',
    async episodeId => {
      const loads = await mountPage({
        isTVShow: true,
        currentEpisode: { id: episodeId },
        assetsLoadingKey: `${production.id}/${episodeId}`
      })

      expect(loads).toHaveLength(0)
    }
  )

  test('does not reload on a production without episodes', async () => {
    const loads = await mountPage({
      currentEpisode: { id: 'ep-a' },
      assetsLoadingKey: `${production.id}/`
    })

    expect(loads).toHaveLength(0)
  })
})

describe('Assets page, restore', () => {
  test('shows the error of a failed restore in its modal', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      actions: { restoreAsset: () => Promise.reject(new Error('down')) }
    })
    await flushPromises()
    await wrapper
      .findComponent({ name: 'AssetList' })
      .vm.$emit('restore-clicked', { id: 'asset-1', name: 'Tree' })
    const modal = () => wrapper.findComponent(ConfirmModal)
    expect(modal().props('confirmButtonText')).toBe('row_actions.restore')

    await modal().vm.$emit('confirm')
    await flushPromises()

    expect(modal().props('isError')).toBe(true)
  })
})

describe('Assets page, CSV import', () => {
  // The import modal opens on them to edit them.
  test('takes pasted data back from their preview', async () => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { assetMap }
    })

    expect(await pasteThenGoBack(wrapper, 'Type;Name\nProps;Hammer')).toEqual({
      isPasted: true,
      isOpen: true,
      pastedData: 'Type;Name\nProps;Hammer'
    })
  })

  // The rows of the real preview: a grayed one is an asset the import leaves
  // alone.
  const previewGrayedLines = async (getters, data) => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters,
      stubs: { BaseModal: false, ImportRenderModal: false }
    })
    await wrapper.findComponent(ImportModal).vm.$emit('confirm', data, 'text')
    await flushPromises()
    return wrapper
      .findComponent(ImportRenderModal)
      .findAll('tbody tr')
      .map(row => row.classes('disabled'))
  }

  // Zou looks for the assets of the production only: it creates this one.
  test('previews a line that names a library asset as a new asset', async () => {
    const assetMap = new Map([
      ['a1', { id: 'a1', asset_type_name: 'Props', name: 'Table' }],
      [
        'a2',
        { id: 'a2', asset_type_name: 'Props', name: 'Chair', shared: true }
      ]
    ])

    expect(
      await previewGrayedLines(
        { assetMap },
        'Type;Name;Description\nProps;Table;\nProps;Chair;'
      )
    ).toEqual([true, false])
  })

  describe('of a TV show', () => {
    const buildAsset = (id, name, episode_id) => [
      id,
      { id, asset_type_name: 'Props', episode_id, name }
    ]
    const getters = {
      assetMap: new Map([
        buildAsset('a1', 'Sword', 'ep1'),
        buildAsset('a2', 'Table', ''),
        // Its episode is not loaded.
        buildAsset('a3', 'Lamp', 'ep2')
      ]),
      episodeMap: new Map([['ep1', { id: 'ep1', name: 'E01' }]]),
      isTVShow: true
    }

    // The export writes MP for the main pack, and Zou reads a blank cell the
    // same way.
    test.each([
      ['E01;Props;Sword', true],
      ['MP;Props;Table', true],
      [';Props;Table', true],
      ['E01;Props;Table', false],
      ['MP;Props;Sword', false],
      [';Props;Sword', false],
      ['MP;Props;Lamp', false],
      ['ep2;Props;Lamp', false]
    ])('tells whether the asset of %s exists', async (line, exists) => {
      expect(
        await previewGrayedLines(getters, `Episode;Type;Name\n${line}`)
      ).toEqual([exists])
    })

    test('reads a line that stops before its episode as a blank cell', async () => {
      expect(
        await previewGrayedLines(
          getters,
          'Type;Name;Episode\nProps;Table\nProps;Sword\nProps;Sword;E01'
        )
      ).toEqual([true, false, true])
    })

    // Zou then looks for the asset in every episode.
    test('finds the assets of a file without episodes', async () => {
      expect(
        await previewGrayedLines(
          getters,
          'Type;Name\nProps;Sword\nProps;Table\nProps;Chair'
        )
      ).toEqual([true, true, false])
    })
  })

  test('creates the columns the preview ticks before the upload', async () => {
    const { wrapper, dispatched } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { assetMap },
      actions: { addMetadataDescriptor: () => Promise.reject(refusedColumn) }
    })

    const props = await confirmWithNewColumn(wrapper, [
      ['Type', 'Name', 'Tape'],
      ['Character', 'Ray', 'A001']
    ])

    expect(props.canCreateColumns).toBe(true)
    expect(props.entityType).toBe('Asset')
    expect(props.reservedColumns).toContain('Ready for')
    expect(dispatched('addMetadataDescriptor')[0][1]).toMatchObject({
      name: 'Tape',
      entity_type: 'Asset'
    })
    expect(dispatched('uploadAssetFile')).toEqual([])
    expect(props.columnError).toEqual({ name: 'Tape', error: refusedColumn })
  })

  test('sends a whole import to the production it started in', async () => {
    const { loads, targets } = await switchProductionDuringImport(Assets, {
      listName: 'AssetList',
      getters: { assetMap },
      lines: [
        ['Type', 'Name', 'Tape', 'Lens'],
        ['Character', 'Ray', 'A001', '35']
      ],
      uploadAction: 'uploadAssetFile'
    })

    expect(targets).toEqual([production.id, production.id, production.id])
    // The list on screen is the one of the other production.
    expect(loads).toEqual([])
  })
})

describe('Assets page, thumbnails import', () => {
  test('opens the modal and marks each asset while its preview uploads', async () => {
    const modalStub = buildAddThumbnailsModalStub()
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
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
      { task: { id: 'task-1', entity_id: 'asset-1' } }
    ])
    await flushPromises()

    expect(modalStub.methods.markLoading).toHaveBeenCalledWith('asset-1')
    expect(modalStub.methods.markUploaded).toHaveBeenCalledWith('asset-1')
  })

  test('uploads each thumbnail as the only file of its comment', async () => {
    const commentTaskWithPreview = vi.fn(() => ({
      preview: { id: 'preview-1' }
    }))
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { isCurrentUserProductionManager: true },
      actions: { commentTaskWithPreview },
      stubs: { AddThumbnailsModal: buildAddThumbnailsModalStub() }
    })
    const form = {
      task: { id: 'task-1', entity_id: 'asset-1', task_status_id: 'status-1' }
    }

    await wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('icon') === 'import-files')
      .vm.$emit('click')
    await wrapper
      .findComponent({ name: 'AddThumbnailsModal' })
      .vm.$emit('confirm', [form])
    await flushPromises()

    expect(commentTaskWithPreview).toHaveBeenCalledWith(
      expect.objectContaining({ taskId: 'task-1', forms: [form] })
    )
  })
})

describe('Assets page, CSV import', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const openImportModal = async () => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { isCurrentUserProductionManager: true }
    })
    await wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('icon') === 'import')
      .vm.$emit('click')
    return { wrapper, modal: () => wrapper.findComponent(ImportModal) }
  }

  const buildFormData = () => {
    const formData = new FormData()
    formData.append('file', new File(['Type,Name'], 'import.csv'))
    return formData
  }

  // Zou reads the English names only: it drops a translated column without
  // a word.
  test('keeps the names Zou reads for the optional columns', async () => {
    const getters = reactive({
      currentProduction: production,
      isCurrentUserProductionManager: true
    })
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters
    })

    getters.currentProduction = { ...production, id: 'production-2' }
    await flushPromises()

    expect(wrapper.findComponent(ImportModal).props('optionalColumns')).toEqual(
      ['Description', 'Ready for', 'Resolution']
    )
  })

  test('leaves the ready for column out of a paper production', async () => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { isPaperProduction: true }
    })

    expect(wrapper.findComponent(ImportModal).props('optionalColumns')).toEqual(
      ['Description', 'Resolution']
    )
  })

  // The export writes the labels of the language of the user.
  test('imports back a file exported in the language of the user', async () => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: {
        assetValidationColumns: [],
        isAssetResolution: true,
        isCurrentUserProductionManager: true
      },
      actions: { getAssetsCsvLines: () => [] },
      locale: 'fr',
      messages: fr.default
    })

    const { exported, imported } = await reimportExport(wrapper)

    const { assets, shots } = fr.default
    expect(exported).toEqual([
      assets.fields.type,
      assets.fields.name,
      assets.fields.description,
      assets.fields.ready_for,
      shots.fields.resolution
    ])
    expect(imported).toEqual([
      'Type',
      'Name',
      'Description',
      'Ready for',
      'Resolution'
    ])
  })

  test('shows the error of a file the browser cannot read', async () => {
    vi.stubGlobal('FileReader', GoneFileReader)
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { modal } = await openImportModal()

    await modal().vm.$emit('confirm', buildFormData(), 'file')
    await flushPromises()

    expect(modal().props()).toMatchObject({
      active: true,
      isError: true,
      isLoading: false
    })
  })

  test('releases the modal on a bug, left to the error handler', async () => {
    vi.stubGlobal('FileReader', BrokenFileReader)
    const { wrapper, modal } = await openImportModal()
    const errorHandler = vi.fn()
    wrapper.vm.$.appContext.config.errorHandler = errorHandler

    await modal().vm.$emit('confirm', buildFormData(), 'file')
    await flushPromises()

    expect(modal().props()).toMatchObject({ isError: true, isLoading: false })
    expect(errorHandler).toHaveBeenCalledWith(
      expect.any(TypeError),
      expect.anything(),
      expect.anything()
    )
  })
})

describe('Assets page, department filter', () => {
  // The page saves the selected department as a preference.
  afterEach(() => localStorage.clear())

  test('hands the selected department to the list', async () => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { departments: [{ id: 'department-1', name: 'Modeling' }] }
    })

    await wrapper
      .findComponent(ComboboxDepartment)
      .vm.$emit('update:modelValue', 'department-1')
    await flushPromises()

    expect(
      wrapper.findComponent({ name: 'AssetList' }).props('departmentFilter')
    ).toEqual(['department-1'])
  })
})

describe('Assets page, edit modal messages', () => {
  afterEach(() => vi.restoreAllMocks())

  // The real modal: a confirm and stay calls its focusName.
  const mountModal = async actions => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { isCurrentUserProductionManager: true },
      actions,
      stubs: { EditAssetModal: false }
    })
    const newButton = wrapper
      .findAllComponents(ButtonSimple)
      .find(button => button.props('icon') === 'plus')
    return { newButton, modal: () => wrapper.findComponent(EditAssetModal) }
  }

  // Close keeps the messages of the last save: opening drops them.
  test('opens without the error of a past failed creation', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { newButton, modal } = await mountModal({
      newAsset: () => Promise.reject(new Error('down'))
    })

    await newButton.vm.$emit('click')
    await modal().vm.$emit('confirm', { name: 'Hero' })
    await flushPromises()
    expect(modal().props('isError')).toBe(true)

    await modal().vm.$emit('cancel')
    await newButton.vm.$emit('click')

    expect(modal().props('active')).toBe(true)
    expect(modal().props('isError')).toBe(false)
  })

  test('opens without the success of a past confirm and stay', async () => {
    const { newButton, modal } = await mountModal()

    await newButton.vm.$emit('click')
    await modal().vm.$emit('confirm-and-stay', { name: 'Hero' })
    await flushPromises()
    expect(modal().props('isSuccess')).toBe(true)

    await modal().vm.$emit('cancel')
    await newButton.vm.$emit('click')

    expect(modal().props('active')).toBe(true)
    expect(modal().props('isSuccess')).toBe(false)
  })
})

describe('Assets page, client access', () => {
  const hideTaskTypeAndPanel = {
    clientAccess: {
      ...allVisible,
      isTaskPanelVisible: false,
      isTaskTypeVisible: id => id !== 'task-type-1'
    }
  }

  test('drops the hidden task type columns', async () => {
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { assetValidationColumns: ['task-type-1', 'task-type-2'] }
    })
    expect(
      wrapper.findComponent({ name: 'AssetList' }).props('validationColumns')
    ).toEqual(['task-type-1', 'task-type-2'])

    const client = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: {
        assetValidationColumns: ['task-type-1', 'task-type-2'],
        ...hideTaskTypeAndPanel
      }
    })
    expect(
      client.wrapper.findComponent({ name: 'AssetList' }).props(
        'validationColumns'
      )
    ).toEqual(['task-type-2'])
  })

  test('keeps the side panel closed when the task panel is hidden', async () => {
    const open = { nbSelectedTasks: 1 }
    const shown = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: open,
      attachTo: document.body
    })
    expect(shown.wrapper.find('.side-column').exists()).toBe(true)
    shown.wrapper.unmount()

    const hidden = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { ...open, ...hideTaskTypeAndPanel },
      attachTo: document.body
    })
    expect(hidden.wrapper.find('.side-column').exists()).toBe(false)
    hidden.wrapper.unmount()
  })
})

describe('Assets page, saved searches', () => {
  test('opens the search filter modal on Save', async () => {
    const SearchQueryList = buildSearchQueryListStub()
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { assetMap, assetValidationColumns: ['task-type-1'] },
      stubs: { SearchQueryList }
    })

    wrapper.findComponent({ name: 'SearchField' }).vm.$emit('save', 'props')

    expect(SearchQueryList.methods.addSearch).toHaveBeenCalledWith('props')
  })
})

describe('Assets page, column delete', () => {
  test('names the assets in its confirmation', async () => {
    const { wrapper } = await mountEntityPage(Assets, { listName: 'AssetList' })

    await wrapper
      .findComponent({ name: 'AssetList' })
      .vm.$emit('delete-metadata', 'descriptor-1')

    const texts = wrapper
      .findAllComponents(DeleteModal)
      .filter(modal => modal.props('active'))
      .map(modal => modal.props('text'))
    expect(texts).toEqual(['productions.metadata.delete_asset_text'])
    // The $t mock echoes the key: en.js must hold it.
    expect(en.productions.metadata.delete_asset_text).toEqual(expect.any(String))
  })
})

describe('Assets page, deleted rows', () => {
  // The store groups on the parent only: the deleted rows of the last parent
  // follow its kept ones in the same group, and need a header of their own.
  test('hands the deleted rows of a group to the list apart', async () => {
    const kept = { id: 'kept', asset_type_id: 'p1' }
    const deleted = { id: 'deleted', asset_type_id: 'p1', canceled: true }
    const { wrapper } = await mountEntityPage(Assets, {
      listName: 'AssetList',
      getters: { displayedAssetsByType: [[kept, deleted]] }
    })
    await flushPromises()

    // The stub of the list declares no such prop: it lands in its attrs.
    expect(
      wrapper.findComponent({ name: 'AssetList' }).vm.$attrs['displayed-assets']
    ).toEqual([[kept], [deleted]])
  })
})
