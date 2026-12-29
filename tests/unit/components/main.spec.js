import VueAnimXYZ from '@animxyz/vue3'
import { flushPromises, mount } from '@vue/test-utils'
import { createStore } from 'vuex'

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
      stubs: { 'router-view': true }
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

  // An animated transform makes .main, which has no height, the box of the
  // fixed pages: they collapse under the topbar until it ends.
  it('comes in without an animation that moves the fixed pages', () => {
    const wrapper = mount(Main, {
      global: {
        plugins: [
          createStore({ getters: { user: () => ({}) } }),
          VueAnimXYZ
        ],
        config: { globalProperties: { $socket: { connect: vi.fn() } } },
        stubs: { 'router-view': true, transition: false }
      }
    })
    const classes = wrapper.find('.main').classes()
    expect(classes).toContain('main-fade-enter-active')
    expect(classes.filter(name => name.startsWith('xyz'))).toEqual([])
  })

  it('shows read-only banner for preview account', () => {
    const wrapper = mountMain({ preview_project_id: 'project-1' })
    expect(wrapper.find('.preview-banner').exists()).toBe(true)
  })

  it('shows the onboarding checklist', () => {
    const wrapper = mountMain({ preview_project_id: null })
    expect(wrapper.find('.onboarding-checklist').exists()).toBe(true)
  })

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
