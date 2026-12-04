// @vitest-environment node

import { vi } from 'vitest'

// The API client listens to the XHR of a request right after request.then()
// to time its headers (request() in src/store/api/client.js). Kitsu ships
// the browser build of superagent, the file its "browser" field maps to.
class FakeXhr extends EventTarget {
  open() {}
  setRequestHeader() {}
  send() {}
}

describe('superagent', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test('creates the XHR of a request as then() sends it', async () => {
    vi.stubGlobal('window', { XMLHttpRequest: FakeXhr })
    const { default: superagent } = await import('superagent/lib/client.js')
    const request = superagent('GET', '/api/data/a')
    request.then(() => null).catch(() => null)
    expect(request.xhr).toBeInstanceOf(FakeXhr)
  })
})
