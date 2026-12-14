import {
  CHANGE_EMAIL,
  CHANGE_PASSWORD,
  LOGIN_RUN,
  LOGIN_SUCCESS,
  LOGIN_FAILURE,
  DATA_LOADING_START,
  DATA_LOADING_END,
  RESET_ALL,
  USER_LOGOUT
} from '@/store/mutation-types'
import auth from '@/lib/auth'
import pickedLocale from '@/lib/picked-locale'
import { coerceTwoFactorPayload } from '@/lib/webauthn'

const initialState = {
  email: '',
  password: '',
  isLoginLoading: false,
  isLoginError: false,
  isDataLoading: false
}

const state = {
  ...initialState
}

// Offline, the reload would show the error page of the browser, and the
// logout has not reached Zou, which keeps the session open: once the network
// is back, the tab logs out again, then reloads.
const reloadWhenOnline = dispatch => {
  if (navigator.onLine) {
    window.location.reload()
  } else {
    window.addEventListener('online', () => dispatch('logout'), { once: true })
  }
}

// A login page reloaded would show its form over that session.
const LOGIN_PATHS = ['/login', '/login/2fa']

// The session to reload into is the one another tab opened: no logout.
const reloadOnceOnline = () => {
  const reload = () => {
    if (LOGIN_PATHS.includes(window.location.pathname)) {
      window.location.assign('/')
    } else {
      window.location.reload()
    }
  }
  if (navigator.onLine) {
    reload()
  } else {
    window.addEventListener('online', reload, { once: true })
  }
}

const getters = {
  email: state => state.email,
  password: state => state.password,
  isLoginLoading: state => state.isLoginLoading,
  isLoginError: state => state.isLoginError,
  isDataLoading: state => state.isDataLoading
}

const actions = {
  changeEmail({ commit }, email) {
    commit(CHANGE_EMAIL, email)
  },

  changePassword({ commit }, password) {
    commit(CHANGE_PASSWORD, password)
  },

  async logIn({ commit, state }, twoFactorPayload) {
    commit(LOGIN_RUN)
    const payload = {
      email: state.email,
      password: state.password,
      ...coerceTwoFactorPayload(twoFactorPayload)
    }
    try {
      await auth.logIn(payload)
      commit(LOGIN_SUCCESS)
    } catch (err) {
      commit(LOGIN_FAILURE)
      throw err
    }
  },

  // RESET_ALL leaves objects of the session in the stores and in their
  // module caches: the reload leaves none of them to the next login in this
  // tab.
  async logout({ commit, dispatch }) {
    this.$socket.disconnect()
    try {
      await auth.logout()
    } finally {
      pickedLocale.clear()
      commit(RESET_ALL)
      reloadWhenOnline(dispatch)
    }
  },

  // Purge this tab's session state without calling the logout API or
  // re-broadcasting (used when another tab already logged out), unless the
  // network is down.
  logoutLocal({ commit, dispatch }) {
    this.$socket.disconnect()
    pickedLocale.clear()
    commit(USER_LOGOUT)
    commit(RESET_ALL)
    reloadWhenOnline(dispatch)
  },

  // Another tab logged in under another account, whose cookie Zou set for
  // this tab too: the tab reloads into that session rather than send
  // requests under another name than the one it shows. The socket stays up:
  // when the browser keeps the page (an annotation not saved yet), a later
  // reconnect or person:update reads the user again and comes back here.
  leaveReplacedSession() {
    pickedLocale.clear()
    reloadOnceOnline()
  },

  // Another tab logged in while this one showed the login page: this tab
  // cleans what its own login would have. The login page would show the
  // password typed here again on Back, the home page would jump to the path
  // of an SSO login given up here, and a language picked here would go to
  // the profile of that login.
  followOtherTabLogin({ commit }) {
    pickedLocale.clear()
    auth.popSSORedirect()
    commit(LOGIN_SUCCESS)
  },

  resetPassword({}, email) {
    return auth.resetPassword(email)
  },

  async checkResetToken({}, { email, token }) {
    const answer = await auth.checkResetToken(email, token)
    // Only a dead link loses its form: setting the password checks the link
    // anyway, so an odd answer must not lock the person out.
    return answer?.valid !== false
  },

  async resetChangePassword({ commit }, { email, token, password, password2 }) {
    await auth.resetChangePassword(email, token, password, password2)
    // Filled in on the login page the reset page leads to.
    commit(CHANGE_EMAIL, email)
    commit(LOGIN_SUCCESS)
  }
}

const mutations = {
  [CHANGE_EMAIL](state, email) {
    state.email = email
  },

  [CHANGE_PASSWORD](state, password) {
    state.password = password
  },

  [LOGIN_RUN](state) {
    state.isLoginLoading = true
    state.isLoginError = false
  },

  [LOGIN_SUCCESS](state) {
    state.isLoginLoading = false
    state.isLoginError = false
    state.password = ''
  },

  [LOGIN_FAILURE](state) {
    state.isLoginLoading = false
    state.isLoginError = true
  },

  [DATA_LOADING_START](state) {
    state.isDataLoading = true
  },

  [DATA_LOADING_END](state) {
    if (state.isDataLoading) {
      state.isDataLoading = false
    }
  },

  [RESET_ALL](state) {
    Object.assign(state, { ...initialState })
  }
}

export default {
  state,
  getters,
  actions,
  mutations
}
