// @vitest-environment node

import { describe, it, expect, vi, beforeAll } from 'vitest'

vi.mock('fabric', () => {
  class FakeLayoutManager {
    constructor(strategy) { this.strategy = strategy }
    subscribeTargets() {}
  }
  class FakeFixedLayout {
    shouldPerformLayout({ type }) { return type === 'initialization' }
  }
  class FakeGroup {
    constructor(objects = [], opts = {}) {
      this._objects = [...objects]
      Object.assign(this, opts)
      objects.forEach(o => this._enterGroup(o))
      const strategy = opts.layoutManager?.strategy
      if (objects.length && strategy?.shouldPerformLayout?.({ type: 'initialization' }) !== false) {
        this._objects.forEach(o => { o.left = 0; o.top = 0 })
      }
    }
    // Mirror v6: instance `type` is a getter off the static; the setter is a
    // deprecated no-op (so `this.type =` / Object.assign({type}) don't throw).
    get type() { return this.constructor.type }
    set type(_) {}
    getObjects() { return this._objects }
    add(o) {
      this._objects.push(o)
      this._enterGroup(o)
      return this
    }
    _enterGroup(o) { o.group = this; o.parent = this }
    set(props) { Object.assign(this, props); return this }
    drawObject() {}
  }
  class FakePath {
    constructor(pathData, opts = {}) { this.path = pathData; Object.assign(this, opts) }
    set(props) { Object.assign(this, props); return this }
    calcTransformMatrix() { return [1, 0, 0, 1, 0, 0] }
    toObject() { return { type: 'path', ...this } }
    setCoords() {}
  }
  class FakePencilBrush {
    constructor(canvas) { this.canvas = canvas; this.color = '#000'; this.width = 4 }
    createPath(d) { return new FakePath(d, { fill: null, stroke: this.color, strokeWidth: this.width }) }
    onMouseUp() { return false }
    convertPointsToSVGPath() { return 'M 0 0 L 10 10' }
    decimatePoints(points) { return points }
  }
  const ObjectProto = {
    _getCacheCanvasDimensions() { return { width: 102, height: 52, zoomX: 0.5, zoomY: 0.5, x: 100, y: 50 } },
    _drawClipPath(ctx, clipPath, s) { (this._clipCalls ||= []).push({ ctx, clipPath, s }); this._lastClip = clipPath },
    needsItsOwnCache() { return false },
    toObject(extra = []) { return { type: 'mock', extra } },
    _getNonTransformedDimensions() { return { x: 10, y: 20 } },
    cacheProperties: [],
    stateProperties: []
  }
  function FakeObject() {}
  FakeObject.prototype = ObjectProto
  const fakeUtil = {
    joinPath: d => d,
    invertTransform: (m) => m,
    multiplyTransformMatrices: () => [1, 0, 0, 1, 0, 0],
    applyTransformToObject: () => {}
  }
  const fakeClassRegistry = {
    setClass: () => {}
  }
  return {
    // Named exports (v6 style)
    FabricObject: FakeObject,
    Group: FakeGroup,
    Path: FakePath,
    PencilBrush: FakePencilBrush,
    FixedLayout: FakeFixedLayout,
    LayoutManager: FakeLayoutManager,
    util: fakeUtil,
    classRegistry: fakeClassRegistry
  }
})

const { Eraser, EraserBrush, installEraserObjectSupport } = await import('@/lib/players/eraserbrush')
import { FabricObject, FixedLayout } from 'fabric'

describe('Eraser — class contract', () => {
  it('exposes a static type so Fabric v6 toObject serializes it as "eraser"', () => {
    // Without a static type, v6's toObject() would read the parent Group's
    // static type and serialize the mask as "group".
    expect(Eraser.type).toBe('eraser')
  })

  it('revives serialized mask paths without running group layout', async () => {
    const eraser = await Eraser.fromObject({
      objects: [{ type: 'path', path: 'M 0 0 L 10 0', left: 50, top: 0 }]
    })

    expect(eraser.getObjects()[0].left).toBe(50)
  })
})

