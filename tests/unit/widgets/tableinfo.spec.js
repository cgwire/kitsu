import { shallowMount } from '@vue/test-utils'

import TableInfo from '@/components/widgets/TableInfo.vue'

const mountInfo = props =>
  shallowMount(TableInfo, {
    props,
    global: { mocks: { $t: key => key } }
  })

describe('TableInfo', () => {
  it('says that an empty list has no rows', () => {
    const wrapper = mountInfo({ isEmpty: true })
    expect(wrapper.find('.table-info').text()).toBe('main.no_results')
  })

  it('says nothing of an empty list while it loads or after an error', () => {
    expect(
      mountInfo({ isEmpty: true, isLoading: true }).find('.table-info').exists()
    ).toBe(false)
    expect(
      mountInfo({ isEmpty: true, isError: true }).find('.table-info').text()
    ).toBe('main.loading_error')
  })

  it('says nothing of a list with rows', () => {
    expect(mountInfo({}).find('.table-info').exists()).toBe(false)
  })
})
