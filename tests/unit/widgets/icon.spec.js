import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import Icon from '@/components/widgets/Icon.vue'

describe('Icon', () => {
  it('renders an icon with its size and stroke width', () => {
    const wrapper = mount(Icon, {
      props: { name: 'leaf', size: 20, strokeWidth: 1.5 }
    })

    const svg = wrapper.find('svg')
    expect(svg.classes()).toContain('lucide-leaf')
    expect(svg.attributes('width')).toBe('20')
    expect(svg.attributes('stroke-width')).toBe('1.5')
  })

  it.each([
    ['pen-tool', 'lucide-pen-tool'],
    ['home', 'lucide-house'],
    ['leaf-icon', 'lucide-leaf'],
    ['lucide-leaf', 'lucide-leaf'],
    ['grid-3x3', 'lucide-grid-3x3'],
    ['trash-2', 'lucide-trash']
  ])('renders %s as %s', (name, iconClass) => {
    const wrapper = mount(Icon, { props: { name } })

    expect(wrapper.find('svg').classes()).toContain(iconClass)
  })

  it('renders nothing for an unknown icon', () => {
    const wrapper = mount(Icon, { props: { name: 'not-an-icon' } })

    expect(wrapper.find('svg').exists()).toBe(false)
  })

  it.each([null, ''])('renders nothing for a plugin icon set to %j', name => {
    const wrapper = mount(Icon, { props: { name } })

    expect(wrapper.find('svg').exists()).toBe(false)
  })
})
