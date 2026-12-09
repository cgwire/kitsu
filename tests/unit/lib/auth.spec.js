// @vitest-environment node

import { vi } from 'vitest'

vi.mock('@/store', () => ({
  default: {
    commit: vi.fn(),
    state: { user: { user: null, isAuthenticated: false } }
  }
}))
vi.mock('superagent', () => ({ default: { get: vi.fn(), post: vi.fn() } }))
vi.mock('@/store/api/client', () => ({
  default: { ppost: vi.fn(), pput: vi.fn(), request: vi.fn() }
}))

import superagent from 'superagent'

import auth from '@/lib/auth'
import store from '@/store'
import client from '@/store/api/client'
import {
  DATA_LOADING_START,
  DATA_LOADING_END,
  USER_LOGIN_FAIL,
  USER_LOGOUT
} from '@/store/mutation-types.js'

describe('auth', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  test('isPasswordValid', () => {
    expect(auth.isPasswordValid('', '')).toBeFalsy()
    expect(auth.isPasswordValid('abc', 'abc')).toBeFalsy()
    expect(auth.isPasswordValid('abcdefgh', 'abc')).toBeFalsy()
    expect(auth.isPasswordValid('abcdefgh', 'abcdefgh')).toBeTruthy()
  })

  describe('isServerLoggedIn', () => {
    const answerWith = error =>
      superagent.get.mockReturnValue({
        timeout: vi.fn().mockRejectedValue(error)
      })

    // No answer says nothing about the session. A check still in flight
    // when the app reopens a page must not empty the user under it.
    test.each([
      ['a timeout', { timeout: 20000 }],
      ['a network error', { crossDomain: true }],
      ['a gateway error', { status: 502 }]
    ])('keeps the session on %s', async (_, fields) => {
      const error = Object.assign(new Error('unreachable'), fields)
      answerWith(error)
      await expect(auth.isServerLoggedIn()).rejects.toBe(error)
      expect(store.commit.mock.calls).toEqual([])
    })

    test.each([401, 422])('ends the session on a %i answer', async status => {
      answerWith(Object.assign(new Error('refused'), { status }))
      await expect(auth.isServerLoggedIn()).resolves.toBeUndefined()
      expect(store.commit.mock.calls).toEqual([[USER_LOGIN_FAIL]])
    })
  })

  describe('requireAuth', () => {
    test('commits DATA_LOADING_END before redirecting to server-down', async () => {
      // Cold load against an unreachable server: without the END commit the
      // ServerDown page stays hidden behind the loading spinner.
      vi.spyOn(auth, 'isServerLoggedIn').mockRejectedValue(
        new Error('unreachable')
      )
      const result = await auth.requireAuth({ fullPath: '/target' }, {})
      expect(result).toEqual({
        name: 'server-down',
        query: { redirect: '/target' }
      })
      expect(store.commit.mock.calls).toEqual([
        [DATA_LOADING_START],
        [DATA_LOADING_END]
      ])
    })
  })

  describe('SSO redirect', () => {
    beforeEach(() => {
      sessionStorage.clear()
    })

    test('restores a saved internal path once', () => {
      auth.saveSSORedirect('/app-login?port=1234&state=s')
      expect(auth.popSSORedirect()).toBe('/app-login?port=1234&state=s')
      expect(auth.popSSORedirect()).toBeUndefined()
    })

    test.each([undefined, '', 'https://evil.com', '//evil.com/path'])(
      'ignores %s',
      path => {
        auth.saveSSORedirect(path)
        expect(auth.popSSORedirect()).toBeUndefined()
      }
    )

    test('ignores a tampered stored value', () => {
      sessionStorage.setItem('sso-redirect', '//evil.com')
      expect(auth.popSSORedirect()).toBeUndefined()
      expect(sessionStorage.getItem('sso-redirect')).toBeNull()
    })

    // An SSO login given up for a password one left its path behind: the
    // next visit of the home page jumped to it.
    test('forgets the path of an SSO login given up for a password', async () => {
      superagent.post.mockReturnValue({
        send: () =>
          Promise.resolve({ body: { login: true, user: { id: 'user-1' } } })
      })
      auth.saveSSORedirect('/productions/production-1/shots')

      await auth.logIn({ email: 'user@studio.com', password: 'secret' })

      expect(auth.popSSORedirect()).toBeUndefined()
    })
  })

  describe('logIn', () => {
    const failWith = fields => {
      const error = Object.assign(new Error('failed'), fields)
      superagent.post.mockReturnValue({ send: () => Promise.reject(error) })
      return error
    }

    // The login page tells a network that does not answer from a server
    // that answers with an error.
    test.each([
      ['no answer', { crossDomain: true }, { network_error: true }],
      [
        'a database down',
        { status: 500, response: { body: { login: false } } },
        { server_error: true }
      ],
      ['a gateway error', { status: 502, response: {} }, { server_error: true }],
      // Superagent drops the response it cannot parse but keeps its status.
      [
        'an unreadable 502 answer',
        { parse: true, status: 502 },
        { server_error: true }
      ],
      [
        'an unreadable 400 answer',
        { parse: true, status: 400 },
        { server_error: true }
      ],
      // A proxy page (nginx 405, firewall 403) in place of Zou: superagent
      // keeps the response but has no parser for its HTML.
      [
        'an HTML 405 answer',
        { status: 405, response: { body: null } },
        { server_error: true }
      ],
      // Zou answers 409 when its authentication setup is broken (no strategy,
      // LDAP group or service account refused): no user can fix that.
      [
        'a broken authentication setup',
        { status: 409, response: { body: { login: false } } },
        { server_error: true }
      ],
      [
        'a wrong password',
        { status: 400, response: { body: { login: false } } },
        {}
      ]
    ])('flags %s', async (_, fields, flags) => {
      const error = failWith(fields)

      await expect(auth.logIn({})).rejects.toBe(error)

      expect({
        network_error: error.network_error,
        server_error: error.server_error
      }).toEqual(flags)
    })

    // A proxy that serves the page of the app in place of Zou answers 200
    // with HTML, which superagent leaves unparsed.
    test('flags an unreadable 200 answer as a server error', async () => {
      superagent.post.mockReturnValue({
        send: () => Promise.resolve({ status: 200, body: null })
      })

      await expect(auth.logIn({})).rejects.toMatchObject({
        server_error: true
      })
    })
  })

  describe('logout', () => {
    const messages = []
    class FakeChannel {
      postMessage(message) {
        messages.push(message)
      }
    }

    beforeEach(() => {
      messages.length = 0
      vi.stubGlobal('BroadcastChannel', FakeChannel)
      vi.stubGlobal('window', { BroadcastChannel: FakeChannel })
    })

    afterEach(() => {
      vi.unstubAllGlobals()
    })

    test('ends the session and tells the other tabs', async () => {
      superagent.get.mockResolvedValue({})

      await auth.logout()

      expect(superagent.get).toHaveBeenCalledWith('/api/auth/logout')
      expect(store.commit.mock.calls).toEqual([[USER_LOGOUT]])
      expect(messages).toEqual(['logout'])
    })

    test('ends the session even when the server does not answer', async () => {
      const error = new Error('offline')
      superagent.get.mockRejectedValue(error)

      await expect(auth.logout()).rejects.toBe(error)

      expect(store.commit.mock.calls).toEqual([[USER_LOGOUT]])
      expect(messages).toEqual(['logout'])
    })
  })

  describe('password reset', () => {
    test('asks for the reset email of an address', () => {
      auth.resetPassword('jane@studio.com')
      expect(client.ppost).toHaveBeenCalledWith('/api/auth/reset-password', {
        email: 'jane@studio.com'
      })
    })

    test('sends the new password with the token of the email', () => {
      auth.resetChangePassword(
        'jane@studio.com',
        'token-1',
        'n3w-secret',
        'n3w-secret'
      )
      expect(client.pput).toHaveBeenCalledWith('/api/auth/reset-password', {
        email: 'jane@studio.com',
        token: 'token-1',
        password: 'n3w-secret',
        password2: 'n3w-secret'
      })
    })

    test('checks the token of a link, 10 seconds at most', () => {
      auth.checkResetToken('jane@studio.com', 'token-1')
      expect(client.request).toHaveBeenCalledWith(
        'POST',
        '/api/auth/reset-password/check',
        { email: 'jane@studio.com', token: 'token-1' },
        { response: 5000, deadline: 10000 }
      )
    })
  })
})
