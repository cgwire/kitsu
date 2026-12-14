// @vitest-environment node

import { vi } from 'vitest'

vi.mock('@/lib/auth', () => ({
  default: {
    checkResetToken: vi.fn(),
    logIn: vi.fn(),
    logout: vi.fn(),
    popSSORedirect: vi.fn(),
    resetChangePassword: vi.fn()
  }
}))

import auth from '@/lib/auth'
import pickedLocale from '@/lib/picked-locale'
import loginStore from '@/store/modules/login'

describe('Login store', () => {
  afterEach(() => {
    vi.clearAllMocks()
  })

  describe('logIn action', () => {
    test('commits LOGIN_SUCCESS and resolves when auth succeeds', async () => {
      auth.logIn.mockResolvedValue({ id: 'u1' })
      const commit = vi.fn()
      const state = { email: 'user@studio.com', password: 'secret' }

      // No payload = plain login without 2FA (the common case).
      await loginStore.actions.logIn({ commit, state }, undefined)

      expect(auth.logIn).toHaveBeenCalledWith(
        expect.objectContaining({ email: 'user@studio.com' })
      )
      const committed = commit.mock.calls.map(c => c[0])
      expect(committed).toContain('LOGIN_RUN')
      expect(committed).toContain('LOGIN_SUCCESS')
    })

    test('commits LOGIN_FAILURE and rethrows when auth fails', async () => {
      const failure = new Error('bad credentials')
      auth.logIn.mockRejectedValue(failure)
      const commit = vi.fn()
      const state = { email: 'user@studio.com', password: 'secret' }

      await expect(
        loginStore.actions.logIn({ commit, state }, {})
      ).rejects.toBe(failure)

      const committed = commit.mock.calls.map(c => c[0])
      expect(committed).toContain('LOGIN_FAILURE')
      expect(committed).not.toContain('LOGIN_SUCCESS')
    })
  })

  describe('resetChangePassword action', () => {
    test('fills in the login email once the password is set', async () => {
      auth.resetChangePassword.mockResolvedValue({ success: true })
      const commit = vi.fn()

      await loginStore.actions.resetChangePassword(
        { commit },
        {
          email: 'jane@studio.com',
          token: 'token-1',
          password: 'a strong password',
          password2: 'a strong password'
        }
      )

      expect(commit).toHaveBeenCalledWith('CHANGE_EMAIL', 'jane@studio.com')
    })
  })

  describe('checkResetToken action', () => {
    test('tells if the link is valid', async () => {
      const link = { email: 'jane@studio.com', token: 'token-1' }
      for (const valid of [true, false]) {
        auth.checkResetToken.mockResolvedValue({ valid })
        expect(await loginStore.actions.checkResetToken({}, link)).toBe(valid)
      }

      expect(auth.checkResetToken).toHaveBeenCalledWith(
        'jane@studio.com',
        'token-1'
      )
    })

    test('takes any answer but false for a valid link', async () => {
      const link = { email: 'jane@studio.com', token: 'token-1' }
      for (const answer of [{}, { valid: 'no' }, null]) {
        auth.checkResetToken.mockResolvedValue(answer)
        expect(await loginStore.actions.checkResetToken({}, link)).toBe(true)
      }
    })
  })

  describe('LOGIN_SUCCESS mutation', () => {
    test('clears the password from the store', () => {
      const state = { isLoginLoading: true, isLoginError: false, password: 's' }
      loginStore.mutations.LOGIN_SUCCESS(state)
      expect(state.password).toBe('')
    })
  })

  // What a login in this tab would clean.
  describe('followOtherTabLogin action', () => {
    const follow = () => {
      const state = {
        ...loginStore.state,
        email: 'user@studio.com',
        password: 'secret'
      }
      const commit = type => loginStore.mutations[type](state)
      loginStore.actions.followOtherTabLogin({ commit, state })
      return state
    }

    afterEach(() => {
      pickedLocale.clear()
    })

    // The login page would show it again on Back.
    test('clears the password typed in this tab', () => {
      const state = follow()

      expect(state.password).toBe('')
      expect(state.email).toBe('user@studio.com')
    })

    // The home page would jump to it.
    test('drops the path of an SSO login given up in this tab', () => {
      follow()

      expect(auth.popSSORedirect).toHaveBeenCalled()
    })

    // It would go to the profile of that login.
    test('drops the language picked on the login page', () => {
      pickedLocale.set('fr_FR')

      follow()

      expect(pickedLocale.get()).toBeNull()
    })
  })

  describe('logout actions', () => {
    const store = { $socket: { disconnect: vi.fn() } }
    let page

    beforeEach(() => {
      page = new EventTarget()
      page.location = { assign: vi.fn(), pathname: '/', reload: vi.fn() }
      vi.stubGlobal('window', page)
      vi.stubGlobal('navigator', { onLine: true })
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    test('reload the tab once logged out', async () => {
      auth.logout.mockResolvedValue()
      const commit = vi.fn()

      await loginStore.actions.logout.call(store, { commit })

      expect(store.$socket.disconnect).toHaveBeenCalled()
      expect(commit).toHaveBeenCalledWith('RESET_ALL')
      expect(page.location.reload).toHaveBeenCalled()
    })

    test('reload the tab even when the logout request fails', async () => {
      const failure = new Error('Request has been terminated')
      auth.logout.mockRejectedValue(failure)
      const commit = vi.fn()

      await expect(
        loginStore.actions.logout.call(store, { commit })
      ).rejects.toBe(failure)

      expect(commit).toHaveBeenCalledWith('RESET_ALL')
      expect(page.location.reload).toHaveBeenCalled()
    })

    test('reload the tab when another tab logged out', () => {
      const commit = vi.fn()

      loginStore.actions.logoutLocal.call(store, { commit })

      expect(commit).toHaveBeenCalledWith('USER_LOGOUT')
      expect(commit).toHaveBeenCalledWith('RESET_ALL')
      expect(page.location.reload).toHaveBeenCalled()
    })

    test('reload the tab when another tab opened another session', () => {
      loginStore.actions.leaveReplacedSession.call(store)

      expect(page.location.reload).toHaveBeenCalled()
    })

    // Reloaded, a login page would show its form over that session.
    test.each(['/login', '/login/2fa'])(
      'open the home page from %s when another tab opened another session',
      pathname => {
        page.location.pathname = pathname

        loginStore.actions.leaveReplacedSession.call(store)

        expect(page.location.assign).toHaveBeenCalledWith('/')
        expect(page.location.reload).not.toHaveBeenCalled()
      }
    )

    // An annotation not saved yet makes the browser ask before the reload:
    // a tab kept open still reads the user again on a socket reconnect.
    test('keep the socket when another tab opened another session', () => {
      loginStore.actions.leaveReplacedSession.call(store)

      expect(store.$socket.disconnect).not.toHaveBeenCalled()
    })

    // It would land in the next profile of the tab.
    describe('language picked before login', () => {
      beforeEach(() => {
        pickedLocale.set('fr_FR')
      })

      afterEach(() => {
        pickedLocale.clear()
      })

      test('goes with the logout', async () => {
        auth.logout.mockResolvedValue()

        await loginStore.actions.logout.call(store, { commit: vi.fn() })

        expect(pickedLocale.get()).toBeNull()
      })

      test('goes even when the logout request fails', async () => {
        const failure = new Error('Request has been terminated')
        auth.logout.mockRejectedValue(failure)

        await expect(
          loginStore.actions.logout.call(store, { commit: vi.fn() })
        ).rejects.toBe(failure)

        expect(pickedLocale.get()).toBeNull()
      })

      test('goes with the logout of another tab', () => {
        loginStore.actions.logoutLocal.call(store, { commit: vi.fn() })

        expect(pickedLocale.get()).toBeNull()
      })

      test('goes when another tab opens another session', () => {
        loginStore.actions.leaveReplacedSession.call(store)

        expect(pickedLocale.get()).toBeNull()
      })
    })

    // Offline, the reload would show the error page of the browser, and the
    // session would stay open on Zou.
    describe('offline', () => {
      const context = () => {
        const commit = vi.fn()
        const dispatch = vi.fn(name =>
          loginStore.actions[name].call(store, { commit, dispatch })
        )
        return { commit, dispatch }
      }

      const goOnline = () => {
        navigator.onLine = true
        page.dispatchEvent(new Event('online'))
      }

      beforeEach(() => {
        navigator.onLine = false
      })

      test('log out again once the network is back, then reload', async () => {
        const failure = new Error('Request has been terminated')
        auth.logout.mockRejectedValueOnce(failure).mockResolvedValueOnce()
        const { commit, dispatch } = context()

        await expect(
          loginStore.actions.logout.call(store, { commit, dispatch })
        ).rejects.toBe(failure)

        expect(commit).toHaveBeenCalledWith('RESET_ALL')
        expect(page.location.reload).not.toHaveBeenCalled()

        goOnline()
        await dispatch.mock.results[0].value

        expect(auth.logout).toHaveBeenCalledTimes(2)
        expect(page.location.reload).toHaveBeenCalledTimes(1)
      })

      test('log out once the network is back when another tab logged out', async () => {
        auth.logout.mockResolvedValue()
        const { commit, dispatch } = context()

        loginStore.actions.logoutLocal.call(store, { commit, dispatch })

        expect(commit).toHaveBeenCalledWith('RESET_ALL')
        expect(page.location.reload).not.toHaveBeenCalled()

        goOnline()
        await dispatch.mock.results[0].value

        expect(auth.logout).toHaveBeenCalledTimes(1)
        expect(page.location.reload).toHaveBeenCalledTimes(1)
      })

      // The session is the one another tab opened: nothing to log out.
      test('reload once the network is back when another tab logged in', () => {
        loginStore.actions.leaveReplacedSession.call(store)

        expect(page.location.reload).not.toHaveBeenCalled()

        goOnline()

        expect(page.location.reload).toHaveBeenCalledTimes(1)
        expect(auth.logout).not.toHaveBeenCalled()
      })

      test('open the home page from a login page once the network is back', () => {
        page.location.pathname = '/login'

        loginStore.actions.leaveReplacedSession.call(store)

        expect(page.location.assign).not.toHaveBeenCalled()

        goOnline()

        expect(page.location.assign).toHaveBeenCalledWith('/')
        expect(page.location.reload).not.toHaveBeenCalled()
      })
    })
  })
})
