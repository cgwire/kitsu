import { DOMWrapper, enableAutoUnmount, mount } from '@vue/test-utils'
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

  const endEdit = {
    'Ctrl+Enter': ({ editor }) =>
      editor.trigger('keyup', { key: 'Enter', ctrlKey: true }),
    Escape: ({ editor }) =>
      editor.trigger('keyup', { key: 'Escape', keyCode: 27 }),
    'a click outside': ({ wrapper }) => wrapper.find('.c-mask').trigger('click'),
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
  // event.
  test('sends the text of an edit ended with Ctrl+Enter', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')

    await editor.trigger('keyup', { key: 'Enter', ctrlKey: true })

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
  })

  // The mask of the open tooltip covers the page under the top bar: a click
  // outside lands on it.
  test('sends the text of an edit ended with a click outside', async () => {
    const { wrapper } = await typeInEditor('Final cut')

    await wrapper.find('.c-mask').trigger('click')

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
  })

  test('closes the tooltip of an edit ended with Escape', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')

    await editor.trigger('keyup', { key: 'Escape', keyCode: 27 })

    expect(wrapper.emitted('description-changed')).toEqual([['Final cut']])
    expect(document.querySelector('.tooltip')).toBeNull()
    expect(wrapper.find('.c-mask').exists()).toBe(false)
  })

  test('leaves the edit mode when Escape ends an edit', async () => {
    const { editor, wrapper } = await typeInEditor('Final cut')
    await editor.trigger('keyup', { key: 'Escape', keyCode: 27 })

    await wrapper.trigger('click')
    expect(document.querySelector('.tooltip textarea')).toBeNull()
    await wrapper.find('.c-mask').trigger('click')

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
    await editor.trigger('keyup', { key: 'Enter', ctrlKey: true })
    expect(document.querySelector('.tooltip')).not.toBeNull()

    await pressEscape()

    expect(document.querySelector('.tooltip')).toBeNull()
  })

  test('focuses the cell when Escape ends an edit', async () => {
    const { wrapper } = await typeInEditor('Final cut')

    await pressEscape()

    expect(document.activeElement).toBe(wrapper.element)
  })
})
