import { flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { createStore } from 'vuex'

import { useOnboarding } from '@/composables/onboarding'
import { saveOnboardingProgress } from '@/lib/onboarding'

import OnboardingButton from '@/components/widgets/OnboardingButton.vue'

import { mountWithI18n } from '../fixtures/i18n'

let userCount = 0

const makeStore = (role = 'admin') => {
  const user = { id: `button-user-${++userCount}`, role }
  return createStore({
    getters: {
      user: () => user,
      activePeople: () => [],
      openProductions: () => []
    },
    actions: {
      countShots: () => Promise.resolve(0),
      hasTaskAssignedBy: () => Promise.resolve(false)
    }
  })
}

// The checklist of the page loads the progress of the user: the button
// shares it.
const mountButton = async ({
  role,
  doneStepIds = ['profile', 'production'],
  isDismissed
}) => {
  const store = makeStore(role)
  saveOnboardingProgress(store.getters.user.id, { doneStepIds, isDismissed })
  const onboarding = useOnboarding(store)
  await onboarding.refresh({ isForced: true })
  const wrapper = mountWithI18n(OnboardingButton, {
    global: { plugins: [store] }
  })
  return { wrapper, onboarding }
}

describe('OnboardingButton', () => {
  afterEach(() => {
    localStorage.clear()
    vi.restoreAllMocks()
  })

  test('stays out of the topbar while the checklist shows', async () => {
    const { wrapper } = await mountButton({ isDismissed: false })

    expect(wrapper.find('button').exists()).toBe(false)
  })

  test('shows the progress of the closed checklist', async () => {
    const { wrapper } = await mountButton({ isDismissed: true })

    const button = wrapper.find('button')
    expect(button.attributes('aria-label')).toBe(
      'Show the checklist to get started (steps done: 2/5)'
    )
    expect(wrapper.find('.number').text()).toBe('2/5')
  })

  test('opens the checklist again', async () => {
    const { wrapper, onboarding } = await mountButton({ isDismissed: true })

    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(onboarding.isAlertVisible.value).toBe(true)
    expect(wrapper.find('button').exists()).toBe(false)
  })

  test('counts the steps of the role', async () => {
    const { wrapper } = await mountButton({
      role: 'manager',
      isDismissed: true
    })

    expect(wrapper.find('.number').text()).toBe('1/3')
  })

  // The progress Kitsu 1.0.84 saved with the steps of an admin.
  test.each(
    ['user', 'client', 'vendor'].flatMap(role => [
      [role, 'an open', { doneStepIds: [], isDismissed: false }],
      [role, 'a closed', { doneStepIds: ['profile'], isDismissed: true }]
    ])
  )(
    'stays out of the topbar of a %s with %s checklist',
    async (role, name, progress) => {
      const { wrapper } = await mountButton({ role, ...progress })

      expect(wrapper.find('button').exists()).toBe(false)
    }
  )
})
