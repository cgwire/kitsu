import { shallowMount } from '@vue/test-utils'
import { createStore } from 'vuex'

import PeopleUserCell from '@/components/cells/PeopleUserCell.vue'

describe('cells/PeopleUserCell', () => {
  const guest = {
    id: 'person-1',
    full_name: 'Gina Guest',
    is_guest: true,
    created_at: '2026-11-30T10:00:00'
  }

  const mountCell = (person, dateFormat) =>
    shallowMount(PeopleUserCell, {
      props: { person },
      global: {
        plugins: [
          createStore({
            getters: {
              dateFormat: () => dateFormat,
              isCurrentUserAdmin: () => false
            }
          })
        ]
      }
    })

  it.each([
    ['DD/MM/YYYY', '30/11/2026'],
    ['MM/DD/YYYY', '11/30/2026'],
    ['YYYY-MM-DD', '2026-11-30']
  ])(
    'writes the creation date of a guest in the %s format of the user',
    (dateFormat, text) => {
      const wrapper = mountCell(guest, dateFormat)

      expect(wrapper.find('.email').text()).toBe(text)
    }
  )
})
