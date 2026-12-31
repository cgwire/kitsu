import LinkedProductionsCell from '@/components/cells/LinkedProductionsCell.vue'

import { mountWithI18n } from '../../fixtures/i18n'

const open = { id: 'p1', name: 'Alpha' }
const closed = { id: 'p2', name: 'Old show' }

const mountCell = links =>
  mountWithI18n(LinkedProductionsCell, {
    props: {
      entryId: 'layout',
      links: links && new Map(links),
      title: 'Productions using Layout'
    }
  })

describe('LinkedProductionsCell', () => {
  it('opens the productions from the number of open ones', async () => {
    const wrapper = mountCell([
      ['layout', { open: [open, { ...open, id: 'p3' }], closed: [closed] }]
    ])
    const button = wrapper.get('button')

    expect(button.text()).toBe('2')
    expect(button.attributes('title')).toBe('Productions using Layout')
    expect(wrapper.attributes('data-label')).toBe('Productions')
    expect(wrapper.attributes('title')).toBeUndefined()
    await button.trigger('click')
    expect(wrapper.emitted('productions-clicked')).toHaveLength(1)
  })

  // Zou refuses the deletion for them too: they stay within reach.
  it('keeps a button when closed productions alone use the item', () => {
    const button = mountCell([
      ['layout', { open: [], closed: [closed] }]
    ]).get('button')

    expect(button.text()).toBe('0')
    expect(button.classes()).toContain('is-muted')
    expect(button.attributes('title')).toBe('Closed productions only')
  })

  it('says so when no production uses the item', () => {
    const wrapper = mountCell([['fx', { open: [open], closed: [] }]])

    expect(wrapper.find('button').exists()).toBe(false)
    expect(wrapper.text()).toBe('None')
    expect(wrapper.attributes('title')).toBe(
      'No production has it in its settings'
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
