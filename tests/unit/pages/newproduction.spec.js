import { flushPromises, shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))
vi.mock('vue-router', () => ({ useRouter: () => ({ push }) }))

import errors from '@/lib/errors'
import assetTypeStore from '@/store/modules/assettypes'
import taskStatusStore from '@/store/modules/taskstatus'
import taskTypeStore from '@/store/modules/tasktypes'

import EditAssetTypeModal from '@/components/modals/EditAssetTypeModal.vue'
import EditTaskStatusModal from '@/components/modals/EditTaskStatusModal.vue'
import EditTaskTypeModal from '@/components/modals/EditTaskTypeModal.vue'
import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'
import NewProduction from '@/components/pages/production/NewProduction.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ComboboxTaskType from '@/components/widgets/ComboboxTaskType.vue'
import DateField from '@/components/widgets/DateField.vue'

import { BrokenFileReader, GoneFileReader } from '../fixtures/file-reader'
import { importModalStub } from '../fixtures/import-modal'

const buildTemplate = (fields = {}) => ({
  id: 'template-1',
  name: 'Film',
  metadata_descriptors: [],
  production_type: 'short',
  task_types: [],
  ...fields
})

const mountPage = async ({
  config = {},
  actions = {},
  commit = vi.fn(),
  dateFormat,
  getters = {},
  stubs = {}
} = {}) => {
  const store = {
    getters: {
      assetsCsvFormData: {},
      dateFormat,
      assetTaskTypes: [],
      assetTypes: [],
      productionStatus: [{ id: 'status-open' }],
      projectTemplates: [buildTemplate()],
      shotsCsvFormData: {},
      shotTaskTypes: [],
      taskStatus: [],
      ...getters
    },
    commit,
    dispatch: vi.fn((name, payload) =>
      Promise.resolve(actions[name] ? actions[name](payload) : undefined)
    )
  }
  const wrapper = shallowMount(NewProduction, {
    global: {
      config,
      provide: { store },
      stubs: {
        TextField: {
          name: 'TextField',
          template: '<input />',
          methods: { focus: () => {} }
        },
        // The import buttons sit in the steps of the timeline.
        TimelineItem: { template: '<div><slot /></div>' },
        ...stubs
      }
    }
  })
  await flushPromises()
  return wrapper
}

const buildFormData = () => {
  const formData = new FormData()
  formData.append('file', new File(['Type,Name'], 'import.csv'))
  return formData
}

// A failed request, as the API client rejects it.
const buildRequestFailure = fields => {
  const err = Object.assign(new Error('Bad Request'), fields)
  errors.markRequestFailure(err)
  return err
}

const pickTemplate = (wrapper, templateId) =>
  wrapper
    .findComponent({ name: 'ComboboxStyled' })
    .vm.$emit('update:modelValue', templateId)

const pickType = (wrapper, type) =>
  wrapper
    .findAllComponents({ name: 'ComboboxStyled' })
    .find(combo => combo.props('localeKeyPrefix') === 'productions.type.')
    .vm.$emit('update:modelValue', type)

// A template only asks for a name.
const fillForm = async wrapper => {
  await pickTemplate(wrapper, 'template-1')
  await wrapper
    .findComponent({ name: 'TextField' })
    .vm.$emit('update:modelValue', 'Movie')
}

