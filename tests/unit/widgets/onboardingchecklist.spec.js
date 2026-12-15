import { flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import { createStore } from 'vuex'

import i18n, { loadLocaleMessages } from '@/lib/i18n'
import { loadOnboardingProgress, saveOnboardingProgress } from '@/lib/onboarding'

import OnboardingChecklist from '@/components/widgets/OnboardingChecklist.vue'

import { mountWithI18n } from '../fixtures/i18n'

// The onboarding state is shared by the whole app: each test runs as a user
// of its own.
let userCount = 0
const makeUser = (data = {}) => ({
  id: `checklist-user-${++userCount}`,
  role: 'admin',
  has_avatar: false,
  ...data
})

const makeStore = ({
  user = makeUser(),
  nbShots = 0,
  openProductions = []
} = {}) => {
  const actions = {
    countShots: vi.fn(() => Promise.resolve(nbShots)),
    hasTaskAssignedBy: vi.fn(() => Promise.resolve(false))
  }
  const store = createStore({
    state: () => ({ user }),
    getters: {
      user: state => state.user,
      activePeople: () => [],
      currentProduction: () => null,
      openProductions: () => openProductions
    },
    mutations: {
      SET_USER: (state, nextUser) => {
        state.user = nextUser
      }
    },
    actions
  })
  return { store, actions }
}

const Page = { template: '<div />' }

const makeRouter = () =>
  createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: Page },
      { path: '/profile', name: 'profile', component: Page },
      { path: '/people', name: 'people', component: Page },
      { path: '/productions/new', name: 'new-production', component: Page },
      { path: '/open-productions', name: 'open-productions', component: Page },
      {
        path: '/productions/:production_id/shots',
        name: 'shots',
        component: Page
      }
    ]
  })

const mountChecklist = async ({
  store = makeStore().store,
  attachTo
} = {}) => {
  const router = makeRouter()
  router.push('/')
  await router.isReady()
  const wrapper = mountWithI18n(OnboardingChecklist, {
    attachTo,
    global: { plugins: [store, router] }
  })
  await flushPromises()
  return { wrapper, router }
}

