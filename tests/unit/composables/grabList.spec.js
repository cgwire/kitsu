import { mount } from '@vue/test-utils'
import { h, ref } from 'vue'

import { useGrabList } from '@/composables/grabList'

const Host = {
  setup(props, { expose }) {
    const body = ref(null)
    expose(useGrabList(body))
    return () => h('div', { ref: body })
  }
}

const move = (clientX, clientY) =>
  document.dispatchEvent(new MouseEvent('mousemove', { clientX, clientY }))

describe('grab list', () => {
  let wrapper

  beforeEach(() => {
    vi.useFakeTimers()
    wrapper = mount(Host)
  })

  afterEach(() => {
    wrapper.unmount()
    vi.useRealTimers()
  })

  test('scrolls the list along the grab, until released', () => {
    const body = wrapper.element
    Object.assign(body, { scrollLeft: 100, scrollTop: 100 })

    wrapper.vm.startBrowsing({ target: body, clientX: 10, clientY: 10 })
    move(30, 50)
    expect([body.scrollLeft, body.scrollTop]).toEqual([80, 60])

    document.dispatchEvent(new Event('mouseup'))
    move(60, 90)
    expect([body.scrollLeft, body.scrollTop]).toEqual([80, 60])
  })

  // Firefox starts a native drag of the links and pictures under the pointer,
  // which swallows the mouse moves the grab scrolls with.
  test('blocks the native drags while the list is grabbed', () => {
    const dragStart = () => {
      const event = new Event('dragstart', { bubbles: true, cancelable: true })
      document.body.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(dragStart()).toBe(false)

    wrapper.vm.startBrowsing({ target: wrapper.element })
    expect(dragStart()).toBe(true)

    document.dispatchEvent(new Event('mouseup'))
    expect(dragStart()).toBe(false)
  })

  describe('released on the cell it started from', () => {
    // The rows follow the pointer: the browser sees a click on that cell.
    const grabAndClick = ({ to, afterTimers = false }) => {
      const cell = document.body.appendChild(document.createElement('a'))
      const onClick = vi.fn()
      cell.addEventListener('click', onClick)

      wrapper.vm.startBrowsing({ target: cell, clientX: 10, clientY: 10 })
      move(10, to)
      document.dispatchEvent(new Event('mouseup'))
      if (afterTimers) vi.runAllTimers()
      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      cell.dispatchEvent(click)

      cell.remove()
      return { onClick, click }
    }

    test('keeps the click of a grab that moved from the cell', () => {
      const { onClick, click } = grabAndClick({ to: 60 })
      expect(onClick).not.toHaveBeenCalled()
      expect(click.defaultPrevented).toBe(true)
    })

    test('leaves the click of a press that hardly moved', () => {
      const { onClick, click } = grabAndClick({ to: 12 })
      expect(onClick).toHaveBeenCalledOnce()
      expect(click.defaultPrevented).toBe(false)
    })

    test('leaves the clicks that come after the grab', () => {
      const { onClick } = grabAndClick({ to: 60, afterTimers: true })
      expect(onClick).toHaveBeenCalledOnce()
    })
  })
})
