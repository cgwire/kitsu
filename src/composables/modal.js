import {
  getCurrentInstance,
  nextTick,
  onBeforeUnmount,
  shallowReactive,
  shallowRef,
  unref,
  watch
} from 'vue'

import {
  getFullScreenElement,
  requestFullScreen
} from '@/composables/fullScreen'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]'
]
  .map(selector => `${selector}:not([tabindex^="-"])`)
  .join(', ')

// The open modals, the top one last: only that one answers the keyboard. A
// player follows the ones of its comments panel.
const openModals = shallowReactive([])

const CHOOSER_DELAY = 500

// v-show panels and closed nested modals keep their fields in the DOM, where
// focus() does nothing.
const isRendered = (element, container) =>
  element === container ||
  (getComputedStyle(element).display !== 'none' &&
    isRendered(element.parentElement, container))

const isTabbable = (element, container) =>
  getComputedStyle(element).visibility !== 'hidden' &&
  isRendered(element, container)

// A popup that is a dialog of its own, like the date picker menu teleported
// to <body>, handles its own Tab.
const isInOtherDialog = (element, container) => {
  const dialog = element?.closest?.('[aria-modal="true"]')
  return (
    Boolean(dialog) &&
    !container.contains(dialog) &&
    !dialog.contains(container)
  )
}

// Where Tab must go to stay in the dialog, null when the browser's own move
// stays in it.
const getWrapTarget = (container, isBackward) => {
  const current = document.activeElement
  const elements = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR))
  const first = elements.find(element => isTabbable(element, container))
  if (!first) return container
  const last = [...elements]
    .reverse()
    .find(element => isTabbable(element, container))
  if (current === container || !container.contains(current)) {
    return isBackward ? last : first
  }
  // Compared by position, as the focus can sit on an element out of the Tab
  // order, like the playlist player.
  const following = Node.DOCUMENT_POSITION_FOLLOWING
  if (isBackward) {
    return first.compareDocumentPosition(current) & following ? null : last
  }
  return current === last || last.compareDocumentPosition(current) & following
    ? first
    : null
}

// The button that opens a modal gets the first click of a double click, and the
// background the second.
const isSecondClickOnBackground = event =>
  event.detail > 1 && event.target.matches?.('.modal-background')