describe('New production page, creation', () => {
  afterEach(() => {
    assetTypeStore.cache.assetTypeMap.clear()
    taskStatusStore.cache.taskStatusMap.clear()
    taskTypeStore.cache.taskTypeMap.clear()
    vi.restoreAllMocks()
    push.mockClear()
  })

  test('leaves the name of the page to the topbar', async () => {
    const wrapper = await mountPage()

    expect(wrapper.text()).not.toContain('productions.creation.new_project')
    expect(wrapper.find('h1').text()).toBe(
      'productions.creation.create_production'
    )
  })

  test('shows example dates in the date format of the user', async () => {
    const wrapper = await mountPage({ dateFormat: 'DD/MM/YYYY' })

    expect(
      wrapper.findAllComponents(DateField).map(field => field.props('placeholder'))
    ).toEqual([
      moment().format('DD/MM/YYYY'),
      moment().add(3, 'month').format('DD/MM/YYYY')
    ])
  })

  // Zou checks no length on a production name: spaces would name nothing.
  test.each([
    ['empty', ''],
    ['made of spaces', '   ']
  ])('offers no creation for a name %s', async (_, name) => {
    const newProduction = vi.fn(() => ({ id: 'production-1' }))
    const wrapper = await mountPage({ actions: { newProduction } })
    await fillForm(wrapper)
    await wrapper
      .findComponent({ name: 'TextField' })
      .vm.$emit('update:modelValue', name)

    await wrapper.find('.big-button').trigger('click')
    await flushPromises()

    expect(wrapper.find('.big-button').text()).toBe(
      'productions.creation.create_button_disabled'
    )
    expect(newProduction).not.toHaveBeenCalled()
  })

  test('creates the production without the spaces around its name', async () => {
    const newProduction = vi.fn(() => ({ id: 'production-1' }))
    const wrapper = await mountPage({ actions: { newProduction } })
    await fillForm(wrapper)
    await wrapper
      .findComponent({ name: 'TextField' })
      .vm.$emit('update:modelValue', '  Movie  ')

    await wrapper.find('.big-button').trigger('click')
    await flushPromises()

    expect(newProduction).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Movie' })
    )
  })

  test('opens the production once created', async () => {
    const wrapper = await mountPage({
      actions: { newProduction: () => ({ id: 'production-1' }) }
    })
    await fillForm(wrapper)

    await wrapper.find('.big-button').trigger('click')
    await flushPromises()

    expect(push).toHaveBeenCalledWith({
      name: 'assets',
      params: { production_id: 'production-1' }
    })
    expect(wrapper.find('.error').exists()).toBe(false)
  })

  test('says that the creation failed when Zou refuses it', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountPage({
      actions: {
        newProduction: () =>
          Promise.reject(
            buildRequestFailure({ status: 400, body: { message: 'Name taken' } })
          )
      }
    })
    await fillForm(wrapper)

    await wrapper.find('.big-button').trigger('click')
    await flushPromises()

    const error = wrapper.find('.error').text()
    expect(error).toContain('Name taken')
    expect(error).not.toContain('productions.creation.error_setup')
    expect(consoleError).toHaveBeenCalled()
  })

  // Regression: once Zou had created the production, a failure of its setup
  // still read as a failed creation, next to the button that opens it.
  test('says that the production exists when its setup fails', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const wrapper = await mountPage({
      actions: {
        newProduction: () => ({ id: 'production-1' }),
        loadContext: () =>
          Promise.reject(buildRequestFailure({ status: 502, body: {} }))
      }
    })
    await fillForm(wrapper)

    await wrapper.find('.big-button').trigger('click')
    await flushPromises()

    expect(push).not.toHaveBeenCalled()
    expect(wrapper.find('.error').text()).toContain(
      'productions.creation.error_setup'
    )
    expect(wrapper.find('.big-button').text()).toBe(
      'productions.creation.open_production'
    )
    expect(consoleError).toHaveBeenCalled()
  })

  test.each([
    ['23.976', false],
    ['0.5', false],
    ['60.5', true]
  ])('flags a %s fps as errored: %s', async (fps, errored) => {
    const wrapper = await mountPage()
    const fpsField = wrapper
      .findAllComponents({ name: 'TextField' })
      .find(
        field =>
          field.attributes('placeholder') ===
          'productions.creation.placeholder_fps'
      )
    await fpsField.vm.$emit('update:modelValue', fps)
    expect(fpsField.attributes('errored')).toBe(String(errored))
  })

  // Zou gives the production the type of its template.
  test.each([
    ['tvshow', 'episode-assets', { episode_id: 'all' }],
    ['shots', 'shots', {}]
  ])(
    'opens a %s production made from a template on its page',
    async (productionType, name, params) => {
      const wrapper = await mountPage({
        actions: {
          newProduction: () => ({
            id: 'production-1',
            production_type: productionType
          })
        }
      })
      await fillForm(wrapper)

      await wrapper.find('.big-button').trigger('click')
      await flushPromises()

      expect(push).toHaveBeenCalledWith({
        name,
        params: { production_id: 'production-1', ...params }
      })
    }
  )

  // The type hides the import step of the other entity: what was imported
  // there before the switch stays out of the production.
  test.each([
    ['assets', 1, 'uploadShotFile', [['Sequence', 'Name'], ['SQ01', 'SH01']]],
    ['shots', 0, 'uploadAssetFile', [['Type', 'Name'], ['Character', 'Hero']]]
  ])(
    'leaves out the hidden import when the production holds %s only',
    async (type, renderIndex, uploadAction, lines) => {
      const upload = vi.fn()
      const wrapper = await mountPage({
        actions: {
          newProduction: () => ({ id: 'production-1', production_type: type }),
          [uploadAction]: upload
        },
        getters: {
          projectTemplates: [buildTemplate({ production_type: type })]
        }
      })
      await wrapper
        .findAllComponents(ImportRenderModal)
        [renderIndex].vm.$emit('confirm', lines)
      await fillForm(wrapper)

      await wrapper.find('.big-button').trigger('click')
      await flushPromises()

      expect(upload).not.toHaveBeenCalled()
      expect(push).toHaveBeenCalled()
    }
  )

  // The user can leave for another production before Zou answers: the top bar
  // sets the created one from the route, once it opens.
  test('opens the production without setting it under another page', async () => {
    push.mockClear()
    const setProduction = vi.fn()
    const wrapper = await mountPage({
      actions: {
        newProduction: () => ({ id: 'production-1', production_type: 'short' }),
        setProduction
      }
    })
    await fillForm(wrapper)

    await wrapper.find('.big-button').trigger('click')
    await flushPromises()

    expect(setProduction).not.toHaveBeenCalled()
    expect(push).toHaveBeenCalledExactlyOnceWith({
      name: 'assets',
      params: { production_id: 'production-1' }
    })
  })

  // The same goes for what was picked in these steps. The form stays
  // editable while Zou creates the production.
  test.each([
    ['assets', [['Modeling', 1]], ['Props']],
    ['shots', [['Layout', 1], ['Animation', 2]], []],
    ['short', [['Modeling', 1], ['Layout', 1], ['Animation', 2]], ['Props']]
  ])(
    'sets up a production of the %s type with the picks of its steps',
    async (type, taskTypes, assetTypeIds) => {
      const modeling = { id: 'Modeling', for_entity: 'Asset' }
      const layout = { id: 'Layout', for_entity: 'Shot' }
      const animation = { id: 'Animation', for_entity: 'Shot' }
      const props = { id: 'Props', name: 'Props' }
      const wip = { id: 'WIP' }
      ;[modeling, layout, animation].forEach(taskType =>
        taskTypeStore.cache.taskTypeMap.set(taskType.id, taskType)
      )
      assetTypeStore.cache.assetTypeMap.set(props.id, props)
      taskStatusStore.cache.taskStatusMap.set(wip.id, wip)
      const addSettings = vi.fn()
      const wrapper = await mountPage({
        actions: {
          addSettingsToProduction: addSettings,
          newProduction: async ({ production_type }) => {
            await pickType(wrapper, type === 'shots' ? 'assets' : 'shots')
            return { id: 'production-1', production_type }
          }
        },
        getters: {
          assetTaskTypes: [modeling],
          assetTypes: [props],
          shotTaskTypes: [layout, animation],
          taskStatus: [wip]
        },
        stubs: { draggable: { template: '<div><slot name="header" /></div>' } }
      })
      const pick = (component, index, value) =>
        wrapper
          .findAllComponents(component)
          [index].vm.$emit('update:modelValue', value)
      await pick({ name: 'TextField' }, 0, 'Movie')
      await pick(DateField, 0, new Date(2030, 0, 7))
      await pick(DateField, 1, new Date(2030, 5, 28))
      await pick(ComboboxTaskType, 1, layout.id)
      await pick(ComboboxTaskType, 1, animation.id)
      await pick(ComboboxTaskType, 0, modeling.id)
      await pick(ComboboxStatus, 0, wip.id)
      await pick(Combobox, 0, props.id)
      await pickType(wrapper, type)

      await wrapper.find('.big-button').trigger('click')
      await flushPromises()

      expect(addSettings).toHaveBeenCalledExactlyOnceWith({
        production: { id: 'production-1', production_type: type },
        taskTypes: taskTypes.map(([taskTypeId, priority]) => ({
          taskTypeId,
          priority
        })),
        taskStatusIds: ['WIP'],
        assetTypeIds
      })
    }
  )
})

