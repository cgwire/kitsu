import { mount } from '@vue/test-utils'

import AssignationItem from '@/components/widgets/AssignationItem.vue'

describe('AssignationItem', () => {
  const mountItem = item =>
    mount(AssignationItem, {
      props: { item },
      global: { stubs: { PeopleAvatar: true } }
    })
  const flag = wrapper => wrapper.find('.inactive-flag')
  const isAvatarGrayed = wrapper =>
    wrapper.find('people-avatar-stub').classes().includes('inactive')

  it('flags an inactive person', () => {
    const wrapper = mountItem({ id: 'person-1', name: 'John Gone', active: false })

    expect(flag(wrapper).attributes()).toMatchObject({
      role: 'img',
      'aria-label': 'schedule.inactive',
      title: 'schedule.inactive'
    })
    expect(isAvatarGrayed(wrapper)).toBe(true)
  })

  it.each([
    ['an active person', { id: 'person-1', name: 'Jane Doe', active: true }],
    ['an entry without the field', { id: 'person-1', name: 'Jane Doe' }]
  ])('leaves %s unflagged', (_, item) => {
    const wrapper = mountItem(item)

    expect(flag(wrapper).exists()).toBe(false)
    expect(isAvatarGrayed(wrapper)).toBe(false)
  })
})
