import { createStore } from 'vuex'

import PeopleList from '@/components/lists/PeopleList.vue'
import TableInfo from '@/components/widgets/TableInfo.vue'

import { shallowMountWithI18n } from '../../fixtures/i18n'

describe('lists/PeopleList', () => {
  const bot = {
    id: 'bot-1',
    full_name: 'Render Bot',
    is_bot: true,
    expiration_date: '2030-11-30'
  }

  const mountList = dateFormat =>
    shallowMountWithI18n(PeopleList, {
      props: { entries: [bot], isBots: true },
      global: {
        plugins: [
          createStore({
            getters: {
              dateFormat: () => dateFormat,
              isCurrentUserAdmin: () => true
            }
          })
        ]
      }
    })

  it.each([
    ['DD/MM/YYYY', '30/11/2030'],
    ['MM/DD/YYYY', '11/30/2030'],
    ['YYYY-MM-DD', '2030-11-30']
  ])(
    'writes the expiration date of a bot in the %s format of the user',
    (dateFormat, text) => {
      const wrapper = mountList(dateFormat)

      expect(wrapper.find('td.expiration').text()).toBe(text)
    }
  )

  it('says when it has nobody to show', async () => {
    const wrapper = mountList('DD/MM/YYYY')
    const isEmpty = () => wrapper.findComponent(TableInfo).props('isEmpty')
    expect(isEmpty()).toBe(false)

    await wrapper.setProps({ entries: [] })
    expect(isEmpty()).toBe(true)
  })
})
