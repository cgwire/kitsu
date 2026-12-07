// @vitest-environment node

import { vi } from 'vitest'
import { computed, effectScope } from 'vue'
import { createStore } from 'vuex'

vi.mock('@/store/api/closures', () => ({
  default: {
    deleteClosure: vi.fn(),
    editClosure: vi.fn(),
    getClosures: vi.fn(),
    newClosure: vi.fn()
  }
}))

import { isWorkingDay, parseSimpleDate, setClosures } from '@/lib/time'
import closuresApi from '@/store/api/closures'
import closuresModule from '@/store/modules/closures'

const christmas = {
  id: 'closure-1',
  date: '2026-12-25',
  end_date: '2026-12-25',
  description: 'Christmas'
}
const summer = {
  id: 'closure-2',
  date: '2026-08-03',
  end_date: '2026-08-21',
  description: 'Summer closure'
}

const isClosed = date => !isWorkingDay(parseSimpleDate(date))

const makeStore = () =>
  createStore({
    modules: {
      closures: {
        ...closuresModule,
        state: () => ({ closures: [] })
      }
    }
  })

describe('closures store', () => {
  afterEach(() => {
    setClosures([])
    vi.clearAllMocks()
  })

  describe('mutations', () => {
    test('orders the closures of a day as the context of Zou', () => {
      const store = makeStore()
      const long = { ...summer, id: 'closure-5' }
      const short = { ...summer, id: 'closure-6', end_date: summer.date }
      const twin = { ...short, id: 'closure-4' }
      store.commit('LOAD_CLOSURES_END', [long, short, twin])
      expect(store.getters.closures).toEqual([twin, short, long])
    })

    test('loads the closures by start date and closes their days', () => {
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      expect(store.getters.closures).toEqual([summer, christmas])
      expect(isClosed('2026-12-25')).toBe(true)
      expect(isClosed('2026-08-10')).toBe(true)
      expect(isClosed('2026-12-24')).toBe(false)
    })

    test('loads no closure from a missing list', () => {
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas])
      store.commit('LOAD_CLOSURES_END', undefined)
      expect(store.getters.closures).toEqual([])
      expect(isClosed('2026-12-25')).toBe(false)
    })

    test('adds a new closure in the order of the start dates', () => {
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas])
      store.commit('EDIT_CLOSURE_END', summer)
      expect(store.getters.closures).toEqual([summer, christmas])
      expect(isClosed('2026-08-03')).toBe(true)
    })

    test('replaces an edited closure and moves its days', () => {
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      const moved = { ...christmas, date: '2026-01-01', end_date: '2026-01-01' }
      store.commit('EDIT_CLOSURE_END', moved)
      expect(store.getters.closures).toEqual([moved, summer])
      expect(isClosed('2026-12-25')).toBe(false)
      expect(isClosed('2026-01-01')).toBe(true)
    })

    test('removes a deleted closure and opens its days again', () => {
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      store.commit('DELETE_CLOSURE_END', summer)
      expect(store.getters.closures).toEqual([christmas])
      expect(isClosed('2026-08-10')).toBe(false)
    })

    test('forgets every closure on a reset', () => {
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas])
      store.commit('RESET_ALL')
      expect(store.getters.closures).toEqual([])
      expect(isClosed('2026-12-25')).toBe(false)
    })

    test('refreshes a computed over the getter', () => {
      const store = makeStore()
      const scope = effectScope()
      scope.run(() => {
        const nbClosures = computed(() => store.getters.closures.length)
        expect(nbClosures.value).toEqual(0)
        store.commit('LOAD_CLOSURES_END', [christmas])
        expect(nbClosures.value).toEqual(1)
        store.commit('EDIT_CLOSURE_END', summer)
        expect(nbClosures.value).toEqual(2)
        store.commit('DELETE_CLOSURE_END', christmas)
        expect(nbClosures.value).toEqual(1)
      })
      scope.stop()
    })
  })

  describe('actions', () => {
    test('loads the closures', async () => {
      closuresApi.getClosures.mockResolvedValue([christmas])
      const store = makeStore()
      await store.dispatch('loadClosures')
      expect(store.getters.closures).toEqual([christmas])
    })

    test('adds a closure with the one Zou sends back', async () => {
      closuresApi.newClosure.mockResolvedValue(christmas)
      const store = makeStore()
      const form = { date: '2026-12-25', end_date: null, description: '' }
      await store.dispatch('newClosure', form)
      expect(closuresApi.newClosure).toHaveBeenCalledWith(form)
      expect(store.getters.closures).toEqual([christmas])
    })

    test('saves the changes of a closure', async () => {
      const edited = { ...christmas, description: 'Noël' }
      closuresApi.editClosure.mockResolvedValue(edited)
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas])
      await store.dispatch('editClosure', edited)
      expect(closuresApi.editClosure).toHaveBeenCalledWith(edited)
      expect(store.getters.closures).toEqual([edited])
    })

    test('deletes a closure', async () => {
      closuresApi.deleteClosure.mockResolvedValue()
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      await store.dispatch('deleteClosure', christmas)
      expect(closuresApi.deleteClosure).toHaveBeenCalledWith(
        christmas
      )
      expect(store.getters.closures).toEqual([summer])
    })

    test('keeps the list when Zou refuses a change', async () => {
      closuresApi.deleteClosure.mockRejectedValue(new Error('403'))
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas])
      await expect(
        store.dispatch('deleteClosure', christmas)
      ).rejects.toThrow('403')
      expect(store.getters.closures).toEqual([christmas])
    })
  })
})
