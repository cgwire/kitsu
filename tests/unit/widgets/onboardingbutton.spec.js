import { flushPromises } from '@vue/test-utils'
import { vi } from 'vitest'
import { createStore } from 'vuex'

import { useOnboarding } from '@/composables/onboarding'
import { saveOnboardingProgress } from '@/lib/onboarding'

import OnboardingButton from '@/components/widgets/OnboardingButton.vue'

import { mountWithI18n } from '../fixtures/i18n'

let userCount = 0

const makeStore = () => {
  const user = { id: `button-user-${++userCount}`, role: 'admin' }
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
const mountButton = async ({ isDismissed }) => {
  const store = makeStore()
  saveOnboardingProgress(store.getters.user.id, {
    doneStepIds: ['profile', 'production'],
    isDismissed
  })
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
})