describe('EraserBrush — core', () => {
  it('createPath produces a destination-out path', () => {
    const brush = new EraserBrush({})
    const path = brush.createPath('M 0 0 L 10 10')
    expect(path.globalCompositeOperation).toBe('destination-out')
    expect(path.stroke).toBe('#000')
  })

  it('needsFullRender returns true (live destination-out preview)', () => {
    expect(new EraserBrush({}).needsFullRender()).toBe(true)
  })

  it('exposes a PSBrush-shaped pressureManager stub', () => {
    const b = new EraserBrush({})
    expect(typeof b.pressureManager.fallback).toBe('number')
    expect(typeof b.pressureManager.onMouseDown).toBe('function')
    expect(typeof b.pressureManager.onMouseMove).toBe('function')
    expect(typeof b.pressureManager.onMouseUp).toBe('function')
  })

  it('onMouseUp returns the parent boolean unchanged on the happy path', () => {
    const b = new EraserBrush({})
    expect(b.onMouseUp({ e: {} })).toBe(false)
  })

  it('onMouseUp swallows downstream exceptions and returns false', () => {
    const b = new EraserBrush({})
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    // Force the parent onMouseUp to throw for this one call.
    const ParentProto = Object.getPrototypeOf(EraserBrush.prototype)
    const orig = ParentProto.onMouseUp
    ParentProto.onMouseUp = () => { throw new Error('boom') }
    expect(b.onMouseUp({ e: {} })).toBe(false)
    expect(spy).toHaveBeenCalled()
    ParentProto.onMouseUp = orig
    spy.mockRestore()
  })
})

describe('Eraser', () => {
  it('is a no-layout, center-origin group of type eraser', () => {
    const eraser = new Eraser()
    expect(eraser.type).toBe('eraser')
    expect(eraser.originX).toBe('center')
    expect(eraser.originY).toBe('center')
    // In v6 the layout is encoded in layoutManager, not a `layout` string
    expect(eraser.layoutManager).toBeDefined()
  })

  it('ignores a serialized layoutManager and builds its own no-layout one', () => {
    // The serialized eraser carries a plain layoutManager (no performLayout);
    // spreading it over our real one crashed groupInit. Ours must win.
    const eraser = new Eraser([], { layoutManager: { bogus: true } })
    expect(eraser.layoutManager.bogus).toBeUndefined()
    expect(eraser.layoutManager.strategy).toBeInstanceOf(FixedLayout)
    expect(eraser.layoutManager.strategy.shouldPerformLayout()).toBe(false)
  })

  it('fromObject revives child paths directly as Path (no enlivenObjects)', async () => {
    const obj = { width: 100, height: 50, objects: [{ path: 'M 0 0 L 5 5', stroke: '#000' }] }
    const eraser = await Eraser.fromObject(obj)
    expect(eraser.getObjects()).toHaveLength(1)
    expect(eraser.getObjects()[0].path).toBe('M 0 0 L 5 5')
    expect(eraser.width).toBe(100)
  })

  it('drawObject fills a centered black rect covering the eraser bounds', () => {
    const eraser = new Eraser([], { width: 100, height: 50 })
    const calls = []
    const ctx = {
      save: () => calls.push('save'),
      restore: () => calls.push('restore'),
      fillRect: (...args) => calls.push(['fillRect', ...args]),
      fillStyle: null
    }
    eraser.drawObject(ctx)
    expect(calls).toContainEqual(['fillRect', -50, -25, 100, 50])
    expect(calls[0]).toBe('save')
    expect(calls[calls.length - 1]).toBe('restore')
  })
})

describe('EraserBrush._addPathToObjectEraser', () => {
  const makeObj = () => ({
    erasable: true,
    eraser: undefined,
    group: undefined,
    calcTransformMatrix: () => [1, 0, 0, 1, 0, 0],
    set: vi.fn(),
    fire: vi.fn()
  })

  it('creates an Eraser on the object and adds the (cloned, local-space) path', async () => {
    const brush = new EraserBrush({})
    const obj = makeObj()
    const path = brush.createPath('M 0 0 L 10 0')
    const context = { targets: [], subTargets: [] }
    await brush._addPathToObjectEraser(obj, path, context)
    expect(obj.eraser).toBeDefined()
    expect(obj.eraser.getObjects()).toHaveLength(1)
    expect(obj.eraser.getObjects()[0].group).toBe(obj.eraser)
    expect(obj.eraser.getObjects()[0].parent).toBe(obj.eraser)
    expect(obj.set).toHaveBeenCalledWith('dirty', true)
    expect(obj.fire).toHaveBeenCalledWith('erasing:end', expect.any(Object))
    expect(context.targets).toContain(obj)
  })

  it('reuses an existing eraser on a second pass', async () => {
    const brush = new EraserBrush({})
    const obj = makeObj()
    const p1 = brush.createPath('M 0 0 L 1 0')
    const p2 = brush.createPath('M 0 0 L 2 0')
    const ctx = { targets: [], subTargets: [] }
    await brush._addPathToObjectEraser(obj, p1, ctx)
    await brush._addPathToObjectEraser(obj, p2, ctx)
    expect(obj.eraser.getObjects()).toHaveLength(2)
  })

  // Erasing a pasted object again used to call add() on a plain object; the
  // throw escaped onMouseUp and cancelled erasing:end for every other target.
  it('rebuilds an unrevived mask instead of adding onto a plain object', () => {
    const brush = new EraserBrush({})
    const obj = makeObj()
    obj.eraser = { type: 'eraser', objects: [{ type: 'path', path: 'M 0 0 L 1 0' }] }
    const path = brush.createPath('M 0 0 L 2 0')
    const ctx = { targets: [], subTargets: [] }

    expect(brush._addPathToObjectEraser(obj, path, ctx)).toBeDefined()

    expect(obj.eraser).toBeInstanceOf(Eraser)
    expect(obj.eraser.getObjects()).toHaveLength(2)
    expect(ctx.targets).toContain(obj)
  })

  it('appends to a revived eraser without shifting existing mask paths', async () => {
    const brush = new EraserBrush({})
    const obj = makeObj()
    obj.eraser = await Eraser.fromObject({
      objects: [{ type: 'path', path: 'M 0 0 L 10 0', left: 50, top: 0 }]
    })
    const path = brush.createPath('M 0 0 L 2 0')

    await brush._addPathToObjectEraser(obj, path)

    expect(obj.eraser.getObjects()).toHaveLength(2)
    expect(obj.eraser.getObjects()[0].left).toBe(50)
  })

  it('routes grouped objects to subTargets', async () => {
    const brush = new EraserBrush({})
    const obj = makeObj()
    obj.group = {}
    const path = brush.createPath('M 0 0 L 1 0')
    const ctx = { targets: [], subTargets: [] }
    await brush._addPathToObjectEraser(obj, path, ctx)
    expect(ctx.subTargets).toContain(obj)
    expect(ctx.targets).not.toContain(obj)
  })

  it('still erases when no context is provided', async () => {
    const brush = new EraserBrush({})
    const obj = makeObj()
    const path = brush.createPath('M 0 0 L 1 0')
    await brush._addPathToObjectEraser(obj, path)
    expect(obj.eraser.getObjects()).toHaveLength(1)
    expect(obj.set).toHaveBeenCalledWith('dirty', true)
  })
})

