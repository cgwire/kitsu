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
    vi.resetAllMocks()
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

    // Every change of an admin reloads the list: two changes close together
    // send two reads, which can come back in any order
    test('keeps the answer to the last load', async () => {
      let answerFirstLoad
      closuresApi.getClosures
        .mockReturnValueOnce(
          new Promise(resolve => {
            answerFirstLoad = resolve
          })
        )
        .mockResolvedValueOnce([christmas, summer])
      const store = makeStore()
      const firstLoad = store.dispatch('loadClosures')
      await store.dispatch('loadClosures')
      answerFirstLoad([christmas])
      await firstLoad
      expect(store.getters.closures).toEqual([summer, christmas])
    })

    test('keeps the answer of an earlier load when the last one fails', async () => {
      let answerFirstLoad
      closuresApi.getClosures
        .mockReturnValueOnce(
          new Promise(resolve => {
            answerFirstLoad = resolve
          })
        )
        .mockRejectedValueOnce(new Error('502'))
      const store = makeStore()
      const firstLoad = store.dispatch('loadClosures')
      await expect(store.dispatch('loadClosures')).rejects.toThrow('502')
      answerFirstLoad([christmas])
      await firstLoad
      expect(store.getters.closures).toEqual([christmas])
    })

    // A read sent before a change of this tab can come back without it
    test('keeps a closure added while an older load runs', async () => {
      let answerLoad
      closuresApi.getClosures.mockReturnValueOnce(
        new Promise(resolve => {
          answerLoad = resolve
        })
      )
      closuresApi.newClosure.mockResolvedValue(christmas)
      const store = makeStore()
      const load = store.dispatch('loadClosures')
      await store.dispatch('newClosure', { date: '2026-12-25' })
      answerLoad([])
      await load
      expect(store.getters.closures).toEqual([christmas])
    })

    test('keeps a closure edited while an older load runs', async () => {
      const edited = { ...christmas, description: 'Noël' }
      let answerLoad
      closuresApi.getClosures.mockReturnValueOnce(
        new Promise(resolve => {
          answerLoad = resolve
        })
      )
      closuresApi.editClosure.mockResolvedValue(edited)
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas])
      const load = store.dispatch('loadClosures')
      await store.dispatch('editClosure', edited)
      answerLoad([christmas])
      await load
      expect(store.getters.closures).toEqual([edited])
    })

    test('keeps a closure deleted while an older load runs', async () => {
      let answerLoad
      closuresApi.getClosures.mockReturnValueOnce(
        new Promise(resolve => {
          answerLoad = resolve
        })
      )
      closuresApi.deleteClosure.mockResolvedValue()
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      const load = store.dispatch('loadClosures')
      await store.dispatch('deleteClosure', christmas)
      answerLoad([christmas, summer])
      await load
      expect(store.getters.closures).toEqual([summer])
    })

    // A load sent during a change of this tab brings the changes of the other
    // admins
    test('keeps a load started while a change runs', async () => {
      let answerAdd
      let answerLoad
      closuresApi.newClosure.mockReturnValueOnce(
        new Promise(resolve => {
          answerAdd = resolve
        })
      )
      closuresApi.getClosures.mockReturnValueOnce(
        new Promise(resolve => {
          answerLoad = resolve
        })
      )
      const store = makeStore()
      const add = store.dispatch('newClosure', { date: '2026-12-25' })
      const load = store.dispatch('loadClosures')
      answerAdd(christmas)
      await add
      expect(store.getters.closures).toEqual([christmas])
      answerLoad([christmas, summer])
      await load
      expect(store.getters.closures).toEqual([summer, christmas])
    })

    // The reload of a later change of another admin can come back before a
    // slow answer to a change of this tab, which must not undo the change of
    // the other admin. In the next two tests, that admin deleted the closure.
    test('keeps a newer load over the answer of an edit', async () => {
      const edited = { ...christmas, description: 'Noël' }
      let answerEdit
      closuresApi.editClosure.mockReturnValueOnce(
        new Promise(resolve => {
          answerEdit = resolve
        })
      )
      closuresApi.getClosures.mockResolvedValueOnce([summer])
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      const edit = store.dispatch('editClosure', edited)
      await store.dispatch('loadClosures')
      answerEdit(edited)
      await edit
      expect(store.getters.closures).toEqual([summer])
    })

    test('keeps a newer load over the answer of an addition', async () => {
      let answerAdd
      closuresApi.newClosure.mockReturnValueOnce(
        new Promise(resolve => {
          answerAdd = resolve
        })
      )
      closuresApi.getClosures.mockResolvedValueOnce([summer])
      const store = makeStore()
      const add = store.dispatch('newClosure', { date: '2026-12-25' })
      await store.dispatch('loadClosures')
      answerAdd(christmas)
      await add
      expect(store.getters.closures).toEqual([summer])
    })

    // The answer of a deletion applies even after a newer load: the closure is
    // gone from Zou
    test('applies a deletion over a newer load', async () => {
      let answerDelete
      closuresApi.deleteClosure.mockReturnValueOnce(
        new Promise(resolve => {
          answerDelete = resolve
        })
      )
      closuresApi.getClosures.mockResolvedValueOnce([
        christmas,
        summer
      ])
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      const deletion = store.dispatch('deleteClosure', christmas)
      await store.dispatch('loadClosures')
      answerDelete()
      await deletion
      expect(store.getters.closures).toEqual([summer])
      expect(isClosed('2026-12-25')).toBe(false)
    })

    // A load sent during a deletion of this tab brings the changes of the
    // other admins too
    test('keeps a load started while a deletion runs', async () => {
      const newYear = {
        id: 'closure-3',
        date: '2027-01-01',
        end_date: '2027-01-01',
        description: 'New Year'
      }
      let answerDelete
      let answerLoad
      closuresApi.deleteClosure.mockReturnValueOnce(
        new Promise(resolve => {
          answerDelete = resolve
        })
      )
      closuresApi.getClosures.mockReturnValueOnce(
        new Promise(resolve => {
          answerLoad = resolve
        })
      )
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas, summer])
      const deletion = store.dispatch('deleteClosure', christmas)
      const load = store.dispatch('loadClosures')
      answerDelete()
      await deletion
      expect(store.getters.closures).toEqual([summer])
      answerLoad([summer, newYear])
      await load
      expect(store.getters.closures).toEqual([summer, newYear])
    })

    test('keeps the answer of an older load when a change fails', async () => {
      let answerLoad
      closuresApi.getClosures.mockReturnValueOnce(
        new Promise(resolve => {
          answerLoad = resolve
        })
      )
      closuresApi.deleteClosure.mockRejectedValueOnce(
        new Error('403')
      )
      const store = makeStore()
      store.commit('LOAD_CLOSURES_END', [christmas])
      const load = store.dispatch('loadClosures')
      await expect(
        store.dispatch('deleteClosure', christmas)
      ).rejects.toThrow('403')
      answerLoad([christmas, summer])
      await load
      expect(store.getters.closures).toEqual([summer, christmas])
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
