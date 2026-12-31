import { RouterLinkStub } from '@vue/test-utils'

import LinkedProductionsModal from '@/components/modals/LinkedProductionsModal.vue'
import LinkedProductions from '@/components/widgets/LinkedProductions.vue'

import { mountWithI18n } from '../fixtures/i18n'

const links = {
  open: [{ id: 'p1', name: 'Alpha' }],
  closed: [],
  templates: []
}

const mountModal = props =>
  mountWithI18n(LinkedProductionsModal, {
    props: {
      active: true,
      links,
      tab: 'taskTypes',
      title: 'Where Layout is used',
      ...props
    },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })

describe('LinkedProductionsModal', () => {
  it('lists the productions under the name of the item', () => {
    const wrapper = mountModal({ section: 'shots' })

    expect(wrapper.get('h2').text()).toBe('Where Layout is used')
    expect(wrapper.findComponent(LinkedProductions).props()).toEqual({
      links,
      section: 'shots',
      tab: 'taskTypes'
    })
  })

  it('closes from its button', async () => {
    const wrapper = mountModal()

    await wrapper.get('button').trigger('click')

    expect(wrapper.emitted('cancel')).toHaveLength(1)
  })

  it('tells how many productions use the whole list', async () => {
    const wrapper = mountModal({ nbUnrestricted: 1 })

    expect(wrapper.get('.unrestricted').text()).toBe(
      '1 production has no selection in its settings: it shows the whole list.'
    )
    await wrapper.setProps({ nbUnrestricted: 2 })
    expect(wrapper.get('.unrestricted').text()).toBe(
      '2 productions have no selection in their settings: they show the whole list.'
    )
    await wrapper.setProps({ nbUnrestricted: 0 })
    expect(wrapper.find('.unrestricted').exists()).toBe(false)
  })
})