describe('EraserBrush._finalizeAndAddPath', () => {
  const makeErasable = erasable => ({
    erasable,
    eraser: undefined,
    group: undefined,
    intersectsWithObject: () => true,
    calcTransformMatrix: () => [1, 0, 0, 1, 0, 0],
    set: vi.fn(),
    fire: vi.fn()
  })

  const makeCanvas = objects => {
    const fired = []
    return {
      _objects: objects,
      contextTop: { closePath: () => {} },
      clearContext: () => {},
      requestRenderAll: () => {},
      getContext: () => ({}),
      fire: (name, data) => fired.push({ name, data }),
      _fired: fired
    }
  }

  it('erases intersected erasable objects and fires erasing:end with targets', async () => {
    const erasable = makeErasable(true)
    const text = makeErasable(false)
    const canvas = makeCanvas([erasable, text])
    const brush = new EraserBrush(canvas)
    brush._points = [{ x: 0, y: 0 }, { x: 10, y: 10 }]
    await brush._finalizeAndAddPath()
    const end = canvas._fired.find(f => f.name === 'erasing:end')
    expect(end).toBeDefined()
    expect(end.data.targets).toContain(erasable)
    expect(end.data.targets).not.toContain(text)
    expect(erasable.eraser).toBeDefined()
    expect(text.eraser).toBeUndefined()
    expect(end.data.path).toBeDefined()
  })

  // The player may show another preview or frame right after the release, and
  // saves the erasing on the one it shows.
  it('is done erasing when it returns', () => {
    const erasable = makeErasable(true)
    const canvas = makeCanvas([erasable])
    const brush = new EraserBrush(canvas)
    brush._points = [{ x: 0, y: 0 }, { x: 10, y: 10 }]

    brush._finalizeAndAddPath()

    expect(erasable.eraser.getObjects()).toHaveLength(1)
    expect(canvas._fired.map(({ name }) => name)).toEqual([
      'before:path:created',
      'erasing:end'
    ])
  })

  it('fires a bare erasing:end and creates no path when there are too few points', async () => {
    const obj = makeErasable(true)
    const canvas = makeCanvas([obj])
    const brush = new EraserBrush(canvas)
    brush._points = [{ x: 0, y: 0 }] // only one point
    await brush._finalizeAndAddPath()
    const end = canvas._fired.find(f => f.name === 'erasing:end')
    expect(end).toBeDefined()
    expect(end.data).toBeUndefined() // bare fire, no context/path
    expect(obj.eraser).toBeUndefined()
  })
})

