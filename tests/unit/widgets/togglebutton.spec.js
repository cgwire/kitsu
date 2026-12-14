import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ToggleButton from '@/components/widgets/ToggleButton.vue'

const mountToggle = props => mount(ToggleButton, { props })

describe('ToggleButton', () => {
  it('names its switch with its label', () => {
    const wrapper = mountToggle({ label: 'Show more', modelValue: false })

    const labelId = wrapper.find('[role="switch"]').attributes('aria-labelledby')
    expect(labelId).toBeTruthy()
    expect(wrapper.find(`[id="${labelId}"]`).text()).toBe('Show more')
  })

  // a menu option takes its name from its content: the switch and its label
  // would both say it
  it('reads its label once, through its switch', () => {
    const wrapper = mountToggle({ label: 'Show more', modelValue: false })

    expect(wrapper.find('.toggle-label').attributes('aria-hidden')).toBe('true')
  })

  it('toggles from its label too', async () => {
    const wrapper = mountToggle({ label: 'Show more', modelValue: true })

    await wrapper.find('.toggle-label').trigger('click')

    expect(wrapper.emitted('update:model-value')).toEqual([[false]])
  })

  it('toggles from its switch', async () => {
    const wrapper = mountToggle({ label: 'Show more', modelValue: false })

    await wrapper.find('[role="switch"]').trigger('click')

    expect(wrapper.emitted('update:model-value')).toEqual([[true]])
  })

  it('points to no label it does not show', () => {
    const wrapper = mountToggle({ modelValue: false })

    expect(
      wrapper.find('[role="switch"]').attributes('aria-labelledby')
    ).toBeUndefined()
    expect(wrapper.find('.toggle-label').exists()).toBe(false)
  })
})
