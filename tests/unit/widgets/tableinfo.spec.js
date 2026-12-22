import { shallowMount } from '@vue/test-utils'

import EmptySection from '@/components/widgets/EmptySection.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

const mountInfo = props =>
  shallowMount(TableInfo, {
    props,
    global: { mocks: { $t: key => key } }
  })

describe('TableInfo', () => {
  it('says that an empty list has no rows', () => {
    const wrapper = mountInfo({ isEmpty: true })
    expect(wrapper.findComponent(EmptySection).props('text')).toBe(
      'main.empty_list'
    )
  })

  it('points at the search of a list that has one', () => {
    const empty = mountInfo({ isEmpty: true, isSearch: true })
    expect(empty.findComponent(EmptySection).props()).toMatchObject({
      hint: 'main.no_results_hint',
      text: 'main.no_results'
    })
  })

  it('says nothing of an empty list while it loads or after an error', () => {
    expect(
      mountInfo({ isEmpty: true, isLoading: true })
        .findComponent(EmptySection)
        .exists()
    ).toBe(false)
    const failed = mountInfo({ isEmpty: true, isError: true })
    expect(failed.find('.table-info').text()).toBe('main.loading_error')
    expect(failed.findComponent(EmptySection).exists()).toBe(false)
  })

  it('says nothing of a list with rows', () => {
    expect(mountInfo({}).findComponent(EmptySection).exists()).toBe(false)
  })
})
