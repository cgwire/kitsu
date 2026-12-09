import { DOMWrapper, enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import { isFreeEscape } from '@/lib/keyboard'

import DescriptionCell from '@/components/cells/DescriptionCell.vue'

// Ctrl+Enter keeps the tooltip open, so a test can end with it open, and a
// failed test can too: a cell left mounted would hand the next test its
// tooltip and a click mask that isFreeEscape takes for an open layer.
enableAutoUnmount(afterEach)

describe('DescriptionCell', () => {
  const store = createStore({
    getters: {
      isDarkTheme: () => false
    }
  })

  test('keeps the full description in compact cells', () => {
    const description = 'A description long enough to fill a resized column'
    const wrapper = mount(DescriptionCell, {
      global: { plugins: [store] },
      props: { entry: { description } }
    })

    expect(wrapper.find('.description-shorten-text').text()).toBe(description)
  })

  const openEditor = async (entry = { description: 'Rough cut' }) => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { editable: true, entry }
    })
    await wrapper.trigger('click')
    const tooltip = new DOMWrapper(document.querySelector('.tooltip'))
    await tooltip.trigger('dblclick')
    return { editor: tooltip.find('textarea'), tooltip, wrapper }
  }

  const typeInEditor = async text => {
    const { editor, wrapper } = await openEditor()
    await editor.setValue(text)
    return { editor, wrapper }
  }

  const clickMask = () =>
    new DOMWrapper(document.querySelector('.c-mask')).trigger('click')

  const endEdit = {
    'Ctrl+Enter': ({ editor }) =>
      editor.trigger('keydown', { key: 'Enter', ctrlKey: true }),
    Escape: ({ editor }) =>
      editor.trigger('keyup', { key: 'Escape', keyCode: 27 }),
    'a click outside': clickMask,
    'a double click on the tooltip': ({ tooltip }) => tooltip.trigger('dblclick')
  }

  // Each save updates the entity in Zou, reindexes it, and tells the clients.
  test.each(Object.keys(endEdit))(
    'sends nothing for an edit ended unchanged with %s',
    async ending => {
      const cell = await openEditor()

      await endEdit[ending](cell)

      expect(cell.wrapper.emitted('description-changed')).toBeUndefined()
    }
  )

  // The editor of an entity without a description starts empty.
  test('sends nothing for an edit left empty on an empty description', async () => {
    const cell = await openEditor({})

    await endEdit.Escape(cell)

    expect(cell.wrapper.emitted('description-changed')).toBeUndefined()
  })

  // A description saved by a script or an import can hold CRLF line breaks.
  test('sends nothing for an edit left as is on CRLF line breaks', async () => {
    const cell = await openEditor({ description: 'Rough cut\r\nof SH010' })

    await endEdit.Escape(cell)

    expect(cell.wrapper.emitted('description-changed')).toBeUndefined()
  })

  // A double click selects a word of the editor.
  test('keeps editing on a double click in the editor', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')

    await editor.trigger('dblclick')

    expect(document.querySelector('.tooltip textarea')).not.toBeNull()
    expect(wrapper.emitted('description-changed')).toBeUndefined()
  })

  // The list specs stub this cell: only this spec checks the name of its
  // event. Read on keydown: Safari and Firefox on macOS fire no keyup for a
  // key pressed while Cmd is held. With both keys held, the edit ends once.
  test.each([
    ['Ctrl+Enter', { ctrlKey: true }],
    ['Cmd+Enter', { metaKey: true }],
    ['Ctrl+Cmd+Enter', { ctrlKey: true, metaKey: true }]
  ])('sends the text of an edit ended with %s', async (_, modifiers) => {
    const { editor, wrapper } = await typeInEditor('Final cut')

    await editor.trigger('keydown', { key: 'Enter', ...modifiers })

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
    expect(document.querySelector('.tooltip textarea')).toBeNull()
  })

  test('keeps editing on Enter alone, which starts a new line', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')

    await editor.trigger('keydown', { key: 'Enter' })

    expect(document.querySelector('.tooltip textarea')).not.toBeNull()
    expect(wrapper.emitted('description-changed')).toBeUndefined()
  })

  // A held key repeats its keydown on the focused element. Enter on the cell
  // opens or closes its tooltip, and on the text of the tooltip closes it.
  // An edit ended with Ctrl+Enter gives the cell the focus, Enter on the
  // cell gives it to the text.
  const holdEnter = async (modifiers = {}) => {
    const opened = []
    for (let repeat = 0; repeat < 3; repeat++) {
      await new DOMWrapper(document.activeElement).trigger('keydown', {
        key: 'Enter',
        repeat: true,
        ...modifiers
      })
      opened.push(document.querySelector('.tooltip') !== null)
    }
    return opened
  }

  test('keeps its tooltip open while the Ctrl+Enter ending an edit is held', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')
    await editor.trigger('keydown', { key: 'Enter', ctrlKey: true })
    expect(document.activeElement).toBe(wrapper.element)

    expect(await holdEnter({ ctrlKey: true })).toEqual([
      true,
      true,
      true
    ])
  })

  test('opens its tooltip once on a held Enter', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'Rough cut' } }
    })
    await wrapper.trigger('keydown', { key: 'Enter' })
    expect(document.querySelector('.tooltip')).not.toBeNull()

    expect(await holdEnter()).toEqual([true, true, true])
  })

  // The mask of the open tooltip covers the whole page: a click outside
  // lands on it.
  test('sends the text of an edit ended with a click outside', async () => {
    const { wrapper } = await typeInEditor('Final cut')

    await clickMask()

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
  })

  // The top bar sits over the page: a mask left in the cell stays under it,
  // and a click on the bar took the focus away from the tooltip.
  test('lays the mask of its tooltip over the whole page', async () => {
    await typeInEditor('Final cut')

    expect(document.querySelector('.c-mask').parentElement).toBe(document.body)
  })

  test('focuses the cell when a click outside ends an edit', async () => {
    const { wrapper } = await typeInEditor('Final cut')

    await clickMask()

    expect(document.activeElement).toBe(wrapper.element)
  })

  // A press out of the tooltip would send the focus to the page: a drag or
  // a right click, with no click to close the tooltip, left it open out of
  // reach of Escape.
  test('keeps the focus where it is on a press on the mask of its tooltip', async () => {
    await typeInEditor('Final cut')
    const mousedown = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true
    })

    document.querySelector('.c-mask').dispatchEvent(mousedown)

    expect(mousedown.defaultPrevented).toBe(true)
  })

  test('closes the tooltip of an edit ended with Escape', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')

    await editor.trigger('keyup', { key: 'Escape', keyCode: 27 })

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
    expect(document.querySelector('.tooltip')).toBeNull()
    expect(document.querySelector('.c-mask')).toBeNull()
  })

  test('leaves the edit mode when Escape ends an edit', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')
    await editor.trigger('keyup', { key: 'Escape', keyCode: 27 })

    await wrapper.trigger('click')
    expect(document.querySelector('.tooltip textarea')).toBeNull()
    await clickMask()

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
  })

  // The tooltip closes on the keyup: on the keydown, the page must see it
  // open, or the action panel clears the task selection too.
  test('holds the Escape back from the page while its tooltip is open', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'A long description' } }
    })
    const isFreeOnKeyDown = () => {
      let isFree = null
      const listener = event => {
        isFree = isFreeEscape(event)
      }
      window.addEventListener('keydown', listener)
      wrapper.trigger('keydown', { key: 'Escape', keyCode: 27 })
      window.removeEventListener('keydown', listener)
      return isFree
    }
    expect(isFreeOnKeyDown()).toBe(true)

    await wrapper.trigger('click')
    expect(document.querySelector('.tooltip')).not.toBeNull()
    expect(isFreeOnKeyDown()).toBe(false)

    await wrapper.trigger('keyup', { key: 'Escape', keyCode: 27 })
    expect(document.querySelector('.tooltip')).toBeNull()
    expect(isFreeOnKeyDown()).toBe(true)
  })

  // The cell keeps the focus once Escape has closed its tooltip.
  test('keeps the tooltip closed on a second Escape', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'A long description' } }
    })
    await wrapper.trigger('click')
    await wrapper.trigger('keyup', { key: 'Escape', keyCode: 27 })
    expect(document.querySelector('.tooltip')).toBeNull()

    await wrapper.trigger('keyup', { key: 'Escape', keyCode: 27 })

    expect(document.querySelector('.tooltip')).toBeNull()
  })

  // A link of the description can hold the focus inside the tooltip.
  test('closes the tooltip and focuses the cell on Escape from one of its links', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'See [docs](https://example.com)' } }
    })
    await wrapper.trigger('click')
    const link = new DOMWrapper(document.querySelector('.tooltip-text a'))
    link.element.focus()

    await link.trigger('keyup', { key: 'Escape', keyCode: 27 })

    expect(document.querySelector('.tooltip')).toBeNull()
    expect(document.activeElement).toBe(wrapper.element)
  })

  // A key goes to the focused element.
  const pressEscape = () =>
    new DOMWrapper(document.activeElement).trigger('keyup', {
      key: 'Escape',
      keyCode: 27
    })

  test('closes its tooltip on Escape after Ctrl+Enter', async () => {
    const { editor } = await typeInEditor('Final cut')
    await editor.trigger('keydown', { key: 'Enter', ctrlKey: true })
    expect(document.querySelector('.tooltip')).not.toBeNull()

    await pressEscape()

    expect(document.querySelector('.tooltip')).toBeNull()
  })

  test('focuses the cell when Escape ends an edit', async () => {
    const { wrapper } = await typeInEditor('Final cut')

    await pressEscape()

    expect(document.activeElement).toBe(wrapper.element)
  })

  const openTooltip = async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'A long description' } }
    })
    await wrapper.trigger('click')
    return wrapper
  }

  // jsdom moves no focus on a click: move it where a browser would, to the
  // nearest focusable ancestor of the clicked node, or else to the page.
  const clickToFocus = node => {
    const target = node.closest('[tabindex]')
    if (target) {
      target.focus()
    } else {
      document.activeElement.blur()
    }
  }

  const clickTooltipText = () =>
    clickToFocus(document.querySelector('.tooltip-text p'))

  // The tooltip sits in the body, out of the cell: a click on its text, to
  // select a passage, takes the focus away from the cell.
  test('closes the tooltip on Escape after a click on its text', async () => {
    const wrapper = await openTooltip()
    clickTooltipText()

    await pressEscape()

    expect(document.querySelector('.tooltip')).toBeNull()
    expect(document.activeElement).toBe(wrapper.element)
  })

  // The arrow keys scroll from the focused element, and only the text of
  // the tooltip scrolls.
  test('focuses the text of its tooltip on a click, for the keys to scroll it', async () => {
    await openTooltip()

    clickTooltipText()

    expect(document.activeElement).toBe(document.querySelector('.tooltip-text'))
  })

  // Without a mouse, nothing else would bring the focus there.
  test('focuses the text of its tooltip opened with Enter, for the keys to scroll it', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'A long description' } }
    })
    wrapper.element.focus()
    const focus = vi.spyOn(HTMLElement.prototype, 'focus')

    try {
      await wrapper.trigger('keydown', { key: 'Enter' })

      const text = document.querySelector('.tooltip-text')
      expect(document.activeElement).toBe(text)
      // The tooltip can stick out of the window: the page stays where it is.
      expect(focus.mock.contexts).toEqual([text])
      expect(focus).toHaveBeenCalledWith({ preventScroll: true })
    } finally {
      focus.mockRestore()
    }
  })

  test('closes its tooltip on Enter from its text, and focuses the cell', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'A long description' } }
    })
    await wrapper.trigger('keydown', { key: 'Enter' })
    const text = new DOMWrapper(document.activeElement)
    expect(text.classes()).toContain('tooltip-text')

    await text.trigger('keydown', { key: 'Enter' })

    expect(document.querySelector('.tooltip')).toBeNull()
    expect(document.activeElement).toBe(wrapper.element)
  })

  // Enter on a link follows it.
  test('keeps its tooltip open on Enter from one of its links', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'See [docs](https://example.com)' } }
    })
    await wrapper.trigger('keydown', { key: 'Enter' })
    const link = new DOMWrapper(document.querySelector('.tooltip-text a'))
    link.element.focus()

    await link.trigger('keydown', { key: 'Enter' })

    expect(document.querySelector('.tooltip')).not.toBeNull()
  })

  test('leaves the focus on the cell when a click opens its tooltip', async () => {
    const wrapper = mount(DescriptionCell, {
      attachTo: document.body,
      global: { plugins: [store] },
      props: { entry: { description: 'A long description' } }
    })
    wrapper.element.focus()

    await wrapper.trigger('click')

    expect(document.activeElement).toBe(wrapper.element)
  })

  // Around the editor, a click lands on the tooltip itself.
  test('ends an edit on Escape after a click on the edge of its tooltip', async () => {
    const { wrapper } = await typeInEditor('Final cut')
    clickToFocus(document.querySelector('.tooltip'))

    await pressEscape()

    expect(document.querySelector('.tooltip')).toBeNull()
    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
    expect(document.activeElement).toBe(wrapper.element)
  })

  // Vue drops an event no newer than the listener it reaches, and the
  // listener of the editor dates it first: a test can press a key in the
  // millisecond the tooltip opened in, a user cannot.
  const pressTab = async (options = {}) => {
    const tab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
      ...options
    })
    const later = vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 1)
    try {
      document.activeElement.dispatchEvent(tab)
    } finally {
      later.mockRestore()
    }
    await nextTick()
    return tab
  }

  // Tab leaves the tooltip like a click outside. Left open, its mask kept
  // the page out of reach of the mouse, and the focus went on to where
  // Escape no longer closed it.
  test.each([
    ['the cell', wrapper => wrapper.element.focus()],
    ['its text', clickTooltipText]
  ])('closes its tooltip on Tab from %s', async (_, focus) => {
    const wrapper = await openTooltip()
    focus(wrapper)

    const tab = await pressTab()

    expect(document.querySelector('.tooltip')).toBeNull()
    expect(document.querySelector('.c-mask')).toBeNull()
    // The browser then moves the focus on from the cell.
    expect(document.activeElement).toBe(wrapper.element)
    expect(tab.defaultPrevented).toBe(false)
  })

  test.each([
    ['Tab', {}],
    ['Shift+Tab', { shiftKey: true }]
  ])('ends an edit on %s from its editor', async (_, options) => {
    const { wrapper } = await typeInEditor('Final cut')

    const tab = await pressTab(options)

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
    expect(document.querySelector('.tooltip')).toBeNull()
    expect(document.activeElement).toBe(wrapper.element)
    expect(tab.defaultPrevented).toBe(false)
  })

  // An input method can pick a candidate with Tab: Chrome flags that key
  // with isComposing, Safari with the keyCode 229.
  test.each([
    ['isComposing', { isComposing: true }],
    ['the keyCode 229', { keyCode: 229 }]
  ])('keeps editing on a Tab of a composition, flagged by %s', async (_, options) => {
    const { wrapper } = await typeInEditor('Final cut')

    const tab = await pressTab(options)

    expect(wrapper.emitted('description-changed')).toBeUndefined()
    expect(document.querySelector('.tooltip-editor')).not.toBeNull()
    expect(tab.defaultPrevented).toBe(false)
  })
})
