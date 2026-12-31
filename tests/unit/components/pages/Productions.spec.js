import { flushPromises } from '@vue/test-utils'
import { createStore } from 'vuex'

vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import errors from '@/lib/errors'
import productionsApi from '@/store/api/productions'
import productionsStore from '@/store/modules/productions'

import AddMetadataModal from '@/components/modals/AddMetadataModal.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditProductionModal from '@/components/modals/EditProductionModal.vue'
import HardDeleteModal from '@/components/modals/HardDeleteModal.vue'
import Productions from '@/components/pages/Productions.vue'

import { mountEntityPage } from '../../fixtures/entity-page'

const descriptor = {
  id: 'descriptor-1',
  entity_type: 'Project',
  field_name: 'budget',
  name: 'Budget'
}
const production = {
  id: 'production-1',
  name: 'Production',
  descriptors: [descriptor]
}

// The page listens to the column events of the socket, and to the
// reconnections its manager announces: the stubs keep the handlers bound.
const buildEmitter = () => {
  const handlers = new Map()
  return {
    on: vi.fn((event, handler) => handlers.set(event, handler)),
    off: vi.fn(),
    emit: (event, eventData) => handlers.get(event)?.(eventData)
  }
}
const buildSocket = () => ({ ...buildEmitter(), io: buildEmitter() })

const mountPage = ({
  actions = {},
  getters = { productions: [production] },
  socket = buildSocket(),
  stubs = {},
  errorHandler
} = {}) =>
  mountEntityPage(Productions, {
    listName: 'ProductionList',
    config: { globalProperties: { $socket: socket }, errorHandler },
    getters,
    actions: { loadProductionStats: () => ({}), ...actions },
    stubs: { PanelLayout: false, ...stubs }
  })

// Regression: a save or a deletion failing after Cancel showed its error on
// the next opening.
describe('Productions page, production modals', () => {
  afterEach(() => vi.restoreAllMocks())

  test.each([
    ['edit', 'edit-clicked', production, EditProductionModal, 'editProduction'],
    [
      'column deletion',
      'delete-metadata',
      descriptor.field_name,
      DeleteModal,
      'deleteProjectMetadataByFieldName'
    ]
  ])(
    'opens the %s modal without the error of a failure after Cancel',
    async (_, event, entry, Modal, action) => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      let fail
      const { wrapper } = await mountPage({
        actions: {
          [action]: () =>
            new Promise((resolve, reject) => {
              fail = reject
            })
        }
      })
      const list = wrapper.findComponent({ name: 'ProductionList' })
      const modal = () => wrapper.findComponent(Modal)
      await list.vm.$emit(event, entry)
      await modal().vm.$emit('confirm', { name: 'Renamed' })
      await modal().vm.$emit('cancel')
      const error = new Error('Bad Request')
      fail(error)
      await flushPromises()
      expect(consoleError).toHaveBeenCalledWith(error)

      await list.vm.$emit(event, entry)

      expect(modal().props('active')).toBe(true)
      expect(modal().props('isError')).toBe(false)
    }
  )
})

