import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'

vi.mock('vue-i18n', async importOriginal => ({
  ...(await importOriginal()),
  useI18n: () => ({ t: key => key })
}))

import ShortcutModal from '@/components/modals/ShortcutModal.vue'

// The keys listed in front of a shortcut text.
const getKeys = (wrapper, text) => {
  const label = wrapper
    .findAll('.shortcut-text')
    .find(element => element.text() === text)
  return [...label.element.previousElementSibling.querySelectorAll('kbd')].map(
    key => key.textContent
  )
}

const mountModal = () =>
  mount(ShortcutModal, {
    props: { active: true },
    global: { mocks: { $t: key => key } }
  })

describe('ShortcutModal', () => {
  it('moves a timeline marker with Ctrl', () => {
    expect(getKeys(mountModal(), 'keyboard.move_annotation_marker')).toEqual([
      'Ctrl',
      'Mouse Drag'
    ])
  })

  // On macOS, Ctrl and a click open the context menu: only Cmd drags.
  it('moves a timeline marker with Cmd on macOS', () => {
    const platform = vi
      .spyOn(navigator, 'platform', 'get')
      .mockReturnValue('MacIntel')
    try {
      expect(getKeys(mountModal(), 'keyboard.move_annotation_marker')).toEqual(
        ['Cmd', 'Mouse Drag']
      )
    } finally {
      platform.mockRestore()
    }
  })
})
