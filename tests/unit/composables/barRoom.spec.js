import { effectScope, nextTick, ref, shallowRef } from 'vue'

import { useBarRoom } from '@/composables/players/barRoom'

// jsdom lays nothing out: a bar whose content is `content` px wide, of which
// `narrowHidden` px hide while the bar lacks room, and whose filler takes the
// room left. A panel can stick out of it by `stickingOut` px.
const makeBar = ({ width, content, narrowHidden, stickingOut = 0 }) => {
  const bar = document.createElement('div')
  const filler = document.createElement('span')
  bar.appendChild(filler)
  const size = { width, content, narrowHidden }
  const shown = () =>
    bar.classList.contains('lacks-room')
      ? size.content - size.narrowHidden
      : size.content
  Object.defineProperty(bar, 'clientWidth', { get: () => size.width })
  Object.defineProperty(bar, 'scrollWidth', {
    get: () => Math.max(size.width, shown()) + stickingOut
  })
  Object.defineProperty(filler, 'offsetWidth', {
    get: () => Math.max(0, size.width - shown())
  })
  return { bar, filler, size }
}

let observers = []
let frames = []

const runFrames = () => {
  const pending = frames
  frames = []
  pending.forEach(callback => callback())
}

// What a resize of an observed element sends.
const notify = () => observers.forEach(({ callback }) => callback([]))

const useRoom = (bar, filler, sources) => {
  const refs = { bar: shallowRef(bar), filler: shallowRef(filler) }
  const scope = effectScope()
  scope.run(() => useBarRoom(refs.bar, refs.filler, sources))
  return { scope, ...refs }
}

describe('composables/players/barRoom', () => {
  beforeEach(() => {
    observers = []
    frames = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback) {
          this.callback = callback
          this.targets = new Set()
          observers.push(this)
        }

        observe(target) {
          this.targets.add(target)
        }

        disconnect() {
          this.targets.clear()
        }
      }
    )
    vi.stubGlobal('requestAnimationFrame', callback => frames.push(callback))
    vi.stubGlobal('cancelAnimationFrame', id => {
      frames[id - 1] = () => {}
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  // Full screen with the comparison open: 1548 px of content, 175 of them
  // for the time and the duration.
  it('marks the bar as lacking room while its content overflows', () => {
    const { bar, filler } = makeBar({
      width: 1440,
      content: 1548,
      narrowHidden: 175
    })
    useRoom(bar, filler)

    notify()
    runFrames()

    expect(bar.classList.contains('lacks-room')).toBe(true)
  })

  it('leaves a bar with room alone', () => {
    const { bar, filler } = makeBar({
      width: 1440,
      content: 1223,
      narrowHidden: 175
    })
    useRoom(bar, filler)

    notify()
    runFrames()

    expect(bar.classList.contains('lacks-room')).toBe(false)
  })

  // The download panel of the playlist player sticks out of its bar when no
  // full screen button follows it.
  it('leaves a bar with room alone when a panel sticks out of it', () => {
    const { bar, filler } = makeBar({
      width: 1440,
      content: 1300,
      narrowHidden: 175,
      stickingOut: 33
    })
    useRoom(bar, filler)

    notify()
    runFrames()

    expect(bar.classList.contains('lacks-room')).toBe(false)
  })

  it('unmarks it once the bar has room for the whole content', () => {
    const { bar, filler, size } = makeBar({
      width: 1440,
      content: 1548,
      narrowHidden: 175
    })
    useRoom(bar, filler)
    notify()
    runFrames()

    size.width = 1600
    notify()
    runFrames()

    expect(bar.classList.contains('lacks-room')).toBe(false)
  })

  // Measured without the hidden parts, the bar would have room, show them,
  // overflow again, and so on at every resize.
  it('keeps the mark while only the content without the hidden parts fits', () => {
    const { bar, filler, size } = makeBar({
      width: 1440,
      content: 1548,
      narrowHidden: 175
    })
    useRoom(bar, filler)
    notify()
    runFrames()

    size.width = 1400
    notify()
    runFrames()

    expect(bar.classList.contains('lacks-room')).toBe(true)
  })

  // Leaving full screen removes the duration, already hidden: neither the
  // bar nor its filler resizes.
  it('checks the bar again when one of its sources changes', async () => {
    const { bar, filler, size } = makeBar({
      width: 1440,
      content: 1500,
      narrowHidden: 175
    })
    const fullScreen = ref(true)
    useRoom(bar, filler, [fullScreen])
    notify()
    runFrames()
    expect(bar.classList.contains('lacks-room')).toBe(true)

    size.content = 1409
    size.narrowHidden = 84
    fullScreen.value = false
    await nextTick()
    runFrames()

    expect(bar.classList.contains('lacks-room')).toBe(false)
  })

  // A change of the bar inside the observer callback resizes what it
  // observes in the same frame, which browsers report as an error.
  it('changes the bar on the next frame, once per frame', () => {
    const { bar, filler } = makeBar({
      width: 1440,
      content: 1548,
      narrowHidden: 175
    })
    useRoom(bar, filler)

    notify()
    notify()

    expect(bar.classList.contains('lacks-room')).toBe(false)
    expect(frames).toHaveLength(1)
  })

  // The filler takes the room left: it resizes when the content changes,
  // the bar when the window does.
  it('observes the bar and its filler while they are shown', async () => {
    const { bar, filler } = makeBar({
      width: 1440,
      content: 1548,
      narrowHidden: 175
    })
    const room = useRoom(null, null)
    expect([...observers[0].targets]).toEqual([])

    room.bar.value = bar
    room.filler.value = filler
    await nextTick()
    expect([...observers[0].targets]).toEqual([bar, filler])

    room.bar.value = null
    room.filler.value = null
    await nextTick()
    expect([...observers[0].targets]).toEqual([])

    room.bar.value = bar
    room.filler.value = filler
    await nextTick()
    room.scope.stop()
    expect([...observers[0].targets]).toEqual([])
  })

  it('drops a pending frame when the bar goes away', () => {
    const { bar, filler } = makeBar({
      width: 1440,
      content: 1548,
      narrowHidden: 175
    })
    const room = useRoom(bar, filler)
    notify()

    room.scope.stop()
    runFrames()

    expect(bar.classList.contains('lacks-room')).toBe(false)
  })

  it('does nothing in a browser without ResizeObserver', () => {
    vi.stubGlobal('ResizeObserver', undefined)
    const { bar, filler } = makeBar({
      width: 1440,
      content: 1548,
      narrowHidden: 175
    })

    expect(() => useRoom(bar, filler)).not.toThrow()
  })
})
