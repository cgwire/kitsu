import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ButtonSimple from '@/components/widgets/ButtonSimple.vue'

describe('ButtonSimple', () => {
  // Touch screens show the icon alone: the text, hidden from sight only,
  // stays the name of the button.
  it('keeps a responsive text for screen readers on touch screens', () => {
    const wrapper = mount(ButtonSimple, {
      props: { icon: 'plus', isResponsive: true, text: 'New shot' }
    })
    const text = wrapper.find('span')

    expect(text.text()).toBe('New shot')
    expect(text.classes()).toEqual(['visuallyhidden-touch'])
    // the hook of the rule that centers the icon left alone
    expect(wrapper.classes()).toContain('is-responsive')
  })

  it('shows its text on every screen by default', () => {
    const wrapper = mount(ButtonSimple, {
      props: { icon: 'plus', text: 'New shot' }
    })

    expect(wrapper.find('span').classes()).toEqual([])
    expect(wrapper.classes()).not.toContain('is-responsive')
  })

  it('draws the Lucide briefcase for the briefcase icon', () => {
    const wrapper = mount(ButtonSimple, {
      props: { icon: 'briefcase', text: 'Day off' }
    })

    expect(wrapper.find('svg.lucide-briefcase').exists()).toBe(true)
  })

  it.each([
    ['assets', 'boxes'],
    ['box', 'box'],
    ['check', 'square-check-big'],
    ['collapse', 'list-chevrons-down-up'],
    ['compare', 'copy'],
    ['delete', 'delete'],
    ['play', 'play'],
    ['repeat', 'repeat'],
    ['soundoff', 'volume-x'],
    ['soundon', 'volume-2'],
    ['trash', 'trash'],
    ['user-check', 'user-check'],
    ['waveform', 'audio-lines']
  ])('draws the Lucide %s icon', (icon, lucideName) => {
    const wrapper = mount(ButtonSimple, { props: { icon } })

    expect(wrapper.find(`svg.lucide-${lucideName}`).exists()).toBe(true)
    expect(wrapper.find('.kitsu-icon').exists()).toBe(false)
  })
})
