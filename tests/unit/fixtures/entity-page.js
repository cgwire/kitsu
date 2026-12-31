import { flushPromises, shallowMount } from '@vue/test-utils'
import { reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import { createMemoryHistory, createRouter } from 'vue-router'

import ImportModal from '@/components/modals/ImportModal.vue'
import ImportRenderModal from '@/components/modals/ImportRenderModal.vue'

import { exportFile } from './csv-export'
import { importModalStub } from './import-modal'

export const production = {
  id: 'production-1',
  name: 'Production',
  descriptors: [],
  task_types: []
}

export const allVisible = {
  isStatsVisible: true,
  isTaskListVisible: true,
  isTaskPanelVisible: true,
  isTaskTypeVisible: () => true
}

const neutralValue = name => {
  if (name.endsWith('Map') || name.startsWith('selected')) return new Map()
  if (name === 'clientAccess') return allVisible
  if (name.startsWith('is')) return false
  if (name.startsWith('nb') || name.endsWith('ScrollPosition')) return 0
  if (name.endsWith('SearchText')) return ''
  if (name.endsWith('FilledColumns') || name.endsWith('FormData')) return {}
  if (name.endsWith('LoadingKey')) return `${production.id}/`
  if (name === 'currentProduction') return production
  if (name === 'currentEpisode' || name === 'currentSection') return null
  if (name === 'user') return { departments: [] }
  return []
}

// The store answers every getter with a neutral value unless the test
// provides one, and routes the actions to the given mocks.
const buildStore = (getters, actions) => ({
  getters: new Proxy(getters, {
    has: () => true,
    get: (target, name) =>
      typeof name !== 'string' || name in target
        ? target[name]
        : neutralValue(name)
  }),
  commit: vi.fn(),
  dispatch: vi.fn((name, payload) =>
    Promise.resolve(actions[name] ? actions[name](payload) : undefined)
  )
})

// The search field and the list are driven through refs: their stubs carry
// the methods the page calls. The search value is readable from the test.
const buildSearchFieldStub = () => {
  const state = { value: '' }
  return {
    state,
    stub: {
      name: 'SearchField',
      props: { canSave: { type: Boolean, default: false } },
      template: '<div />',
      methods: {
        getValue: () => state.value,
        setValue: value => {
          state.value = value
        },
        focus: () => {}
      }
    }
  }
}

// The thumbnails modal is driven through a ref too: its stub records the
// entities the page marks while their previews upload.
export const buildAddThumbnailsModalStub = () => ({
  name: 'AddThumbnailsModal',
  props: { isError: Boolean, isLoading: Boolean },
  template: '<div />',
  methods: { markLoading: vi.fn(), markUploaded: vi.fn() }
})

export const mountEntityPage = async (
  page,
  {
    listName,
    config = {},
    getters = {},
    actions = {},
    props = {},
    query = {},
    stubs = {},
    // The script reads these, the template keeps the key mock.
    locale = 'en',
    messages = {},
    // isVisible() reads the computed style, which a detached tree lacks.
    attachTo
  }
) => {
  const store = buildStore(getters, actions)
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { template: '<div />' } }]
  })
  await router.push({ path: '/', query })
  const i18n = createI18n({
    legacy: false,
    locale,
    messages: { [locale]: messages },
    missingWarn: false,
    fallbackWarn: false
  })
  const searchField = buildSearchFieldStub()
  const list = {
    name: listName,
    props: {
      departmentFilter: { type: Array, default: () => [] },
      isError: { type: Boolean, default: false },
      isLoading: { type: Boolean, default: false },
      validationColumns: { type: Array, default: () => [] }
    },
    template: '<div />',
    methods: {
      setScrollPosition: vi.fn(),
      selectTaskFromQuery: vi.fn(),
      unselectTask: vi.fn()
    }
  }
  const wrapper = shallowMount(page, {
    attachTo,
    props,
    global: {
      config,
      mocks: { $store: store },
      plugins: [router, i18n],
      provide: { store },
      stubs: {
        ImportModal: importModalStub,
        // the layout and the menu render the slots the page fills
        ImportExportMenu: false,
        PanelLayout: false,
        SearchField: searchField.stub,
        [listName]: list,
        ...stubs
      }
    }
  })
  await flushPromises()
  return {
    wrapper,
    store,
    router,
    searchField: searchField.state,
    list: list.methods,
    dispatched: name =>
      store.dispatch.mock.calls.filter(([action]) => action === name)
  }
}

// Exports the list, then imports the exported file back as is: returns the
// headers of the file and the ones the import preview gets.
export const reimportExport = async wrapper => {
  const { entries, file } = await exportFile(wrapper)
  await wrapper.findComponent(ImportModal).vm.$emit('confirm', file, 'text')
  await flushPromises()
  return {
    exported: entries[0],
    imported: wrapper.findComponent(ImportRenderModal).props('parsedCsv')[0]
  }
}

// Zou refuses the column the preview asks to create.
export const refusedColumn = Object.assign(new Error('Bad Request'), {
  body: { message: 'Metadata descriptor already exists.' }
})

// Confirms the import preview with a Tape column to create: returns the
// props of the preview once the page answered.
export const confirmWithNewColumn = async (wrapper, lines) => {
  const preview = wrapper.findComponent(ImportRenderModal)
  preview.vm.$emit('confirm', lines, false, [
    { name: 'Tape', data_type: 'string', values: [] }
  ])
  await flushPromises()
  return preview.props()
}

// Imports two columns to create, and switches the production while the first
// one is created: returns the production each request goes to, and the loads
// made after the switch. The store creates a column in the current production
// by default.
export const switchProductionDuringImport = async (
  page,
  { getters = {}, lines, listName, uploadAction }
) => {
  const storeGetters = reactive({ currentProduction: production, ...getters })
  const targets = []
  let createFirstColumn
  const { wrapper, store } = await mountEntityPage(page, {
    listName,
    getters: storeGetters,
    actions: {
      addMetadataDescriptor: ({ projectId }) => {
        targets.push(projectId ?? storeGetters.currentProduction.id)
        return createFirstColumn
          ? undefined
          : new Promise(resolve => {
              createFirstColumn = resolve
            })
      },
      [uploadAction]: ({ production }) => {
        targets.push(production.id)
      }
    }
  })
  const preview = wrapper.findComponent(ImportRenderModal)
  preview.vm.$emit('confirm', lines, false, [
    { name: 'Tape', data_type: 'string', values: [] },
    { name: 'Lens', data_type: 'string', values: [] }
  ])
  await flushPromises()

  storeGetters.currentProduction = { ...production, id: 'production-2' }
  await flushPromises()
  store.dispatch.mockClear()
  createFirstColumn()
  await flushPromises()

  return {
    loads: store.dispatch.mock.calls
      .map(([action]) => action)
      .filter(action => action.startsWith('load')),
    targets
  }
}

// Previews pasted data, then goes back from the preview: returns what the
// preview offered and the data the import modal opens on.
export const pasteThenGoBack = async (wrapper, data) => {
  const importModal = wrapper.findComponent(ImportModal)
  const preview = wrapper.findComponent(ImportRenderModal)
  importModal.vm.$emit('confirm', data, 'text')
  await flushPromises()
  const isPasted = preview.props('isPasted')
  preview.vm.$emit('reupload')
  await flushPromises()
  return {
    isPasted,
    isOpen: importModal.props('active'),
    pastedData: importModal.props('pastedData')
  }
}
