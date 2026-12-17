import { flushPromises, shallowMount } from '@vue/test-utils'
import moment from 'moment-timezone'
import { createRouter, createWebHashHistory } from 'vue-router'
import { createStore } from 'vuex'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({
    t: (key, params) => (params ? `${key} ${JSON.stringify(params)}` : key)
  })
}))
vi.mock('@unhead/vue', () => ({ useHead: vi.fn() }))

import ClosureList from '@/components/lists/ClosureList.vue'
import DeleteModal from '@/components/modals/DeleteModal.vue'
import EditClosureModal from '@/components/modals/EditClosureModal.vue'
import Closures from '@/components/pages/Closures.vue'
import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

// In the order of the store: by start date
const closures = [
  {
    id: 'closure-1',
    date: '2026-08-03',
    end_date: '2026-08-21',
    description: 'Summer closure'
  },
  {
    id: 'closure-2',
    date: '2026-11-11',
    end_date: '2026-11-11',
    description: 'Armistice'
  },
  { id: 'closure-3', date: '2026-12-07', end_date: '2026-12-07' },
  {
    id: 'closure-4',
    date: '2026-12-08',
    end_date: '2026-12-08',
    description: 'Inventory'
  },
  {
    id: 'closure-5',
    date: '2026-12-25',
    end_date: '2026-12-25',
    description: 'Christmas'
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes: [{ path: '/closures', component: { template: '<div />' } }]
})

const mountPage = async ({ dispatch = () => Promise.resolve(), tab } = {}) => {
  const store = createStore({
    getters: {
      dateFormat: () => 'DD/MM/YYYY',
      closures: () => closures
    }
  })
  store.dispatch = vi.fn(dispatch)
  await router.push({ path: '/closures', query: tab ? { tab } : {} })
  await router.isReady()
  const wrapper = shallowMount(Closures, {
    global: { plugins: [store, router], stubs: { PanelLayout: false } }
  })
  await flushPromises()
  return { store, wrapper }
}

const list = wrapper => wrapper.findComponent(ClosureList)
const listedIds = wrapper => list(wrapper).props('entries').map(({ id }) => id)
const editModal = wrapper => wrapper.findComponent(EditClosureModal)
const deleteModal = wrapper => wrapper.findComponent(DeleteModal)

