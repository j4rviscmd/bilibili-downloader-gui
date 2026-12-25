import { describe, expect, it } from 'vitest'

import { clampRect, moveRect, rectFromPoints, toVideoPoint } from './rect'

const SIZE = { width: 1920, height: 1080 }
const DISPLAY = { left: 100, top: 50, width: 960, height: 540 }

describe('rectFromPoints', () => {
  it('normalizes drag direction', () => {
    expect(rectFromPoints({ x: 100, y: 100 }, { x: 50, y: 50 }, SIZE)).toEqual({
      x: 50,
      y: 50,
      w: 50,
      h: 50,
    })
  })

  it('clamps to the 1px frame margin', () => {
    expect(
      rectFromPoints({ x: 1900, y: 100 }, { x: 2500, y: 300 }, SIZE),
    ).toEqual({ x: 1900, y: 100, w: 19, h: 200 })
  })

  it('keeps the 4px minimum near the right edge', () => {
    const rect = rectFromPoints({ x: 1918, y: 100 }, { x: 1919, y: 104 }, SIZE)
    expect(rect.w).toBeGreaterThanOrEqual(4)
    expect(rect.x + rect.w).toBeLessThanOrEqual(1919)
  })

  it('enforces the 4px minimum size', () => {
    expect(rectFromPoints({ x: 10, y: 10 }, { x: 11, y: 11 }, SIZE)).toEqual({
      x: 10,
      y: 10,
      w: 4,
      h: 4,
    })
  })
})

describe('clampRect', () => {
  it('rounds and clamps every field', () => {
    expect(clampRect({ x: 0, y: -5, w: 0, h: 99999 }, SIZE)).toEqual({
      x: 1,
      y: 1,
      w: 1,
      h: 1078,
    })
  })

  it('rounds fractional values', () => {
    expect(clampRect({ x: 10.4, y: 20.6, w: 100.5, h: 50.4 }, SIZE)).toEqual({
      x: 10,
      y: 21,
      w: 101,
      h: 50,
    })
  })
})

describe('moveRect', () => {
  it('keeps the rect inside the margin', () => {
    expect(moveRect({ x: 10, y: 10, w: 100, h: 50 }, -50, 2000, SIZE)).toEqual({
      x: 1,
      y: 1029,
      w: 100,
      h: 50,
    })
  })

  it('leaves the size untouched', () => {
    expect(moveRect({ x: 10, y: 10, w: 100, h: 50 }, 30, 40, SIZE)).toEqual({
      x: 40,
      y: 50,
      w: 100,
      h: 50,
    })
  })
})

describe('toVideoPoint', () => {
  it('maps client px to video px', () => {
    expect(toVideoPoint(148, 185, DISPLAY, SIZE)).toEqual({ x: 96, y: 270 })
  })

  it('clamps outside points to the margin', () => {
    expect(toVideoPoint(-40, -40, DISPLAY, SIZE)).toEqual({ x: 1, y: 1 })
    expect(toVideoPoint(2000, 2000, DISPLAY, SIZE)).toEqual({
      x: 1918,
      y: 1078,
    })
  })

  it("uses the frame's own size for portrait videos", () => {
    expect(
      toVideoPoint(
        540,
        480,
        { left: 0, top: 0, width: 540, height: 960 },
        { width: 1080, height: 1920 },
      ),
    ).toEqual({ x: 1078, y: 960 })
  })
})