describe('New production page, import steps', () => {
  const buildSteps = steps =>
    steps.map(([kind, step], index) => ({
      button: `productions.creation.import_${kind}_button`,
      step,
      isLast: index === steps.length - 1
    }))

  const mountWithTemplate = fields =>
    mountPage({
      getters: { projectTemplates: [buildTemplate(fields)] },
      stubs: {
        TimelineItem: {
          name: 'TimelineItem',
          props: { isLast: Boolean, step: Number },
          template: '<div><slot /></div>'
        }
      }
    })

  const getSteps = wrapper =>
    wrapper
      .findAllComponents({ name: 'TimelineItem' })
      .filter(item => item.find('.import-button').exists())
      .map(item => ({ button: item.text(), ...item.props() }))

  test.each([
    ['short', [['assets', 8], ['shots', 9]], [['assets', 3], ['shots', 4]]],
    ['assets', [['assets', 7]], [['assets', 3]]],
    ['shots', [['shots', 6]], [['shots', 3]]]
  ])(
    'follow the %s type, from the form then from a template',
    async (type, formSteps, templateSteps) => {
      const wrapper = await mountWithTemplate({ production_type: type })

      await pickType(wrapper, type)
      expect(getSteps(wrapper)).toEqual(buildSteps(formSteps))

      await pickType(wrapper, type === 'shots' ? 'assets' : 'shots')
      await pickTemplate(wrapper, 'template-1')
      expect(getSteps(wrapper)).toEqual(buildSteps(templateSteps))
    }
  )

  // Zou then creates a short film.
  test('show both imports for a template that has no type', async () => {
    const wrapper = await mountWithTemplate({ production_type: null })
    await pickType(wrapper, 'shots')

    await pickTemplate(wrapper, 'template-1')

    expect(getSteps(wrapper)).toEqual(
      buildSteps([
        ['assets', 3],
        ['shots', 4]
      ])
    )
  })
})

