import { computed, onScopeDispose, shallowRef, toValue } from 'vue'

export const DOCUMENTATION_URL = 'https://kitsu.cg-wire.com/'

// The languages of the documentation besides English, which mirror its paths
// under their own folder.
const DOCUMENTATION_LANGUAGES = ['fr', 'ja']

// A stack rather than a single value: the next page can register before the
// previous one unmounts, and a page nested in another one takes precedence
// while it lives.
const helpPages = shallowRef([])

/**
 * URL of a page of the documentation, in the given language when the
 * documentation has it, else in English.
 *
 * @param {string} path - path of the page under the documentation root
 * @param {string} language - locale of the interface
 */
export const buildDocumentationUrl = (path, language) => {
  const root = DOCUMENTATION_LANGUAGES.includes(language)
    ? `${DOCUMENTATION_URL}${language}/`
    : DOCUMENTATION_URL
  return `${root}${path ? path.replace(/^\/+/, '') : ''}`
}

/**
 * URL of the documentation page registered by the page on screen, in the
 * language of the interface when the documentation has it, else in English.
 *
 * @param {import('vue').Ref<string>} locale - locale of vue-i18n
 */
export const useHelpPageUrl = locale =>
  computed(() => {
    const page = helpPages.value[helpPages.value.length - 1]
    const path = page ? toValue(page.path) : ''
    return buildDocumentationUrl(path, toValue(locale))
  })

/**
 * Points the help button of the topbar to a page of the user documentation
 * while the calling component lives.
 *
 * @param {string|import('vue').Ref<string>|Function} path - path of the page
 *   under the documentation root, such as 'guides/scheduling/schedules/'
 */
export const useHelpPage = path => {
  const page = { path }
  helpPages.value = [...helpPages.value, page]
  onScopeDispose(() => {
    helpPages.value = helpPages.value.filter(item => item !== page)
  })
}
