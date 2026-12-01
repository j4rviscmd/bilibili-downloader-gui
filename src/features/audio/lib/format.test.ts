import fc from 'fast-check'
import { describe, expect, it } from 'vitest'

import { formatDuration } from './format'

const SHAPE = /^\d+:\d{2}(?::\d{2})?$/

// Why: max 1e9 keeps h*3600+m*60+s exact in double precision, avoiding rounding-induced false failures; the negative side exercises the clamp to 0
const seconds = fc.double({
  min: -1e9,
  max: 1e9,
  noNaN: true,
  noDefaultInfinity: true,
})

const parse = (s: string): number =>
  s.split(':').reduce((total, part) => total * 60 + Number(part), 0)

describe('formatDuration', () => {
  it('always renders m:ss or h:mm:ss', () => {
    fc.assert(
      fc.property(seconds, (s) => {
        expect(formatDuration(s)).toMatch(SHAPE)
      }),
    )
  })

  it('parses back to the clamped, floored input', () => {
    fc.assert(
      fc.property(seconds, (s) => {
        expect(parse(formatDuration(s))).toBe(Math.floor(Math.max(0, s)))
      }),
    )
  })
})