describe('New production page, CSV import', () => {
  afterEach(() => {
    taskTypeStore.cache.taskTypeMap.clear()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    push.mockClear()
  })

  // The store keeps one file per entity type, for every page: an import made
  // in another production during the creation takes the place of the last one.
  test('sends its own files after imports made elsewhere', async () => {
    const stored = {}
    const sent = {}
    const wrapper = await mountPage({
      commit: (mutation, formData) => {
        stored[mutation] = formData
      },
      actions: {
        newProduction: () => {
          stored.ASSET_CSV_FILE_SELECTED = buildFormData()
          return { id: 'production-1', production_type: 'short' }
        },
        uploadAssetFile: () => {
          sent.assets = stored.ASSET_CSV_FILE_SELECTED.get('file')
          stored.SHOT_CSV_FILE_SELECTED = buildFormData()
        },
        uploadShotFile: () => {
          sent.shots = stored.SHOT_CSV_FILE_SELECTED.get('file')
        }
      }
    })
    await fillForm(wrapper)
    const [assetsPreview, shotsPreview] =
      wrapper.findAllComponents(ImportRenderModal)
    await assetsPreview.vm.$emit('confirm', [['Name'], ['Hero']])
    await shotsPreview.vm.$emit('confirm', [['Name'], ['SH010']])

    await wrapper.find('.big-button').trigger('click')
    await flushPromises()

    expect(await sent.assets.text()).toBe('"Name"\n"Hero"')
    expect(await sent.shots.text()).toBe('"Name"\n"SH010"')
  })

  describe.each([
    [
      'assets',
      0,
      'import-assets-modal',
      'uploadAssetFile',
      'errorImportingAssets'
    ],
    ['shots', 1, 'import-shots-modal', 'uploadShotFile', 'errorImportingShots']
  ])('of the %s', (kind, buttonIndex, ref, uploadAction, errorKey) => {
    const openImportModal = async wrapper => {
      await wrapper.findAll('.import-button')[buttonIndex].trigger('click')
      return () => wrapper.findComponent({ ref })
    }

    // The headers of the preview for a file that has these ones.
    const importHeaders = async (wrapper, headers) => {
      await wrapper
        .findAllComponents(ImportModal)
        [buttonIndex].vm.$emit('confirm', headers.join(';'), 'text')
      await flushPromises()
      return wrapper
        .findAllComponents(ImportRenderModal)
        [buttonIndex].props('parsedCsv')[0]
    }

    const createWithImport = async wrapper => {
      await fillForm(wrapper)
      await wrapper
        .findAllComponents(ImportRenderModal)
        [buttonIndex].vm.$emit('confirm', [['Name'], ['Hero']])
      await wrapper.find('.big-button').trigger('click')
      await flushPromises()
    }

    test('sends the file to the production it created', async () => {
      const created = { id: 'production-1', production_type: 'short' }
      const upload = vi.fn()
      const wrapper = await mountPage({
        actions: { newProduction: () => created, [uploadAction]: upload }
      })

      await createWithImport(wrapper)

      expect(upload.mock.calls).toEqual([[{ production: created }]])
    })

    test('shows the error of a file the browser cannot read', async () => {
      vi.stubGlobal('FileReader', GoneFileReader)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const wrapper = await mountPage()
      const modal = await openImportModal(wrapper)

      await modal().vm.$emit('confirm', buildFormData(), 'file')
      await flushPromises()

      expect(modal().props()).toMatchObject({
        active: true,
        isError: true,
        isLoading: false
      })
      // The page's own errors say the production was created.
      expect(wrapper.find('.error').exists()).toBe(false)
      expect(console.error).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'NotFoundError' })
      )
    })

    test('opens again without the error of an unreadable file', async () => {
      vi.stubGlobal('FileReader', GoneFileReader)
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const wrapper = await mountPage()
      const modal = await openImportModal(wrapper)
      await modal().vm.$emit('confirm', buildFormData(), 'file')
      await flushPromises()

      await modal().vm.$emit('cancel')
      await openImportModal(wrapper)

      expect(modal().props()).toMatchObject({ active: true, isError: false })
    })

    test('offers every column Zou reads for the task types picked', async () => {
      const taskType = { id: 'task-type-1', name: 'Rigging' }
      taskTypeStore.cache.taskTypeMap.set(taskType.id, taskType)
      const wrapper = await mountPage({
        getters: { assetTaskTypes: [taskType], shotTaskTypes: [taskType] },
        stubs: { draggable: { template: '<div><slot name="header" /></div>' } }
      })
      const getColumns = () =>
        wrapper.findAllComponents(ImportRenderModal)[buttonIndex].props('columns')
      const columns = getColumns()

      await wrapper
        .findAllComponents(ComboboxTaskType)
        [buttonIndex].vm.$emit('update:modelValue', taskType.id)

      expect(getColumns()).toEqual([
        ...columns,
        'Rigging',
        'Rigging comment',
        'Rigging assignations',
        'Rigging priority'
      ])
    })

    describe('with a template', () => {
      const { entityType, label, others, parent, requiredValues, taskTypes } = {
        assets: {
          entityType: 'Asset',
          label: 'assets.fields.description',
          others: 'shotTaskTypes',
          parent: 'Type',
          requiredValues: [],
          taskTypes: 'assetTaskTypes'
        },
        shots: {
          entityType: 'Shot',
          label: 'shots.fields.description',
          others: 'assetTaskTypes',
          parent: 'Sequence',
          requiredValues: ['Episode', 'Sequence', 'Name'],
          taskTypes: 'shotTaskTypes'
        }
      }[kind]
      const rigging = { id: 'task-type-1', name: 'Rigging' }

      const mountWithTemplates = projectTemplates =>
        mountPage({
          getters: {
            [others]: [{ id: 'task-type-3', name: 'Layout' }],
            // Zou imports the archived task types of a template too.
            [taskTypes]: [
              rigging,
              { id: 'task-type-2', name: 'Modeling', archived: true }
            ],
            projectTemplates
          },
          stubs: { draggable: { template: '<div><slot name="header" /></div>' } }
        })

      const getPreviewProps = wrapper =>
        wrapper.findAllComponents(ImportRenderModal)[buttonIndex].props()

      test('offers its columns, not the task types picked before', async () => {
        taskTypeStore.cache.taskTypeMap.set(rigging.id, rigging)
        const wrapper = await mountWithTemplates([
          buildTemplate({
            metadata_descriptors: [
              { entity_type: entityType, name: 'Difficulty' },
              // The name of a column that every production has.
              { entity_type: entityType, name: 'Description' },
              // Zou drops a column without a name, or with the name of a
              // built-in field.
              { entity_type: entityType, name: null },
              { entity_type: entityType, name: 'Handle In' },
              { entity_type: 'Edit', name: 'Reel' }
            ],
            task_types: ['task-type-2', 'task-type-3']
          })
        ])
        const { columns } = getPreviewProps(wrapper)
        await wrapper
          .findAllComponents(ComboboxTaskType)
          [buttonIndex].vm.$emit('update:modelValue', rigging.id)
        const { columns: pickedColumns } = getPreviewProps(wrapper)

        await pickTemplate(wrapper, 'template-1')
        expect(getPreviewProps(wrapper).columns).toEqual([
          ...columns,
          'Difficulty',
          'Modeling',
          'Modeling comment',
          'Modeling assignations',
          'Modeling priority'
        ])

        await pickTemplate(wrapper, null)
        expect(getPreviewProps(wrapper).columns).toEqual(pickedColumns)
      })

      test('asks for the episode in a TV show only', async () => {
        const wrapper = await mountWithTemplates([
          buildTemplate(),
          buildTemplate({ id: 'template-2', production_type: 'tvshow' })
        ])

        await pickTemplate(wrapper, 'template-2')
        expect(getPreviewProps(wrapper)).toMatchObject({
          columns: expect.arrayContaining(['Episode']),
          dataMatchers: ['Episode', parent, 'Name'],
          requiredValues
        })

        await pickTemplate(wrapper, 'template-1')
        expect(getPreviewProps(wrapper).dataMatchers).toEqual([parent, 'Name'])
      })

      test('keeps the header of a column of its own named like a label', async () => {
        const wrapper = await mountWithTemplates([
          buildTemplate({
            metadata_descriptors: [{ entity_type: entityType, name: label }]
          })
        ])
        await pickTemplate(wrapper, 'template-1')

        expect(await importHeaders(wrapper, [label])).toEqual([label])

        await pickTemplate(wrapper, null)
        expect(await importHeaders(wrapper, [label])).toEqual(['Description'])
      })

      test('goes on with a template that Zou sent without its content', async () => {
        const wrapper = await mountWithTemplates([
          buildTemplate({ metadata_descriptors: null, task_types: undefined })
        ])
        const { columns } = getPreviewProps(wrapper)

        await pickTemplate(wrapper, 'template-1')

        expect(getPreviewProps(wrapper).columns).toEqual(columns)
      })
    })

    // An export writes the labels of the user's language, here their keys.
    test('reads a file exported in the language of the user', async () => {
      const wrapper = await mountPage()
      const columns = {
        assets: {
          'assets.fields.type': 'Type',
          'assets.fields.name': 'Name',
          'assets.fields.description': 'Description',
          'assets.fields.ready_for': 'Ready for',
          'shots.fields.resolution': 'Resolution',
          'assets.fields.time_spent': 'assets.fields.time_spent'
        },
        shots: {
          'shots.fields.sequence': 'Sequence',
          'shots.fields.name': 'Name',
          'shots.fields.description': 'Description',
          'main.frames': 'Frames',
          'main.frame_in': 'Frame In',
          'main.frame_out': 'Frame Out',
          'main.fps': 'FPS',
          'shots.fields.resolution': 'Resolution',
          'shots.fields.time_spent': 'shots.fields.time_spent'
        }
      }[kind]

      expect(await importHeaders(wrapper, Object.keys(columns))).toEqual(
        Object.values(columns)
      )
    })

    test('names every task column among the columns to import', async () => {
      const wrapper = await mountPage()
      expect(
        wrapper
          .findAllComponents(ImportModal)
          [buttonIndex].props('genericColumns')
      ).toEqual([
        'metadata_column_name => text value',
        'task_type_name => task_status_name',
        'task_type_name comment => comment text',
        'task_type_name assignations => full names or emails, separated by commas',
        'task_type_name priority => 0 (normal) to 3 (emergency)'
      ])
    })

    // The import modal opens on them to edit them; a new import starts
    // empty.
    test('takes pasted data back from their preview', async () => {
      const wrapper = await mountPage({
        stubs: { ImportModal: importModalStub }
      })
      const modal = await openImportModal(wrapper)

      await modal().vm.$emit('confirm', 'Name\nHero', 'text')
      await flushPromises()
      const preview = wrapper.findAllComponents(ImportRenderModal)[buttonIndex]
      expect(preview.props('isPasted')).toBe(true)

      await preview.vm.$emit('reupload')
      expect(modal().props()).toMatchObject({
        active: true,
        pastedData: 'Name\nHero'
      })

      await modal().vm.$emit('cancel')
      await openImportModal(wrapper)
      expect(modal().props('pastedData')).toBe('')
    })

    test('stays on the page with the reason of a refused upload', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const loadContext = vi.fn()
      const wrapper = await mountPage({
        actions: {
          loadContext,
          newProduction: () => ({ id: 'production-1' }),
          [uploadAction]: () =>
            Promise.reject(
              buildRequestFailure({
                status: 400,
                body: {
                  message: "A columns is missing: 'Name'",
                  imported_rows: 2
                }
              })
            )
        }
      })

      await createWithImport(wrapper)

      expect(push).not.toHaveBeenCalled()
      expect(loadContext).toHaveBeenCalled()
      const error = wrapper.find('.error').text()
      expect(error).toContain(`productions.creation.${errorKey}`)
      expect(error).toContain("A columns is missing: 'Name'")
      expect(error).toContain('main.csv.error_imported_rows')
    })

    test('shows no detail of a server failure', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const wrapper = await mountPage({
        actions: {
          newProduction: () => ({ id: 'production-1' }),
          [uploadAction]: () =>
            Promise.reject(
              buildRequestFailure({
                status: 500,
                body: { message: 'Internal Server Error' }
              })
            )
        }
      })

      await createWithImport(wrapper)

      const error = wrapper.find('.error').text()
      expect(error).toContain(`productions.creation.${errorKey}`)
      expect(error).not.toContain('Internal Server Error')
    })

    test('says that a timed out upload goes on in the background', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const wrapper = await mountPage({
        actions: {
          newProduction: () => ({ id: 'production-1' }),
          [uploadAction]: () =>
            Promise.reject(buildRequestFailure({ isTimeout: true, body: '' }))
        }
      })

      await createWithImport(wrapper)

      expect(push).not.toHaveBeenCalled()
      expect(wrapper.find('.error').text()).toContain('main.csv.error_timeout')
    })

    test('keeps the create button while the upload runs', async () => {
      const wrapper = await mountPage({
        actions: {
          newProduction: () => ({ id: 'production-1' }),
          [uploadAction]: () => new Promise(() => {})
        }
      })

      await createWithImport(wrapper)

      expect(wrapper.find('.big-button').text()).toBe(
        'productions.creation.create_button'
      )
    })

    test('opens the created production instead of creating another one', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const newProduction = vi.fn(() => ({ id: 'production-1' }))
      const wrapper = await mountPage({
        actions: {
          newProduction,
          [uploadAction]: () =>
            Promise.reject(buildRequestFailure({ status: 400, body: {} }))
        }
      })
      await createWithImport(wrapper)
      // A file picked now would never be uploaded.
      wrapper
        .findAll('.import-button')
        .forEach(button => expect(button.attributes('disabled')).toBeDefined())

      const button = wrapper.find('.big-button')
      expect(button.text()).toBe('productions.creation.open_production')
      await button.trigger('click')
      await flushPromises()

      expect(newProduction).toHaveBeenCalledTimes(1)
      expect(push).toHaveBeenCalledWith({
        name: 'assets',
        params: { production_id: 'production-1' }
      })
    })

    // The form stays editable while Zou creates the production.
    test('uploads the import whatever template the form picks since', async () => {
      const upload = vi.fn()
      const wrapper = await mountPage({
        actions: {
          newProduction: async () => {
            await pickTemplate(wrapper, 'template-2')
            return { id: 'production-1', production_type: 'short' }
          },
          [uploadAction]: upload
        },
        getters: {
          projectTemplates: [
            buildTemplate(),
            buildTemplate({
              id: 'template-2',
              production_type: kind === 'assets' ? 'shots' : 'assets'
            })
          ]
        }
      })

      await createWithImport(wrapper)

      expect(upload).toHaveBeenCalledOnce()
    })

    // The form stays editable once the production exists.
    test('opens the created production on its page whatever the form says since', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const wrapper = await mountPage({
        actions: {
          newProduction: () => ({
            id: 'production-1',
            production_type: 'tvshow'
          }),
          [uploadAction]: () =>
            Promise.reject(buildRequestFailure({ status: 400, body: {} }))
        }
      })
      await createWithImport(wrapper)
      await wrapper
        .findComponent({ name: 'ComboboxStyled' })
        .vm.$emit('update:modelValue', '')
      await wrapper
        .findAllComponents({ name: 'ComboboxStyled' })
        .find(combo => combo.props('localeKeyPrefix') === 'productions.type.')
        .vm.$emit('update:modelValue', 'shots')

      await wrapper.find('.big-button').trigger('click')
      await flushPromises()

      expect(push).toHaveBeenCalledWith({
        name: 'episode-assets',
        params: { production_id: 'production-1', episode_id: 'all' }
      })
    })

    test('leaves a bug of the upload to the error handler', async () => {
      const errorHandler = vi.fn()
      const wrapper = await mountPage({
        config: { errorHandler },
        actions: {
          newProduction: () => ({ id: 'production-1' }),
          [uploadAction]: () => Promise.reject(new TypeError('boom'))
        }
      })

      await createWithImport(wrapper)

      expect(push).not.toHaveBeenCalled()
      expect(errorHandler).toHaveBeenCalledWith(
        expect.any(TypeError),
        expect.anything(),
        expect.anything()
      )
    })

    // The page tells the failed upload of a creation on its own: the import
    // modal says that the file could not be read.
    test('keeps the error of a failed upload out of the import modal', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const wrapper = await mountPage({
        actions: {
          newProduction: () => ({ id: 'production-1' }),
          [uploadAction]: () =>
            Promise.reject(buildRequestFailure({ status: 400, body: {} }))
        }
      })

      await createWithImport(wrapper)

      expect(wrapper.find('.error').exists()).toBe(true)
      expect(wrapper.findComponent({ ref }).props('isError')).toBe(false)
    })

    test('releases the modal on a bug, left to the error handler', async () => {
      vi.stubGlobal('FileReader', BrokenFileReader)
      const errorHandler = vi.fn()
      const wrapper = await mountPage({ config: { errorHandler } })
      const modal = await openImportModal(wrapper)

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
})

