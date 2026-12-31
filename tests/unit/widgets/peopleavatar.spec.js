import { mount, RouterLinkStub } from '@vue/test-utils'

import PeopleAvatar from '@/components/widgets/PeopleAvatar.vue'
import PeopleAvatarWithMenu from '@/components/widgets/PeopleAvatarWithMenu.vue'

import { applyStyles } from '../fixtures/styles'

const person = { id: 'p1', full_name: 'Ada Lovelace', initials: 'AL', color: '#642dd2' }
const global = {
  mocks: { $t: key => key },
  stubs: { RouterLink: RouterLinkStub }
}

describe('PeopleAvatar', () => {
  it.each([
    [150, '68px'],
    [40, '18px'],
    [30, '14px'],
    [24, '11px'],
    [20, '10px'],
    [18, '10px']
  ])('sizes the initials of a %ipx avatar at %s', (size, fontSize) => {
    const wrapper = mount(PeopleAvatar, { props: { person, size }, global })
    expect(wrapper.element.style.fontSize).toBe(fontSize)
    expect(wrapper.find('.initials').text()).toBe('AL')
  })

  it('leaves the colour and the weight of the initials to the stylesheet', () => {
    const wrapper = mount(PeopleAvatar, { props: { person }, global })
    expect(wrapper.element.style.color).toBe('')
    expect(wrapper.element.style.fontWeight).toBe('')
  })

  it('shows the picture alone when the person has one', () => {
    const wrapper = mount(PeopleAvatar, {
      props: { person: { ...person, has_avatar: true, avatarPath: '/a.png' } },
      global
    })
    expect(wrapper.find('.initials').exists()).toBe(false)
    expect(wrapper.find('img').attributes('src')).toBe('/a.png')
  })

  // The flag of a bot hangs from the edge of the circle, which cut it.
  it('leaves the flag of a bot whole', () => {
    const removeStyles = applyStyles()
    const wrapper = mount(PeopleAvatar, {
      attachTo: document.body,
      props: { person: { ...person, is_bot: true } },
      global
    })
    const { overflow } = getComputedStyle(wrapper.element)
    removeStyles()
    expect(overflow).toBe('visible')
  })
})

describe('PeopleAvatarWithMenu', () => {
  it('draws the same avatar as PeopleAvatar', () => {
    const wrapper = mount(PeopleAvatarWithMenu, {
      props: { person, size: 30 },
      global
    })
    const avatar = wrapper.findComponent(PeopleAvatar)
    expect(avatar.element.style.fontSize).toBe('14px')
    expect(avatar.element.tagName).toBe('SPAN')
  })
})