// Regression: a deletion cut after 10 minutes read as refused, although Zou
// carried on with it, and was sent a second time.
describe('Productions page, failed deletion', () => {
  const other = { id: 'production-2', name: 'Other', descriptors: [] }
  let answers
  let vuexStore

  // The page reads the list and where a deletion stands in the store, which
  // outlives it.
  const mountDeletion = async () => {
    const { store, wrapper } = await mountPage({
      actions: {
        deleteProduction: entry => vuexStore.dispatch('deleteProduction', entry)
      },
      getters: {
        get productions() {
          return vuexStore.getters.productions
        },
        get productionDeletions() {
          return vuexStore.getters.productionDeletions
        }
      },
      stubs: { HardDeleteModal: false }
    })
    store.commit.mockImplementation((...args) => vuexStore.commit(...args))
    const modal = wrapper.findComponent(HardDeleteModal)
    const button = () => modal.find('.button.is-danger')
    return {
      modal,
      button,
      cancel: () => modal.find('.button.is-link').trigger('click'),
      confirm: async ({ name }) => {
        await modal.find('input').setValue(name)
        await button().trigger('click')
      },
      leave: () => wrapper.unmount(),
      open: entry =>
        wrapper
          .findComponent({ name: 'ProductionList' })
          .vm.$emit('delete-clicked', entry)
    }
  }
  const failure = fields => Object.assign(new Error('Failure'), fields)

  beforeEach(() => {
    answers = []
    vuexStore = createStore({ modules: { productions: productionsStore } })
    vuexStore.commit('RESET_ALL')
    vuexStore.commit('LOAD_PRODUCTIONS_END', [production, other])
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(productionsApi, 'deleteProduction').mockImplementation(
      ({ id }) =>
        new Promise((resolve, reject) => answers.push({ id, resolve, reject }))
    )
  })
  afterEach(() => vi.restoreAllMocks())

  test.each([
    ['cut by a timeout', { isTimeout: true }],
    ['cut by the timeout of the proxy', { isTimeout: true, status: 504 }],
    ['cut by a proxy error', { status: 502 }],
    ['cut by a lost connection', {}]
  ])('sends no second deletion after one %s', async (_, fields) => {
    const { button, confirm, modal, open } = await mountDeletion()
    await open(production)
    await confirm(production)
    const error = failure(fields)
    answers[0].reject(error)
    await flushPromises()

    expect(console.error).toHaveBeenCalledWith(error)
    expect(modal.text()).toContain('productions.delete_unconfirmed')
    expect(button().attributes('aria-disabled')).toBe('true')
    await button().trigger('click')
    expect(answers).toHaveLength(1)
  })

  // The text asks for a reload, which is what frees the button.
  test('keeps the button locked on a new opening after an unconfirmed one', async () => {
    const { button, cancel, confirm, modal, open } = await mountDeletion()
    await open(production)
    await confirm(production)
    await cancel()
    await open(other)
    answers[0].reject(failure({ isTimeout: true }))
    await flushPromises()

    await open(production)
    expect(modal.text()).toContain('productions.delete_unconfirmed')
    expect(button().attributes('aria-disabled')).toBe('true')
    await confirm(production)
    expect(answers).toHaveLength(1)

    await open(other)
    expect(modal.props('isError')).toBe(false)
    await confirm(other)
    expect(answers).toHaveLength(2)
    answers[1].resolve()
    await flushPromises()

    await open(production)
    expect(modal.text()).toContain('productions.delete_unconfirmed')
    await confirm(production)
    expect(answers).toHaveLength(2)
  })

  // The project:delete event, minutes after Kitsu stopped waiting.
  test('closes the modal once Zou tells the end of an unconfirmed one', async () => {
    const { confirm, modal, open } = await mountDeletion()
    await open(production)
    await confirm(production)
    answers[0].reject(failure({ isTimeout: true }))
    await flushPromises()
    expect(modal.props('active')).toBe(true)

    // The user lost access to it: Zou may still delete it.
    vuexStore.commit('REMOVE_PRODUCTION', { id: production.id })
    await flushPromises()
    expect(modal.props('active')).toBe(true)
    expect(modal.text()).toContain('productions.delete_unconfirmed')

    vuexStore.commit('SET_PRODUCTION_DELETION', {
      productionId: production.id,
      status: 'deleted'
    })
    await flushPromises()
    expect(modal.props('active')).toBe(false)
  })

  // Some data of the production may be gone: nothing else tells it.
  test('opens on the error of a failure after Cancel, until a retry', async () => {
    const { button, cancel, confirm, modal, open } = await mountDeletion()
    await open(production)
    await confirm(production)
    await cancel()
    answers[0].reject(failure({ status: 500 }))
    await flushPromises()

    await open(production)
    expect(modal.props('active')).toBe(true)
    expect(modal.text()).toContain('productions.delete_error')
    await open(other)
    expect(modal.props('isError')).toBe(false)

    await open(production)
    await confirm(production)
    expect(modal.props('isError')).toBe(false)
    expect(button().classes()).toContain('is-loading')
    expect(answers).toHaveLength(2)
  })

  // Zou refuses before it removes anything.
  test('opens without the refusal of a past deletion', async () => {
    const { cancel, confirm, modal, open } = await mountDeletion()
    await open(production)
    await confirm(production)
    await cancel()
    answers[0].reject(failure({ status: 400 }))
    await flushPromises()

    await open(production)
    expect(modal.props('active')).toBe(true)
    expect(modal.props('isError')).toBe(false)
  })

  // Another page of Kitsu, then the productions again.
  describe('across a page left', () => {
    const comeBack = async () => {
      const first = await mountDeletion()
      await first.open(production)
      await first.confirm(production)
      await first.leave()
      const second = await mountDeletion()
      await second.open(production)
      return second
    }

    test('sends no second deletion while the first one runs', async () => {
      const { button, confirm } = await comeBack()

      expect(button().classes()).toContain('is-loading')
      await confirm(production)
      expect(answers).toHaveLength(1)
    })

    test.each([
      [{ isTimeout: true }, 'productions.delete_unconfirmed'],
      [{ status: 500 }, 'productions.delete_error']
    ])('tells the failure %o that comes later', async (fields, text) => {
      const { button, modal } = await comeBack()
      answers[0].reject(failure(fields))
      await flushPromises()

      expect(modal.text()).toContain(text)
      expect(button().classes()).not.toContain('is-loading')
    })

    test('closes the modal once the production is deleted', async () => {
      const { modal } = await comeBack()
      expect(modal.props('active')).toBe(true)
      answers[0].resolve()
      await flushPromises()

      expect(modal.props('active')).toBe(false)
    })

    test.each([
      ['locked', { isTimeout: true }, 'productions.delete_unconfirmed', 1],
      ['on', { status: 500 }, 'productions.delete_error', 2]
    ])(
      'keeps the button %s after the failure %o in between',
      async (_, fields, text, requests) => {
        const first = await mountDeletion()
        await first.open(production)
        await first.confirm(production)
        await first.leave()
        answers[0].reject(failure(fields))
        await flushPromises()

        const { confirm, modal, open } = await mountDeletion()
        await open(production)
        expect(modal.text()).toContain(text)
        await confirm(production)
        expect(answers).toHaveLength(requests)
      }
    )
  })

  test('leaves the modal of another production ready to use', async () => {
    const { button, cancel, confirm, open } = await mountDeletion()
    await open(production)
    await confirm(production)
    await cancel()
    await open(other)

    expect(button().classes()).not.toContain('is-loading')
    await confirm(other)
    expect(answers.map(({ id }) => id)).toEqual([production.id, other.id])
  })

  test('closes the modal once the production is deleted', async () => {
    const { confirm, modal, open } = await mountDeletion()
    await open(production)
    await confirm(production)
    expect(modal.props('active')).toBe(true)
    answers[0].resolve()
    await flushPromises()

    expect(modal.props('active')).toBe(false)

    // A listing sent before the deletion ended may show it again.
    vuexStore.commit('LOAD_PRODUCTIONS_END', [production, other])
    await open(production)
    expect(modal.props('active')).toBe(true)
  })

  test.each([
    [400, 'productions.delete_refused'],
    [403, 'productions.delete_refused'],
    [500, 'productions.delete_error']
  ])(
    'deletes again from the same opening after Zou answers %i',
    async (status, text) => {
      const { button, confirm, modal, open } = await mountDeletion()
      await open(production)
      await confirm(production)
      answers[0].reject(failure({ status }))
      await flushPromises()

      expect(modal.text()).toContain(text)
      await button().trigger('click')
      expect(answers).toHaveLength(2)
      expect(modal.text()).not.toContain(text)
    }
  )

  test.each([
    ['refusal', ({ reject }) => reject(failure({ status: 400 }))],
    ['failure', ({ reject }) => reject(failure({ status: 500 }))],
    ['timeout', ({ reject }) => reject(failure({ isTimeout: true }))],
    ['success', ({ resolve }) => resolve()]
  ])(
    'keeps the late %s of a deletion out of the next one',
    async (_, answer) => {
      const { cancel, confirm, modal, open } = await mountDeletion()
      await open(production)
      await confirm(production)
      await cancel()
      await open(other)
      answer(answers[0])
      await flushPromises()

      expect(modal.props('active')).toBe(true)
      expect(modal.props('isError')).toBe(false)
      await confirm(other)
      expect(answers.map(({ id }) => id)).toEqual([production.id, other.id])
    }
  )
})

