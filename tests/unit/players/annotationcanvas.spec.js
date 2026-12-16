import { flushPromises, mount } from '@vue/test-utils'
import { IText } from 'fabric'
import { nextTick } from 'vue'
import { createStore } from 'vuex'

import AnnotationCanvas from '@/components/players/annotations/AnnotationCanvas.vue'

import { pointer } from '../fixtures/fabric-canvas'

// A media element whose box the test sets.
const createMedia = (width, height) => {
  const media = document.createElement('div')
  media.box = { width, height }
  media.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    x: 0,
    y: 0,
    right: media.box.width,
    bottom: media.box.height,
    ...media.box
  })
  return media
}

const mountCanvas = (props = {}) =>
  mount(AnnotationCanvas, {
    props: { canvasId: 'annotation-canvas', ...props },
    global: {
      plugins: [createStore({ getters: { personMap: () => new Map() } })]
    },
    attachTo: document.body
  })

const point = (target, type, x, pointerType = 'touch') =>
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: 20,
      pointerId: pointerType === 'touch' ? 1 : 2,
      pointerType,
      isPrimary: true,
      pressure: 0.5
    })
  )

describe('AnnotationCanvas.vue', () => {
  let wrapper = null

  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}

        unobserve() {}

        disconnect() {}
      }
    )
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  afterEach(() => {
    wrapper?.unmount()
    wrapper = null
  })

  // The player hands the pencil a finger once no pinch can come.
  it('draws the stroke of a finger', () => {
    wrapper = mountCanvas()
    const canvas = wrapper.vm.canvas
    canvas.isDrawingMode = true

    point(canvas.upperCanvasEl, 'pointerdown', 10)
    point(canvas.upperCanvasEl, 'pointermove', 30)
    point(canvas.upperCanvasEl, 'pointermove', 60)
    point(canvas.upperCanvasEl, 'pointerup', 60)

    expect(canvas.getObjects().map(object => object.type)).toEqual([
      'PSStroke'
    ])
  })

  // A finger taps the toolbar while the pen draws: the tool it picks ends
  // the stroke, its release does not.
  it('keeps the stroke of a pen through the release of a finger', () => {
    wrapper = mountCanvas()
    const canvas = wrapper.vm.canvas
    canvas.isDrawingMode = true

    point(canvas.upperCanvasEl, 'pointerdown', 10, 'pen')
    point(canvas.upperCanvasEl, 'pointermove', 30, 'pen')
    point(document.body, 'pointerdown', 200)
    point(document.body, 'pointerup', 200)
    point(canvas.upperCanvasEl, 'pointermove', 60, 'pen')
    point(canvas.upperCanvasEl, 'pointerup', 60, 'pen')

    const [stroke] = canvas.getObjects()
    expect(stroke.strokePoints.at(-1).x).toBe(60)
  })

  // The mouse presses the canvas while the pen draws, and lifts before it.
  it('keeps the stroke of a pen through the press of a mouse', () => {
    wrapper = mountCanvas()
    const canvas = wrapper.vm.canvas
    canvas.isDrawingMode = true
    const mouse = (type, x) =>
      canvas.upperCanvasEl.dispatchEvent(pointer(type, x, 20))

    point(canvas.upperCanvasEl, 'pointerdown', 10, 'pen')
    point(canvas.upperCanvasEl, 'pointermove', 30, 'pen')
    mouse('pointerdown', 200)
    mouse('pointermove', 220)
    mouse('pointerup', 220)
    point(canvas.upperCanvasEl, 'pointermove', 60, 'pen')
    point(canvas.upperCanvasEl, 'pointerup', 60, 'pen')

    expect(canvas.getObjects()).toHaveLength(1)
    const xs = canvas.getObjects()[0].strokePoints.map(({ x }) => x)
    expect(xs.at(-1)).toBe(60)
    expect(Math.max(...xs)).toBe(60)
  })

  // The system takes the pen away in the middle of a stroke, with no release.
  it('keeps the stroke of a cancelled pen and lets the mouse draw', () => {
    wrapper = mountCanvas()
    const canvas = wrapper.vm.canvas
    canvas.isDrawingMode = true
    const mouse = (type, x) =>
      canvas.upperCanvasEl.dispatchEvent(pointer(type, x, 20))

    point(canvas.upperCanvasEl, 'pointerdown', 10, 'pen')
    point(canvas.upperCanvasEl, 'pointermove', 30, 'pen')
    point(document.body, 'pointercancel', 0, 'pen')
    mouse('pointerdown', 100)
    mouse('pointermove', 150)
    mouse('pointerup', 150)

    const ends = canvas
      .getObjects()
      .map(({ strokePoints }) => Math.max(...strokePoints.map(({ x }) => x)))
    expect(ends).toEqual([30, 150])
  })

  it('stops listening to the cancels once unmounted', () => {
    wrapper = mountCanvas()
    const canvas = wrapper.vm.canvas
    canvas.isDrawingMode = true
    const onRelease = vi.fn()
    canvas.on('mouse:up', onRelease)

    point(canvas.upperCanvasEl, 'pointerdown', 10, 'pen')
    point(canvas.upperCanvasEl, 'pointermove', 30, 'pen')
    wrapper.unmount()
    wrapper = null
    point(document.body, 'pointercancel', 0, 'pen')

    expect(onRelease).not.toHaveBeenCalled()
  })

  it('leaves the cancel of another pointer to the stroke under way', () => {
    wrapper = mountCanvas()
    const canvas = wrapper.vm.canvas
    canvas.isDrawingMode = true

    point(canvas.upperCanvasEl, 'pointerdown', 10, 'pen')
    point(canvas.upperCanvasEl, 'pointermove', 30, 'pen')
    point(document.body, 'pointercancel', 0)
    point(canvas.upperCanvasEl, 'pointermove', 60, 'pen')
    point(canvas.upperCanvasEl, 'pointerup', 60, 'pen')

    expect(canvas.getObjects()).toHaveLength(1)
    const xs = canvas.getObjects()[0].strokePoints.map(({ x }) => x)
    expect(Math.max(...xs)).toBe(60)
  })

  // Each release sets the simulated pressure of the next stroke: the first
  // one came out thinner than the others.
  it('opens the first stroke of a mouse as thick as the next ones', () => {
    wrapper = mountCanvas()
    const canvas = wrapper.vm.canvas
    canvas.isDrawingMode = true

    canvas.upperCanvasEl.dispatchEvent(pointer('pointerdown', 10, 20))
    canvas.upperCanvasEl.dispatchEvent(pointer('pointermove', 60, 20))
    canvas.upperCanvasEl.dispatchEvent(pointer('pointerup', 60, 20))

    const [{ strokePoints }] = canvas.getObjects()
    expect(strokePoints[0].pressure).toBe(0.8)
  })

  // On a phone the keyboard resizes the player as it opens: a note ending
  // there closed the keyboard at once.
  it('keeps a note being typed through a resize', async () => {
    const media = createMedia(400, 300)
    wrapper = mountCanvas({ mediaElement: media })
    const canvas = wrapper.vm.canvas
    const overlay = wrapper.find('.annotation-canvas').element
    const note = new IText('Type...', { left: 100, top: 100 })
    canvas.add(note)
    canvas.setActiveObject(note)
    note.enterEditing()
    const resizes = wrapper.emitted('resized').length

    media.box = { width: 200, height: 150 }
    wrapper.vm.updateBounds()
    await nextTick()

    expect(note.isEditing).toBe(true)
    expect([canvas.width, canvas.height]).toEqual([400, 300])
    expect(wrapper.emitted('resized')).toHaveLength(resizes)
    expect(overlay.style.transform).toBe(
      'translate(0px) scale(1) scale(0.5)'
    )
  })

  // The note is saved with the coordinates of the box it was typed in.
  it('resizes the canvas once the typed note is saved', async () => {
    const media = createMedia(400, 300)
    wrapper = mountCanvas({ mediaElement: media })
    const canvas = wrapper.vm.canvas
    const overlay = wrapper.find('.annotation-canvas').element
    const note = new IText('Type...', { left: 100, top: 100 })
    canvas.add(note)
    canvas.setActiveObject(note)
    note.enterEditing()
    media.box = { width: 200, height: 150 }
    wrapper.vm.updateBounds()
    let savedBox = null
    canvas.on('object:modified', () => {
      savedBox = [canvas.width, canvas.height]
    })

    note.set('text', 'Fix the hand')
    note.exitEditing()
    await flushPromises()

    expect(savedBox).toEqual([400, 300])
    expect([canvas.width, canvas.height]).toEqual([200, 150])
    expect(wrapper.emitted('resized').at(-1)).toEqual([
      { width: 200, height: 150 }
    ])
    expect(overlay.style.transform).toBe('translate(0px) scale(1)')
  })
})