describe('Closures', () => {
  // Monday 7 December 2026 at 20:00 UTC: already Tuesday 8 in Tokyo, the
  // zone of the user profile
  beforeEach(() => {
    moment.tz.setDefault('Asia/Tokyo')
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-07T20:00:00Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    moment.tz.setDefault()
  })

  it('loads the closures', async () => {
    const { store, wrapper } = await mountPage()

    expect(store.dispatch).toHaveBeenCalledWith('loadClosures')
    expect(list(wrapper).props('isLoading')).toBe(false)
    expect(list(wrapper).props('isError')).toBe(false)
  })

  it('shows the error of the load', async () => {
    const error = new Error('Bad Gateway')
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { wrapper } = await mountPage({ dispatch: () => Promise.reject(error) })

    expect(list(wrapper).props('isError')).toBe(true)
    expect(consoleError).toHaveBeenCalledWith(error)
  })

  it('names its tabs and its add button', async () => {
    const { wrapper } = await mountPage()
    const header = wrapper.findComponent(ListPageHeader)

    expect(header.props('tabs')).toEqual([
      { name: 'upcoming', label: 'closures.upcoming' },
      { name: 'past', label: 'closures.past' }
    ])
    expect(header.props('newEntryLabel')).toBe('closures.add')
    expect(header.props('isExportable')).toBe(false)
  })

  // A closure stays upcoming until the end of its last day for the user
  it('lists the upcoming closures by default, the nearest first', async () => {
    const { wrapper } = await mountPage()

    expect(wrapper.findComponent(ListPageHeader).props('activeTab')).toBe(
      'upcoming'
    )
    expect(listedIds(wrapper)).toEqual(['closure-4', 'closure-5'])
    expect(list(wrapper).props('emptyText')).toBe(
      'closures.empty_upcoming'
    )
  })

  it('lists the past closures on the Past tab, the newest first', async () => {
    const { wrapper } = await mountPage({ tab: 'past' })

    expect(wrapper.findComponent(ListPageHeader).props('activeTab')).toBe(
      'past'
    )
    expect(listedIds(wrapper)).toEqual(['closure-3', 'closure-2', 'closure-1'])
    expect(list(wrapper).props('emptyText')).toBe('closures.empty_past')
  })

  it('follows a change of tab', async () => {
    const { wrapper } = await mountPage()

    await router.push({ path: '/closures', query: { tab: 'past' } })
    await flushPromises()

    expect(listedIds(wrapper)).toEqual(['closure-3', 'closure-2', 'closure-1'])
  })

  describe('form', () => {
    const form = {
      date: new Date('2026-12-24T00:00:00Z'),
      end_date: new Date('2026-12-24T00:00:00Z'),
      description: 'Christmas Eve'
    }

    it('adds a closure', async () => {
      const { store, wrapper } = await mountPage()

      await wrapper.findComponent(ListPageHeader).vm.$emit('new-clicked')
      expect(editModal(wrapper).props('active')).toBe(true)
      expect(editModal(wrapper).props('closureToEdit')).toEqual({})
      // its list deletes, with a confirmation
      expect(editModal(wrapper).props('deletable')).toBe(false)

      await editModal(wrapper).vm.$emit('confirm', form)
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith('newClosure', form)
      expect(editModal(wrapper).props('active')).toBe(false)
    })

    it('edits a closure', async () => {
      const { store, wrapper } = await mountPage()

      await list(wrapper).vm.$emit('edit-clicked', closures[4])
      expect(editModal(wrapper).props('active')).toBe(true)
      expect(editModal(wrapper).props('closureToEdit')).toEqual(closures[4])

      await editModal(wrapper).vm.$emit('confirm', form)
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith('editClosure', {
        ...form,
        id: 'closure-5'
      })
      expect(editModal(wrapper).props('active')).toBe(false)
    })

    it('keeps the form open on an error, until the next opening', async () => {
      const error = new Error('Bad Request')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper } = await mountPage({
        dispatch: action =>
          action === 'newClosure'
            ? Promise.reject(error)
            : Promise.resolve()
      })

      await wrapper.findComponent(ListPageHeader).vm.$emit('new-clicked')
      await editModal(wrapper).vm.$emit('confirm', form)
      await flushPromises()

      expect(editModal(wrapper).props('active')).toBe(true)
      expect(editModal(wrapper).props('isError')).toBe(true)
      expect(editModal(wrapper).props('isLoading')).toBe(false)
      expect(consoleError).toHaveBeenCalledWith(error)

      await editModal(wrapper).vm.$emit('cancel')
      await wrapper.findComponent(ListPageHeader).vm.$emit('new-clicked')
      expect(editModal(wrapper).props('isError')).toBe(false)
    })

    // The answer of a save sent before Cancel belongs to the form it came
    // from: the form opened since stays open, idle, and without an error
    const saveError = new Error('Bad Request')
    it.each([
      ['fails', (_resolve, reject) => reject(saveError), [[saveError]]],
      ['succeeds', resolve => resolve(), []]
    ])(
      'leaves a form opened again alone when an earlier save %s',
      async (_name, answer, loggedErrors) => {
        const consoleError = vi
          .spyOn(console, 'error')
          .mockImplementation(() => {})
        let resolve, reject
        const { wrapper } = await mountPage({
          dispatch: action =>
            action === 'newClosure'
              ? new Promise((...callbacks) => ([resolve, reject] = callbacks))
              : Promise.resolve()
        })
        const header = wrapper.findComponent(ListPageHeader)

        await header.vm.$emit('new-clicked')
        await editModal(wrapper).vm.$emit('confirm', form)
        expect(editModal(wrapper).props('isLoading')).toBe(true)
        await editModal(wrapper).vm.$emit('cancel')
        await header.vm.$emit('new-clicked')
        expect(editModal(wrapper).props('isLoading')).toBe(false)

        answer(resolve, reject)
        await flushPromises()

        expect(editModal(wrapper).props('active')).toBe(true)
        expect(editModal(wrapper).props('isLoading')).toBe(false)
        expect(editModal(wrapper).props('isError')).toBe(false)
        expect(consoleError.mock.calls).toEqual(loggedErrors)
      }
    )
  })

  describe('deletion', () => {
    it('deletes a closure', async () => {
      const { store, wrapper } = await mountPage()

      await list(wrapper).vm.$emit('delete-clicked', closures[4])
      expect(deleteModal(wrapper).props('active')).toBe(true)
      expect(deleteModal(wrapper).props('text')).toBe(
        'closures.delete_text {"name":"Christmas (25/12/2026)"}'
      )

      await deleteModal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(store.dispatch).toHaveBeenCalledWith(
        'deleteClosure',
        closures[4]
      )
      expect(deleteModal(wrapper).props('active')).toBe(false)
    })

    it('names the closure to delete by its description and its dates', async () => {
      const { wrapper } = await mountPage({ tab: 'past' })

      await list(wrapper).vm.$emit('delete-clicked', closures[0])
      expect(deleteModal(wrapper).props('text')).toBe(
        'closures.delete_text {"name":"Summer closure (03/08/2026 - 21/08/2026)"}'
      )

      await list(wrapper).vm.$emit('delete-clicked', closures[2])
      expect(deleteModal(wrapper).props('text')).toBe(
        'closures.delete_text {"name":"closures.default_description (07/12/2026)"}'
      )
    })

    it('keeps the confirmation open on an error', async () => {
      const error = new Error('Bad Gateway')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      const { wrapper } = await mountPage({
        dispatch: action =>
          action === 'deleteClosure'
            ? Promise.reject(error)
            : Promise.resolve()
      })

      await list(wrapper).vm.$emit('delete-clicked', closures[4])
      await deleteModal(wrapper).vm.$emit('confirm')
      await flushPromises()

      expect(deleteModal(wrapper).props('active')).toBe(true)
      expect(deleteModal(wrapper).props('isError')).toBe(true)
      expect(deleteModal(wrapper).props('errorText')).toBe(
        'closures.delete_error'
      )
      expect(consoleError).toHaveBeenCalledWith(error)
    })

    it('leaves a confirmation opened again alone when an earlier deletion fails', async () => {
      const error = new Error('Bad Gateway')
      const consoleError = vi
        .spyOn(console, 'error')
        .mockImplementation(() => {})
      let failDeletion
      const { wrapper } = await mountPage({
        dispatch: action =>
          action === 'deleteClosure'
            ? new Promise((_resolve, reject) => (failDeletion = reject))
            : Promise.resolve()
      })

      await list(wrapper).vm.$emit('delete-clicked', closures[4])
      await deleteModal(wrapper).vm.$emit('confirm')
      await deleteModal(wrapper).vm.$emit('cancel')
      await list(wrapper).vm.$emit('delete-clicked', closures[3])
      expect(deleteModal(wrapper).props('isLoading')).toBe(false)

      failDeletion(error)
      await flushPromises()

      expect(deleteModal(wrapper).props('active')).toBe(true)
      expect(deleteModal(wrapper).props('isLoading')).toBe(false)
      expect(deleteModal(wrapper).props('isError')).toBe(false)
      expect(consoleError).toHaveBeenCalledWith(error)
    })
  })
})
