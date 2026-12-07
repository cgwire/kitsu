import { shallowMount } from '@vue/test-utils'

import ListPageHeader from '@/components/widgets/ListPageHeader.vue'

const mountHeader = (props = {}) =>
  shallowMount(ListPageHeader, {
    props,
    global: { mocks: { $t: key => key } }
  })

describe('ListPageHeader', () => {
  // the hooks of the phone styles: read-only, so no button, and no header
  // at all when it has no tabs left to show
  it('marks its root and its new button for the phone styles', () => {
    const wrapper = mountHeader()
    expect(wrapper.classes()).toContain('list-page-header')
    expect(wrapper.classes()).not.toContain('has-tabs')
    expect(wrapper.find('.new-button').exists()).toBe(true)
  })

  it('marks a header that has tabs', () => {
    const wrapper = mountHeader({ tabs: [{ name: 'active', label: 'Active' }] })
    expect(wrapper.classes()).toContain('has-tabs')
  })
})
