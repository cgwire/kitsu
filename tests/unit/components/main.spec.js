import { flushPromises, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import { useOnboarding } from '@/composables/onboarding'
import { getOnboardingSteps, saveOnboardingProgress } from '@/lib/onboarding'

const playlistModal = vi.hoisted(() => {
  const state = { loaded: false }
  state.mockModule = () => {
    state.loaded = true
    return { default: { template: '<div />' } }
  }
  return state
})

vi.mock('@/components/modals/ViewPlaylistModal.vue', () =>
  playlistModal.mockModule()
)
vi.mock('@/components/sides/Sidebar.vue', () => ({
  default: { template: '<div />' }
}))
vi.mock('@/components/tops/Topbar.vue', () => ({
  default: { template: '<div />' }
}))
vi.mock('@/components/widgets/OnboardingChecklist.vue', () => ({
  default: { template: '<div class="onboarding-checklist" />' }
}))

import Main from '@/components/Main.vue'

const mountMain = (user, socket = { connect: vi.fn() }, component = Main) =>
  mount(component, {
    global: {
      plugins: [createStore({ getters: { user: () => user } })],
      config: { globalProperties: { $socket: socket } },
      stubs: { XyzTransition: { template: '<div><slot /></div>' }, 'router-view': true }
    }
  })

// The playlist player stays loaded once a page loads it: a test of its
// loading mounts a copy of the page that has not loaded it yet.
// vi.resetModules() keeps the mocked module of an earlier import: mock it
// again.
const loadUnloadedMain = async () => {
  vi.resetModules()
  playlistModal.loaded = false
  vi.doMock('@/components/modals/ViewPlaylistModal.vue', () =>
    playlistModal.mockModule()
  )
  return (await import('@/components/Main.vue')).default
}

describe('Main', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    localStorage.clear()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('connects the socket once mounted', () => {
    const socket = { connect: vi.fn() }
    mountMain({ preview_project_id: null }, socket)
    expect(socket.connect).toHaveBeenCalledOnce()
  })

  it('shows read-only banner for preview account', () => {
    const wrapper = mountMain({ preview_project_id: 'project-1' })
    expect(wrapper.find('.preview-banner').exists()).toBe(true)
  })

  it('shows the onboarding checklist', () => {
    const wrapper = mountMain({ preview_project_id: null })
    expect(wrapper.find('.onboarding-checklist').exists()).toBe(true)
  })

  it('lays the page out under the onboarding checklist while it shows', async () => {
    const user = { id: 'main-user', role: 'admin', preview_project_id: null }
    // every step done already: nothing to check against the API
    saveOnboardingProgress(user.id, {
      doneStepIds: getOnboardingSteps(user.role).map(step => step.id),
      isDismissed: false
    })
    const onboarding = useOnboarding(
      createStore({ getters: { user: () => user } })
    )
    const wrapper = mountMain(user)
    expect(wrapper.find('.main').classes()).not.toContain('with-onboarding')

    await onboarding.refresh({ isForced: true })
    await nextTick()
    expect(wrapper.find('.main').classes()).toContain('with-onboarding')

    onboarding.dismiss()
    await nextTick()
    expect(wrapper.find('.main').classes()).not.toContain('with-onboarding')
  })

  // The progress Kitsu 1.0.84 saved with the steps of an admin.
  it.each(['user', 'client', 'vendor'])(
    'lays the page out with no checklist for a %s',
    async role => {
      const user = { id: `main-${role}-role`, role, preview_project_id: null }
      saveOnboardingProgress(user.id, { doneStepIds: [], isDismissed: false })
      const store = createStore({ getters: { user: () => user } })
      const dispatch = vi.spyOn(store, 'dispatch')
      const wrapper = mountMain(user)

      await useOnboarding(store).refresh({ isForced: true })
      await nextTick()

      expect(wrapper.find('.main').classes()).not.toContain('with-onboarding')
      expect(dispatch).not.toHaveBeenCalled()
    }
  )

  it('no banner for regular user', () => {
    const wrapper = mountMain({ preview_project_id: null })
    expect(wrapper.find('.preview-banner').exists()).toBe(false)
  })

  it('leaves the playlist player to the first playlist when offline', async () => {
    const component = await loadUnloadedMain()
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    mountMain({ preview_project_id: null }, undefined, component)

    await vi.runAllTimersAsync()
    await vi.dynamicImportSettled()

    expect(playlistModal.loaded).toBe(false)
  })

  it('loads the playlist player once the first page had time to show', async () => {
    const component = await loadUnloadedMain()
    mountMain({ preview_project_id: null }, undefined, component)
    await flushPromises()
    expect(playlistModal.loaded).toBe(false)

    await vi.runAllTimersAsync()
    await vi.dynamicImportSettled()

    expect(playlistModal.loaded).toBe(true)
  })
})
