import type { LogoRect, VideoSize } from '../types'

// Why: all rect math keeps boxes 1px inside the frame edges; ffmpeg's delogo
// rejects a box that touches the border (see src-tauri/src/handlers/delogo.rs).
export const RECT_MIN_SIZE = 4

export type Point = { x: number; y: number }

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function fitAxis(start: number, span: number, frame: number): [number, number] {
  const edge = Math.max(1, start)
  const wanted = Math.max(RECT_MIN_SIZE, Math.round(span))
  const room = frame - 1 - edge
  if (wanted <= room) return [edge, wanted]
  if (room >= RECT_MIN_SIZE) return [edge, room]
  const shifted = Math.max(1, frame - 1 - RECT_MIN_SIZE)
  return [shifted, Math.min(RECT_MIN_SIZE, frame - 1 - shifted)]
}

export function rectFromPoints(a: Point, b: Point, size: VideoSize): LogoRect {
  const [x, w] = fitAxis(Math.min(a.x, b.x), Math.abs(b.x - a.x), size.width)
  const [y, h] = fitAxis(Math.min(a.y, b.y), Math.abs(b.y - a.y), size.height)
  return { x, y, w, h }
}

export function clampRect(rect: LogoRect, size: VideoSize): LogoRect {
  const x = clamp(Math.round(rect.x), 1, Math.max(1, size.width - 2))
  const y = clamp(Math.round(rect.y), 1, Math.max(1, size.height - 2))
  return {
    x,
    y,
    w: clamp(Math.round(rect.w), 1, Math.max(1, size.width - 1 - x)),
    h: clamp(Math.round(rect.h), 1, Math.max(1, size.height - 1 - y)),
  }
}

export function moveRect(
  rect: LogoRect,
  dx: number,
  dy: number,
  size: VideoSize,
): LogoRect {
  return {
    ...rect,
    x: clamp(rect.x + dx, 1, Math.max(1, size.width - 1 - rect.w)),
    y: clamp(rect.y + dy, 1, Math.max(1, size.height - 1 - rect.h)),
  }
}

export function toVideoPoint(
  clientX: number,
  clientY: number,
  display: { left: number; top: number; width: number; height: number },
  size: VideoSize,
): Point {
  const rawX = ((clientX - display.left) / display.width) * size.width
  const rawY = ((clientY - display.top) / display.height) * size.height
  return {
    x: clamp(Math.round(rawX), 1, Math.max(1, size.width - 2)),
    y: clamp(Math.round(rawY), 1, Math.max(1, size.height - 2)),
  }
}