describe('Productions page, layout', () => {
  test('lays its controls and its list out in the two panels', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.find('.filters-panel .page-header').exists()).toBe(true)
    expect(
      wrapper.find('.list-panel').findComponent({ name: 'ProductionList' }).exists()
    ).toBe(true)
  })

  // a phone keeps the search alone, as wide as its panel
  test('keeps one line of filters on a phone, without a funnel', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({
        matches: true,
        addEventListener: () => {},
        removeEventListener: () => {}
      }))
    )
    const { wrapper } = await mountPage()
    const panel = wrapper.find('.filters-panel')
    vi.unstubAllGlobals()

    expect(panel.classes()).toContain('phone-fold')
    expect(panel.classes()).not.toContain('phone-unfolded')
    expect(panel.find('.phone-toggle').exists()).toBe(false)
    expect(panel.findAll('.phone-lead')).toHaveLength(1)
    expect(panel.find('.search').classes()).toContain('phone-lead')
  })

  // a tablet folds the grouping and the stats behind a funnel, and keeps the
  // button that adds a production, which a phone hides
  test('folds its filters behind a funnel on a tablet', async () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(query => ({
        matches: query === '(max-width: 1024px)',
        addEventListener: () => {},
        removeEventListener: () => {}
      }))
    )
    const { wrapper } = await mountPage()
    const panel = wrapper.find('.filters-panel')
    vi.unstubAllGlobals()

    expect(panel.classes()).toContain('tablet-fold')
    expect(panel.find('.phone-toggle').exists()).toBe(true)
    expect(
      panel.findAll('.phone-keep').map(button => button.classes('is-hidden-mobile'))
    ).toEqual([true])
  })
})

