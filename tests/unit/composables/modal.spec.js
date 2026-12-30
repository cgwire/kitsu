import { flushPromises, mount } from '@vue/test-utils'
import { h, nextTick, ref, watch } from 'vue'

import {
  getOpenModalAncestor,
  isBehindModal,
  isModalOpenIn,
  useModal
} from '@/composables/modal'

import {
  resetFullScreen,
  setFullScreenElement
} from '../fixtures/full-screen'

const createModalWrapper = (active = false) => {
  const TestComponent = {
    setup() {
      const activeRef = ref(active)
      const emit = vi.fn()
      useModal(activeRef, emit)
      return { activeRef, emit }
    },
    template: '<div />'
  }
  return mount(TestComponent)
}

const pressTab = (options = {}, target = window) => {
  const event = new KeyboardEvent('keydown', {
    key: 'Tab',
    bubbles: true,
    cancelable: true,
    ...options
  })
  target.dispatchEvent(event)
  return event
}

describe('composables/modal', () => {
  it('does not add listener when inactive', () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    createModalWrapper(false)
    expect(addSpy).not.toHaveBeenCalledWith(
      'keydown',
      expect.any(Function),
      false
    )
    addSpy.mockRestore()
  })

  it('adds keydown listener when active', () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const wrapper = createModalWrapper(true)
    expect(addSpy).toHaveBeenCalledWith(
      'keydown',
      expect.any(Function),
      false
    )
    addSpy.mockRestore()
    wrapper.unmount()
  })

  it('emits cancel on Escape key', async () => {
    const wrapper = createModalWrapper(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.vm.emit).toHaveBeenCalledWith('cancel')
    wrapper.unmount()
  })

  // A window listener added before the modal opened sees the modal open. One
  // added after it sees it closed: it needs the mark to leave the key alone.
  it('takes the Escape it cancels on', () => {
    const wrapper = createModalWrapper(true)
    const escape = new KeyboardEvent('keydown', {
      key: 'Escape',
      cancelable: true
    })
    window.dispatchEvent(escape)
    expect(wrapper.vm.emit).toHaveBeenCalledWith('cancel')
    expect(escape.defaultPrevented).toBe(true)
    wrapper.unmount()
  })

  // A held Escape repeats its keydown.
  it('leaves a repeated Escape alone', () => {
    const wrapper = createModalWrapper(true)
    const { emit } = wrapper.vm
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', repeat: true })
    )
    wrapper.unmount()
    expect(emit).not.toHaveBeenCalled()
  })

  it('does not emit cancel on other keys', () => {
    const wrapper = createModalWrapper(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))
    expect(wrapper.vm.emit).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('adds listener when active becomes true', async () => {
    const wrapper = createModalWrapper(false)
    const addSpy = vi.spyOn(window, 'addEventListener')
    wrapper.vm.activeRef = true
    await nextTick()
    expect(addSpy).toHaveBeenCalledWith(
      'keydown',
      expect.any(Function),
      false
    )
    addSpy.mockRestore()
    wrapper.unmount()
  })

  it('removes listener when active becomes false', async () => {
    const wrapper = createModalWrapper(true)
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    wrapper.vm.activeRef = false
    await nextTick()
    expect(removeSpy).toHaveBeenCalledWith(
      'keydown',
      expect.any(Function)
    )
    removeSpy.mockRestore()
  })

  it('removes listener on unmount', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener')
    const wrapper = createModalWrapper(true)
    wrapper.unmount()
    expect(removeSpy).toHaveBeenCalledWith(
      'keydown',
      expect.any(Function)
    )
    removeSpy.mockRestore()
  })

  // The button that opens a modal gets the first click of a double click, and
  // the background the second.
  describe('second click of a double click', () => {
    const mountHost = (active = true) => {
      const onBackgroundClick = vi.fn()
      const onButtonClick = vi.fn()
      const wrapper = mount(
        {
          setup() {
            useModal(ref(active), vi.fn())
            return () =>
              h('div', [
                h('div', {
                  class: 'modal-background',
                  onClick: onBackgroundClick
                }),
                h('button', { onClick: onButtonClick })
              ])
          }
        },
        { attachTo: document.body }
      )
      return { onBackgroundClick, onButtonClick, wrapper }
    }

    // `trigger` cannot set the click count: `detail` is read-only on its event.
    const click = (wrapper, selector, clickCount) =>
      wrapper
        .find(selector)
        .element.dispatchEvent(
          new MouseEvent('click', { bubbles: true, detail: clickCount })
        )

    it('never reaches the background', () => {
      const { onBackgroundClick, wrapper } = mountHost()

      click(wrapper, '.modal-background', 2)

      expect(onBackgroundClick).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('leaves a single click on the background alone', () => {
      const { onBackgroundClick, wrapper } = mountHost()

      click(wrapper, '.modal-background', 1)

      expect(onBackgroundClick).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('leaves the rest of the modal alone', () => {
      const { onButtonClick, wrapper } = mountHost()

      click(wrapper, 'button', 2)

      expect(onButtonClick).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('leaves a closed modal alone', () => {
      const { onBackgroundClick, wrapper } = mountHost(false)

      click(wrapper, '.modal-background', 2)

      expect(onBackgroundClick).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })
  })

  describe('focus management (CLEAN-4)', () => {
    const buildHost = () => {
      const active = ref(false)
      const Host = {
        setup() {
          const containerRef = ref(null)
          useModal(active, vi.fn(), containerRef)
          return { containerRef }
        },
        template: `
          <div ref="containerRef">
            <button id="first">first</button>
            <button id="last">last</button>
          </div>
        `
      }
      const wrapper = mount(Host, { attachTo: document.body })
      return { active, wrapper }
    }

    it('wraps Tab focus inside the container', async () => {
      const { active, wrapper } = buildHost()
      active.value = true
      await nextTick()

      document.getElementById('last').focus()
      const forward = pressTab()
      expect(forward.defaultPrevented).toBe(true)
      expect(document.activeElement.id).toBe('first')

      const backwards = pressTab({ shiftKey: true })
      expect(backwards.defaultPrevented).toBe(true)
      expect(document.activeElement.id).toBe('last')
      wrapper.unmount()
    })

    it('restores the previously focused element on close', async () => {
      const outside = document.createElement('button')
      outside.id = 'outside'
      document.body.appendChild(outside)
      outside.focus()

      const { active, wrapper } = buildHost()
      active.value = true
      await nextTick()
      document.getElementById('first').focus()

      active.value = false
      await nextTick()
      expect(document.activeElement.id).toBe('outside')

      wrapper.unmount()
      outside.remove()
    })
  })

  describe('keyboard focus in an open modal', () => {
    // Like DeleteModal and the other modals that pass no container.
    const DIALOG = `
      <div class="modal">
        <div class="modal-content">
          <button id="first">first</button>
          <button id="middle">middle</button>
          <button id="last">last</button>
        </div>
      </div>
    `

    const openDialog = async ({ template = DIALOG, withRef = false } = {}) => {
      const active = ref(false)
      const emit = vi.fn()
      const Host = {
        setup() {
          const containerRef = ref(null)
          useModal(active, emit, withRef ? containerRef : null)
          return { containerRef }
        },
        template
      }
      const wrapper = mount(Host, { attachTo: document.body })
      active.value = true
      await flushPromises()
      return { emit, wrapper }
    }

    it('focuses the dialog when it opens', async () => {
      const { wrapper } = await openDialog()

      expect(document.activeElement).toBe(wrapper.element)
      wrapper.unmount()
    })

    it.each([
      ['Shift+Tab from the dialog', { shiftKey: true }, '#last', false],
      ['Tab from the dialog', {}, '#first', false],
      ['Shift+Tab from the page', { shiftKey: true }, '#last', true],
      ['Tab from the page', {}, '#first', true]
    ])('%s lands inside the dialog', async (_, options, target, fromPage) => {
      const pageButton = document.createElement('button')
      document.body.prepend(pageButton)
      const { wrapper } = await openDialog()
      if (fromPage) pageButton.focus()

      const event = pressTab(options)

      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(wrapper.get(target).element)
      wrapper.unmount()
      pageButton.remove()
    })

    it.each([
      ['a hidden field', '<button style="display: none">hidden</button>'],
      [
        'a field in a hidden block',
        '<p style="display: none"><button>hidden</button></p>'
      ],
      ['an invisible field', '<button style="visibility: hidden">x</button>'],
      ['a field out of the Tab order', '<button tabindex="-1">x</button>']
    ])('wraps Tab on the last field when %s follows it', async (_, after) => {
      const { wrapper } = await openDialog({
        template: `
          <div ref="containerRef">
            <button id="first">first</button>
            <button id="last">last</button>
            ${after}
          </div>
        `,
        withRef: true
      })
      wrapper.get('#last').element.focus()

      const event = pressTab()

      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(wrapper.get('#first').element)
      wrapper.unmount()
    })

    it.each([
      ['Shift+Tab from a block before', '#block', { shiftKey: true }, '#last'],
      ['Tab from a note after', '#note', {}, '#first']
    ])(
      '%s the fields wraps inside the dialog',
      async (_, from, options, target) => {
        const { wrapper } = await openDialog({
          withRef: true,
          template: `
            <div class="modal" ref="containerRef">
              <div id="block" tabindex="-1">
                <button id="first">first</button>
                <button id="last">last</button>
              </div>
              <span id="note" tabindex="-1">note</span>
            </div>
          `
        })
        wrapper.get(from).element.focus()

        const event = pressTab(options)

        expect(event.defaultPrevented).toBe(true)
        expect(document.activeElement).toBe(wrapper.get(target).element)
        wrapper.unmount()
      }
    )

    it('keeps the focus on a dialog with nothing to focus', async () => {
      const { wrapper } = await openDialog({
        template: '<div class="modal"><p>Nothing to do</p></div>'
      })

      const event = pressTab()

      expect(event.defaultPrevented).toBe(true)
      expect(document.activeElement).toBe(wrapper.element)
      wrapper.unmount()
    })

    it.each([
      ['Tab', {}],
      ['Shift+Tab', { shiftKey: true }]
    ])('leaves %s between two fields to the browser', async (_, options) => {
      const { wrapper } = await openDialog()
      const middle = wrapper.get('#middle').element
      middle.focus()

      const event = pressTab(options)

      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(middle)
      wrapper.unmount()
    })

    // A modal mounted closed must not take the open one off the stack.
    it('keeps the keyboard on an open modal when a closed one mounts', async () => {
      const { emit, wrapper } = await openDialog()
      const Closed = {
        setup() {
          useModal(ref(false), vi.fn())
        },
        template: '<div class="modal"></div>'
      }
      const closed = mount(Closed, { attachTo: document.body })

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

      expect(emit).toHaveBeenCalledWith('cancel')
      closed.unmount()
      wrapper.unmount()
    })

    // focus() does nothing on an element that is not rendered yet.
    it('focuses a dialog that only renders once open', async () => {
      const active = ref(false)
      const Host = {
        setup() {
          useModal(active, vi.fn())
          return { active }
        },
        template: '<div class="modal" v-if="active"><button>ok</button></div>'
      }
      const wrapper = mount(Host, { attachTo: document.body })

      active.value = true
      await flushPromises()

      expect(document.activeElement).toBe(wrapper.element)
      wrapper.unmount()
    })

    it.each([
      ['before', true],
      ['after', false]
    ])(
      'leaves the focus on a field the modal focuses itself %s useModal',
      async (_, isOwnFocusFirst) => {
        const active = ref(false)
        const Host = {
          setup() {
            const field = ref(null)
            const focusFieldOnOpen = () =>
              watch(active, isActive => {
                if (isActive) nextTick(() => field.value.focus())
              })
            if (isOwnFocusFirst) focusFieldOnOpen()
            useModal(active, vi.fn())
            if (!isOwnFocusFirst) focusFieldOnOpen()
            return { field }
          },
          template: '<div class="modal"><input ref="field" /></div>'
        }
        const wrapper = mount(Host, { attachTo: document.body })

        active.value = true
        await flushPromises()

        expect(document.activeElement).toBe(wrapper.get('input').element)
        wrapper.unmount()
      }
    )

    it('leaves a Tab that a widget already handled', async () => {
      const { wrapper } = await openDialog()
      const first = wrapper.get('#first').element
      const middle = wrapper.get('#middle').element
      // Like the Shift+Tab toggle of the playlist player.
      const toFirst = event => {
        event.preventDefault()
        first.focus()
      }
      document.addEventListener('keydown', toFirst, true)
      middle.focus()

      pressTab({ shiftKey: true }, middle)

      expect(document.activeElement).toBe(first)
      document.removeEventListener('keydown', toFirst, true)
      wrapper.unmount()
    })

    it('leaves Tab to a popup dialog such as the date picker menu', async () => {
      const { wrapper } = await openDialog()
      const menu = document.createElement('div')
      menu.setAttribute('aria-modal', 'true')
      const day = document.createElement('button')
      menu.appendChild(day)
      document.body.appendChild(menu)
      day.focus()

      const event = pressTab()

      expect(event.defaultPrevented).toBe(false)
      expect(document.activeElement).toBe(day)
      menu.remove()
      wrapper.unmount()
    })

    it('lets only the top modal answer Escape and Tab', async () => {
      const lower = await openDialog()
      const upper = await openDialog()
      upper.wrapper.get('#last').element.focus()

      pressTab()
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))

      expect(document.activeElement).toBe(upper.wrapper.get('#first').element)
      expect(upper.emit).toHaveBeenCalledWith('cancel')
      expect(lower.emit).not.toHaveBeenCalled()
      upper.wrapper.unmount()
      lower.wrapper.unmount()
    })

    it('closes only the top modal while Escape is held', async () => {
      const lower = await openDialog()
      const upper = await openDialog()

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      upper.wrapper.unmount()
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', repeat: true })
      )
      lower.wrapper.unmount()

      expect(upper.emit).toHaveBeenCalledWith('cancel')
      expect(lower.emit).not.toHaveBeenCalled()
    })

    it('gives the focus back to the opener when an open modal unmounts', async () => {
      const opener = document.createElement('button')
      document.body.appendChild(opener)
      opener.focus()
      const { wrapper } = await openDialog()

      wrapper.unmount()

      expect(document.activeElement).toBe(opener)
      opener.remove()
    })

    it('leaves a modal with several root nodes without a trap', async () => {
      const onError = vi.fn()
      window.addEventListener('error', onError)
      const { wrapper } = await openDialog({
        template: '<p>note</p><div class="modal"><button>ok</button></div>'
      })

      const event = pressTab()

      expect(event.defaultPrevented).toBe(false)
      expect(onError).not.toHaveBeenCalled()
      window.removeEventListener('error', onError)
      wrapper.unmount()
    })
  })

  it('finds an open modal in the element that holds it', async () => {
    const panel = document.body.appendChild(document.createElement('div'))
    const active = ref(true)
    const wrapper = mount(
      { setup: () => useModal(active, vi.fn()), template: '<div />' },
      { attachTo: panel }
    )
    await nextTick()

    expect(isModalOpenIn(panel)).toBe(true)
    expect(isModalOpenIn(document.createElement('div'))).toBe(false)
    expect(isModalOpenIn(null)).toBe(false)

    active.value = false
    await nextTick()

    expect(isModalOpenIn(panel)).toBe(false)
    wrapper.unmount()
    panel.remove()
  })

  // A player leaves its keys to a modal open over it, unless the modal
  // holds it, like the temporary playlist one.
  it('tells whether the top modal leaves an element out', async () => {
    const page = document.body.appendChild(document.createElement('div'))
    const player = document.createElement('div')
    expect(isBehindModal(player)).toBe(false)

    const wrapper = mount(
      { setup: () => useModal(ref(true), vi.fn()), template: '<div />' },
      { attachTo: page }
    )
    await nextTick()

    expect(isBehindModal(player)).toBe(true)

    wrapper.element.appendChild(player)

    expect(isBehindModal(player)).toBe(false)
    wrapper.unmount()
    page.remove()
  })

  // Like the save form of a temporary playlist, over the modal holding the
  // player.
  it('reads the top modal of a stack', async () => {
    const page = document.body.appendChild(document.createElement('div'))
    const player = document.createElement('div')
    const holder = mount(
      { setup: () => useModal(ref(true), vi.fn()), template: '<div />' },
      { attachTo: page }
    )
    holder.element.appendChild(player)
    const form = mount(
      { setup: () => useModal(ref(true), vi.fn()), template: '<div />' },
      { attachTo: page }
    )
    await nextTick()

    expect(isBehindModal(player)).toBe(true)

    form.unmount()

    expect(isBehindModal(player)).toBe(false)
    holder.unmount()
    page.remove()
  })

  // Like the attachment modal of a reply, which a v-if mounts open.
  it('lets a watcher follow the modals open in an element', async () => {
    const panel = document.body.appendChild(document.createElement('div'))
    const seen = []
    const stop = watch(
      () => isModalOpenIn(panel),
      isOpen => seen.push(isOpen)
    )
    const shown = ref(false)
    const Dialog = {
      setup: () => useModal(ref(true), vi.fn()),
      template: '<div />'
    }
    const wrapper = mount(
      {
        components: { Dialog },
        setup: () => ({ shown }),
        template: '<div><Dialog v-if="shown" /></div>'
      },
      { attachTo: panel }
    )

    shown.value = true
    await flushPromises()
    shown.value = false
    await flushPromises()

    expect(seen).toEqual([true, false])
    stop()
    wrapper.unmount()
    panel.remove()
  })

  it('finds what holds an open modal, whatever its place in the stack', async () => {
    const mountIn = parent =>
      mount(
        { setup: () => useModal(ref(true), vi.fn()), template: '<div />' },
        { attachTo: parent }
      )
    const page = document.body.appendChild(document.createElement('div'))
    page.className = 'page'
    const column = page.appendChild(document.createElement('div'))
    const outside = document.body.appendChild(document.createElement('div'))
    expect(getOpenModalAncestor('.page')).toBe(null)

    const first = mountIn(outside)
    await nextTick()
    expect(getOpenModalAncestor('.page')).toBe(null)

    const second = mountIn(column)
    const third = mountIn(outside)
    await nextTick()
    expect(getOpenModalAncestor('.page')).toBe(page)

    second.unmount()
    expect(getOpenModalAncestor('.page')).toBe(null)

    first.unmount()
    third.unmount()
    page.remove()
    outside.remove()
  })

  describe('full screen left for a file chooser', () => {
    const PICKER = `
      <div class="modal">
        <div class="modal-content">
          <div id="zone" @click="onZoneClick">
            <label id="browse">Browse <input type="file" /></label>
          </div>
          <input id="name" />
          <button id="confirm">Add</button>
          <a id="attach" role="button" tabindex="0">Attach</a>
          <button id="cancel" @click="active = false">Cancel</button>
        </div>
      </div>
    `
    let player = null

    const openPicker = async () => {
      const active = ref(false)
      const Host = {
        setup() {
          useModal(active, vi.fn())
          // Like FileUploadZone, the whole zone opens the chooser.
          const onZoneClick = event => {
            if (!event.target.closest('label')) {
              event.currentTarget.querySelector('input').click()
            }
          }
          return { active, onZoneClick }
        },
        template: PICKER
      }
      const wrapper = mount(Host, { attachTo: player })
      active.value = true
      await flushPromises()
      vi.useFakeTimers()
      return wrapper
    }

    // Chrome leaves the full screen to show the chooser.
    const chooseFile = (wrapper, selector = '#browse') => {
      wrapper.get(selector).element.click()
      setFullScreenElement(null)
    }

    const press = (wrapper, selector, key) =>
      wrapper
        .get(selector)
        .element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))

    beforeEach(() => {
      player = document.body.appendChild(document.createElement('div'))
      player.requestFullscreen = vi.fn(() => Promise.resolve())
      setFullScreenElement(player)
    })

    afterEach(() => {
      vi.useRealTimers()
      resetFullScreen()
      player.remove()
    })

    it('brings it back at the next click in the modal', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('brings it back from the click that closes the modal', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)

      wrapper.get('#cancel').element.click()
      await nextTick()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    // Chrome would leave the full screen again at once.
    it('waits for the chooser that a click opens again', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)
      chooseFile(wrapper, '#zone')
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    // A confirm that closes its modal at once: the key never reaches the
    // window then.
    it('brings it back on Enter on a control closing the modal', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)
      const confirm = wrapper.get('#confirm').element
      confirm.addEventListener('keydown', () => wrapper.unmount())

      confirm.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      )
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
    })

    // A full screen left on purpose afterwards stays left.
    it('brings it back once per file chooser', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)
      wrapper.get('#confirm').element.click()
      vi.runAllTimers()
      setFullScreenElement(player)
      setFullScreenElement(null)

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    // The top bar of the page stays above some modals.
    it('leaves alone a click out of the modal', async () => {
      const wrapper = await openPicker()
      const outside = document.body.appendChild(
        document.createElement('button')
      )
      chooseFile(wrapper)

      outside.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      outside.remove()
      wrapper.unmount()
    })

    // Firefox keeps the full screen while its chooser shows: a full screen
    // left on purpose afterwards stays left.
    it('forgets a chooser that kept the full screen', async () => {
      const wrapper = await openPicker()
      const input = wrapper.get('#browse input').element
      wrapper.get('#browse').element.click()
      input.dispatchEvent(new Event('change', { bubbles: true }))
      vi.runAllTimers()
      setFullScreenElement(null)

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    // Chrome leaves it a moment after the chooser shows: an automated or
    // instant cancel comes first.
    it('brings it back after a cancel that comes before the exit', async () => {
      const wrapper = await openPicker()
      const input = wrapper.get('#browse input').element
      wrapper.get('#browse').element.click()
      input.dispatchEvent(new Event('cancel', { bubbles: true }))
      setFullScreenElement(null)
      vi.runAllTimers()

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    // Like 'Add files as attachments', which confirms on the keydown.
    it('brings it back on Space on a link button', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)

      press(wrapper, '#attach', ' ')
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    // A button takes Space as the key goes up: the full screen coming
    // back at the keydown would move the focus off it before.
    it('leaves Space on a button to the click it makes', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)

      press(wrapper, '#confirm', ' ')
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('leaves alone a key out of the modal', async () => {
      const wrapper = await openPicker()
      const outside = document.body.appendChild(
        document.createElement('button')
      )
      chooseFile(wrapper)

      outside.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      )
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()
      outside.remove()
      wrapper.unmount()
    })

    it('leaves the gestures to the modal on top', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)
      const upper = mount(
        { setup: () => useModal(ref(true), vi.fn()), template: '<div />' },
        { attachTo: document.body }
      )

      wrapper.get('#confirm').element.click()
      press(wrapper, '#confirm', 'Enter')
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()
      upper.unmount()
      wrapper.unmount()
    })

    it('leaves alone an element gone from the page', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)
      const parent = player.parentElement
      player.remove()

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()
      parent.appendChild(player)
      wrapper.unmount()
    })

    // Only the chooser tells: another field changing proves nothing.
    it('keeps the record through a change of another field', async () => {
      const wrapper = await openPicker()
      wrapper.get('#browse').element.click()
      wrapper
        .get('#name')
        .element.dispatchEvent(new Event('change', { bubbles: true }))
      vi.runAllTimers()
      setFullScreenElement(null)

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('waits a moment for the exit after a cancel', async () => {
      const wrapper = await openPicker()
      const input = wrapper.get('#browse input').element
      wrapper.get('#browse').element.click()
      input.dispatchEvent(new Event('cancel', { bubbles: true }))
      vi.advanceTimersByTime(100)
      setFullScreenElement(null)
      vi.runAllTimers()

      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    // Enter on a button comes with the click it makes.
    it('asks for it once for a key and its click', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)

      press(wrapper, '#confirm', 'Enter')
      wrapper.get('#confirm').element.click()
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('brings it back on Enter, not on a key typed in a field', async () => {
      const wrapper = await openPicker()
      chooseFile(wrapper)

      press(wrapper, '#name', 'Enter')
      press(wrapper, '#name', ' ')
      vi.runAllTimers()

      expect(player.requestFullscreen).not.toHaveBeenCalled()

      press(wrapper, '#confirm', 'Enter')
      vi.runAllTimers()

      expect(player.requestFullscreen).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it.each([
      ['it was left another way', () => {}, () => setFullScreenElement(null)],
      [
        'the chooser kept it',
        () => {},
        wrapper => wrapper.get('#browse').element.click()
      ],
      [
        'it was off when the modal opened',
        () => setFullScreenElement(null),
        wrapper => wrapper.get('#browse').element.click()
      ]
    ])(
      'leaves the full screen alone when %s',
      async (_, beforeOpen, act) => {
        beforeOpen()
        const wrapper = await openPicker()
        act(wrapper)

        wrapper.get('#confirm').element.click()
        vi.runAllTimers()

        expect(player.requestFullscreen).not.toHaveBeenCalled()
        wrapper.unmount()
      }
    )
  })
})