describe('installEraserObjectSupport', () => {
  beforeAll(() => installEraserObjectSupport())

  it('defaults erasable=true and eraser=undefined on the prototype', () => {
    expect(FabricObject.prototype.erasable).toBe(true)
    expect(FabricObject.prototype.eraser).toBeUndefined()
  })

  it('needsItsOwnCache becomes true when an eraser is present', () => {
    const o = Object.create(FabricObject.prototype)
    expect(o.needsItsOwnCache()).toBe(false)
    o.eraser = {}
    expect(o.needsItsOwnCache()).toBe(true)
  })

  it('renders erased object caches at no less than authored resolution', () => {
    const o = Object.create(FabricObject.prototype)
    expect(o._getCacheCanvasDimensions()).toEqual({
      width: 102,
      height: 52,
      zoomX: 0.5,
      zoomY: 0.5,
      x: 100,
      y: 50
    })

    o.eraser = {}
    expect(o._getCacheCanvasDimensions()).toEqual({
      width: 202,
      height: 102,
      zoomX: 1,
      zoomY: 1,
      x: 200,
      y: 100
    })
  })

  it('toObject includes the serialized eraser when present', () => {
    const o = Object.create(FabricObject.prototype)
    o.eraser = { toObject: () => ({ type: 'eraser', objects: [] }) }
    expect(o.toObject().eraser).toEqual({ type: 'eraser', objects: [] })
  })

  it('toObject omits eraser when absent', () => {
    const o = Object.create(FabricObject.prototype)
    expect(o.toObject().eraser).toBeUndefined()
  })

  // A cloned PSStroke/Arrow carries the plain serialized mask, not an Eraser.
  it('toObject emits an unrevived plain mask instead of throwing', () => {
    const o = Object.create(FabricObject.prototype)
    o.eraser = { type: 'eraser', objects: [{ path: 'M 0 0' }] }
    expect(() => o.toObject()).not.toThrow()
    expect(o.toObject().eraser).toEqual({
      type: 'eraser',
      objects: [{ path: 'M 0 0' }]
    })
  })

  it('toObject deep-copies an unrevived mask so callers cannot mutate it', () => {
    const o = Object.create(FabricObject.prototype)
    o.eraser = { type: 'eraser', objects: [{ path: 'M 0 0' }] }
    const emitted = o.toObject().eraser
    expect(emitted).not.toBe(o.eraser)
    emitted.objects[0].path = 'mutated'
    expect(o.eraser.objects[0].path).toBe('M 0 0')
  })

  it('_drawClipPath syncs eraser dimensions and delegates to base _drawClipPath', () => {
    const o = Object.create(FabricObject.prototype)
    o._getNonTransformedDimensions = () => ({ x: 30, y: 40 })
    o.eraser = { type: 'eraser', set: props => { o._eraserSet = props } }
    o._drawClipPath({ tag: 'ctx' }, { tag: 'normalClip' })
    // eraser dimensions were synced to the object size
    expect(o._eraserSet).toEqual({ width: 30, height: 40 })
    // base _drawClipPath was called twice: last call was for the eraser itself
    expect(o._lastClip).toBe(o.eraser)
  })

  it('skips a plain (non-revived) eraser mask instead of crashing on .set', () => {
    // A reloaded object can briefly carry the plain serialized eraser
    // ({type:'eraser', ...}) before reviveObjectEraser swaps in a real Eraser.
    // A plain mask has no .set and is not renderable, so _drawClipPath must
    // skip it (it re-renders once revived) rather than throw.
    const o = Object.create(FabricObject.prototype)
    o._getNonTransformedDimensions = () => ({ x: 10, y: 10 })
    o.eraser = { type: 'eraser', objects: [] } // plain, no .set
    expect(() => o._drawClipPath({ tag: 'ctx' }, null, {})).not.toThrow()
    expect(o._clipCalls.some(c => c.clipPath === o.eraser)).toBe(false)
  })

  it('forwards the v6 cache-context (3rd arg) to base _drawClipPath for clip and eraser', () => {
    // v6 _drawClipPath(ctx, clipPath, s) needs `s` (the cache layer context):
    // createClipPathLayer(clipPath, s) reads s.width. Dropping it crashed
    // rendering with "can't access property width, t is undefined".
    const o = Object.create(FabricObject.prototype)
    o._getNonTransformedDimensions = () => ({ x: 10, y: 10 })
    o.eraser = { type: 'eraser', set: () => {} }
    const s = { width: 100, height: 80 }
    o._drawClipPath({ tag: 'ctx' }, { tag: 'clip' }, s)
    expect(o._clipCalls).toHaveLength(2)
    expect(o._clipCalls.every(c => c.s === s)).toBe(true)
  })

  it('is idempotent (double install does not double-wrap)', () => {
    installEraserObjectSupport()
    const o = Object.create(FabricObject.prototype)
    o.eraser = { toObject: () => ({ ok: true }) }
    expect(o.toObject().eraser).toEqual({ ok: true })
    expect(FabricObject.prototype.cacheProperties.filter(p => p === 'eraser')).toHaveLength(1)
  })
})
