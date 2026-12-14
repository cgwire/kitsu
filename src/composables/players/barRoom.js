import { onScopeDispose, watch } from 'vue'

// Gives a bar the lacks-room class while its content overflows it, so that
// the parts marked narrow-hidden give their room to the others, then the
// lacks-more-room one while it still does. The check shows them first:
// measured without them, the bar would have room, show them and overflow
// again. A style of these two classes must apply at once: measured during a
// transition, the bar would go back and forth. A change of the sources checks
// the bar again. An item that wraps or shrinks takes in the overflow: keep the
// items of the bar on one line.
export const useBarRoom = (bar, filler, sources = []) => {
  if (typeof ResizeObserver === 'undefined') return

  let frame = null

  // A panel sticking out of the bar widens its scroll width too: only a bar
  // whose filler has no room left lacks room.
  const isOverflowing = element =>
    !(filler.value?.offsetWidth > 0) &&
    element.scrollWidth > element.clientWidth

  const update = () => {
    frame = null
    const element = bar.value
    if (element) {
      element.classList.remove('lacks-room', 'lacks-more-room')
      if (isOverflowing(element)) {
        element.classList.add('lacks-room')
        element.classList.toggle('lacks-more-room', isOverflowing(element))
      }
    }
  }

  // A change made in the callback would resize what the observer watches in
  // the same frame, which browsers report as an error.
  const scheduleUpdate = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }

  const observer = new ResizeObserver(scheduleUpdate)

  // The filler takes the room left, so it resizes with the content. Once it
  // has none left, only the item that widens resizes: watch them all. The
  // filler is watched as one of them: keep it a direct child of the bar.
  const observeItems = () => {
    observer.disconnect()
    const element = bar.value
    if (element) {
      observer.observe(element)
      Array.from(element.children).forEach(item => observer.observe(item))
    }
  }

  const itemsObserver = new MutationObserver(observeItems)

  watch(
    bar,
    element => {
      itemsObserver.disconnect()
      if (element) itemsObserver.observe(element, { childList: true })
      observeItems()
    },
    { flush: 'post', immediate: true }
  )

  // A change of parts already hidden resizes nothing.
  watch(sources, scheduleUpdate, { flush: 'post' })

  onScopeDispose(() => {
    observer.disconnect()
    itemsObserver.disconnect()
    if (frame) cancelAnimationFrame(frame)
  })
}
