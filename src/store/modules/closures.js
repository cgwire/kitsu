import { getClosures, setClosures } from '@/lib/time'
import closuresApi from '@/store/api/closures'
import {
  DELETE_CLOSURE_END,
  EDIT_CLOSURE_END,
  LOAD_CLOSURES_END,
  RESET_ALL
} from '@/store/mutation-types'

const initialState = {
  closures: []
}

const state = { ...initialState }

// Each request that fills the list takes a number when it starts: the
// context, the loads of the page and of every tab on closure events or after
// a socket drop, and the changes of this tab. An answer older than one
// already applied is dropped, but the answer of a deletion always applies.
// The list can miss a change until a later load.
let lastLoad = 0
let appliedLoad = 0

export const startClosuresLoad = () => {
  lastLoad += 1
  return lastLoad
}

export const isNewestClosuresLoad = load => {
  if (load <= appliedLoad) return false
  appliedLoad = load
  return true
}

const sendChange = async (request, apply, { isDeletion = false } = {}) => {
  const change = startClosuresLoad()
  const result = await request()
  const isNewest = isNewestClosuresLoad(change)
  if (isNewest || isDeletion) apply(result)
  return result
}

// The business day helpers of lib/time skip the closed days for every page.
// The store shows the list as lib/time keeps it: checked and sorted.
const applyClosures = (state, closures) => {
  setClosures(closures)
  state.closures = getClosures()
}

const getters = {
  closures: state => state.closures
}

const actions = {
  async loadClosures({ commit }) {
    const load = startClosuresLoad()
    const closures = await closuresApi.getClosures()
    if (isNewestClosuresLoad(load)) {
      commit(LOAD_CLOSURES_END, closures)
    }
    return closures
  },

  newClosure({ commit }, data) {
    return sendChange(
      () => closuresApi.newClosure(data),
      closure => commit(EDIT_CLOSURE_END, closure)
    )
  },

  editClosure({ commit }, data) {
    return sendChange(
      () => closuresApi.editClosure(data),
      closure => commit(EDIT_CLOSURE_END, closure)
    )
  },

  async deleteClosure({ commit }, closure) {
    await sendChange(
      () => closuresApi.deleteClosure(closure),
      () => commit(DELETE_CLOSURE_END, closure),
      { isDeletion: true }
    )
    return closure
  }
}

const mutations = {
  [LOAD_CLOSURES_END](state, closures) {
    applyClosures(state, closures)
  },

  [EDIT_CLOSURE_END](state, closure) {
    applyClosures(state, [
      ...state.closures.filter(({ id }) => id !== closure.id),
      closure
    ])
  },

  [DELETE_CLOSURE_END](state, closure) {
    applyClosures(
      state,
      state.closures.filter(({ id }) => id !== closure.id)
    )
  },

  [RESET_ALL](state) {
    applyClosures(state, initialState.closures)
  }
}

export default {
  state,
  getters,
  actions,
  mutations
}
