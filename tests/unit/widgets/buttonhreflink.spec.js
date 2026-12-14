import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import ButtonHrefLink from '@/components/widgets/ButtonHrefLink.vue'

describe('ButtonHrefLink', () => {
  // Every caller links to a CSV export that Zou serves as an attachment.
  it('downloads its file without leaving the page', () => {
    const wrapper = mount(ButtonHrefLink, {
      props: { path: '/api/export/csv/persons.csv', icon: 'export' }
    })
    // The link is the only root, so the classes of the caller land on it.
    expect(wrapper.element.tagName).toBe('A')
    expect(wrapper.attributes('href')).toBe('/api/export/csv/persons.csv')
    expect(wrapper.attributes('download')).toBe('')
  })

  // Touch screens show the icon alone: the text, hidden from sight only,
  // stays the name of the link.
  it('keeps its text for screen readers on touch screens', () => {
    const wrapper = mount(ButtonHrefLink, {
      props: {
        path: '/api/export/csv/persons.csv',
        icon: 'export',
        text: 'Export'
      }
    })
    const text = wrapper.find('span')

    expect(wrapper.find('.icon').exists()).toBe(true)
    expect(text.text()).toBe('Export')
    expect(text.classes()).toEqual(['visuallyhidden-touch'])
  })

  it('draws the Lucide file-down for an export', () => {
    const wrapper = mount(ButtonHrefLink, {
      props: { path: '/api/export/csv/persons.csv', icon: 'export' }
    })

    expect(wrapper.find('svg.lucide-file-down').exists()).toBe(true)
    expect(wrapper.find('.kitsu-icon').exists()).toBe(false)
  })

  it('draws the Kitsu icon of an export of lines', () => {
    const wrapper = mount(ButtonHrefLink, {
      props: { path: '/api/export/csv/lines.csv', icon: 'export-lines' }
    })

    expect(wrapper.find('.kitsu-icon.icon').exists()).toBe(true)
  })
})
