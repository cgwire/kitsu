import { Point, Rect } from 'fabric'
import { computed } from 'vue'

import { CURSOR_PENCIL } from '@/composables/players/annotationCursor'
import { useSharedAnnotationCanvas } from '@/composables/players/sharedAnnotation'
import { buildReadOnlyShape } from '@/lib/players/annotation'

const STROKE = [
  [10, 20],
  [30, 40],
  [50, 60]
]

const FAST_MOVES = [
  [20, 20],
  [120, 20],
  [220, 20],
  [320, 20]
]

// The guest canvas listens to pointer events, as the studio one does.
const pointerOf = (pointerType, pointerId) => (type, x, y) =>
  new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    buttons: type === 'pointerup' ? 0 : 1,
    clientX: x,
    clientY: y,
    isPrimary: true,
    pointerId,
    pointerType
  })
const mouse = pointerOf('mouse', 1)
const pen = pointerOf('pen', 2)
const finger = pointerOf('touch', 3)

// Once the button is down, fabric listens on the document: the events bubble
// there since the canvas is attached.
const drag = (canvas, points) => {
  const element = canvas.upperCanvasEl
  element.dispatchEvent(mouse('pointerdown', ...points[0]))
  points
    .slice(1)
    .forEach(([x, y]) => element.dispatchEvent(mouse('pointermove', x, y)))
  element.dispatchEvent(mouse('pointerup', ...points.at(-1)))
}

// What a canvas hands its brush. A pen and a mouse at once reach the brush
// through these calls only.
const brushEvent = (pointerType, type, x, y) => ({
  e: new PointerEvent(type, { pointerType, clientX: x, clientY: y }),
  pointer: new Point(x, y)
})

