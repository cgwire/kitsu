import { flushPromises, shallowMount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createStore } from 'vuex'

import i18n from '@/lib/i18n'
// Pre-load the real store to avoid a circular-import race from child components.
import '@/lib/auth'

const diff = vi.hoisted(() => {
  const state = { loaded: false }
  state.mockModule = () => {
    state.loaded = true
    return { html: () => '' }
  }
  return state
})

vi.mock('diff2html', () => diff.mockModule())

// Only diff previews need diff2html and its styles: no player may load them
// with every movie or picture.
describe('Diff viewer loading', () => {
  // diff2html stays loaded once a test shows a diff: each test imports the
  // players afresh. vi.resetModules() keeps the mocked module of an earlier
  // import: mock it again.
  beforeEach(async () => {
    vi.resetModules()
    diff.loaded = false
    vi.doMock('diff2html', () => diff.mockModule())
    await import('@/lib/auth')
  })

  it.each([
    [
      'PlaylistPlayer',
      () => import('@/components/players/players/PlaylistPlayer.vue')
    ],
    [
      'SharedPlaylistPlayer',
      () => import('@/components/players/players/SharedPlaylistPlayer.vue')
    ],
    [
      'PreviewViewer',
      () => import('@/components/players/viewers/PreviewViewer.vue')
    ]
  ])('leaves diff2html out of %s', async (name, importPlayer) => {
    await importPlayer()
    expect(diff.loaded).toBe(false)
  })

  it('loads diff2html once a diff preview shows', async () => {
    const { default: PreviewViewer } = await import(
      '@/components/players/viewers/PreviewViewer.vue'
    )
    const store = createStore({
      actions: { loadPreviewFileText: () => Promise.resolve('') }
    })
    const wrapper = shallowMount(PreviewViewer, {
      props: {
        preview: { id: 'preview-1', extension: 'diff', status: 'ready' }
      },
      global: { plugins: [i18n, store], stubs: { DiffViewer: false } }
    })
    await vi.dynamicImportSettled()
    await flushPromises()

    expect(diff.loaded).toBe(true)
    expect(wrapper.find('.diff-viewer').exists()).toBe(true)
    wrapper.unmount()
  })
})