describe('Productions page, stats', () => {
  const stats = { 'production-1': { all: { count: 3 } } }
  // the list stub of the fixture declares no such prop
  const listedStats = wrapper =>
    wrapper.findComponent({ name: 'ProductionList' }).vm.$attrs[
      'production-stats'
    ]
  const statsButton = wrapper =>
    wrapper
      .findAllComponents({ name: 'ButtonSimple' })
      .find(button => button.props('text').startsWith('productions.'))

  test('shows the stats when the page opens', async () => {
    const { wrapper } = await mountPage({
      actions: { loadProductionStats: () => stats }
    })

    expect(listedStats(wrapper)).toEqual(stats)
    expect(statsButton(wrapper).props('text')).toBe('productions.hide_stats')
  })

  test('hides them on request', async () => {
    const { wrapper } = await mountPage({
      actions: { loadProductionStats: () => stats }
    })

    await statsButton(wrapper).vm.$emit('click')
    await flushPromises()

    expect(listedStats(wrapper)).toEqual({})
  })

  test('logs a failed request and stops waiting for it', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('Bad Gateway')
    errors.markRequestFailure(error)
    const { wrapper } = await mountPage({
      actions: { loadProductionStats: () => Promise.reject(error) }
    })

    expect(consoleError).toHaveBeenCalledWith(error)
    expect(statsButton(wrapper).props('isLoading')).toBe(false)
    expect(listedStats(wrapper)).toEqual({})
  })
})

// Zou refuses a column named like another one: a close keeps the error, the
// next opening drops it.
describe('Productions page, metadata column modal', () => {
  afterEach(() => vi.restoreAllMocks())

  const refuse = () => Promise.reject(new Error('taken'))

  test.each([
    ['a new column', 'add-metadata', undefined, { name: 'Cost' }],
    [
      'a column edit',
      'edit-metadata',
      descriptor.field_name,
      { id: descriptor.id, name: 'Cost' }
    ]
  ])(
    'opens %s without the error of a refused column',
    async (_, event, fieldName, form) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      const { wrapper } = await mountPage({
        actions: {
          addProjectMetadataDescriptorToAllProductions: refuse,
          updateProjectMetadataOnAll: refuse
        }
      })
      const list = wrapper.findComponent({ name: 'ProductionList' })
      const modal = () => wrapper.findComponent(AddMetadataModal)

      await list.vm.$emit(event, fieldName)
      await modal().vm.$emit('confirm', form)
      await flushPromises()
      expect(modal().props('isError')).toBe(true)

      await modal().vm.$emit('cancel')
      await list.vm.$emit(event, fieldName)

      expect(modal().props('active')).toBe(true)
      expect(modal().props('isError')).toBe(false)
    }
  )

  // The page passes no columns: Zou creates a Project column only where no
  // column holds its field name, and refuses a rename to a taken name.
  test.each([
    ['a new column', 'add-metadata', undefined, { name: 'Cost' }],
    [
      'a column edit',
      'edit-metadata',
      descriptor.field_name,
      { id: descriptor.id, name: 'Cost' }
    ]
  ])(
    'tells a name Zou says is taken on %s, until the next opening',
    async (_, event, fieldName, form) => {
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const refusal = Object.assign(new Error('Bad Request'), {
        status: 400,
        body: { message: 'Metadata descriptor already exists.' }
      })
      const refuseName = () => Promise.reject(refusal)
      const { wrapper } = await mountPage({
        actions: {
          addProjectMetadataDescriptorToAllProductions: refuseName,
          updateProjectMetadataOnAll: refuseName
        }
      })
      const list = wrapper.findComponent({ name: 'ProductionList' })
      const modal = () => wrapper.findComponent(AddMetadataModal)

      await list.vm.$emit(event, fieldName)
      await modal().vm.$emit('confirm', form)
      await flushPromises()
      expect(modal().props('takenName')).toBe('Cost')
      expect(modal().props('isError')).toBe(false)
      expect(consoleError).not.toHaveBeenCalled()

      await modal().vm.$emit('cancel')
      await list.vm.$emit(event, fieldName)

      expect(modal().props('active')).toBe(true)
      expect(modal().props('takenName')).toBe('')
    }
  )
})

