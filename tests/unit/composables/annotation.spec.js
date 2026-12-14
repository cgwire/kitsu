import { flushPromises, mount } from '@vue/test-utils'
import { ActiveSelection, Group, IText, Point, Rect, Text } from 'fabric'
import { PSPoint, PSStroke } from 'fabricjs-psbrush'
import { computed, defineComponent, nextTick, ref, unref } from 'vue'

import { useAnnotation } from '@/composables/players/annotation'
import { Eraser, EraserBrush } from '@/lib/players/eraserbrush'

import {
  createFabricCanvas,
  pointer,
  tapFinger
} from '../fixtures/fabric-canvas'

/**
 * Build a fake fabric.Canvas-like object good enough for the composable's
 * non-rendering branches (modifications bookkeeping, palette toggles,
 * pencil reset, …). The real canvas is created against a DOM element and
 * pulls in fabric.js / PSBrush which we don't exercise here.
 */
const createFakeCanvas = (overrides = {}) => {
  const objects = []
  const canvas = {
    width: 800,
    height: 600,
    _objects: objects,
    getObjects: () => objects,
    add: vi.fn(obj => objects.push(obj)),
    remove: vi.fn(obj => {
      const idx = objects.indexOf(obj)
      if (idx !== -1) objects.splice(idx, 1)
    }),
    clear: vi.fn(() => objects.splice(0, objects.length)),
    renderAll: vi.fn(),
    requestRenderAll: vi.fn(),
    getActiveObject: vi.fn(),
    setActiveObject: vi.fn(),
    discardActiveObject: vi.fn(),
    setDimensions: vi.fn(),
    getPointer: vi.fn(() => ({ x: 0, y: 0 })),
    getWidth: () => 800,
    getHeight: () => 600,
    on: vi.fn(),
    off: vi.fn(),
    isDrawingMode: false,
    skipTargetFind: true,
    freeDrawingBrush: {
      color: '#ff3860',
      width: 4,
      pressureManager: { fallback: 0.5 }
    },
    // contextContainer makes isFabricReady() truthy so clearCanvas() will
    // actually call canvas.clear() — only useful for the clearCanvas-flavoured
    // tests, but harmless to expose by default.
    contextContainer: {},
    ...overrides
  }
  return canvas
}

describe('PSStroke dimensions', () => {
  it('includes stroke width in transformed and cache bounds', () => {
    const stroke = new PSStroke(
      [new PSPoint(0, 0, 1), new PSPoint(100, 0, 1)],
      { stroke: '#000', strokeWidth: 20, strokeLineCap: 'round' }
    )

    expect(stroke._getTransformedDimensions()).toEqual(new Point(120, 20))
    expect(stroke._getCacheCanvasDimensions()).toMatchObject({
      width: 122,
      height: 22,
      x: 120,
      y: 20
    })
  })
})

describe('IText drag', () => {
  // A canvas reload during such a drag made fabric throw at its end.
  it('starts no drag from the selected words of a text being typed', () => {
    const { canvas, destroy } = createFabricCanvas()
    const text = new IText('Type...', { left: 100, top: 100 })
    canvas.add(text)
    canvas.setActiveObject(text)
    text.enterEditing()
    text.selectAll()
    const onDragStart = vi.fn()
    canvas.on('dragstart', onDragStart)
    const { x, y } = text.getCenterPoint()

    canvas.upperCanvasEl.dispatchEvent(pointer('pointerdown', x, y))
    const move = pointer('pointermove', x + 20, y)
    canvas.upperCanvasEl.dispatchEvent(move)
    const drag = new MouseEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      clientX: x + 20,
      clientY: y
    })
    Object.defineProperty(drag, 'dataTransfer', {
      value: { setData: vi.fn(), setDragImage: vi.fn() }
    })
    canvas.upperCanvasEl.dispatchEvent(drag)

    expect(move.defaultPrevented).toBe(true)
    expect(drag.defaultPrevented).toBe(true)
    expect(onDragStart).not.toHaveBeenCalled()
    text.exitEditing()
    destroy()
  })
})

const createSerializableObject = (props = {}) => {
  const obj = {
    id: props.id ?? 'obj-1',
    left: 10,
    top: 20,
    stroke: '#ff0000',
    strokeWidth: 2,
    width: 50,
    height: 30,
    scaleX: 1,
    scaleY: 1,
    angle: 0,
    canvasWidth: 800,
    canvasHeight: 600,
    set: vi.fn((key, value) => {
      obj[key] = value
    }),
    toJSON: vi.fn(() => ({
      id: obj.id,
      type: 'path',
      stroke: obj.stroke,
      strokeWidth: obj.strokeWidth
    })),
    ...props
  }
  obj.serialize = function () {
    const result = obj.toJSON()
    result.id = obj.id
    result.canvasWidth = obj.canvasWidth
    result.canvasHeight = obj.canvasHeight
    return result
  }
  return obj
}

// Serialized form of a stroke authored on the default 800x600 canvas, so a
// reload onto a 1600x1200 one doubles its coordinates.
const STROKE_ON_800 = {
  id: 'stroke-1',
  type: 'path',
  path: 'M 0 0 L 10 10',
  left: 100,
  top: 50,
  width: 10,
  height: 10,
  scaleX: 1,
  scaleY: 1,
  angle: 0,
  stroke: '#ff0000',
  strokeWidth: 2,
  canvasWidth: 800,
  canvasHeight: 600
}

/**
 * Mount the composable inside a tiny host component so watchers and the
 * canvas mirroring run. Returns the wrapper, the captured composable API
 * and a couple of writable refs for tweaking the inputs from tests.
 */
const mountAnnotation = (options = {}) => {
  const {
    canvas = createFakeCanvas(),
    annotations = ref([]),
    isReadOnly = computed(() => false),
    userId = computed(() => 'user-1'),
    // A ref so a test can move the playhead between two calls; a plain
    // number still works for the tests that never seek.
    currentTime = ref(1.0),
    currentFrame = 24,
    isLaserModeOn = ref(false),
    isEraserModeOn = ref(false),
    storeOverrides = {},
    emitSpy = vi.fn(),
    saveAnnotationsCb = vi.fn(),
    onCanvasMouseMovedCb = vi.fn(),
    onCanvasReleasedCb = vi.fn(),
    postAnnotationAddition = vi.fn(),
    postAnnotationDeletion = vi.fn(),
    postAnnotationUpdate = vi.fn(),
    skipCanvas = false
  } = options

  // Defer wiring the canvas until after useAnnotation has finished
  // initialising. The composable's immediate watcher on
  // mainCanvasComponent calls configureCanvas synchronously, and
  // configureCanvas is a `const` declared further down in the same
  // composable — populating the ref before useAnnotation returns would
  // hit a TDZ ReferenceError. Real components don't see this because
  // the template ref starts null and only resolves after onMounted.
  const mainCanvasComponent = ref(null)
  const comparisonCanvasComponent = ref(null)
  const canvasWrapper = ref(null)
  const store = {
    commit: vi.fn(),
    ...storeOverrides
  }

  let api
  const TestComponent = defineComponent({
    setup() {
      api = useAnnotation({
        mainCanvasComponent,
        comparisonCanvasComponent,
        canvasWrapper,
        annotations,
        isReadOnly,
        userId,
        store,
        emit: emitSpy,
        getCurrentTime: () => unref(currentTime),
        getCurrentFrame: () => currentFrame,
        saveAnnotationsCb,
        onCanvasMouseMovedCb,
        onCanvasReleasedCb,
        isLaserModeOn,
        isEraserModeOn,
        postAnnotationAddition,
        postAnnotationDeletion,
        postAnnotationUpdate
      })
      return () => null
    }
  })
  const wrapper = mount(TestComponent)
  if (!skipCanvas) {
    mainCanvasComponent.value = { canvas }
  }

  return {
    wrapper,
    api,
    canvas,
    annotations,
    emitSpy,
    saveAnnotationsCb,
    postAnnotationAddition,
    postAnnotationDeletion,
    postAnnotationUpdate,
    store,
    mainCanvasComponent,
    isLaserModeOn,
    isEraserModeOn
  }
}