// Zou reads the frames under other names too, and this page used to ask for
// Nb Frames.
test('New production page, reads the frames of a shot under every name', async () => {
  const wrapper = await mountPage()
  const importModal = wrapper.findAllComponents(ImportModal)[1]

  expect(importModal.props('optionalColumns')).toEqual([
    'Description',
    'Frames',
    'Frame In',
    'Frame Out',
    'FPS',
    'Resolution'
  ])

  await importModal.vm.$emit('confirm', 'Nb Frames;In;Out', 'text')
  await flushPromises()

  expect(
    wrapper.findAllComponents(ImportRenderModal)[1].props('parsedCsv')
  ).toEqual([['Frames', 'Frame In', 'Frame Out']])
})

describe('New production page, library modals', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  // Regression: the page kept the error of a failed save, so the next opening
  // of the modal showed it on an empty form. A save failing after Cancel must
  // not show either. The asset and shot steps each have a task type button.
  test.each([
    [
      'asset task type',
      'task_types.add_task_type_to_library',
      0,
      { forEntity: 'Asset' },
      EditTaskTypeModal,
      'newTaskType'
    ],
    [
      'shot task type',
      'task_types.add_task_type_to_library',
      1,
      { forEntity: 'Shot' },
      EditTaskTypeModal,
      'newTaskType'
    ],
    [
      'task status',
      'task_status.add_task_status_to_library',
      0,
      {},
      EditTaskStatusModal,
      'newTaskStatus'
    ],
    [
      'asset type',
      'asset_types.add_asset_type_to_library',
      0,
      {},
      EditAssetTypeModal,
      'newAssetType'
    ]
  ])(
    'opens the %s modal without the error of a save failed after Cancel',
    async (kind, label, index, openedProps, Modal, action) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      let failSave
      const wrapper = await mountPage({
        actions: {
          [action]: () =>
            new Promise((resolve, reject) => {
              failSave = reject
            })
        },
        // The task type buttons sit in the header of the step lists.
        stubs: { draggable: { template: '<div><slot name="header" /></div>' } }
      })
      const open = () =>
        wrapper
          .findAll('button')
          .filter(button => button.text() === label)
          [index].trigger('click')
      const modal = () => wrapper.findComponent(Modal)
      await open()
      modal().vm.$emit('confirm', { name: 'Layout' })
      await modal().vm.$emit('cancel')
      failSave(new Error('Bad Request'))
      await flushPromises()
      expect(modal().props()).toMatchObject({ active: false, isError: true })

      await open()

      expect(modal().props()).toMatchObject({
        active: true,
        isError: false,
        ...openedProps
      })
      expect(console.error).toHaveBeenCalled()
    }
  )
})
