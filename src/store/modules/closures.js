import { compareClosures, setClosures } from '@/lib/time'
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

// The business day helpers of lib/time skip the closed days for every page
const applyClosures = (state, closures) => {
  state.closures = (Array.isArray(closures) ? closures : [])
    .filter(closure => typeof closure?.date === 'string')
    .sort(compareClosures)
  setClosures(state.closures)
}

const getters = {
  closures: state => state.closures
}

const actions = {
  async loadClosures({ commit }) {
    const closures = await closuresApi.getClosures()
    commit(LOAD_CLOSURES_END, closures)
    return closures
  },

  async newClosure({ commit }, data) {
    const closure = await closuresApi.newClosure(data)
    commit(EDIT_CLOSURE_END, closure)
    return closure
  },

  async editClosure({ commit }, data) {
    const closure = await closuresApi.editClosure(data)
    commit(EDIT_CLOSURE_END, closure)
    return closure
  },

  async deleteClosure({ commit }, closure) {
    await closuresApi.deleteClosure(closure)
    commit(DELETE_CLOSURE_END, closure)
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
