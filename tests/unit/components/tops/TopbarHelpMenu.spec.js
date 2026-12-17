vi.unmock('@/composables/tour')

import { createApp, effectScope, nextTick } from 'vue'
import { createStore } from 'vuex'

import { useHelpPage } from '@/composables/helpPage'
import { TOURS_KEY, TOURS_OFF_KEY, useTour } from '@/composables/tour'
import i18n, { loadLocaleMessages } from '@/lib/i18n'
import localPreferences from '@/lib/preferences'

import TopbarHelpMenu from '@/components/tops/TopbarHelpMenu.vue'

import { mountWithI18n } from '../../fixtures/i18n'

const popoverTitle = () =>
  document.querySelector('.driver-popover-title')?.textContent

describe('TopbarHelpMenu', () => {
  const scopes = []
  let wrapper

  const runInScope = callback => {
    const scope = effectScope()
    const user = { id: 'user-1', created_at: new Date().toISOString() }
    createApp({})
      .use(createStore({ getters: { user: () => user } }))
      .runWithContext(() => scope.run(callback))
    scopes.push(scope)
    return scope
  }

  const registerTour = ({ status, isReady = false } = {}) => {
    if (status) {
      localPreferences.setObjectPreference(TOURS_KEY, {
        assets: { status, step: 'intro' }
      })
    }
    runInScope(() =>
      useTour({
        id: 'assets',
        isReady,
        steps: () => [{ id: 'intro', title: 'Intro' }]
      })
    )
  }

  const mountMenu = () => {
    wrapper = mountWithI18n(TopbarHelpMenu, { attachTo: document.body })
  }

  const helpHref = () => wrapper.find('a.help-button').attributes('href')
  const menu = () => wrapper.find('[role="menu"]')
  const menuItems = () => wrapper.findAll('[role="menuitem"]')
  const openMenu = () => wrapper.find('button.help-button').trigger('click')

  afterEach(async () => {
    wrapper?.unmount()
    scopes.splice(0).forEach(scope => scope.stop())
    await vi.waitFor(() => expect(popoverTitle()).toBeUndefined())
    localStorage.clear()
    i18n.global.locale.value = 'en'
  })

  describe('without a tour on the page', () => {
    test('links to the documentation home by default', () => {
      mountMenu()
      expect(helpHref()).toBe('https://kitsu.cg-wire.com/')
      expect(wrapper.find('button.help-button').exists()).toBe(false)
    })

    test('links to the documentation page of the current page', async () => {
      mountMenu()
      const scope = runInScope(() =>
        useHelpPage('guides/scheduling/schedules/')
      )
      await nextTick()
      expect(helpHref()).toBe(
        'https://kitsu.cg-wire.com/guides/scheduling/schedules/'
      )
      scope.stop()
      await nextTick()
      expect(helpHref()).toBe('https://kitsu.cg-wire.com/')
    })

    test('links to the documentation in the language of the user', async () => {
      mountMenu()
      runInScope(() => useHelpPage('guides/scheduling/schedules/'))
      await loadLocaleMessages('fr')
      i18n.global.locale.value = 'fr'
      await nextTick()
      expect(helpHref()).toBe(
        'https://kitsu.cg-wire.com/fr/guides/scheduling/schedules/'
      )
    })
  })

  describe('with a tour on the page', () => {
    test('opens a menu with the documentation and the tour', async () => {
      runInScope(() => useHelpPage('guides/production/manage-assets/'))
      registerTour()
      mountMenu()
      expect(menu().exists()).toBe(false)

      await openMenu()
      expect(menuItems().map(item => item.text())).toEqual([
        'Documentation',
        'Take the tour of this page'
      ])
      expect(menuItems()[0].attributes('href')).toBe(
        'https://kitsu.cg-wire.com/guides/production/manage-assets/'
      )
    })

    test.each([
      ['paused', 'Resume the tour'],
      ['done', 'Take the tour again']
    ])('names the action on a %s tour', async (status, label) => {
      registerTour({ status })
      mountMenu()
      await openMenu()
      expect(menuItems()[1].text()).toBe(label)
    })

    test('starts the tour and closes the menu', async () => {
      registerTour({ status: 'paused' })
      mountMenu()
      await openMenu()
      await menuItems()[1].trigger('click')
      expect(menu().exists()).toBe(false)
      await vi.waitFor(() => expect(popoverTitle()).toBe('Intro'))
    })

    test('turns the tours back on once turned off', async () => {
      localPreferences.setBoolPreference(TOURS_OFF_KEY, true)
      registerTour({ status: 'done' })
      mountMenu()
      await openMenu()
      expect(menuItems().map(item => item.text())).toEqual([
        'Documentation',
        'Take the tour again',
        'Show the tours again'
      ])
      await menuItems()[2].trigger('click')
      expect(menu().exists()).toBe(false)
      expect(localPreferences.getBoolPreference(TOURS_OFF_KEY)).toBe(false)

      await openMenu()
      expect(menuItems()).toHaveLength(2)
    })

    test('offers no tour while it runs', async () => {
      registerTour({ isReady: true })
      await vi.waitFor(() => expect(popoverTitle()).toBe('Intro'))
      mountMenu()
      await openMenu()
      expect(menuItems().map(item => item.text())).toEqual(['Documentation'])
    })

    test('closes on Escape and gives the focus back to the button', async () => {
      registerTour()
      mountMenu()
      await openMenu()
      await menu().trigger('keydown', { key: 'Escape' })
      expect(menu().exists()).toBe(false)
      expect(document.activeElement).toBe(
        wrapper.find('button.help-button').element
      )
    })

    test('closes on a click outside', async () => {
      registerTour()
      mountMenu()
      await openMenu()
      await wrapper.find('.help-menu-mask').trigger('click')
      expect(menu().exists()).toBe(false)
    })
  })
})
