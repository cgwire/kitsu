/*
 * Grab-and-drag scrolling for list wrappers.
 *
 * Wire `startBrowsing` on the grabbable area (tbody usually); document
 * level move/stop listeners are managed here.
 */
import { onBeforeUnmount, onMounted, toValue } from 'vue'

import {
  addEvents,
  getClientX,
  getClientY,
  pauseEvent,
  removeEvents
} from '@/composables/dom'

const FORM_TAGS = ['INPUT', 'SELECT', 'TEXTAREA']

// How far a press may slip, in pixels, and still be a click.
const CLICK_TOLERANCE = 5

// The wrapper is a ref or a getter of the element that scrolls.
export const useGrabList = wrapperRef => {
  let isBrowsing = false
  let hasBrowsed = false
  let initialClientX = null
  let initialClientY = null
  let origin = null

  const startBrowsing = event => {
    if (FORM_TAGS.includes(event.target.tagName)) return
    document.body.style.cursor = 'grabbing'
    isBrowsing = true
    initialClientX = getClientX(event)
    initialClientY = getClientY(event)
    origin = { x: initialClientX, y: initialClientY }
  }

  const stopBrowsing = () => {
    if (!isBrowsing) return
    document.body.style.cursor = 'default'
    isBrowsing = false
    initialClientX = null
    initialClientY = null
    // The click of the release comes right after the mouse up.
    setTimeout(() => {
      hasBrowsed = false
    })
  }

  const onMouseMove = event => {
    const wrapper = toValue(wrapperRef)
    if (!isBrowsing || !wrapper) return
    const clientX = getClientX(event)
    const clientY = getClientY(event)
    if (Math.hypot(clientX - origin.x, clientY - origin.y) > CLICK_TOLERANCE) {
      hasBrowsed = true
    }
    const movementX = event.movementX || clientX - initialClientX
    const movementY = event.movementY || clientY - initialClientY
    initialClientX = clientX
    initialClientY = clientY
    wrapper.scrollLeft -= movementX
    wrapper.scrollTop -= movementY
  }

  // Firefox starts a native drag of the links and pictures under the
  // pointer, which swallows the mouse moves the grab scrolls with.
  const onDragStart = event => {
    if (isBrowsing) event.preventDefault()
  }

  // The rows follow the pointer: a grab released on the cell it started from
  // is a click for the browser, which would select the cell or open its link.
  const onClick = event => {
    if (hasBrowsed) pauseEvent(event)
  }

  const documentEvents = [
    ['click', onClick, true],
    ['dragstart', onDragStart],
    ['mousemove', onMouseMove],
    ['touchmove', onMouseMove],
    ['mouseup', stopBrowsing],
    ['mouseleave', stopBrowsing],
    ['touchend', stopBrowsing],
    ['touchcancel', stopBrowsing],
    ['keyup', stopBrowsing]
  ]

  onMounted(() => {
    addEvents(documentEvents)
  })

  onBeforeUnmount(() => {
    stopBrowsing()
    removeEvents(documentEvents)
  })

  return { startBrowsing }
}
