import { Canvas } from 'fabric'
import { PSBrush } from 'fabricjs-psbrush'

import {
  ignoreOtherPointersMidStroke,
  lockBrushToFirstPointer
} from '@/lib/players/annotation'

// A real fabric canvas, on pointer events and with the pressure brush and the
// pointer guards of AnnotationCanvas.
export const createFabricCanvas = () => {
  const element = document.createElement('canvas')
  document.body.appendChild(element)
  const canvas = new Canvas(element, {
    width: 400,
    height: 300,
    enablePointerEvents: true
  })
  canvas.freeDrawingBrush = lockBrushToFirstPointer(new PSBrush(canvas))
  ignoreOtherPointersMidStroke(canvas)
  const destroy = () => {
    canvas.dispose()
    element.remove()
  }
  return { canvas, destroy }
}

export const pointer = (type, x, y, pointerType = 'mouse') =>
  new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: x,
    clientY: y,
    pointerId: pointerType === 'mouse' ? 1 : 2,
    pointerType,
    isPrimary: true
  })

// A finger on the page, away from the canvas, while another pointer draws.
export const tapFinger = () => {
  document.body.dispatchEvent(pointer('pointerdown', 5, 5, 'touch'))
  document.body.dispatchEvent(pointer('pointerup', 5, 5, 'touch'))
}
