import { RouterLinkStub } from '@vue/test-utils'

import LinkedProductions from '@/components/widgets/LinkedProductions.vue'

import { mountWithI18n } from '../../fixtures/i18n'

const alpha = { id: 'p1', name: 'Alpha' }
const oldShow = { id: 'p2', name: 'Old show' }
const feature = { id: 't1', name: 'Feature' }

const mountList = (links, props) =>
  mountWithI18n(LinkedProductions, {
    props: {
      links: { open: [], closed: [], templates: [], ...links },
      tab: 'taskTypes',
      ...props
    },
    global: { stubs: { RouterLink: RouterLinkStub } }
  })

describe('LinkedProductions', () => {
  it('sets the open productions, the closed ones, and the templates apart', () => {
    const wrapper = mountList({
      open: [alpha],
      closed: [oldShow],
      templates: [feature]
    })

    expect(
      wrapper.findAll('section').map(section => ({
        title: section.get('h3').text(),
        names: section.findAll('li .avatar-name').map(name => name.text())
      }))
    ).toEqual([
      { title: 'Open', names: ['Alpha'] },
      { title: 'Closed', names: ['Old show'] },
      { title: 'Production templates', names: ['Feature'] }
    ])
  })

  it('gives the avatar of a production to the productions only', () => {
    const wrapper = mountList({
      open: [alpha],
      closed: [oldShow],
      templates: [feature]
    })

    expect(
      wrapper
        .findAll('section')
        .map(section => section.findAll('.avatar').length)
    ).toEqual([1, 1, 0])
  })

  it('leaves an empty group out', () => {
    const wrapper = mountList({ closed: [oldShow] })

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

  // The two settings pages do not share the name of the tab of the statuses.
  it.each([
    ['assetTypes', 'assetTypes'],
    ['backgrounds', 'backgrounds'],
    ['statusAutomations', 'statusAutomations'],
    ['taskStatus', 'taskStatuses'],
    ['taskTypes', 'taskTypes']
  ])('links a template to its settings: %s opens %s', (tab, templateTab) => {
    const link = mountList({ templates: [feature] }, { tab }).findComponent(
      RouterLinkStub
    )

    expect(link.props('to')).toEqual({
      name: 'project-template-settings',
      params: { template_id: 't1' },
      query: { tab: templateTab }
    })
  })

  it('links to the section of the tab that lists the item', () => {
    const links = mountList(
      { open: [alpha], templates: [feature] },
      { section: 'shots' }
    ).findAllComponents(RouterLinkStub)

    expect(links.map(link => link.props('to').query)).toEqual([
      { tab: 'taskTypes', section: 'shots' },
      { tab: 'taskTypes', section: 'shots' }
    ])
  })
})