// The name field stays open to typing while the save runs, and the modal may
// close and open on another column before Zou answers.
describe('Productions page, late column refusals', () => {
  afterEach(() => vi.restoreAllMocks())

  test('tells the name sent, and leaves a later opening alone', async () => {
    const refusal = Object.assign(new Error('Bad Request'), {
      status: 400,
      body: { message: 'Metadata descriptor already exists.' }
    })
    let refuse
    const refuseLater = () =>
      new Promise((resolve, reject) => {
        refuse = () => reject(refusal)
      })
    const { wrapper } = await mountPage({
      actions: {
        addProjectMetadataDescriptorToAllProductions: refuseLater,
        updateProjectMetadataOnAll: refuseLater
      }
    })
    const list = wrapper.findComponent({ name: 'ProductionList' })
    const modal = () => wrapper.findComponent(AddMetadataModal)

    await list.vm.$emit('add-metadata')
    const form = { name: 'Cost' }
    await modal().vm.$emit('confirm', form)
    form.name = 'Cost 2'
    refuse()
    await flushPromises()
    expect(modal().props('takenName')).toBe('Cost')

    await modal().vm.$emit('confirm', { name: 'Budget' })
    await modal().vm.$emit('cancel')
    await list.vm.$emit('edit-metadata', descriptor.field_name)
    refuse()
    await flushPromises()
    expect(modal().props('active')).toBe(true)
    expect(modal().props('takenName')).toBe('')
  })
})

// The store gives the column the production owns once it read the columns
// of a production changed elsewhere: a rename may have moved its values.
describe('Productions page, values of the Project columns', () => {
  test.each([
    [
      'the column the production owns',
      { ...descriptor, field_name: 'budget_2025' },
      'budget_2025'
    ],
    ['the cell when Zou already held the column', null, 'budget']
  ])('saves a value under the field name of %s', async (_, owned, key) => {
    const ensureProjectMetadataDescriptor = vi.fn(() => owned)
    const editProduction = vi.fn()
    const { wrapper } = await mountPage({
      actions: { ensureProjectMetadataDescriptor, editProduction }
    })
    const list = wrapper.findComponent({ name: 'ProductionList' })

    await list.vm.$emit('metadata-changed', {
      entry: production,
      descriptor,
      value: 12
    })
    await flushPromises()

    expect(ensureProjectMetadataDescriptor).toHaveBeenCalledWith({
      production,
      descriptor
    })
    expect(editProduction).toHaveBeenCalledWith({
      id: 'production-1',
      data: { [key]: 12 }
    })
  })

  // The API client reports a failed request: anything else is a bug.
  test('leaves a bug of a save to Sentry, and logs a failed request', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const failure = new Error('Bad Gateway')
    errors.markRequestFailure(failure)
    const bug = new TypeError('Cannot read properties of undefined')
    const errorHandler = vi.fn()
    const ensureProjectMetadataDescriptor = vi
      .fn()
      .mockRejectedValueOnce(failure)
      .mockRejectedValueOnce(bug)
    const { wrapper } = await mountPage({
      actions: { ensureProjectMetadataDescriptor },
      errorHandler
    })
    const list = wrapper.findComponent({ name: 'ProductionList' })
    const change = { entry: production, descriptor, value: 12 }

    await list.vm.$emit('metadata-changed', change)
    await flushPromises()
    expect(consoleError).toHaveBeenCalledWith(failure)
    expect(errorHandler).not.toHaveBeenCalled()

    await list.vm.$emit('metadata-changed', change)
    await flushPromises()
    expect(errorHandler).toHaveBeenCalledWith(
      bug,
      expect.anything(),
      expect.anything()
    )
    expect(consoleError).not.toHaveBeenCalledWith(bug)
    consoleError.mockRestore()
  })
})

