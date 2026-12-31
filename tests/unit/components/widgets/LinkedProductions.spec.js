import { RouterLinkStub } from '@vue/test-utils'

import LinkedProductions from '@/components/widgets/LinkedProductions.vue'

import { mountWithI18n } from '../../fixtures/i18n'

const alpha = { id: 'p1', name: 'Alpha' }
const oldShow = { id: 'p2', name: 'Old show' }

const mountList = (links, props) =>
  mountWithI18n(LinkedProductions, {
    props: { links, tab: 'taskTypes', ...props },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })

describe('LinkedProductions', () => {
  it('separates the closed productions from the open ones', () => {
    const wrapper = mountList({ open: [alpha], closed: [oldShow] })

    expect(
      wrapper.findAll('section').map(section => ({
        title: section.get('h3').text(),
        names: section.findAll('li .avatar-name').map(name => name.text())
      }))
    ).toEqual([
      { title: 'Open', names: ['Alpha'] },
      { title: 'Closed', names: ['Old show'] }
    ])
  })

  it('leaves an empty group out', () => {
    const wrapper = mountList({ open: [], closed: [oldShow] })

    expect(wrapper.findAll('h3').map(title => title.text())).toEqual(['Closed'])
  })

  it('links each production to the settings that hold the item', () => {
    const links = mountList({
      open: [alpha],
      closed: [oldShow]
    }).findAllComponents(RouterLinkStub)

    expect(links.map(link => link.props('to'))).toEqual(
      ['p1', 'p2'].map(id => ({
        name: 'production-settings',
        params: { production_id: id },
        query: { tab: 'taskTypes' }
      }))
    )
  })

  it('links to the section of the tab that lists the item', () => {
    const link = mountList(
      { open: [alpha], closed: [] },
      { section: 'shots' }
    ).findComponent(RouterLinkStub)

    expect(link.props('to').query).toEqual({
      tab: 'taskTypes',
      section: 'shots'
    })
  })
})