describe('useSharedAnnotationCanvas', () => {
  let annotation = null
  let element = null

  const openCanvas = (options = { width: 400, height: 300 }) =>
    annotation.setup(element, options)

  const openDrawingCanvas = () => {
    const canvas = openCanvas()
    annotation.setDrawingMode(true)
    return canvas
  }

  const drawStroke = canvas => drag(canvas, STROKE)

  const drawShape = (canvas, tool, points) => {
    annotation.setTool(tool)
    drag(canvas, points)
  }

  const onlyObject = () => {
    const { additions } = annotation.getDiff()
    expect(additions).toHaveLength(1)
    expect(additions[0].drawing.objects).toHaveLength(1)
    return additions[0].drawing.objects[0]
  }

  // The brush doubles the first point of a stroke.
  const lastPoints = () =>
    onlyObject()
      .strokePoints.slice(-3)
      .map(({ x, y }) => [x, y])

  const diffIds = () =>
    annotation
      .getDiff()
      .additions.flatMap(entry => entry.drawing.objects.map(({ id }) => id))

  // What the overlay does on a resize or a frame step: it keeps the unsaved
  // diff through a wipe of the canvas, then repaints it.
  const rerender = async canvas => {
    const { additions } = annotation.getDiff()
    annotation.reset()
    const rebuilt = await Promise.all(
      additions.flatMap(entry =>
        entry.drawing.objects.map(object =>
          buildReadOnlyShape(entry, object, canvas)
        )
      )
    )
    rebuilt.forEach(shape => canvas.add(shape))
    annotation.restoreUnsaved(additions, rebuilt)
  }

  beforeEach(() => {
    annotation = useSharedAnnotationCanvas()
    element = document.createElement('canvas')
    document.body.appendChild(element)
  })

  afterEach(() => {
    annotation.dispose()
    document.body.replaceChildren()
    vi.useRealTimers()
  })

  describe('setup', () => {
    it('opens a canvas of the asked size, out of drawing mode', () => {
      const canvas = openCanvas({ width: 640, height: 360 })

      expect(annotation.getCanvas()).toBe(canvas)
      expect([canvas.width, canvas.height]).toEqual([640, 360])
      expect(canvas.isDrawingMode).toBe(false)
      expect(canvas.skipTargetFind).toBe(true)
      expect(canvas.selection).toBe(false)
    })

    it.each([
      ['no options', undefined],
      ['empty options', {}]
    ])('opens a 1 x 1 canvas with %s', (_, options) => {
      const canvas = annotation.setup(element, options)

      expect([canvas.width, canvas.height]).toEqual([1, 1])
    })

    it('hands the brush the default pencil, with round ends', () => {
      const brush = openCanvas().freeDrawingBrush

      expect(brush.color).toBe('#ff3860')
      expect(brush.width).toBe(10)
      expect(brush.strokeLineCap).toBe('round')
      expect(brush.strokeLineJoin).toBe('round')
      expect(brush.pressureManager.fallback).toBe(0.8)
    })

    it('hands the brush the pencil chosen before the canvas exists', () => {
      annotation.setColor('#00ff00')
      annotation.setWidth('small')

      const brush = openCanvas().freeDrawingBrush

      expect(brush.color).toBe('#00ff00')
      expect(brush.width).toBe(2)
    })

    it('resizes the canvas', () => {
      const canvas = openCanvas()

      annotation.setCanvasSize(800, 450)

      expect([canvas.width, canvas.height]).toEqual([800, 450])
    })

    // The overlay watchers fire before its canvas is mounted.
    it('takes every call before the canvas exists', () => {
      annotation.setDrawingMode(true)
      annotation.setTool('circle')
      annotation.setCanvasSize(800, 450)
      annotation.setColor('#00ff00')
      annotation.setWidth('small')
      annotation.undo()
      annotation.clearLocal()
      annotation.reset()
      annotation.dispose()

      expect(annotation.getCanvas()).toBeNull()
      expect(annotation.hasChanges()).toBe(false)
      expect(annotation.isDrawing.value).toBe(true)
      expect(annotation.currentTool.value).toBe('circle')
      expect(annotation.pencilColor.value).toBe('#00ff00')
      expect(annotation.pencilWidth.value).toBe('small')
    })
  })

  describe('tools', () => {
    const cursorOf = canvas => [
      canvas.freeDrawingCursor,
      canvas.defaultCursor,
      canvas.hoverCursor
    ]

    it.each([
      [false, 'pen', false, 'default'],
      [false, 'rectangle', false, 'default'],
      [true, 'pen', true, CURSOR_PENCIL],
      [true, 'rectangle', false, 'crosshair'],
      [true, 'circle', false, 'crosshair'],
      [true, 'arrow', false, 'crosshair']
    ])(
      'with drawing %s and the %s tool, sets the mode and the cursor',
      (drawing, tool, isDrawingMode, cursor) => {
        const canvas = openCanvas()

        annotation.setTool(tool)
        annotation.setDrawingMode(drawing)

        expect(canvas.isDrawingMode).toBe(isDrawingMode)
        expect(canvas.skipTargetFind).toBe(!drawing)
        expect(cursorOf(canvas)).toEqual([cursor, cursor, cursor])
      }
    )

    it('follows a tool change while drawing', () => {
      const canvas = openDrawingCanvas()

      annotation.setTool('arrow')
      expect(canvas.isDrawingMode).toBe(false)
      expect(cursorOf(canvas)).toEqual(['crosshair', 'crosshair', 'crosshair'])

      annotation.setTool('pen')
      expect(canvas.isDrawingMode).toBe(true)
      expect(cursorOf(canvas)).toEqual([
        CURSOR_PENCIL,
        CURSOR_PENCIL,
        CURSOR_PENCIL
      ])
    })

    it('takes any truthy value as drawing on', () => {
      annotation.setDrawingMode('yes')

      expect(annotation.isDrawing.value).toBe(true)
    })

    it('draws nothing while drawing is off', () => {
      const canvas = openCanvas()

      drawStroke(canvas)
      drawShape(canvas, 'rectangle', [
        [10, 20],
        [60, 70]
      ])

      expect(canvas.getObjects()).toEqual([])
      expect(annotation.hasChanges()).toBe(false)
    })
  })

  describe('pencil', () => {
    it('draws with the chosen color and width', () => {
      const canvas = openDrawingCanvas()

      annotation.setColor('#00ff00')
      annotation.setWidth('medium')
      drawStroke(canvas)

      expect(onlyObject()).toMatchObject({ stroke: '#00ff00', strokeWidth: 5 })
    })

    it('takes a width in pixels', () => {
      const canvas = openDrawingCanvas()

      annotation.setWidth(7)
      drawStroke(canvas)

      expect(onlyObject().strokeWidth).toBe(7)
    })

    it('keeps the width of the brush on a width name it does not know', () => {
      const canvas = openDrawingCanvas()
      annotation.setWidth('small')

      annotation.setWidth('gigantic')
      drawStroke(canvas)

      expect(onlyObject().strokeWidth).toBe(2)
    })
  })

  describe('strokes', () => {
    it('adds a drawn stroke to the diff', () => {
      const canvas = openDrawingCanvas()
      annotation.setTime(1.24, 31)

      drawStroke(canvas)

      expect(annotation.hasChanges()).toBe(true)
      expect(annotation.getDiff()).toEqual({
        additions: [
          {
            time: 1.24,
            frame: 31,
            width: 400,
            height: 300,
            drawing: {
              objects: [
                expect.objectContaining({
                  type: 'PSStroke',
                  id: canvas.getObjects()[0].id,
                  canvasWidth: 400,
                  canvasHeight: 300,
                  stroke: '#ff3860',
                  strokeWidth: 10
                })
              ]
            }
          }
        ],
        updates: [],
        deletions: []
      })
    })

    it('saves the points the mouse went through', () => {
      const canvas = openDrawingCanvas()

      drawStroke(canvas)

      expect(lastPoints()).toEqual(STROKE)
    })

    it('stamps the stroke with the guest and the date', () => {
      vi.useFakeTimers({
        toFake: ['Date'],
        now: new Date('2026-11-06T10:00:00.000Z')
      })
      const canvas = openDrawingCanvas()
      annotation.setUserId('guest-1')

      drawStroke(canvas)

      expect(onlyObject()).toMatchObject({
        createdBy: 'guest-1',
        createdAt: '2026-11-06T10:00:00.000Z'
      })
    })

    it('leaves the author out for an unknown guest', () => {
      const canvas = openDrawingCanvas()

      drawStroke(canvas)

      expect(onlyObject().createdBy).toBeUndefined()
    })

    it('freezes the stroke on the canvas', () => {
      const canvas = openDrawingCanvas()

      drawStroke(canvas)

      const [stroke] = canvas.getObjects()
      expect(stroke.selectable).toBe(false)
      expect(stroke.evented).toBe(false)
    })

    it('gathers the strokes of a frame in one entry', () => {
      const canvas = openDrawingCanvas()
      annotation.setTime(1.24, 31)

      drawStroke(canvas)
      drawStroke(canvas)

      const { additions } = annotation.getDiff()
      expect(additions).toHaveLength(1)
      expect(additions[0].drawing.objects.map(({ id }) => id)).toEqual(
        canvas.getObjects().map(({ id }) => id)
      )
    })

    it('opens one entry per frame, with its time and frame', () => {
      const canvas = openDrawingCanvas()

      annotation.setTime(1.24, 31)
      drawStroke(canvas)
      annotation.setTime(2, 50)
      drawStroke(canvas)

      const { additions } = annotation.getDiff()
      expect(additions.map(({ time, frame }) => [time, frame])).toEqual([
        [1.24, 31],
        [2, 50]
      ])
      expect(additions.map(entry => entry.drawing.objects.length)).toEqual([
        1, 1
      ])
    })

    it('records the size of the shown annotation, not the canvas one', () => {
      const canvas = openDrawingCanvas()

      annotation.setAnnotationDimensions(1920, 1080)
      drawStroke(canvas)

      const [entry] = annotation.getDiff().additions
      expect([entry.width, entry.height]).toEqual([1920, 1080])
      expect(entry.drawing.objects[0]).toMatchObject({
        canvasWidth: 400,
        canvasHeight: 300
      })
    })

    it('stamps the size the canvas has when the stroke ends', () => {
      const canvas = openDrawingCanvas()

      annotation.setCanvasSize(800, 450)
      drawStroke(canvas)

      expect(onlyObject()).toMatchObject({
        canvasWidth: 800,
        canvasHeight: 450
      })
    })

    it('tells its readers about each drawing', () => {
      const canvas = openDrawingCanvas()
      const nbEntries = computed(() => annotation.additions.value.length)
      const nbLocal = computed(() => annotation.localStack.value.length)
      expect([nbEntries.value, nbLocal.value]).toEqual([0, 0])

      drawStroke(canvas)
      expect([nbEntries.value, nbLocal.value]).toEqual([1, 1])

      annotation.setTime(2, 50)
      drawShape(canvas, 'rectangle', [
        [100, 80],
        [160, 110]
      ])
      expect([nbEntries.value, nbLocal.value]).toEqual([2, 2])

      annotation.undo()
      expect([nbEntries.value, nbLocal.value]).toEqual([1, 1])
    })

    it('keeps the diff out of reach of its readers', () => {
      const canvas = openDrawingCanvas()
      annotation.setTime(1.24, 31)
      drawStroke(canvas)

      const { additions } = annotation.getDiff()
      additions[0].time = 9
      additions.pop()

      expect(annotation.getDiff().additions[0].time).toBe(1.24)
    })

    it('ignores a path event without a path', () => {
      const canvas = openDrawingCanvas()

      canvas.fire('path:created', {})

      expect(annotation.hasChanges()).toBe(false)
      expect(annotation.localStack.value).toEqual([])
    })
  })

  describe('shapes', () => {
    const start = [100, 80]

    it.each([
      ['down and right', [160, 110], { left: 100, top: 80 }],
      ['down and left', [40, 110], { left: 40, top: 80 }],
      ['up and right', [160, 50], { left: 100, top: 50 }],
      ['up and left', [40, 50], { left: 40, top: 50 }]
    ])('spans a rectangle dragged %s', (_, end, corner) => {
      const canvas = openDrawingCanvas()

      drawShape(canvas, 'rectangle', [start, end])

      expect(onlyObject()).toMatchObject({
        type: 'rect',
        ...corner,
        width: 60,
        height: 30
      })
    })

    it.each([
      ['down and right', [160, 110], { left: 100, top: 80, radius: 15 }],
      ['down and left', [40, 110], { left: 70, top: 80, radius: 15 }],
      ['up and right', [160, 50], { left: 100, top: 50, radius: 15 }],
      ['up and left', [40, 50], { left: 70, top: 50, radius: 15 }],
      ['mostly down', [120, 180], { left: 100, top: 80, radius: 10 }]
    ])('fits a circle in the box dragged %s', (_, end, geometry) => {
      const canvas = openDrawingCanvas()

      drawShape(canvas, 'circle', [start, end])

      expect(onlyObject()).toMatchObject({ type: 'circle', ...geometry })
    })

    it('points an arrow from the press to the release', () => {
      const canvas = openDrawingCanvas()

      drawShape(canvas, 'arrow', [start, [160, 110]])

      expect(onlyObject()).toMatchObject({
        type: 'arrow',
        x1: 100,
        y1: 80,
        x2: 160,
        y2: 110,
        arrowHeadSize: 15,
        arrowHeadWidth: 12
      })
    })

    it('follows every move of the drag', () => {
      const canvas = openDrawingCanvas()

      drawShape(canvas, 'rectangle', [start, [300, 200], [160, 110]])

      expect(onlyObject()).toMatchObject({ width: 60, height: 30 })
    })

    it.each(['rectangle', 'circle', 'arrow'])(
      'draws a %s in the pencil color at the shape width, without a fill',
      tool => {
        const canvas = openDrawingCanvas()
        annotation.setColor('#00ff00')
        annotation.setWidth('big')

        drawShape(canvas, tool, [start, [160, 110]])

        expect(onlyObject()).toMatchObject({
          stroke: '#00ff00',
          strokeWidth: 4,
          fill: 'transparent'
        })
        expect(canvas.getObjects()[0].erasable).toBe(true)
      }
    )

    it('fills the whiteboard, with no outline, against the eraser', () => {
      const canvas = openDrawingCanvas()

      drawShape(canvas, 'whiteboard', [start, [40, 50]])

      expect(onlyObject()).toMatchObject({
        type: 'rect',
        left: 40,
        top: 50,
        width: 60,
        height: 30,
        fill: 'rgba(255, 255, 255, 0.7)',
        strokeWidth: 0
      })
      expect(onlyObject().stroke).toBeFalsy()
      expect(canvas.getObjects()[0].erasable).toBe(false)
    })

    it('previews a gray fill until the release', () => {
      const canvas = openDrawingCanvas()
      annotation.setTool('rectangle')
      const surface = canvas.upperCanvasEl

      surface.dispatchEvent(mouse('pointerdown', ...start))
      surface.dispatchEvent(mouse('pointermove', 160, 110))

      const [shape] = canvas.getObjects()
      expect(shape.fill).toBe('rgba(128, 128, 128, 0.25)')
      expect(annotation.hasChanges()).toBe(false)

      surface.dispatchEvent(mouse('pointerup', 160, 110))

      expect(shape.fill).toBe('transparent')
      expect(annotation.hasChanges()).toBe(true)
    })

    it('stamps a shape like a stroke', () => {
      const canvas = openDrawingCanvas()
      annotation.setUserId('guest-1')
      annotation.setTime(1.24, 31)

      drawShape(canvas, 'rectangle', [start, [160, 110]])

      const [shape] = canvas.getObjects()
      expect(shape.selectable).toBe(false)
      expect(shape.evented).toBe(false)
      expect(annotation.getDiff().additions).toEqual([
        {
          time: 1.24,
          frame: 31,
          width: 400,
          height: 300,
          drawing: {
            objects: [
              expect.objectContaining({
                id: shape.id,
                createdBy: 'guest-1',
                canvasWidth: 400,
                canvasHeight: 300
              })
            ]
          }
        }
      ])
    })

    it('records the size of the shown annotation on a shape too', () => {
      const canvas = openDrawingCanvas()

      annotation.setAnnotationDimensions(1920, 1080)
      drawShape(canvas, 'circle', [start, [160, 110]])

      const [entry] = annotation.getDiff().additions
      expect([entry.width, entry.height]).toEqual([1920, 1080])
    })

    it('gathers strokes and shapes of a frame in one entry', () => {
      const canvas = openDrawingCanvas()

      drawStroke(canvas)
      drawShape(canvas, 'rectangle', [start, [160, 110]])

      const [entry] = annotation.getDiff().additions
      expect(entry.drawing.objects.map(({ type }) => type)).toEqual([
        'PSStroke',
        'rect'
      ])
    })

    it('stops following the mouse once drawing is off', () => {
      const canvas = openDrawingCanvas()
      annotation.setTool('rectangle')
      const surface = canvas.upperCanvasEl

      surface.dispatchEvent(mouse('pointerdown', ...start))
      surface.dispatchEvent(mouse('pointermove', 160, 110))
      annotation.setDrawingMode(false)
      surface.dispatchEvent(mouse('pointermove', 300, 200))
      surface.dispatchEvent(mouse('pointerup', 300, 200))

      expect(onlyObject()).toMatchObject({ width: 60, height: 30 })
    })

    it('draws nothing with a tool it does not know', () => {
      const canvas = openDrawingCanvas()

      drawShape(canvas, 'laser', [start, [160, 110]])

      expect(canvas.getObjects()).toEqual([])
      expect(annotation.hasChanges()).toBe(false)
    })
  })

  describe('undo', () => {
    it('takes the last stroke off the canvas and out of the diff', () => {
      const canvas = openDrawingCanvas()
      drawStroke(canvas)
      drawStroke(canvas)
      const [first, last] = canvas.getObjects()

      annotation.undo()

      expect(canvas.getObjects()).toEqual([first])
      expect(diffIds()).toEqual([first.id])
      expect(diffIds()).not.toContain(last.id)
      expect(annotation.localStack.value).toEqual([first])
      expect(annotation.hasChanges()).toBe(true)
    })

    it('leaves no entry behind its last stroke', () => {
      const canvas = openDrawingCanvas()
      annotation.setTime(1.24, 31)
      drawStroke(canvas)

      annotation.undo()

      expect(canvas.getObjects()).toEqual([])
      expect(annotation.hasChanges()).toBe(false)
      expect(annotation.getDiff().additions).toEqual([])
    })

    it('goes back in drawing order across frames', () => {
      const canvas = openDrawingCanvas()
      annotation.setTime(1, 25)
      drawStroke(canvas)
      annotation.setTime(2, 50)
      drawStroke(canvas)
      annotation.setTime(1, 25)
      drawStroke(canvas)
      const [first, second] = canvas.getObjects()

      annotation.undo()

      expect(annotation.getDiff().additions.map(a => a.time)).toEqual([1, 2])
      expect(diffIds()).toEqual([first.id, second.id])

      annotation.undo()

      expect(annotation.getDiff().additions.map(a => a.time)).toEqual([1])
      expect(diffIds()).toEqual([first.id])
    })

    it('leaves what the guest did not draw', () => {
      const canvas = openDrawingCanvas()
      const saved = new Rect({ width: 10, height: 10 })
      canvas.add(saved)

      annotation.undo()

      expect(canvas.getObjects()).toEqual([saved])
    })

    it('takes a shape away like a stroke', () => {
      const canvas = openDrawingCanvas()
      drawStroke(canvas)
      const [stroke] = canvas.getObjects()
      drawShape(canvas, 'circle', [
        [100, 80],
        [160, 110]
      ])

      annotation.undo()

      expect(canvas.getObjects()).toEqual([stroke])
      expect(diffIds()).toEqual([stroke.id])
    })

    it('adds the next stroke to the diff', () => {
      const canvas = openDrawingCanvas()
      drawStroke(canvas)
      annotation.undo()

      drawStroke(canvas)

      expect(diffIds()).toEqual([canvas.getObjects()[0].id])
    })
  })

  describe('clearLocal', () => {
    it('drops the unsaved work and keeps the saved annotations', () => {
      const canvas = openDrawingCanvas()
      const saved = new Rect({ width: 10, height: 10 })
      canvas.add(saved)
      annotation.setTime(1, 25)
      drawStroke(canvas)
      annotation.setTime(2, 50)
      drawShape(canvas, 'arrow', [
        [100, 80],
        [160, 110]
      ])

      annotation.clearLocal()

      expect(canvas.getObjects()).toEqual([saved])
      expect(annotation.hasChanges()).toBe(false)
      expect(annotation.getDiff().additions).toEqual([])
      expect(annotation.localStack.value).toEqual([])
    })
  })

  describe('reset', () => {
    it('wipes the canvas and the diff', () => {
      const canvas = openDrawingCanvas()
      canvas.add(new Rect({ width: 10, height: 10 }))
      drawStroke(canvas)

      annotation.reset()

      expect(canvas.getObjects()).toEqual([])
      expect(annotation.hasChanges()).toBe(false)
      expect(annotation.localStack.value).toEqual([])
    })
  })

  describe('re-render', () => {
    it('keeps the diff of a stroke', async () => {
      const canvas = openDrawingCanvas()
      annotation.setTime(1.24, 31)
      drawStroke(canvas)
      const before = annotation.getDiff()

      await rerender(canvas)

      expect(annotation.getDiff()).toEqual(before)
      expect(annotation.hasChanges()).toBe(true)
      expect(canvas.getObjects()).toHaveLength(1)
    })

    it('still undoes a stroke', async () => {
      const canvas = openDrawingCanvas()
      drawStroke(canvas)
      drawStroke(canvas)
      const [first] = canvas.getObjects()
      await rerender(canvas)

      annotation.undo()

      expect(canvas.getObjects().map(({ id }) => id)).toEqual([first.id])
      expect(diffIds()).toEqual([first.id])

      annotation.undo()

      expect(canvas.getObjects()).toEqual([])
      expect(annotation.hasChanges()).toBe(false)
    })

    it.each(['rectangle', 'circle', 'arrow'])(
      'takes an undone %s out of the diff',
      async tool => {
        const canvas = openDrawingCanvas()
        drawStroke(canvas)
        const [stroke] = canvas.getObjects()
        drawShape(canvas, tool, [
          [100, 80],
          [160, 110]
        ])
        await rerender(canvas)

        annotation.undo()

        expect(canvas.getObjects().map(({ id }) => id)).toEqual([stroke.id])
        expect(diffIds()).toEqual([stroke.id])
      }
    )

    it('still clears a stroke', async () => {
      const canvas = openDrawingCanvas()
      drawStroke(canvas)
      await rerender(canvas)

      annotation.clearLocal()

      expect(canvas.getObjects()).toEqual([])
      expect(annotation.hasChanges()).toBe(false)
    })

    it('takes the next stroke along with the kept ones', async () => {
      const canvas = openDrawingCanvas()
      annotation.setTime(1.24, 31)
      drawStroke(canvas)
      await rerender(canvas)

      drawStroke(canvas)

      expect(annotation.getDiff().additions).toHaveLength(1)
      expect(diffIds()).toEqual(canvas.getObjects().map(({ id }) => id))
    })

    describe.each(['pen', 'rectangle', 'circle', 'arrow'])('%s', tool => {
      const draw = canvas =>
        drawShape(canvas, tool, [
          [100, 80],
          [140, 100],
          [160, 110]
        ])

      it('repaints the drawing where it was', async () => {
        const canvas = openDrawingCanvas()
        draw(canvas)
        const [drawn] = canvas.getObjects()
        const box = drawn.getBoundingRect()

        await rerender(canvas)

        const [repainted] = canvas.getObjects()
        expect(repainted).not.toBe(drawn)
        expect(repainted).toBeInstanceOf(drawn.constructor)
        expect(repainted.getBoundingRect()).toEqual(box)
      })

      it('repaints the drawing with the canvas size', async () => {
        const canvas = openDrawingCanvas()
        draw(canvas)
        const box = canvas.getObjects()[0].getBoundingRect()

        annotation.setCanvasSize(800, 600)
        await rerender(canvas)

        expect(canvas.getObjects()[0].getBoundingRect()).toEqual({
          left: box.left * 2,
          top: box.top * 2,
          width: box.width * 2,
          height: box.height * 2
        })
      })
    })

    // A playing movie paints nothing: the diff stays armed for the pause.
    it('keeps the diff with nothing on the canvas', () => {
      const canvas = openDrawingCanvas()
      drawStroke(canvas)
      const { additions } = annotation.getDiff()

      annotation.reset()
      annotation.restoreUnsaved(additions, [])
      annotation.undo()

      expect(annotation.getDiff().additions).toEqual(additions)
    })
  })

  describe('mouse pressure', () => {
    const fallbackDuring = (canvas, moves) => {
      const surface = canvas.upperCanvasEl
      const { pressureManager } = canvas.freeDrawingBrush
      surface.dispatchEvent(mouse('pointerdown', ...moves[0]))
      const fallbacks = moves.slice(1).map(([x, y]) => {
        surface.dispatchEvent(mouse('pointermove', x, y))
        return Number(pressureManager.fallback.toFixed(2))
      })
      surface.dispatchEvent(mouse('pointerup', ...moves.at(-1)))
      return fallbacks
    }

    it('thins a fast stroke, one small step per move', () => {
      const canvas = openDrawingCanvas()

      expect(fallbackDuring(canvas, FAST_MOVES)).toEqual([0.77, 0.74, 0.71])
    })

    it('thickens a stroke that slows down, up to its ceiling', () => {
      const canvas = openDrawingCanvas()
      const slowMoves = Array.from({ length: 5 }, (_, i) => [321 + i, 20])

      const fallbacks = fallbackDuring(canvas, [...FAST_MOVES, ...slowMoves])

      expect(fallbacks).toEqual([0.77, 0.74, 0.71, 0.74, 0.77, 0.8, 0.8, 0.8])
    })

    it('thins a steady stroke down to the pressure of its speed', () => {
      const canvas = openDrawingCanvas()
      const steadyMoves = Array.from({ length: 13 }, (_, i) => [
        100 + i * 2.56,
        100
      ])

      const fallbacks = fallbackDuring(canvas, steadyMoves)

      expect(fallbacks.slice(0, 2)).toEqual([0.77, 0.74])
      expect(fallbacks.slice(-2)).toEqual([0.5, 0.5])
    })

    it('keeps a stroke that starts slowly thick, at the same speed', () => {
      const canvas = openDrawingCanvas()

      expect(
        fallbackDuring(canvas, [
          [100, 100],
          [100.1, 100],
          [102.66, 100]
        ])
      ).toEqual([0.8, 0.8])
    })

    it('feeds the points of the stroke', () => {
      const canvas = openDrawingCanvas()

      drag(canvas, FAST_MOVES)

      const pressures = onlyObject()
        .strokePoints.slice(-3)
        .map(({ pressure }) => Number(pressure.toFixed(2)))
      expect(pressures).toEqual([0.8, 0.77, 0.74])
    })

    it('starts the next stroke from the ceiling', () => {
      const canvas = openDrawingCanvas()
      const { pressureManager } = canvas.freeDrawingBrush

      drag(canvas, FAST_MOVES)
      expect(pressureManager.fallback).toBe(0.8)

      expect(fallbackDuring(canvas, FAST_MOVES)).toEqual([0.77, 0.74, 0.71])
    })

    it('leaves the pressure alone once the button is up', () => {
      const canvas = openDrawingCanvas()
      const { pressureManager } = canvas.freeDrawingBrush
      drag(canvas, FAST_MOVES)

      canvas.upperCanvasEl.dispatchEvent(mouse('pointermove', 300, 200))

      expect(pressureManager.fallback).toBe(0.8)
    })

    it('leaves the pressure alone while a shape is drawn', () => {
      const canvas = openDrawingCanvas()
      annotation.setTool('rectangle')

      expect(fallbackDuring(canvas, FAST_MOVES)).toEqual([0.8, 0.8, 0.8])
    })
  })

  // A mouse left over the canvas keeps sending moves while a pen draws.
  describe('pointer lock of the brush', () => {
    const press = (brush, pointerType, x, y) => {
      const event = brushEvent(pointerType, 'pointerdown', x, y)
      brush.onMouseDown(event.pointer, event)
    }

    const move = (brush, pointerType, x, y) => {
      const event = brushEvent(pointerType, 'pointermove', x, y)
      brush.onMouseMove(event.pointer, event)
    }

    const release = (brush, pointerType, x, y) =>
      brush.onMouseUp(brushEvent(pointerType, 'pointerup', x, y))

    it('keeps the moves of the mouse out of a pen stroke', () => {
      const brush = openDrawingCanvas().freeDrawingBrush

      press(brush, 'pen', 10, 20)
      move(brush, 'pen', 30, 40)
      move(brush, 'mouse', 300, 200)
      move(brush, 'pen', 50, 60)
      release(brush, 'pen', 50, 60)

      expect(lastPoints()).toEqual(STROKE)
    })

    it('does not let the mouse end a pen stroke', () => {
      const brush = openDrawingCanvas().freeDrawingBrush

      press(brush, 'pen', 10, 20)
      move(brush, 'pen', 30, 40)
      release(brush, 'mouse', 300, 200)

      expect(annotation.hasChanges()).toBe(false)

      release(brush, 'pen', 30, 40)

      expect(annotation.hasChanges()).toBe(true)
    })

    it('opens the next stroke to any pointer', () => {
      const brush = openDrawingCanvas().freeDrawingBrush
      press(brush, 'pen', 10, 20)
      move(brush, 'pen', 30, 40)
      release(brush, 'pen', 30, 40)

      press(brush, 'mouse', 100, 100)
      move(brush, 'mouse', 120, 120)
      release(brush, 'mouse', 120, 120)

      expect(annotation.getDiff().additions[0].drawing.objects).toHaveLength(2)
    })
  })

  // The guest toolbar changes the tool without ending the stroke: the release
  // of the finger that taps it does.
  describe('a finger on the toolbar during a pen stroke', () => {
    it('lets the mouse draw the shape it picked', () => {
      const canvas = openDrawingCanvas()
      const surface = canvas.upperCanvasEl
      surface.dispatchEvent(pen('pointerdown', 10, 20))
      surface.dispatchEvent(pen('pointermove', 30, 40))
      document.body.dispatchEvent(finger('pointerdown', 5, 5))
      document.body.dispatchEvent(finger('pointerup', 5, 5))
      annotation.setTool('rectangle')
      surface.dispatchEvent(pen('pointerup', 30, 40))

      drag(canvas, [
        [100, 80],
        [160, 110]
      ])

      expect(onlyObject()).toMatchObject({ type: 'rect', width: 60, height: 30 })
    })
  })

  describe('dispose', () => {
    const nbListeners = canvas =>
      Object.values(canvas.__eventListeners).flat().length

    it('leaves no listener on the canvas', () => {
      const canvas = openDrawingCanvas()
      expect(nbListeners(canvas)).toBeGreaterThan(0)

      annotation.dispose()

      expect(nbListeners(canvas)).toBe(0)
    })

    it('no longer takes what the canvas fires', () => {
      const canvas = openDrawingCanvas()
      annotation.setTool('rectangle')
      const { pressureManager } = canvas.freeDrawingBrush
      pressureManager.fallback = 0.5

      annotation.dispose()
      canvas.fire('path:created', { path: new Rect() })
      canvas.fire('mouse:down', { e: mouse('pointerdown', 10, 20) })
      canvas.fire('mouse:up', { e: mouse('pointerup', 60, 70) })

      expect(annotation.hasChanges()).toBe(false)
      expect(pressureManager.fallback).toBe(0.5)
    })

    it('frees the canvas element', () => {
      openCanvas()

      annotation.dispose()

      expect(annotation.getCanvas()).toBeNull()
      expect(element.parentNode).toBe(document.body)
      expect(document.querySelector('.canvas-container')).toBeNull()
    })

    it('takes a second call', () => {
      openCanvas()

      annotation.dispose()
      annotation.dispose()

      expect(annotation.getCanvas()).toBeNull()
    })

    it('opens a working canvas again', () => {
      openCanvas()
      annotation.dispose()

      const canvas = openDrawingCanvas()
      drawStroke(canvas)

      expect(annotation.hasChanges()).toBe(true)
      expect(canvas.getObjects()).toHaveLength(1)
    })
  })
})
