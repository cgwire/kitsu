import { onScopeDispose, watch } from 'vue'

// Gives a bar the lacks-room class while its content overflows it, so that
// the parts marked narrow-hidden give their room to the others. The check
// shows them first: measured without them, the bar would have room, show
// them and overflow again. A change of the sources checks the bar again. An
// item that wraps or shrinks takes in the overflow without resizing the bar
// or its filler: keep the items of the bar on one line.
export const useBarRoom = (bar, filler, sources = []) => {
  if (typeof ResizeObserver === 'undefined') return

  let frame = null

  const update = () => {
    frame = null
    const element = bar.value
    if (element) {
      element.classList.remove('lacks-room')
      // A panel sticking out of the bar widens its scroll width too: only a
      // bar whose filler has no room left lacks room.
      const hasRoomLeft = filler.value?.offsetWidth > 0
      element.classList.toggle(
        'lacks-room',
        !hasRoomLeft && element.scrollWidth > element.clientWidth
      )
    }
  }

  // A change made in the callback would resize what the observer watches in
  // the same frame, which browsers report as an error.
  const scheduleUpdate = () => {
    if (!frame) frame = requestAnimationFrame(update)
  }

  const observer = new ResizeObserver(scheduleUpdate)

  // The filler takes the room left: it resizes when the content changes,
  // the bar when the window does.
  watch(
    [bar, filler],
    elements => {
      observer.disconnect()
      elements.filter(Boolean).forEach(element => observer.observe(element))
    },
    { flush: 'post', immediate: true }
  )

  // A change of parts already hidden resizes neither the bar nor the filler.
  watch(sources, scheduleUpdate, { flush: 'post' })

  onScopeDispose(() => {
    observer.disconnect()
    if (frame) cancelAnimationFrame(frame)
  })
}
