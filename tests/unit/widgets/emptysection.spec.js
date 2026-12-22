import { BotIcon, InboxIcon } from '@lucide/vue'
import { mount } from '@vue/test-utils'

import EmptySection from '@/components/widgets/EmptySection.vue'

describe('widgets/EmptySection', () => {
  test('shows an inbox when no icon is given', () => {
    const wrapper = mount(EmptySection, { props: { text: 'Nothing here' } })
    expect(wrapper.findComponent(InboxIcon).exists()).toBe(true)
    expect(wrapper.text()).toBe('Nothing here')
  })

  test('shows its icon, and the action under the text', () => {
    const wrapper = mount(EmptySection, {
      props: { icon: BotIcon, text: 'No bot' },
      slots: { default: '<button>Add a bot</button>' }
    })
    expect(wrapper.findComponent(BotIcon).exists()).toBe(true)
    expect(wrapper.find('p + button').text()).toBe('Add a bot')
  })

  test('shows an illustration in the place of the icon', () => {
    const wrapper = mount(EmptySection, {
      props: { illustration: 'empty_asset.png', text: 'No asset' }
    })
    expect(wrapper.find('img').attributes('src')).toBe('empty_asset.png')
    expect(wrapper.find('svg').exists()).toBe(false)
  })
})
