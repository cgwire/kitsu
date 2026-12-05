import { mount } from '@vue/test-utils'

import BooleanField from '@/components/widgets/BooleanField.vue'

const mountField = props =>
  mount(BooleanField, { props: { label: 'Mon', ...props } })

describe('BooleanField', () => {
  it('switches on a click and tells the new value', async () => {
    const wrapper = mountField({ modelValue: 'false' })

    await wrapper.trigger('click')

    expect(wrapper.classes('is-true')).toBe(true)
    expect(wrapper.emitted('click')).toEqual([['true']])
    expect(wrapper.emitted('update:model-value')).toEqual([['true']])
  })

  it('switches with the Space and Enter keys', async () => {
    const wrapper = mountField({ modelValue: 'false' })

    await wrapper.trigger('keydown.space')
    await wrapper.trigger('keydown.enter')

    expect(wrapper.emitted('update:model-value')).toEqual([['true'], ['false']])
  })

  // A screen reader still sends a click to an element the mouse cannot
  // reach.
  it('ignores the clicks and the keys while disabled', async () => {
    const wrapper = mountField({ modelValue: 'true', disabled: true })

    await wrapper.trigger('click')
    await wrapper.trigger('keydown.space')
    await wrapper.trigger('keydown.enter')

    expect(wrapper.classes('is-true')).toBe(true)
    expect(wrapper.emitted('click')).toBeUndefined()
    expect(wrapper.emitted('update:model-value')).toBeUndefined()
  })

  // Not through the icon: a change of name is not announced reliably.
  it('tells assistive technologies whether it is on', async () => {
    const wrapper = mountField({ modelValue: 'true' })
    expect(wrapper.attributes('aria-pressed')).toBe('true')
    expect(wrapper.find('svg').attributes('aria-hidden')).toBe('true')

    await wrapper.trigger('click')
    expect(wrapper.attributes('aria-pressed')).toBe('false')
    expect(wrapper.find('svg').attributes('aria-hidden')).toBe('true')
  })

  it('tells assistive technologies it is disabled', async () => {
    const wrapper = mountField({ disabled: true })
    expect(wrapper.attributes('aria-disabled')).toBe('true')

    await wrapper.setProps({ disabled: false })
    expect(wrapper.attributes('aria-disabled')).toBeUndefined()
  })
})
