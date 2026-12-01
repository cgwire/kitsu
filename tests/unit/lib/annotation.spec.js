import { FabricObject, Path, Rect } from 'fabric'
import { PSStroke } from 'fabricjs-psbrush'
import {
  PENCIL_WIDTHS,
  addSerialization,
  applyPencilColor,
  applyPencilWidth,
  buildReadOnlyShape,
  cloneAnnotationObject,
  findAnnotationAtTime,
  hasOpaqueFill,
  mergeAnnotationsByFrame,
  pushAddition,
  removeAddition,
  setObjectData
} from '@/lib/players/annotation'
import { Arrow } from '@/lib/players/arrowshape'
import { Eraser } from '@/lib/players/eraserbrush'

const createCanvas = () => ({
  width: 800,
  height: 600,
  freeDrawingBrush: { color: '#ff3860', width: 4 }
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
      ...obj,
      set: undefined,
      toJSON: undefined,
      serialize: undefined
    })),
    ...props
  }
  return obj
}

describe('lib/annotation', () => {
  describe('findAnnotationAtTime', () => {
    it('finds annotation at matching time', () => {
      const list = [
        { time: 1.0, drawing: {} },
        { time: 2.0, drawing: {} }
      ]
      expect(findAnnotationAtTime(list, 1.0, 0.04)).toBe(list[0])
      expect(findAnnotationAtTime(list, 2.0, 0.04)).toBe(list[1])
    })

    it('finds annotation within frame tolerance', () => {
      const list = [{ time: 1.0, drawing: {} }]
      // half-frame tolerance of 0.04 => 0.02 either side
      expect(findAnnotationAtTime(list, 1.01, 0.04)).toBe(list[0])
      expect(findAnnotationAtTime(list, 0.99, 0.04)).toBe(list[0])
    })

    it('returns null when no match', () => {
      const list = [{ time: 1.0, drawing: {} }]
      expect(findAnnotationAtTime(list, 5.0, 0.04)).toBeNull()
    })

    it('returns null for null/undefined list', () => {
      expect(findAnnotationAtTime(null, 1.0, 0.04)).toBeNull()
      expect(findAnnotationAtTime(undefined, 1.0, 0.04)).toBeNull()
    })

    it('matches the time-0 entry for pictures regardless of requested time', () => {
      const list = [
        { time: 0, drawing: {} },
        { time: 5, drawing: {} }
      ]
      expect(findAnnotationAtTime(list, 3.0, 0.04, true)).toBe(list[0])
    })

    it('returns null for pictures when there is no time-0 entry', () => {
      const list = [{ time: 5, drawing: {} }]
      expect(findAnnotationAtTime(list, 0, 0.04, true)).toBeNull()
    })
  })

  describe('addSerialization', () => {
    it('adds a serialize method to the object', () => {
      const obj = {
        id: 'obj-1',
        canvasWidth: 800,
        canvasHeight: 600,
        angle: 0,
        scale: 1,
        createdBy: 'user-1',
        toJSON: () => ({ type: 'path' })
      }
      addSerialization(obj)
      expect(typeof obj.serialize).toBe('function')
      const result = obj.serialize()
      expect(result.id).toBe('obj-1')
      expect(result.canvasWidth).toBe(800)
      expect(result.canvasHeight).toBe(600)
      expect(result.createdBy).toBe('user-1')
    })

    it('keeps the timeline hold, and drops a cleared one', () => {
      const obj = { holdFrames: 6, toJSON: () => ({ type: 'path' }) }
      addSerialization(obj)
      expect(obj.serialize().holdFrames).toBe(6)
      obj.holdFrames = 0
      expect(obj.serialize()).not.toHaveProperty('holdFrames')
    })

    it('returns the object so it can be chained', () => {
      const obj = { toJSON: () => ({}) }
      expect(addSerialization(obj)).toBe(obj)
    })

    it('serializes the eraser mask even when toJSON omits it (PSStroke case)', () => {
      const obj = {
        id: 'stroke-1',
        canvasWidth: 800,
        canvasHeight: 600,
        // toJSON drops the eraser (mirrors PSStroke's custom toObject).
        toJSON: () => ({ type: 'PSStroke' }),
        eraser: { toObject: () => ({ type: 'eraser', objects: [{ path: 'M 0 0' }] }) }
      }
      addSerialization(obj)
      const result = obj.serialize()
      expect(result.eraser).toEqual({
        type: 'eraser',
        objects: [{ path: 'M 0 0' }]
      })
    })

    it('serializes an unrevived plain mask instead of throwing', () => {
      const eraser = { type: 'eraser', objects: [{ path: 'M 0 0' }] }
      const obj = {
        id: 'stroke-2',
        toJSON: () => ({ type: 'PSStroke' }),
        eraser
      }
      addSerialization(obj)
      const result = obj.serialize()
      expect(result.eraser).toEqual(eraser)
      // Deep copy: normalizeSerializedType rewrites the emitted subtree in
      // place and the payload is stored, so it must not alias the live mask.
      expect(result.eraser).not.toBe(eraser)
      result.eraser.objects[0].path = 'mutated'
      expect(eraser.objects[0].path).toBe('M 0 0')
    })

    it('does not persist an eraser when the object has none', () => {
      const obj = {
        id: 'clean-1',
        toJSON: () => ({ type: 'path', eraser: { stale: true } })
      }
      addSerialization(obj)
      expect(obj.serialize().eraser).toBeUndefined()
    })

    it('forces nested types to the stored lowercase form (Fabric v6 PascalCase)', () => {
      const obj = {
        id: 'g1',
        canvasWidth: 800,
        canvasHeight: 600,
        // Simulate v6's toJSON(): PascalCase types, including group children.
        toJSON: () => ({
          type: 'Group',
          objects: [{ type: 'Rect' }, { type: 'IText' }]
        })
      }
      addSerialization(obj)
      const result = obj.serialize()
      expect(result.type).toBe('group')
      expect(result.objects[0].type).toBe('rect')
      expect(result.objects[1].type).toBe('i-text')
    })
  })

  describe('setObjectData', () => {
    it('sets id, canvas dimensions and createdBy on fabric-like objects', () => {
      const canvas = createCanvas()
      const obj = createSerializableObject({ id: null })
      setObjectData(obj, canvas, 'user-1')
      expect(obj.set).toHaveBeenCalledWith('id', expect.any(String))
      expect(obj.set).toHaveBeenCalledWith('canvasWidth', 800)
      expect(obj.set).toHaveBeenCalledWith('canvasHeight', 600)
      expect(obj.set).toHaveBeenCalledWith('createdBy', 'user-1')
    })

    it('handles plain objects without a set method', () => {
      const canvas = createCanvas()
      const obj = { toJSON: () => ({}) }
      setObjectData(obj, canvas, 'user-1')
      expect(obj.id).toBeDefined()
      expect(obj.canvasWidth).toBe(800)
      expect(obj.canvasHeight).toBe(600)
      expect(obj.createdBy).toBe('user-1')
    })

    it('preserves an existing id', () => {
      const canvas = createCanvas()
      const obj = createSerializableObject({ id: 'existing-id' })
      setObjectData(obj, canvas, 'user-1')
      expect(obj.id).toBe('existing-id')
    })

    it('preserves an existing createdBy', () => {
      const canvas = createCanvas()
      const obj = createSerializableObject({ createdBy: 'other-user' })
      setObjectData(obj, canvas, 'user-1')
      expect(obj.createdBy).toBe('other-user')
    })

    it('attaches a serialize method', () => {
      const canvas = createCanvas()
      const obj = createSerializableObject()
      setObjectData(obj, canvas, 'user-1')
      expect(typeof obj.serialize).toBe('function')
    })
  })

  describe('pushAddition', () => {
    it('creates a new addition entry when the slot is empty', () => {
      const obj = createSerializableObject()
      addSerialization(obj)
      const result = pushAddition([], {
        time: 1.0,
        frame: 24,
        canvasWidth: 800,
        canvasHeight: 600,
        object: obj
      })
      expect(result).toHaveLength(1)
      expect(result[0].time).toBe(1.0)
      expect(result[0].frame).toBe(24)
      expect(result[0].width).toBe(800)
      expect(result[0].height).toBe(600)
      expect(result[0].drawing.objects).toHaveLength(1)
    })

    it('appends to an existing entry at the same time', () => {
      const obj1 = createSerializableObject({ id: 'obj-1' })
      const obj2 = createSerializableObject({ id: 'obj-2' })
      addSerialization(obj1)
      addSerialization(obj2)
      let additions = []
      additions = pushAddition(additions, {
        time: 1.0,
        frame: 24,
        canvasWidth: 800,
        canvasHeight: 600,
        object: obj1
      })
      additions = pushAddition(additions, {
        time: 1.0,
        frame: 24,
        canvasWidth: 800,
        canvasHeight: 600,
        object: obj2
      })
      expect(additions).toHaveLength(1)
      expect(additions[0].drawing.objects).toHaveLength(2)
    })

    it('falls back to toJSON when serialize is not provided', () => {
      const obj = { id: 'obj-x', toJSON: () => ({ id: 'obj-x', type: 'path' }) }
      const result = pushAddition([], {
        time: 0,
        frame: 0,
        canvasWidth: 800,
        canvasHeight: 600,
        object: obj
      })
      expect(result[0].drawing.objects[0]).toEqual({
        id: 'obj-x',
        type: 'path'
      })
    })
  })

  describe('removeAddition', () => {
    it('removes the matching object id from every entry', () => {
      const obj1 = createSerializableObject({ id: 'obj-1' })
      const obj2 = createSerializableObject({ id: 'obj-2' })
      addSerialization(obj1)
      addSerialization(obj2)
      let additions = []
      additions = pushAddition(additions, {
        time: 1.0,
        frame: 24,
        canvasWidth: 800,
        canvasHeight: 600,
        object: obj1
      })
      additions = pushAddition(additions, {
        time: 1.0,
        frame: 24,
        canvasWidth: 800,
        canvasHeight: 600,
        object: obj2
      })
      const result = removeAddition(additions, 'obj-1')
      expect(result).toHaveLength(1)
      expect(result[0].drawing.objects).toHaveLength(1)
      expect(result[0].drawing.objects[0].id).toBe('obj-2')
    })

    it('drops the entry once its last object is removed', () => {
      const obj = createSerializableObject({ id: 'only' })
      addSerialization(obj)
      const additions = pushAddition([], {
        time: 1.0,
        frame: 24,
        canvasWidth: 800,
        canvasHeight: 600,
        object: obj
      })
      const result = removeAddition(additions, 'only')
      expect(result).toEqual([])
    })

    it('returns an empty array when there are no additions to start with', () => {
      expect(removeAddition([], 'whatever')).toEqual([])
    })
  })

  describe('applyPencilWidth', () => {
    it('converts pencil width names to pixel values', () => {
      const canvas = createCanvas()
      applyPencilWidth(canvas, 'big')
      expect(canvas.freeDrawingBrush.width).toBe(PENCIL_WIDTHS.big)
      applyPencilWidth(canvas, 'medium')
      expect(canvas.freeDrawingBrush.width).toBe(PENCIL_WIDTHS.medium)
      applyPencilWidth(canvas, 'small')
      expect(canvas.freeDrawingBrush.width).toBe(PENCIL_WIDTHS.small)
    })

    it('accepts a raw numeric value', () => {
      const canvas = createCanvas()
      applyPencilWidth(canvas, 7)
      expect(canvas.freeDrawingBrush.width).toBe(7)
    })

    it('does nothing without a canvas or a brush', () => {
      expect(() => applyPencilWidth(null, 'big')).not.toThrow()
      expect(() => applyPencilWidth(undefined, 'big')).not.toThrow()
      expect(() => applyPencilWidth({ width: 0, height: 0 }, 'big')).not.toThrow()
    })

    it('does nothing for unknown width names', () => {
      const canvas = createCanvas()
      const before = canvas.freeDrawingBrush.width
      applyPencilWidth(canvas, 'huge')
      expect(canvas.freeDrawingBrush.width).toBe(before)
    })
  })

  describe('applyPencilColor', () => {
    it('updates the brush color', () => {
      const canvas = createCanvas()
      applyPencilColor(canvas, '#00ff00')
      expect(canvas.freeDrawingBrush.color).toBe('#00ff00')
    })

    it('does nothing without a canvas or a brush', () => {
      expect(() => applyPencilColor(null, '#000')).not.toThrow()
      expect(() => applyPencilColor({ width: 0, height: 0 }, '#000')).not.toThrow()
    })
  })

  describe('eraser object support installation', () => {
    it('installs eraser support on FabricObject at import time', () => {
      expect(FabricObject.prototype.erasable).toBe(true)
      expect(typeof FabricObject.prototype._drawClipPath).toBe('function')
    })
  })

  describe('buildReadOnlyShape — eraser selectivity', () => {
    const fakeCanvas = { width: 800, height: 600 }
    const annotation = { width: 800, height: 600 }

    // fabric.Text internally calls getContext('2d') to measure text.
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

    it('builds a shape from a Fabric v6 PascalCase type', async () => {
      const rect = await buildReadOnlyShape(
        annotation,
        {
          type: 'Rect',
          left: 0,
          top: 0,
          width: 50,
          height: 50,
          scaleX: 1,
          scaleY: 1,
          angle: 0,
          canvasWidth: 800,
          canvasHeight: 600,
          id: 'v6-rect'
        },
        fakeCanvas
      )
      expect(rect).not.toBeNull()

      const text = await buildReadOnlyShape(
        annotation,
        {
          type: 'IText',
          text: 'hi',
          left: 0,
          top: 0,
          width: 10,
          height: 10,
          scaleX: 1,
          scaleY: 1,
          angle: 0,
          textAlign: 'left',
          canvasWidth: 800,
          canvasHeight: 600,
          id: 'v6-text'
        },
        fakeCanvas
      )
      expect(text).not.toBeNull()
      expect(text.text).toBe('hi')
    })

    it('text shape has erasable === false', async () => {
      const obj = {
        type: 'i-text',
        text: 'hello',
        left: 10,
        top: 20,
        width: 100,
        height: 30,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        textAlign: 'left',
        canvasWidth: 800,
        canvasHeight: 600,
        id: 'txt-1'
      }
      const shape = await buildReadOnlyShape(annotation, obj, fakeCanvas)
      expect(shape).not.toBeNull()
      expect(shape.erasable).toBe(false)
    })

    it('non-text shape does NOT have erasable === false (defaults to true via prototype)', async () => {
      const obj = {
        type: 'rect',
        left: 0,
        top: 0,
        width: 50,
        height: 50,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        canvasWidth: 800,
        canvasHeight: 600,
        id: 'rect-1'
      }
      const shape = await buildReadOnlyShape(annotation, obj, fakeCanvas)
      expect(shape).not.toBeNull()
      expect(shape.erasable).not.toBe(false)
    })

    it('revives a serialized eraser mask onto the shape', async () => {
      const obj = {
        type: 'rect',
        left: 0,
        top: 0,
        width: 50,
        height: 50,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        canvasWidth: 800,
        canvasHeight: 600,
        id: 'rect-erased',
        eraser: { type: 'eraser', objects: [{ path: 'M 0 0 L 5 5' }] }
      }
      const shape = await buildReadOnlyShape(annotation, obj, fakeCanvas)
      expect(shape.eraser).toBeInstanceOf(Eraser)
      expect(shape.eraser.getObjects()).toHaveLength(1)
    })

    it('leaves shapes without a serialized eraser untouched', async () => {
      const obj = {
        type: 'rect',
        left: 0,
        top: 0,
        width: 50,
        height: 50,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        canvasWidth: 800,
        canvasHeight: 600,
        id: 'rect-clean'
      }
      const shape = await buildReadOnlyShape(annotation, obj, fakeCanvas)
      expect(shape.eraser).toBeUndefined()
    })

    it('a filled shape (whiteboard sticker) is non-erasable', async () => {
      const obj = {
        type: 'rect',
        left: 0,
        top: 0,
        width: 50,
        height: 50,
        scaleX: 1,
        scaleY: 1,
        angle: 0,
        canvasWidth: 800,
        canvasHeight: 600,
        id: 'whiteboard-1',
        fill: 'rgba(255, 255, 255, 0.7)'
      }
      const shape = await buildReadOnlyShape(annotation, obj, fakeCanvas)
      expect(shape.erasable).toBe(false)
    })
  })

  describe('hasOpaqueFill', () => {
    it('treats the whiteboard fill and solid colours as opaque', () => {
      expect(hasOpaqueFill('rgba(255, 255, 255, 0.7)')).toBe(true)
      expect(hasOpaqueFill('#ffffff')).toBe(true)
      expect(hasOpaqueFill('white')).toBe(true)
      expect(hasOpaqueFill('rgb(0, 0, 0)')).toBe(true)
    })

    it('treats transparent / empty / fully-transparent fills as not opaque', () => {
      expect(hasOpaqueFill('transparent')).toBe(false)
      expect(hasOpaqueFill(undefined)).toBe(false)
      expect(hasOpaqueFill(null)).toBe(false)
      expect(hasOpaqueFill('')).toBe(false)
      expect(hasOpaqueFill('rgba(0, 0, 0, 0)')).toBe(false)
    })
  })

  describe('mergeAnnotationsByFrame', () => {
    it('merges legacy and grid entries that land on the same frame', () => {
      // Same logical frame stored twice: a legacy entry with an unrounded
      // time and a current entry on the roundToFrame grid (25fps → 0.04).
      const annotations = [
        { time: 0.6, frame: 16, drawing: { objects: [{ id: 'new-1' }] } },
        {
          time: 0.616,
          frame: '017',
          drawing: { objects: [{ id: 'old-1' }, { id: 'old-2' }] }
        }
      ]
      const merged = mergeAnnotationsByFrame(annotations, 25)
      expect(merged).toHaveLength(1)
      expect(merged[0].time).toBe(0.6)
      expect(merged[0].drawing.objects.map(o => o.id)).toEqual([
        'new-1',
        'old-1',
        'old-2'
      ])
    })

    // Zou finds an entry by the time it stored: an edit of the merged entry
    // must reach each of them.
    it('keeps the stored times that are off the frame grid', () => {
      const annotations = [
        { time: 0.6, drawing: { objects: [{ id: 'new-1' }] } },
        { time: 0.616, drawing: { objects: [{ id: 'old-1' }] } },
        { time: 0.8, drawing: { objects: [{ id: 'new-2' }] } }
      ]
      const merged = mergeAnnotationsByFrame(annotations, 25)
      expect(merged[0].legacyTimes).toEqual([0.616])
      expect(merged[1].legacyTimes).toBeUndefined()
      // A second merge, of the list the store got back, keeps them.
      expect(mergeAnnotationsByFrame(merged, 25)[0].legacyTimes).toEqual([
        0.616
      ])
    })

    it('deduplicates objects sharing the same id across entries', () => {
      const annotations = [
        { time: 0.6, drawing: { objects: [{ id: 'a' }] } },
        { time: 0.616, drawing: { objects: [{ id: 'a' }, { id: 'b' }] } }
      ]
      const merged = mergeAnnotationsByFrame(annotations, 25)
      expect(merged[0].drawing.objects.map(o => o.id)).toEqual(['a', 'b'])
    })

    it('keeps entries from distinct frames separate', () => {
      const annotations = [
        { time: 0.6, drawing: { objects: [{ id: 'a' }] } },
        { time: 0.88, drawing: { objects: [{ id: 'b' }] } }
      ]
      const merged = mergeAnnotationsByFrame(annotations, 25)
      expect(merged).toHaveLength(2)
    })

    it('does not mutate the input entries', () => {
      const annotations = [
        { time: 0.6, drawing: { objects: [{ id: 'a' }] } },
        { time: 0.616, drawing: { objects: [{ id: 'b' }] } }
      ]
      mergeAnnotationsByFrame(annotations, 25)
      expect(annotations[0].drawing.objects).toHaveLength(1)
      expect(annotations[1].time).toBe(0.616)
    })

    it('tolerates entries without drawings and falsy fps', () => {
      const annotations = [{ time: 0.6 }, { time: 0.616, drawing: {} }]
      expect(mergeAnnotationsByFrame(annotations, 25)).toHaveLength(1)
      expect(mergeAnnotationsByFrame(annotations, 0)).toEqual(annotations)
      expect(mergeAnnotationsByFrame(null, 25)).toEqual([])
    })
  })

  describe('fabric v7 origin default', () => {
    it('keeps left/top as the default origin for shapes', () => {
      // Importing the annotation lib runs its module-init side effects.
      const r = new Rect({ left: 10, top: 20, width: 30, height: 40 })
      expect(r.originX).toBe('left')
      expect(r.originY).toBe('top')
    })
  })

  describe('cloneAnnotationObject', () => {
    const makeEraser = () =>
      new Eraser([new Path('M 0 0 L 10 10', { left: 1, top: 2 })], {
        width: 20,
        height: 20
      })

    const makeStroke = () =>
      new PSStroke(
        [
          { x: 0, y: 0, pressure: 0.5 },
          { x: 5, y: 5, pressure: 0.5 }
        ],
        { left: 0, top: 0 }
      )

    // fabric's clone() is toObject() + fromObject(); PSStroke and Arrow both
    // override fromObject and so miss fabric's generic re-enlivening.
    it('gives a pasted stroke a real Eraser, not the serialized mask', async () => {
      const source = makeStroke()
      source.eraser = makeEraser()
      const clone = await cloneAnnotationObject(source)
      expect(clone.eraser).toBeInstanceOf(Eraser)
      expect(clone.eraser.getObjects()).toHaveLength(1)
      expect(clone.eraser).not.toBe(source.eraser)
    })

    it('gives a pasted arrow a real Eraser too', async () => {
      const source = new Arrow([0, 0, 10, 10], {
        stroke: '#f00',
        strokeWidth: 4,
        fill: 'transparent'
      })
      source.eraser = makeEraser()
      const clone = await cloneAnnotationObject(source)
      expect(clone.eraser).toBeInstanceOf(Eraser)
      expect(clone.eraser.getObjects()).toHaveLength(1)
    })

    it('leaves a clone without a mask when the source has none', async () => {
      const clone = await cloneAnnotationObject(makeStroke())
      expect(clone.eraser).toBeUndefined()
    })

    it('heals a source that still carries an unrevived mask', async () => {
      const source = makeStroke()
      source.eraser = makeEraser().toObject()
      const clone = await cloneAnnotationObject(source)
      expect(clone.eraser).toBeInstanceOf(Eraser)
    })

    it('survives a malformed stored mask instead of leaving it unrevived', async () => {
      const source = makeStroke()
      source.eraser = { type: 'eraser', objects: [null, { path: 'M 0 0' }] }
      const clone = await cloneAnnotationObject(source)
      expect(clone.eraser).toBeInstanceOf(Eraser)
      expect(clone.eraser.getObjects()).toHaveLength(1)
    })

    it('survives a mask whose objects is not an array', async () => {
      const source = makeStroke()
      source.eraser = { type: 'eraser', objects: 'nope' }
      const clone = await cloneAnnotationObject(source)
      expect(clone.eraser).toBeInstanceOf(Eraser)
      expect(clone.eraser.getObjects()).toHaveLength(0)
    })

    // fabric's toObject() drops these, so a bare clone() came back selectable
    // even when the source was locked for an artist.
    it('carries the interaction flags over so a copy is never more permissive', async () => {
      const source = makeStroke()
      source.set('selectable', false)
      source.set('evented', false)
      source.set('editable', false)
      const clone = await cloneAnnotationObject(source)
      expect(clone.selectable).toBe(false)
      expect(clone.evented).toBe(false)
      expect(clone.editable).toBe(false)
    })

    it('leaves an unlocked source unlocked', async () => {
      const source = makeStroke()
      source.set('selectable', true)
      source.set('evented', true)
      const clone = await cloneAnnotationObject(source)
      expect(clone.selectable).toBe(true)
      expect(clone.evented).toBe(true)
    })

    // The whole point: the pasted copy must survive a save.
    it('produces a clone that serializes without throwing', async () => {
      const source = makeStroke()
      source.eraser = makeEraser()
      const clone = await cloneAnnotationObject(source)
      addSerialization(clone)
      expect(() => clone.serialize()).not.toThrow()
      expect(clone.serialize().eraser.objects).toHaveLength(1)
    })
  })

  describe('Arrow', () => {
    it('exposes a static type so Fabric v6 toObject serializes it as "arrow"', () => {
      // Arrow extends fabric.Line; without its own static type, v6's
      // toObject() would read Line's static type and serialize it as "line".
      expect(Arrow.type).toBe('arrow')
    })
  })
})
