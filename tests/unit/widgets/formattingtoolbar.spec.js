import FormattingToolbar from '@/components/widgets/FormattingToolbar.vue'

import { mountWithI18n } from '../fixtures/i18n'

describe('FormattingToolbar', () => {
  it('emits the format of the clicked button', async () => {
    const wrapper = mountWithI18n(FormattingToolbar)
    const buttons = wrapper.findAll('button')
    for (const button of buttons) {
      await button.trigger('click')
    }
    expect(wrapper.emitted('select').flat()).toEqual([
      'bold',
      'italic',
      'strikethrough',
      'code',
      'quote',
      'bulleted_list',
      'ordered_list'
    ])
    expect(buttons[6].attributes('title')).toBe('Numbered list')
  })

  it('keeps the focus in the field during a click', () => {
    const wrapper = mountWithI18n(FormattingToolbar)
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    wrapper.find('button').element.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })

  it('switches between the rich text and its Markdown source', async () => {
    const wrapper = mountWithI18n(FormattingToolbar, {
      props: { isSource: true }
    })
    const button = wrapper.find('[data-test="format-source"]')
    expect(button.attributes('aria-pressed')).toBe('true')
    expect(button.attributes('title')).toBe('Markdown source')
    await button.trigger('click')
    expect(wrapper.emitted('toggle-source')).toHaveLength(1)
  })
})
