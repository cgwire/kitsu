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

  it.each([null, '', 'not-an-icon', 'github'])(
    'keeps the place of a missing icon for %j',
    name => {
      const wrapper = mount(Icon, {
        props: { name, size: 20 },
        attrs: { class: 'nav-icon' }
      })

      expect(wrapper.find('svg').exists()).toBe(false)
      const box = wrapper.find('span.nav-icon')
      expect(box.attributes('style')).toBe('width: 20px; height: 20px;')
      expect(box.attributes('aria-hidden')).toBe('true')
    }
  )

  it('keeps the place of a missing icon at the default size', () => {
    const wrapper = mount(Icon, { props: { name: 'not-an-icon' } })

    expect(wrapper.find('span').attributes('style')).toBe(
      'width: 24px; height: 24px;'
    )
  })
})