describe('OnboardingChecklist', () => {
  const wrappers = []

  const mount = async options => {
    const result = await mountChecklist(options)
    wrappers.push(result.wrapper)
    return result
  }

  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    wrappers.splice(0).forEach(wrapper => wrapper.unmount())
    i18n.global.locale.value = 'en'
    localStorage.clear()
    vi.useRealTimers()
  })

  test('lists the steps with their progress', async () => {
    const { store } = makeStore({ user: makeUser({ has_avatar: true }) })
    const { wrapper } = await mount({ store })

    expect(wrapper.find('.onboarding-title').text()).toBe(
      'Get started with Kitsu'
    )
    expect(wrapper.find('.onboarding-progress').text()).toBe(
      'Steps done: 1/5'
    )
    const steps = wrapper.findAll('.onboarding-step')
    expect(steps.map(step => step.find('.step-label').text())).toEqual([
      'Done: Add a profile picture',
      'To do: Invite your first team member',
      'To do: Create a new production',
      'To do: Create your first shot',
      'To do: Assign your first task'
    ])
    expect(steps[0].classes()).toContain('done')
    expect(steps[1].classes()).not.toContain('done')
  })

  test('numbers the steps and points at the next one to do', async () => {
    const { store } = makeStore({ user: makeUser({ has_avatar: true }) })
    const { wrapper } = await mount({ store })

    const steps = wrapper.findAll('.onboarding-step')
    expect(steps.map(step => step.find('.step-marker').text())).toEqual([
      '',
      '2',
      '3',
      '4',
      '5'
    ])
    expect(steps.map(step => step.classes().includes('current'))).toEqual([
      false,
      true,
      false,
      false,
      false
    ])
    expect(steps[1].attributes('aria-current')).toBe('step')
    expect(steps[2].attributes('aria-current')).toBeUndefined()
    // a step done needs its guide no more
    expect(steps[0].find('.step-guide').exists()).toBe(false)
    expect(steps[1].find('.step-guide').exists()).toBe(true)
  })

  test('opens the page of the app where each step is done', async () => {
    const { store } = makeStore({
      openProductions: [{ id: 'production-1', production_type: 'short' }]
    })
    const { wrapper } = await mount({ store })

    const links = wrapper.findAll('.step-link')
    expect(links.map(link => link.attributes('href'))).toEqual([
      '/profile',
      '/people',
      '/productions/new',
      '/productions/production-1/shots?search=',
      '/productions/production-1/shots?search='
    ])
    expect(links[1].text()).toBe('To do: Invite your first team member')
  })

  test('links each step to its guide, in the language of the user', async () => {
    await loadLocaleMessages('fr')
    i18n.global.locale.value = 'fr'
    const { wrapper } = await mount()

    const links = wrapper.findAll('.step-guide')
    expect(links.map(link => link.attributes('href'))).toEqual([
      'https://kitsu.cg-wire.com/fr/guides/team-management/profile-settings/',
      'https://kitsu.cg-wire.com/fr/guides/team-management/managing-teams/',
      'https://kitsu.cg-wire.com/fr/guides/production-structure/manage-productions/',
      'https://kitsu.cg-wire.com/fr/guides/production-structure/manage-shots/',
      'https://kitsu.cg-wire.com/fr/guides/production/assign-tasks/'
    ])
    expect(links[0].attributes('target')).toBe('_blank')
    expect(links[0].attributes('rel')).toBe('noopener')
  })

  test('shows the guide as a help icon, named for the step', async () => {
    const { wrapper } = await mount()

    const guide = wrapper.find('.step-guide')
    expect(guide.attributes('title')).toBe('Read the guide')
    expect(guide.find('svg').exists()).toBe(true)
    // its only text is the one of the screen readers
    expect(guide.text()).toBe(guide.find('.visuallyhidden').text())
    expect(guide.text()).toBe('Read the guide: Add a profile picture')
  })

  test('lets the user check a step by its number', async () => {
    const { store } = makeStore({ user: makeUser({ has_avatar: true }) })
    const { wrapper } = await mount({ store })

    const marker = wrapper.findAll('.onboarding-step')[1].find('.step-marker')
    expect(marker.element.tagName).toBe('BUTTON')
    expect(marker.attributes('type')).toBe('button')
    expect(marker.attributes('role')).toBe('checkbox')
    expect(marker.attributes('aria-checked')).toBe('false')
    expect(marker.attributes('aria-label')).toBe(
      'Invite your first team member'
    )
    expect(marker.attributes('title')).toBe('Mark as done')

    await marker.trigger('click')

    expect(wrapper.find('.onboarding-progress').text()).toBe(
      'Steps done: 2/5'
    )
    const steps = wrapper.findAll('.onboarding-step')
    expect(steps[1].classes()).toContain('done')
    expect(steps[1].classes()).not.toContain('current')
    expect(steps[1].find('.step-label').text()).toBe(
      'Done: Invite your first team member'
    )
    expect(steps[1].find('.marker-idle').text()).toBe('')
    expect(steps[1].find('.step-marker').attributes('aria-checked')).toBe(
      'true'
    )
    expect(steps[1].find('.step-marker').attributes('title')).toBe(
      'Mark as not done'
    )
    // the guide goes, the next step becomes the current one
    expect(steps[1].find('.step-guide').exists()).toBe(false)
    expect(steps[2].classes()).toContain('current')
    // the link still opens the page of the step
    expect(steps[1].find('.step-link').attributes('href')).toBe('/people')
    expect(
      loadOnboardingProgress(store.getters.user.id).checkedStepIds
    ).toEqual(['team_member'])
  })

  // On hover, the number of a pending step gives way to a check, the check
  // of a step checked by hand to its number.
  test('holds for the hover what a click would give', async () => {
    const { wrapper } = await mount()
    const marker = () => wrapper.find('.step-marker')
    expect(marker().find('.marker-idle').text()).toBe('1')
    expect(marker().find('.marker-hover svg').exists()).toBe(true)

    await marker().trigger('click')

    expect(marker().find('.marker-idle svg').exists()).toBe(true)
    expect(marker().find('.marker-hover').text()).toBe('1')
  })

  // Right after a click, the pointer still hovers the marker: the hover would
  // show the state a second click gives, as if the first one did nothing.
  test('holds the hover preview until the pointer leaves after a click', async () => {
    const { wrapper } = await mount()
    const marker = () => wrapper.find('.step-marker')
    expect(marker().classes()).not.toContain('just-toggled')

    // (trigger() cannot set the detail of a click: it counts the presses of a
    // pointer, none for a key press)
    marker().element.dispatchEvent(
      new MouseEvent('click', { bubbles: true, detail: 1 })
    )
    await flushPromises()

    expect(marker().classes()).toContain('just-toggled')

    await marker().trigger('mouseleave')

    expect(marker().classes()).not.toContain('just-toggled')
  })

  // A key press clicks too, with the pointer elsewhere.
  test('leaves the hover preview alone on a key press', async () => {
    const { wrapper } = await mount()

    await wrapper.find('.step-marker').trigger('click')

    expect(wrapper.find('.step-marker').classes()).not.toContain('just-toggled')
  })

  test('unchecks a step checked by hand', async () => {
    const { wrapper } = await mount()
    const marker = wrapper.find('.step-marker')

    await marker.trigger('click')
    await marker.trigger('click')

    const step = wrapper.find('.onboarding-step')
    expect(step.classes()).not.toContain('done')
    expect(step.classes()).toContain('current')
    expect(step.find('.step-marker').text()).toBe('1')
    expect(step.find('.step-marker').attributes('aria-checked')).toBe('false')
    expect(step.find('.step-guide').exists()).toBe(true)
    expect(wrapper.find('.onboarding-progress').text()).toBe(
      'Steps done: 0/5'
    )
  })

  test('leaves the check of a step the app saw done', async () => {
    const { store } = makeStore({ user: makeUser({ has_avatar: true }) })
    const { wrapper } = await mount({ store })

    const marker = wrapper.find('.step-marker')
    expect(marker.element.tagName).toBe('SPAN')
    expect(marker.attributes('aria-hidden')).toBe('true')
    expect(marker.attributes('role')).toBeUndefined()
  })

  // The marker stays: the focus stays on it.
  test('keeps the focus on the number checked', async () => {
    const { wrapper } = await mount({ attachTo: document.body })
    const marker = wrapper.find('.step-marker')
    marker.element.focus()

    await marker.trigger('click')

    expect(document.activeElement).toBe(wrapper.find('.step-marker').element)
  })

  test('says all is set once the last step is checked by hand', async () => {
    const user = makeUser()
    saveOnboardingProgress(user.id, {
      doneStepIds: ['team_member', 'production', 'shot', 'task_assignment'],
      isDismissed: false
    })
    const { wrapper } = await mount({ store: makeStore({ user }).store })

    await wrapper.find('.step-marker').trigger('click')

    expect(wrapper.find('.onboarding-progress').text()).toBe(
      'You are all set. You can close this checklist.'
    )
  })

  describe('another tab of the user', () => {
    // jsdom rejects a plain object as the storageArea of a StorageEvent.
    const saveFromOtherTab = (userId, progress) => {
      saveOnboardingProgress(userId, progress)
      window.dispatchEvent(
        Object.assign(new Event('storage'), {
          key: `onboarding:${userId}`,
          storageArea: localStorage
        })
      )
    }

    test('shows the steps it checks, and keeps them', async () => {
      const { store } = makeStore()
      const { wrapper } = await mount({ store })
      const userId = store.getters.user.id

      saveFromOtherTab(userId, {
        doneStepIds: ['profile'],
        checkedStepIds: ['team_member'],
        isDismissed: false
      })
      await flushPromises()

      expect(wrapper.find('.onboarding-progress').text()).toBe(
        'Steps done: 2/5'
      )

      await wrapper
        .findAll('.onboarding-step')[2]
        .find('.step-marker')
        .trigger('click')

      expect(loadOnboardingProgress(userId)).toEqual({
        doneStepIds: ['profile'],
        checkedStepIds: ['team_member', 'production'],
        isDismissed: false
      })
    })

    test('hides the checklist it closes', async () => {
      const { store } = makeStore()
      const { wrapper } = await mount({ store })

      saveFromOtherTab(store.getters.user.id, {
        doneStepIds: [],
        checkedStepIds: [],
        isDismissed: true
      })
      await flushPromises()

      expect(wrapper.find('.onboarding-checklist').exists()).toBe(false)
    })

    test('takes back a check it takes back', async () => {
      const { store } = makeStore()
      const { wrapper } = await mount({ store })
      const userId = store.getters.user.id
      await wrapper.find('.step-marker').trigger('click')

      saveFromOtherTab(userId, {
        doneStepIds: [],
        checkedStepIds: [],
        isDismissed: false
      })
      await flushPromises()

      expect(wrapper.find('.onboarding-progress').text()).toBe(
        'Steps done: 0/5'
      )

      await wrapper
        .findAll('.onboarding-step')[1]
        .find('.step-marker')
        .trigger('click')

      expect(loadOnboardingProgress(userId).checkedStepIds).toEqual([
        'team_member'
      ])
    })

    test('shows the checklist it opens again', async () => {
      const { store } = makeStore()
      const { wrapper } = await mount({ store })
      await wrapper.find('.onboarding-close').trigger('click')

      saveFromOtherTab(store.getters.user.id, {
        doneStepIds: [],
        checkedStepIds: [],
        isDismissed: false
      })
      await flushPromises()

      expect(wrapper.find('.onboarding-checklist').exists()).toBe(true)
    })

    // The storage of this tab failed: what it shows is newer than the stored
    // progress.
    test('ignores what the browser stores for anything else', async () => {
      const { store } = makeStore()
      const { wrapper } = await mount({ store })
      const setItem = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError')
      })
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
      await wrapper.find('.step-marker').trigger('click')
      setItem.mockRestore()

      saveFromOtherTab('another-user', {
        doneStepIds: [],
        checkedStepIds: [],
        isDismissed: true
      })
      await flushPromises()

      expect(wrapper.find('.onboarding-progress').text()).toBe(
        'Steps done: 1/5'
      )
      expect(consoleError).toHaveBeenCalledTimes(1)
      consoleError.mockRestore()
    })

    test('stores once a step both tabs see done', async () => {
      const { store, actions } = makeStore()
      await mount({ store })
      const userId = store.getters.user.id
      let resolveCount
      actions.countShots.mockImplementation(
        () => new Promise(resolve => (resolveCount = resolve))
      )
      store.commit('SET_USER', { ...store.getters.user, has_avatar: true })
      await flushPromises()

      saveFromOtherTab(userId, {
        doneStepIds: ['shot'],
        checkedStepIds: [],
        isDismissed: false
      })
      resolveCount(4)
      await flushPromises()

      expect(loadOnboardingProgress(userId).doneStepIds).toEqual([
        'shot',
        'profile'
      ])
    })
  })

  test('hides itself when closed, and remembers it', async () => {
    const { store } = makeStore()
    const { wrapper } = await mount({ store })

    await wrapper.find('.onboarding-close').trigger('click')

    expect(wrapper.find('.onboarding-checklist').exists()).toBe(false)
    expect(loadOnboardingProgress(store.getters.user.id).isDismissed).toBe(true)
  })

  test('stays hidden for a user who closed it before', async () => {
    const user = makeUser()
    saveOnboardingProgress(user.id, { doneStepIds: [], isDismissed: true })
    const { wrapper } = await mount({ store: makeStore({ user }).store })

    expect(wrapper.find('.onboarding-checklist').exists()).toBe(false)
  })

  test('checks the pending steps again after a navigation', async () => {
    const { store, actions } = makeStore()
    const { wrapper, router } = await mount({ store })
    actions.countShots.mockResolvedValue(1)

    vi.advanceTimersByTime(10000)
    await router.push('/people')
    await flushPromises()

    expect(wrapper.find('.onboarding-progress').text()).toBe(
      'Steps done: 1/5'
    )
  })

  test('ticks the profile step once the avatar is uploaded', async () => {
    const { store } = makeStore()
    const { wrapper } = await mount({ store })

    store.commit('SET_USER', { ...store.getters.user, has_avatar: true })
    await flushPromises()

    expect(wrapper.find('.onboarding-step').classes()).toContain('done')
  })

  test('says all is set once every step is done', async () => {
    const user = makeUser()
    saveOnboardingProgress(user.id, {
      doneStepIds: [
        'profile',
        'team_member',
        'production',
        'shot',
        'task_assignment'
      ],
      isDismissed: false
    })
    const { wrapper } = await mount({ store: makeStore({ user }).store })

    expect(wrapper.find('.onboarding-progress').text()).toBe(
      'You are all set. You can close this checklist.'
    )
  })

  test('shows the checklist of the next user who logs in', async () => {
    const { store } = makeStore()
    const { wrapper } = await mount({ store })
    await wrapper.find('.onboarding-close').trigger('click')

    store.commit('SET_USER', makeUser({ has_avatar: true }))
    await flushPromises()

    expect(wrapper.find('.onboarding-progress').text()).toBe(
      'Steps done: 1/5'
    )
  })

  describe('roles', () => {
    const production = { id: 'production-1', production_type: 'short' }

    // No progress, then the ones Kitsu 1.0.84 saved with the admin steps.
    test.each(
      ['user', 'client', 'vendor'].flatMap(role => [
        [role, 'no progress', null],
        [role, 'an open checklist', { doneStepIds: [], isDismissed: false }],
        [
          role,
          'a closed checklist',
          { doneStepIds: ['profile'], isDismissed: true }
        ]
      ])
    )('shows nothing to a %s with %s', async (role, name, progress) => {
      const user = makeUser({ role })
      if (progress) saveOnboardingProgress(user.id, progress)
      const { store, actions } = makeStore({ user })

      const { wrapper } = await mount({ store })

      expect(wrapper.find('.onboarding-checklist').exists()).toBe(false)
      expect(actions.countShots).not.toHaveBeenCalled()
      expect(actions.hasTaskAssignedBy).not.toHaveBeenCalled()
    })

    test.each([
      [
        'manager',
        [
          ['To do: Add a profile picture', '/profile'],
          [
            'To do: Create your first shot',
            '/productions/production-1/shots?search='
          ],
          [
            'To do: Assign your first task',
            '/productions/production-1/shots?search='
          ]
        ]
      ],
      [
        'supervisor',
        [
          ['To do: Add a profile picture', '/profile'],
          [
            'To do: Assign your first task',
            '/productions/production-1/shots?search='
          ]
        ]
      ]
    ])('lists the steps a %s can do', async (role, steps) => {
      const { store } = makeStore({
        user: makeUser({ role }),
        openProductions: [production]
      })

      const { wrapper } = await mount({ store })

      expect(wrapper.find('.onboarding-progress').text()).toBe(
        `Steps done: 0/${steps.length}`
      )
      const links = wrapper.findAll('.step-link')
      expect(links.map(link => [link.text(), link.attributes('href')])).toEqual(
        steps
      )
    })

    // Each card keeps the width of one of the five of an admin.
    test.each([
      ['admin', '5'],
      ['manager', '3'],
      ['supervisor', '2']
    ])('sizes the checklist for the steps of the %s role', async (role, nbSteps) => {
      const { store } = makeStore({
        user: makeUser({ role }),
        openProductions: [production]
      })

      const { wrapper } = await mount({ store })

      const content = wrapper.find('.onboarding-content').element
      expect(content.style.getPropertyValue('--nb-steps')).toBe(nbSteps)
    })
  })
})