export const useModal = (active, emit, containerRef = null) => {
  const instance = getCurrentInstance()
  // Where keyboard focus was before the modal opened, restored on close.
  let previouslyFocused = null
  // The element in full screen when a file chooser opened from the modal.
  let fullScreenElement = null
  let restoreTimer = null

  // Without a ref, the component root: PreviewModal keeps its buttons out of
  // .modal-content.
  const getContainer = () => {
    const container = unref(containerRef) ?? instance?.proxy?.$el
    return container instanceof Element ? container : null
  }

  const modal = { container: shallowRef(null) }

  const isTop = () => openModals[openModals.length - 1] === modal

  const focusDialog = () => {
    const container = getContainer()
    if (container) {
      if (!container.hasAttribute('tabindex')) container.tabIndex = -1
      // A field the modal focused itself keeps the focus.
      if (!container.contains(document.activeElement)) container.focus()
    }
  }

  const trapFocus = event => {
    const container = getContainer()
    if (
      container &&
      !event.defaultPrevented &&
      !isInOtherDialog(document.activeElement, container)
    ) {
      const target = getWrapTarget(container, event.shiftKey)
      if (target) {
        event.preventDefault()
        target.focus()
      }
    }
  }

  // Chrome leaves the full screen to show a file chooser, and a page may ask
  // for it again on a user gesture only: the next click, Enter or Space in
  // the modal, caught before the modal, which may close at once. Once the
  // click is over, as it may open the chooser again: Chrome would then leave
  // the full screen at once.
  const restoreFullScreen = () => {
    const element = fullScreenElement
    clearTimeout(restoreTimer)
    if (element) {
      restoreTimer = setTimeout(() => {
        if (fullScreenElement === element) fullScreenElement = null
        if (element.isConnected && !getFullScreenElement()) {
          requestFullScreen(element)
        }
      })
    }
  }

  // The modal, its background included: the top bar of the page stays above
  // some modals.
  const holds = target =>
    target instanceof Node && Boolean(instance?.proxy?.$el?.contains?.(target))

  const onClick = event => {
    if (!isTop()) return
    if (isSecondClickOnBackground(event)) {
      event.stopPropagation()
      return
    }
    if (!holds(event.target)) return
    if (event.target.type === 'file') {
      clearTimeout(restoreTimer)
      fullScreenElement = getFullScreenElement() ?? fullScreenElement
    } else {
      restoreFullScreen()
    }
  }

  // A button takes Space as the key goes up: the click it makes asks then,
  // where the full screen coming back at once would move the focus off it.
  const onActivationKey = event => {
    if (
      isTop() &&
      holds(event.target) &&
      (event.key === 'Enter' ||
        (event.key === ' ' && event.target.tagName !== 'BUTTON')) &&
      !event.target.closest?.('input, select, textarea')
    ) {
      restoreFullScreen()
    }
  }

  // A chooser that kept the full screen, as Firefox's, leaves nothing to
  // bring back. Chrome leaves it as its chooser shows, and the page hears of
  // it a moment later: an instant cancel comes first.
  const onFileChosen = event => {
    const element = fullScreenElement
    if (element && event.target.type === 'file') {
      setTimeout(() => {
        if (fullScreenElement === element && getFullScreenElement()) {
          fullScreenElement = null
        }
      }, CHOOSER_DELAY)
    }
  }

  const onKeyDown = event => {
    if (!isTop()) return
    // A held Escape repeats its keydown: only its first press closes a modal,
    // not the ones under it.
    if (event.key === 'Escape' && !event.repeat) {
      // Tells isFreeEscape the key is taken: a page listener added after
      // this one finds the modal closed.
      event.preventDefault()
      emit('cancel')
    } else if (event.key === 'Tab') {
      trapFocus(event)
    }
  }

  const open = () => {
    previouslyFocused = document.activeElement
    modal.container.value = getContainer()
    openModals.push(modal)
    window.addEventListener('keydown', onKeyDown, false)
    window.addEventListener('keydown', onActivationKey, true)
    window.addEventListener('click', onClick, true)
    window.addEventListener('change', onFileChosen, true)
    window.addEventListener('cancel', onFileChosen, true)
    // After the render that shows the dialog: focus() skips hidden elements,
    // and a modal mounted open only has its element then.
    nextTick(() => {
      modal.container.value = getContainer()
      focusDialog()
    })
  }

  const close = () => {
    window.removeEventListener('keydown', onKeyDown)
    window.removeEventListener('keydown', onActivationKey, true)
    window.removeEventListener('click', onClick, true)
    window.removeEventListener('change', onFileChosen, true)
    window.removeEventListener('cancel', onFileChosen, true)
    fullScreenElement = null
    const index = openModals.indexOf(modal)
    if (index > -1) {
      openModals.splice(index, 1)
      if (previouslyFocused?.focus) previouslyFocused.focus()
    }
    previouslyFocused = null
  }

  watch(active, isActive => (isActive ? open() : close()), { immediate: true })

  // An open modal unmounted by a v-if gives the focus back too.
  onBeforeUnmount(close)
}

export const isModalOpenIn = element =>
  Boolean(element) &&
  openModals.some(modal => element.contains(modal.container.value))

// The element holding an open modal that matches the selector, null if none.
export const getOpenModalAncestor = selector =>
  openModals
    .map(modal => modal.container.value?.closest(selector))
    .find(Boolean) ?? null

// The keys belong to the top modal, unless it holds the element.
export const isBehindModal = element => {
  const top = openModals[openModals.length - 1]
  return Boolean(top) && !top.container.value?.contains(element)
}
