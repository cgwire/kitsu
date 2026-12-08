import { createStore } from 'vuex'

import MetadataValue from '@/components/widgets/MetadataValue.vue'

import { mountWithI18n } from '../fixtures/i18n'

describe('MetadataValue', () => {
  const mountValue = (column, value) =>
    mountWithI18n(MetadataValue, {
      props: {
        descriptor: { id: 'descriptor-1', field_name: 'tags', ...column },
        entity: { id: 'asset-1', data: { tags: value } }
      },
      global: {
        plugins: [
          createStore({
            getters: {
              dateFormat: () => 'YYYY-MM-DD',
              organisation: () => ({}),
              personMap: () => new Map(),
              use12HourClock: () => false
            }
          })
        ]
      }
    })

  // A value removed from the choices of a column stays on the entities that
  // hold it: the detail pages leave it out, as the list cells do.
  test('shows the tags still among the choices, as the list cell does', () => {
    const wrapper = mountValue(
      { data_type: 'taglist', choices: ['REUT', 'BG'] },
      'REUT PARTIAL,REUT,BG'
    )
    expect(wrapper.text()).toBe('BG, REUT')
  })

  test('shows a list value only while it is a choice', () => {
    const column = { data_type: 'list', choices: ['Low'] }
    expect(mountValue(column, 'Low').text()).toBe('Low')
    expect(mountValue(column, 'Removed').text()).toBe('')
  })

  test('shows a text value as it is', () => {
    const wrapper = mountValue({ data_type: 'string', choices: [] }, 'a,b')
    expect(wrapper.text()).toBe('a,b')
  })
})
