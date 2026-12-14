import { mount } from '@vue/test-utils'

import ImportExportMenu from '@/components/widgets/ImportExportMenu.vue'

describe('widgets/ImportExportMenu', () => {
  const mountMenu = () =>
    mount(ImportExportMenu, {
      attachTo: document.body,
      slots: { default: '<button class="entry" type="button">Import</button>' },
      global: { mocks: { $t: key => key } }
    })
  const toggle = wrapper => wrapper.find('.menu-toggle')
  const list = wrapper => wrapper.find('[role="menu"]')

  test('keeps its entries out of sight until its button is clicked', async () => {
    const wrapper = mountMenu()
    expect(toggle(wrapper).attributes('title')).toBe('main.import_export')
    expect(toggle(wrapper).find('.menu-label').text()).toBe(
      'main.import_export'
    )
    expect(toggle(wrapper).attributes('aria-expanded')).toBe('false')
    expect(list(wrapper).isVisible()).toBe(false)

    await toggle(wrapper).trigger('click')
    expect(toggle(wrapper).attributes('aria-expanded')).toBe('true')
    expect(list(wrapper).isVisible()).toBe(true)
    wrapper.unmount()
  })

  test('closes once an entry is picked', async () => {
    const wrapper = mountMenu()
    await toggle(wrapper).trigger('click')
    await wrapper.find('.entry').trigger('click')
    expect(list(wrapper).isVisible()).toBe(false)
    wrapper.unmount()
  })

  test('closes on Escape and on a click outside', async () => {
    const wrapper = mountMenu()
    await toggle(wrapper).trigger('click')
    await toggle(wrapper).trigger('keydown', { key: 'Escape' })
    expect(list(wrapper).isVisible()).toBe(false)

    await toggle(wrapper).trigger('click')
    await wrapper.find('.c-mask').trigger('click')
    expect(list(wrapper).isVisible()).toBe(false)
    wrapper.unmount()
  })
})
