import {
  enableAutoUnmount,
  flushPromises,
  shallowMount
} from '@vue/test-utils'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'

// Importing the page transitively pulls in the root store: stub it so no Vuex
// store is built.
vi.mock('@/store', () => ({ default: {} }))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: key => key }) }))

import { markRequestFailure } from '@/lib/errors'
import assetsStore from '@/store/modules/assets'

import AddPreviewModal from '@/components/modals/AddPreviewModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditConceptFolderModal from '@/components/modals/EditConceptFolderModal.vue'
import Concepts from '@/components/pages/Concepts.vue'
import Combobox from '@/components/widgets/Combobox.vue'
import ComboboxStatus from '@/components/widgets/ComboboxStatus.vue'
import ConceptCard from '@/components/widgets/ConceptCard.vue'
import ConceptFolderTile from '@/components/widgets/ConceptFolderTile.vue'
import PeopleField from '@/components/widgets/PeopleField.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/productions/:production_id/concepts',
      name: 'concepts',
      component: Concepts
    },
    { path: '/other', name: 'other', component: { template: '<div />' } }
  ]
})

const buildConcept = (id, createdBy = 'person-1', links = []) => ({
  id,
  created_at: '2026-09-01',
  created_by: createdBy,
  entity_concept_links: links,
  tasks: [{ id: `task-${id}`, task_status_id: 'status-todo' }]
})

// A concept whose creation stopped after the entity has no task.
const buildTasklessConcept = id => ({ ...buildConcept(id), tasks: [] })

// The API client reports the failures of its requests, and marks them.
const buildRequestFailure = message => {
  const failure = new Error(message)
  markRequestFailure(failure)
  return failure
}

const savedSearch = {
  id: 'search-1',
  name: 'By Ada',
  search_query: 'publisher=person-2'
}

const mountPage = async ({
  concepts = [],
  dispatch = vi.fn(() => Promise.resolve()),
  folders = [],
  isManager = true,
  people = [],
  query = {},
  selection = [],
  stubs = {}
} = {}) => {
  const handlers = {}
  const socket = {
    on: vi.fn((event, handler) => {
      handlers[event] = handler
    }),
    off: vi.fn()
  }
  const store = createStore({
    state: {
      previewFileStatuses: new Map(),
      production: { id: 'production-1', name: 'Wing It' },
      selection,
      shownPreview: '',
      uploadProgress: {}
    },
    getters: {
      concepts: () => concepts,
      conceptFolders: () => folders,
      isCurrentUserManager: () => isManager,
      isCurrentUserSupervisor: () => false,
      currentProduction: state => state.production,
      isTVShow: () => true,
      personMap: () => new Map(people.map(person => [person.id, person])),
      previewFileIdToShow: state => state.shownPreview,
      previewFileStatusMap: state => state.previewFileStatuses,
      uploadProgress: state => state.uploadProgress,
      selectedConcepts: state =>
        new Map(state.selection.map(concept => [concept.id, concept])),
      conceptsSearchFilterGroups: () => [],
      conceptsSearchQueries: () => [savedSearch],
      taskStatusMap: () => new Map()
    }
  })
  store.dispatch = dispatch
  store.commit = vi.fn()
  await router.push({ path: '/productions/production-1/concepts', query })
  await router.isReady()
  const wrapper = shallowMount(Concepts, {
    global: {
      plugins: [store, router],
      config: { globalProperties: { $socket: socket } },
      stubs: { PanelLayout: false, ...stubs }
    }
  })
  await flushPromises()
  return { dispatch, handlers, socket, store, wrapper }
}

// The page follows the query and writes to it: pages left mounted by the
// previous tests would fight the one under test over the shared router.
enableAutoUnmount(afterEach)

