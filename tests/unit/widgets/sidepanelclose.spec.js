import { mount } from '@vue/test-utils'

import SidePanelClose from '@/components/widgets/SidePanelClose.vue'

describe('widgets/SidePanelClose', () => {
  test('is a button that names what it does', () => {
    const wrapper = mount(SidePanelClose)
    expect(wrapper.element.tagName).toBe('BUTTON')
    expect(wrapper.attributes('type')).toBe('button')
    expect(wrapper.attributes('title')).toBe('main.close')
    expect(wrapper.attributes('aria-label')).toBe('main.close')
  })

  test('hands its click to the page', async () => {
    const onClick = vi.fn()
    const wrapper = mount(SidePanelClose, { attrs: { onClick } })
    await wrapper.trigger('click')
    expect(onClick).toHaveBeenCalledTimes(1)
  })
})