describe('composables/annotation', () => {
  describe('findAnnotation', () => {
    it('finds annotation at the matching time', () => {
      const { api, wrapper } = mountAnnotation()
      const list = [
        { time: 1.0, drawing: {} },
        { time: 2.0, drawing: {} }
      ]
      expect(api.findAnnotation(list, 1.0)).toBe(list[0])
      expect(api.findAnnotation(list, 2.0)).toBe(list[1])
      wrapper.unmount()
    })

    it('finds annotation within tolerance', () => {
      const { api, wrapper } = mountAnnotation()
      const list = [{ time: 1.0, drawing: {} }]
      expect(api.findAnnotation(list, 1.00005)).toBe(list[0])
      expect(api.findAnnotation(list, 0.99995)).toBe(list[0])
      wrapper.unmount()
    })

    it('returns undefined when no match', () => {
      const { api, wrapper } = mountAnnotation()
      const list = [{ time: 1.0, drawing: {} }]
      expect(api.findAnnotation(list, 5.0)).toBeUndefined()
      wrapper.unmount()
    })
  })

  describe('getObjectById', () => {
    it('finds an object by id', () => {
      const { api, canvas, wrapper } = mountAnnotation()
      const obj = { id: 'abc-123' }
      canvas._objects.push(obj)
      expect(api.getObjectById('abc-123')).toBe(obj)
      wrapper.unmount()
    })

    it('returns undefined for an unknown id', () => {
      const { api, wrapper } = mountAnnotation()
      expect(api.getObjectById('unknown')).toBeUndefined()
      wrapper.unmount()
    })

    it('returns null when there is no canvas', () => {
      const { api, wrapper } = mountAnnotation({ skipCanvas: true })
      expect(api.getObjectById('anything')).toBeNull()
      wrapper.unmount()
    })
  })

  describe('addSerialization', () => {
    it('stamps and persists createdBy and createdAt', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = createSerializableObject({ id: 'meta-1' })
      api.setObjectData(obj)
      expect(obj.createdBy).toBe('user-1')
      expect(obj.createdAt).toBeTruthy()
      const result = obj.serialize()
      expect(result.createdBy).toBe('user-1')
      expect(result.createdAt).toBe(obj.createdAt)
      wrapper.unmount()
    })

    it('revives createdBy and createdAt onto reloaded objects', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      await api.addObjectToCanvas(null, {
        id: 'r1',
        type: 'path',
        path: 'M 0 0 L 5 5',
        createdBy: 'author-9',
        createdAt: '2026-07-14T10:00:00.000Z',
        canvasWidth: 800,
        canvasHeight: 600,
        left: 0,
        top: 0,
        scaleX: 1,
        scaleY: 1
      })
      const revived = canvas._objects.find(o => o.id === 'r1')
      expect(revived.createdBy).toBe('author-9')
      expect(revived.createdAt).toBe('2026-07-14T10:00:00.000Z')
      expect(revived.serialize().createdAt).toBe('2026-07-14T10:00:00.000Z')
      wrapper.unmount()
    })
  })

  describe('clearModifications', () => {
    it('clears additions, updates and deletions', () => {
      const { api, wrapper } = mountAnnotation()
      api.additions.value = [{ time: 1.0 }]
      api.updates.value = [{ time: 2.0 }]
      api.deletions.value = [{ time: 3.0 }]
      api.clearModifications()
      expect(api.additions.value).toEqual([])
      expect(api.updates.value).toEqual([])
      expect(api.deletions.value).toEqual([])
      wrapper.unmount()
    })
  })

  describe('addToAdditions', () => {
    it('creates a new addition entry', () => {
      const { api, postAnnotationAddition, wrapper } = mountAnnotation()
      const obj = createSerializableObject()
      api.addToAdditions(obj)
      expect(api.additions.value).toHaveLength(1)
      expect(api.additions.value[0].time).toBe(1.0)
      expect(api.additions.value[0].frame).toBe(24)
      expect(api.additions.value[0].drawing.objects).toHaveLength(1)
      expect(postAnnotationAddition).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('appends to an existing addition at the same time', () => {
      const { api, wrapper } = mountAnnotation()
      const obj1 = createSerializableObject({ id: 'obj-1' })
      const obj2 = createSerializableObject({ id: 'obj-2' })
      api.addToAdditions(obj1)
      api.addToAdditions(obj2)
      expect(api.additions.value).toHaveLength(1)
      expect(api.additions.value[0].drawing.objects).toHaveLength(2)
      wrapper.unmount()
    })
  })

  describe('removeFromAdditions', () => {
    it('removes an object from additions by id', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = createSerializableObject({ id: 'obj-1' })
      api.addToAdditions(obj)
      expect(api.additions.value[0].drawing.objects).toHaveLength(1)
      api.removeFromAdditions(obj)
      expect(api.additions.value[0].drawing.objects).toHaveLength(0)
      wrapper.unmount()
    })

    it('does nothing if there are no additions at the current time', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = createSerializableObject()
      api.removeFromAdditions(obj)
      expect(api.additions.value).toHaveLength(0)
      wrapper.unmount()
    })
  })

  describe('addToDeletions', () => {
    it('creates a new deletion entry', () => {
      const { api, postAnnotationDeletion, wrapper } = mountAnnotation()
      const obj = createSerializableObject()
      api.addToDeletions(obj)
      expect(api.deletions.value).toHaveLength(1)
      expect(api.deletions.value[0].time).toBe(1.0)
      expect(api.deletions.value[0].objects).toEqual(['obj-1'])
      expect(postAnnotationDeletion).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('appends to an existing deletion at the same time', () => {
      const { api, wrapper } = mountAnnotation()
      const obj1 = createSerializableObject({ id: 'obj-1' })
      const obj2 = createSerializableObject({ id: 'obj-2' })
      api.addToDeletions(obj1)
      api.addToDeletions(obj2)
      expect(api.deletions.value).toHaveLength(1)
      expect(api.deletions.value[0].objects).toEqual(['obj-1', 'obj-2'])
      wrapper.unmount()
    })

    it('adds a serialize method to objects without one', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = { id: 'obj-1', toJSON: () => ({ id: 'obj-1' }) }
      api.addToDeletions(obj)
      expect(typeof obj.serialize).toBe('function')
      wrapper.unmount()
    })
  })

  describe('removeFromDeletions', () => {
    it('removes an object id from deletions', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = createSerializableObject({ id: 'obj-1' })
      api.addToDeletions(obj)
      expect(api.deletions.value[0].objects).toHaveLength(1)
      api.removeFromDeletions(obj)
      expect(api.deletions.value[0].objects).toHaveLength(0)
      wrapper.unmount()
    })
  })

  describe('addToUpdates', () => {
    it('creates an update entry', () => {
      const { api, postAnnotationUpdate, wrapper } = mountAnnotation()
      const obj = createSerializableObject()
      api.addToUpdates(obj)
      expect(api.updates.value).toHaveLength(1)
      expect(api.updates.value[0].time).toBe(1.0)
      expect(api.updates.value[0].drawing.objects).toHaveLength(1)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('replaces the existing update for the same object id', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = createSerializableObject({ id: 'obj-1' })
      api.addToUpdates(obj)
      api.addToUpdates(obj)
      expect(api.updates.value).toHaveLength(1)
      expect(api.updates.value[0].drawing.objects).toHaveLength(1)
      wrapper.unmount()
    })
  })

  describe('clearCanvas', () => {
    // fabric's Canvas.clear() discards the active object before removing
    // anything: an IText still in editing exits editing there and fires
    // object:modified while attached. When the clear follows a resize
    // (setDimensions ran just before), that serialization pairs old-box
    // coordinates with the new dimensions and corrupts the stored note.
    it('mutes the object:modified fabric fires while clearing', () => {
      const canvas = createFakeCanvas()
      const { api, postAnnotationUpdate, saveAnnotationsCb, wrapper } =
        mountAnnotation({ canvas })
      canvas.clear = vi.fn(() => {
        api.onObjectModified({ target: createSerializableObject() })
        canvas._objects.splice(0, canvas._objects.length)
      })
      api.clearCanvas()
      expect(canvas.clear).toHaveBeenCalled()
      expect(api.updates.value).toHaveLength(0)
      expect(postAnnotationUpdate).not.toHaveBeenCalled()
      expect(saveAnnotationsCb).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('keeps posting updates for a user-driven object:modified', () => {
      const { api, postAnnotationUpdate, saveAnnotationsCb, wrapper } =
        mountAnnotation()
      api.onObjectModified({ target: createSerializableObject() })
      expect(api.updates.value).toHaveLength(1)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(1)
      expect(saveAnnotationsCb).toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  describe('onErasingEnd', () => {
    it('routes erased objects to updates, not additions', () => {
      const { api, postAnnotationUpdate, saveAnnotationsCb, wrapper } =
        mountAnnotation()
      const objA = createSerializableObject({ id: 'a' })
      const objB = createSerializableObject({ id: 'b' })
      api.onErasingEnd({ targets: [objA, objB], path: {} })
      expect(api.updates.value).toHaveLength(1)
      expect(api.updates.value[0].drawing.objects).toHaveLength(2)
      expect(api.additions.value).toHaveLength(0)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(2)
      expect(saveAnnotationsCb).toHaveBeenCalled()
      wrapper.unmount()
    })

    it('deletes an object with no visible pixels left', () => {
      const canvas = createFakeCanvas()
      const { api, postAnnotationDeletion, postAnnotationUpdate, wrapper } =
        mountAnnotation({ canvas })
      const obj = createSerializableObject({
        id: 'erased',
        toCanvasElement: () => ({
          width: 2,
          height: 2,
          getContext: () => ({
            getImageData: () => ({ data: new Uint8ClampedArray(16) })
          })
        })
      })
      canvas._objects.push(obj)

      api.onErasingEnd({ targets: [obj], path: {} })

      expect(canvas.remove).toHaveBeenCalledWith(obj)
      expect(api.deletions.value[0].objects).toEqual(['erased'])
      expect(api.updates.value).toHaveLength(0)
      expect(postAnnotationDeletion).toHaveBeenCalledTimes(1)
      expect(postAnnotationUpdate).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('keeps an object when at least one visible pixel remains', () => {
      const canvas = createFakeCanvas()
      const { api, postAnnotationUpdate, wrapper } = mountAnnotation({ canvas })
      const pixels = new Uint8ClampedArray(16)
      pixels[7] = 255
      const obj = createSerializableObject({
        id: 'partial',
        toCanvasElement: () => ({
          width: 2,
          height: 2,
          getContext: () => ({ getImageData: () => ({ data: pixels }) })
        })
      })
      canvas._objects.push(obj)

      api.onErasingEnd({ targets: [obj], path: {} })

      expect(canvas.remove).not.toHaveBeenCalled()
      expect(api.deletions.value).toHaveLength(0)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('deletes an object with only antialias alpha remaining', () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const pixels = new Uint8ClampedArray(16)
      pixels[7] = 16
      const obj = createSerializableObject({
        id: 'antialias-residue',
        toCanvasElement: () => ({
          width: 2,
          height: 2,
          getContext: () => ({ getImageData: () => ({ data: pixels }) })
        })
      })
      canvas._objects.push(obj)

      api.onErasingEnd({ targets: [obj], path: {} })

      expect(canvas.remove).toHaveBeenCalledWith(obj)
      expect(api.deletions.value[0].objects).toEqual(['antialias-residue'])
      wrapper.unmount()
    })

    it('splits a mixed gesture into deletions and updates', () => {
      const canvas = createFakeCanvas()
      const { api, postAnnotationDeletion, postAnnotationUpdate, wrapper } =
        mountAnnotation({ canvas })
      const erased = createSerializableObject({
        id: 'erased',
        toCanvasElement: () => ({
          width: 1,
          height: 1,
          getContext: () => ({
            getImageData: () => ({ data: new Uint8ClampedArray(4) })
          })
        })
      })
      const pixels = new Uint8ClampedArray(4)
      pixels[3] = 255
      const visible = createSerializableObject({
        id: 'visible',
        toCanvasElement: () => ({
          width: 1,
          height: 1,
          getContext: () => ({ getImageData: () => ({ data: pixels }) })
        })
      })
      canvas._objects.push(erased, visible)

      api.onErasingEnd({ targets: [erased], subTargets: [visible], path: {} })

      expect(canvas._objects).toEqual([visible])
      expect(api.deletions.value[0].objects).toEqual(['erased'])
      expect(api.updates.value[0].drawing.objects[0].id).toBe('visible')
      expect(postAnnotationDeletion).toHaveBeenCalledTimes(1)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('processes the same target only once', () => {
      const { api, postAnnotationUpdate, wrapper } = mountAnnotation()
      const obj = createSerializableObject({ id: 'duplicate' })

      api.onErasingEnd({ targets: [obj], subTargets: [obj], path: {} })

      expect(api.updates.value[0].drawing.objects).toHaveLength(1)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('retains an object when visibility rendering fails', () => {
      const canvas = createFakeCanvas()
      const { api, postAnnotationUpdate, wrapper } = mountAnnotation({ canvas })
      const obj = createSerializableObject({
        id: 'render-error',
        toCanvasElement: () => {
          throw new Error('render failed')
        }
      })
      canvas._objects.push(obj)

      api.onErasingEnd({ targets: [obj], path: {} })

      expect(canvas._objects).toContain(obj)
      expect(api.deletions.value).toHaveLength(0)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('removes the annotation frame after its last object is fully erased', () => {
      const serialized = { id: 'last-object', type: 'path' }
      const annotations = ref([
        { time: 1, frame: 24, drawing: { objects: [serialized] } }
      ])
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ annotations, canvas })
      const obj = createSerializableObject({
        id: 'last-object',
        toCanvasElement: () => ({
          width: 1,
          height: 1,
          getContext: () => ({
            getImageData: () => ({ data: new Uint8ClampedArray(4) })
          })
        })
      })
      canvas._objects.push(obj)

      api.onErasingEnd({ targets: [obj], path: {} })
      api.getNewAnnotations(1, 24, annotations.value[0])

      expect(annotations.value).toHaveLength(0)
      wrapper.unmount()
    })

    it('ignores an erasing:end that touched no object', () => {
      const { api, saveAnnotationsCb, wrapper } = mountAnnotation()
      api.onErasingEnd({ targets: [], subTargets: [] })
      expect(api.updates.value).toHaveLength(0)
      expect(saveAnnotationsCb).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  describe('isWriting', () => {
    it('returns true when last annotation time is after the given date', () => {
      const { api, wrapper } = mountAnnotation()
      api.lastAnnotationTime.value = '2030-01-01T12:00:00'
      expect(api.isWriting('2025-01-01T00:00:00')).toBe(true)
      wrapper.unmount()
    })

    it('returns false when last annotation time is before the given date', () => {
      const { api, wrapper } = mountAnnotation()
      api.lastAnnotationTime.value = '2020-01-01T12:00:00'
      expect(api.isWriting('2025-01-01T00:00:00')).toBe(false)
      wrapper.unmount()
    })

    it('returns false when no annotation time is set', () => {
      const { api, wrapper } = mountAnnotation()
      expect(api.isWriting('2025-01-01T00:00:00')).toBe(false)
      wrapper.unmount()
    })
  })

  describe('isEmptyCanvas', () => {
    it('returns true when the canvas has no objects', () => {
      const { api, wrapper } = mountAnnotation()
      expect(api.isEmptyCanvas()).toBe(true)
      wrapper.unmount()
    })

    it('returns false when the canvas has objects', () => {
      const { api, canvas, wrapper } = mountAnnotation()
      canvas._objects.push({ id: 'obj-1' })
      expect(api.isEmptyCanvas()).toBe(false)
      wrapper.unmount()
    })

    it('returns true when there is no canvas', () => {
      const { api, wrapper } = mountAnnotation({ skipCanvas: true })
      expect(api.isEmptyCanvas()).toBe(true)
      wrapper.unmount()
    })
  })

  describe('color and pencil changes', () => {
    it('onChangePencilColor updates the color', () => {
      const { api, canvas, wrapper } = mountAnnotation()
      api.onChangePencilColor('#00ff00')
      expect(api.pencilColor.value).toBe('#00ff00')
      expect(canvas.freeDrawingBrush.color).toBe('#00ff00')
      wrapper.unmount()
    })

    it('onChangePencilWidth updates the width', () => {
      const { api, canvas, wrapper } = mountAnnotation()
      api.onChangePencilWidth('small')
      expect(api.pencilWidth.value).toBe('small')
      expect(canvas.freeDrawingBrush.width).toBe(4)
      wrapper.unmount()
    })

    it('onChangeTextColor updates the text color', () => {
      const { api, wrapper } = mountAnnotation()
      api.onChangeTextColor('#0000ff')
      expect(api.textColor.value).toBe('#0000ff')
      wrapper.unmount()
    })
  })

  describe('_resetPencil', () => {
    it('converts pencil width names to pixel values', () => {
      const { api, canvas, wrapper } = mountAnnotation()
      api.pencilWidth.value = 'big'
      api._resetPencil()
      expect(canvas.freeDrawingBrush.width).toBe(20)
      api.pencilWidth.value = 'medium'
      api._resetPencil()
      expect(canvas.freeDrawingBrush.width).toBe(10)
      api.pencilWidth.value = 'small'
      api._resetPencil()
      expect(canvas.freeDrawingBrush.width).toBe(4)
      wrapper.unmount()
    })

    it('does nothing when there is no canvas', () => {
      const { api, wrapper } = mountAnnotation({ skipCanvas: true })
      expect(() => api._resetPencil()).not.toThrow()
      wrapper.unmount()
    })
  })

  describe('onEraseClicked', () => {
    it('installs an EraserBrush, enables drawing, exits shape mode', () => {
      const isEraserModeOn = ref(false)
      const { api, canvas, wrapper } = mountAnnotation({ isEraserModeOn })
      api.isShapeMode.value = true
      api.onEraseClicked()
      expect(isEraserModeOn.value).toBe(true)
      expect(canvas.isDrawingMode).toBe(true)
      expect(api.isShapeMode.value).toBe(false)
      expect(canvas.freeDrawingBrush).toBeInstanceOf(EraserBrush)
      wrapper.unmount()
    })

    it('toggles the eraser off on a second click', () => {
      const isEraserModeOn = ref(false)
      const { api, canvas, wrapper } = mountAnnotation({ isEraserModeOn })
      api.onEraseClicked()
      api.onEraseClicked()
      expect(isEraserModeOn.value).toBe(false)
      expect(canvas.isDrawingMode).toBe(false)
      wrapper.unmount()
    })

    it('leaving the pencil mode turns the eraser off', () => {
      const isEraserModeOn = ref(false)
      const { api, canvas, wrapper } = mountAnnotation({ isEraserModeOn })
      api.onEraseClicked()
      expect(isEraserModeOn.value).toBe(true)
      api.onAnnotateClicked()
      expect(isEraserModeOn.value).toBe(false)
      expect(canvas.isDrawingMode).toBe(true)
      wrapper.unmount()
    })

    it('keeps drawing mode on when the eraser owns it (stray leave-drawing)', () => {
      const isEraserModeOn = ref(false)
      const { api, canvas, wrapper } = mountAnnotation({ isEraserModeOn })
      api.onEraseClicked()
      expect(canvas.isDrawingMode).toBe(true)
      // Mirrors the isDrawing watcher firing async after pencil→eraser.
      api.setAnnotationDrawingMode(false)
      expect(canvas.isDrawingMode).toBe(true)
      wrapper.unmount()
    })
  })

  describe('a tool change during a stroke', () => {
    let canvas, destroy, api, saveAnnotationsCb, wrapper
    const onError = vi.fn()

    beforeEach(() => {
      ;({ canvas, destroy } = createFabricCanvas())
      ;({ api, saveAnnotationsCb, wrapper } = mountAnnotation({ canvas }))
      window.addEventListener('error', onError)
    })

    afterEach(() => {
      window.removeEventListener('error', onError)
      onError.mockClear()
      wrapper.unmount()
      destroy()
    })

    const send = (type, x, y) =>
      canvas.upperCanvasEl.dispatchEvent(pointer(type, x, y))
    const startStroke = () => {
      send('pointerdown', 50, 50)
      send('pointermove', 80, 80)
    }
    const drawPressures = () => {
      startStroke()
      send('pointermove', 110, 110)
      send('pointerup', 110, 110)
      return canvas
        .getObjects()
        .at(-1)
        .strokePoints.map(({ pressure }) => pressure)
    }
    const addedStrokes = () =>
      api.additions.value.flatMap(entry => entry.drawing.objects)
    const isStrokeShown = (width = canvas.width, height = canvas.height) =>
      canvas.contextTop
        .getImageData(0, 0, width, height)
        .data.some(Boolean)

    it('keeps the stroke drawn so far, and nothing past it', () => {
      api.setAnnotationDrawingMode(true)
      startStroke()

      api.pickTool(() => api.setAnnotationDrawingMode(false))
      send('pointermove', 200, 200)
      send('pointerup', 200, 200)

      expect(addedStrokes()).toHaveLength(1)
      expect(canvas.getObjects()).toHaveLength(1)
      expect(canvas.getObjects()[0].getBoundingRect().width).toBeLessThan(60)
      expect(saveAnnotationsCb).toHaveBeenCalledTimes(1)
    })

    it('keeps what the eraser went over', async () => {
      const shape = new Rect({ left: 60, top: 60, width: 80, height: 80 })
      canvas.add(shape)
      api.onEraseClicked()
      startStroke()

      api.pickTool(() => api.setAnnotationDrawingMode(true))
      send('pointermove', 200, 200)
      send('pointerup', 200, 200)
      await flushPromises()

      expect(shape.eraser.getObjects()).toHaveLength(1)
      expect(canvas.getObjects()).toEqual([shape])
      expect(onError).not.toHaveBeenCalled()
    })

    // fabric took the release of any primary pointer for the end of the
    // stroke, which nothing saved then.
    it('keeps the stroke through the tap of a finger', () => {
      api.setAnnotationDrawingMode(true)
      startStroke()

      tapFinger()
      send('pointermove', 200, 200)
      send('pointerup', 200, 200)

      expect(addedStrokes()).toHaveLength(1)
      expect(canvas.getObjects()[0].getBoundingRect().width).toBeGreaterThan(60)
    })

    it('saves the stroke of a cancelled pointer', () => {
      api.setAnnotationDrawingMode(true)
      startStroke()

      document.body.dispatchEvent(pointer('pointercancel', 0, 0))

      expect(addedStrokes()).toHaveLength(1)
      expect(saveAnnotationsCb).toHaveBeenCalledTimes(1)
    })

    it('lets a finger go once the stroke is dropped', () => {
      const onRelease = vi.fn()
      canvas.on('mouse:up', onRelease)
      api.setAnnotationDrawingMode(true)
      startStroke()
      api.setAnnotationDrawingMode(false)

      canvas.upperCanvasEl.dispatchEvent(pointer('pointerdown', 90, 90, 'touch'))
      canvas.upperCanvasEl.dispatchEvent(pointer('pointerup', 90, 90, 'touch'))

      expect(onRelease).toHaveBeenCalledTimes(1)
    })

    it('finishes nothing without a stroke', () => {
      api.setAnnotationDrawingMode(true)

      api.pickTool(() => {})

      expect(canvas.getObjects()).toEqual([])
      expect(saveAnnotationsCb).not.toHaveBeenCalled()
    })

    // Another preview or the loss of the right to annotate turns the tool
    // off: the stroke has no place on what shows by then.
    describe('that the user did not ask for', () => {
      it.each([
        [
          'pencil',
          {
            turnOn: () => api.setAnnotationDrawingMode(true),
            turnOff: () => api.setAnnotationDrawingMode(false)
          }
        ],
        [
          'eraser',
          {
            turnOn: () => api.onEraseClicked(),
            turnOff: () => api.onEraseClicked()
          }
        ]
      ])('drops the stroke of the %s', (_, { turnOn, turnOff }) => {
        turnOn()
        startStroke()
        expect(isStrokeShown()).toBe(true)

        turnOff()
        expect(isStrokeShown()).toBe(false)
        send('pointerup', 80, 80)
        turnOn()
        send('pointermove', 200, 200)

        expect(canvas._isCurrentlyDrawing).toBe(false)
        expect(canvas.getObjects()).toEqual([])
        expect(saveAnnotationsCb).not.toHaveBeenCalled()
      })
    })

    // The simulated pressure of the dropped stroke carried over to the next.
    it('draws as thick after a dropped stroke', () => {
      api.setAnnotationDrawingMode(true)
      drawPressures()
      const pressures = drawPressures()

      startStroke()
      api.setAnnotationDrawingMode(false)
      send('pointerup', 80, 80)
      api.setAnnotationDrawingMode(true)

      expect(drawPressures()).toEqual(pressures)
    })

    // The next stroke opened with a line from the end of the dropped one.
    it('shows nothing of a dropped stroke during the next', () => {
      api.setAnnotationDrawingMode(true)
      startStroke()
      api.setAnnotationDrawingMode(false)
      send('pointerup', 80, 80)
      api.setAnnotationDrawingMode(true)

      send('pointerdown', 250, 250)
      send('pointermove', 280, 280)

      expect(isStrokeShown()).toBe(true)
      expect(isStrokeShown(200, 200)).toBe(false)
    })

    it.each([
      ['setAnnotationDrawingMode', () => api.setAnnotationDrawingMode(true)],
      ['onAnnotateClicked', () => api.onAnnotateClicked()]
    ])('draws as thick after the eraser, by %s', (_, pickPencil) => {
      api.onEraseClicked()
      pickPencil()

      const first = drawPressures()

      expect(first).toEqual(drawPressures())
    })

    // The release reached a brush that had not seen the press, and threw.
    it('survives a pencil picked while the eraser is down', () => {
      api.onEraseClicked()
      startStroke()

      api.setAnnotationDrawingMode(true)
      send('pointermove', 90, 90)
      send('pointerup', 90, 90)

      expect(onError).not.toHaveBeenCalled()
      expect(canvas.getObjects()).toEqual([])
    })
  })

  describe('applyGroupChanges', () => {
    it('returns the object unchanged when it is not in a group', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = { left: 10, top: 20, angle: 0, scaleX: 1, scaleY: 1 }
      const result = api.applyGroupChanges({}, obj)
      expect(result.left).toBe(10)
      expect(result.top).toBe(20)
      wrapper.unmount()
    })
  })

  describe('deleteSelection', () => {
    it('deletes the active object from the canvas', () => {
      const { api, canvas, saveAnnotationsCb, wrapper } = mountAnnotation()
      const obj = createSerializableObject({ id: 'to-delete' })
      canvas.getActiveObject.mockReturnValue(obj)
      api.deleteSelection()
      expect(canvas.remove).toHaveBeenCalledWith(obj)
      expect(saveAnnotationsCb).toHaveBeenCalled()
      wrapper.unmount()
    })

    // A Delete press with nothing selected used to run the trailing save
    // anyway, re-serializing the canvas and sending an empty batch.
    it('neither saves nor touches history when nothing is selected', () => {
      const { api, canvas, saveAnnotationsCb, wrapper } = mountAnnotation()
      const obj = createSerializableObject({ id: 'a' })
      api.addObject(obj)
      api.undoLastAction()
      saveAnnotationsCb.mockClear()
      canvas.remove.mockClear()

      api.deleteSelection()

      expect(saveAnnotationsCb).not.toHaveBeenCalled()
      expect(canvas.remove).not.toHaveBeenCalled()
      // The undone stack survived: redo still replays the stroke.
      api.redoLastAction()
      expect(canvas._objects).toEqual([obj])
      wrapper.unmount()
    })
  })

  describe('moving an object', () => {
    const drag = (canvas, from, to) => {
      canvas.upperCanvasEl.dispatchEvent(pointer('pointerdown', from.x, from.y))
      canvas.upperCanvasEl.dispatchEvent(pointer('pointermove', to.x, to.y))
      canvas.upperCanvasEl.dispatchEvent(pointer('pointerup', to.x, to.y))
    }

    // Dropped past the edge, an object could never be seen or grabbed again.
    it('stops a note at the edge of the canvas', () => {
      const { canvas, destroy } = createFabricCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const note = new IText('Fix the hand', { left: 100, top: 100 })
      canvas.add(note)
      const start = note.getCenterPoint()

      drag(canvas, start, { x: start.x + 1000, y: start.y - 1000 })

      const box = note.getBoundingRect()
      expect(box.left + box.width).toBeCloseTo(400)
      expect(box.top).toBeCloseTo(0)
      const [saved] = api.updates.value[0].drawing.objects
      expect(saved.left).toBeCloseTo(note.left)
      expect(saved.top).toBeCloseTo(note.top)
      wrapper.unmount()
      destroy()
    })

    it('keeps an object larger than the canvas over it', () => {
      const { canvas, destroy } = createFabricCanvas()
      const { wrapper } = mountAnnotation({ canvas })
      const shape = new Rect({ left: -50, top: -50, width: 500, height: 400 })
      canvas.add(shape)
      const start = shape.getCenterPoint()

      drag(canvas, start, { x: start.x + 1000, y: start.y })

      const box = shape.getBoundingRect()
      expect(box.left).toBeCloseTo(0)
      expect(box.top).toBeCloseTo(-50)
      wrapper.unmount()
      destroy()
    })

    // A stroke drawn past the edge jumped back inside on its first move.
    it('moves an object drawn past the edge no further out', () => {
      const { canvas, destroy } = createFabricCanvas()
      const { wrapper } = mountAnnotation({ canvas })
      const shape = new Rect({ left: 350, top: 100, width: 100, height: 50 })
      canvas.add(shape)

      drag(canvas, { x: 370, y: 125 }, { x: 360, y: 125 })
      expect(shape.getBoundingRect().left).toBeCloseTo(340)

      drag(canvas, { x: 360, y: 125 }, { x: 460, y: 125 })
      expect(shape.getBoundingRect().left).toBeCloseTo(340)
      wrapper.unmount()
      destroy()
    })

    it('stops a selection of several objects at the edge', () => {
      const { canvas, destroy } = createFabricCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const notes = [
        new IText('Hand', { left: 100, top: 100 }),
        new IText('Face', { left: 200, top: 150 })
      ]
      canvas.add(...notes)
      canvas.setActiveObject(new ActiveSelection(notes, { canvas }))
      const start = canvas.getActiveObject().getCenterPoint()

      drag(canvas, start, { x: start.x, y: start.y + 1000 })
      canvas.discardActiveObject()

      const box = notes[1].getBoundingRect()
      expect(box.top + box.height).toBeCloseTo(300)
      const saved = api.updates.value[0].drawing.objects
      notes.forEach(note => {
        expect(saved.find(o => o.id === note.id).top).toBeCloseTo(note.top)
      })
      wrapper.unmount()
      destroy()
    })
  })

  // A reload of the canvas, after a remote annotation update for instance,
  // clears the shape being dragged.
  it('records once a shape whose drag spans a canvas reload, and shows it', async () => {
    const { canvas, destroy } = createFabricCanvas()
    const { api, postAnnotationAddition, wrapper } = mountAnnotation({
      canvas
    })
    await nextTick()
    api.isShapeMode.value = true
    await nextTick()
    const target = canvas.upperCanvasEl

    target.dispatchEvent(pointer('pointerdown', 50, 50))
    target.dispatchEvent(pointer('pointermove', 70, 70))
    api.clearCanvas()
    target.dispatchEvent(pointer('pointermove', 90, 90))
    target.dispatchEvent(pointer('pointerup', 90, 90))

    const ids = api.additions.value.flatMap(entry =>
      entry.drawing.objects.map(({ id }) => id)
    )
    expect(ids).toHaveLength(1)
    expect(postAnnotationAddition).toHaveBeenCalledTimes(1)
    expect(canvas.getObjects().map(({ id }) => id)).toEqual(ids)
    wrapper.unmount()
    destroy()
  })

  describe('a shape being dragged', () => {
    let canvas, destroy, api, currentTime, postAnnotationAddition, wrapper

    beforeEach(async () => {
      ;({ canvas, destroy } = createFabricCanvas())
      currentTime = ref(4)
      ;({ api, postAnnotationAddition, wrapper } = mountAnnotation({
        canvas,
        currentTime
      }))
      await nextTick()
      api.isShapeMode.value = true
      await nextTick()
    })

    afterEach(() => {
      wrapper.unmount()
      destroy()
    })

    const send = (type, x, y) =>
      canvas.upperCanvasEl.dispatchEvent(pointer(type, x, y))
    const drag = (from, to) => {
      send('pointerdown', from, from)
      send('pointermove', to, to)
    }

    it('lands on the frame left during the drag', () => {
      drag(50, 70)
      api.leaveFrame()
      currentTime.value = 4.04
      send('pointermove', 120, 120)
      send('pointerup', 120, 120)

      expect(postAnnotationAddition).toHaveBeenCalledTimes(1)
      expect(api.additions.value.map(({ time }) => time)).toEqual([4])
      const [shape] = api.additions.value[0].drawing.objects
      expect(shape.width).toBeCloseTo(20)
      expect(canvas.getObjects()).toEqual([])
    })

    it('is dropped with the tool, and the next stroke recorded', () => {
      drag(50, 70)
      api.dropStroke()
      send('pointermove', 120, 120)
      send('pointerup', 120, 120)

      expect(canvas.getObjects()).toEqual([])
      expect(postAnnotationAddition).not.toHaveBeenCalled()

      api.setAnnotationDrawingMode(true)
      drag(150, 190)
      send('pointerup', 190, 190)

      expect(postAnnotationAddition).toHaveBeenCalledTimes(1)
      expect(canvas.getObjects()).toHaveLength(1)
    })

    it('is dropped when the tool turns off during the drag', () => {
      drag(50, 70)
      api.toggleShapeMode()
      send('pointermove', 120, 120)
      send('pointerup', 120, 120)

      expect(api.isShapeMode.value).toBe(false)
      expect(canvas.getObjects()).toEqual([])
      expect(api.additions.value).toEqual([])
      expect(postAnnotationAddition).not.toHaveBeenCalled()
    })

    it('is kept when the user picks another tool during the drag', () => {
      drag(50, 70)
      api.pickTool(api.toggleShapeMode)
      send('pointerup', 120, 120)

      expect(api.isShapeMode.value).toBe(false)
      expect(postAnnotationAddition).toHaveBeenCalledTimes(1)
      const [shape] = api.additions.value[0].drawing.objects
      expect(shape.width).toBeCloseTo(20)
    })
  })

  describe('addObjectToCanvas — eraser selectivity', () => {
    // fabric.IText internally calls getContext('2d') to measure text.
    // jsdom returns null for canvas 2D contexts, so we install a minimal stub.
    let originalGetContext
    beforeAll(() => {
      originalGetContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type) {
        if (type !== '2d') return originalGetContext.call(this, type)
        return {
          textBaseline: '',
          font: '',
          fillStyle: '',
          fillText: () => {},
          measureText: () => ({ width: 10 }),
          save: () => {},
          restore: () => {},
          scale: () => {},
          setTransform: () => {}
        }
      }
    })
    afterAll(() => {
      HTMLCanvasElement.prototype.getContext = originalGetContext
    })

    it('text object loaded via addObjectToCanvas has erasable === false', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const annotation = { width: 800, height: 600 }
      const obj = {
        id: 'txt-load-1',
        type: 'i-text',
        text: 'hello',
        left: 10,
        top: 20,
        width: 100,
        height: 30,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        fill: '#ff0000',
        fontFamily: 'Arial',
        fontSize: 16,
        textAlign: 'left',
        canvasWidth: 800,
        canvasHeight: 600
      }
      await api.addObjectToCanvas(annotation, obj, canvas)
      const added = canvas._objects.find(o => o.id === 'txt-load-1')
      expect(added).toBeDefined()
      expect(added.erasable).toBe(false)
      wrapper.unmount()
    })

    it('loads an object saved with a Fabric v6 PascalCase type', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const annotation = { width: 800, height: 600 }
      const obj = {
        id: 'v6-rect-1',
        type: 'Rect',
        left: 0,
        top: 0,
        width: 50,
        height: 50,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        canvasWidth: 800,
        canvasHeight: 600
      }
      await api.addObjectToCanvas(annotation, obj, canvas)
      expect(canvas._objects.find(o => o.id === 'v6-rect-1')).toBeDefined()
      wrapper.unmount()
    })

    it('textbox object is loaded as text (kept in sync with the lib deserializer)', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const annotation = { width: 800, height: 600 }
      const obj = {
        id: 'txt-box-1',
        type: 'textbox',
        text: 'boxed',
        left: 10,
        top: 20,
        width: 100,
        height: 30,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        fill: '#00ff00',
        fontFamily: 'Arial',
        fontSize: 16,
        canvasWidth: 800,
        canvasHeight: 600
      }
      await api.addObjectToCanvas(annotation, obj, canvas)
      const added = canvas._objects.find(o => o.id === 'txt-box-1')
      expect(added).toBeDefined()
      expect(added.text).toBe('boxed')
      wrapper.unmount()
    })

    it('path object loaded via addObjectToCanvas does NOT have erasable === false', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const annotation = { width: 800, height: 600 }
      const obj = {
        id: 'path-load-1',
        type: 'path',
        path: 'M 0 0 L 10 10',
        left: 0,
        top: 0,
        width: 10,
        height: 10,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        stroke: '#ff0000',
        strokeWidth: 2,
        canvasWidth: 800,
        canvasHeight: 600
      }
      await api.addObjectToCanvas(annotation, obj, canvas)
      const added = canvas._objects.find(o => o.id === 'path-load-1')
      expect(added).toBeDefined()
      expect(added.erasable).not.toBe(false)
      wrapper.unmount()
    })

    it('skips a PSStroke that fails to deserialize instead of throwing', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const spy = vi
        .spyOn(PSStroke, 'fromObject')
        .mockResolvedValue(null)
      const annotation = { width: 800, height: 600 }
      const obj = {
        id: 'ps-bad',
        type: 'PSStroke',
        left: 0,
        top: 0,
        scaleX: 1,
        scaleY: 1,
        canvasWidth: 800,
        canvasHeight: 600
      }
      const built = await api.addObjectToCanvas(annotation, obj, canvas)
      expect(built).toBeUndefined()
      expect(canvas._objects.find(o => o.id === 'ps-bad')).toBeUndefined()
      spy.mockRestore()
      wrapper.unmount()
    })

    it('revives a serialized eraser mask on a reloaded path', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const annotation = { width: 800, height: 600 }
      const obj = {
        id: 'path-erased',
        type: 'path',
        path: 'M 0 0 L 10 10',
        left: 0,
        top: 0,
        width: 10,
        height: 10,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        stroke: '#ff0000',
        strokeWidth: 2,
        canvasWidth: 800,
        canvasHeight: 600,
        eraser: { type: 'eraser', objects: [{ path: 'M 0 0 L 5 5' }] }
      }
      await api.addObjectToCanvas(annotation, obj, canvas)
      const added = canvas._objects.find(o => o.id === 'path-erased')
      expect(added.eraser).toBeInstanceOf(Eraser)
      expect(added.eraser.getObjects()).toHaveLength(1)
      wrapper.unmount()
    })
  })

  describe('endAnnotationSaving', () => {
    it('emits annotation-changed with the buffered modifications', () => {
      const { api, emitSpy, wrapper } = mountAnnotation()
      const preview = { id: 'p-1' }
      api.startAnnotationSaving(preview, [])
      api.additions.value = [{ time: 1.0 }]
      api.updates.value = [{ time: 2.0 }]
      api.deletions.value = [{ time: 3.0 }]
      api.endAnnotationSaving()
      expect(emitSpy).toHaveBeenCalledWith('annotation-changed', {
        preview,
        additions: [{ time: 1.0 }],
        updates: [{ time: 2.0 }],
        deletions: [{ time: 3.0 }]
      })
      expect(api.notSaved.value).toBe(false)
      expect(api.additions.value).toEqual([])
      wrapper.unmount()
    })

    it('does nothing when notSaved is false', () => {
      const { api, emitSpy, wrapper } = mountAnnotation()
      api.notSaved.value = false
      api.endAnnotationSaving()
      expect(emitSpy).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('never overwrites an in-flight save; flushes it after confirm', () => {
      const { api, emitSpy, wrapper } = mountAnnotation()
      const preview = { id: 'p-1' }
      api.startAnnotationSaving(preview, [])
      api.additions.value = [{ time: 1.0 }]
      api.endAnnotationSaving()
      expect(emitSpy).toHaveBeenCalledTimes(1)

      // New strokes while the first save is in flight: no second emit —
      // overwriting the buffer lost strokes on failure and duplicated
      // them on success.
      api.notSaved.value = true
      api.additions.value = [{ time: 2.0 }]
      api.endAnnotationSaving()
      expect(emitSpy).toHaveBeenCalledTimes(1)

      // Once the save resolves, the accumulated batch goes out.
      api.confirmAnnotationsSaved()
      expect(emitSpy).toHaveBeenCalledTimes(2)
      expect(emitSpy).toHaveBeenLastCalledWith('annotation-changed', {
        preview,
        additions: [{ time: 2.0 }],
        updates: [],
        deletions: []
      })
      wrapper.unmount()
    })

    // A new text is saved once its textarea loses the focus, possibly long
    // after it was added: the echo of that save passed the guard, and the
    // player reloaded the canvas under the text being typed.
    it('recognizes the echo of a batch sent long after the last change', () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
      try {
        vi.setSystemTime(new Date('2026-11-03T10:00:00Z'))
        const { api, wrapper } = mountAnnotation()
        api.addToAdditions(createSerializableObject())

        vi.setSystemTime(new Date('2026-11-03T10:00:10Z'))
        api.startAnnotationSaving({ id: 'p-1' }, [])
        api.endAnnotationSaving()

        // Zou stamps the echo with the time it stored the batch.
        expect(api.isWriting('2026-11-03T10:00:11')).toBe(true)
        wrapper.unmount()
      } finally {
        vi.useRealTimers()
      }
    })
  })

  // Edits made outside the canvas: a timeline marker moved or held.
  describe('edits queued for the next save', () => {
    const obj = { id: 'a', createdBy: 'user-1' }
    const entry = time => ({ time, frame: 0, drawing: { objects: [obj] } })
    const deletion = time => ({ time, frame: 0, objects: ['a'] })
    const move = (from, to) => ({
      additions: [entry(to)],
      updates: [],
      deletions: [deletion(from)]
    })

    // Zou applies the deletions last: with both moves sent as they came,
    // it deletes the drawing on the two frames.
    it('cancels a move with the move back queued after it', () => {
      const { api, wrapper } = mountAnnotation()
      api.queueAnnotationEdits(move(2, 1))
      api.queueAnnotationEdits(move(1, 2))
      expect(api.additions.value).toEqual([entry(2)])
      expect(api.deletions.value).toEqual([deletion(1)])
      wrapper.unmount()
    })

    it('reports each edit to the hooks', () => {
      const postAnnotationAddition = vi.fn()
      const postAnnotationDeletion = vi.fn()
      const { api, wrapper } = mountAnnotation({
        postAnnotationAddition,
        postAnnotationDeletion
      })
      api.queueAnnotationEdits(move(1, 2))
      expect(postAnnotationAddition).toHaveBeenCalledWith(2, obj)
      expect(postAnnotationDeletion).toHaveBeenCalledWith(1, { id: 'a' })
      wrapper.unmount()
    })

    it('puts a failed save back before the edits made since', () => {
      const { api, wrapper } = mountAnnotation()
      api.queueAnnotationEdits(move(1, 2))
      api.startAnnotationSaving({ id: 'p-1' }, [])
      api.endAnnotationSaving()
      api.queueAnnotationEdits(move(5, 6))
      api.restoreFailedAnnotations()
      expect(api.additions.value).toEqual([entry(2), entry(6)])
      expect(api.deletions.value).toEqual([deletion(1), deletion(5)])
      expect(api.notSaved.value).toBe(true)
      api.endAnnotationSaving()
      wrapper.unmount()
    })

    // The move back was queued during the save that failed.
    it('drops from a failed save the edits reverted since', () => {
      const { api, wrapper } = mountAnnotation()
      api.queueAnnotationEdits(move(1, 2))
      api.startAnnotationSaving({ id: 'p-1' }, [])
      api.endAnnotationSaving()
      api.queueAnnotationEdits(move(2, 1))
      api.restoreFailedAnnotations()
      expect(api.additions.value).toEqual([entry(1)])
      expect(api.deletions.value).toEqual([deletion(2)])
      api.endAnnotationSaving()
      wrapper.unmount()
    })
  })

  describe('onWindowsClosed', () => {
    it('returns the warning message when annotations are not saved', () => {
      const { api, wrapper } = mountAnnotation()
      api.notSaved.value = true
      const event = {}
      const result = api.onWindowsClosed(event)
      expect(result).toBe('Your annotations are not saved yet.')
      expect(event.returnValue).toBe('Your annotations are not saved yet.')
      wrapper.unmount()
    })

    it('returns undefined when annotations are saved', () => {
      const { api, wrapper } = mountAnnotation()
      api.notSaved.value = false
      const result = api.onWindowsClosed({})
      expect(result).toBeUndefined()
      wrapper.unmount()
    })
  })

  describe('deleteObject', () => {
    it('removes a lone object, records the deletion and saves', () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      canvas._objects.push(obj)
      const { api, wrapper, saveAnnotationsCb } = mountAnnotation({ canvas })

      api.deleteObject(obj)

      expect(canvas.remove).toHaveBeenCalledWith(obj)
      expect(canvas._objects).not.toContain(obj)
      expect(saveAnnotationsCb).toHaveBeenCalled()
      // The deletion is now tracked at the current annotation time.
      const deletion = api.deletions.value.find(d => d.time === 1)
      expect(deletion?.objects).toEqual(['a'])
      wrapper.unmount()
    })

    it('discards the ActiveSelection before iterating its children', () => {
      // Mirror real fabric: discardActiveObject() clears _objects on the
      // selection. If deleteObject didn't snapshot _objects up-front the
      // iteration would skip every child after the first.
      const child1 = createSerializableObject({ id: 'a' })
      const child2 = createSerializableObject({ id: 'b' })
      const selection = { _objects: [child1, child2] }
      const canvas = createFakeCanvas()
      canvas._objects.push(child1, child2)
      canvas.discardActiveObject = vi.fn(() => {
        selection._objects.length = 0
      })
      const { api, wrapper } = mountAnnotation({ canvas })

      api.deleteObject(selection)

      expect(canvas.discardActiveObject).toHaveBeenCalled()
      expect(canvas.remove).toHaveBeenCalledTimes(2)
      expect(canvas.remove).toHaveBeenNthCalledWith(1, child1)
      expect(canvas.remove).toHaveBeenNthCalledWith(2, child2)
      wrapper.unmount()
    })
  })

  // The players call it on every preview switch, so an undo never replays a
  // stroke of the previous preview.
  describe('resetUndoStacks', () => {
    it('forgets the actions left to undo', () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })

      api.addObject(obj)
      api.resetUndoStacks()
      api.undoLastAction()

      expect(canvas.remove).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it('forgets the actions left to redo', () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })

      api.addObject(obj)
      api.undoLastAction()
      canvas.add.mockClear()
      api.resetUndoStacks()
      api.redoLastAction()

      expect(canvas.add).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  // Edits made outside the canvas (a timeline marker moved or held) join the
  // same history as the strokes.
  describe('pushHistoryAction', () => {
    const createAction = () => ({ undo: vi.fn(), redo: vi.fn() })

    it('undoes and redoes the action from any frame', () => {
      const currentTime = ref(10)
      const { api, wrapper } = mountAnnotation({ currentTime })
      const action = createAction()

      api.pushHistoryAction(action)
      currentTime.value = 25
      api.undoLastAction()
      expect(action.undo).toHaveBeenCalledTimes(1)
      api.redoLastAction()
      expect(action.redo).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('undoes in order with the strokes', () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const action = createAction()

      api.addObject(obj)
      api.pushHistoryAction(action)
      api.undoLastAction()
      expect(action.undo).toHaveBeenCalled()
      expect(canvas.remove).not.toHaveBeenCalled()
      api.undoLastAction()
      expect(canvas.remove).toHaveBeenCalledWith(obj)
      wrapper.unmount()
    })

    it('drops the actions left to redo', () => {
      const { api, wrapper } = mountAnnotation()
      const first = createAction()

      api.pushHistoryAction(first)
      api.undoLastAction()
      api.pushHistoryAction(createAction())
      api.undoLastAction()
      api.redoLastAction()
      api.redoLastAction()
      expect(first.redo).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  describe('undoLastAction', () => {
    it('no-ops on an empty done stack', () => {
      const { api, wrapper, saveAnnotationsCb } = mountAnnotation()
      api.undoLastAction()
      expect(saveAnnotationsCb).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it("undoes an 'add' by removing the live object and moving it to the undone stack", () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })

      api.addObject(obj) // pushes { type: 'add', obj } onto done
      api.undoLastAction()

      expect(canvas.remove).toHaveBeenCalledWith(obj)
      // Redoing now should re-add it — proves the action landed on the
      // undone stack and that doing it twice is idempotent.
      api.redoLastAction()
      expect(canvas.add).toHaveBeenCalledWith(obj)
      wrapper.unmount()
    })

    it("undoes a 'remove' by re-adding the object and clearing the deletion", () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      canvas._objects.push(obj)
      const { api, wrapper } = mountAnnotation({ canvas })

      api.deleteObject(obj) // pushes { type: 'remove', obj } onto done
      canvas.add.mockClear()
      api.undoLastAction()

      expect(canvas.add).toHaveBeenCalledWith(obj)
      // The id is removed from the deletion entry — the entry itself
      // stays around with an empty objects array (we only undo one
      // object, not the whole entry, since a stroke and a delete can
      // share the same time bucket).
      const deletion = api.deletions.value[0]
      expect(deletion?.objects).toEqual([])
      wrapper.unmount()
    })

    it('leaves an entry made on another frame alone', () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const currentTime = ref(10)
      const { api, wrapper } = mountAnnotation({ canvas, currentTime })

      api.addObject(obj)
      currentTime.value = 11
      api.undoLastAction()

      expect(canvas.remove).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    // Skipping a foreign entry must not cost the history: the stroke is still
    // there and still belongs to frame 10, so coming back must undo it.
    it('undoes that entry again once the playhead is back on its frame', () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const currentTime = ref(10)
      const { api, wrapper } = mountAnnotation({ canvas, currentTime })

      api.addObject(obj)
      currentTime.value = 11
      api.undoLastAction()
      currentTime.value = 10
      api.undoLastAction()

      expect(canvas.remove).toHaveBeenCalledWith(obj)
      wrapper.unmount()
    })

    it('resolves the live canvas instance when the stack holds a stale ref', () => {
      // Esc-exit fullscreen and similar canvas reloads rebuild every
      // fabric.Object; the stack still holds the previous instance.
      // resolveActionObject() looks the id up on the live canvas.
      const stale = createSerializableObject({ id: 'a' })
      const live = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })

      api.addObject(stale) // done stack now holds the stale ref
      // Simulate a canvas reload: stale isn't on the canvas any more,
      // a fresh instance with the same id is.
      canvas._objects.length = 0
      canvas._objects.push(live)
      api.undoLastAction()

      expect(canvas.remove).toHaveBeenCalledWith(live)
      expect(canvas.remove).not.toHaveBeenCalledWith(stale)
      wrapper.unmount()
    })

    // Entering fullscreen resizes the canvas and reloads the annotation, so
    // every live object is replaced by one rebuilt at the new scale. The
    // history entry still pointed at the pre-resize instance, and redo, which
    // can no longer look the object up on the canvas, re-injected it at its
    // pre-resize position.
    it('replays the instance rebuilt by a reload, not the pre-resize one', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })

      const drawn = await api.addObjectToCanvas(null, STROKE_ON_800, canvas)
      api.onObjectAdded({ target: drawn })

      canvas.width = 1600
      canvas.height = 1200
      api.clearCanvas()
      const reloaded = await api.addObjectToCanvas(null, STROKE_ON_800, canvas)
      expect(reloaded.left).toBe(200)

      api.undoLastAction()
      expect(canvas._objects).toHaveLength(0)
      api.redoLastAction()

      expect(canvas._objects[0].left).toBe(200)
      wrapper.unmount()
    })

    // Reported gesture: three strokes, fullscreen, two undos, back out of
    // fullscreen, redo. The undone object sits off the canvas while the box
    // shrinks back, so no reload can re-scale it; redo used to re-inject it at
    // its fullscreen coordinates, far outside the reduced player.
    it('redoes at the right place after a resize made while undone', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const strokes = [
        { ...STROKE_ON_800, id: 's1', left: 100 },
        { ...STROKE_ON_800, id: 's2', left: 200 },
        { ...STROKE_ON_800, id: 's3', left: 300 }
      ]

      const reload = async kept => {
        api.clearCanvas()
        for (const data of kept) await api.addObjectToCanvas(null, data, canvas)
      }

      for (const data of strokes) {
        api.onObjectAdded({ target: await api.addObjectToCanvas(null, data, canvas) })
      }

      canvas.width = 1600
      canvas.height = 1200
      await reload(strokes)

      api.undoLastAction()
      api.undoLastAction()
      expect(canvas._objects.map(o => o.id)).toEqual(['s1'])

      canvas.width = 800
      canvas.height = 600
      await reload([strokes[0]])
      api.redoLastAction()

      expect(canvas._objects.map(o => o.id)).toEqual(['s1', 's2'])
      expect(canvas._objects[1].left).toBe(200)
      wrapper.unmount()
    })
  })

  describe('redoLastAction', () => {
    // Data loss: zou applies deletions after additions, so a batch carrying
    // the same id on both sides erased the annotation server side. Undo queued
    // the deletion, redo re-queued the addition without dropping it.
    it('drops the pending deletion when it re-adds an object', () => {
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })

      api.addObject(obj)
      api.undoLastAction()
      expect(api.deletions.value[0]?.objects).toEqual(['a'])

      api.redoLastAction()

      expect(
        api.deletions.value.some(entry => entry.objects.includes('a'))
      ).toBe(false)
      wrapper.unmount()
    })

    it('no-ops on an empty undone stack', () => {
      const { api, wrapper, saveAnnotationsCb } = mountAnnotation()
      api.redoLastAction()
      expect(saveAnnotationsCb).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    it("redoes an 'add' and puts the action back on the done stack", () => {
      // Regression: addObject for a single object pushes onto done as
      // a side effect. The snapshot pattern must drop that push before
      // re-pushing the action, otherwise the done stack grows by two
      // entries per redo.
      const obj = createSerializableObject({ id: 'a' })
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })

      api.addObject(obj)
      api.undoLastAction()
      canvas.add.mockClear()
      canvas.remove.mockClear()

      api.redoLastAction()

      expect(canvas.add).toHaveBeenCalledWith(obj)
      // Calling undo again must put us back to the post-undo state in
      // a single step (one entry on done, not two).
      api.undoLastAction()
      expect(canvas.remove).toHaveBeenCalledWith(obj)
      // Empty done stack now — another undo is a no-op.
      const removeCallsBefore = canvas.remove.mock.calls.length
      api.undoLastAction()
      expect(canvas.remove.mock.calls.length).toBe(removeCallsBefore)
      wrapper.unmount()
    })
  })

  describe('eraser undo/redo', () => {
    // Mask paths model real fabric children: serialize() now reaches the
    // eraser, and a real Eraser.toObject() recurses into each child's
    // toObject() — so the fake children must expose one too.
    const makeMaskPath = (pathData = 'M 0 0 L 5 5') => ({
      path: pathData,
      toObject() {
        return { path: this.path }
      }
    })

    const makeErasable = (id, pathData = 'M 0 0 L 5 5') => {
      const eraser = {
        _objects: [makeMaskPath(pathData)],
        getObjects() {
          return this._objects
        },
        // The real Eraser (a fabric.Group subclass) exposes toObject();
        // serialize() now persists the mask through it, so the fake must
        // honour the same contract.
        toObject() {
          return {
            type: 'eraser',
            objects: this._objects.map(o => o.toObject())
          }
        }
      }
      return createSerializableObject({ id, eraser })
    }

    it("undoes an 'erase' by removing the last eraser path", () => {
      const { api, wrapper } = mountAnnotation()
      const obj = makeErasable('e1')
      api.onErasingEnd({ targets: [obj], path: {} })
      api.undoLastAction()
      // Single path popped → eraser emptied → dropped from the object.
      expect(obj.eraser).toBeUndefined()
      expect(obj.set).toHaveBeenCalledWith('dirty', true)
      wrapper.unmount()
    })

    // The annotation entry is only re-serialized from the canvas during a
    // save, and reloads (fullscreen exit, frame step) rebuild the canvas
    // from that entry: an unsaved erase undo/redo was revived by the next
    // reload.
    it('saves after undoing and after redoing an erase', () => {
      const { api, saveAnnotationsCb, wrapper } = mountAnnotation()
      const obj = makeErasable('e1')
      api.onErasingEnd({ targets: [obj], path: {} })

      saveAnnotationsCb.mockClear()
      api.undoLastAction()
      expect(saveAnnotationsCb).toHaveBeenCalledTimes(1)

      saveAnnotationsCb.mockClear()
      api.redoLastAction()
      expect(saveAnnotationsCb).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })

    it('redo restores the removed eraser path exactly', () => {
      const { api, wrapper } = mountAnnotation()
      const obj = makeErasable('e1')
      api.onErasingEnd({ targets: [obj], path: {} })
      api.undoLastAction()
      api.redoLastAction()
      expect(obj.eraser).toBeDefined()
      expect(obj.eraser.getObjects()).toHaveLength(1)
      expect(obj.eraser.getObjects()[0].path).toBe('M 0 0 L 5 5')
      wrapper.unmount()
    })

    it('undo restores and redo removes a fully erased object', () => {
      const canvas = createFakeCanvas()
      const { api, postAnnotationAddition, postAnnotationUpdate, wrapper } =
        mountAnnotation({ canvas })
      const obj = makeErasable('e1')
      obj.toCanvasElement = () => ({
        width: 1,
        height: 1,
        getContext: () => ({
          getImageData: () => ({ data: new Uint8ClampedArray(4) })
        })
      })
      canvas._objects.push(obj)

      api.onErasingEnd({ targets: [obj], path: {} })
      expect(canvas._objects).not.toContain(obj)

      api.undoLastAction()
      expect(canvas._objects).toContain(obj)
      expect(obj.eraser).toBeUndefined()
      expect(api.deletions.value[0].objects).toHaveLength(0)
      // The restore must sync as an addition BEFORE the update: zou and
      // remote viewers drop updates for ids their drawing no longer holds.
      expect(api.additions.value[0].drawing.objects[0].id).toBe('e1')
      expect(postAnnotationAddition).toHaveBeenCalledTimes(1)
      expect(postAnnotationUpdate).toHaveBeenCalledTimes(1)
      expect(postAnnotationAddition.mock.invocationCallOrder[0]).toBeLessThan(
        postAnnotationUpdate.mock.invocationCallOrder[0]
      )

      api.redoLastAction()
      expect(canvas._objects).not.toContain(obj)
      expect(obj.eraser.getObjects()).toHaveLength(1)
      expect(api.deletions.value[0].objects).toEqual(['e1'])
      // Redo purges the stale update so the batch nets out to a deletion.
      expect(api.updates.value[0].drawing.objects).toHaveLength(0)
      wrapper.unmount()
    })

    // Confirmed gesture: fully erase a stroke, toggle fullscreen (resize),
    // then undo. The removed object waits off the canvas with the old box's
    // coordinates, so it came back misplaced and mis-scaled.
    it('reprojects a fully erased object undone after a resize', () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const obj = makeErasable('e1')
      obj.toCanvasElement = () => ({
        width: 1,
        height: 1,
        getContext: () => ({
          getImageData: () => ({ data: new Uint8ClampedArray(4) })
        })
      })
      canvas._objects.push(obj)

      api.onErasingEnd({ targets: [obj], path: {} })
      expect(canvas._objects).not.toContain(obj)

      canvas.width = 1600
      canvas.height = 1200
      api.undoLastAction()

      expect(canvas._objects).toContain(obj)
      expect(obj.left).toBe(20)
      expect(obj.top).toBe(40)
      expect(obj.scaleX).toBe(2)
      wrapper.unmount()
    })

    it('redo targets the live object after a reload (fresh instance, same id)', () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const obj = makeErasable('e1')
      canvas._objects.push(obj)
      api.onErasingEnd({ targets: [obj], path: {} })
      api.undoLastAction()
      // Simulate a save/reload: the original object is swapped for a fresh
      // instance carrying the same id (and, post-undo, no eraser).
      const fresh = createSerializableObject({ id: 'e1' })
      canvas._objects.length = 0
      canvas._objects.push(fresh)
      api.redoLastAction()
      expect(fresh.eraser).toBeDefined()
      expect(fresh.eraser.getObjects()).toHaveLength(1)
      expect(obj.eraser).toBeUndefined() // the stale instance is untouched
      wrapper.unmount()
    })
  })

  describe('compositeLiveAnnotationsOntoCanvas', () => {
    // Regression (#pixelated snapshots): the composite must re-render the
    // scene at the target resolution through toCanvasElement, not upscale
    // the display-sized live canvas pixels.
    it('re-renders the scene at the target resolution', async () => {
      const exportedCanvas = {}
      const toCanvasElement = vi.fn(() => exportedCanvas)
      const canvas = createFakeCanvas({ toCanvasElement })
      const { api, wrapper } = mountAnnotation({ canvas })
      const drawImage = vi.fn()
      const target = {
        width: 1920,
        height: 1080,
        getContext: () => ({ drawImage })
      }

      await api.compositeLiveAnnotationsOntoCanvas(target)

      expect(toCanvasElement).toHaveBeenCalledWith(1920 / 800)
      expect(drawImage).toHaveBeenCalledWith(exportedCanvas, 0, 0, 1920, 1080)
      wrapper.unmount()
    })

    it('resolves without drawing when there is no live canvas', async () => {
      const { api, wrapper } = mountAnnotation({ skipCanvas: true })
      await expect(
        api.compositeLiveAnnotationsOntoCanvas({ width: 100, height: 100 })
      ).resolves.toBeUndefined()
      wrapper.unmount()
    })

    // A player closed during a snapshot extraction disposes its fabric
    // canvas, which the composable still holds: toCanvasElement threw inside
    // the promise, and the extraction never settled.
    it('copies nothing once the player closed during the wait', async () => {
      vi.useFakeTimers()
      try {
        const toCanvasElement = vi.fn(() => {
          throw new TypeError(
            "Cannot set properties of undefined (setting 'ctx')"
          )
        })
        const canvas = createFakeCanvas({ toCanvasElement })
        const { api, wrapper } = mountAnnotation({ canvas })
        const drawImage = vi.fn()
        const target = {
          width: 100,
          height: 100,
          getContext: () => ({ drawImage })
        }

        const copy = api.copyAnnotationCanvas(target, {
          time: 1,
          drawing: { objects: [] }
        })
        // What fabric's dispose leaves: no lower canvas behind the context.
        canvas.contextContainer = undefined
        vi.advanceTimersByTime(100)

        await expect(copy).resolves.toBeUndefined()
        expect(toCanvasElement).not.toHaveBeenCalled()
        expect(drawImage).not.toHaveBeenCalled()
        wrapper.unmount()
      } finally {
        vi.useRealTimers()
      }
    })
  })

  describe('Fabric v6 regressions', () => {
    it('patches the text-dimension override onto Text.prototype, not every object', () => {
      // Regression: the v6 port put _getNonTransformedDimensions /
      // _calculateCurrentDimensions on FabricObject.prototype, so EVERY shape
      // (not just text) used the padding-inflated dimensions and rendered
      // stretched. The override must live on Text.prototype (IText inherits it).
      expect(
        Object.prototype.hasOwnProperty.call(
          Text.prototype,
          '_getNonTransformedDimensions'
        )
      ).toBe(true)
    })

    it('serializes a freehand PSStroke with its strokePoints (save side)', () => {
      const { api, wrapper } = mountAnnotation()
      const stroke = new PSStroke([new PSPoint(0, 0, 0.5), new PSPoint(10, 10, 0.8)], {
        stroke: '#f00',
        strokeWidth: 4,
        startTime: 1,
        endTime: 2,
        canvasWidth: 800,
        canvasHeight: 600
      })
      api.addSerialization(stroke)
      const out = stroke.serialize()
      expect(out.type).toBe('PSStroke')
      expect(out.strokePoints).toHaveLength(2)
      wrapper.unmount()
    })

    it('reloads a serialized PSStroke onto the canvas (load side)', async () => {
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const serialized = {
        type: 'PSStroke',
        id: 'ps-1',
        strokePoints: [
          { type: 'PSPoint', x: 0, y: 0, pressure: 0.5 },
          { type: 'PSPoint', x: 10, y: 10, pressure: 0.8 }
        ],
        left: 0,
        top: 0,
        width: 10,
        height: 10,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        stroke: '#f00',
        strokeWidth: 4,
        canvasWidth: 800,
        canvasHeight: 600
      }
      await api.addObjectToCanvas({ width: 800, height: 600 }, serialized, canvas)
      expect(canvas._objects.find(o => o.id === 'ps-1')).toBeDefined()
      wrapper.unmount()
    })

    it('reads the pointer via getScenePoint(event), never the no-arg getPointer (v6)', () => {
      // v6's getPointer requires an event; the old no-arg getPointer() crashed
      // ("can't access property target, t is undefined") while drawing.
      const canvas = createFakeCanvas({
        isDrawingMode: true,
        getScenePoint: vi.fn(() => new Point(5, 5)),
        getPointer: vi.fn(() => {
          throw new Error('v6: no-arg getPointer must not be used')
        })
      })
      const { api, wrapper } = mountAnnotation({ canvas })
      const evt = { e: {} }
      api.initializeMouseDrawing(evt)
      expect(() => api.updateMousePressure(evt)).not.toThrow()
      expect(canvas.getScenePoint).toHaveBeenCalledWith(evt.e)
      expect(canvas.getPointer).not.toHaveBeenCalled()
      wrapper.unmount()
    })
  })

  describe('getNewAnnotations — fast-navigation safety', () => {
    it('keeps existing annotation objects that are not on the canvas yet', () => {
      // Fast scrolling runs a save while the frame's previously-saved
      // strokes are still being revived asynchronously: the canvas only
      // holds the freshly-drawn object. The save must not drop the rest.
      const canvas = createFakeCanvas()
      const { api, annotations, wrapper } = mountAnnotation({ canvas })
      const annotation = {
        time: 1.0,
        frame: 24,
        drawing: {
          objects: [
            { id: 'old-1', type: 'path' },
            { id: 'old-2', type: 'path' }
          ]
        }
      }
      annotations.value = [
        annotation,
        { time: 2.0, frame: 48, drawing: { objects: [{ id: 'other-1' }] } }
      ]
      canvas._objects.push(createSerializableObject({ id: 'new-1' }))
      const result = api.getNewAnnotations(1.0, 24, annotation)
      const entry = result.find(a => a.time === 1.0)
      expect(entry.drawing.objects.map(o => o.id).sort()).toEqual([
        'new-1',
        'old-1',
        'old-2'
      ])
      wrapper.unmount()
    })

    it('lets the canvas version win for objects present on the canvas', () => {
      const canvas = createFakeCanvas()
      const { api, annotations, wrapper } = mountAnnotation({ canvas })
      const annotation = {
        time: 1.0,
        frame: 24,
        drawing: { objects: [{ id: 'obj-1', type: 'path', stroke: '#000000' }] }
      }
      annotations.value = [annotation]
      canvas._objects.push(
        createSerializableObject({ id: 'obj-1', stroke: '#ff0000' })
      )
      const result = api.getNewAnnotations(1.0, 24, annotation)
      const objects = result.find(a => a.time === 1.0).drawing.objects
      expect(objects).toHaveLength(1)
      expect(objects[0].stroke).toBe('#ff0000')
      wrapper.unmount()
    })

    it('does not resurrect objects queued for deletion', () => {
      const canvas = createFakeCanvas()
      const { api, annotations, wrapper } = mountAnnotation({ canvas })
      const deleted = createSerializableObject({ id: 'old-1' })
      const annotation = {
        time: 1.0,
        frame: 24,
        drawing: {
          objects: [
            { id: 'old-1', type: 'path' },
            { id: 'old-2', type: 'path' }
          ]
        }
      }
      annotations.value = [annotation]
      api.addToDeletions(deleted)
      const result = api.getNewAnnotations(1.0, 24, annotation)
      const entry = result.find(a => a.time === 1.0)
      expect(entry.drawing.objects.map(o => o.id)).toEqual(['old-2'])
      wrapper.unmount()
    })

    it('removes only the targeted annotation when it ends up empty', () => {
      const canvas = createFakeCanvas()
      const { api, annotations, wrapper } = mountAnnotation({ canvas })
      const deleted = createSerializableObject({ id: 'only-1' })
      const annotation = {
        time: 1.0,
        frame: 24,
        drawing: { objects: [{ id: 'only-1', type: 'path' }] }
      }
      annotations.value = [
        annotation,
        { time: 2.0, frame: 48, drawing: { objects: [{ id: 'other-1' }] } }
      ]
      api.addToDeletions(deleted)
      const result = api.getNewAnnotations(1.0, 24, annotation)
      expect(result.map(a => a.time)).toEqual([2.0])
      wrapper.unmount()
    })
  })

  describe('fadeObject — laser stroke fade-out', () => {
    it('uses the fabric v6+ object-form animate signature', () => {
      // The legacy ('opacity', '0', options) form silently no-ops on
      // fabric 6/7, leaving laser strokes on the canvas forever.
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      const obj = { animate: vi.fn() }
      api.fadeObject(obj)
      expect(obj.animate).toHaveBeenCalledWith(
        { opacity: 0 },
        expect.objectContaining({
          duration: expect.any(Number),
          onChange: expect.any(Function),
          onComplete: expect.any(Function)
        })
      )
      // The completion callback removes the faded stroke from the canvas.
      obj.animate.mock.calls[0][1].onComplete()
      expect(canvas.remove).toHaveBeenCalledWith(obj)
      wrapper.unmount()
    })
  })

  // fabric reads the handles of a multi-selection from the Group prototype,
  // which every player shares: the read-only state of one player must not
  // take the scale handle away from the others.
  describe('multi-selection handles', () => {
    it('keeps the scale handle once a read-only canvas is set up', () => {
      const { wrapper } = mountAnnotation({ isReadOnly: computed(() => true) })

      expect(Group.prototype._controlsVisibility.br).toBe(true)
      wrapper.unmount()
    })
  })

  describe('loss of the right to annotate', () => {
    // The strokes lose their selection then, and fabric fires object:modified
    // when the discarded selection is a text still in editing.
    it('mutes the object:modified fabric fires on the discard', async () => {
      const canvas = createFakeCanvas()
      const isReadOnly = ref(false)
      const { api, postAnnotationUpdate, saveAnnotationsCb, wrapper } =
        mountAnnotation({ canvas, isReadOnly })
      canvas.discardActiveObject.mockImplementation(() =>
        api.onObjectModified({ target: createSerializableObject() })
      )

      isReadOnly.value = true
      await nextTick()

      expect(canvas.discardActiveObject).toHaveBeenCalledTimes(1)
      expect(api.updates.value).toHaveLength(0)
      expect(postAnnotationUpdate).not.toHaveBeenCalled()
      expect(saveAnnotationsCb).not.toHaveBeenCalled()
      wrapper.unmount()
    })

    // A mute left on would drop every change made once the right comes back.
    it('saves the changes made once the right comes back', async () => {
      const isReadOnly = ref(false)
      const { api, saveAnnotationsCb, wrapper } = mountAnnotation({
        isReadOnly
      })

      isReadOnly.value = true
      await nextTick()
      isReadOnly.value = false
      await nextTick()
      api.onObjectModified({ target: createSerializableObject() })

      expect(api.updates.value).toHaveLength(1)
      expect(saveAnnotationsCb).toHaveBeenCalledTimes(1)
      wrapper.unmount()
    })
  })

  describe('loadSingleAnnotation — cancellation on clear', () => {
    it('drops in-flight object loads when the canvas is cleared', async () => {
      // Fast navigation: frame A's strokes are still deserializing when the
      // user reaches frame B. clearCanvas() must cancel the pending adds so
      // they don't land on (and later get saved into) the wrong frame.
      const canvas = createFakeCanvas()
      const { api, wrapper } = mountAnnotation({ canvas })
      let release
      const gate = new Promise(resolve => {
        release = resolve
      })
      const makeFakeStroke = id => ({
        id,
        set(key, value) {
          this[key] = value
        },
        setControlsVisibility: () => {},
        toJSON: () => ({ id })
      })
      const spy = vi.spyOn(PSStroke, 'fromObject').mockImplementation(
        async obj => {
          await gate
          return makeFakeStroke(obj.id)
        }
      )
      const psObj = id => ({
        id,
        type: 'PSStroke',
        left: 0,
        top: 0,
        scaleX: 1,
        scaleY: 1,
        canvasWidth: 800,
        canvasHeight: 600
      })
      const annotation = {
        time: 1.0,
        width: 800,
        height: 600,
        drawing: { objects: [psObj('ps-1'), psObj('ps-2')] }
      }
      const loading = api.loadSingleAnnotation(annotation)
      api.clearCanvas()
      release()
      await loading
      await new Promise(resolve => setTimeout(resolve))
      expect(canvas._objects).toHaveLength(0)
      spy.mockRestore()
      wrapper.unmount()
    })
  })
})
