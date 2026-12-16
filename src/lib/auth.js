import superagent from 'superagent'

import store from '@/store'
import client from '@/store/api/client'
import {
  DATA_LOADING_START,
  DATA_LOADING_END,
  SET_ORGANISATION,
  USER_LOGIN,
  USER_LOGOUT,
  USER_LOGIN_FAIL
} from '@/store/mutation-types.js'

let channel
const AUTHENTICATED_REQUEST_TIMEOUT_MS = 20000
const SSO_REDIRECT_KEY = 'sso-redirect'

// A path starting with // would be read as another host.
const isInternalPath = path =>
  typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')

const auth = {
  async logIn(payload) {
    let res
    try {
      res = await superagent.post('/api/auth/login').send(payload)
    } catch (err) {
      const body = err.response?.body
      if (body) {
        if (body.default_password) {
          err.default_password = body.default_password
          err.token = body.token
        }
        if (body.too_many_failed_login_attemps) {
          err.too_many_failed_login_attemps = true
        }
        if (body.wrong_OTP) {
          err.wrong_OTP = true
        }
        if (body.missing_OTP) {
          err.missing_OTP = true
          err.preferred_two_factor_authentication =
            body.preferred_two_factor_authentication
          err.two_factor_authentication_enabled =
            body.two_factor_authentication_enabled
        }
        if (body.unactive) {
          err.unactive = true
        }
      }
      // Every error of Zou on this route is JSON: an answer without a body
      // superagent could read comes from something else (a proxy page, a
      // broken answer). Zou answers 409 when its authentication setup is
      // broken.
      if (!err.status) {
        err.network_error = true
      } else if (err.status >= 500 || err.status === 409 || !body) {
        err.server_error = true
      }
      throw err
    }

    // A proxy serving the page of the app in place of Zou answers HTML,
    // which superagent leaves unparsed.
    if (!res.body) {
      const err = new Error('Unreadable login answer')
      err.server_error = true
      throw err
    }

    if (!res.body.login) {
      store.commit(USER_LOGIN_FAIL)
      throw new Error('Login failed')
    }

    const user = res.body.user
    store.commit(USER_LOGIN, user)
    auth.postLoginMessage(user)

    if (res.body.two_factor_authentication_required) {
      const err = new Error('Two-factor authentication required')
      err.two_factor_authentication_required = true
      throw err
    }

    // The path an SSO login given up on the way left for the home page.
    sessionStorage.removeItem(SSO_REDIRECT_KEY)
    store.commit(DATA_LOADING_START)
    return user
  },

  async logout() {
    try {
      await superagent.get('/api/auth/logout')
    } finally {
      store.commit(USER_LOGOUT)
      this.postBroadcastMessage('logout')
    }
  },

  resetPassword(email) {
    const data = { email }
    return client.ppost('/api/auth/reset-password', data)
  },

  // The reset page hides its form until the answer: with no answer after 5
  // seconds, or 10 in all, it shows it anyway, and setting the password
  // checks the link.
  checkResetToken(email, token) {
    return client.request(
      'POST',
      '/api/auth/reset-password/check',
      { email, token },
      { response: 5000, deadline: 10000 }
    )
  },

  resetChangePassword(email, token, password, password2) {
    const data = {
      email,
      token,
      password,
      password2
    }
    return client.pput('/api/auth/reset-password', data)
  },

  // Resolves when the server answered (authenticated or not), rejects when
  // the server is unreachable. Only an answer can end the session: a check
  // failing late would otherwise empty the user under a mounted page.
  async isServerLoggedIn() {
    let res
    try {
      res = await superagent
        .get('/api/auth/authenticated')
        .timeout(AUTHENTICATED_REQUEST_TIMEOUT_MS)
    } catch (err) {
      if (![401, 422].includes(err.status)) throw err
      store.commit(USER_LOGIN_FAIL)
      return
    }

    if (res.body === null) {
      store.commit(USER_LOGIN_FAIL)
      return
    }

    const user = res.body.user
    const organisation = res.body.organisation || {}
    store.commit(SET_ORGANISATION, organisation)
    store.commit(USER_LOGIN, user)
    // An answer without a user fails further on, where Sentry sees it.
    if (user) auth.postLoginMessage(user)
  },

  // Needed for router to know if a redirection to login page is required or
  // not. Resolves to a route location to redirect to, or undefined to let the
  // navigation proceed.
  async requireAuth(to, from) {
    store.commit(DATA_LOADING_START)

    if (store.state.user.user === null) {
      try {
        await auth.isServerLoggedIn()
      } catch {
        store.commit(DATA_LOADING_END)
        return {
          name: 'server-down',
          query: { redirect: to.fullPath }
        }
      }
    }

    if (!store.state.user.isAuthenticated) {
      store.commit(DATA_LOADING_END)
      return {
        name: 'login',
        query: { redirect: to.fullPath }
      }
    }
  },

  // SSO logins leave the app and come back on the home page, which drops
  // the redirect query of the login page.
  saveSSORedirect(path) {
    if (isInternalPath(path)) sessionStorage.setItem(SSO_REDIRECT_KEY, path)
  },

  popSSORedirect() {
    const path = sessionStorage.getItem(SSO_REDIRECT_KEY)
    sessionStorage.removeItem(SSO_REDIRECT_KEY)
    return isInternalPath(path) ? path : undefined
  },

  // Null unless the query can build a safe loopback callback. The app name
  // is a label the app picked itself, not a verified identity.
  parseAppLoginQuery({ port, code_challenge, state, app_name }) {
    const portNumber = Number(port)
    const isValid =
      /^\d+$/.test(port) &&
      portNumber >= 1024 &&
      portNumber <= 65535 &&
      /^[A-Za-z0-9_-]{43}$/.test(code_challenge) &&
      typeof state === 'string' &&
      state.length > 0
    if (!isValid) return null
    return {
      port: portNumber,
      codeChallenge: code_challenge,
      state,
      appName: typeof app_name === 'string' ? app_name.slice(0, 50) : ''
    }
  },

  createAppLoginCode(codeChallenge) {
    return client.ppost('/api/auth/app-login/code', {
      code_challenge: codeChallenge
    })
  },

  isPasswordValid(password, password2) {
    return password.length >= 8 && password === password2
  },

  getBroadcastChannel() {
    if (!channel && 'BroadcastChannel' in window) {
      channel = new BroadcastChannel('auth')
    }
    return channel
  },

  postBroadcastMessage(message) {
    const channel = this.getBroadcastChannel()
    channel?.postMessage(message)
  },

  // Zou sets the session cookie for every tab of the browser: the other tabs
  // learn whose session their requests now carry.
  postLoginMessage(user) {
    this.postBroadcastMessage({ type: 'login', userId: user.id })
  }
}
export default auth
