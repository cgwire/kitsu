import { mount } from '@vue/test-utils'

import KitsuIcon from '@/components/widgets/KitsuIcon.vue'

describe('KitsuIcon', () => {
  it('draws the icon as a mask, in the color of the text around it', () => {
    const wrapper = mount(KitsuIcon, { props: { name: 'playlists' } })
    expect(wrapper.element.tagName).toBe('SPAN')
    expect(wrapper.element.style.getPropertyValue('--icon')).toMatch(
      /^url\(".*svg.*"\)$/
    )
  })

  it('is hidden from screen readers when it has no title', () => {
    const wrapper = mount(KitsuIcon, { props: { name: 'playlists' } })
    expect(wrapper.attributes('aria-hidden')).toBe('true')
    expect(wrapper.attributes('role')).toBeUndefined()
  })

  it('is an image named by its title', () => {
    const wrapper = mount(KitsuIcon, {
      props: { name: 'playlists', title: 'Build a playlist' }
    })
    expect(wrapper.attributes()).toMatchObject({
      role: 'img',
      'aria-label': 'Build a playlist',
      title: 'Build a playlist'
    })
    expect(wrapper.attributes('aria-hidden')).toBeUndefined()
  })

  it('marks the active state', () => {
    const wrapper = mount(KitsuIcon, {
      props: { name: 'playlists', active: true }
    })
    expect(wrapper.classes()).toContain('active')
  })
})