// Zou sends the column events of every production, and none of those sent
// while the socket was down: the page lists the productions again, with the
// rows shown kept until the answer.
describe('Productions page, columns changed elsewhere', () => {
  const columnEvent = {
    project_id: 'production-1',
    metadata_descriptor_id: 'descriptor-1'
  }
  let socket

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    socket = buildSocket()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  test.each(['metadata-descriptor:new', 'metadata-descriptor:update'])(
    'lists the productions again once after %s events',
    async event => {
      const loadProductions = vi.fn()
      await mountPage({ socket, actions: { loadProductions } })

      // one event per production for a column of all of them
      socket.emit(event, columnEvent)
      socket.emit(event, {
        project_id: 'production-2',
        metadata_descriptor_id: 'descriptor-2'
      })
      await vi.advanceTimersByTimeAsync(500)

      expect(loadProductions.mock.calls).toEqual([
        [undefined],
        [{ isQuiet: true }]
      ])
    }
  )

  // The page may open during a drop: the manager of the socket announces
  // each reconnection. The socket announces every connection, a first one
  // made at once included, which has nothing to catch up.
  test('lists the productions again once the socket comes back', async () => {
    const loadProductions = vi.fn()
    await mountPage({ socket, actions: { loadProductions } })

    socket.emit('connect')
    await vi.advanceTimersByTimeAsync(500)
    expect(loadProductions).toHaveBeenCalledTimes(1)

    socket.io.emit('reconnect', 1)
    await vi.advanceTimersByTimeAsync(500)
    expect(loadProductions.mock.calls).toEqual([
      [undefined],
      [{ isQuiet: true }]
    ])
  })

  test('lists them again once the listing in flight answers', async () => {
    let answer
    const loadProductions = vi
      .fn()
      .mockReturnValueOnce(
        new Promise(resolve => {
          answer = resolve
        })
      )
      .mockResolvedValue()
    await mountPage({ socket, actions: { loadProductions } })

    socket.emit('metadata-descriptor:update', columnEvent)
    await vi.advanceTimersByTimeAsync(500)
    expect(loadProductions).toHaveBeenCalledTimes(1)

    answer()
    await flushPromises()
    expect(loadProductions).toHaveBeenCalledTimes(2)
  })

  test('logs a failed listing, and lists them again on the next change', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const error = new Error('Bad Gateway')
    errors.markRequestFailure(error)
    const loadProductions = vi
      .fn()
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(error)
      .mockResolvedValue()
    await mountPage({ socket, actions: { loadProductions } })

    socket.emit('metadata-descriptor:update', columnEvent)
    await vi.advanceTimersByTimeAsync(500)
    expect(consoleError).toHaveBeenCalledWith(error)

    socket.emit('metadata-descriptor:update', columnEvent)
    await vi.advanceTimersByTimeAsync(500)
    expect(loadProductions).toHaveBeenCalledTimes(3)
  })

  test('stops listening once the page closes', async () => {
    const loadProductions = vi.fn()
    const { wrapper } = await mountPage({
      socket,
      actions: { loadProductions }
    })
    socket.emit('metadata-descriptor:update', columnEvent)

    wrapper.unmount()
    await vi.advanceTimersByTimeAsync(500)

    expect(loadProductions).toHaveBeenCalledTimes(1)
    expect(socket.on).toHaveBeenCalled()
    expect(socket.off.mock.calls).toEqual(socket.on.mock.calls)
    expect(socket.io.on).toHaveBeenCalled()
    expect(socket.io.off.mock.calls).toEqual(socket.io.on.mock.calls)
  })
})
