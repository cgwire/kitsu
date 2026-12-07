import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createStore } from 'vuex'

import EmojiButton from '@/components/widgets/EmojiButton.vue'

const picker = vi.hoisted(() => {
  const state = { loaded: false }
  state.mockModule = async () => {
    const { defineComponent, h } = await import('vue')
    state.loaded = true
    return {
      default: defineComponent({
        name: 'EmojiPicker',
        emits: ['select'],
        setup: () => () => h('div', { class: 'picker-mock' })
      })
    }
  }
  return state
})

vi.mock('vue3-emoji-picker', () => picker.mockModule())

// The library stays loaded once a button loads it: a test of its loading
// mounts a copy of the button that has not loaded it yet. vi.resetModules()
// keeps the mocked module of an earlier import: mock it again.
const loadUnloadedButton = async () => {
  vi.resetModules()
  picker.loaded = false
  vi.doMock('vue3-emoji-picker', () => picker.mockModule())
  return (await import('@/components/widgets/EmojiButton.vue')).default
}

describe('EmojiButton', () => {
  let wrapper

  const mountButton = (component = EmojiButton) =>
    mount(component, {
      global: {
        plugins: [createStore({ getters: { isDarkTheme: () => false } })]
      }
    })

  const openPicker = async () => {
    await wrapper.find('.emoji-button').trigger('click')
    await vi.dynamicImportSettled()
    await flushPromises()
  }

  afterEach(() => {
    wrapper?.unmount()
  })

  it('loads the picker library on the first click only', async () => {
    wrapper = mountButton(await loadUnloadedButton())
    expect(picker.loaded).toBe(false)

    await openPicker()

    expect(picker.loaded).toBe(true)
    expect(wrapper.find('.picker-mock').exists()).toBe(true)
  })

  it('sends the chosen emoji and closes the picker', async () => {
    wrapper = mountButton()
    await openPicker()
    const emoji = { i: '👍', n: ['thumbs up'] }

    wrapper.findComponent({ name: 'EmojiPicker' }).vm.$emit('select', emoji)
    await flushPromises()

    expect(wrapper.emitted('select')).toEqual([[emoji]])
    expect(wrapper.find('.picker-mock').exists()).toBe(false)
  })
})