describe('Concepts page', () => {
  // The concepts route carries no episode: moving the store to the all
  // pseudo-episode leaked into the topbar and the next section link.
  test('loads every asset without moving the current episode', async () => {
    const { dispatch } = await mountPage()

    expect(dispatch).toHaveBeenCalledWith('loadAssets', { all: true })
    expect(dispatch).toHaveBeenCalledWith('loadConcepts')
    expect(dispatch).not.toHaveBeenCalledWith(
      'setCurrentEpisode',
      expect.anything()
    )
  })

  test('commits a status change received from the server', async () => {
    const concept = buildConcept('concept-1')
    const { handlers, store } = await mountPage({ concepts: [concept] })

    handlers['task:status-changed']({
      task_id: 'task-concept-1',
      new_task_status_id: 'status-done'
    })

    expect(store.commit).toHaveBeenCalledWith('UPDATE_TASK', {
      task: concept.tasks[0],
      taskStatusId: 'status-done'
    })
  })

  // Zou sends the status changes of every task of the studio.
  test('follows the status changes past a concept without task', async () => {
    const concept = buildConcept('concept-1')
    const { handlers, store } = await mountPage({
      concepts: [buildTasklessConcept('concept-0'), concept]
    })

    handlers['task:status-changed']({
      task_id: 'task-shot-1',
      new_task_status_id: 'status-done'
    })
    handlers['task:status-changed']({
      task_id: 'task-concept-1',
      new_task_status_id: 'status-done'
    })

    expect(
      store.commit.mock.calls.filter(([type]) => type === 'UPDATE_TASK')
    ).toEqual([
      ['UPDATE_TASK', { task: concept.tasks[0], taskStatusId: 'status-done' }]
    ])
  })

  test('selects the concept whose card is clicked', async () => {
    const concept = buildConcept('concept-1')
    const { dispatch, wrapper } = await mountPage({ concepts: [concept] })

    wrapper.findComponent(ConceptCard).vm.$emit('click', { ctrlKey: false })
    await flushPromises()

    expect(dispatch).toHaveBeenCalledWith(
      'addSelectedConcepts',
      new Map([[concept.id, concept]])
    )
  })

  // The card is the button: a focusable row around it doubled every stop.
  test('leaves a single tab stop per concept', async () => {
    const { wrapper } = await mountPage({
      concepts: [buildConcept('concept-1')]
    })

    expect(wrapper.find('.item').attributes('tabindex')).toBeUndefined()
  })

  describe('multiple selection', () => {
    const stubs = {
      TaskInfo: { template: '<div class="task-panel"><slot name="selection" /></div>' }
    }

    test('shows the selected concepts in the side panel', async () => {
      const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
      const { wrapper } = await mountPage({
        concepts,
        selection: concepts,
        stubs
      })

      const cards = wrapper.find('.task-panel').findAllComponents(ConceptCard)
      expect(cards.map(card => card.props('concept'))).toEqual(concepts)
      expect(cards.every(card => card.props('compact'))).toBe(true)
    })

    test('opens the side drawer on a selection and closes it on demand', async () => {
      const concepts = [buildConcept('concept-1')]
      const closed = await mountPage({ concepts, stubs })
      expect(closed.wrapper.find('.drawer-backdrop').classes()).not.toContain(
        'is-open'
      )
      // the drawer of the layout: a sheet on a phone
      const closedLayout = closed.wrapper.find('.panel-layout')
      expect(closedLayout.classes()).toContain('side-drawer')
      // up to landscape tablets: the empty panel took a third of them
      expect(closedLayout.classes()).toContain('wide-drawer')
      expect(closedLayout.classes()).not.toContain('side-focused')

      const { dispatch, wrapper } = await mountPage({
        concepts,
        selection: concepts,
        stubs
      })
      expect(wrapper.find('.drawer-backdrop').classes()).toContain('is-open')
      expect(wrapper.find('.panel-layout').classes()).toContain('side-focused')

      await wrapper.find('.drawer-backdrop').trigger('click')
      expect(dispatch).toHaveBeenCalledWith('clearSelectedConcepts')

      // a phone drawer hides its backdrop: the cross of the side panels
      dispatch.mockClear()
      await wrapper
        .find('.side-column')
        .findComponent({ name: 'SidePanelClose' })
        .trigger('click')
      expect(dispatch).toHaveBeenCalledWith('clearSelectedConcepts')
    })

    test('marks the selected cards in the list', async () => {
      const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
      const { wrapper } = await mountPage({
        concepts,
        selection: [concepts[1]],
        stubs
      })

      const cards = wrapper.find('.items').findAllComponents(ConceptCard)
      expect(cards.map(card => card.props('selected'))).toEqual([false, true])
    })

    test('drops from the selection the concept clicked in the panel', async () => {
      const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
      const { dispatch, wrapper } = await mountPage({
        concepts,
        selection: concepts,
        stubs
      })

      wrapper
        .find('.task-panel')
        .findAllComponents(ConceptCard)[0]
        .vm.$emit('click', {})
      await flushPromises()

      expect(dispatch).toHaveBeenCalledWith(
        'addSelectedConcepts',
        new Map([['concept-2', concepts[1]]])
      )
    })
  })

  describe('folders', () => {
    const folders = [{ id: 'folder-1', name: 'Sets' }]
    const buildConcepts = () => [
      buildConcept('concept-root'),
      { ...buildConcept('concept-set', 'person-2'), parent_id: 'folder-1' }
    ]
    const stubs = {
      RouterLink: { props: ['to'], template: '<a><slot /></a>' }
    }
    const openFolder = { query: { folder: 'folder-1' } }

    const shownConcepts = wrapper =>
      wrapper
        .findAllComponents(ConceptCard)
        .map(card => card.props('concept').id)

    test('loads the folders of the production', async () => {
      const { dispatch } = await mountPage()

      expect(dispatch).toHaveBeenCalledWith('loadConceptFolders')
    })

    test('shows the folders and the unsorted concepts at the root', async () => {
      const { wrapper } = await mountPage({
        concepts: buildConcepts(),
        folders,
        stubs
      })

      expect(shownConcepts(wrapper)).toEqual(['concept-root'])
      const tiles = wrapper.findAllComponents(ConceptFolderTile)
      expect(tiles.map(tile => tile.props())).toEqual([
        { count: 1, highlighted: false, name: 'Sets' }
      ])
    })

    test('shows the folders even without any unsorted concept', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcepts()[1]],
        folders,
        stubs
      })

      expect(wrapper.findAllComponents(ConceptFolderTile)).toHaveLength(1)
      expect(wrapper.find('.empty-concepts').exists()).toBe(false)
    })

    test('keeps the root of the path on display outside any folder', async () => {
      const { wrapper } = await mountPage({ isManager: false, stubs })

      expect(wrapper.find('.folder-path').text()).toBe('concepts.title/')
    })

    test('shows the concepts of the open folder', async () => {
      const { wrapper } = await mountPage({
        concepts: buildConcepts(),
        folders,
        stubs,
        ...openFolder
      })

      expect(shownConcepts(wrapper)).toEqual(['concept-set'])
      expect(wrapper.findComponent(ConceptFolderTile).exists()).toBe(false)
      expect(wrapper.find('.folder-path').text()).toBe('concepts.title/Sets')
    })

    test('counts in a folder the concepts matching the filters', async () => {
      const people = [{ id: 'person-1' }, { id: 'person-2' }]
      const { wrapper } = await mountPage({
        concepts: buildConcepts(),
        folders,
        people,
        stubs
      })

      wrapper
        .findComponent(PeopleField)
        .vm.$emit('update:modelValue', people[0])
      await flushPromises()

      expect(wrapper.findComponent(ConceptFolderTile).props('count')).toBe(0)
    })

    test('drops the selection when another folder opens', async () => {
      const { dispatch, wrapper } = await mountPage({
        concepts: buildConcepts(),
        folders,
        stubs
      })
      dispatch.mockClear()

      await router.push(openFolder)
      await flushPromises()

      expect(dispatch).toHaveBeenCalledWith('clearSelectedConcepts')
      expect(shownConcepts(wrapper)).toEqual(['concept-set'])
    })

    test('adds the new concepts to the open folder', async () => {
      const { dispatch, wrapper } = await mountPage({
        concepts: buildConcepts(),
        folders,
        stubs,
        ...openFolder
      })
      const forms = [new FormData()]

      wrapper.findComponent(AddPreviewModal).vm.$emit('confirm', forms)
      await flushPromises()

      expect(dispatch).toHaveBeenCalledWith('newConcept', {
        form: forms[0],
        parentId: 'folder-1',
        production: expect.objectContaining({ id: 'production-1' })
      })
    })

    test('offers the new folder in the folder bar, at the root only', async () => {
      const root = await mountPage({ folders, stubs })
      expect(root.wrapper.find('.folder-bar .new-folder').exists()).toBe(true)
      // The sort sits with the filters: nothing pushes it to the right.
      expect(root.wrapper.find('.filters .right').exists()).toBe(false)

      const folder = await mountPage({ folders, stubs, ...openFolder })
      expect(folder.wrapper.find('.new-folder').exists()).toBe(false)
    })

    test('creates a folder', async () => {
      const { dispatch, wrapper } = await mountPage({ folders, stubs })
      const modal = wrapper.findComponent(EditConceptFolderModal)

      await wrapper.find('.new-folder').trigger('click')
      expect(modal.props('active')).toBe(true)
      modal.vm.$emit('confirm', 'Characters')
      await flushPromises()

      expect(dispatch).toHaveBeenCalledWith('newConceptFolder', 'Characters')
      expect(modal.props('active')).toBe(false)
    })

    test('renames the open folder', async () => {
      const { dispatch, wrapper } = await mountPage({
        folders,
        stubs,
        ...openFolder
      })
      const modal = wrapper.findComponent(EditConceptFolderModal)

      await wrapper.find('.rename-folder').trigger('click')
      expect(modal.props('folderToEdit')).toEqual(folders[0])
      modal.vm.$emit('confirm', 'Environments')
      await flushPromises()

      expect(dispatch).toHaveBeenCalledWith('editConceptFolder', {
        id: 'folder-1',
        name: 'Environments'
      })
    })

    test('keeps the modal open when a folder cannot be saved', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { dispatch, wrapper } = await mountPage({ folders, stubs })
      const modal = wrapper.findComponent(EditConceptFolderModal)
      await wrapper.find('.new-folder').trigger('click')
      dispatch.mockRejectedValueOnce(new Error('network'))

      modal.vm.$emit('confirm', 'Characters')
      await flushPromises()

      expect(modal.props('active')).toBe(true)
      expect(modal.props('isError')).toBe(true)
    })

    test('deletes the open folder and goes back to the root', async () => {
      const { dispatch, wrapper } = await mountPage({
        folders,
        stubs,
        ...openFolder
      })

      await wrapper.find('.delete-folder').trigger('click')
      wrapper.findComponent(DeleteModal).vm.$emit('confirm')
      await flushPromises()

      expect(dispatch).toHaveBeenCalledWith('deleteConceptFolder', folders[0])
      expect(router.currentRoute.value.query.folder).toBeUndefined()
    })

    test('leaves the folder management to managers and supervisors', async () => {
      const root = await mountPage({ folders, isManager: false, stubs })
      expect(root.wrapper.find('.new-folder').exists()).toBe(false)

      const folder = await mountPage({
        folders,
        isManager: false,
        stubs,
        ...openFolder
      })
      expect(folder.wrapper.find('.rename-folder').exists()).toBe(false)
      expect(folder.wrapper.find('.delete-folder').exists()).toBe(false)
    })
  })

  describe('drag and drop to a folder', () => {
    const folders = [{ id: 'folder-1', name: 'Sets' }]
    const stubs = {
      RouterLink: { props: ['to'], template: '<a><slot /></a>' }
    }
    const dataTransfer = () => ({ setData: vi.fn(), types: ['text/plain'] })

    const mountWithCards = (options = {}) =>
      mountPage({
        concepts: [buildConcept('concept-1'), buildConcept('concept-2')],
        folders,
        stubs,
        ...options
      })

    const dragCardTo = async (wrapper, cardIndex, target) => {
      const transfer = dataTransfer()
      await wrapper
        .findAll('.item')
        [cardIndex].trigger('dragstart', { dataTransfer: transfer })
      await target.trigger('dragover', { dataTransfer: transfer })
      await target.trigger('drop', { dataTransfer: transfer })
      await flushPromises()
    }

    test('lets managers drag the cards', async () => {
      const manager = await mountWithCards()
      expect(manager.wrapper.find('.item').attributes('draggable')).toBe(
        'true'
      )

      const artist = await mountWithCards({ isManager: false })
      expect(artist.wrapper.find('.item').attributes('draggable')).toBe(
        'false'
      )
    })

    test('moves the dragged selection to the folder it is dropped on', async () => {
      const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
      const { dispatch, wrapper } = await mountWithCards({
        concepts,
        selection: concepts
      })

      await dragCardTo(wrapper, 0, wrapper.find('.folders li'))

      expect(dispatch).toHaveBeenCalledWith('moveConcepts', {
        conceptIds: ['concept-1', 'concept-2'],
        folderId: 'folder-1'
      })
      expect(dispatch).toHaveBeenCalledWith('clearSelectedConcepts')
    })

    test('drags a card outside the selection on its own', async () => {
      const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
      const { dispatch, wrapper } = await mountWithCards({
        concepts,
        selection: [concepts[1]]
      })

      await dragCardTo(wrapper, 0, wrapper.find('.folders li'))

      expect(dispatch).toHaveBeenCalledWith('moveConcepts', {
        conceptIds: ['concept-1'],
        folderId: 'folder-1'
      })
    })

    test('moves a card dropped on the Concepts root out of its folder', async () => {
      const concept = { ...buildConcept('concept-1'), parent_id: 'folder-1' }
      const { dispatch, wrapper } = await mountWithCards({
        concepts: [concept],
        query: { folder: 'folder-1' }
      })

      await dragCardTo(wrapper, 0, wrapper.find('.folder-path a'))

      expect(dispatch).toHaveBeenCalledWith('moveConcepts', {
        conceptIds: ['concept-1'],
        folderId: null
      })
    })

    test('keeps the file drop zone out of a card drag', async () => {
      const { wrapper } = await mountWithCards()
      const transfer = dataTransfer()

      await wrapper.find('.item').trigger('dragstart', { dataTransfer: transfer })
      await wrapper.find('.concepts').trigger('dragover', { dataTransfer: transfer })

      expect(wrapper.find('.drop-mask').exists()).toBe(false)
    })
  })

  describe('asset filters', () => {
    const buildAsset = (id, name, type) => ({
      id,
      name,
      full_name: `${type} / ${name}`,
      asset_type_id: `type-${type}`,
      asset_type_name: type
    })
    const assets = [
      buildAsset('asset-tree', 'Tree', 'Props'),
      buildAsset('asset-rock', 'Rock', 'Props'),
      buildAsset('asset-hall', 'Hall', 'Sets'),
      buildAsset('asset-unused', 'Unused', 'Characters')
    ]

    // The automatic stub does not carry the props vue-multiselect declares
    // through a mixin.
    const AssetFilter = {
      name: 'AssetFilter',
      props: ['modelValue', 'options'],
      template: '<div />'
    }

    const mountWithLinks = () =>
      mountPage({
        concepts: [
          buildConcept('concept-tree', 'person-1', ['asset-tree']),
          buildConcept('concept-both', 'person-1', ['asset-rock', 'asset-hall']),
          buildConcept('concept-free')
        ],
        stubs: { 'vue-multiselect': AssetFilter }
      })

    const typeFilter = wrapper =>
      wrapper
        .findAllComponents(Combobox)
        .find(
          combobox => combobox.props('label') === 'concepts.fields.asset_type'
        )
    const assetFilter = wrapper => wrapper.findComponent(AssetFilter)

    const pick = async (filter, value) => {
      filter.vm.$emit('update:modelValue', value)
      await flushPromises()
    }
    const shownConcepts = wrapper =>
      wrapper
        .findAllComponents(ConceptCard)
        .map(card => card.props('concept').id)
        .sort()
    const optionNames = filter =>
      filter.props('options').map(option => option.label ?? option.name)

    beforeEach(() => {
      assets.forEach(asset => assetsStore.cache.assetMap.set(asset.id, asset))
    })

    afterEach(() => {
      assetsStore.cache.assetMap.clear()
    })

    test('offers the types and the assets a concept is linked to', async () => {
      const { wrapper } = await mountWithLinks()

      expect(optionNames(typeFilter(wrapper))).toEqual([
        'main.all',
        'Props',
        'Sets'
      ])
      expect(optionNames(assetFilter(wrapper))).toEqual([
        'main.all',
        'concepts.actions.empty',
        'Props / Rock',
        'Props / Tree',
        'Sets / Hall'
      ])
    })

    test('keeps the concepts linked to an asset of the chosen type', async () => {
      const { wrapper } = await mountWithLinks()

      await pick(typeFilter(wrapper), 'type-Sets')

      expect(shownConcepts(wrapper)).toEqual(['concept-both'])
    })

    test('keeps the concepts linked to the chosen asset', async () => {
      const { wrapper } = await mountWithLinks()

      await pick(assetFilter(wrapper), { id: 'asset-tree' })

      expect(shownConcepts(wrapper)).toEqual(['concept-tree'])
    })

    test('keeps the concepts without any link', async () => {
      const { wrapper } = await mountWithLinks()

      await pick(assetFilter(wrapper), { id: 'none' })

      expect(shownConcepts(wrapper)).toEqual(['concept-free'])
    })

    test('narrows the assets to the chosen type', async () => {
      const { wrapper } = await mountWithLinks()

      await pick(typeFilter(wrapper), 'type-Props')

      expect(optionNames(assetFilter(wrapper))).toEqual([
        'main.all',
        'Rock',
        'Tree'
      ])
    })

    test('drops the chosen asset when the type changes to another one', async () => {
      const { wrapper } = await mountWithLinks()
      await pick(assetFilter(wrapper), { id: 'asset-hall' })

      await pick(typeFilter(wrapper), 'type-Props')

      expect(assetFilter(wrapper).props('modelValue').id).toBe('')
      expect(shownConcepts(wrapper)).toEqual(['concept-both', 'concept-tree'])
    })
  })

  test('accepts dropped files when there is no concept yet', async () => {
    const { wrapper } = await mountPage()

    await wrapper.find('.empty-concepts').trigger('dragover')

    expect(wrapper.find('.drop-mask').exists()).toBe(true)
  })

  describe('upload', () => {
    // Resolved by hand to watch the page between two files.
    const mountUploading = async (names = ['a.png', 'b.png']) => {
      const pending = []
      const dispatch = vi.fn(action =>
        action === 'newConcept'
          ? new Promise((resolve, reject) => pending.push({ resolve, reject }))
          : Promise.resolve()
      )
      const page = await mountPage({ dispatch })
      const modal = page.wrapper.findComponent(AddPreviewModal)
      await page.wrapper.find('.add-concepts').trigger('click')
      modal.vm.$emit('confirm', names.map(buildForm))
      await flushPromises()
      return { ...page, modal, pending }
    }
    const buildForm = name => {
      const form = new FormData()
      form.append('file', new File(['pixels'], name))
      return form
    }
    const barWidth = wrapper =>
      wrapper.find('.upload-bar .fill').attributes('style')
    const isAddDisabled = wrapper =>
      wrapper.findComponent('.add-concepts').props('disabled')
    const settle = async (upload, outcome = 'resolve') => {
      upload[outcome](buildRequestFailure('offline'))
      await flushPromises()
    }

    test('closes the modal and reports the progress file by file', async () => {
      const { modal, pending, store, wrapper } = await mountUploading()
      const status = () => wrapper.find('.upload-status')

      expect(modal.props('active')).toBe(false)
      expect(status().text()).toContain('0 / 2')
      expect(status().find('.upload-file').text()).toBe('a.png')
      expect(barWidth(wrapper)).toContain('width: 0%')
      expect(isAddDisabled(wrapper)).toBe(true)

      // The bar follows the bytes of the file being sent, and never steps
      // back when the store forgets them at the end of that file.
      store.state.uploadProgress = { 'a.png': 50 }
      await flushPromises()
      expect(barWidth(wrapper)).toContain('width: 25%')
      store.state.uploadProgress = {}
      await flushPromises()
      expect(barWidth(wrapper)).toContain('width: 25%')

      // One file at a time: the second waits for the first.
      expect(pending).toHaveLength(1)
      await settle(pending[0])
      expect(status().text()).toContain('1 / 2')
      expect(status().find('.upload-file').text()).toBe('b.png')
      expect(barWidth(wrapper)).toContain('width: 50%')

      await settle(pending[1])
      expect(status().exists()).toBe(false)
      expect(isAddDisabled(wrapper)).toBe(false)
    })

    test('sends every file to the production it started in', async () => {
      const { dispatch, pending, store } = await mountUploading()

      store.state.production = { id: 'production-2', name: 'Other' }
      await settle(pending[0])
      await settle(pending[1])

      expect(
        dispatch.mock.calls
          .filter(([action]) => action === 'newConcept')
          .map(([, { production }]) => production.id)
      ).toEqual(['production-1', 'production-1'])
    })

    test('tells how far a failed upload went, until dismissed', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { pending, wrapper } = await mountUploading()

      await settle(pending[0])
      await settle(pending[1], 'reject')

      const status = wrapper.find('.upload-status')
      expect(status.classes()).toContain('is-error')
      expect(status.text()).toContain('concepts.add_concept_error')
      expect(status.text()).toContain('1 / 2')
      expect(isAddDisabled(wrapper)).toBe(false)

      await status.find('.dismiss-upload').trigger('click')
      expect(wrapper.find('.upload-status').exists()).toBe(false)
    })

    // Deleted by a colleague: nothing failed, and the next files have their
    // own concepts.
    test('goes on when the comment of a concept is deleted during its upload', async () => {
      const consoleError = vi.spyOn(console, 'error')
      const { dispatch, pending, wrapper } = await mountUploading([
        'a.png',
        'b.png',
        'c.png'
      ])
      const errorHandler = vi.fn()
      wrapper.vm.$.appContext.config.errorHandler = errorHandler
      await settle(pending[0])

      pending[1].reject(
        Object.assign(new Error('Aborted'), { isPublicationCancelled: true })
      )
      await flushPromises()

      const status = () => wrapper.find('.upload-status')
      expect(pending).toHaveLength(3)
      expect(dispatch).toHaveBeenLastCalledWith('newConcept', {
        form: expect.any(FormData),
        parentId: null,
        production: expect.objectContaining({ id: 'production-1' })
      })
      expect(status().classes()).not.toContain('is-error')
      expect(status().text()).toContain('1 / 3')
      expect(status().find('.upload-file').text()).toBe('c.png')
      expect(status().find('.dismiss-upload').exists()).toBe(false)

      // Zou keeps the concept, without its picture: the bar names the file
      // until dismissed.
      await settle(pending[2])
      expect(status().classes()).not.toContain('is-error')
      expect(status().text()).toContain('concepts.upload_cancelled')
      expect(status().text()).toContain('2 / 3')
      expect(status().find('.upload-file').text()).toBe('b.png')
      expect(isAddDisabled(wrapper)).toBe(false)
      expect(errorHandler).not.toHaveBeenCalled()
      expect(consoleError).not.toHaveBeenCalled()

      await status().find('.dismiss-upload').trigger('click')
      expect(status().exists()).toBe(false)
    })

    test('names every file whose comment is deleted during the upload', async () => {
      const { pending, wrapper } = await mountUploading([
        'a.png',
        'b.png',
        'c.png'
      ])
      const cancel = upload =>
        upload.reject(
          Object.assign(new Error('Aborted'), { isPublicationCancelled: true })
        )

      cancel(pending[0])
      await flushPromises()
      await settle(pending[1])
      cancel(pending[2])
      await flushPromises()

      const status = wrapper.find('.upload-status')
      expect(status.text()).toContain('1 / 3')
      expect(status.find('.upload-file').text()).toBe('a.png, c.png')
      expect(isAddDisabled(wrapper)).toBe(false)
    })

    test('names the failed file after a cancelled one', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { pending, wrapper } = await mountUploading(['a.png', 'b.png'])
      pending[0].reject(
        Object.assign(new Error('Aborted'), { isPublicationCancelled: true })
      )
      await flushPromises()

      await settle(pending[1], 'reject')

      const status = wrapper.find('.upload-status')
      expect(status.classes()).toContain('is-error')
      expect(status.text()).toContain('concepts.add_concept_error')
      expect(status.find('.upload-file').text()).toBe('b.png')
    })

    test('starts the next upload without the files cancelled before', async () => {
      const { modal, pending, wrapper } = await mountUploading(['a.png'])
      pending[0].reject(
        Object.assign(new Error('Aborted'), { isPublicationCancelled: true })
      )
      await flushPromises()

      await wrapper.find('.add-concepts').trigger('click')
      modal.vm.$emit('confirm', [buildForm('b.png')])
      await flushPromises()
      await settle(pending[1])

      expect(wrapper.find('.upload-status').exists()).toBe(false)
    })

    // Sentry reports what reaches the error handler of the app.
    test('leaves a bug of the upload to Sentry', async () => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { pending, wrapper } = await mountUploading()
      const errorHandler = vi.fn()
      wrapper.vm.$.appContext.config.errorHandler = errorHandler
      const bug = new TypeError("Cannot read properties of undefined (reading 'id')")

      pending[0].reject(bug)
      await flushPromises()

      expect(wrapper.find('.upload-status').classes()).toContain('is-error')
      expect(errorHandler.mock.calls.map(([error]) => error)).toEqual([bug])
      expect(consoleError).not.toHaveBeenCalledWith(bug)
    })
  })

  // A link to the page carries what the user was looking at.
  describe('query', () => {
    const stubs = {
      RouterLink: { props: ['to'], template: '<a><slot /></a>' }
    }
    const people = [{ id: 'person-2', name: 'Ada' }]
    const folders = [{ id: 'folder-1', name: 'Sets' }]
    const query = () => router.currentRoute.value.query
    const sortFilter = wrapper =>
      wrapper
        .findAllComponents(Combobox)
        .find(combobox => combobox.props('label') === 'main.sorted_by')

    test('restores the filters', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1', 'person-2')],
        people,
        query: { publisher: 'person-2', sort: 'updated_at', status: 'status-1' }
      })

      expect(wrapper.findComponent(ComboboxStatus).props('modelValue')).toBe(
        'status-1'
      )
      expect(wrapper.findComponent(PeopleField).props('modelValue')).toEqual(
        people[0]
      )
      expect(sortFilter(wrapper).props('modelValue')).toBe('updated_at')
    })

    test('follows the filters, defaults left out', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1', 'person-2')],
        people
      })

      wrapper.findComponent(ComboboxStatus).vm.$emit('update:modelValue', 's-1')
      wrapper.findComponent(PeopleField).vm.$emit('update:modelValue', people[0])
      await flushPromises()
      expect(query()).toEqual({ publisher: 'person-2', status: 's-1' })

      sortFilter(wrapper).vm.$emit('update:modelValue', 'updated_at')
      wrapper.findComponent(ComboboxStatus).vm.$emit('update:modelValue', null)
      await flushPromises()
      expect(query()).toEqual({ publisher: 'person-2', sort: 'updated_at' })
    })

    const toggleOf = wrapper => wrapper.findComponent({ name: 'FiltersToggle' })

    // on a phone the status, the publisher and the funnel take the first
    // line, the extra filters unfold under them
    test('folds its filters behind the same toggle on a phone', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1')]
      })
      const panel = wrapper.find('.filters-panel')

      expect(panel.classes()).toContain('phone-fold')
      // a tablet folds the same filters
      expect(panel.classes()).toContain('tablet-fold')
      expect(panel.find('.phone-toggle').exists()).toBe(false)
      expect(panel.findAll('.phone-keep')).toHaveLength(1)
      expect(panel.findAll('.phone-lead')).toHaveLength(1)
      expect(panel.classes()).not.toContain('phone-unfolded')

      toggleOf(wrapper).vm.$emit('update:modelValue', true)
      await wrapper.vm.$nextTick()

      expect(panel.classes()).toContain('phone-unfolded')
    })

    // The sort is how the page shows the concepts, not a filter.
    test('counts the extra filters set and offers a reset', async () => {
      const bare = await mountPage({
        concepts: [buildConcept('concept-1')],
        query: { sort: 'updated_at' }
      })
      expect(toggleOf(bare.wrapper).props()).toMatchObject({
        count: 0,
        resettable: false
      })

      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1')],
        query: { asset: 'none', status: 'status-1' }
      })
      expect(toggleOf(wrapper).props()).toMatchObject({
        count: 1,
        resettable: true
      })
    })

    test('clears its filters and keeps its sort', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1', 'person-2')],
        people,
        query: {
          asset: 'none',
          publisher: 'person-2',
          sort: 'updated_at',
          status: 'status-1'
        }
      })

      toggleOf(wrapper).vm.$emit('reset')
      await flushPromises()

      expect(query()).toEqual({ sort: 'updated_at' })
      expect(toggleOf(wrapper).props('resettable')).toBe(false)
    })

    test('lists its saved searches, which hold its filters and its sort', async () => {
      const { wrapper } = await mountPage()

      expect(
        wrapper.findComponent({ name: 'SearchQueryList' }).props()
      ).toMatchObject({
        groups: [],
        isGroupEnabled: true,
        keptQueryKeys: ['concept-id', 'concept-preview', 'folder'],
        queries: [savedSearch],
        type: 'concepts',
        withRouteQuery: true
      })
    })

    // A saved search, or the back button, changes the query of the page
    // shown: a filter missing from it is unset.
    test('shows the filters of a new query', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1', 'person-2')],
        people,
        query: { status: 'status-1' }
      })

      await router.push({
        name: 'concepts',
        params: { production_id: 'production-1' },
        query: { publisher: 'person-2', sort: 'updated_at' }
      })
      await flushPromises()

      expect(wrapper.findComponent(ComboboxStatus).props('modelValue')).toBe(
        null
      )
      expect(wrapper.findComponent(PeopleField).props('modelValue')).toEqual(
        people[0]
      )
      expect(sortFilter(wrapper).props('modelValue')).toBe('updated_at')
      expect(query()).toEqual({ publisher: 'person-2', sort: 'updated_at' })
    })

    test('leaves the query of the next page alone', async () => {
      await mountPage({
        concepts: [buildConcept('concept-1')],
        query: { status: 'status-1' }
      })

      await router.push('/other?status=other')
      await flushPromises()

      expect(router.currentRoute.value.fullPath).toBe('/other?status=other')
    })

    // Each update waits for the previous one: a failed one must not stop
    // the next ones.
    test('keeps following the filters after a failed query update', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1')]
      })
      const error = new Error('Navigation failed')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const replace = vi.spyOn(router, 'replace').mockRejectedValueOnce(error)
      const statusFilter = wrapper.findComponent(ComboboxStatus)

      statusFilter.vm.$emit('update:modelValue', 's-1')
      await flushPromises()
      statusFilter.vm.$emit('update:modelValue', 's-2')
      await flushPromises()

      expect(consoleError).toHaveBeenCalledWith(error)
      expect(query()).toEqual({ status: 's-2' })
      replace.mockRestore()
      consoleError.mockRestore()
    })

    test('keeps the filters but not the concept when opening a folder', async () => {
      const { wrapper } = await mountPage({
        concepts: [buildConcept('concept-1')],
        folders,
        query: { 'concept-id': 'concept-1', status: 'status-1' },
        stubs
      })

      const targets = wrapper
        .findAllComponents(stubs.RouterLink)
        .map(link => link.props('to').query)
      expect(targets).toContainEqual({ folder: 'folder-1', status: 'status-1' })
      expect(targets).toContainEqual({ status: 'status-1' })
    })

    test('follows the single selection', async () => {
      const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
      const { store } = await mountPage({ concepts })

      store.state.selection = [concepts[0]]
      await flushPromises()
      expect(query()['concept-id']).toBe('concept-1')

      store.state.selection = concepts
      await flushPromises()
      expect(query()['concept-id']).toBeUndefined()
    })

    test('selects the concept of a link', async () => {
      const concepts = [buildConcept('concept-1'), buildConcept('concept-2')]
      const { dispatch } = await mountPage({
        concepts,
        query: { 'concept-id': 'concept-2' }
      })

      expect(dispatch).toHaveBeenCalledWith(
        'addSelectedConcepts',
        new Map([['concept-2', concepts[1]]])
      )
    })

    test('opens the folder of the concept of a link', async () => {
      await mountPage({
        concepts: [{ ...buildConcept('concept-1'), parent_id: 'folder-1' }],
        folders,
        query: { 'concept-id': 'concept-1' }
      })

      expect(query()).toEqual({ 'concept-id': 'concept-1', folder: 'folder-1' })
    })

    test('forgets a concept that no longer exists', async () => {
      const { dispatch } = await mountPage({
        concepts: [buildConcept('concept-1')],
        query: { 'concept-id': 'gone', 'concept-preview': 'gone' }
      })

      expect(query()).toEqual({})
      expect(dispatch).not.toHaveBeenCalledWith(
        'addSelectedConcepts',
        expect.anything()
      )
    })

    test('shows the concept of a link in full screen and follows the browsing', async () => {
      const concepts = [
        { ...buildConcept('concept-1'), preview_file_id: 'preview-1' },
        { ...buildConcept('concept-2'), preview_file_id: 'preview-2' }
      ]
      const { store } = await mountPage({
        concepts,
        query: { 'concept-preview': 'concept-1' }
      })
      expect(store.commit).toHaveBeenCalledWith('SHOW_PREVIEW_FILE', 'preview-1')

      store.state.shownPreview = 'preview-2'
      await flushPromises()
      expect(query()['concept-preview']).toBe('concept-2')

      store.state.shownPreview = ''
      await flushPromises()
      expect(query()['concept-preview']).toBeUndefined()
    })

    test('leaves a linked picture still being processed out of full screen', async () => {
      const { store } = await mountPage({
        concepts: [
          {
            ...buildConcept('concept-1'),
            preview_file_id: 'preview-1',
            preview_file_status: 'processing'
          }
        ],
        query: { 'concept-preview': 'concept-1' }
      })

      expect(store.commit).not.toHaveBeenCalledWith(
        'SHOW_PREVIEW_FILE',
        expect.anything()
      )
      expect(query()['concept-preview']).toBeUndefined()
    })
  })

  // The full screen preview modal browses these with the arrow keys.
  test('hands the shown previews over to the preview modal, in order', async () => {
    const { store, wrapper } = await mountPage({
      concepts: [
        {
          ...buildConcept('concept-old'),
          created_at: '2026-01-01',
          preview_file_id: 'preview-concept-old'
        },
        {
          ...buildConcept('concept-new'),
          created_at: '2026-02-01',
          preview_file_id: 'preview-concept-new'
        },
        // Movies play in their card: the modal only shows pictures.
        {
          ...buildConcept('concept-movie'),
          preview_file_extension: 'mp4',
          preview_file_id: 'preview-concept-movie'
        }
      ]
    })

    expect(store.commit).toHaveBeenCalledWith('SET_PREVIEW_FILES_TO_BROWSE', [
      'preview-concept-new',
      'preview-concept-old'
    ])

    wrapper.unmount()
    expect(store.commit).toHaveBeenLastCalledWith(
      'SET_PREVIEW_FILES_TO_BROWSE',
      []
    )
  })

  // Zou answers 404 for the picture of a preview it is still processing.
  test('hands over only the pictures Zou can send', async () => {
    const { store } = await mountPage({
      concepts: ['ready', 'processing', 'broken', 'missing'].map(status => ({
        ...buildConcept(`concept-${status}`),
        preview_file_id: `preview-${status}`,
        preview_file_status: status
      }))
    })

    expect(store.commit).toHaveBeenLastCalledWith(
      'SET_PREVIEW_FILES_TO_BROWSE',
      ['preview-ready']
    )
  })

  test('hands over a picture once Zou announces it ready', async () => {
    const { store } = await mountPage({
      concepts: [
        {
          ...buildConcept('concept-1'),
          preview_file_id: 'preview-1',
          preview_file_status: 'processing'
        }
      ]
    })
    expect(store.commit).toHaveBeenLastCalledWith(
      'SET_PREVIEW_FILES_TO_BROWSE',
      []
    )

    store.state.previewFileStatuses.set('preview-1', 'ready')
    await flushPromises()

    expect(store.commit).toHaveBeenLastCalledWith(
      'SET_PREVIEW_FILES_TO_BROWSE',
      ['preview-1']
    )
  })

  test('offers the concept upload in the folder bar and in the empty state', async () => {
    const { wrapper } = await mountPage()
    const modal = wrapper.findComponent(AddPreviewModal)

    expect(wrapper.find('.footer').exists()).toBe(false)
    await wrapper.find('.folder-bar .add-concepts').trigger('click')
    expect(modal.props('active')).toBe(true)

    await modal.vm.$emit('cancel')
    await wrapper.find('.empty-concepts').trigger('click')
    expect(modal.props('active')).toBe(true)
  })

  test('clears the loading error when a reload succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let isOffline = true
    const dispatch = vi.fn(action =>
      isOffline && action === 'loadAssets'
        ? Promise.reject(new Error('network'))
        : Promise.resolve()
    )
    const { store, wrapper } = await mountPage({ dispatch })
    expect(wrapper.findComponent(TableInfo).props('isError')).toBe(true)

    isOffline = false
    store.state.production = { ...store.state.production }
    await flushPromises()

    expect(wrapper.findComponent(TableInfo).exists()).toBe(false)
  })

  test('clears the upload error when a retry succeeds', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    let isOffline = true
    const dispatch = vi.fn(action =>
      isOffline && action === 'newConcept'
        ? Promise.reject(buildRequestFailure('network'))
        : Promise.resolve()
    )
    const { wrapper } = await mountPage({ dispatch })
    const modal = wrapper.findComponent({ name: 'AddPreviewModal' })
    modal.vm.$emit('confirm', [new FormData()])
    await flushPromises()
    expect(wrapper.find('.upload-status').classes()).toContain('is-error')

    isOffline = false
    modal.vm.$emit('confirm', [new FormData()])
    await flushPromises()

    expect(wrapper.find('.upload-status').exists()).toBe(false)
  })

  test('keeps every publisher selectable once one is picked', async () => {
    const people = [{ id: 'person-1' }, { id: 'person-2' }]
    const { wrapper } = await mountPage({
      concepts: [
        buildConcept('concept-1', 'person-1'),
        buildConcept('concept-2', 'person-2')
      ],
      people
    })
    const field = wrapper.findComponent(PeopleField)

    field.vm.$emit('update:modelValue', people[0])
    await flushPromises()

    expect(wrapper.findAll('.item')).toHaveLength(1)
    expect(field.props('people')).toHaveLength(2)
  })

  test('leaves a concept without task out of a status filter', async () => {
    const { wrapper } = await mountPage({
      concepts: [buildTasklessConcept('concept-0'), buildConcept('concept-1')],
      query: { status: 'status-todo' }
    })

    expect(
      wrapper
        .findAllComponents(ConceptCard)
        .map(card => card.props('concept').id)
    ).toEqual(['concept-1'])
  })

  test('opens the upload modal with the dropped files', async () => {
    const setFiles = vi.fn()
    const { wrapper } = await mountPage({
      concepts: [buildConcept('concept-1')],
      stubs: {
        AddPreviewModal: {
          name: 'AddPreviewModal',
          props: { active: { type: Boolean, default: false } },
          template: '<div />',
          methods: { setFiles }
        }
      }
    })
    const files = [new File(['x'], 'concept.png')]

    await wrapper.find('.concept-list').trigger('dragover')
    await wrapper.find('.drop-mask').trigger('drop', {
      dataTransfer: { files }
    })
    await flushPromises()

    expect(
      wrapper.findComponent({ name: 'AddPreviewModal' }).props('active')
    ).toBe(true)
    expect(setFiles).toHaveBeenCalledWith(files)
  })

  // Zou builds the variants of an uploaded picture in the background, then
  // announces the status it sets.
  describe('preview status', () => {
    const buildPreviewConcept = (id, status) => ({
      ...buildConcept(id),
      preview_file_id: `preview-${id}`,
      preview_file_status: status
    })

    const updatePreview = (handlers, previewFileId, status) =>
      handlers['preview-file:update']({
        preview_file_id: previewFileId,
        project_id: 'production-1',
        status
      })

    const getStatusCommits = store =>
      store.commit.mock.calls.filter(
        ([type]) => type === 'UPDATE_CONCEPT_PREVIEW_STATUS'
      )

    test('stores the status announced for a processing preview', async () => {
      const concepts = [
        buildPreviewConcept('concept-1', 'processing'),
        buildPreviewConcept('concept-2', 'processing')
      ]
      const { dispatch, handlers, store } = await mountPage({ concepts })

      updatePreview(handlers, 'preview-concept-2', 'ready')

      expect(getStatusCommits(store)).toEqual([
        [
          'UPDATE_CONCEPT_PREVIEW_STATUS',
          {
            conceptId: 'concept-2',
            previewFileId: 'preview-concept-2',
            status: 'ready'
          }
        ]
      ])
      expect(dispatch).not.toHaveBeenCalledWith(
        'refreshConceptPreview',
        expect.anything()
      )
    })

    // The job may end while another folder is open.
    test('stores the status of a processing preview out of the open folder', async () => {
      const concept = {
        ...buildPreviewConcept('concept-1', 'processing'),
        parent_id: 'folder-1'
      }
      const { handlers, store } = await mountPage({
        concepts: [concept],
        folders: [{ id: 'folder-1', name: 'Sets' }]
      })

      updatePreview(handlers, 'preview-concept-1', 'broken')

      expect(getStatusCommits(store)).toEqual([
        [
          'UPDATE_CONCEPT_PREVIEW_STATUS',
          {
            conceptId: 'concept-1',
            previewFileId: 'preview-concept-1',
            status: 'broken'
          }
        ]
      ])
    })

    test('leaves alone the updates of a preview already shown', async () => {
      const { dispatch, handlers, store } = await mountPage({
        concepts: [buildPreviewConcept('concept-1', 'ready')]
      })

      updatePreview(handlers, 'preview-concept-1', 'processing')

      expect(getStatusCommits(store)).toEqual([])
      expect(dispatch).not.toHaveBeenCalledWith(
        'refreshConceptPreview',
        expect.anything()
      )
    })

    test('ignores an update that carries no status', async () => {
      const { dispatch, handlers, store } = await mountPage({
        concepts: [buildPreviewConcept('concept-1', 'processing')]
      })

      updatePreview(handlers, 'preview-concept-1')

      expect(getStatusCommits(store)).toEqual([])
      expect(dispatch).not.toHaveBeenCalledWith(
        'refreshConceptPreview',
        expect.anything()
      )
    })

    test('logs a status read that fails', async () => {
      const error = new Error('Request has been terminated')
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { handlers } = await mountPage({
        concepts: [buildPreviewConcept('concept-1', 'processing')],
        dispatch: vi.fn(action =>
          action === 'refreshConceptPreview'
            ? Promise.reject(error)
            : Promise.resolve()
        )
      })

      handlers.connect()
      await flushPromises()

      expect(console.error).toHaveBeenCalledWith(error)
    })

    // Zou does not send again the events emitted while the socket was down.
    test('reads again the processing previews once the socket reconnects', async () => {
      const concepts = [
        buildPreviewConcept('concept-1', 'processing'),
        buildPreviewConcept('concept-2', 'ready')
      ]
      const { dispatch, handlers } = await mountPage({ concepts })

      handlers.connect()

      expect(dispatch).toHaveBeenCalledWith('refreshConceptPreview', concepts[0])
      expect(dispatch).not.toHaveBeenCalledWith(
        'refreshConceptPreview',
        concepts[1]
      )
    })

    test('stops listening to the socket once closed', async () => {
      const { handlers, socket, wrapper } = await mountPage()

      wrapper.unmount()

      expect(socket.off).toHaveBeenCalledWith(
        'preview-file:update',
        handlers['preview-file:update']
      )
      expect(socket.off).toHaveBeenCalledWith('connect', handlers.connect)
    })
  })
})
