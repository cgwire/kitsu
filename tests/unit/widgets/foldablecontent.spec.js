import { nextTick } from 'vue'

import FoldableContent from '@/components/widgets/FoldableContent.vue'

import { mountWithI18n } from '../fixtures/i18n'

describe('FoldableContent', () => {
  let height
  let notifyResize

  const mountContent = () =>
    mountWithI18n(FoldableContent, { slots: { default: '<p>Notes</p>' } })

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
      () => height
    )
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback) {
          notifyResize = callback
        }
        observe() {}
        disconnect() {}
      }
    )
    Element.prototype.scrollIntoView = vi.fn()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    delete Element.prototype.scrollIntoView
  })

  it('leaves a short content alone', async () => {
    height = 100
    const wrapper = mountContent()
    await nextTick()
    expect(wrapper.text()).toBe('Notes')
    expect(wrapper.find('.fold-button').exists()).toBe(false)
  })

  it('folds a long content until it is asked for', async () => {
    height = 900
    const wrapper = mountContent()
    await nextTick()
    const button = wrapper.find('.fold-button')
    expect(wrapper.find('.is-folded').exists()).toBe(true)
    expect(button.text()).toBe('Show more')
    expect(button.attributes('aria-expanded')).toBe('false')

    await button.trigger('click')
    expect(wrapper.find('.is-folded').exists()).toBe(false)
    expect(button.text()).toBe('Show less')
    expect(button.attributes('aria-expanded')).toBe('true')

    await button.trigger('click')
    expect(wrapper.find('.is-folded').exists()).toBe(true)
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledOnce()
  })

  it('follows the height of its content', async () => {
    height = 100
    const wrapper = mountContent()
    height = 900
    notifyResize()
    await nextTick()
    expect(wrapper.find('.fold-button').exists()).toBe(true)
  })
})
