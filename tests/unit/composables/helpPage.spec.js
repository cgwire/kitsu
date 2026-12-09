// @vitest-environment node

import { effectScope, ref } from 'vue'

import {
  buildDocumentationUrl,
  DOCUMENTATION_URL,
  useHelpPage,
  useHelpPageUrl
} from '@/composables/helpPage'

describe('useHelpPage', () => {
  const scopes = []
  const locale = ref('en')
  const helpPageUrl = useHelpPageUrl(locale)

  const registerPage = path => {
    const scope = effectScope()
    scope.run(() => useHelpPage(path))
    scopes.push(scope)
    return scope
  }

  afterEach(() => {
    scopes.splice(0).forEach(scope => scope.stop())
    locale.value = 'en'
  })

  test('links to the documentation home when no page is registered', () => {
    expect(helpPageUrl.value).toBe(DOCUMENTATION_URL)
  })

  test('links to the page registered by the current page', () => {
    registerPage('guides/scheduling/schedules/')
    expect(helpPageUrl.value).toBe(
      'https://kitsu.cg-wire.com/guides/scheduling/schedules/'
    )
  })

  test('falls back to the documentation home once the page is gone', () => {
    const scope = registerPage('guides/scheduling/schedules/')
    scope.stop()
    expect(helpPageUrl.value).toBe(DOCUMENTATION_URL)
  })

  test('keeps the next page when the previous one unmounts after it', () => {
    const previous = registerPage('guides/production/manage-assets/')
    registerPage('guides/production-structure/manage-shots/')
    previous.stop()
    expect(helpPageUrl.value).toBe(
      'https://kitsu.cg-wire.com/guides/production-structure/manage-shots/'
    )
  })

  test('gives the last registered page precedence', () => {
    registerPage('guides/production/manage-assets/')
    const nested = registerPage('guides/production/breakdown-casting/')
    expect(helpPageUrl.value).toBe(
      'https://kitsu.cg-wire.com/guides/production/breakdown-casting/'
    )
    nested.stop()
    expect(helpPageUrl.value).toBe(
      'https://kitsu.cg-wire.com/guides/production/manage-assets/'
    )
  })

  test('follows a reactive path', () => {
    const path = ref('guides/production/manage-assets/')
    registerPage(path)
    path.value = 'guides/production-structure/manage-shots/'
    expect(helpPageUrl.value).toBe(
      'https://kitsu.cg-wire.com/guides/production-structure/manage-shots/'
    )
    path.value = ''
    expect(helpPageUrl.value).toBe(DOCUMENTATION_URL)
  })

  test('accepts a getter', () => {
    const isShot = ref(false)
    registerPage(() =>
      isShot.value
        ? 'guides/production-structure/manage-shots/'
        : 'guides/production/manage-assets/'
    )
    isShot.value = true
    expect(helpPageUrl.value).toBe(
      'https://kitsu.cg-wire.com/guides/production-structure/manage-shots/'
    )
  })

  test('strips a leading slash so the path stays under the docs root', () => {
    registerPage('/guides/scheduling/schedules/')
    expect(helpPageUrl.value).toBe(
      'https://kitsu.cg-wire.com/guides/scheduling/schedules/'
    )
  })

  describe('language', () => {
    test('links to the French documentation in French', () => {
      locale.value = 'fr'
      registerPage('guides/scheduling/schedules/')
      expect(helpPageUrl.value).toBe(
        'https://kitsu.cg-wire.com/fr/guides/scheduling/schedules/'
      )
    })

    test('links to the Japanese documentation in Japanese', () => {
      locale.value = 'ja'
      registerPage('guides/scheduling/schedules/')
      expect(helpPageUrl.value).toBe(
        'https://kitsu.cg-wire.com/ja/guides/scheduling/schedules/'
      )
    })

    test('links to the translated home without a page', () => {
      locale.value = 'fr'
      expect(helpPageUrl.value).toBe('https://kitsu.cg-wire.com/fr/')
    })

    test('follows a language change', () => {
      registerPage('guides/scheduling/schedules/')
      locale.value = 'ja'
      expect(helpPageUrl.value).toBe(
        'https://kitsu.cg-wire.com/ja/guides/scheduling/schedules/'
      )
    })

    test('falls back to English for an untranslated documentation', () => {
      locale.value = 'de'
      registerPage('guides/scheduling/schedules/')
      expect(helpPageUrl.value).toBe(
        'https://kitsu.cg-wire.com/guides/scheduling/schedules/'
      )
    })
  })
})

describe('buildDocumentationUrl', () => {
  test('links to a page in the language of the interface', () => {
    expect(buildDocumentationUrl('guides/production/assign-tasks/', 'fr')).toBe(
      'https://kitsu.cg-wire.com/fr/guides/production/assign-tasks/'
    )
  })

  test('links to the English page for an untranslated documentation', () => {
    expect(buildDocumentationUrl('/guides/production/assign-tasks/', 'de')).toBe(
      'https://kitsu.cg-wire.com/guides/production/assign-tasks/'
    )
  })
})
