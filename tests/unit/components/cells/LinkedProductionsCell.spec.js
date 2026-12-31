import LinkedProductionsCell from '@/components/cells/LinkedProductionsCell.vue'

import { mountWithI18n } from '../../fixtures/i18n'

const open = { id: 'p1', name: 'Alpha' }
const closed = { id: 'p2', name: 'Old show' }
const template = { id: 't1', name: 'Feature' }

const mountCell = links =>
  mountWithI18n(LinkedProductionsCell, {
    props: {
      entryId: 'layout',
      links: links && new Map(links),
      title: 'Where Layout is used'
    }
  })

describe('LinkedProductionsCell', () => {
  it('opens the productions from the number of open ones', async () => {
    const wrapper = mountCell([
      [
        'layout',
        {
          open: [open, { ...open, id: 'p3' }],
          closed: [closed],
          templates: [template]
        }
      ]
    ])
    const button = wrapper.get('button')

    expect(button.text()).toBe('2')
    expect(button.attributes('title')).toBe('Where Layout is used')
    expect(wrapper.attributes('data-label')).toBe('Productions')
    expect(wrapper.attributes('title')).toBeUndefined()
    await button.trigger('click')
    expect(wrapper.emitted('productions-clicked')).toHaveLength(1)
  })

  // Zou refuses the deletion for them too: they stay within reach.
  it.each([
    [{ closed: [closed], templates: [] }, 'Closed productions only'],
    [{ closed: [], templates: [template] }, 'Production templates only'],
    [
      { closed: [closed], templates: [template] },
      'Closed productions and production templates only'
    ]
  ])('keeps a button without open production: %o', (links, title) => {
    const button = mountCell([['layout', { open: [], ...links }]]).get('button')

    expect(button.text()).toBe('0')
    expect(button.classes()).toContain('is-muted')
    expect(button.attributes('title')).toBe(title)
  })

  it('says so when nothing uses the item', () => {
    const wrapper = mountCell([
      ['fx', { open: [open], closed: [], templates: [] }]
    ])

    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.text()).toBe('None')
    expect(wrapper.attributes('title')).toBe(
      'No production or production template has it in its settings'
    )
  })

  it('stays empty while the productions are unknown', () => {
    const wrapper = mountCell(null)

    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.text()).toBe('')
    expect(wrapper.attributes('data-label')).toBeUndefined()
    expect(wrapper.attributes('title')).toBeUndefined()
  })
})
